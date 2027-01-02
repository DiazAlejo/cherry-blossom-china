import { FIRST_VEST, MIN_VIEW_DELAY, type RoomKind } from './config.ts';
import { HUB_BOUNDS } from './hub.ts';
import { MAPS } from './maps.ts';
import { BUTTON, emptyMove, matchBounds, step, walkAlong, type Bounds, type Input, type MoveState } from './movement.ts';
import { decodeServer, encodeClient, quantizeInput, PHASE, type RoundStatus, type ServerMessage, type SnapshotPlayer } from './protocol.ts';
import type { Transport } from './transport.ts';
import { blendStep, type Step } from './walker.ts';

export type Control = Omit<Input, 'seq'>;

/** Unanswered inputs kept for replay. */
const RING = 64;
/** The server closes a connection that delivers too much at once, so a stalled line may never hold many messages. */
const MAX_UNSEEN = 48;
/** A correction longer than this is shown at once; a shorter one is eased in. Metres. */
const SNAP = 1;

const copyMove = (from: MoveState, to: MoveState): void => {
  to.x = from.x; to.z = from.z; to.vx = from.vx; to.vz = from.vz;
  to.yaw = from.yaw; to.pitch = from.pitch; to.stance = from.stance;
  to.hop = from.hop; to.vy = from.vy; to.slide = from.slide; to.lean = from.lean; to.held = from.held;
  to.dive = from.dive; to.vault = from.vault; to.recover = from.recover;
};
const sameMove = (a: MoveState, b: MoveState): boolean =>
  a.x === b.x && a.z === b.z && a.vx === b.vx && a.vz === b.vz && a.stance === b.stance && a.hop === b.hop && a.vy === b.vy
  && a.slide === b.slide && a.lean === b.lean && a.held === b.held && a.dive === b.dive && a.vault === b.vault && a.recover === b.recover;

/** Moves the local player at once, then replays what the server has not seen on top of each correction. */
export class Predictor {
  state: MoveState | null = null;
  lastCorrection = 0;
  largestCorrection = 0;
  seq = 0;
  private acked = 0;
  private ring: Input[] = Array.from({ length: RING }, () => ({ seq: 0, forward: 0, right: 0, yaw: 0, pitch: 0, buttons: 0 }));
  /** Where each of those inputs left the player. */
  private results: MoveState[] = Array.from({ length: RING }, emptyMove);
  /** Where the player was before the newest input, and what is left of past corrections: only for drawing. */
  private before = { x: 0, z: 0, hop: 0 };
  private offset = { x: 0, z: 0, hop: 0 };
  private dt: number;
  private kind: RoomKind;
  private bounds: Bounds;

  constructor(kind: RoomKind, inputHz: number, bounds: Bounds) {
    this.kind = kind;
    this.bounds = bounds;
    this.dt = 1 / inputHz;
  }

  /**
   * Null when there is nothing to tell the server: no answer yet, too many inputs unanswered, or a player at rest
   * asking for the same as last time. The server moves a player only when an input arrives, so both sides can stop.
   */
  predict(control: Control, frozen = false): Input | null {
    const state = this.state;
    if (!state || this.seq - this.acked >= MAX_UNSEEN) return null;
    const last = this.ring[this.seq % RING];
    const input = this.ring[(this.seq + 1) % RING];
    quantizeInput({ ...control, seq: this.seq + 1 }, input);
    this.before.x = state.x;
    this.before.z = state.z;
    this.before.hop = state.hop;
    if (this.seq && !(input.buttons & BUTTON.climb) && !input.forward && !input.right && input.yaw === last.yaw && input.pitch === last.pitch
      && input.buttons === last.buttons && state.vx * state.vx + state.vz * state.vz < 1e-4
      && (state.hop === 0 || this.kind === 'hub') && state.vy === 0 && state.slide === 0 && Math.abs(state.lean) < 1e-3
      && state.dive === 0 && state.vault === 0 && state.recover === 0) return null;
    this.seq++;
    if (!frozen) step(state, input, this.dt, this.bounds, state, this.kind);
    copyMove(state, this.results[this.seq % RING]);
    return input;
  }

