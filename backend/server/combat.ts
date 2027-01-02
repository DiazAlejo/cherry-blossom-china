// Who a dart tags. Free of Cloudflare imports, like the rest of the match's rules; time is the room's step number.
import {
  BLASTERS, DART, EYES, HISTORY_SECONDS, KNEE_DOWN, LEAN, LOAD, RELOAD, REWIND_MS, ROUND, SWAP, TRIGGER,
} from '../shared/config.ts';
import {
  newAmmo,
  rollDart,
  stepDart,
  velocityFromLook,
  type Ammo,
  type DartHook,
  type Vec,
} from '../shared/darts.ts';
import type { MapData } from '../shared/maps.ts';
import type { MoveState } from '../shared/movement.ts';
import { groundOf, type Ground } from '../shared/physics.ts';
import { newSecret, shotRng } from '../shared/rng.ts';
import type { History } from './history.ts';

export interface Target { slot: number; team: number; state: MoveState; history: History }

export interface Shot { blaster: number; yaw: number; pitch: number; viewTick: number; ads?: number }

export interface Hit extends Vec { by: number; slot: number }

/** Eye height standing, crouched, prone, kneeling and sliding; a dart leaves from there. */
export const EYE = [EYES.stand, EYES.crouch, EYES.prone, EYES.kneel, EYES.slide];

/** Which entry of EYE and BODY a player is in. A vault uses the crouched one. */
export function bodyOf({ stance, vault, slide, vx, vz }: Pick<MoveState, 'stance' | 'vault' | 'slide' | 'vx' | 'vz'>): number {
  if (vault > 0) return 1;
  if (slide > 0) return 4;
  return stance === 3 && Math.hypot(vx, vz) > KNEE_DOWN ? 1 : stance;
}

/**
 * Each body as head, trunk and legs, measured from the drawn soldier, in the order of EYE. A part is a capsule between two points
 * [forward, height, aside], where `aside` is how far a full lean carries that point: the feet stay where they are.
 */
export const BODY = [
  [{ a: [0.1, 1.5, 0.325], b: [0.13, 1.59, 0.345], r: 0.112 }, { a: [0, 0.95, 0.2], b: [0, 1.35, 0.285], r: 0.17 }, { a: [0, 0.12, 0], b: [0, 0.9, 0.19], r: 0.12 }],
  [{ a: [0.25, 1.04, 0.315], b: [0.28, 1.13, 0.335], r: 0.112 }, { a: [0.05, 0.55, 0.2], b: [0.13, 0.87, 0.26], r: 0.17 }, { a: [0, 0.17, 0], b: [0, 0.45, 0.18], r: 0.17 }],
  [{ a: [0.1, 0.4, 0.255], b: [0.15, 0.44, 0.275], r: 0.112 }, { a: [-0.1, 0.2, 0.21], b: [-0.5, 0.2, 0.17], r: 0.17 }, { a: [-0.6, 0.13, 0.15], b: [-1.45, 0.11, 0], r: 0.1 }],
  [{ a: [0.07, 1.1, 0.325], b: [0.1, 1.19, 0.345], r: 0.112 }, { a: [-0.04, 0.55, 0.2], b: [0.01, 0.93, 0.27], r: 0.17 }, { a: [-0.25, 0.17, 0], b: [0.3, 0.4, 0.07], r: 0.17 }],
  [{ a: [-0.03, 0.89, 0.33], b: [0, 0.98, 0.345], r: 0.112 }, { a: [-0.04, 0.36, 0.2], b: [-0.08, 0.76, 0.28], r: 0.17 }, { a: [0, 0.3, 0.19], b: [0.65, 0.17, 0], r: 0.14 }],
];

const SUBSTEPS = 4;
/** How finely a flight is tested against bodies, whose thinnest part is 20 cm through. */
const SAMPLE = 0.025;
const DART_SECONDS = 3;
/** Where the netting stands, past which a dart is gone. */
export const fieldOf = (map: MapData) => ({ x: Math.round((map.fx + 2.2) * 100) / 100, z: Math.round((map.fz + 2.2) * 100) / 100 });
// Held-up messages arrive together, so whatever the page does once a bolt, a change or a reload is over may arrive a
// little early. The bolt's clock runs from when it was due, so coming early never makes the next dart sooner.
const EARLY_SECONDS = 0.1;

interface Shooter {
  /** The blaster in hand, and the one a change under way is bringing up; the same when there is none. */
  held: number;
  next: number;
  swapEndsAt: number;
  ammo: Ammo[];
  /** Reload progress 0..1, or 0 when idle. */
  rel: number;
  /** The step when the open bolt finishes seating the next dart, or 0 when idle. */
  boltEndsAt: number;
  shots: number;
  /** Darts this player may still fire in the point under way. */
  dartsLeft: number;
}

