// Walk solids for the match fields, mirrored from the game page's `BK.solid` footprints.
// test/mirror.test.ts compares the two, so change both together. Metres, x east, z south.

import { MOVE } from './config.ts';
import { DL, dragonRun, dragonZ, KINDS } from './cover.ts';
import { placements, type MapData, type Placement } from './maps.ts';

const { PI, abs, cos, hypot, sin } = Math;

/** Circle `r`, or a turned box `hx` by `hz`. `h` is the piece height, used to decide a vault. */
export type WalkSolid = { x: number; z: number; h: number; r: number } | { x: number; z: number; h: number; hx: number; hz: number; c: number; s: number };

const box = (x: number, z: number, hx: number, hz: number, turn = 0, h = 0): WalkSolid =>
  ({ x, z, h, hx, hz, c: cos(turn), s: sin(turn) });
const circ = (x: number, z: number, r: number, h = 0): WalkSolid => ({ x, z, h, r });

const local = (place: { type: string; x: number; z: number; r: number }, lx: number, lz: number, hx: number, hz: number, turn = 0): WalkSolid => {
  const c = cos(place.r), s = sin(place.r);
  return box(place.x + lx * c + lz * s, place.z - lx * s + lz * c, hx, hz, place.r + turn, KINDS[place.type].h);
};

const pieceSolids = (place: Placement): WalkSolid[] => {
  const { type, x, z, r } = place;
  if (type === 'dragon') {
    return [
      ...dragonRun.map((q) => local(place, q.x, q.z, q.half, 0.47 * q.k, q.turn)),
      local(place, DL + 0.7, dragonZ(DL), 1.05, 0.52),
    ];
  }
  const one = (hx: number, hz: number) => [local(place, 0, 0, hx, hz)];
  // a mountain blocks a walker as three slabs that narrow toward its peak
  const mountain = (hx: number, hz: number) => [-1, 0, 1].map((k) => local(place, 0, (k * hz * 2) / 3, (hx * (2 - k)) / 3, hz / 3));
  if (type === 'tansu') return one(0.73, 0.535);
  if (type === 'cart') return one(1.52, 0.76);
  if (type === 'keep') return one(0.72, 0.72);
  if (type === 'casks') return [circ(x, z, 0.6, KINDS.casks.h)];
  if (type === 'barrel') return [circ(x, z, 0.46, KINDS.barrel.h)];
  if (type === 'fuji') return mountain(1.045, 0.915);
  if (type === 'fujiS') return mountain(0.84, 0.73);
  if (type === 'shrine') return [...one(1.15, 0.82), ...one(1.385, 0.79)];
  if (type === 'taiko') return one(1.13, 0.48);
  if (type === 'byobu') return one(1.03, 0.2);
  if (type === 'log') return one(1.56, 0.27);
  if (type === 'bamboo') return one(0.29, 1.04);
  if (type === 'planter') return [local(place, 0, 0, 1.83, 0.6), local(place, 0, 0, 1.83, 0.6, PI / 2)];
  if (type === 'bell') {
    const post = (side: number): WalkSolid => {
      const { x: px, z: pz } = local(place, side * 1.05, -0.62, 0, 0);
      return circ(px, pz, 0.12, KINDS.bell.h);
    };
    return [local(place, 0, -0.75, 0.38, 0.4), post(-1), post(1)];
  }
  return [];
};

const walks = new Map<MapData, WalkSolid[]>();

export function walkOf(map: MapData): WalkSolid[] {
  let walk = walks.get(map);
  if (!walk) walks.set(map, (walk = placements(map).flatMap(pieceSolids)));
  return walk;
}

const cm = (v: number) => Math.round(v * 100) / 100;

/** The netting stands 2.2 m outside the painted field; a walker stays half a metre inside it. */
export const matchBounds = (map: MapData) => ({ x: cm(map.fx + 1.7), z: cm(map.fz + 1.7), walk: walkOf(map) });

const RADIUS = 0.32;

function overlaps(p: { x: number; z: number }, rad: number, o: WalkSolid): boolean {
  const dx = p.x - o.x, dz = p.z - o.z;
  if ('r' in o) return hypot(dx, dz) < o.r + rad;
  const u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c;
  const eu = u - Math.max(-o.hx, Math.min(o.hx, u)), ev = v - Math.max(-o.hz, Math.min(o.hz, v));
  return hypot(eu, ev) < rad;
}

function firstAlong(walk: WalkSolid[], x: number, z: number, dx: number, dz: number, reach: number): WalkSolid | null {
  let best: WalkSolid | null = null, bestAt = Infinity;
  for (const o of walk) {
    for (let s = 0; s <= reach; s += 0.05) {
      if (!overlaps({ x: x + dx * s, z: z + dz * s }, RADIUS, o)) continue;
      if (s < bestAt) { bestAt = s; best = o; }
      break;
    }
  }
  return best;
}

/** Low cover in the move direction that a vault can carry the player over, or null. */
export function vaultAhead(walk: WalkSolid[], x: number, z: number, dx: number, dz: number): { h: number; dist: number } | null {
  const length = hypot(dx, dz);
  if (length < 0.1) return null;
  dx /= length;
  dz /= length;
  const low = firstAlong(walk, x, z, dx, dz, 2.2);
  if (!low || low.h < 0.4 || low.h > MOVE.vaultMax) return null;
  let lastHit = 0, hit = false;
  for (let s = 0.05; s <= 3.4; s += 0.05) {
    let any = false;
    for (const o of walk) {
      if (!overlaps({ x: x + dx * s, z: z + dz * s }, RADIUS, o)) continue;
      if (o.h > MOVE.vaultMax) return null;
      any = true;
    }
    if (any) { hit = true; lastHit = s; }
    else if (hit) break;
  }
  const dist = lastHit + RADIUS + 0.18;
  if (!hit || dist < 0.55 || dist > 4.2) return null;
  const land = { x: x + dx * dist, z: z + dz * dist };
  if (walk.some((o) => overlaps(land, RADIUS, o))) return null;
  return { h: low.h, dist };
}

/** Pushes `p` out of every walk solid it overlaps, twice, as the game page does. */
export function pushOut(p: { x: number; z: number }, rad: number, walk: WalkSolid[]): boolean {
  let hit = false;
  for (let it = 0; it < 2; it++) {
    for (const o of walk) {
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
