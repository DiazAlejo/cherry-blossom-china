import { BLASTERS, LOAD, MAX_INPUTS_PER_MESSAGE, SIGNALS, TEAM_SIZE, TEAMS, VESTS } from './config.ts';
import type { Ammo } from './darts.ts';
import type { Input, MoveState } from './movement.ts';
import type { Step } from './walker.ts';

/** Bump whenever a layout below or a movement rule changes; both ends refuse any other version. */
export const PROTOCOL_VERSION = 19;

export const PHASE = { waiting: 0, countdown: 1, live: 2, roundEnd: 3, matchEnd: 4, open: 5, ring: 6 } as const;

export type ClientMessage =
  /** Oldest first, numbered consecutively: only the first number is sent. */
  | { type: 'input'; inputs: Input[] }
  | { type: 'ping'; time: number }
  /** One dart. `viewTick` is the step, possibly between two, at which the shooter was drawing the others. */
  | { type: 'shot'; blaster: number; yaw: number; pitch: number; viewTick: number; ads?: number }
  /** A magazine change while the match is live. */
  | { type: 'reload' }
  /** A change to another blaster. */
  | { type: 'swap'; blaster: number }
  /** The vest this player wears, its index in VESTS. */
  | { type: 'wear'; vest: number }
  /** A preset line or an emote in the hub, its index in SIGNALS. */
  | { type: 'signal'; signal: number };

export const POINT_REASON = { none: 0, bell: 1, automatic: 2, time: 3, level: 4, allOut: 5, bothBells: 6 } as const;
export const NO_SLOT = 255;

export interface RoundStatus {
  round: number;
  score: [number, number];
  pointTeam: number;
  reason: number;
  ringer: number;
  clearedTeam: number;
  clearedMs: number;
}

export interface SnapshotPlayer extends MoveState { slot: number; climb?: number; step?: Step }

/** What a player's blasters hold: the one in hand, how far its magazine change is (0 when none is under way) and the darts the point still allows. */
export interface Blasters { held: number; reload: number; dartsLeft: number; ammo: Ammo[] }

export interface FieldView {
  map: number;
  round: number;
  score: [number, number];
  players: (SnapshotPlayer & { vest: number })[];
}

export type ServerMessage =
  /** `map` is the match's field, its index in maps.ts; a hub says 0. */
  | { type: 'nextPoint' }
  | { type: 'field'; view: FieldView | null }
  | { type: 'welcome'; slot: number; team: number; map: number; tickHz: number; snapshotHz: number; inputHz: number; sendHz: number }
  | { type: 'snapshot'; tick: number; ackSeq: number; players: SnapshotPlayer[] }
  /** Also sent again when a player who is already here changes vest. */
  | { type: 'joined'; slot: number; team: number; vest: number; name: string; bot?: true }
  | { type: 'left'; slot: number }
  | { type: 'phase'; phase: number; remainingMs: number; match?: RoundStatus }
  | { type: 'pong'; time: number }
  | { type: 'fired'; slot: number; blaster: number; x: number; y: number; z: number; yaw: number; pitch: number }
  /** `slot` was tagged by `by` and is out; also sent to whoever joins later. */
  | { type: 'hit'; by: number; slot: number; x: number; y: number; z: number }
  /** To a player who comes back to a place that has already used its blasters. */
  | ({ type: 'blasters' } & Blasters)
  /** The player in `slot` said a preset line or made an emote; also sent to that player. */
  | { type: 'signalled'; slot: number; signal: number };

