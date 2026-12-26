import { MOVE, type RoomKind } from './config.ts';
import { clearSolids, floorAt, type HubDeck, type HubSolid } from './hub.ts';
import { pushOut, vaultAhead, type WalkSolid } from './solids.ts';

export const BUTTON = { sprint: 1, crouch: 2, prone: 4, kneel: 8, jump: 16, leanLeft: 32, leanRight: 64 } as const;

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

/** In the hub `hop` is the height of the floor underfoot, since nobody jumps there. */
export interface MoveState {
  x: number; z: number; vx: number; vz: number; yaw: number; pitch: number; stance: number;
  hop: number; vy: number; slide: number; lean: number; held: number;
  dive: number; vault: number; recover: number;
}

/** A walkable area: in a match with the cover standing in it, in the hub with its walls and raised floors. */
export interface Bounds { x: number; z: number; walk?: WalkSolid[]; solids?: HubSolid[]; decks?: HubDeck[] }

export const emptyMove = (): MoveState => ({
  x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0, hop: 0, vy: 0, slide: 0, lean: 0, held: 0,
  dive: 0, vault: 0, recover: 0,
});

const SUBSTEP = 1 / 60;
const GRAVITY = 9.81;
export const RADIUS = 0.32;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const pressed = (buttons: number, bit: number) => (buttons & bit) !== 0;
const rose = (buttons: number, held: number, bit: number) => pressed(buttons, bit) && !pressed(held, bit);

const fill = (out: MoveState, state: MoveState): MoveState => {
  out.x = state.x; out.z = state.z; out.vx = state.vx; out.vz = state.vz;
  out.yaw = state.yaw; out.pitch = state.pitch; out.stance = state.stance;
  out.hop = state.hop; out.vy = state.vy; out.slide = state.slide; out.lean = state.lean; out.held = state.held;
  out.dive = state.dive; out.vault = state.vault; out.recover = state.recover;
  return out;
};

function wish(input: Input) {
  let f = input.forward / 127;
  let r = input.right / 127;
  // A client may send any pair of bytes, so length is capped here rather than trusted.
  const length = Math.hypot(f, r);
  if (length > 1) { f /= length; r /= length; }
  const sin = Math.sin(input.yaw), cos = Math.cos(input.yaw);
  return { f, r, x: (-sin * f + cos * r), z: (-cos * f - sin * r) };
}

function hubStep(state: MoveState, input: Input, dt: number, bounds: Bounds, out: MoveState): MoveState {
  const { x: wx, z: wz } = wish(input);
  const prone = pressed(input.buttons, BUTTON.prone);
  // Unlike in a match, the hub lets a player run in any direction.
  const sprinting = pressed(input.buttons, BUTTON.sprint) && !prone;
  // Sprinting stands a crouched player up, as in the game, so nobody runs at full speed while still low.
  const stance = prone ? 2 : pressed(input.buttons, BUTTON.crouch) && !sprinting ? 1 : 0;
  const speed = stance === 2 ? MOVE.prone : sprinting ? MOVE.sprint : stance === 1 ? MOVE.crouch : MOVE.walk;
  let { x, z, vx, vz, hop } = state;
  const at = { x, z };
  const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
  const h = dt / parts;
  const blend = 1 - Math.exp(-MOVE.accel * h);
  for (let i = 0; i < parts; i++) {
    vx += (wx * speed - vx) * blend;
    vz += (wz * speed - vz) * blend;
    at.x = x + vx * h;
    at.z = z + vz * h;
    clearSolids(at, hop, bounds.solids ?? []);
    x = clamp(at.x, -bounds.x, bounds.x);
    z = clamp(at.z, -bounds.z, bounds.z);
    hop = floorAt(x, z, hop, bounds.decks ?? []);
  }
  const leanWanted = sprinting ? 0 : (pressed(input.buttons, BUTTON.leanRight) ? 1 : 0) - (pressed(input.buttons, BUTTON.leanLeft) ? 1 : 0);
  const lean = state.lean + (leanWanted - state.lean) * (1 - Math.exp(-MOVE.lean * dt));
  return fill(out, { x, z, vx, vz, yaw: input.yaw, pitch: input.pitch, stance, hop, vy: 0, slide: 0, lean, held: input.buttons, dive: 0, vault: 0, recover: 0 });
}

