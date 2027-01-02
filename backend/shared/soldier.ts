// Where the soldier other players see is, for the server's hits. Grounded poses follow the page's eased inputs;
// the readings in soldier-shape.ts capture the moves the page draws without a gait step.
import { CARRY_FROM, DART, KNEE_DOWN, MOVE, RATES } from './config.ts';
import type { Vec } from './darts.ts';
import { joint, leg, trunk, type V } from './figure.ts';
import { LEG, TAU } from './gait.ts';
import { BUTTON, emptyMove, step, type MoveState } from './movement.ts';
import { PARTS, POSES } from './soldier-shape.ts';
import { blendStride, Walker, type Step, type Stride } from './walker.ts';
import { upperPose, type UpperFollower, type UpperLag } from './upper-pose.ts';

/**
 * One pose at some moments, leans and pitches. A row holds every joint's x, y and z in millimetres from where the player
 * stands, for a soldier facing -z. The pitch runs fastest through the rows, then the lean.
 */
export interface Readings { at: number[]; leans: number[]; pitches: number[]; rows: number[][] }

/**
 * What a player is doing, as others see it: `vx` and `vz` are how fast they get anywhere, which History works out,
 * `climb` is the seconds a climb of the bell has run, and `stride` how their walk has come on.
 */
export type Doing = MoveState & { climb?: number; stride?: Stride; upperLag?: UpperLag; upperReady?: number };

/** A place on a soldier: which of the twelve parts, and how far along it from 0 to 1. */
export interface Place { part: number; t: number }

/** Parts 0 and 1, what a bot aims at: the middle of the head, and the chest. */
export const HEAD: Place = { part: 0, t: 0.5 }, CHEST: Place = { part: 1, t: 1 };

/** From this speed, metres a second, the drawn legs step: gait.js. */
const STEPS_FROM = 0.45;
const CENTRE = PARTS[CHEST.part][CHEST.t] * 3;
const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;

/** The joints the parts run between, by what they are. */
const [HEAD_ENDS, PELVIS, NECK, GUN] = [PARTS[0], PARTS[1][0], PARTS[2][1], PARTS[11]];
const CHEST_JOINT = PARTS[1][1];
/** Each limb's three joints, the left one first: shoulder, elbow and wrist, then hip, knee and ankle. */
const ARMS = [3, 5].map((part) => [PARTS[part][0], PARTS[part][1], PARTS[part + 1][1]]);
const LEGS = [7, 9].map((part) => [PARTS[part][0], PARTS[part][1], PARTS[part + 1][1]]);
/** After the joints, a row holds two points 0.2 m from the chest, to its right and ahead of it, which say how it is turned. */
export const CHEST_MARKS: [number, number, number][] = [[0.2, 0, 0], [0, 0, -0.2]];
const JOINTS = max(...PARTS.flatMap(([a, b]) => [a, b])) + 1;
/** How much farther than its reading a walked soldier's boot or hand may be, in metres. */
const STRIDE_REACH = 0.5;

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

/** The poses that stand on the gait's boots. Thrown, airborne and climbing soldiers are as their readings have them. */
const ON_FOOT = new Set([READ.stand, READ.walk, READ.sprint, READ.crouch, READ.sneak, READ.kneel, READ.prone, READ.crawl]);
/** The unblocked slide that the bake sampled, before any cover shortened its travel. */
function freeSlide() {
  const { tickHz } = RATES.match, walker = new Walker(), dt = 1 / tickHz;
  const field = { x: 1000, z: 1000 }, input = { seq: 0, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: BUTTON.sprint };
  let state = emptyMove();
  for (let i = 0; i < tickHz; i++) {
    state = step(state, input, dt, field);
    walker.walk(state, dt);
  }
  const frames = [walker.walk(state, 0)!];
  const crouch = { ...input, forward: 0, buttons: BUTTON.crouch };
  while (frames.length <= Math.ceil(MOVE.slide * tickHz)) {
    state = step(state, crouch, dt, field);
    frames.push(walker.walk(state, dt)!);
  }
  return frames;
}

const FREE_SLIDE = freeSlide();

function figure(s: Doing, stride: Stride) {
  const { step, ...eased } = stride;
  const held = { ...eased, lean: s.lean, pitch: s.pitch, vault: s.vault, dive: s.dive, recover: s.recover, kick: 0, ph: step.ph * TAU };
  const afoot = !(s.dive > 0 || s.recover > 0 || s.vault > 0 || step.flying), sliding = afoot && held.slide > 0.5, lying = afoot && !sliding && held.prone > 0.5;
  const moving = afoot && !sliding && !lying && !(held.crouch > 0.5) && step.go;
  return { held, trunk: trunk(held, step, { sliding, moving, prone: lying, out: false }) };
}

function upperJoints(pose: ReturnType<typeof upperPose>): [number, V][] {
  return [
    [NECK, pose.neck], [HEAD_ENDS[0], pose.head[0]], [HEAD_ENDS[1], pose.head[1]],
    [GUN[0], pose.blaster[0]], [GUN[1], pose.blaster[1]],
    ...ARMS.flatMap((arm, i) => arm.map((j, k): [number, V] => [j, pose.arms[i][k]])),
  ];
}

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

