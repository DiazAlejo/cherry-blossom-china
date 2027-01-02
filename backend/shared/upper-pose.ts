import { CHEST_HOLD, joint, turnedBy, type Held, type Q, type Trunk, type V } from './figure.ts';
import { angDiff, clamp, mix } from './gait.ts';

const { abs, asin, atan2, cos, hypot, max, min, sin, sqrt, acos } = Math;
const v = (x = 0, y = 0, z = 0): V => ({ x, y, z });
const add = (a: V, b: V) => v(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a: V, b: V) => v(a.x - b.x, a.y - b.y, a.z - b.z);
const scale = (a: V, k: number) => v(a.x * k, a.y * k, a.z * k);
const lerp = (a: V, b: V, k: number) => add(a, scale(sub(b, a), k));
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V, b: V) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const length = (a: V) => hypot(a.x, a.y, a.z);
const unit = (a: V) => scale(a, 1 / (length(a) || 1));
const turn = (q: Q, a: V) => turnedBy(q, a.x, a.y, a.z);
const conjugate = ({ x, y, z, w }: Q): Q => ({ x: -x, y: -y, z: -z, w });
const product = (a: Q, b: Q): Q => ({ ...add(add(scale(a, b.w), scale(b, a.w)), cross(a, b)), w: a.w * b.w - dot(a, b) });
const euler = (x: number, y: number, z: number): Q => product(product(
  { x: 0, y: sin(y / 2), z: 0, w: cos(y / 2) }, { x: sin(x / 2), y: 0, z: 0, w: cos(x / 2) }),
  { x: 0, y: 0, z: sin(z / 2), w: cos(z / 2) });
const normal = (q: Q): Q => { const n = hypot(q.x, q.y, q.z, q.w); return { ...scale(q, 1 / n), w: q.w / n }; };
function slerp(a: Q, b: Q, t: number): Q {
  const d = dot(a, b) + a.w * b.w, sign = d < 0 ? -1 : 1, angle = acos(min(1, abs(d)));
  if (angle < 1e-6) return normal({ ...lerp(a, scale(b, sign), t), w: mix(a.w, sign * b.w, t) });
  const l = sin((1 - t) * angle) / sin(angle), r = sign * sin(t * angle) / sin(angle);
  return { ...add(scale(a, l), scale(b, r)), w: a.w * l + b.w * r };
}

// Read by the page from the blaster model and its two holding grips (hands.js). The browser comparisons exercise these
// anchors at different aim angles, after the settled pose and while the blaster moves between carries.
const STOCK = v(0, -0.036, 0.262), GRIP = v(0, -0.072, 0.044), MUZZLE = v(0, 0, -0.347), SIGHT = v(0, 0.0635, 0.16);
const HANDS = [
  { at: v(-0.0497, -0.1134, -0.1146), q: normal({ x: 0.808, y: -0.0783, z: 0.0893, w: 0.5772 }), fore: [0.018, 0.021, 0.02] },
  { at: v(0.0385, -0.0776, 0.1194), q: normal({ x: 0.7786, y: -0.0208, z: 0.0131, w: 0.627 }), fore: [-0.01, 0, -0.012] },
];
const LOW = euler(-0.42, 0.547, -0.327), RUN = euler(0.337, 0.75, 0.077), LYING = euler(-0.05, 0.6, -0.2);
const LOW_GRIP = v(0.074, -0.08, -0.29), RUN_GRIP = v(0.078, -0.006, -0.262), EYE = v(0, 0.15, -0.1);
const UPPER = 0.285, FORE = 0.252, HANG = unit(v(0, -1, 0.4));
const SHORT = sqrt(UPPER ** 2 + FORE ** 2 + 2 * UPPER * FORE * cos(2.53)), LONG = (UPPER + FORE) * 0.978;
const TRIES = 12;

function giveShoulder(shoulder: V, wrist: V): V {
  const delta = sub(wrist, shoulder), span = length(delta) || 1, line = scale(delta, 1 / span);
  if (span > LONG) return add(shoulder, scale(line, min(span - LONG, 0.09)));
  if (span < SHORT) return add(shoulder, scale(line, span - SHORT));
  return shoulder;
}

type Arm = [V, V, V];

