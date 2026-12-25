import { MOVE } from './config.ts';

export const BUTTON = { sprint: 1, crouch: 2, prone: 4 } as const;

export interface Input {
  seq: number;
  /** -127..127, relative to where the player looks. */
  forward: number;
  right: number;
  /** Radians. */
  yaw: number;
  pitch: number;
  buttons: number;
}

export interface MoveState { x: number; z: number; vx: number; vz: number; yaw: number; pitch: number; stance: number }

export interface Bounds { x: number; z: number }

const SUBSTEP = 1 / 60;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/**
 * The one movement function: the server decides with it and the browser predicts with it. `out` lets a prediction
 * reuse one object, and may be `state` itself; the server must not pass it, because its history keeps each state.
 */
export function step(state: MoveState, input: Input, dt: number, bounds: Bounds, out = {} as MoveState): MoveState {
  let f = input.forward / 127;
  let r = input.right / 127;
  // A client may send any pair of bytes, so length is capped here rather than trusted.
  const length = Math.hypot(f, r);
  if (length > 1) { f /= length; r /= length; }

  const prone = (input.buttons & BUTTON.prone) !== 0;
  const sprinting = (input.buttons & BUTTON.sprint) !== 0 && f > 0.3 && !prone;
  // Sprinting stands a crouched player up, as in the game, so nobody runs at full speed while still low.
  const stance = prone ? 2 : input.buttons & BUTTON.crouch && !sprinting ? 1 : 0;
  const speed = stance === 2 ? MOVE.prone : sprinting ? MOVE.sprint : stance === 1 ? MOVE.crouch : MOVE.walk;

  const sin = Math.sin(input.yaw);
  const cos = Math.cos(input.yaw);
  const targetX = (-sin * f + cos * r) * speed;
  const targetZ = (-cos * f - sin * r) * speed;

  let { x, z, vx, vz } = state;
  // Longer input steps (the hub's) are split so both room kinds accelerate alike.
  const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
  const h = dt / parts;
  const blend = 1 - Math.exp(-MOVE.accel * h);
  for (let i = 0; i < parts; i++) {
    vx += (targetX - vx) * blend;
    vz += (targetZ - vz) * blend;
    x = clamp(x + vx * h, -bounds.x, bounds.x);
    z = clamp(z + vz * h, -bounds.z, bounds.z);
  }
  out.x = x; out.z = z; out.vx = vx; out.vz = vz;
  out.yaw = input.yaw; out.pitch = input.pitch; out.stance = stance;
  return out;
}
