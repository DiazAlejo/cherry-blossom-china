// The trunk and legs of a soldier on foot, in metres from where they stand, facing -z with x to their right. The page
// poses its soldiers with this and the server places its hit parts with it, so a walking leg is met where it is drawn.
import { clamp, FOOT, HIP, mix, ss, type Gait } from './gait.ts';

export interface V { x: number; y: number; z: number }
export interface Q { x: number; y: number; z: number; w: number }

/**
 * How the chest stands over the hips, in metres and radians. `blade` is how far it turns side-on behind the blaster, and
 * `follow` how much of that it gives back when the hips turn the other way. It follows the aim by the share `up` or
 * `down`, less `over` and, in a slide, `slide`, and never bends further than `stoop` from upright. A wrist cannot follow
 * a barrel below `steep`. `pocket` is where the butt sits on the chest, at height `pronePocket` lying down.
 */
export const CHEST_HOLD = {
  blade: -0.441, follow: 0.26, up: 0.45, down: 0.85, over: 0.07, slide: 0.25, stoop: 1.45, steep: 1.1, proneTl: 0.9,
  pocket: [0.041, 0.161, -0.13] as const, pronePocket: 0.19,
};

const { abs, cos, hypot, max, min, PI, sin, sqrt } = Math;

const aboutX = (a: number): Q => ({ x: sin(a / 2), y: 0, z: 0, w: cos(a / 2) });
const aboutY = (a: number): Q => ({ x: 0, y: sin(a / 2), z: 0, w: cos(a / 2) });
const aboutZ = (a: number): Q => ({ x: 0, y: 0, z: sin(a / 2), w: cos(a / 2) });
/** The turn `b`, then the turn `a`. */
const times = (a: Q, b: Q): Q => ({
  x: a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
  y: a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
  z: a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});

export function turnedBy(q: Q, x: number, y: number, z: number): V {
  const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
  return { x: x + q.w * tx + q.y * tz - q.z * ty, y: y + q.w * ty + q.z * tx - q.x * tz, z: z + q.w * tz + q.x * ty - q.y * tx };
}

const added = (a: V, b: V): V => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** The numbers of a soldier that say how they hold themself. `ph` is how far their legs are through a cycle, in radians. */
export interface Held {
  lean: number; pitch: number; vault: number; dive: number; recover: number;
  crouch: number; kneel: number; prone: number; slide: number; air: number; ready: number; spd: number; kick: number; ph: number;
}

/** What the soldier is doing, as far as the trunk minds. */
export interface Named { sliding: boolean; moving: boolean; prone: boolean; out: boolean }

/** What the trunk reads of a gait. */
export type Bearing = Pick<Gait, 'side' | 'fore' | 'height' | 'lean' | 'roll' | 'hip' | 'turn' | 'list' | 'counter' | 'w'>;

export interface Trunk {
  /** Shares from 0 to 1: lying, crawling, kneeling, sliding, and how far the gait carries the body. */
  pr: number; crawl: number; kn: number; sl: number; legs: number;
  /** The blaster: 0 carried to 1 shouldered, and the share of the cross-body run carry. */
  up: number; rc: number;
  /** The pitch the chest and blaster aim at. */
  pt: number;
  pp: V; hips: Q; waist: V; cp: V; chest: Q;
  /** The chest before it follows the aim, which a carried blaster rides on. */
  square: Q;
  /** The foot of the neck. */
  neck: V;
}

export function trunk(c: Held, G: Bearing, is: Named): Trunk {
  const H = CHEST_HOLD, s = c.spd, sl = is.sliding ? 1 : 0, air = c.vault > 0 || c.dive > 0 ? 0 : c.air, cr = c.crouch * (1 - air);
  // A slide, a vault, a dive, a raised hand and getting up into a run are whole at once, and the fade between states takes the body there.
  const pr = c.dive > 0 || c.recover > 0 ? 1 : c.vault > 0 || sl || is.moving ? 0 : mix(c.prone, is.prone ? 1 : 0, ss(0, 0.1, c.slide));
  const crawl = min(1, s / 0.7) * pr, kn = c.kneel * cr * (1 - pr) * (1 - G.w), run = ss(2.2, 5.5, s) * (1 - cr) * (1 - pr);
  // Lying down, sliding and kneeling do not use the gait's body.
  const legs = (1 - pr) * (1 - sl) * (1 - kn);
  const pp = {
    x: c.lean * 0.2 + G.side * legs, y: mix(mix(mix(G.height, 0.55, kn), 0.34, sl), 0.155, pr), z: mix(mix(0.04 * cr, G.fore, legs), 0.35, pr),
  };
  const tl = mix(mix(mix(G.lean, 0.12, kn), -0.3, sl), 1.32, pr), roll = G.roll * legs;
  const up = ss(0.15, 0.85, c.ready) * (1 - (is.out ? 1 : 0)), rc = run * (1 - up), kk = c.kick * up, pt = max(c.pitch * 0.9, -H.steep);
  const chestBase = times(aboutZ(-c.lean * 0.42 - roll), aboutX(-mix(tl, mix(1.05, H.proneTl, up), pr)));
  const stem = times(aboutZ(-c.lean * 0.16 - roll * 0.6 + sin(c.ph) * 0.04 * crawl), aboutX(-tl * mix(0.55, 1, pr)));
  // The chest and the waist stand on the lean of the hips; their turn and list stay below the waist, which bends half way.
  const cp = added(turnedBy(stem, 0, 0.305, 0), pp), waist = added(turnedBy(stem, 0, 0.1, 0), pp);
  const hips = times(times(stem, aboutY(G.turn * legs)), aboutZ(G.list * legs));
  const square = times(chestBase, aboutY(mix(-0.12, H.blade + H.follow * ss(0.1, 0.7, G.hip) * legs, up) - 0.04 * kk
    + G.counter * mix(0.35, 0.75, rc) * (1 - 0.5 * up) * legs));
  const aim = max((pt * (pt < 0 ? H.down : H.up) - H.over * (1 - pr) - H.slide * sl) * up, min(0, tl - H.stoop) * (1 - pr) - pr) + 0.04 * kk;
  const chest = times(aboutX(aim), square);
  const neck = added(turnedBy(chest, 0, 0.202, 0), cp);
  return { pr, crawl, kn, sl, legs, up, rc, pt, pp, hips, waist, cp, chest, square, neck };
}