/** Whether `meets` holds anywhere from just past `from` to `to`, looked at finely enough that no body slips between. */
function along(from: Vec, to: Vec, meets: (p: Vec, t: number) => boolean): boolean {
  const samples = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / SAMPLE);
  for (let s = 1; s <= samples; s++) {
    const t = s / samples;
    if (meets({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t }, t)) return true;
  }
  return false;
}

/** Where on a body a point is: which part, and how far along it from 0 to 1. Null when it is not on the body. */
function partAt(state: MoveState, p: Vec): { part: number; t: number } | null {
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const forward = (p.x - state.x) * fx + (p.z - state.z) * fz;
  const side = (p.x - state.x) * -fz + (p.z - state.z) * fx;
  const hop = state.hop || 0;
  for (const [part, { a, b, r }] of BODY[bodyOf(state)].entries()) {
    const s0 = a[2] * state.lean;
    const df = b[0] - a[0], dy = b[1] - a[1], ds = b[2] * state.lean - s0;
    const t = Math.max(0, Math.min(1, ((forward - a[0]) * df + (p.y - hop - a[1]) * dy + (side - s0) * ds) / (df * df + dy * dy + ds * ds)));
    if (Math.hypot(forward - a[0] - df * t, p.y - hop - a[1] - dy * t, side - s0 - ds * t) <= r + DART.r) return { part, t };
  }
  return null;
}

export const inBody = (state: MoveState, p: Vec): boolean => partAt(state, p) !== null;

/** How far a lean has carried one place on a body, along x and z. */
function leanedBy(state: MoveState, { part, t }: { part: number; t: number }): [number, number] {
  const { a, b } = BODY[bodyOf(state)][part];
  const side = state.lean * (a[2] + (b[2] - a[2]) * t);
  return [side * Math.cos(state.yaw), -side * Math.sin(state.yaw)];
}

/**
 * How many steps back a shooter's targets are judged. A view past the rewind limit is held to it; one older than
 * the history, after a long freeze, or one from the future is judged on the newest positions.
 */
export function rewindSteps(now: number, viewTick: number, tickHz: number): number {
  const age = now - viewTick;
  if (age < 0 || age > HISTORY_SECONDS * tickHz) return 0;
  return Math.min(age, (REWIND_MS * tickHz) / 1000);
}

/**
 * Whether cover now stands between the muzzle and where the target has since got to. The dart's own path, bent to
 * end on the same part of the present body, keeps its arc, so a target that has not moved is never refused.
 */
function coveredSince(path: Vec[], seen: MoveState, present: MoveState, ground: Ground): boolean {
  const end = path.at(-1)!;
  const struck = partAt(seen, end)!;
  const [seenX, seenZ] = leanedBy(seen, struck), [presentX, presentZ] = leanedBy(present, struck);
  const dx = present.x + presentX - seen.x - seenX, dz = present.z + presentZ - seen.z - seenZ;
  const dy = (end.y - seen.hop) * (EYE[bodyOf(present)] / EYE[bodyOf(seen)]) + present.hop - end.y;
  const lengths = path.map((p, i) => (i ? Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y, p.z - path[i - 1].z) : 0));
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let travelled = 0;
  const bent = path.map((p, i) => {
    travelled += lengths[i];
    const t = travelled / total;
    return { x: p.x + dx * t, y: p.y + dy * t, z: p.z + dz * t };
  });
  return bent.some((p, i) => i > 0 && ground.meets(bent[i - 1], p) <= 1);
}

interface Dart {
  by: number;
  team: number;
  position: Vec;
  velocity: Vec;
  hook: DartHook;
  lag: number;
  /** The last step it was flown through. */
  tick: number;
  age: number;
  path: Vec[];
  dodged: number;
}

export class Combat {
  private darts: Dart[] = [];
  private shooters = new Map<number, Shooter>();
  private tickHz: number;
  private secret: Uint32Array;

  private ground: Ground;
  private field: ReturnType<typeof fieldOf>;

  /** `secret` is given only by tests, which need the same darts on every run. */
  constructor(tickHz: number, map: MapData, secret = newSecret()) {
    this.tickHz = tickHz;
    this.secret = secret;
    this.ground = groundOf(map);
    this.field = fieldOf(map);
  }

  resetRound(): void {
    this.darts = [];
    for (const [slot, previous] of [...this.shooters]) {
      this.shooters.delete(slot);
      const next = this.shooter(slot);
      next.held = next.next = previous.next;
      next.shots = previous.shots;
    }
  }