  reconcile(authoritative: MoveState, ackSeq: number, frozen = false): void {
    this.acked = Math.max(this.acked, ackSeq);
    const first = !this.state;
    const state = (this.state ??= emptyMove());
    const wasX = state.x, wasZ = state.z, wasHop = state.hop;
    // The usual case: the server went where this side said it would, so there is nothing to correct or to walk again.
    if (!frozen && !first && this.acked && sameMove(authoritative, this.results[this.acked % RING])) {
      this.lastCorrection = 0;
      return;
    }
    copyMove(authoritative, state);
    copyMove(authoritative, this.results[this.acked % RING]);
    for (let s = this.acked + 1; !frozen && s <= this.seq; s++) {
      step(state, this.ring[s % RING], this.dt, this.bounds, state, this.kind);
      copyMove(state, this.results[s % RING]);
    }
    const dx = wasX - state.x, dz = wasZ - state.z, dh = wasHop - state.hop;
    this.lastCorrection = first ? 0 : Math.hypot(dx, dz);
    this.largestCorrection = Math.max(this.largestCorrection, this.lastCorrection);
    if (frozen || first || this.lastCorrection > SNAP) {
      this.before.x = state.x; this.before.z = state.z; this.before.hop = state.hop;
      this.offset.x = this.offset.z = this.offset.hop = 0;
    } else {
      this.before.x -= dx; this.before.z -= dz; this.before.hop -= dh;
      this.offset.x += dx; this.offset.z += dz; this.offset.hop += dh;
    }
  }

  /**
   * Where to draw the player: `part` of the way from the step before to the newest one, with what is left of
   * any correction fading over `dt` seconds.
   */
  drawn(part: number, dt: number, out: { x: number; z: number; hop: number }): void {
    if (!this.state) return;
    const fade = Math.exp(-30 * dt);
    this.offset.x *= fade;
    this.offset.z *= fade;
    this.offset.hop *= fade;
    out.x = this.before.x + (this.state.x - this.before.x) * part + this.offset.x;
    out.z = this.before.z + (this.state.z - this.before.z) * part + this.offset.z;
    out.hop = this.before.hop + (this.state.hop - this.before.hop) * part + this.offset.hop;
  }
}

export interface Pose { climb?: number; x: number; z: number; yaw: number; pitch: number; stance: number; hop: number; slide: number; lean: number; dive: number; vault: number; recover: number; step?: Step }
export interface Sample extends Pose { time: number; vx: number; vz: number }

/** Snapshots kept for each player: half a second of a match. */
const HELD = 32;
/** Nobody runs this far between two snapshots, so it is a move to a new place and is not swept through walls. */
const JUMPED = 3;
/** How long a player is drawn moving on once no newer snapshot has come, in seconds. */
const AHEAD = 0.1;
/** How fast the gap between a guessed place and the real one closes, per second: nine tenths in 0.15 s. */
const EASE = 15;

interface Seen { ring: Sample[]; count: number; ahead: boolean; at: number; upTo: number; x: number; z: number; dx: number; dz: number }

const emptyPose = (): Pose => ({ x: 0, z: 0, yaw: 0, pitch: 0, stance: 0, hop: 0, slide: 0, lean: 0, dive: 0, vault: 0, recover: 0 });

/**
 * Draws other players slightly in the past, between two snapshots that have already arrived. Given a match's bounds, one
 * whose next snapshot is late keeps moving as they last did, for a moment and never into cover, and then holds still.
 */
export class Interpolator {
  private players = new Map<number, Seen>();
  private bounds: Bounds | null;

  constructor(bounds: Bounds | null = null) { this.bounds = bounds; }

  push(slot: number, sample: Sample): void {
    let player = this.players.get(slot);
    if (!player) {
      player = { ring: Array.from({ length: HELD }, () => ({ time: 0, vx: 0, vz: 0, ...emptyPose() })), count: 0, ahead: false, at: 0, upTo: 0, x: 0, z: 0, dx: 0, dz: 0 };
      this.players.set(slot, player);
    }
    const kept = player.ring[player.count++ % HELD];
    kept.time = sample.time; kept.x = sample.x; kept.z = sample.z;
    kept.vx = sample.vx; kept.vz = sample.vz;
    kept.yaw = sample.yaw; kept.pitch = sample.pitch; kept.stance = sample.stance;
    kept.hop = sample.hop; kept.climb = sample.climb; kept.slide = sample.slide; kept.lean = sample.lean;
    kept.dive = sample.dive; kept.vault = sample.vault; kept.recover = sample.recover; kept.step = sample.step;
  }

  remove(slot: number): void { this.players.delete(slot); }