/**
 * A move's timer one step on. It ends when under a hundredth of a step is left: rounding, in the sum or in a
 * snapshot's 32-bit copy, would otherwise add a step on one side and not the other.
 */
export function runDown(left: number, dt: number): number {
  return left - dt < dt / 100 ? 0 : left - dt;
}

/** The way a dive or vault goes: the keys, else the run already under way, else where the player looks. */
function heading(asked: boolean, wx: number, wz: number, vx: number, vz: number, yaw: number): [number, number] {
  const moving = Math.hypot(vx, vz) > 0.4;
  const x = asked ? wx : moving ? vx : -Math.sin(yaw);
  const z = asked ? wz : moving ? vz : -Math.cos(yaw);
  const length = Math.hypot(x, z) || 1;
  return [x / length, z / length];
}

/** Moves `at` for `h` seconds in hops too short to skip through cover, then holds it on the field. */
function walkAlong(at: { x: number; z: number }, vx: number, vz: number, h: number, bounds: Bounds): void {
  const hops = Math.max(1, Math.ceil(Math.hypot(vx, vz) * h / 0.12));
  for (let s = 0; s < hops; s++) {
    at.x += vx * h / hops;
    at.z += vz * h / hops;
    pushOut(at, RADIUS, bounds.walk ?? []);
  }
  at.x = clamp(at.x, -bounds.x, bounds.x);
  at.z = clamp(at.z, -bounds.z, bounds.z);
}

