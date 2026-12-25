import { BOUNDS, type RoomKind } from './config.ts';
import { step, type Input, type MoveState } from './movement.ts';
import { decodeServer, encodeClient, quantizeInput, type ServerMessage, type SnapshotPlayer } from './protocol.ts';
import type { Transport } from './transport.ts';

export type Control = Omit<Input, 'seq'>;

/** Moves the local player at once, then replays what the server has not seen on top of each correction. */
export class Predictor {
  state: MoveState | null = null;
  lastCorrection = 0;
  private pending: Input[] = [];
  private seq = 0;
  private dt: number;
  private kind: RoomKind;

  constructor(kind: RoomKind, inputHz: number) {
    this.kind = kind;
    this.dt = 1 / inputHz;
  }

  predict(control: Control): Input | null {
    if (!this.state) return null;
    const input = quantizeInput({ ...control, seq: ++this.seq });
    this.pending.push(input);
    this.state = step(this.state, input, this.dt, BOUNDS[this.kind]);
    return input;
  }

  reconcile(authoritative: MoveState, ackSeq: number): void {
    this.pending = this.pending.filter((input) => input.seq > ackSeq);
    let next: MoveState = authoritative;
    for (const input of this.pending) next = step(next, input, this.dt, BOUNDS[this.kind]);
    this.lastCorrection = this.state ? Math.hypot(next.x - this.state.x, next.z - this.state.z) : 0;
    this.state = next;
  }
}

interface Sample { time: number; x: number; z: number; yaw: number }

/** Draws other players slightly in the past, between two snapshots that have already arrived. */
export class Interpolator {
  private samples = new Map<number, Sample[]>();

  push(slot: number, sample: Sample): void {
    const list = this.samples.get(slot) ?? [];
    list.push(sample);
    while (list.length > 60) list.shift();
    this.samples.set(slot, list);
  }

  remove(slot: number): void { this.samples.delete(slot); }

  sample(slot: number, time: number): Omit<Sample, 'time'> | null {
    const list = this.samples.get(slot);
    if (!list?.length) return null;
    let after = list.findIndex((s) => s.time >= time);
    // Past the newest snapshot the player holds still: guessing ahead would draw them through walls later.
    if (after === -1) after = list.length - 1;
    const b = list[after];
    const a = list[Math.max(0, after - 1)];
    const span = b.time - a.time;
    const t = span > 0 ? Math.min(1, Math.max(0, (time - a.time) / span)) : 1;
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + turn * t };
  }
}

export interface RosterEntry { team: number; name: string }

/** One connection to one room. The caller drives `tick` at the input rate and reads positions when it draws. */
export class RoomClient {
  slot = -1;
  team = -1;
  phase = -1;
  inputHz = 0;
  sendHz = 0;
  /** Predicted already, waiting to share a message. */
  private unsent: Input[] = [];
  snapshotHz = 0;
  tickHz = 0;
  rttMs = 0;
  predictor: Predictor | null = null;
  latest = new Map<number, SnapshotPlayer>();
  roster = new Map<number, RosterEntry>();
  /** Slots the server has tagged out. */
  out = new Set<number>();
  onFired: (message: Extract<ServerMessage, { type: 'fired' }>) => void = () => {};
  onHit: (message: Extract<ServerMessage, { type: 'hit' }>) => void = () => {};
  readonly interpolator = new Interpolator();
  onReady: () => void = () => {};
  onSnapshot: (message: Extract<ServerMessage, { type: 'snapshot' }>) => void = () => {};
  private clockOffset: number | null = null;
  private transport: Transport;
  private kind: RoomKind;
  private now: () => number;

  constructor(transport: Transport, kind: RoomKind, now: () => number = () => performance.now()) {
    this.transport = transport;
    this.kind = kind;
    this.now = now;
    transport.onMessage = (bytes) => this.receive(decodeServer(bytes));
  }

  tick(control: Control): void {
    const input = this.predictor?.predict(control);
    if (!input) return;
    this.unsent.push(input);
    if (this.unsent.length < Math.round(this.inputHz / this.sendHz)) return;
    this.transport.send(encodeClient({ type: 'input', inputs: this.unsent }));
    this.unsent = [];
  }

  ping(): void { this.transport.send(encodeClient({ type: 'ping', time: Math.floor(this.now()) })); }

  close(): void { this.transport.close(); }

  /** Asks for one dart, naming the step at which the others are being drawn so the server can judge it from there. */
  fire(blaster: number, yaw: number, pitch: number, ads = 0): void {
    const time = this.viewTime();
    if (time === null) return;
    this.transport.send(encodeClient({ type: 'shot', blaster, yaw, pitch, viewTick: time * this.tickHz, ads }));
  }

  reload(): void {
    this.transport.send(encodeClient({ type: 'reload' }));
  }

  remote(slot: number) {
    const time = this.viewTime();
    return time === null ? null : this.interpolator.sample(slot, time);
  }

  private viewTime(): number | null {
    if (this.clockOffset === null) return null;
    // About 100 ms behind, and never less than two snapshots so one late packet leaves something to blend.
    const delay = Math.max(0.1, 2 / this.snapshotHz);
    return this.now() / 1000 + this.clockOffset - delay;
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'welcome':
        ({ slot: this.slot, team: this.team, tickHz: this.tickHz, snapshotHz: this.snapshotHz, inputHz: this.inputHz, sendHz: this.sendHz } = message);
        this.unsent = [];
        this.out.clear();
        this.predictor = new Predictor(this.kind, message.inputHz);
        this.onReady();
        break;
      case 'joined': this.roster.set(message.slot, { team: message.team, name: message.name }); break;
      case 'left':
        this.roster.delete(message.slot);
        this.latest.delete(message.slot);
        this.out.delete(message.slot);
        this.interpolator.remove(message.slot);
        break;
      case 'phase': this.phase = message.phase; break;
      case 'fired': this.onFired(message); break;
      case 'hit':
        this.out.add(message.slot);
        this.onHit(message);
        break;
      case 'pong': this.rttMs = Math.floor(this.now()) - message.time; break;
      case 'snapshot': {
        const time = message.tick / this.tickHz;
        const offset = time - this.now() / 1000;
        this.clockOffset = this.clockOffset === null || Math.abs(offset - this.clockOffset) > 0.5
          ? offset : this.clockOffset + (offset - this.clockOffset) * 0.1;
        for (const player of message.players) {
          this.latest.set(player.slot, player);
          if (player.slot === this.slot) this.predictor?.reconcile(player, message.ackSeq);
          else this.interpolator.push(player.slot, { time, x: player.x, z: player.z, yaw: player.yaw });
        }
        this.onSnapshot(message);
        break;
      }
    }
  }
}