/** Rewind keeps the upper turn lag at the tick that produced it, not the lag of the latest pose. */
export function followUpper(state: Doing, follower: UpperFollower, dt: number): UpperLag | undefined {
  if (!state.stride || !ON_FOOT.has(poseOf(state)[0])) { follower.reset(); return undefined; }
  const { trunk, held } = figure(state, state.stride);
  return follower.follow(trunk, held, state.yaw, dt);
}

/**
 * The step a snapshot says of `state`. Only a pose that stands on the gait's boots has one, so a page draws every other
 * move as it would with nothing said, which is how the readings that judge it were taken.
 */
export const saidStep = (state: Doing): Step | undefined => ON_FOOT.has(poseOf(state)[0]) ? state.stride?.step : undefined;

/** One player's twelve hit parts at one moment, built the first time a dart comes near. */
export class Body {
  private state: Doing;
  private pose: Pose;
  private moment: number;
  /** Null where nothing walked this soldier, who is then in the middle of a step, as the readings are. */
  private stride: Stride | null;
  private joints: Float64Array | null = null;

  constructor(state: Doing) {
    this.state = state;
    [this.pose, this.moment] = poseOf(state);
    this.stride = ON_FOOT.has(this.pose) ? state.stride ?? null : null;
  }

  /** False when no part can be met on the way from `from` to `to`, which is known without building the body. */
  near(from: Vec, to: Vec): boolean {
    const { x, z } = this.state, dx = to.x - from.x, dz = to.z - from.z;
    const t = max(0, min(1, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)));
    const eased = this.stride || (this.pose === READ.slide && this.state.stride);
    return hypot(from.x + dx * t - x, from.z + dz * t - z) <= this.pose.reach + (eased ? STRIDE_REACH : 0);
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

  /** A pose's joints at this lean and pitch, from where the player stands, for a soldier facing -z. */
  private read({ at, leans, pitches, rows }: Pose, time = this.moment): Float64Array {
    const [m, mt] = find(at, time), [l, lt] = find(leans, this.state.lean), [p, pt] = find(pitches, this.state.pitch);
    const aimed = (moment: number, lean: number) => {
      const i = (moment * leans.length + lean) * pitches.length + p;
      return pt ? between(rows[i], rows[i + 1], pt) : rows[i];
    };
    const leaned = (moment: number) => (lt ? between(aimed(moment, l), aimed(moment, l + 1), lt) : aimed(moment, l));
    return placed(mt ? between(leaned(m), leaned(m + 1), mt) : leaned(m));
  }

  /** The trunk and legs have the gait's step; the head, arms and blaster use the same eased inputs. */
  private walked(stride: Stride): Float64Array {
    const { held, trunk: T } = figure(this.state, stride), { step } = stride;
    const out = new Float64Array(JOINTS * 3);
    const put = (j: number, p: V) => { out[j * 3] = p.x; out[j * 3 + 1] = p.y; out[j * 3 + 2] = p.z; };
    const ready = this.state.upperReady;
    const upper = ready === undefined ? { trunk: T, held } : figure(this.state, { ...stride, ready });
    for (const [j, p] of upperJoints(upperPose(upper.trunk, upper.held, this.state.upperLag))) put(j, p);
    put(PELVIS, T.pp);
    put(CHEST_JOINT, T.cp);
    const side = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 };
    LEGS.forEach(([hip, knee, ankle], i) => {
      const L = leg(i ? 1 : -1, T, held, step.feet[i]), bend = { x: 0, y: 0, z: 0 };
      joint(L.hip, L.ankle, LEG[0], LEG[1], L.pole, bend, side, way);
      put(hip, L.hip);
      put(knee, bend);
      put(ankle, L.ankle);
    });
    return out;
  }

  private sliding(out: Float64Array, stride: Stride): void {
    const s = this.state;
    // The reading already includes the page's slide-entry fade. Keep it on the true slide clock and add only the
    // change in upper pose due to travel. Jumping to a later reading would skip both the fade and the blaster's lift.
    const u = max(0, min(FREE_SLIDE.length - 1, (MOVE.slide - s.slide) * RATES.match.tickHz));
    const i = Math.floor(u), free = i + 1 < FREE_SLIDE.length ? blendStride(FREE_SLIDE[i], FREE_SLIDE[i + 1], u - i) : FREE_SLIDE[i];
    const raw = this.read(READ.slide, s.slide), base = figure(s, free), actual = figure(s, stride);
    // The two poses must use the same phase of the fade, including before the seated slide has taken over from the run.
    const eased = upperJoints(upperPose(actual.trunk, actual.held)), nominal = upperJoints(upperPose(base.trunk, base.held));
    for (const [i, [j, p]] of eased.entries()) {
      const q = nominal[i][1], k = j * 3;
      out[k] = raw[k] + p.x - q.x;
      out[k + 1] = raw[k + 1] + p.y - q.y;
      out[k + 2] = raw[k + 2] + p.z - q.z;
    }
  }

  /** The joints in the world. */
  private built(): Float64Array {
    if (this.joints) return this.joints;
    const { x, z, yaw, hop, climb } = this.state;
    const q = this.stride ? this.walked(this.stride) : this.read(this.pose);
    if (this.pose === READ.slide && this.state.stride) this.sliding(q, this.state.stride);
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
