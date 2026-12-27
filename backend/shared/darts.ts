// A foam dart's flight, mirrored from the game page's `DART`, `BL` and `solve`; test/mirror.test.ts compares them,
// so change both together. Metres and seconds.

import { gauss } from './rng.ts';

const { PI, atan2, cos, hypot, sin, tan } = Math;
const TAU = 2 * PI;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Darts fall at 35% of true gravity.
export const DART = { m: 0.00102, r: 0.0064, cd: 0.67, g: 0.35 * 9.81 };
/** Darts in a loaded blaster, chamber included. */
export const LOAD = 25;
/** Quadratic drag, per metre. */
const DRAG = (0.5 * 1.225 * DART.cd * PI * DART.r ** 2) / DART.m;

/** Seconds between a shot and the start of the bolt's cycle. */
export const BOLT_WAIT = 0.1;

/** v: muzzle speed. back + fwd: the bolt's cycle. stab and reload mirror the game blasters. */
export const BLASTERS = [
  { v: 65, back: 0.15, fwd: 0.15, zero: 12, stab: 1, reload: 1.75, mags: 5 },
  { v: 55, back: 0.1, fwd: 0.09, zero: 9, stab: 1.15, reload: 1.15, mags: 4 },
  { v: 75, back: 0.26, fwd: 0.24, zero: 18, stab: 0.55, reload: 2.05, mags: 4 },
];

export interface Vec { x: number; y: number; z: number }

export interface DartHook { c: number; a: number; sp: number; t: number; live: boolean }

/** The launch pitch that brings a dart back to the muzzle's own height `r` metres away. */
function solve(r: number, v0: number): number {
  let a = 0;
  for (let it = 0; it < 7; it++) {
    let x = 0, y = 0, t = 0, vx = v0 * cos(a), vy = v0 * sin(a);
    const h = 0.012;
    while (x < r && t < 2.6) {
      const s = hypot(vx, vy);
      vx -= DRAG * s * vx * h;
      vy -= (DRAG * s * vy + DART.g) * h;
      x += vx * h;
      y += vy * h;
      t += h;
    }
    if (Math.abs(y) < 0.02) break;
    a = Math.max(-1.3, Math.min(0.8, a - (y / Math.max(r, 1)) * 0.85));
  }
  return atan2(sin(a), cos(a));
}

const LIFT = BLASTERS.map((b) => tan(solve(b.zero, b.v)));

/** Hook parameters for one shot, drawn like the game page's `fireDart`. */
export function rollDart(stab: number, next: () => number): Omit<DartHook, 't' | 'live'> {
  const hook = next() < 0.2;
  const c = (hook ? mix(0.014, 0.036, next()) : Math.abs(gauss(next)) * 0.0022) * stab;
  const a = next() * TAU;
  const sp = (hook ? 0.8 : 3) * (next() < 0.5 ? -1 : 1);
  return { c, a, sp };
}

/** Aim spread matching `gun.spread`: hip .004, scoped .0025, crouch and kneel .85, prone .8, move .0015 from 1 m/s, jump .01. */
export function aimSpread(blaster: number, ads: number, groundSpeed: number, stance: number, air = false): number {
  let sp = mix(0.004, 0.0025, ads);
  if (stance === 1 || stance === 3) sp *= 0.85;
  else if (stance === 2) sp *= 0.8;
  if (groundSpeed >= 1) sp += 0.0015;
  if (air) sp += 0.01;
  return sp * (blaster === 2 ? 0.6 : 1);
}

/** Aim spread and muzzle-speed jitter from look angles; matches `gun.fire` without muzzle occlusion. */
export function velocityFromLook(
  blaster: number,
  yaw: number,
  pitch: number,
  ads: number,
  groundSpeed: number,
  next: () => number,
  stance = 0,
  air = false,
): Vec {
  let x = -sin(yaw) * cos(pitch);
  let z = -cos(yaw) * cos(pitch);
  let y = sin(pitch) + LIFT[blaster] * hypot(x, z);
  const sp = aimSpread(blaster, ads, groundSpeed, stance, air);
  x += gauss(next) * sp;
  y += gauss(next) * sp;
  z += gauss(next) * sp;
  const len = hypot(x, y, z);
  x /= len;
  y /= len;
  z /= len;
  const speed = BLASTERS[blaster].v * (1 + gauss(next) * 0.025);
  return { x: x * speed, y: y * speed, z: z * speed };
}

/** The velocity of a dart from `blaster` aimed along a look direction, raised as the sight is. */
export function launch(blaster: number, yaw: number, pitch: number): Vec {
  const x = -sin(yaw) * cos(pitch);
  const z = -cos(yaw) * cos(pitch);
  const y = sin(pitch) + LIFT[blaster] * hypot(x, z);
  const scale = BLASTERS[blaster].v / hypot(x, y, z);
  return { x: x * scale, y: y * scale, z: z * scale };
}

/** Advances a dart by `h` seconds in place: drag, gravity, and optional hooking lift while `hook.live`. */
export function stepDart(position: Vec, velocity: Vec, hook: DartHook, h: number): void {
  hook.t += h;
  const rx = velocity.x;
  const ry = velocity.y;
  const rz = velocity.z;
  const s = hypot(rx, ry, rz);
  const k = DRAG * s;
  let ax = -k * rx;
  let ay = -k * ry - DART.g;
  let az = -k * rz;
  if (hook.live && s > 3) {
    hook.a += hook.sp * h;
    const l = hypot(rx, rz) || 1;
    const ux = -rz / l;
    const uz = rx / l;
    const vx = (-ry * rx) / (s * l);
    const vy = l / s;
    const vz = (-ry * rz) / (s * l);
    const L = hook.c * s * s * Math.min(1, hook.t * 5);
    const ca = cos(hook.a);
    const sa = sin(hook.a);
    ax += L * (ux * ca + vx * sa);
    ay += L * vy * sa;
    az += L * (uz * ca + vz * sa);
  }
  velocity.x += ax * h;
  velocity.y += ay * h;
  velocity.z += az * h;
  position.x += velocity.x * h;
  position.y += velocity.y * h;
  position.z += velocity.z * h;
}

/** Drag and gravity only, without hooking lift. */
export function fly(position: Vec, velocity: Vec, h: number): void {
  stepDart(position, velocity, { c: 0, a: 0, sp: 0, t: 0, live: false }, h);
}

/** Seconds a change of blaster takes. The one in hand changes halfway. */
export const SWAP = 0.5;

export interface Ammo { mag: number; chamber: boolean; spare: number }

/** Every blaster loaded, as the game page's `gun.refill` leaves them. */
export const newAmmo = (): Ammo[] => BLASTERS.map(({ mags }) => ({ mag: LOAD - 1, chamber: true, spare: mags }));
