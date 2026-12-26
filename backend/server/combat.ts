// Who a dart tags. Free of Cloudflare imports, like the rest of the match's rules; time is the room's step number.
import { HISTORY_SECONDS, REWIND_MS } from '../shared/config.ts';
import { coverOf } from '../shared/cover.ts';
import {
  BLASTERS,
  DART,
  LOAD,
  newAmmo,
  rollDart,
  stepDart,
  velocityFromLook,
  type DartHook,
  type Vec,
} from '../shared/darts.ts';
import type { MapData } from '../shared/maps.ts';
import type { MoveState } from '../shared/movement.ts';
import { shotRng } from '../shared/rng.ts';
import type { History } from './history.ts';

export interface Target { slot: number; team: number; state: MoveState; history: History }

export interface Shot { blaster: number; yaw: number; pitch: number; viewTick: number; ads?: number }

export interface Hit extends Vec { by: number; slot: number }

/** Eye height standing, crouched and prone, as in the game; a dart leaves from there. */
export const EYE = [1.6, 1.04, 0.42];

/** Kneel uses the crouched body until the hits part gives it its own. A vault uses the crouched body. */
export const bodyOf = (state: { stance: number; vault?: number }) => (state.vault && state.vault > 0 ? 1 : state.stance === 3 ? 1 : state.stance);

// Each body as capsules [forward, height, forward, height, radius] for standing, crouched and prone.
const BODY = [
  [[0, 1.55, 0, 1.65, 0.112], [0, 0.95, 0, 1.35, 0.17], [0, 0.12, 0, 0.9, 0.12]],
  [[0.05, 1.02, 0.05, 1.1, 0.112], [0, 0.55, 0, 0.85, 0.17], [0, 0.17, 0, 0.45, 0.17]],
  [[0.1, 0.4, 0.15, 0.44, 0.112], [-0.1, 0.2, -0.5, 0.2, 0.17], [-0.6, 0.13, -1.45, 0.11, 0.1]],
];

const SUBSTEPS = 4;
/** How finely a flight is tested, so that nothing thinner than a screen is skipped. */
const SAMPLE = 0.025;
const DART_SECONDS = 3;
/** Where the netting stands, past which a dart is gone. */
export const fieldOf = (map: MapData) => ({ x: Math.round((map.fx + 2.2) * 100) / 100, z: Math.round((map.fz + 2.2) * 100) / 100 });
// Held-up messages arrive together, so a dart may follow the last one a little early.
const EARLY_SECONDS = 0.1;

interface ShooterAmmo {
  blaster: number;
  mag: number;
  chamber: boolean;
  spare: number;
  /** Reload progress 0..1, or 0 when idle. */
  rel: number;
  /** The step when the open bolt finishes seating the next dart, or 0 when idle. */
  boltEndsAt: number;
  shots: number;
}

/** Whether `meets` holds anywhere from just past `from` to `to`, looked at finely enough that no cover slips between. */
function along(from: Vec, to: Vec, meets: (p: Vec) => boolean): boolean {
  const samples = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / SAMPLE);
  for (let s = 1; s <= samples; s++) {
    const t = s / samples;
    if (meets({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t })) return true;
  }
  return false;
}

export function inBody(state: MoveState, p: Vec): boolean {
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const forward = (p.x - state.x) * fx + (p.z - state.z) * fz;
  const side = (p.x - state.x) * -fz + (p.z - state.z) * fx;
  const hop = state.hop || 0;
  return BODY[bodyOf(state)].some(([f0, y0, f1, y1, radius]) => {
    const df = f1 - f0, dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((forward - f0) * df + (p.y - hop - y0) * dy) / (df * df + dy * dy)));
    return Math.hypot(forward - f0 - df * t, p.y - hop - y0 - dy * t, side) <= radius + DART.r;
  });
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
function coveredSince(path: Vec[], seen: MoveState, present: MoveState, inCover: ReturnType<typeof coverOf>): boolean {
  const end = path.at(-1)!;
  const dx = present.x - seen.x, dz = present.z - seen.z;
  const dy = (end.y - seen.hop) * (EYE[bodyOf(present)] / EYE[bodyOf(seen)]) + present.hop - end.y;
  const lengths = path.map((p, i) => (i ? Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y, p.z - path[i - 1].z) : 0));
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let travelled = 0;
  const bent = path.map((p, i) => {
    travelled += lengths[i];
    const t = travelled / total;
    return { x: p.x + dx * t, y: p.y + dy * t, z: p.z + dz * t };
  });
  return bent.some((p, i) => i > 0 && along(bent[i - 1], p, (q) => inCover(q.x, q.y, q.z)));
}

interface Dart {
  by: number;
  team: number;
  position: Vec;
  velocity: Vec;
  hook: DartHook;
  lag: number;
  age: number;
  path: Vec[];
}

export class Combat {
  private darts: Dart[] = [];
  private ammo = new Map<number, ShooterAmmo>();
  private tickHz: number;

  private inCover: ReturnType<typeof coverOf>;
  private field: ReturnType<typeof fieldOf>;

