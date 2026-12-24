// A foam dart's flight, mirrored from the game page's `DART`, `BL` and `solve`; test/mirror.test.ts compares them,
// so change both together. Metres and seconds.

const { PI, atan2, cos, hypot, sin, tan } = Math;

// Darts fall at 35% of true gravity.
export const DART = { m: 0.00102, r: 0.0064, cd: 0.67, g: 0.35 * 9.81 };
/** Quadratic drag, per metre. */
const DRAG = (0.5 * 1.225 * DART.cd * PI * DART.r ** 2) / DART.m;

/** v: muzzle speed. back + fwd: the bolt's cycle, so the shortest time between two darts. zero: where the sight meets the dart. */
export const BLASTERS = [
  { v: 39.6, back: 0.15, fwd: 0.15, zero: 12 },
  { v: 29, back: 0.1, fwd: 0.09, zero: 9 },
  { v: 50.3, back: 0.26, fwd: 0.24, zero: 18 },
];

export interface Vec { x: number; y: number; z: number }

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

/** The velocity of a dart from `blaster` aimed along a look direction, raised as the sight is. */
export function launch(blaster: number, yaw: number, pitch: number): Vec {
  const x = -sin(yaw) * cos(pitch), z = -cos(yaw) * cos(pitch);
  const y = sin(pitch) + LIFT[blaster] * hypot(x, z);
  const scale = BLASTERS[blaster].v / hypot(x, y, z);
  return { x: x * scale, y: y * scale, z: z * scale };
}

/** Advances a dart by `h` seconds in place: drag, then gravity. */
export function fly(position: Vec, velocity: Vec, h: number): void {
  const k = DRAG * hypot(velocity.x, velocity.y, velocity.z) * h;
  velocity.x -= k * velocity.x;
  velocity.y -= k * velocity.y + DART.g * h;
  velocity.z -= k * velocity.z;
  position.x += velocity.x * h;
  position.y += velocity.y * h;
  position.z += velocity.z * h;
}