const TYPE = { input: 1, ping: 2, shot: 3, reload: 4, wear: 5, swap: 6, signal: 7, welcome: 10, snapshot: 11, joined: 12, left: 13, phase: 14, pong: 15, fired: 16, hit: 17, signalled: 18, nextPoint: 19, field: 20, blasters: 21 } as const;
const HEADER = 2;
const PLAYER_BYTES = 53;
const INPUT_BYTES = 7;
const ANGLE = 32767 / Math.PI;
// In a snapshot each player is followed by these flags, and then by their step if they have one: each boot's ankle in
// millimetres and its pitch and turn, then the body over them. A metre goes as a whole millimetre, and a radian, which is
// at most half a turn here, in one byte.
const STEPPED = 1, GOING = 2, FLYING = 4;
const STEP_BYTES = 31;
const BLASTERS_BYTES = 6 + BLASTERS.length * 3;
const COARSE = 127 / Math.PI;
const millimetres = (v: number) => Math.max(-32767, Math.min(32767, Math.round(v * 1000)));
const coarse = (radians: number) => Math.round(Math.atan2(Math.sin(radians), Math.cos(radians)) * COARSE);

const packAngle = (radians: number) => Math.round(Math.atan2(Math.sin(radians), Math.cos(radians)) * ANGLE);
const axis = (v: number) => Math.max(-127, Math.min(127, Math.round(v)));

/** The input exactly as the server will read it, so a prediction starts from the same numbers. */
export function quantizeInput(input: Input, out = {} as Input): Input {
  out.seq = input.seq;
  out.forward = axis(input.forward);
  out.right = axis(input.right);
  out.yaw = packAngle(input.yaw) / ANGLE;
  out.pitch = packAngle(input.pitch) / ANGLE;
  out.buttons = input.buttons & 255;
  return out;
}

function frame(type: number, bodyBytes: number): [Uint8Array, DataView] {
  const bytes = new Uint8Array(HEADER + bodyBytes);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, PROTOCOL_VERSION);
  view.setUint8(1, type);
  return [bytes, view];
}

export function encodeClient(message: ClientMessage): Uint8Array {
  if (message.type === 'ping') {
    const [bytes, view] = frame(TYPE.ping, 4);
    view.setUint32(2, message.time >>> 0);
    return bytes;
  }
  if (message.type === 'reload') return frame(TYPE.reload, 0)[0];
  if (message.type === 'swap') {
    const [bytes, view] = frame(TYPE.swap, 1);
    view.setUint8(2, message.blaster);
    return bytes;
  }
  if (message.type === 'wear') {
    const [bytes, view] = frame(TYPE.wear, 1);
    view.setUint8(2, message.vest);
    return bytes;
  }
  if (message.type === 'signal') {
    const [bytes, view] = frame(TYPE.signal, 1);
    view.setUint8(2, message.signal);
    return bytes;
  }
  if (message.type === 'shot') {
    const [bytes, view] = frame(TYPE.shot, 14);
    view.setUint8(2, message.blaster);
    view.setInt16(3, packAngle(message.yaw));
    view.setInt16(5, packAngle(message.pitch));
    view.setFloat64(7, message.viewTick);
    view.setUint8(15, Math.round(Math.min(1, Math.max(0, message.ads ?? 0)) * 255));
    return bytes;
  }
  const { inputs } = message;
  const [bytes, view] = frame(TYPE.input, 5 + inputs.length * INPUT_BYTES);
  view.setUint32(2, inputs[0].seq);
  view.setUint8(6, inputs.length);
  inputs.forEach((input, i) => {
    const at = 7 + i * INPUT_BYTES;
    view.setInt8(at, axis(input.forward));
    view.setInt8(at + 1, axis(input.right));
    view.setInt16(at + 2, packAngle(input.yaw));
    view.setInt16(at + 4, packAngle(input.pitch));
    view.setUint8(at + 6, input.buttons);
  });
  return bytes;
}

