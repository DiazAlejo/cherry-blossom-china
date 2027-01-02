// The match fields' cover: hit shapes mirrored from the game page's `BK`; test/mirror.test.ts compares the two,
// so change both together. Where the pieces stand is in maps.ts. Metres, x east, y up, z south.

import { ROUND } from './config.ts';
import { placements, type MapData } from './maps.ts';

/** b box [x,y,z,hx,hy,hz,turn], p flat-sided [y0,y1,top,x,z,...] */
export type Shape = { b: number[] } | { p: number[] };

/** h: top of the piece. rad: circle round it. span: a tighter box for the one long piece. */
export interface Kind { h: number; rad: number; span?: number[]; hit: Shape[] }

const { PI, abs, atan2, cos, hypot, sin } = Math;

export const DL = 11.5;
export const dragonZ = (x: number) => 0.45 * cos((x * PI) / 5.75);
export const dragonRun = Array.from({ length: 23 }, (_, i) => {
  const x0 = -DL + i, x1 = x0 + 1, z0 = dragonZ(x0), z1 = dragonZ(x1), x = x0 + 0.5;
  return { x, z: (z0 + z1) / 2, half: hypot(1, z1 - z0) / 2, turn: atan2(z0 - z1, 1) };
});

const box4 = (hx: number, hz: number) => [-hx, -hz, hx, -hz, hx, hz, -hx, hz];
const RUNG = ROUND.rung;
const screenLeaf = [0, 1, 2, 3].map((i) => [(i - 1.5) * 0.512, i & 1 ? -0.6 : 0.6]);

// A flat is [x,z,turn,width,height]: its foot at (x,z) on the piece, its face along the piece's x turned by `turn`.
export const FLAT_HALF = 0.032;
const flatHit = ([x, z, turn, w, h]: number[]): Shape => ({ b: [x, h / 2, z, w / 2, h / 2, FLAT_HALF, turn] });
const vee = (hx: number, hz: number, h: number) => {
  const len = hypot(hx, 2 * hz), a = atan2(2 * hz, hx);
  return [[-hx / 2, 0, -a, len, h], [hx / 2, 0, a, len, h]];
};
const CART = [[-0.76, 0, 0, 1.52, 1.5], [0.76, 0, 0, 1.52, 1.5]], CASKS = [[0, 0, PI / 4, 1.22, 1.8], [0, 0, -PI / 4, 1.22, 1.8]], BARREL = [[0, 0, PI / 2, 1.22, 1.2]];
const FUJI = vee(1.045, 0.915, 1.8), FUJI_S = vee(0.84, 0.73, 1.2);
const TAIKO = [[0, 0, 0, 2.17, 1.2], [-1.13, 0, PI / 2, 0.96, 1.2], [1.13, 0, PI / 2, 0.96, 1.2]];
const LOG = [[-0.775, 0, 0, 1.55, 0.75], [0.775, 0, 0, 1.55, 0.75]], BYOBU = screenLeaf.map(([x, r]) => [x, 0, r, 0.64, 1.1]);
const PLANTER = [[0, 0, 0, 3.66, 1.1], [0, 0, PI / 2, 3.66, 1.1]], BAMBOO = [[0, 0, PI / 2, 2.08, 2.3]];
const FENCE = dragonRun.map(({ x, z, half, turn }) => [x, z, turn, half * 2 + 0.02, 0.95]);
const tentHit = (hx: number, hz: number, wall: number, h: number): Shape[] => [{ b: [0, wall / 2, 0, hx, wall / 2, hz] }, { p: [wall, h, 0.08, ...box4(hx, hz)] }];

