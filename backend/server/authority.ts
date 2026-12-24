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
  private lastQueued = 0;
  private credit = 0;
  private inputDt: number;
  private bounds: Bounds;
  private maxCredit: number;
  private maxBacklog: number;

  constructor(spawn: MoveState, inputHz: number, bounds: Bounds) {
    this.state = spawn;
    this.inputDt = 1 / inputHz;
    this.bounds = bounds;
    // Enough to absorb a short network hiccup, small enough that saved-up time is no advantage.
    this.maxCredit = Math.max(0.25, 2 * this.inputDt);
    this.maxBacklog = Math.max(1, Math.round(0.1 * inputHz));
  }

  /** A new connection numbers its inputs from 1 again. */
  reset(): void {
    this.queue = [];
    this.lastQueued = 0;
    this.ackSeq = 0;
    this.credit = 0;
  }

  push(input: Input): void {
    if (input.seq <= this.lastQueued) return;
    this.lastQueued = input.seq;
    this.queue.push(input);
  }

  advance(dt: number): void {
    this.credit = Math.min(this.credit + dt, this.maxCredit);
    while (this.queue.length && this.credit + 1e-9 >= this.inputDt) {
      const input = this.queue.shift()!;
      this.credit -= this.inputDt;
      this.state = step(this.state, input, this.inputDt, this.bounds);
      this.ackSeq = input.seq;
    }
    // A backlog would otherwise stay as permanent lag. Dropped inputs are acknowledged so the client stops replaying them.
    while (this.queue.length > this.maxBacklog) this.ackSeq = this.queue.shift()!.seq;
  }
}