function writePlayer(view: DataView, at: number, p: SnapshotPlayer): void {
  view.setUint8(at, p.slot);
  view.setFloat32(at + 1, p.x);
  view.setFloat32(at + 5, p.z);
  view.setFloat32(at + 9, p.vx);
  view.setFloat32(at + 13, p.vz);
  view.setInt16(at + 17, packAngle(p.yaw));
  view.setInt16(at + 19, packAngle(p.pitch));
  view.setUint8(at + 21, p.stance);
  view.setFloat32(at + 22, p.hop);
  view.setFloat32(at + 26, p.vy);
  view.setFloat32(at + 30, p.slide);
  view.setFloat32(at + 34, p.lean);
  view.setUint8(at + 38, p.held);
  view.setFloat32(at + 39, p.dive);
  view.setFloat32(at + 43, p.vault);
  view.setFloat32(at + 47, p.recover);
  view.setUint16(at + 51, p.climb === undefined ? 0 : Math.round(1000 * p.climb) + 1);
}

function readPlayer(view: DataView, at: number): SnapshotPlayer {
  return {
    slot: view.getUint8(at),
    x: view.getFloat32(at + 1), z: view.getFloat32(at + 5),
    vx: view.getFloat32(at + 9), vz: view.getFloat32(at + 13),
    yaw: view.getInt16(at + 17) / ANGLE, pitch: view.getInt16(at + 19) / ANGLE,
    stance: view.getUint8(at + 21),
    hop: view.getFloat32(at + 22), vy: view.getFloat32(at + 26),
    slide: view.getFloat32(at + 30), lean: view.getFloat32(at + 34),
    held: view.getUint8(at + 38),
    dive: view.getFloat32(at + 39), vault: view.getFloat32(at + 43), recover: view.getFloat32(at + 47),
    ...(view.getUint16(at + 51) ? { climb: (view.getUint16(at + 51) - 1) / 1000 } : {}),
  };
}

function writeStep(view: DataView, at: number, step: Step): void {
  step.feet.forEach((boot, i) => {
    const b = at + i * 8;
    view.setInt16(b, millimetres(boot.ax));
    view.setInt16(b + 2, millimetres(boot.ay));
    view.setInt16(b + 4, millimetres(boot.az));
    view.setInt8(b + 6, coarse(boot.af));
    view.setInt8(b + 7, coarse(boot.aw));
  });
  view.setInt16(at + 16, millimetres(step.side));
  view.setInt16(at + 18, millimetres(step.fore));
  view.setInt16(at + 20, millimetres(step.height));
  [step.lean, step.roll, step.hip, step.turn, step.list, step.counter].forEach((v, i) => view.setInt8(at + 22 + i, coarse(v)));
  view.setUint8(at + 28, Math.round(Math.max(0, Math.min(1, step.w)) * 255));
  view.setUint8(at + 29, Math.round((step.ph - Math.floor(step.ph)) * 256) & 255);
  view.setUint8(at + 30, step.steps & 255);
}

function readStep(view: DataView, at: number, flags: number): Step {
  const mm = (i: number) => view.getInt16(at + i) / 1000, angle = (i: number) => view.getInt8(at + i) / COARSE;
  return {
    feet: [0, 8].map((b) => ({ ax: mm(b), ay: mm(b + 2), az: mm(b + 4), af: angle(b + 6), aw: angle(b + 7) })),
    side: mm(16), fore: mm(18), height: mm(20),
    lean: angle(22), roll: angle(23), hip: angle(24), turn: angle(25), list: angle(26), counter: angle(27),
    w: view.getUint8(at + 28) / 255, ph: view.getUint8(at + 29) / 256, steps: view.getUint8(at + 30), go: !!(flags & GOING), flying: !!(flags & FLYING),
  };
}