  *visibleDarts() {
    for (const d of this.darts) yield {
      live: true, team: d.team, p: d.position, v: d.velocity,
      get dk() { return d.dodged; }, set dk(bits: number) { d.dodged = bits; },
    };
  }

  forget(slot: number): void { this.shooters.delete(slot); }

  dartsLeft(slot: number): number { return this.shooters.get(slot)?.dartsLeft ?? ROUND.darts; }

  /** Starts a magazine change like the game page's reload key. */
  reload(slot: number, now: number): boolean {
    const shooter = this.shooter(slot);
    this.finishReload(shooter, now);
    if (shooter.rel > 0 || this.swapping(shooter, now)) return false;
    if (this.boltOver(shooter, now)) this.closeBolt(shooter.ammo[shooter.held]);
    const { mag, chamber, spare } = shooter.ammo[shooter.held];
    if (spare <= 0 || mag + (chamber ? 1 : 0) >= LOAD) return false;
    shooter.rel = 1e-4;
    return true;
  }

  /** Starts a change of blaster like the game page's `gun.swap`. Each blaster keeps the darts it had. */
  swap(slot: number, blaster: number, now: number): boolean {
    const shooter = this.shooter(slot);
    this.finishReload(shooter, now);
    if (blaster === shooter.next || shooter.rel > 0 || this.swapping(shooter, now)) return false;
    shooter.next = blaster;
    shooter.swapEndsAt = Math.max(shooter.swapEndsAt, now) + SWAP * this.tickHz;
    return true;
  }

  /**
   * Where a dart leaves from: the eye, carried aside by a lean. Where cover is in the way the eye is drawn back toward
   * the body by the same steps as the game page's camera, and all the way when none of them is clear.
   */
  eyeOf(state: MoveState): Vec {
    const y = EYE[bodyOf(state)] + (state.hop || 0);
    const body = { x: state.x, y, z: state.z };
    let side = state.lean * LEAN.side;
    for (let k = 0; k <= 6; k++, side *= 0.7) {
      const eye = { x: state.x + Math.cos(state.yaw) * side, y: y - Math.abs(state.lean) * LEAN.drop, z: state.z - Math.sin(state.yaw) * side };
      if (this.ground.meets(body, eye) > 1) return eye;
    }
    return body;
  }

  /**
   * False when nothing left the muzzle: empty chamber, bolt, reload or a change of blaster. A shot from a blaster that
   * is not in hand only starts the change to it, so a room that missed or refused a change catches up with the player.
   * The dart flies from step `arrived`, when the shot came: the wait for the shooter's inputs must not use up the rewind.
   */
  fire(shooter: { slot: number; team: number; state: MoveState }, shot: Shot, now: number, arrived = now): boolean {
    const gun = this.shooter(shooter.slot);
    if (shot.blaster !== gun.next) {
      this.swap(shooter.slot, shot.blaster, now);
      return false;
    }
    const ammo = gun.ammo[shot.blaster];
    this.finishReload(gun, now);
    if (gun.rel > 0 || this.swapping(gun, now)) return false;
    if (!this.boltOver(gun, now)) return false;
    this.closeBolt(ammo);
    if (!ammo.chamber || !gun.dartsLeft) return false;
    if (shooter.state.dive > 0 || shooter.state.vault > 0 || shooter.state.recover > 0) return false;

    const { back, fwd, stab } = BLASTERS[shot.blaster];
    const groundSpeed = Math.hypot(shooter.state.vx, shooter.state.vz);
    const rng = shotRng(this.secret, shooter.slot, gun.shots);
    const air = shooter.state.hop > 0 || shooter.state.vy > 0;
    const velocity = velocityFromLook(shot.blaster, shot.yaw, shot.pitch, shot.ads ?? 0, groundSpeed, rng, shooter.state.stance, air);
    const hookRoll = rollDart(stab, rng);
    const hook: DartHook = { ...hookRoll, t: 0, live: true };

    ammo.chamber = false;
    gun.boltEndsAt = Math.max(gun.boltEndsAt, now) + (TRIGGER.rest + back + fwd) * this.tickHz;
    gun.shots++;
    gun.dartsLeft--;

    const position = this.eyeOf(shooter.state);
    this.darts.push({
      by: shooter.slot, team: shooter.team, position, velocity, hook,
      lag: rewindSteps(arrived, shot.viewTick, this.tickHz), tick: arrived, age: 0, path: [{ ...position }], dodged: 0,
    });
    return true;
  }