/** Where an ankle stands, seen from the body: its height over a flat boot's, the boot's pitch and its turn. */
export interface Ankle { ax: number; ay: number; az: number; af: number; aw: number }

export interface Leg {
  hip: V; ankle: V;
  /** Where the knee points. */
  pole: V;
  /** The boot's pitch and turn. */
  toe: number; out: number;
}

/** One leg, the left at `sd` -1 and the right at 1, over the boot the gait gave it. */
export function leg(sd: number, T: Trunk, c: Held, boot: Ankle): Leg {
  const right = sd > 0, { kn, sl, pr, pp } = T;
  const hip = added(turnedBy(T.hips, sd * HIP, -0.04, 0), pp);
  const ankle = { x: boot.ax, y: FOOT + boot.ay, z: boot.az };
  let toe = boot.af, out = boot.aw;
  const toward = (x: number, y: number, z: number, k: number) => { ankle.x = mix(ankle.x, x, k); ankle.y = mix(ankle.y, y, k); ankle.z = mix(ankle.z, z, k); };
  if (kn > 0) {  // right knee and toes down, left foot planted
    toward(sd * 0.13, right ? 0.245 : FOOT, right ? 0.38 : -0.4, kn);
    toe = mix(toe, right ? -1.25 : 0, kn);
    out = mix(out, sd * -0.12, kn);
  }
  if (sl > 0) {  // right knee up over a flat boot, left leg out ahead
    toward(sd * 0.12, right ? FOOT : 0.155, right ? -0.42 : -0.72, sl);
    toe = mix(toe, right ? 0 : 0.5, sl);
    out = mix(out, sd * -0.12, sl);
  }
  const pull = pr > 0 ? max(0, sin(c.ph + (right ? PI : 0))) * T.crawl : 0;
  if (pr > 0.01) {
    toward(sd * (0.17 + 0.1 * pull), 0.08, pp.z + 0.78 - 0.22 * pull, pr);
    out = mix(out, sd * -0.12, pr);
  }
  // A knee points where its boot does, and outward lying down. The pole is made from the hinge's own axis: a pole held
  // still would pass through the line of a leg swung out ahead, and the knee would turn over.
  const tx = mix(cos(out) + sd * 0.1 * sin(out), 0.3 - 0.15 * pull, pr), ty = sd * 1.2 * pr, tz = (sd * 0.1 * cos(out) - sin(out)) * (1 - pr);
  const dx = ankle.x - hip.x, dy = ankle.y - hip.y, dz = ankle.z - hip.z;
  return { hip, ankle, pole: { x: ty * dz - tz * dy, y: tz * dx - tx * dz, z: tx * dy - ty * dx }, toe, out };
}

/**
 * The joint of a two-bone limb from `root` to `target`, bent toward `pole`, into `at`. A target past the limb's reach is
 * moved in to it. `side` is left the way the joint stands off the line, and `way` the line itself.
 */
export function joint(root: V, target: V, l1: number, l2: number, pole: V, at: V, side: V, way: V): void {
  way.x = target.x - root.x; way.y = target.y - root.y; way.z = target.z - root.z;
  let L = sqrt(way.x * way.x + way.y * way.y + way.z * way.z);
  const most = (l1 + l2) * 0.999;
  if (L > most) {
    const k = most / L;
    target.x = root.x + way.x * k; target.y = root.y + way.y * k; target.z = root.z + way.z * k;
    L = most;
  }
  const n = hypot(way.x, way.y, way.z) || 1;
  way.x /= n; way.y /= n; way.z /= n;
  const a = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L || 1), -1, 1), h = l1 * sqrt(max(0, 1 - a * a));
  const along = pole.x * way.x + pole.y * way.y + pole.z * way.z;
  side.x = pole.x - way.x * along; side.y = pole.y - way.y * along; side.z = pole.z - way.z * along;
  const m = abs(side.x) + abs(side.y) + abs(side.z) ? hypot(side.x, side.y, side.z) : 1;
  side.x /= m; side.y /= m; side.z /= m;
  at.x = root.x + way.x * l1 * a + side.x * h; at.y = root.y + way.y * l1 * a + side.y * h; at.z = root.z + way.z * l1 * a + side.z * h;
}