export function encodeServer(message: ServerMessage): Uint8Array {
  switch (message.type) {
    case 'field': {
      const field = message.view;
      if (!field) return frame(TYPE.field, 0)[0];
      const [bytes, view] = frame(TYPE.field, 6 + field.players.length * (PLAYER_BYTES + 1));
      view.setUint8(2, field.map);
      view.setUint16(3, field.round);
      bytes.set(field.score, 5);
      view.setUint8(7, field.players.length);
      field.players.forEach((p, i) => {
        const at = 8 + i * (PLAYER_BYTES + 1);
        writePlayer(view, at, p);
        view.setUint8(at + PLAYER_BYTES, p.vest);
      });
      return bytes;
    }
    case 'nextPoint': return frame(TYPE.nextPoint, 0)[0];
    case 'welcome': {
      const [bytes, view] = frame(TYPE.welcome, 7);
      bytes.set([message.slot, message.team, message.tickHz, message.snapshotHz, message.inputHz, message.sendHz, message.map], view.byteOffset + HEADER);
      return bytes;
    }
    case 'snapshot': {
      const stepped = message.players.filter((p) => p.step).length;
      const [bytes, view] = frame(TYPE.snapshot, 9 + message.players.length * (PLAYER_BYTES + 1) + stepped * STEP_BYTES);
      view.setUint32(2, message.tick);
      view.setUint32(6, message.ackSeq);
      view.setUint8(10, message.players.length);
      let at = 11;
      for (const p of message.players) {
        writePlayer(view, at, p);
        at += PLAYER_BYTES;
        const step = p.step;
        view.setUint8(at++, step ? STEPPED | (step.go ? GOING : 0) | (step.flying ? FLYING : 0) : 0);
        if (!step) continue;
        writeStep(view, at, step);
        at += STEP_BYTES;
      }
      return bytes;
    }
    case 'joined': {
      const name = new TextEncoder().encode(message.name).slice(0, 255);
      const [bytes, view] = frame(TYPE.joined, 5 + name.length);
      view.setUint8(2, message.slot);
      view.setUint8(3, message.team);
      view.setUint8(4, message.vest);
      view.setUint8(5, name.length);
      view.setUint8(6, message.bot ? 1 : 0);
      bytes.set(name, 7);
      return bytes;
    }
    case 'left': {
      const [bytes, view] = frame(TYPE.left, 1);
      view.setUint8(2, message.slot);
      return bytes;
    }
    case 'phase': {
      const m = message.match;
      const [bytes, view] = frame(TYPE.phase, m ? 17 : 5);
      view.setUint8(2, message.phase);
      view.setUint32(3, message.remainingMs);
      if (m) {
        view.setUint16(7, m.round);
        bytes.set([...m.score, m.pointTeam, m.reason, m.ringer, m.clearedTeam], 9);
        view.setUint32(15, m.clearedMs);
      }
      return bytes;
    }
    case 'pong': {
      const [bytes, view] = frame(TYPE.pong, 4);
      view.setUint32(2, message.time >>> 0);
      return bytes;
    }
    case 'fired': {
      const [bytes, view] = frame(TYPE.fired, 18);
      view.setUint8(2, message.slot);
      view.setUint8(3, message.blaster);
      view.setFloat32(4, message.x);
      view.setFloat32(8, message.y);
      view.setFloat32(12, message.z);
      view.setInt16(16, packAngle(message.yaw));
      view.setInt16(18, packAngle(message.pitch));
      return bytes;
    }
    case 'hit': {
      const [bytes, view] = frame(TYPE.hit, 14);
      view.setUint8(2, message.by);
      view.setUint8(3, message.slot);
      view.setFloat32(4, message.x);
      view.setFloat32(8, message.y);
      view.setFloat32(12, message.z);
      return bytes;
    }
    case 'blasters': {
      const [bytes, view] = frame(TYPE.blasters, BLASTERS_BYTES);
      view.setUint8(2, message.held);
      view.setFloat32(3, message.reload);
      view.setUint8(7, message.dartsLeft);
      message.ammo.forEach(({ mag, chamber, spare }, i) => bytes.set([mag, chamber ? 1 : 0, spare], 8 + i * 3));
      return bytes;
    }
    case 'signalled': {
      const [bytes, view] = frame(TYPE.signalled, 2);
      view.setUint8(2, message.slot);
      view.setUint8(3, message.signal);
      return bytes;
    }
  }
}