  /** Fills and returns `out`, or null when nothing has arrived for this player. */
  sample(slot: number, time: number, out: Pose = emptyPose()): Pose | null {
    const player = this.players.get(slot);
    if (!player) return null;
    const { ring, count } = player;
    let a = count - 1, b = a;
    while (a > 0 && a > count - HELD && ring[a % HELD].time > time) b = a--;
    const from = ring[a % HELD], to = ring[b % HELD];
    const span = to.time - from.time;
    const dx = to.x - from.x, dz = to.z - from.z;
    const t = span > 0 && dx * dx + dz * dz < JUMPED * JUMPED ? Math.min(1, Math.max(0, (time - from.time) / span)) : 1;
    const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
    out.x = from.x + dx * t;
    out.z = from.z + dz * t;
    out.yaw = from.yaw + turn * t;
    out.pitch = from.pitch + (to.pitch - from.pitch) * t;
    out.stance = (t < 0.5 ? from : to).stance;
    out.hop = from.hop + (to.hop - from.hop) * t;
    out.climb = from.climb !== undefined && to.climb !== undefined ? from.climb + (to.climb - from.climb) * t : (t < 0.5 ? from : to).climb;
    out.slide = from.slide + (to.slide - from.slide) * t;
    out.lean = from.lean + (to.lean - from.lean) * t;
    out.dive = from.dive + (to.dive - from.dive) * t;
    out.vault = from.vault + (to.vault - from.vault) * t;
    out.recover = from.recover + (to.recover - from.recover) * t;
    out.step = from.step && to.step ? blendStep(from.step, to.step, t) : (t < 0.5 ? from : to).step;
    if (this.bounds) this.moveOn(player, to, time, this.bounds, out);
    return out;
  }

  /** Carries `out` past the newest snapshot, and eases it back from there once a newer one has come. */
  private moveOn(player: Seen, newest: Sample, time: number, bounds: Bounds, out: Pose): void {
    const late = Math.min(AHEAD, time - newest.time);
    const ahead = late > 0;
    if (ahead && (newest.vx || newest.vz)) {
      // The last step holds the boots where they were, so the page walks them itself while it guesses where the player is.
      out.step = undefined;
      // A vault's way leads over cover, where a guess would be stopped.
      if (out.vault <= 0) walkAlong(out, newest.vx * late, newest.vz * late, bounds, out.hop);
    }
    if (player.ahead && player.upTo !== player.count) {
      player.dx = player.x - out.x;
      player.dz = player.z - out.z;
      if (Math.hypot(player.dx, player.dz) >= JUMPED) player.dx = player.dz = 0;
    } else {
      const fade = Math.exp(-EASE * Math.max(0, time - player.at));
      player.dx *= fade;
      player.dz *= fade;
    }
    player.ahead = ahead;
    player.at = time;
    player.upTo = player.count;
    player.x = out.x += player.dx;
    player.z = out.z += player.dz;
  }
}

export interface RosterEntry { team: number; name: string; vest: number; bot?: true }

/**
 * One connection to one room, good for one ticket: once closed it stays closed. The caller drives `frame` as it
 * draws, or `tick` at the input rate, and reads positions when it draws.
 */
export class RoomClient {
  slot = -1;
  team = -1;
  phase = -1;
  round: RoundStatus | undefined;
  inputHz = 0;
  sendHz = 0;
  snapshotHz = 0;
  tickHz = 0;
  /** The match's field, its index in maps.ts. */
  map = 0;
  rttMs = 0;
  /** Milliseconds of `frame` for which others had nothing newer to be drawn towards. */
  staleMs = 0;
  closed = false;
  predictor: Predictor | null = null;
  /** Where `frame` says to draw the local player. */
  readonly draw = { x: 0, z: 0, hop: 0 };
  latest = new Map<number, SnapshotPlayer>();
  roster = new Map<number, RosterEntry>();
  /** Slots the server has tagged out. */
  out = new Set<number>();
  onField: (view: Extract<ServerMessage, { type: 'field' }>['view']) => void = () => {};
  onFired: (message: Extract<ServerMessage, { type: 'fired' }>) => void = () => {};
  onHit: (message: Extract<ServerMessage, { type: 'hit' }>) => void = () => {};
  onBlasters: (message: Extract<ServerMessage, { type: 'blasters' }>) => void = () => {};
  onSignal: (message: Extract<ServerMessage, { type: 'signalled' }>) => void = () => {};
  private interpolator = new Interpolator();
  onReady: () => void = () => {};
  onNextPoint: () => void = () => {};
  onRoster: () => void = () => {};
  onPhase: (phase: number, remainingMs: number, match?: RoundStatus) => void = () => {};
  onSnapshot: (message: Extract<ServerMessage, { type: 'snapshot' }>) => void = () => {};
  /** Called once, however the connection ended. */
  onClose: (code: number) => void = () => {};
  /** Predicted already, waiting to share a message. */
  private unsent: Input[] = [];
  private lastTick = 0;
  private waiting = 0;
  private pingAt = -Infinity;
  private clockOffset: number | null = null;
  private transport: Transport;
  private kind: RoomKind;
  private now: () => number;

