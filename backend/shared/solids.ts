// Walk solids for the match field, mirrored from the game page's `BK.solid` footprints and the field nets and posts.
// test/mirror.test.ts compares the two, so change both together. Metres, x east, z south.

import { COVER } from './cover.ts';

const { PI, abs, atan2, cos, hypot, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const DL = 11.5;
const dragonZ = (x: number) => 0.45 * cos((x * PI) / 5.75);
const dragonFat = (x: number) => (x < -9.5 ? mix(0.5, 1, (x + DL) / (DL - 9.5)) : 1);
const dragonRun = Array.from({ length: 23 }, (_, i) => {
  const x0 = -DL + i, x1 = x0 + 1, z0 = dragonZ(x0), z1 = dragonZ(x1), x = x0 + 0.5;
  return { x, z: (z0 + z1) / 2, half: hypot(1, z1 - z0) / 2, turn: atan2(z0 - z1, 1), k: dragonFat(x) };
});

/** Circle `r`, or a turned box `hx` by `hz`. */
export type WalkSolid = { x: number; z: number; r: number } | { x: number; z: number; hx: number; hz: number; c: number; s: number };

const box = (x: number, z: number, hx: number, hz: number, turn = 0): WalkSolid =>
  ({ x, z, hx, hz, c: cos(turn), s: sin(turn) });
const circ = (x: number, z: number, r: number): WalkSolid => ({ x, z, r });

const local = (place: { x: number; z: number; r: number }, lx: number, lz: number, hx: number, hz: number, turn = 0): WalkSolid => {
  const c = cos(place.r), s = sin(place.r);
  return box(place.x + lx * c + lz * s, place.z - lx * s + lz * c, hx, hz, place.r + turn);
};

const pieceSolids = (place: (typeof COVER)[number]): WalkSolid[] => {
  const { type, x, z, r } = place;
  if (type === 'dragon') {
    return [
      ...dragonRun.map((q) => local(place, q.x, q.z, q.half, 0.47 * q.k, q.turn)),
      local(place, DL + 0.7, dragonZ(DL), 1.05, 0.52),
    ];
  }
  if (type === 'crates') return [local(place, 0, 0, 0.62, 0.62)];
  if (type === 'jar') return [circ(x, z, 0.78)];
  if (type === 'drum') return [local(place, 0, 0, 0.6, 0.67)];
  if (type === 'pagoda') return [local(place, 0, 0, 0.8, 0.8)];
  if (type === 'bamboo') return [local(place, 0, 0, 0.29, 1.04)];
  if (type === 'planter') return [local(place, 0, 0, 2.07, 0.53, PI / 4), local(place, 0, 0, 2.07, 0.53, -PI / 4)];
  if (type === 'screen') return [local(place, 0, 0, 0.2, 1.45)];
  return [];
};

const FX = 22.86, FZ = 18.29, NX = FX + 2.2, NZ = FZ + 2.2, GW = 2.2;

const fieldSolids = (): WalkSolid[] => {
  const solids: WalkSolid[] = [
    box(0, -NZ, NX, 0.1), box(-NX, 0, 0.1, NZ), box(NX, 0, 0.1, NZ),
    box(-(NX + GW) / 2, NZ, (NX - GW) / 2, 0.1), box((NX + GW) / 2, NZ, (NX - GW) / 2, 0.1),
  ];
  const posts: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const u = -NX + (i * NX) / 4;
    posts.push([u, -NZ]);
    if (i !== 4) posts.push([u, NZ]);
  }
  for (let i = 1; i < 6; i++) {
    const v = -NZ + (i * NZ) / 3;
    posts.push([-NX, v], [NX, v]);
  }
  posts.push([-GW, NZ], [GW, NZ]);
  for (const [x, z] of posts) solids.push(circ(x, z, 0.12));
  return solids;
};

export const WALK: WalkSolid[] = [...COVER.flatMap(pieceSolids), ...fieldSolids()];

/** Pushes `p` out of every walk solid it overlaps, twice, as the game page does. */
export function pushOut(p: { x: number; z: number }, rad: number): boolean {
  let hit = false;
  for (let it = 0; it < 2; it++) {
    for (const o of WALK) {
      const dx = p.x - o.x, dz = p.z - o.z;
      if ('r' in o) {
        const d = hypot(dx, dz), R1 = o.r + rad;
        if (d < R1) {
          const k = d > 1e-4 ? R1 / d : 1;
          p.x = o.x + dx * k;
          p.z = o.z + dz * k;
          hit = true;
        }
      } else {
        const u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c;
        const cu = Math.max(-o.hx, Math.min(o.hx, u)), cw = Math.max(-o.hz, Math.min(o.hz, v));
        const eu = u - cu, ev = v - cw, d = hypot(eu, ev);
        if (d >= rad) continue;
        let nu = u, nv = v;
        if (d > 1e-5) {
          nu = cu + (eu / d) * rad;
          nv = cw + (ev / d) * rad;
        } else {
          const a = o.hx - abs(u), b = o.hz - abs(v);
          if (a < b) nu = (u < 0 ? -1 : 1) * (o.hx + rad);
          else nv = (v < 0 ? -1 : 1) * (o.hz + rad);
        }
        p.x = o.x + nu * o.c + nv * o.s;
        p.z = o.z - nu * o.s + nv * o.c;
        hit = true;
      }
    }
  }
  return hit;
}