function open(bytes: Uint8Array): [number, DataView] {
  if (bytes.length < HEADER) throw new Error('message too short');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== PROTOCOL_VERSION) throw new Error('protocol version mismatch');
  return [view.getUint8(1), view];
}

const exact = (view: DataView, bodyBytes: number) => {
  if (view.byteLength !== HEADER + bodyBytes) throw new Error('wrong message length');
};

const readSignal = (view: DataView, at: number): number => {
  const signal = view.getUint8(at);
  if (signal >= SIGNALS.length) throw new Error('unknown signal');
  return signal;
};

/** Throws on anything malformed; the room closes the sender. */
export function decodeClient(bytes: Uint8Array): ClientMessage {
  const [type, view] = open(bytes);
  if (type === TYPE.ping) {
    exact(view, 4);
    return { type: 'ping', time: view.getUint32(2) };
  }
  if (type === TYPE.shot) {
    exact(view, 14);
    const blaster = view.getUint8(2);
    const viewTick = view.getFloat64(7);
    if (blaster >= BLASTERS.length) throw new Error('unknown blaster');
    if (!Number.isFinite(viewTick)) throw new Error('view step is not a number');
    const ads = view.getUint8(15) / 255;
    return { type: 'shot', blaster, yaw: view.getInt16(3) / ANGLE, pitch: view.getInt16(5) / ANGLE, viewTick, ads };
  }
  if (type === TYPE.reload) {
    exact(view, 0);
    return { type: 'reload' };
  }
  if (type === TYPE.swap) {
    exact(view, 1);
    const blaster = view.getUint8(2);
    if (blaster >= BLASTERS.length) throw new Error('unknown blaster');
    return { type: 'swap', blaster };
  }
  if (type === TYPE.wear) {
    exact(view, 1);
    const vest = view.getUint8(2);
    if (vest >= VESTS.length) throw new Error('unknown vest');
    return { type: 'wear', vest };
  }
  if (type === TYPE.signal) {
    exact(view, 1);
    return { type: 'signal', signal: readSignal(view, 2) };
  }
  if (type !== TYPE.input) throw new Error('unknown message type');
  if (view.byteLength < 7) throw new Error('wrong message length');
  const count = view.getUint8(6);
  if (count < 1 || count > MAX_INPUTS_PER_MESSAGE) throw new Error('wrong input count');
  exact(view, 5 + count * INPUT_BYTES);
  const seq = view.getUint32(2);
  const inputs = Array.from({ length: count }, (_, i) => {
    const at = 7 + i * INPUT_BYTES;
    return {
      seq: seq + i,
      forward: view.getInt8(at),
      right: view.getInt8(at + 1),
      yaw: view.getInt16(at + 2) / ANGLE,
      pitch: view.getInt16(at + 4) / ANGLE,
      buttons: view.getUint8(at + 6),
    };
  });
  return { type: 'input', inputs };
}

