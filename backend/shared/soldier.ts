// Where the soldier other players see is, for the server's hits. The page draws that soldier and tools/bake-soldier-shape.mjs
// reads it from there, so no place on it is typed here. Left out of browser.ts: a page already has the soldier itself.
import { CARRY_FROM, DART, KNEE_DOWN, MOVE } from './config.ts';
import type { Vec } from './darts.ts';
import type { MoveState } from './movement.ts';
import { PARTS, POSES } from './soldier-shape.ts';

/**
 * One pose at some moments, leans and pitches. A row holds every joint's x, y and z in millimetres from where the player
 * stands, for a soldier facing -z. The pitch runs fastest through the rows, then the lean.
 */
export interface Readings { at: number[]; leans: number[]; pitches: number[]; rows: number[][] }

/**
 * What a player is doing, as others see it: `vx` and `vz` are how fast they get anywhere, which History works out, and
 * `climb` is the seconds a climb of the bell has run.
 */
export type Doing = MoveState & { climb?: number };

/** A place on a soldier: which of the twelve parts, and how far along it from 0 to 1. */
export interface Place { part: number; t: number }

/** Parts 0 and 1, what a bot aims at: the middle of the head, and the chest. */
export const HEAD: Place = { part: 0, t: 0.5 }, CHEST: Place = { part: 1, t: 1 };

/** From this speed, metres a second, the drawn legs step: gait.js. */
const STEPS_FROM = 0.45;
const CENTRE = PARTS[CHEST.part][CHEST.t] * 3;
const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;

/**
 * A row as each joint's [aside, reach, angle] about the chest, in metres and radians, then the chest's height and depth.
 * Arms, head and blaster swing about the chest with the aim, so a blend of these follows them where a straight line
 * between two readings would cut the corner by 24 cm.
 */
export function turned(row: ArrayLike<number>): Float64Array {
  const out = new Float64Array(row.length + 2);
  const y = row[CENTRE + 1] / 1e3, z = row[CENTRE + 2] / 1e3;
  for (let i = 0; i < row.length; i += 3) {
    const dy = row[i + 1] / 1e3 - y, dz = row[i + 2] / 1e3 - z;
    out[i] = row[i] / 1e3;
    out[i + 1] = hypot(dy, dz);
    out[i + 2] = atan2(dz, dy);
  }
  out[row.length] = y;
  out[row.length + 1] = z;
  return out;
}

export function between(a: Float64Array, b: Float64Array, t: number): Float64Array {
  const out = new Float64Array(a.length), joints = a.length - 2;
  for (let i = 0; i < a.length; i++) {
    let d = b[i] - a[i];
    if (i % 3 === 2 && i < joints && abs(d) > PI) d -= 2 * PI * Math.sign(d);
    out[i] = a[i] + d * t;
  }
  return out;
}

/** The joints of a blended row, x, y and z after one another in metres, from where the player stands. */
export function placed(row: Float64Array): Float64Array {
  const joints = row.length - 2, out = new Float64Array(joints);
  for (let i = 0; i < joints; i += 3) {
    out[i] = row[i];
    out[i + 1] = row[joints] + row[i + 1] * cos(row[i + 2]);
    out[i + 2] = row[joints + 1] + row[i + 1] * sin(row[i + 2]);
  }
  return out;
}

interface Pose { at: number[]; leans: number[]; pitches: number[]; rows: Float64Array[]; reach: number }

function pose({ at, leans, pitches, rows }: Readings): Pose {
  const all = rows.map(turned), joints = rows[0].length;
  const most = (i: number) => max(...all.map((row) => abs(row[i])));
  const depth = most(joints + 1);
  // Every blend of two readings lies within the largest of each number, so nothing of the soldier is ever past this.
  const reach = max(...PARTS.flatMap(([a, b, r]) => [a, b].map((j) => hypot(most(j * 3), depth + most(j * 3 + 1)) + r)));
  return { at, leans, pitches, rows: all, reach: reach + DART.r };
}

const READ = Object.fromEntries(Object.entries(POSES).map(([name, readings]) => [name, pose(readings)])) as Record<keyof typeof POSES, Pose>;

/**
 * The seconds left in a free slide once it has slowed to `speed`. The blaster comes up as a slide slows, so one that cover
 * stops early is already posed like the end of a free one.
 */
const slowedTo = (speed: number) => MOVE.slide - Math.log(MOVE.slideSpeed / speed) / MOVE.slideDrag;