// The hand fixes the end of the arm; as in arms.js the shoulder gives first, then the elbow finds the least strained wrist.
function arm(shoulder: V, wrist: V, hand: Q, left: boolean, up: number): Arm {
  shoulder = giveShoulder(shoulder, wrist);
  const line = unit(sub(wrist, shoulder));
  const L = clamp(length(sub(wrist, shoulder)), SHORT, LONG);
  const down = unit(sub(HANG, scale(line, dot(HANG, line)))), side = scale(cross(line, down), left ? 1 : -1);
  const near = (UPPER ** 2 + L ** 2 - FORE ** 2) / (2 * L), out = sqrt(max(0, UPPER ** 2 - near ** 2)) / FORE;
  const back = conjugate(hand), a = turn(back, scale(line, (L - near) / FORE));
  const d = turn(back, scale(down, -out)), s = turn(back, scale(side, -out));
  const lo = left ? -0.6 : mix(-0.1, 0.62, up), hi = left ? 1 : 1.25, mid = (lo + hi) / 2, step = (hi - lo) / TRIES;
  let best = Infinity, before = 0, after = 0, last = 0, i0 = 0;
  for (let i = 0; i <= TRIES; i++) {
    const at = lo + step * i, way = add(a, add(scale(d, cos(at)), scale(s, sin(at))));
    const bend = abs(atan2(way.x, -way.y)), roll = abs(asin(clamp(way.z, -1, 1)));
    const cost = bend ** 2 + roll ** 2 + 6 * (max(0, bend - 0.87) ** 2 + max(0, roll - 0.52) ** 2) + 0.04 * (at - mid) ** 2;
    if (cost < best) { best = cost; i0 = i; before = last; } else if (i === i0 + 1) after = cost;
    last = cost;
  }
  const at = lo + step * (i0 + (i0 > 0 && i0 < TRIES ? 0.5 * (before - after) / (before - 2 * best + after || 1) : 0));
  const elbow = v();
  joint(shoulder, wrist, UPPER, FORE, add(scale(down, cos(at)), scale(side, sin(at))), elbow, v(), v());
  return [shoulder, elbow, wrist];
}

// The page keeps the raw arm's hinge when it places the lagged pose. Optimizing wrist strain again can swing the elbow
// to the other side even though neither the blaster nor the chest took it there.
function carryArm([shoulder, elbow, wrist]: Arm, chest: V, chestAt: V, turnBy: Q, gunShift: V): Arm {
  const hinge = unit(cross(sub(wrist, shoulder), sub(elbow, shoulder)));
  const hand = add(wrist, gunShift), top = giveShoulder(add(chestAt, turn(turnBy, sub(shoulder, chest))), hand);
  const bend = v(), pole = cross(turn(turnBy, hinge), sub(hand, top));
  joint(top, hand, UPPER, FORE, pole, bend, v(), v());
  return [top, bend, hand];
}

const IDENTITY: Q = { x: 0, y: 0, z: 0, w: 1 };
type Turns = [Q, Q, Q];
export type UpperLag = Turns;
const HEAD_ANGLE = (T: Trunk, held: Held) => euler(T.pt * mix(0.75, 1, T.up) - 0.03 - 0.36 * T.up, -0.1 * T.up, -held.lean * 0.2 - 0.24 * T.up);
const axes = (q: Q): V => {
  const a = q.w < 0 ? scale(q, -1) : q, n = length(a);
  return scale(a, n < 1e-7 ? 2 : 2 * atan2(n, abs(q.w)) / n);
};
const rotation = (a: V): Q => {
  const n = length(a);
  return { ...scale(a, n < 1e-7 ? 0.5 : sin(n / 2) / n), w: cos(n / 2) };
};
const speed = (a: Q, b: Q, dt: number): V => scale(axes(product(b, conjugate(a))), 1 / dt);

export function blendUpperLag(a: UpperLag | undefined, b: UpperLag | undefined, t: number): UpperLag | undefined {
  if (!a && !b) return undefined;
  const blend = (i: number) => slerp(a?.[i] ?? IDENTITY, b?.[i] ?? IDENTITY, t);
  return [blend(0), blend(1), blend(2)];
}

/** The grounded part of bearBody in soldier-fade.js: turns cannot accelerate faster than the body carrying them. */
export class UpperFollower {
  private last?: { raw: Turns; posed: Turns; yaw: number; pitch: number };
  private prior?: Turns;
  private yawRate = 0;
  private pitchRate = 0;

