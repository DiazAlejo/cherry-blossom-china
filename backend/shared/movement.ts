import { EYES, KNEE_DOWN, MOVE, type RoomKind } from './config.ts';
import { floorAt } from './hub.ts';
import type { MapData } from './maps.ts';
import { groundOf, leanEye, vaultAhead, type Ground, type Point, type Spot } from './physics.ts';

export { RADIUS } from './physics.ts';

export const BUTTON = { sprint: 1, crouch: 2, prone: 4, kneel: 8, jump: 16, leanLeft: 32, leanRight: 64, climb: 128 } as const;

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

/** A walkable area and what stands in it, if anything does. `others` says where the players are who block the one that moves, asked at every step. */
export interface Bounds { x: number; z: number; ground?: Ground; others?: () => Iterable<Spot> }

const cm = (v: number) => Math.round(v * 100) / 100;

/** The netting stands 2.2 m outside the painted field; a walker stays half a metre inside it. */
export const matchBounds = (map: MapData) => ({ x: cm(map.fx + 1.7), z: cm(map.fz + 1.7), ground: groundOf(map) });

export const emptyMove = (): MoveState => ({
  x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0, hop: 0, vy: 0, slide: 0, lean: 0, held: 0,
  dive: 0, vault: 0, recover: 0,
});

/** Eye height standing, crouched, prone, kneeling and sliding. */
export const EYE = [EYES.stand, EYES.crouch, EYES.prone, EYES.kneel, EYES.slide];

/** Which entry of EYE a player is in. A vault uses the crouched one. */
export function bodyOf({ stance, vault, slide, vx, vz }: Pick<MoveState, 'stance' | 'vault' | 'slide' | 'vx' | 'vz'>): number {
  if (vault > 0) return 1;
  if (slide > 0) return 4;
  return stance === 3 && Math.hypot(vx, vz) > KNEE_DOWN ? 1 : stance;
}

/**
 * Where a player's darts start, for the server and for the page's own aim: the eye of their stance over their hop,
 * carried by a lean. The page's camera springs, bobs and sways about it, and none of that moves a shot.
 */
export function dartEye(ground: Ground, state: Pick<MoveState, 'x' | 'z' | 'hop' | 'yaw' | 'lean' | 'stance' | 'vault' | 'slide' | 'vx' | 'vz'>): Point {
  return leanEye(ground, { x: state.x, y: EYE[bodyOf(state)] + (state.hop || 0), z: state.z }, state.yaw, state.lean);
}

const SUBSTEP = 1 / 60;
const GRAVITY = 9.81;
/** Two players' middles come no closer than this. */
const APART = 0.6;
/** The most one step moves a player out of another, so a landing on someone is eased apart. */
const SHOVE = 0.13;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const pressed = (buttons: number, bit: number) => (buttons & bit) !== 0;
const rose = (buttons: number, held: number, bit: number) => pressed(buttons, bit) && !pressed(held, bit);