/** The pose the page draws, and how far into it: in seconds left of a move, in a climb's seconds, or in a jump's speed upward. */
function poseOf(s: Doing): [Pose, number] {
  if (s.climb !== undefined) return [READ.climb, s.climb];
  if (s.vault > 0) return [READ.vault, s.vault];
  if (s.dive > 0) return [READ.dive, s.dive];
  if (s.recover > 0) return [READ.recover, s.recover];
  const speed = hypot(s.vx, s.vz);
  if (s.slide > 0) return [READ.slide, speed > CARRY_FROM ? s.slide : min(s.slide, slowedTo(speed))];
  const steps = speed > STEPS_FROM;
  if (s.stance === 2) return [steps ? READ.crawl : READ.prone, 0];
  if (s.hop > 0) return [speed > CARRY_FROM ? READ.leap : READ.hop, s.vy];
  if (s.stance === 3 && speed <= KNEE_DOWN) return [READ.kneel, 0];
  if (s.stance > 0) return [steps ? READ.sneak : READ.crouch, 0];
  return [speed > CARRY_FROM ? READ.sprint : steps ? READ.walk : READ.stand, 0];
}

/** The reading at or before `v`, and how far it is on the way to the next. Past either end it stays at that end. */
function find(keys: number[], v: number): [number, number] {
  if (keys.length === 1 || v <= keys[0]) return [0, 0];
  let i = 0;
  while (i < keys.length - 2 && v > keys[i + 1]) i++;
  return [i, min(1, (v - keys[i]) / (keys[i + 1] - keys[i]))];
}

/** One player's twelve hit parts at one moment, built the first time a dart comes near. */
export class Body {
  private state: Doing;
  private pose: Pose;
  private moment: number;
  private joints: Float64Array | null = null;

  constructor(state: Doing) {
    this.state = state;
    [this.pose, this.moment] = poseOf(state);
  }

  /** False when no part can be met on the way from `from` to `to`, which is known without building the body. */
  near(from: Vec, to: Vec): boolean {
    const { x, z } = this.state, dx = to.x - from.x, dz = to.z - from.z;
    const t = max(0, min(1, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)));
    return hypot(from.x + dx * t - x, from.z + dz * t - z) <= this.pose.reach;
  }

  /** The first part a dart at `p` touches, head first, or null. */
  meets(p: Vec): Place | null {
    const q = this.built();
    for (let part = 0; part < PARTS.length; part++) {
      const [a, b, r] = PARTS[part], i = a * 3, k = b * 3;
      const dx = q[k] - q[i], dy = q[k + 1] - q[i + 1], dz = q[k + 2] - q[i + 2];
      const px = p.x - q[i], py = p.y - q[i + 1], pz = p.z - q[i + 2];
      const t = max(0, min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
      if (hypot(px - dx * t, py - dy * t, pz - dz * t) <= r + DART.r) return { part, t };
    }
    return null;
  }

  at({ part, t }: Place): Vec {
    const q = this.built(), i = PARTS[part][0] * 3, k = PARTS[part][1] * 3;
    return { x: q[i] + (q[k] - q[i]) * t, y: q[i + 1] + (q[k + 1] - q[i + 1]) * t, z: q[i + 2] + (q[k + 2] - q[i + 2]) * t };
  }

  /** The joints in the world. */
  private built(): Float64Array {
    if (this.joints) return this.joints;
    const { at, leans, pitches, rows } = this.pose, { x, z, yaw, hop, climb } = this.state;
    const [m, mt] = find(at, this.moment), [l, lt] = find(leans, this.state.lean), [p, pt] = find(pitches, this.state.pitch);
    const aimed = (moment: number, lean: number) => {
      const i = (moment * leans.length + lean) * pitches.length + p;
      return pt ? between(rows[i], rows[i + 1], pt) : rows[i];
    };
    const leaned = (moment: number) => (lt ? between(aimed(moment, l), aimed(moment, l + 1), lt) : aimed(moment, l));
    const q = placed(mt ? between(leaned(m), leaned(m + 1), mt) : leaned(m));
    // The readings of a climb already rise up the ladder, which a climber's hop says again.
    const lift = climb === undefined ? hop : 0, c = cos(yaw), s = sin(yaw);
    for (let i = 0; i < q.length; i += 3) {
      const aside = q[i], back = q[i + 2];
      q[i] = x + aside * c + back * s;
      q[i + 1] += lift;
      q[i + 2] = z - aside * s + back * c;
    }
    return this.joints = q;
  }
}