  reset(): void { this.last = this.prior = undefined; this.yawRate = this.pitchRate = 0; }

  follow(T: Trunk, held: Held, yaw: number, dt: number): UpperLag | undefined {
    const { last, prior } = this, raw: Turns = [T.hips, T.chest, HEAD_ANGLE(T, held)], posed: Turns = [...raw];
    const lag: UpperLag = [IDENTITY, IDENTITY, IDENTITY];
    let limited = false;
    if (last) {
      const pitchRate = (held.pitch - last.pitch) / dt, aim = abs(pitchRate - this.pitchRate);
      this.pitchRate = pitchRate;
      this.yawRate = max(abs(angDiff(last.yaw, yaw)) / dt, this.yawRate * Math.exp(-8 * dt));
      if (prior) for (const i of [0, 1, 2] as const) {
        const most = 105 * dt + aim + (i ? 0 : this.yawRate / 2);
        const ahead = speed(last.posed[i], raw[i], dt), had = speed(prior[i], last.posed[i], dt), want = speed(last.raw[i], raw[i], dt);
        const back = length(sub(ahead, want));
        if (length(sub(ahead, had)) <= most && back <= most) continue;
        const catching = back ? min(1, sqrt(100 / (back * dt)) * dt) : 0;
        const next = lerp(want, ahead, catching), change = sub(next, had);
        const eased = add(had, scale(change, min(1, most / max(length(change), 1e-9))));
        posed[i] = product(rotation(scale(eased, dt)), last.posed[i]);
        lag[i] = product(posed[i], conjugate(raw[i]));
        limited = true;
      }
    }
    this.prior = last?.posed;
    this.last = { raw, posed, yaw, pitch: held.pitch };
    return limited ? lag : undefined;
  }
}

/** The page's held upper pose with no reload, knockout or recoil, which are not part of the remote movement state. */
export function upperPose(T: Trunk, held: Held, lag?: UpperLag) {
  const { pr, up, rc, pt, cp, chest, square } = T;
  const onChest = (p: V) => add(cp, turn(chest, p));
  const gun = slerp(slerp(product(square, slerp(LOW, RUN, rc)), LYING, pr), euler(pt, 0, 0), up);
  const [x, y, z] = CHEST_HOLD.pocket;
  const pocket = onChest(v(x, mix(y, CHEST_HOLD.pronePocket, pr), z));
  const at = lerp(sub(pocket, turn(gun, STOCK)), sub(onChest(lerp(LOW_GRIP, RUN_GRIP, rc)), turn(gun, GRIP)), (1 - up) * (1 - pr));
  const head = HEAD_ANGLE(T, held);
  const sight = sub(sub(add(at, turn(gun, SIGHT)), turn(head, EYE)), T.neck);
  const neck = add(T.neck, scale(sight, up * min(1, 0.04 / (length(sight) || 1))));
  let chestAt = cp, gunAt = at, neckAt = neck, nod = head;
  if (lag) {
    chestAt = add(T.pp, turn(lag[0], sub(cp, T.pp)));
    const onOldChest = (p: V) => add(chestAt, turn(lag[1], sub(p, cp)));
    neckAt = onOldChest(neck);
    nod = product(lag[2], head);
    // The page places the blaster halfway between riding the turning chest and keeping its direction from the soldier.
    gunAt = lerp(onOldChest(at), add(chestAt, sub(at, cp)), 0.5);
  }
  return {
    neck, head: [add(neckAt, turn(nod, v(0, 0.08))), add(neckAt, turn(nod, v(0, 0.18)))],
    blaster: [gunAt, add(gunAt, turn(gun, MUZZLE))],
    arms: HANDS.map(({ at: grip, q, fore: [low, run, aim] }, i) => {
      const f = mix(mix(low, run, rc), aim, up);
      const shoulder = turn(chest, v((i ? 1 : -1) * (0.196 - 0.25 * f), 0.148, 0.008 - f));
      const raw = arm(add(cp, shoulder), add(at, turn(gun, grip)), product(gun, q), i === 0, up);
      return lag ? carryArm(raw, cp, chestAt, lag[1], sub(gunAt, at)) : raw;
    }),
  };
}