export const KINDS: Record<string, Kind> = {
  dragon: { h: 1.85, rad: 13.6, span: [13.3, 1], hit: FENCE.map(flatHit) },
  tansu: { h: 1.8, rad: 0.92, hit: tentHit(0.73, 0.535, 1.7, 1.8) },
  cart: { h: 1.5, rad: 1.72, hit: CART.map(flatHit) },
  keep: { h: 1.85, rad: 1.1, hit: tentHit(0.72, 0.72, 1.7, 1.85) },
  casks: { h: 1.8, rad: 0.66, hit: CASKS.map(flatHit) },
  barrel: { h: 1.2, rad: 0.65, hit: BARREL.map(flatHit) },
  fuji: { h: 1.8, rad: 1.4, hit: FUJI.map(flatHit) },
  fujiS: { h: 1.2, rad: 1.12, hit: FUJI_S.map(flatHit) },
  shrine: { h: 1.9, rad: 1.65, hit: tentHit(1.15, 0.72, 1.5, 1.9) },
  taiko: { h: 1.2, rad: 1.25, hit: TAIKO.map(flatHit) },
  byobu: { h: 1.1, rad: 1.1, hit: BYOBU.map(flatHit) },
  log: { h: 0.75, rad: 1.6, hit: LOG.map(flatHit) },
  bamboo: { h: 2.3, rad: 1.15, hit: BAMBOO.map(flatHit) },
  planter: { h: 1.1, rad: 1.95, hit: PLANTER.map(flatHit) },
  bell: {
    h: 3.9, rad: 1.4,
    hit: [...[1, 2, 3].map((k) => ({ b: [0, RUNG * k - 0.03, -0.2 - 0.32 * RUNG * k, 0.34 - 0.025 * k, 0.03, 0.085] })), { b: [0, 1.5, -0.68, 0.27, 0.035, 0.08] },
      ...[-1, 1].flatMap((s) => [0, 1, 2].flatMap((i) => [{ b: [s * (0.34 - 0.04 * i), 0.25 + 0.5 * i, -0.26 - 0.16 * i, 0.04, 0.25, 0.085] }, { b: [s * (0.34 - 0.04 * i), 0.25 + 0.5 * i, -1.07 + 0.15 * i, 0.035, 0.25, 0.08] }])),
      ...[-1, 1].map((s) => ({ b: [s * 1.05, 1.875, -0.62, 0.08, 1.875, 0.08] })), { b: [0, 3.62, -0.62, 1.35, 0.075, 0.075] }, { b: [0, 3.34, -0.62, 1.15, 0.04, 0.04] }, { b: [0, 3.12, -0.62, 0.22, 0.25, 0.22] }],
  },
};

function inShape(p: Shape, x: number, y: number, z: number): boolean {
  if ('b' in p) {
    const [cx, cy, cz, hx, hy, hz, turn = 0] = p.b;
    const c = cos(turn), s = sin(turn);
    return abs((x - cx) * c - (z - cz) * s) <= hx && abs(y - cy) <= hy && abs((x - cx) * s + (z - cz) * c) <= hz;
  }
  const [y0, y1, top, ...ring] = p.p;
  if (y < y0 || y > y1) return false;
  const s = 1 - ((1 - top) * (y - y0)) / (y1 - y0);
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length;
    let ex = ring[j + 1] - ring[i + 1], ez = ring[i] - ring[j];
    const l = hypot(ex, ez);
    ex /= l;
    ez /= l;
    let d = ex * ring[i] + ez * ring[i + 1];
    if (d < 0) { ex = -ex; ez = -ez; d = -d; }
    if (d * s - ex * x - ez * z < 0) return false;
  }
  return true;
}

const covers = new Map<MapData, (x: number, y: number, z: number) => boolean>();

/** Whether a point is inside a piece of one field's cover. */
export function coverOf(map: MapData): (x: number, y: number, z: number) => boolean {
  let inside = covers.get(map);
  if (inside) return inside;
  const pieces = placements(map).map((p) => ({ ...p, ...KINDS[p.type], c: cos(p.r), s: sin(p.r) }));
  inside = (x, y, z) => {
    for (const piece of pieces) {
      const dx = x - piece.x, dz = z - piece.z;
      if (y > piece.h + 0.05 || dx * dx + dz * dz > piece.rad * piece.rad * 1.1) continue;
      const u = dx * piece.c - dz * piece.s, w = dx * piece.s + dz * piece.c;
      if (piece.span && (abs(u) > piece.span[0] || abs(w) > piece.span[1])) continue;
      if (piece.hit.some((shape) => inShape(shape, u, y, w))) return true;
    }
    return false;
  };
  covers.set(map, inside);
  return inside;
}