function matchStep(state: MoveState, input: Input, dt: number, bounds: Bounds, out: MoveState): MoveState {
  let { x, z, vx, vz, hop, vy, slide, lean, stance, dive, vault, recover } = state;
  const held = state.held;
  const walk = bounds.walk ?? [];
  const { f, x: wx, z: wz } = wish(input);
  const asked = Math.hypot(wx, wz) > 0.1;
  const busy = dive > 0 || vault > 0;

  if (!busy && rose(input.buttons, held, BUTTON.jump)) {
    if (stance === 2) stance = 1;
    else if (hop <= 0 && vy <= 0 && recover <= 0) {
      const [dirX, dirZ] = heading(asked, wx, wz, vx, vz, input.yaw);
      const over = asked || Math.hypot(vx, vz) > 1.2 ? vaultAhead(walk, x, z, dirX, dirZ) : null;
      if (over) {
        vault = MOVE.vault;
        stance = 0;
        slide = 0;
        hop = 0;
        vy = 0;
        const speed = over.dist / MOVE.vault;
        vx = dirX * speed;
        vz = dirZ * speed;
      } else {
        stance = 0;
        slide = 0;
        vy = MOVE.jump;
      }
    }
  }

  const prone = pressed(input.buttons, BUTTON.prone);
  const sprintHeld = pressed(input.buttons, BUTTON.sprint) && f > 0.3;
  if (!busy && rose(input.buttons, held, BUTTON.prone) && sprintHeld && hop <= 0 && vy <= 0 && recover <= 0 && stance !== 2) {
    dive = MOVE.diveTime;
    vault = 0;
    slide = 0;
    stance = 2;
    hop = 0;
    vy = 0;
    recover = 0;
    const [dirX, dirZ] = heading(asked, wx, wz, vx, vz, input.yaw);
    const speed = MOVE.dive / MOVE.diveTime;
    vx = dirX * speed;
    vz = dirZ * speed;
  }

  if (dive > 0) {
    dive = runDown(dive, dt);
    const t = 1 - dive / MOVE.diveTime;
    hop = 4 * MOVE.diveHop * t * (1 - t);
    stance = 2;
    slide = 0;
    vy = 0;
    const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
    const h = dt / parts;
    for (let i = 0; i < parts; i++) {
      const at = { x, z };
      walkAlong(at, vx, vz, h, bounds);
      ({ x, z } = at);
    }
    if (dive <= 0) {
      hop = 0;
      stance = 2;
      recover = MOVE.recover;
      const p = { x, z };
      pushOut(p, RADIUS, walk);
      x = p.x;
      z = p.z;
    }
  } else if (vault > 0) {
    vault = runDown(vault, dt);
    const t = 1 - vault / MOVE.vault;
    hop = Math.sin(Math.PI * t) * (MOVE.vaultMax + MOVE.vaultClear);
    stance = 0;
    slide = 0;
    vy = 0;
    x = clamp(x + vx * dt, -bounds.x, bounds.x);
    z = clamp(z + vz * dt, -bounds.z, bounds.z);
    if (vault <= 0) {
      hop = 0;
      const p = { x, z };
      pushOut(p, RADIUS, walk);
      x = clamp(p.x, -bounds.x, bounds.x);
      z = clamp(p.z, -bounds.z, bounds.z);
    }
  } else {
    const air = hop > 0 || vy > 0;
    if (air) {
      hop += vy * dt - GRAVITY * dt * dt / 2;
      vy -= GRAVITY * dt;
      if (hop <= 0) { hop = 0; vy = 0; }
    }

    const sprinting = sprintHeld && !prone;
    if (rose(input.buttons, held, BUTTON.crouch) && hop <= 0 && vy <= 0 && stance === 0 && recover <= 0) {
      const run = Math.hypot(vx, vz);
      if (run > 5) {
        slide = MOVE.slide;
        const k = MOVE.slideSpeed / run;
        vx *= k;
        vz *= k;
      }
    }
    if (prone) stance = 2;
    else if (pressed(input.buttons, BUTTON.kneel) && hop <= 0 && slide <= 0) stance = 3;
    else if (slide > 0 || pressed(input.buttons, BUTTON.crouch)) stance = 1;
    else stance = 0;

    const low = stance === 1 || stance === 3;
    if (sprinting && low && slide <= 0 && asked) stance = 0;

    if (recover > 0) {
      recover = runDown(recover, dt);
      stance = 2;
    }

    const speed = stance === 0 ? (sprinting ? MOVE.sprint : MOVE.walk) : stance === 2 ? MOVE.prone : MOVE.crouch;
    const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
    const h = dt / parts;
    for (let i = 0; i < parts; i++) {
      if (slide > 0) {
        slide -= h;
        const k = Math.exp(-MOVE.slideDrag * h);
        vx *= k;
        vz *= k;
      } else {
        const pace = hop > 0 || vy > 0 ? MOVE.pace * MOVE.air : MOVE.pace;
        const blend = 1 - Math.exp(-pace * h);
        vx += (wx * speed - vx) * blend;
        vz += (wz * speed - vz) * blend;
      }
      const at = { x, z };
      walkAlong(at, vx, vz, h, bounds);
      ({ x, z } = at);
    }
  }

  const sprinting = sprintHeld && !prone && dive <= 0;
  const leanWanted = ((pressed(input.buttons, BUTTON.leanRight) ? 1 : 0) - (pressed(input.buttons, BUTTON.leanLeft) ? 1 : 0)) * (sprinting ? 0 : 1);
  lean += (leanWanted - lean) * (1 - Math.exp(-MOVE.lean * dt));

  return fill(out, { x, z, vx, vz, yaw: input.yaw, pitch: input.pitch, stance, hop, vy, slide: Math.max(0, slide), lean, held: input.buttons, dive: Math.max(0, dive), vault: Math.max(0, vault), recover: Math.max(0, recover) });
}

/**
 * The one movement function: the server decides with it and the browser predicts with it. `out` lets a prediction
 * reuse one object, and may be `state` itself; the server must not pass it, because its history keeps each state.
 * The hub has a plain walk between its walls and over its floors. A match uses the game's pace, jump, slide, kneel, lean, cover, dive and vault.
 */
export function step(state: MoveState, input: Input, dt: number, bounds: Bounds, out = emptyMove(), kind: RoomKind = 'match'): MoveState {
  return kind === 'hub' ? hubStep(state, input, dt, bounds, out) : matchStep(state, input, dt, bounds, out);
}
