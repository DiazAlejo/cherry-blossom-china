// A soldier followed from where they are said to be: how far they are into each stance, and where the gait stands their
// boots. The page follows the other players with this, and the server follows every soldier the same way, then sends the
// gait's step so that a page draws the legs the server judges.
import { CARRY_FROM, KNEE_DOWN } from './config.ts';
import type { Ankle, Held } from './figure.ts';
import { angDiff, damp, newGait, restGait, stepGait, TAU, type Gait, type Walking } from './gait.ts';
import { travel } from './movement.ts';
import type { Pose } from './netcode.ts';

/** What the gait says of a soldier at one moment, which is all their walk adds to where they are. */
export interface Step {
  /** The left boot, then the right. */
  feet: Ankle[];
  side: number; fore: number; height: number; lean: number; roll: number; hip: number; turn: number; list: number; counter: number; w: number;
  /** How many cycles the legs have walked. Only the part of a cycle matters. */
  ph: number;
  /** Boots put down, as the gait counts them. A snapshot carries a byte of it, so only how far it has gone up means anything. */
  steps: number;
  go: boolean; flying: boolean;
}

const BODY = ['side', 'fore', 'height', 'lean', 'roll', 'hip', 'turn', 'list', 'counter', 'w'] as const;

export function stepOf(G: Gait): Step {
  const feet = G.feet.map(({ ax, ay, az, af, aw }) => ({ ax, ay, az, af, aw }));
  const { side, fore, height, lean, roll, hip, turn, list, counter, w, ph, steps, flying } = G;
  return { feet, side, fore, height, lean, roll, hip, turn, list, counter, w, ph, steps, go: !!G.go, flying };
}

/** Puts a step into a gait, which then stands as the one that took it did. */
function wear(G: Gait, step: Step): void {
  step.feet.forEach((boot, i) => Object.assign(G.feet[i], boot));
  for (const key of BODY) G[key] = step[key];
  G.go = step.go;
  G.flying = step.flying;
}

export function blendStep(a: Step, b: Step, t: number): Step {
  const out = { ...(t < 0.5 ? a : b) }, mixed = (from: number, to: number) => from + (to - from) * t;
  for (const key of BODY) out[key] = mixed(a[key], b[key]);
  out.feet = a.feet.map((from, i) => {
    const to = b.feet[i];
    return { ax: mixed(from.ax, to.ax), ay: mixed(from.ay, to.ay), az: mixed(from.az, to.az), af: mixed(from.af, to.af), aw: from.aw + angDiff(from.aw, to.aw) * t };
  });
  const cycles = b.ph - a.ph;
  out.ph = a.ph + (cycles - Math.round(cycles)) * t;
  return out;
}

/** The numbers a followed soldier carries from one look at them to the next. */
export interface Followed extends Walking {
  pitch: number; dive: number; recover: number; kneel: number; ready: number;
}

export const EASE_READY = 8;

/** Brings `c` to where `o` says the soldier is, `dt` seconds after the last look. A stance is eased into, so it takes a moment. */
export function followed(c: Followed, o: Pose, dt: number): void {
  travel(c, o.x - c.x, o.z - c.z, dt);
  c.x = o.x; c.z = o.z; c.y = o.hop; c.yaw = o.yaw; c.pitch = o.pitch; c.lean = o.lean; c.dive = o.dive; c.vault = o.vault; c.recover = o.recover;
  const down = o.dive > 0 || o.recover > 0, speed = Math.hypot(c.vx, c.vz);
  c.crouch = down ? 1 : damp(c.crouch, o.stance === 1 || o.stance === 3 || o.vault > 0 ? 1 : 0, 10, dt);
  c.kneel = damp(c.kneel, o.stance === 3 && speed <= KNEE_DOWN ? 1 : 0, 9, dt);
  c.prone = down ? 1 : damp(c.prone, o.stance === 2 ? 1 : 0, 9, dt);
  c.slide = damp(c.slide, o.slide > 0 ? 1 : 0, 14, dt);
  c.air = damp(c.air, o.vault > 0 || o.dive > 0 ? 0 : o.hop > 0 ? 1 : 0, 12, dt);
  c.ready = damp(c.ready, o.vault > 0 || down || speed > CARRY_FROM ? 0 : 1, EASE_READY, dt);
}

export interface Paced extends Walking {
  spd: number; ph: number; gait: Gait;
  /** The step to stand in, where someone else walked this soldier. */
  step?: Step | null;
  /** The count of boots put down in the step they last stood in, if they stood in one the last time. */
  said?: number | null;
}

/** Walks `c`'s gait on by `dt` seconds. `fine` is off for a soldier too far away for the roll of a boot to show. */
export function paced(c: Paced, dt: number, fine: boolean): void {
  const heard = c.gait.steps;
  c.spd = damp(c.spd, Math.hypot(c.vx, c.vz), 10, dt);
  stepGait(c.gait, c, dt, fine);
  if (c.step) {
    wear(c.gait, c.step);
    // A page plays a footstep when the gait's count changes, so a soldier in a said step counts the boots that step's walk has
    // put down, not the gait's own. Nothing is put down where the two change over, or where the count goes back, as at a new point.
    const put = c.said == null ? 0 : (c.step.steps - c.said) & 255;
    c.gait.steps = heard + (put > 0 && put < 128 ? 1 : 0);
  }
  c.said = c.step?.steps ?? null;
  c.ph = (c.step ?? c.gait).ph * TAU;
}

/** What the server keeps of a soldier's walk for one tick: the step, and how far they are into each stance. */
export interface Stride extends Pick<Held, 'crouch' | 'kneel' | 'prone' | 'slide' | 'air' | 'ready' | 'spd'> { step: Step }

const EASED = ['crouch', 'kneel', 'prone', 'slide', 'air', 'ready', 'spd'] as const;

export function blendStride(a: Stride, b: Stride, t: number): Stride {
  const out = { ...a, step: blendStep(a.step, b.step, t) };
  for (const key of EASED) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}

/** The server's own follower of one soldier. It starts as a page starts one: upright, at ease and standing still. */
export class Walker {
  private c: (Followed & Paced) | null = null;

  /** Follows to `state`, `dt` seconds on. Nothing on the ladder, where nobody walks and the next step starts afresh. */
  walk(state: Pose & { vx: number; vz: number }, dt: number): Stride | undefined {
    const c = this.c ??= {
      x: state.x, z: state.z, y: state.hop, yaw: state.yaw, vx: state.vx, vz: state.vz, pitch: state.pitch, lean: state.lean,
      dive: 0, vault: 0, recover: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, ready: 1, spd: 0, ph: 0, gait: newGait(),
    };
    if (state.climb !== undefined) {
      restGait(c.gait);
      Object.assign(c, { x: state.x, z: state.z, y: 0, yaw: state.yaw, vx: 0, vz: 0 });
      return undefined;
    }
    followed(c, state, dt);
    paced(c, dt, true);
    const { crouch, kneel, prone, slide, air, ready, spd } = c;
    return { step: stepOf(c.gait), crouch, kneel, prone, slide, air, ready, spd };
  }
}
