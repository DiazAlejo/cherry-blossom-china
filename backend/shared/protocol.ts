import type { Input, MoveState } from './movement.ts';

/** Bump whenever a layout below changes; both ends refuse any other version. */
export const PROTOCOL_VERSION = 1;

export const PHASE = { waiting: 0, countdown: 1, live: 2, roundEnd: 3, matchEnd: 4, open: 5 } as const;

export type ClientMessage =
  | ({ type: 'input' } & Input)
  | { type: 'ping'; time: number };

export interface SnapshotPlayer extends MoveState { slot: number }

export type ServerMessage =
  | { type: 'welcome'; slot: number; team: number; tickHz: number; snapshotHz: number; inputHz: number }
  | { type: 'snapshot'; tick: number; ackSeq: number; players: SnapshotPlayer[] }
  | { type: 'joined'; slot: number; team: number; name: string }
  | { type: 'left'; slot: number }
  | { type: 'phase'; phase: number; remainingMs: number }
  | { type: 'pong'; time: number };

const TYPE = { input: 1, ping: 2, welcome: 10, snapshot: 11, joined: 12, left: 13, phase: 14, pong: 15 } as const;
const HEADER = 2;
const PLAYER_BYTES = 22;
const ANGLE = 32767 / Math.PI;

const packAngle = (radians: number) => Math.round(Math.atan2(Math.sin(radians), Math.cos(radians)) * ANGLE);
const axis = (v: number) => Math.max(-127, Math.min(127, Math.round(v)));

/** The input exactly as the server will read it, so a prediction starts from the same numbers. */
export function quantizeInput(input: Input): Input {
  return {
    ...input,
    forward: axis(input.forward),
    right: axis(input.right),
    yaw: packAngle(input.yaw) / ANGLE,
    pitch: packAngle(input.pitch) / ANGLE,
  };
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
  const [bytes, view] = frame(TYPE.input, 11);
  view.setUint32(2, message.seq);
  view.setInt8(6, axis(message.forward));
  view.setInt8(7, axis(message.right));
  view.setInt16(8, packAngle(message.yaw));
  view.setInt16(10, packAngle(message.pitch));
  view.setUint8(12, message.buttons);
  return bytes;
}

export function encodeServer(message: ServerMessage): Uint8Array {
  switch (message.type) {
    case 'welcome': {
      const [bytes, view] = frame(TYPE.welcome, 5);
      bytes.set([message.slot, message.team, message.tickHz, message.snapshotHz, message.inputHz], view.byteOffset + HEADER);
      return bytes;
    }
    case 'snapshot': {
      const [bytes, view] = frame(TYPE.snapshot, 9 + message.players.length * PLAYER_BYTES);
      view.setUint32(2, message.tick);
      view.setUint32(6, message.ackSeq);
      view.setUint8(10, message.players.length);
      let at = 11;
      for (const p of message.players) {
        view.setUint8(at, p.slot);
        view.setFloat32(at + 1, p.x);
        view.setFloat32(at + 5, p.z);
        view.setFloat32(at + 9, p.vx);
        view.setFloat32(at + 13, p.vz);
        view.setInt16(at + 17, packAngle(p.yaw));
        view.setInt16(at + 19, packAngle(p.pitch));
        view.setUint8(at + 21, p.stance);
        at += PLAYER_BYTES;
      }
      return bytes;
    }
    case 'joined': {
      const name = new TextEncoder().encode(message.name).slice(0, 255);
      const [bytes, view] = frame(TYPE.joined, 3 + name.length);
      view.setUint8(2, message.slot);
      view.setUint8(3, message.team);
      view.setUint8(4, name.length);
      bytes.set(name, 5);
      return bytes;
    }
    case 'left': {
      const [bytes, view] = frame(TYPE.left, 1);
      view.setUint8(2, message.slot);
      return bytes;
    }
    case 'phase': {
      const [bytes, view] = frame(TYPE.phase, 5);
      view.setUint8(2, message.phase);
      view.setUint32(3, message.remainingMs);
      return bytes;
    }
    case 'pong': {
      const [bytes, view] = frame(TYPE.pong, 4);
      view.setUint32(2, message.time >>> 0);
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

/** Throws on anything malformed; the room closes the sender. */
export function decodeClient(bytes: Uint8Array): ClientMessage {
  const [type, view] = open(bytes);
  if (type === TYPE.ping) {
    exact(view, 4);
    return { type: 'ping', time: view.getUint32(2) };
  }
  if (type !== TYPE.input) throw new Error('unknown message type');
  exact(view, 11);
  return {
    type: 'input',
    seq: view.getUint32(2),
    forward: view.getInt8(6),
    right: view.getInt8(7),
    yaw: view.getInt16(8) / ANGLE,
    pitch: view.getInt16(10) / ANGLE,
    buttons: view.getUint8(12),
  };
}

export function decodeServer(bytes: Uint8Array): ServerMessage {
  const [type, view] = open(bytes);
  switch (type) {
    case TYPE.welcome:
      exact(view, 5);
      return {
        type: 'welcome', slot: view.getUint8(2), team: view.getUint8(3),
        tickHz: view.getUint8(4), snapshotHz: view.getUint8(5), inputHz: view.getUint8(6),
      };
    case TYPE.snapshot: {
      const count = view.getUint8(10);
      exact(view, 9 + count * PLAYER_BYTES);
      const players: SnapshotPlayer[] = [];
      for (let i = 0, at = 11; i < count; i++, at += PLAYER_BYTES) {
        players.push({
          slot: view.getUint8(at),
          x: view.getFloat32(at + 1), z: view.getFloat32(at + 5),
          vx: view.getFloat32(at + 9), vz: view.getFloat32(at + 13),
          yaw: view.getInt16(at + 17) / ANGLE, pitch: view.getInt16(at + 19) / ANGLE,
          stance: view.getUint8(at + 21),
        });
      }
      return { type: 'snapshot', tick: view.getUint32(2), ackSeq: view.getUint32(6), players };
    }
    case TYPE.joined:
      return {
        type: 'joined', slot: view.getUint8(2), team: view.getUint8(3),
        name: new TextDecoder().decode(bytes.subarray(5, 5 + view.getUint8(4))),
      };
    case TYPE.left:
      exact(view, 1);
      return { type: 'left', slot: view.getUint8(2) };
    case TYPE.phase:
      exact(view, 5);
      return { type: 'phase', phase: view.getUint8(2), remainingMs: view.getUint32(3) };
    case TYPE.pong:
      exact(view, 4);
      return { type: 'pong', time: view.getUint32(2) };
    default:
      throw new Error('unknown message type');
  }
}
