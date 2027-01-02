// Where the soldier other players see is, for the server's hits. The page draws that soldier and tools/bake-soldier-shape.mjs
// reads it from there, so no place on it is typed here. Left out of browser.ts: a page already has the soldier itself.
import { CARRY_FROM, DART, KNEE_DOWN, MOVE } from './config.ts';
import type { Vec } from './darts.ts';
import { CHEST_HOLD, joint, leg, trunk, turnedBy, type V } from './figure.ts';
import { LEG } from './gait.ts';
import type { MoveState } from './movement.ts';
import { PARTS, POSES } from './soldier-shape.ts';
import type { Step, Stride } from './walker.ts';

/**
 * One pose at some moments, leans and pitches. A row holds every joint's x, y and z in millimetres from where the player
 * stands, for a soldier facing -z. The pitch runs fastest through the rows, then the lean.
 */
export interface Readings { at: number[]; leans: number[]; pitches: number[]; rows: number[][] }

/**
 * What a player is doing, as others see it: `vx` and `vz` are how fast they get anywhere, which History works out,
 * `climb` is the seconds a climb of the bell has run, and `stride` how their walk has come on.
 */
export type Doing = MoveState & { climb?: number; stride?: Stride };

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
const [ASIDE, AHEAD] = [1, 2].map((i) => max(...PARTS.flatMap(([a, b]) => [a, b])) + i);
/** How much farther than its reading a walked soldier's boot or hand may be, in metres. */
const STRIDE_REACH = 0.5;
/** Where an elbow falls, before it swings out: down and a little back, as arms.js has it. */
const HANG: V = { x: 0, y: -1 / Math.hypot(1, 0.4), z: 0.4 / Math.hypot(1, 0.4) };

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
/** The poses that pass into the run carry and back, where the blaster comes down off the shoulder. */
const UPRIGHT = new Set([READ.stand, READ.walk, READ.sprint]);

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
    return hypot(from.x + dx * t - x, from.z + dz * t - z) <= this.pose.reach + (this.stride ? STRIDE_REACH : 0);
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
  private read({ at, leans, pitches, rows }: Pose): Float64Array {
    const [m, mt] = find(at, this.moment), [l, lt] = find(leans, this.state.lean), [p, pt] = find(pitches, this.state.pitch);
    const aimed = (moment: number, lean: number) => {
      const i = (moment * leans.length + lean) * pitches.length + p;
      return pt ? between(rows[i], rows[i + 1], pt) : rows[i];
    };
    const leaned = (moment: number) => (lt ? between(aimed(moment, l), aimed(moment, l + 1), lt) : aimed(moment, l));
    return placed(mt ? between(leaned(m), leaned(m + 1), mt) : leaned(m));
  }

  /**
   * The soldier as they have walked: the trunk and legs stand as the page stands them, and the head, arms and blaster of
   * the reading are carried over onto that chest. The blaster moves with the shoulder it rests on, and turns with the
   * chest only as far as it is carried.
   */
  private walked({ step, ...eased }: Stride): Float64Array {
    const s = this.state;
    const held = { ...eased, lean: s.lean, pitch: s.pitch, vault: s.vault, dive: s.dive, recover: s.recover, kick: 0, ph: step.ph * 2 * PI };
    // The state the page would name, in its order (soldier-state.js), as far as the trunk minds.
    const afoot = !(s.dive > 0 || s.recover > 0 || s.vault > 0 || step.flying), sliding = afoot && held.slide > 0.5, lying = afoot && !sliding && held.prone > 0.5;
    const moving = afoot && !sliding && !lying && !(held.crouch > 0.5) && step.go;
    const T = trunk(held, step, { sliding, moving, prone: lying, out: false });
    let q: Float64Array;
    if (UPRIGHT.has(this.pose)) {
      const aimed = this.read(hypot(s.vx, s.vz) > STEPS_FROM ? READ.walk : READ.stand), carried = T.up < 1 ? this.read(READ.sprint) : aimed;
      q = aimed.map((v, i) => carried[i] + (v - carried[i]) * T.up);
    } else q = this.read(this.pose);

    const joint0 = (j: number): V => ({ x: q[j * 3], y: q[j * 3 + 1], z: q[j * 3 + 2] });
    const less = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
    const plus = (a: V, b: V): V => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
    const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
    const scaled = (a: V, k: number): V => ({ x: a.x * k, y: a.y * k, z: a.z * k });
    const cross = (a: V, b: V): V => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
    const unit = (a: V): V => { const n = hypot(a.x, a.y, a.z) || 1; return { x: a.x / n, y: a.y / n, z: a.z / n }; };
    // How the reading's chest is turned, and how this one is.
    const cp = joint0(CHEST_JOINT), right = unit(less(joint0(ASIDE), cp)), back = less(cp, joint0(AHEAD));
    const lean = dot(back, right), behind = unit(less(back, { x: right.x * lean, y: right.y * lean, z: right.z * lean }));
    const over = cross(behind, right);
    const onChest = (p: V): V => { const d = less(p, cp); return plus(T.cp, turnedBy(T.chest, dot(d, right), dot(d, over), dot(d, behind))); };
    const [px, py, pz] = CHEST_HOLD.pocket, pocket = { x: px, y: py + (CHEST_HOLD.pronePocket - py) * T.pr, z: pz };
    const slid = less(plus(T.cp, turnedBy(T.chest, pocket.x, pocket.y, pocket.z)),
      plus(cp, { x: right.x * pocket.x + over.x * pocket.y + behind.x * pocket.z, y: right.y * pocket.x + over.y * pocket.y + behind.y * pocket.z, z: right.z * pocket.x + over.z * pocket.y + behind.z * pocket.z }));
    // On the blaster: with the shoulder it rests on when shouldered, and round with the chest when carried.
    const onGun = (p: V): V => { const a = onChest(p), b = plus(p, slid); return { x: a.x + (b.x - a.x) * T.up, y: a.y + (b.y - a.y) * T.up, z: a.z + (b.z - a.z) * T.up }; };
    const out = q.slice(), put = (j: number, p: V) => { out[j * 3] = p.x; out[j * 3 + 1] = p.y; out[j * 3 + 2] = p.z; };
    const raised = less(T.neck, plus(cp, { x: over.x * 0.202, y: over.y * 0.202, z: over.z * 0.202 }));
    for (const j of [...HEAD_ENDS.slice(0, 2), NECK]) put(j, plus(joint0(j), raised));
    put(PELVIS, T.pp);
    put(CHEST_JOINT, T.cp);
    for (const j of GUN.slice(0, 2)) put(j, onGun(joint0(j)));
    const side = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 };
    ARMS.forEach(([shoulder, elbow, wrist], i) => {
      const a = joint0(shoulder), e = joint0(elbow), w = joint0(wrist), top = onChest(a), hand = onGun(w), bend = { x: 0, y: 0, z: 0 };
      // An elbow keeps the swing it has in the reading, round the line to its hand from where it would fall.
      const round = (from: V, to: V): [V, V] => {
        const line = unit(less(to, from)), down = unit(less(HANG, scaled(line, dot(HANG, line))));
        return [down, scaled(cross(line, down), i ? -1 : 1)];
      };
      const [down, out1] = round(a, w), [nowDown, nowOut] = round(top, hand), off = less(e, a), swing = atan2(dot(off, out1), dot(off, down));
      joint(top, hand, hypot(off.x, off.y, off.z), hypot(w.x - e.x, w.y - e.y, w.z - e.z), plus(scaled(nowDown, cos(swing)), scaled(nowOut, sin(swing))), bend, side, way);
      put(shoulder, top);
      put(elbow, bend);
      put(wrist, hand);
    });
    LEGS.forEach(([hip, knee, ankle], i) => {
      const L = leg(i ? 1 : -1, T, held, step.feet[i]), bend = { x: 0, y: 0, z: 0 };
      joint(L.hip, L.ankle, LEG[0], LEG[1], L.pole, bend, side, way);
      put(hip, L.hip);
      put(knee, bend);
      put(ankle, L.ankle);
    });
    return out;
  }

  /** The joints in the world. */
  private built(): Float64Array {
    if (this.joints) return this.joints;
    const { x, z, yaw, hop, climb } = this.state;
    const q = this.stride ? this.walked(this.stride) : this.read(this.pose);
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