/** Rounded to the 32 bits a snapshot carries, so the state the browser is told is exactly the one the server goes on from. */
const fill = (out: MoveState, state: MoveState): MoveState => {
  const { fround } = Math;
  out.x = fround(state.x); out.z = fround(state.z); out.vx = fround(state.vx); out.vz = fround(state.vz);
  out.yaw = state.yaw; out.pitch = state.pitch; out.stance = state.stance;
  out.hop = fround(state.hop); out.vy = fround(state.vy); out.slide = fround(state.slide); out.lean = fround(state.lean); out.held = state.held;
  out.dive = fround(state.dive); out.vault = fround(state.vault); out.recover = fround(state.recover);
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
  let { vx, vz, hop } = state;
  const at = { x: state.x, z: state.z };
  const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
  const h = dt / parts;
  const blend = 1 - Math.exp(-MOVE.accel * h);
  for (let i = 0; i < parts; i++) {
    vx += (wx * speed - vx) * blend;
    vz += (wz * speed - vz) * blend;
    walkAlong(at, vx * h, vz * h, bounds, hop);
    hop = bounds.ground ? floorAt(at.x, at.z, hop, bounds.ground) : 0;
  }
  const leanWanted = sprinting ? 0 : (pressed(input.buttons, BUTTON.leanRight) ? 1 : 0) - (pressed(input.buttons, BUTTON.leanLeft) ? 1 : 0);
  const lean = state.lean + (leanWanted - state.lean) * (1 - Math.exp(-MOVE.lean * dt));
  return fill(out, { ...at, vx, vz, yaw: input.yaw, pitch: input.pitch, stance, hop, vy: 0, slide: 0, lean, held: input.buttons, dive: 0, vault: 0, recover: 0 });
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

/** Walks `at` by `dx` and `dz` round what is in the way, held on the field. */
export function walkAlong(at: Spot, dx: number, dz: number, bounds: Bounds, feet = 0): void {
  dx = clamp(at.x + dx, -bounds.x, bounds.x) - at.x;
  dz = clamp(at.z + dz, -bounds.z, bounds.z) - at.z;
  if (bounds.ground) bounds.ground.walk(at, dx, dz, feet);
  else { at.x += dx; at.z += dz; }
  // Sliding along something slanted can still carry past the edge.
  at.x = clamp(at.x, -bounds.x, bounds.x);
  at.z = clamp(at.z, -bounds.z, bounds.z);
}

/** Moves `at` out of the players it stands in, sliding along cover. Only the one who moves gives way. */
export function giveWay(at: Spot, others: Iterable<Spot>, bounds: Bounds): void {
  for (const other of others) {
    const dx = at.x - other.x, dz = at.z - other.z, d = Math.hypot(dx, dz);
    if (d >= APART) continue;
    const by = Math.min(APART - d, SHOVE);
    // Two on one spot have no way that leads apart, so one is picked.
    if (d < 1e-3) walkAlong(at, by, 0, bounds);
    else walkAlong(at, (dx / d) * by, (dz / d) * by, bounds);
  }
}

function matchStep(state: MoveState, input: Input, dt: number, bounds: Bounds, out: MoveState): MoveState {
  let { vx, vz, hop, vy, slide, lean, stance, dive, vault, recover } = state;
  const held = state.held;
  const at = { x: state.x, z: state.z };
  const { f, x: wx, z: wz } = wish(input);
  const asked = Math.hypot(wx, wz) > 0.1;
  const busy = dive > 0 || vault > 0;

  if (!busy && rose(input.buttons, held, BUTTON.jump)) {
    if (stance === 2) stance = 1;
    else if (hop <= 0 && vy <= 0 && recover <= 0) {
      const [dirX, dirZ] = heading(asked, wx, wz, vx, vz, input.yaw);
      const over = bounds.ground && (asked || Math.hypot(vx, vz) > MOVE.vaultFrom) ? vaultAhead(bounds.ground, bounds, at.x, at.z, dirX, dirZ) : null;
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
    for (let i = 0; i < parts; i++) walkAlong(at, vx * h, vz * h, bounds);
    if (dive <= 0) {
      hop = 0;
      stance = 2;
      recover = MOVE.recover;
    }
  } else if (vault > 0) {
    vault = runDown(vault, dt);
    const t = 1 - vault / MOVE.vault;
    hop = Math.sin(Math.PI * t) * (MOVE.vaultMax + MOVE.vaultClear);
    stance = 0;
    slide = 0;
    vy = 0;
    // Over the cover, not round it: the vault began only because the landing has room.
    at.x += vx * dt;
    at.z += vz * dt;
    if (vault <= 0) hop = 0;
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
      if (run > MOVE.slideFrom) {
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
      walkAlong(at, vx * h, vz * h, bounds);
    }
  }
  if (vault <= 0 && bounds.others) giveWay(at, bounds.others(), bounds);

  const sprinting = sprintHeld && !prone && dive <= 0;
  const leanWanted = ((pressed(input.buttons, BUTTON.leanRight) ? 1 : 0) - (pressed(input.buttons, BUTTON.leanLeft) ? 1 : 0)) * (sprinting ? 0 : 1);
  lean += (leanWanted - lean) * (1 - Math.exp(-MOVE.lean * dt));

  return fill(out, { ...at, vx, vz, yaw: input.yaw, pitch: input.pitch, stance, hop, vy, slide: Math.max(0, slide), lean, held: input.buttons, dive: Math.max(0, dive), vault: Math.max(0, vault), recover: Math.max(0, recover) });
}

/**
 * Eases `who`'s speed toward what a move of `dx`, `dz` metres in `dt` seconds shows. The page poses other players by this
 * speed and the server hits them by it, because cover can hold someone whose own `vx`, `vz` still ask for a full sprint.
 * A metre or more at once is a new place rather than travel.
 */
export function travel(who: { vx: number; vz: number }, dx: number, dz: number, dt: number): void {
  const per = dx * dx + dz * dz < 1 ? 1 / Math.max(dt, 1e-3) : 0, blend = 1 - Math.exp(-14 * dt);
  who.vx += (dx * per - who.vx) * blend;
  who.vz += (dz * per - who.vz) * blend;
}

/**
 * The one movement function: the server decides with it and the browser predicts with it. `out` lets a prediction
 * reuse one object, and may be `state` itself; the server must not pass it, because its history keeps each state.
 * The hub has a plain walk between its walls and over its floors. A match uses the game's pace, jump, slide, kneel, lean, cover, dive and vault.
 */
export function step(state: MoveState, input: Input, dt: number, bounds: Bounds, out = emptyMove(), kind: RoomKind = 'match'): MoveState {
  return kind === 'hub' ? hubStep(state, input, dt, bounds, out) : matchStep(state, input, dt, bounds, out);
}