  constructor(transport: Transport, kind: RoomKind, now: () => number = () => performance.now()) {
    this.transport = transport;
    this.kind = kind;
    this.now = now;
    transport.onMessage = (bytes) => this.receive(bytes);
    transport.onClose = (code) => this.ended(code);
  }

  /** Predicts one input and sends it once its message is full. False when there was nothing to predict. */
  tick(control: Control): boolean {
    if (this.closed) return false;
    if (this.kind === 'match' && ((this.phase >= 0 && this.phase !== PHASE.live) || this.out.has(this.slot))) {
      this.unsent.length = 0;
      return false;
    }
    const input = this.predictor?.predict(control, this.latest.get(this.slot)?.climb !== undefined);
    if (input) this.unsent.push(input);
    // A player coming to rest must not leave half a message behind.
    if (!input || this.unsent.length >= Math.round(this.inputHz / this.sendHz)) this.flush();
    return !!input;
  }

  private flush(): void {
    if (!this.unsent.length) return;
    this.transport.send(encodeClient({ type: 'input', inputs: this.unsent }));
    this.unsent.length = 0;
  }

  /** `dt` seconds of play: sends the inputs due, pings, and moves `draw`. */
  frame(dt: number, control: Control): void {
    if (this.closed || this.slot < 0) return;
    const now = this.now();
    if (now - this.pingAt >= 2000) {
      this.pingAt = now;
      this.ping();
    }
    const predictor = this.predictor;
    if (!predictor?.state) return;
    if (!(dt > 0)) dt = 0;
    if (this.stalled) this.staleMs += dt * 1000;
    const length = 1 / this.inputHz;
    // The server saves up at most a quarter second for a late player, so a longer stall is not made up.
    this.waiting = Math.min(this.waiting + dt, 0.25);
    while (this.waiting > length - 1e-9) {
      // Waiting with one full step saved lets the first input after a rest leave at once.
      if (!this.tick(control)) { this.waiting = length; break; }
      this.waiting -= length;
    }
    predictor.drawn(this.waiting / length, dt, this.draw);
  }

  /** Whether others have nothing newer to be drawn towards: in a match they move on for a moment, then stand still. */
  get stalled(): boolean {
    const view = this.viewTime();
    return view !== null && view > this.lastTick / this.tickHz;
  }

  ping(): void { this.transport.send(encodeClient({ type: 'ping', time: Math.floor(this.now()) })); }

  close(): void {
    if (this.closed) return;
    this.transport.close();
    this.ended(1000);
  }

  /** Asks for one dart, naming the step at which the others are being drawn so the server can judge it from there. */
  fire(blaster: number, yaw: number, pitch: number, ads = 0): void {
    const view = this.viewTime();
    if (view === null) return;
    // The inputs so far go first: the room applies them before the shot, so the dart leaves from where this side has the player.
    this.flush();
    // Others are never drawn further on than this, however long the line has been silent.
    const time = Math.min(view, this.lastTick / this.tickHz + AHEAD);
    this.transport.send(encodeClient({ type: 'shot', blaster, yaw, pitch, viewTick: time * this.tickHz, ads }));
  }

  reload(): void {
    this.transport.send(encodeClient({ type: 'reload' }));
  }

  /** Asks to change blaster. Until the change is over the room refuses shots and reloads. */
  swap(blaster: number): void {
    this.transport.send(encodeClient({ type: 'swap', blaster }));
  }

  /** Tells the room which vest this player wears, by its number in VESTS. */
  wear(vest: number): void {
    this.transport.send(encodeClient({ type: 'wear', vest }));
  }

  /** Says a preset line or makes an emote, by its number in SIGNALS. It is shown when the room sends it back. */
  signal(signal: number): void {
    this.transport.send(encodeClient({ type: 'signal', signal }));
  }

  remote(slot: number, out?: Pose): Pose | null {
    const time = this.viewTime();
    return time === null || slot === this.slot ? null : this.interpolator.sample(slot, time, out);
  }

  /** Whom this player walks round: everyone else still in, where the server last said they were. */
  private blockers(): SnapshotPlayer[] {
    return this.out.has(this.slot) ? [] : [...this.latest.values()].filter((p) => p.slot !== this.slot && !this.out.has(p.slot));
  }