export function decodeServer(bytes: Uint8Array): ServerMessage {
  const [type, view] = open(bytes);
  switch (type) {
    case TYPE.nextPoint:
      exact(view, 0);
      return { type: 'nextPoint' };
    case TYPE.welcome:
      exact(view, 7);
      return {
        type: 'welcome', slot: view.getUint8(2), team: view.getUint8(3),
        tickHz: view.getUint8(4), snapshotHz: view.getUint8(5), inputHz: view.getUint8(6), sendHz: view.getUint8(7), map: view.getUint8(8),
      };
    case TYPE.field: {
      if (view.byteLength === HEADER) return { type: 'field', view: null };
      const count = view.getUint8(7);
      if (count > TEAM_SIZE * TEAMS) throw new Error('too many field players');
      exact(view, 6 + count * (PLAYER_BYTES + 1));
      const players = Array.from({ length: count }, (_, i) => {
        const at = 8 + i * (PLAYER_BYTES + 1);
        const p = readPlayer(view, at), vest = view.getUint8(at + PLAYER_BYTES);
        if (p.slot >= TEAM_SIZE * TEAMS || vest >= VESTS.length) throw new Error('invalid field player');
        return { ...p, vest };
      });
      return { type: 'field', view: { map: view.getUint8(2), round: view.getUint16(3), score: [view.getUint8(5), view.getUint8(6)], players } };
    }
    case TYPE.snapshot: {
      const count = view.getUint8(10);
      const players: SnapshotPlayer[] = [];
      // A message cut short fails on a read past its end, and one with anything more fails the length check after the players.
      let at = 11;
      for (let i = 0; i < count; i++) {
        const player = readPlayer(view, at);
        const flags = view.getUint8(at + PLAYER_BYTES);
        at += PLAYER_BYTES + 1;
        if (flags) {
          if (!(flags & STEPPED) || flags > (STEPPED | GOING | FLYING)) throw new Error('bad step flags');
          player.step = readStep(view, at, flags);
          at += STEP_BYTES;
        }
        players.push(player);
      }
      exact(view, at - HEADER);
      return { type: 'snapshot', tick: view.getUint32(2), ackSeq: view.getUint32(6), players };
    }
    case TYPE.joined: {
      const length = view.getUint8(5);
      exact(view, 5 + length);
      const bot = view.getUint8(6);
      if (bot > 1) throw new Error('bad roster flag');
      return {
        type: 'joined', slot: view.getUint8(2), team: view.getUint8(3), vest: view.getUint8(4),
        name: new TextDecoder().decode(bytes.subarray(7)), ...(bot ? { bot: true } : {}),
      };
    }
    case TYPE.left:
      exact(view, 1);
      return { type: 'left', slot: view.getUint8(2) };
    case TYPE.phase: {
      const match = view.byteLength !== HEADER + 5;
      exact(view, match ? 17 : 5);
      return {
        type: 'phase', phase: view.getUint8(2), remainingMs: view.getUint32(3),
        ...(match ? { match: {
          round: view.getUint16(7), score: [view.getUint8(9), view.getUint8(10)],
          pointTeam: view.getUint8(11), reason: view.getUint8(12), ringer: view.getUint8(13),
          clearedTeam: view.getUint8(14), clearedMs: view.getUint32(15),
        } } : {}),
      };
    }
    case TYPE.pong:
      exact(view, 4);
      return { type: 'pong', time: view.getUint32(2) };
    case TYPE.fired:
      exact(view, 18);
      return {
        type: 'fired', slot: view.getUint8(2), blaster: view.getUint8(3),
        x: view.getFloat32(4), y: view.getFloat32(8), z: view.getFloat32(12),
        yaw: view.getInt16(16) / ANGLE, pitch: view.getInt16(18) / ANGLE,
      };
    case TYPE.hit:
      exact(view, 14);
      return { type: 'hit', by: view.getUint8(2), slot: view.getUint8(3), x: view.getFloat32(4), y: view.getFloat32(8), z: view.getFloat32(12) };
    case TYPE.blasters: {
      exact(view, BLASTERS_BYTES);
      const held = view.getUint8(2), reload = view.getFloat32(3);
      const ammo = BLASTERS.map((_, i) => ({ mag: view.getUint8(8 + i * 3), chamber: view.getUint8(9 + i * 3), spare: view.getUint8(10 + i * 3) }));
      if (held >= BLASTERS.length || !(reload >= 0 && reload <= 1) || ammo.some((a) => a.mag > LOAD || a.chamber > 1)) throw new Error('bad blasters');
      return { type: 'blasters', held, reload, dartsLeft: view.getUint8(7), ammo: ammo.map((a) => ({ ...a, chamber: !!a.chamber })) };
    }
    case TYPE.signalled:
      exact(view, 2);
      return { type: 'signalled', slot: view.getUint8(2), signal: readSignal(view, 3) };
    default:
      throw new Error('unknown message type');
  }
}