  /** Flies every dart through step `tick`. `targets` are those who can be tagged; a tagged one is left to the caller to remove. */
  step(tick: number, targets: Target[]): Hit[] {
    this.advanceBlasters(tick);
    const hits: Hit[] = [];
    this.darts = this.darts.filter((dart) => {
      while (dart.tick < tick) if (!this.advance(dart, ++dart.tick, targets, hits)) return false;
      return true;
    });
    return hits;
  }

  private shooter(slot: number): Shooter {
    let shooter = this.shooters.get(slot);
    if (!shooter) {
      shooter = { held: 0, next: 0, swapEndsAt: 0, ammo: newAmmo(), rel: 0, boltEndsAt: 0, shots: 0, dartsLeft: ROUND.darts };
      this.shooters.set(slot, shooter);
    }
    return shooter;
  }

  private swapping(shooter: Shooter, now: number): boolean {
    return now < shooter.swapEndsAt - EARLY_SECONDS * this.tickHz;
  }

  /** Ends a reload with no more than the allowance for held-up messages to go. */
  private finishReload(shooter: Shooter, now: number): void {
    const left = (1 - shooter.rel) * BLASTERS[shooter.held].reload;
    if (shooter.rel > 0 && left <= EARLY_SECONDS) this.endReload(shooter, now + left * this.tickHz);
  }

  /** `due` is the step when the reload is over, from which an empty chamber's bolt runs. */
  private endReload(shooter: Shooter, due: number): void {
    const { back, fwd } = BLASTERS[shooter.held];
    shooter.rel = 0;
    shooter.boltEndsAt = Math.max(shooter.boltEndsAt, due) + (shooter.ammo[shooter.held].chamber ? 0 : (back + fwd) * this.tickHz);
  }

  private boltOver(shooter: Shooter, now: number): boolean {
    return now >= shooter.boltEndsAt - EARLY_SECONDS * this.tickHz;
  }

  private closeBolt(ammo: Ammo): void {
    if (ammo.chamber || ammo.mag <= 0) return;
    ammo.mag--;
    ammo.chamber = true;
  }

  private advanceBlasters(tick: number): void {
    for (const shooter of this.shooters.values()) {
      const halfway = shooter.swapEndsAt - (SWAP / 2) * this.tickHz;
      if (shooter.held !== shooter.next && tick >= halfway) {
        shooter.held = shooter.next;
        const { mag, chamber } = shooter.ammo[shooter.held];
        const { back, fwd } = BLASTERS[shooter.held];
        // One put away before its bolt closed closes it now, while it is still coming up.
        shooter.boltEndsAt = Math.max(shooter.swapEndsAt, halfway + (chamber || !mag ? 0 : (back + fwd) * this.tickHz));
      }

      const ammo = shooter.ammo[shooter.held];
      const { reload } = BLASTERS[shooter.held];
      if (shooter.rel > 0) {
        const was = shooter.rel;
        shooter.rel = Math.min(1, shooter.rel + 1 / this.tickHz / reload);
        const crossed = (q: number) => was < q && shooter.rel >= q;
        if (crossed(RELOAD.out)) ammo.mag = 0;
        if (crossed(RELOAD.home)) {
          ammo.mag = LOAD - (ammo.chamber ? 1 : 0);
          ammo.spare--;
        }
        if (shooter.rel >= 1) this.endReload(shooter, tick);
      }

      if (shooter.rel <= 0 && tick >= shooter.boltEndsAt) this.closeBolt(ammo);
    }
  }

  /** Returns whether the dart is still in the air. */
  private advance(dart: Dart, tick: number, targets: Target[], hits: Hit[]): boolean {
    const enemies = targets
      .filter((t) => t.team !== dart.team && !hits.some((hit) => hit.slot === t.slot))
      .map((t) => ({ target: t, seen: t.history.at(tick - dart.lag) ?? t.state }));
    const h = 1 / this.tickHz / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      const from = { ...dart.position };
      stepDart(dart.position, dart.velocity, dart.hook, h);
      const to = dart.position;
      const cover = this.ground.meets(from, to);
      const stopped = along(from, to, (p, t) => {
        if (p.y < 0 || Math.abs(p.x) > this.field.x || Math.abs(p.z) > this.field.z || t >= cover) return true;
        const found = enemies.find((enemy) => inBody(enemy.seen, p));
        if (!found) return false;
        if (!coveredSince([...dart.path, p], found.seen, found.target.state, this.ground)) hits.push({ by: dart.by, slot: found.target.slot, ...p });
        return true;
      });
      if (stopped) return false;
      dart.path.push({ ...to });
    }
    dart.age += 1 / this.tickHz;
    return dart.age < DART_SECONDS;
  }
}