  private viewTime(): number | null {
    if (this.clockOffset === null) return null;
    // Never less than two snapshots, so one late packet leaves something to blend.
    const delay = Math.max(MIN_VIEW_DELAY, 2 / this.snapshotHz);
    return this.now() / 1000 + this.clockOffset - delay;
  }

  private ended(code: number): void {
    if (this.closed) return;
    this.closed = true;
    this.onClose(code);
  }

  /** A server that says something this cannot read is left, not guessed at. */
  private refuse(): void {
    this.transport.close();
    this.ended(4002);
  }

  private receive(bytes: Uint8Array): void {
    if (this.closed) return;
    let message: ServerMessage;
    try {
      message = decodeServer(bytes);
    } catch {
      return this.refuse();
    }
    if (message.type === 'nextPoint') {
      if (this.kind !== 'match' || this.slot >= 0) return this.refuse();
      this.onNextPoint();
      return;
    }
    // Welcome comes before any message that names active seats.
    if ((this.slot < 0) !== (message.type === 'welcome')) return this.refuse();
    switch (message.type) {
      case 'welcome':
        if (!message.tickHz || !message.snapshotHz || !message.inputHz || !message.sendHz) return this.refuse();
        if (!MAPS[message.map]) return this.refuse();
        ({ slot: this.slot, team: this.team, map: this.map, tickHz: this.tickHz, snapshotHz: this.snapshotHz, inputHz: this.inputHz, sendHz: this.sendHz } = message);
        this.roster.set(message.slot, { team: message.team, name: '', vest: FIRST_VEST });
        if (this.kind === 'match') this.interpolator = new Interpolator(matchBounds(MAPS[message.map]));
        this.predictor = new Predictor(this.kind, message.inputHz, this.kind === 'hub' ? HUB_BOUNDS : { ...matchBounds(MAPS[message.map]), others: () => this.blockers() });
        this.onReady();
        // onReady may leave a room it did not want, and nothing is said after onClose.
        if (!this.closed) this.onRoster();
        break;
      case 'joined':
        this.roster.set(message.slot, { team: message.team, name: message.name, vest: message.vest, ...(message.bot ? { bot: true } : {}) });
        this.onRoster();
        break;
      case 'left':
        if (message.slot === this.slot) break;
        this.roster.delete(message.slot);
        this.latest.delete(message.slot);
        this.out.delete(message.slot);
        this.interpolator.remove(message.slot);
        this.onRoster();
        break;
      case 'phase':
        if (message.phase === PHASE.countdown && message.match?.round !== this.round?.round) {
          this.out.clear();
          this.latest.clear();
          this.unsent.length = 0;
          this.waiting = 0;
          for (const slot of this.roster.keys()) this.interpolator.remove(slot);
        }
        this.phase = message.phase;
        this.round = message.match;
        this.onPhase(message.phase, message.remainingMs, message.match);
        break;
      case 'field': if (this.kind === 'hub') this.onField(message.view); break;
      case 'fired': this.onFired(message); break;
      case 'blasters': this.onBlasters(message); break;
      case 'signalled': this.onSignal(message); break;
      case 'hit':
        if (message.slot === this.slot) this.unsent.length = 0;
        this.out.add(message.slot);
        this.onHit(message);
        break;
      case 'pong': this.rttMs = Math.floor(this.now()) - message.time; break;
      case 'snapshot': {
        if (message.ackSeq > this.predictor!.seq || !message.players.every((p) => Number.isFinite(p.x + p.z + p.vx + p.vz + p.hop + p.vy + p.slide + p.lean + p.dive + p.vault + p.recover))) return this.refuse();
        if (message.tick <= this.lastTick) break;
        this.lastTick = message.tick;
        const time = message.tick / this.tickHz;
        const offset = time - this.now() / 1000;
        this.clockOffset = this.clockOffset === null || Math.abs(offset - this.clockOffset) > 0.5
          ? offset : this.clockOffset + (offset - this.clockOffset) * 0.1;
        for (const player of message.players) {
          this.latest.set(player.slot, player);
          if (player.slot === this.slot) {
            const frozen = this.kind === 'match' && (this.out.has(this.slot) || player.climb !== undefined || (this.phase >= 0 && this.phase !== PHASE.live));
            this.predictor!.reconcile(player, message.ackSeq, frozen);
          } else this.interpolator.push(player.slot, { time, ...player });
        }
        this.onSnapshot(message);
        break;
      }
    }
  }
}
