// A foam dart's shot and flight, from the numbers in config.ts. The page rolls and spreads its darts here too, and flies them
// with its own `dartForces` and `solve`; test/mirror.test.ts compares those, so change both together. Metres and seconds.

import { BLASTERS, DART, HOOK, LOAD, SPEED_JITTER, SPREAD } from './config.ts';
import { gauss } from './rng.ts';

const { PI, atan2, cos, hypot, sin, tan } = Math;
const TAU = 2 * PI;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Quadratic drag, per metre. */
export const DRAG = (0.5 * 1.225 * DART.cd * PI * DART.r ** 2) / DART.m;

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

/** Hook parameters for one shot. The order of the draws decides what a seed gives, so keep it. */
export function rollDart(stab: number, next: () => number): Omit<DartHook, 't' | 'live'> {
  const hook = next() < HOOK.share;
  const c = (hook ? mix(HOOK.least, HOOK.most, next()) : Math.abs(gauss(next)) * HOOK.stray) * stab;
  const a = next() * TAU;
  const sp = (hook ? HOOK.roll : HOOK.fastRoll) * (next() < 0.5 ? -1 : 1);
  return { c, a, sp };
}

/** Aim error. `stance` is 0 standing, 1 crouched, 2 prone, 3 kneeling; moving counts from 1 m/s. Leaning and popping up add nothing. */
export function aimSpread(blaster: number, ads: number, groundSpeed: number, stance: number, air = false): number {
  let sp = mix(SPREAD.hip, SPREAD.scoped, ads);
  if (stance === 1 || stance === 3) sp *= SPREAD.crouch;
  else if (stance === 2) sp *= SPREAD.prone;
  if (groundSpeed >= 1) sp += SPREAD.moving;
  if (air) sp += SPREAD.air;
  return sp * BLASTERS[blaster].spread;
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
  const speed = BLASTERS[blaster].v * (1 + gauss(next) * SPEED_JITTER);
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

export interface Ammo { mag: number; chamber: boolean; spare: number }

/** Every blaster loaded. */
export const newAmmo = (): Ammo[] => BLASTERS.map(({ mags }) => ({ mag: LOAD - 1, chamber: true, spare: mags }));

/** Approximate a shot's rise and flight time under the same drag and gravity as the dart. */
export function solveDartAim(r: number, dy: number, v0: number): [number, number] {
  let a = Math.atan2(dy, r), t = 0;
  for (let it = 0; it < 7; it++) {
    let x = 0, y = 0, vx = v0 * Math.cos(a), vy = v0 * Math.sin(a);
    t = 0;
    const h = .012;
    while (x < r && t < 2.6) {
      const speed = Math.hypot(vx, vy);
      vx -= DRAG * speed * vx * h;
      vy -= (DRAG * speed * vy + DART.g) * h;
      x += vx * h; y += vy * h; t += h;
    }
    const e = dy - y;
    if (Math.abs(e) < .02) break;
    a = Math.max(-1.3, Math.min(.8, a + e / Math.max(r, 1) * .85));
  }
  return [a, t];
}