  constructor(tickHz: number, map: MapData) {
    this.tickHz = tickHz;
    this.inCover = coverOf(map);
    this.field = fieldOf(map);
  }

  /** Darts left in the magazine and chamber, as the game HUD counts them. */
  dartCount(slot: number): number {
    const state = this.ammo.get(slot);
    if (!state) return LOAD;
    return state.mag + (state.chamber ? 1 : 0);
  }

  /** Starts a magazine change like the game page's reload key. */
  reload(slot: number): boolean {
    const state = this.ensure(slot, this.ammo.get(slot)?.blaster ?? 0);
    if (state.rel > 0 || state.spare <= 0 || state.mag + (state.chamber ? 1 : 0) >= LOAD) return false;
    state.rel = 1e-4;
    return true;
  }

  /** False when nothing left the muzzle: empty chamber, bolt, reload, or no dart available. */
  fire(shooter: { slot: number; team: number; state: MoveState }, shot: Shot, now: number): boolean {
    const ammo = this.ensure(shooter.slot, shot.blaster);
    if (ammo.rel > 0 && ammo.rel < 1) return false;
    if (now < ammo.boltEndsAt - EARLY_SECONDS * this.tickHz) return false;
    if (!ammo.chamber) return false;
    if (shooter.state.dive > 0 || shooter.state.vault > 0 || shooter.state.recover > 0) return false;

    const { back, fwd, stab } = BLASTERS[shot.blaster];
    const groundSpeed = Math.hypot(shooter.state.vx, shooter.state.vz);
    const rng = shotRng(shooter.slot, ammo.shots);
    const air = shooter.state.hop > 0 || shooter.state.vy > 0;
    const velocity = velocityFromLook(shot.blaster, shot.yaw, shot.pitch, shot.ads ?? 0, groundSpeed, rng, shooter.state.stance, air);
    const hookRoll = rollDart(stab, rng);
    const hook: DartHook = { ...hookRoll, t: 0, live: true };

    ammo.chamber = false;
    ammo.boltEndsAt = Math.max(ammo.boltEndsAt, now) + (back + fwd) * this.tickHz;
    ammo.shots++;

    const position = { x: shooter.state.x, y: EYE[bodyOf(shooter.state)] + (shooter.state.hop || 0), z: shooter.state.z };
    this.darts.push({
      by: shooter.slot, team: shooter.team, position, velocity, hook,
      lag: rewindSteps(now, shot.viewTick, this.tickHz), age: 0, path: [{ ...position }],
    });
    return true;
  }

  /** Flies every dart through step `tick`. `targets` are those who can be tagged; a tagged one is left to the caller to remove. */
  step(tick: number, targets: Target[]): Hit[] {
    this.advanceAmmo(tick);
    const hits: Hit[] = [];
    this.darts = this.darts.filter((dart) => this.advance(dart, tick, targets, hits));
    return hits;
  }

  private ensure(slot: number, blaster: number): ShooterAmmo {
    let state = this.ammo.get(slot);
    if (!state) {
      state = { ...newAmmo(blaster), rel: 0, boltEndsAt: 0, shots: 0 };
      this.ammo.set(slot, state);
    } else if (state.blaster !== blaster) {
      state = { ...newAmmo(blaster), rel: 0, boltEndsAt: state.boltEndsAt, shots: state.shots };
      this.ammo.set(slot, state);
    }
    return state;
  }

  private advanceAmmo(tick: number): void {
    const h = 1 / this.tickHz;
    for (const ammo of this.ammo.values()) {
      const { reload: reloadSeconds } = BLASTERS[ammo.blaster];
      if (ammo.rel > 0) {
        const was = ammo.rel;
        ammo.rel = Math.min(1, ammo.rel + h / reloadSeconds);
        const crossed = (q: number) => was < q && ammo.rel >= q;
        if (crossed(0.18)) ammo.mag = 0;
        if (crossed(0.68)) {
          ammo.mag = LOAD - (ammo.chamber ? 1 : 0);
          ammo.spare--;
        }
        if (ammo.rel >= 1) {
          ammo.rel = 0;
          if (!ammo.chamber) {
            const { back, fwd } = BLASTERS[ammo.blaster];
            ammo.boltEndsAt = Math.max(ammo.boltEndsAt, tick) + (back + fwd) * this.tickHz;
          }
        }
      }

      if (!ammo.chamber && ammo.rel <= 0 && tick >= ammo.boltEndsAt && ammo.mag > 0) {
        ammo.mag--;
        ammo.chamber = true;
      }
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
      const stopped = along(from, to, (p) => {
        if (p.y < 0 || Math.abs(p.x) > this.field.x || Math.abs(p.z) > this.field.z || this.inCover(p.x, p.y, p.z)) return true;
        const found = enemies.find((enemy) => inBody(enemy.seen, p));
        if (!found) return false;
        if (!coveredSince([...dart.path, p], found.seen, found.target.state, this.inCover)) hits.push({ by: dart.by, slot: found.target.slot, ...p });
        return true;
      });
      if (stopped) return false;
      dart.path.push({ ...to });
    }
    dart.age += 1 / this.tickHz;
    return dart.age < DART_SECONDS;
  }
}
