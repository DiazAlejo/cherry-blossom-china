import type { RoomKind } from '../shared/config.ts';
import type { Bounds, Input, MoveState } from '../shared/movement.ts';
import { step } from '../shared/movement.ts';

/**
 * The server's copy of one player. Each input stands for a fixed slice of time, so inputs are only
 * spent as fast as real time passes: sending more of them moves nobody faster.
 */
export class Authority {
  state: MoveState;
  ackSeq = 0;
  private queue: Input[] = [];
  private waiting: { seq: number; act: () => void }[] = [];
  private lastQueued = 0;
  private credit = 0;
  private inputDt: number;
  private perMessage: number;
  private bounds: Bounds;
  private kind: RoomKind;
  private maxCredit: number;
  private maxBacklog: number;

  constructor(spawn: MoveState, inputHz: number, bounds: Bounds, perMessage = 1, kind: RoomKind = 'hub') {
    this.state = spawn;
    this.inputDt = 1 / inputHz;
    this.perMessage = perMessage;
    this.bounds = bounds;
    this.kind = kind;
    // Enough to absorb a short network hiccup, small enough that saved-up time is no advantage.
    this.maxCredit = Math.max(0.25, 2 * this.inputDt);
    this.maxBacklog = Math.max(1, Math.round(0.1 * inputHz));
  }

  /** A new connection numbers its inputs from 1 again. */
  reset(): void {
    this.queue = [];
    this.waiting = [];
    this.lastQueued = 0;
    this.ackSeq = 0;
    this.credit = 0;
  }

  push(input: Input): void {
    if (input.seq <= this.lastQueued) return;
    this.lastQueued = input.seq;
    this.queue.push(input);
  }

  /** Runs `act` once every input received so far is applied or dropped: a shot leaves from where they bring the player. */
  after(act: () => void): void {
    if (this.queue.length) this.waiting.push({ seq: this.lastQueued, act });
    else act();
  }

  private runWaiting(): void {
    while (this.waiting.length && this.waiting[0].seq <= this.ackSeq) this.waiting.shift()!.act();
  }

  /** Keep the input sequence across a point so late acknowledgements cannot replay the previous spawn. */
  place(state: MoveState): void {
    this.state = state;
    this.discard();
  }

  private discard(): void {
    this.ackSeq = this.lastQueued;
    this.queue = [];
    this.waiting = [];
    this.credit = 0;
  }

  advance(dt: number, mode: 'move' | 'hold' | 'discard' = 'move'): void {
    if (mode === 'discard') { this.discard(); return; }
    this.credit = Math.min(this.credit + dt, this.maxCredit);
    // One step's worth a tick, or both inputs of a message would move the player in one tick and others
    // would see them stand still on the next. More is spent only when more than a message is waiting.
    let paced = Math.max(1, Math.round(dt / this.inputDt));
    while (this.queue.length && this.credit + 1e-9 >= this.inputDt && (paced-- > 0 || this.queue.length > this.perMessage)) {
      const input = this.queue.shift()!;
      this.credit -= this.inputDt;
      this.state = mode === 'hold' ? { ...this.state, held: input.buttons } : step(this.state, input, this.inputDt, this.bounds, undefined, this.kind);
      this.ackSeq = input.seq;
      this.runWaiting();
    }
    // A backlog would otherwise stay as permanent lag. Dropped inputs are acknowledged so the client stops replaying them.
    while (this.queue.length > this.maxBacklog) this.ackSeq = this.queue.shift()!.seq;
    this.runWaiting();
  }
}
