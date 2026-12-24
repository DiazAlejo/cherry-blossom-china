// Who a dart tags. Free of Cloudflare imports, like the rest of the match's rules; time is the room's step number.
import { HISTORY_SECONDS, REWIND_MS } from '../shared/config.ts';
import { inCover } from '../shared/cover.ts';
import { BLASTERS, DART, fly, launch, type Vec } from '../shared/darts.ts';
import type { MoveState } from '../shared/movement.ts';
import type { History } from './history.ts';

export interface Target { slot: number; team: number; state: MoveState; history: History }

export interface Shot { blaster: number; yaw: number; pitch: number; viewTick: number }

export interface Hit extends Vec { by: number; slot: number }

/** Eye height standing, crouched and prone, as in the game; a dart leaves from there. */
export const EYE = [1.6, 1.04, 0.42];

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
export const FIELD = { x: 25.06, z: 20.49 };
// Held-up messages arrive together, so a dart may follow the last one a little early.
const EARLY_SECONDS = 0.1;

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
  return BODY[state.stance].some(([f0, y0, f1, y1, radius]) => {
    const df = f1 - f0, dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((forward - f0) * df + (p.y - y0) * dy) / (df * df + dy * dy)));
    return Math.hypot(forward - f0 - df * t, p.y - y0 - dy * t, side) <= radius + DART.r;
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
function coveredSince(path: Vec[], seen: MoveState, present: MoveState): boolean {
  const end = path.at(-1)!;
  const dx = present.x - seen.x, dz = present.z - seen.z;
  const dy = end.y * (EYE[present.stance] / EYE[seen.stance] - 1);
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

interface Dart { by: number; team: number; position: Vec; velocity: Vec; lag: number; age: number; path: Vec[] }

export class Combat {
  private darts: Dart[] = [];
  /** The step at which each shooter's blaster has cycled again. */
  private ready = new Map<number, number>();
  private tickHz: number;

  constructor(tickHz: number) {
    this.tickHz = tickHz;
  }

  /** False when the blaster has not cycled yet, so no dart left it. */
  fire(shooter: { slot: number; team: number; state: MoveState }, shot: Shot, now: number): boolean {
    const next = this.ready.get(shooter.slot) ?? 0;
    if (now < next - EARLY_SECONDS * this.tickHz) return false;
    const { back, fwd } = BLASTERS[shot.blaster];
    this.ready.set(shooter.slot, Math.max(next, now) + (back + fwd) * this.tickHz);
    const position = { x: shooter.state.x, y: EYE[shooter.state.stance], z: shooter.state.z };
    this.darts.push({
      by: shooter.slot, team: shooter.team, position, velocity: launch(shot.blaster, shot.yaw, shot.pitch),
      lag: rewindSteps(now, shot.viewTick, this.tickHz), age: 0, path: [{ ...position }],
    });
    return true;
  }

  /** Flies every dart through step `tick`. `targets` are those who can be tagged; a tagged one is left to the caller to remove. */
  step(tick: number, targets: Target[]): Hit[] {
    const hits: Hit[] = [];
    this.darts = this.darts.filter((dart) => this.advance(dart, tick, targets, hits));
    return hits;
  }

  /** Returns whether the dart is still in the air. */
  private advance(dart: Dart, tick: number, targets: Target[], hits: Hit[]): boolean {
    const enemies = targets
      .filter((t) => t.team !== dart.team && !hits.some((hit) => hit.slot === t.slot))
      .map((t) => ({ target: t, seen: t.history.at(tick - dart.lag) ?? t.state }));
    const h = 1 / this.tickHz / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      const from = { ...dart.position };
      fly(dart.position, dart.velocity, h);
      const to = dart.position;
      const stopped = along(from, to, (p) => {
        if (p.y < 0 || Math.abs(p.x) > FIELD.x || Math.abs(p.z) > FIELD.z || inCover(p.x, p.y, p.z)) return true;
        const found = enemies.find((enemy) => inBody(enemy.seen, p));
        if (!found) return false;
        if (!coveredSince([...dart.path, p], found.seen, found.target.state)) hits.push({ by: dart.by, slot: found.target.slot, ...p });
        return true;
      });
      if (stopped) return false;
      dart.path.push({ ...to });
    }
    dart.age += 1 / this.tickHz;
    return dart.age < DART_SECONDS;
  }
}
