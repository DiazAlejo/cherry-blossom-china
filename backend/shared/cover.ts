// The match field's cover, mirrored from the game page's `BK` hit shapes and `bunker()` placements; test/mirror.test.ts
// compares the two, so change both together. Metres, x east, y up, z south.

/** b box [x,y,z,hx,hy,hz,turn], p flat-sided [y0,y1,top,x,z,...], l turned profile [[y,r],..] about the upright axis, d drum lying along x [r,halfLength,y] */
export type Shape = { b: number[] } | { p: number[] } | { l: number[][] } | { d: number[] };

/** h: top of the piece. rad: circle round it. span: a tighter box for the one long piece. */
export interface Kind { h: number; rad: number; span?: number[]; hit: Shape[] }

export interface Placement { type: string; x: number; z: number; r: number }

const { PI, abs, atan2, cos, hypot, sin } = Math;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const DL = 11.5;
export const dragonZ = (x: number) => 0.45 * cos((x * PI) / 5.75);
export const dragonFat = (x: number) => (x < -9.5 ? mix(0.5, 1, (x + DL) / (DL - 9.5)) : 1);
export const dragonRun = Array.from({ length: 23 }, (_, i) => {
  const x0 = -DL + i, x1 = x0 + 1, z0 = dragonZ(x0), z1 = dragonZ(x1), x = x0 + 0.5;
  return { x, z: (z0 + z1) / 2, half: hypot(1, z1 - z0) / 2, turn: atan2(z0 - z1, 1), k: dragonFat(x) };
});

const box4 = (hx: number, hz: number) => [-hx, -hz, hx, -hz, hx, hz, -hx, hz];
const FUJI = [-1.045, -0.915, 1.045, -0.915, 0, 0.915], FUJI_S = [-0.84, -0.73, 0.84, -0.73, 0, 0.73];
// height between the bell ladder's three steps, in metres, as game/world/covers.js has it
const RUNG = 0.7 / 3;
const screenLeaf = [0, 1, 2, 3].map((i) => [(i - 1.5) * 0.512, i & 1 ? -0.6 : 0.6]);

export const KINDS: Record<string, Kind> = {
  dragon: {
    h: 1.85, rad: 13.6, span: [13.3, 1],
    hit: [...dragonRun.flatMap(({ x, z, half, turn, k }) => [{ b: [x, 0.34 * k, z, half + 0.02, 0.34 * k, 0.47 * k, turn] }, { b: [x, 0.79 * k, z, half + 0.02, 0.16 * k, 0.34 * k, turn] }]),
      { b: [-DL - 0.15, 0.25, dragonZ(DL), 0.22, 0.25, 0.2] }, { b: [-0.45 + DL, 1.12, dragonZ(DL), 0.4, 0.44, 0.38] }, { b: [DL + 0.2, 0.82, dragonZ(DL), 0.65, 0.8, 0.48] }, { b: [DL + 1.3, 0.83, dragonZ(DL), 0.45, 0.37, 0.28] }],
  },
  tansu: { h: 1.8, rad: 0.92, hit: [{ b: [0, 0.9, 0, 0.73, 0.9, 0.535] }] },
  cart: { h: 1.5, rad: 1.72, hit: [{ b: [0, 0.875, 0, 1.52, 0.625, 0.67] }, { b: [0, 0.13, 0, 1.4, 0.13, 0.6] }, ...[-1, 1].flatMap((x) => [-1, 1].map((s) => ({ b: [x, 0.29, s * 0.71, 0.29, 0.29, 0.05] })))] },
  keep: { h: 1.85, rad: 1.1, hit: [{ p: [0, 0.5, 0.88, ...box4(0.72, 0.72)] }, { b: [0, 0.8, 0, 0.56, 0.3, 0.56] }, { p: [1.05, 1.33, 0.55, ...box4(0.76, 0.76)] }, { b: [0, 1.44, 0, 0.39, 0.17, 0.39] }, { p: [1.56, 1.85, 0.2, ...box4(0.6, 0.6)] }] },
  casks: { h: 1.8, rad: 0.66, hit: [{ l: [[0, 0.54], [0.2, 0.6], [0.68, 0.6], [0.9, 0.54]] }, { l: [[0.9, 0.5], [1.1, 0.56], [1.58, 0.56], [1.8, 0.5]] }] },
  barrel: { h: 1.2, rad: 0.5, hit: [{ l: [[0, 0.414], [0.264, 0.46], [0.912, 0.46], [1.2, 0.414]] }] },
  fuji: { h: 1.8, rad: 1.4, hit: [{ p: [0, 1.8, 0.1, ...FUJI] }] },
  fujiS: { h: 1.2, rad: 1.12, hit: [{ p: [0, 1.2, 0.1, ...FUJI_S] }] },
  shrine: { h: 1.9, rad: 1.65, hit: [{ b: [0, 0.15, 0, 0.85, 0.15, 0.45] }, { b: [0, 0.42, 0, 1.05, 0.12, 0.65] }, ...[-0.72, 0.72].map((z) => ({ b: [0, 0.36, z, 1.385, 0.07, 0.07] })), { b: [0, 0.94, 0, 1, 0.4, 0.62] }, { b: [0, 1.39, 0, 1.15, 0.05, 0.825] }, { p: [1.44, 1.82, 0.25, ...box4(1.15, 0.85)] }, { l: [[1.82, 0.09], [1.9, 0.02]] }] },
  taiko: { h: 1.2, rad: 1.25, hit: [{ d: [0.48, 0.55, 0.72] }, { d: [0.43, 1.07, 0.72] }, { b: [0, 0.17, 0, 1.13, 0.17, 0.48] }] },
  byobu: { h: 1.1, rad: 1.1, hit: screenLeaf.map(([x, r]) => ({ b: [x, 0.55, 0, 0.32, 0.55, 0.03, r] })) },
  log: { h: 0.75, rad: 1.6, hit: [{ d: [0.275, 1.56, 0.48] }, { b: [0, 0.12, 0, 1.4, 0.12, 0.15] }] },
  bamboo: { h: 2.3, rad: 1.15, hit: [{ b: [0, 0.18, 0, 0.29, 0.18, 1.04] }, { b: [0, 1.27, 0, 0.155, 0.91, 1.04] }] },
  planter: { h: 1.1, rad: 1.95, hit: [0, PI / 2].flatMap((r) => [{ b: [0, 0.38, 0, 1.83, 0.38, 0.6, r] }, { b: [0, 0.91, 0, 1.71, 0.19, 0.39, r] }]) },
  bell: {
    h: 3.9, rad: 1.4,
    hit: [...[1, 2, 3].map((k) => ({ b: [0, RUNG * k - 0.03, -0.2 - 0.32 * RUNG * k, 0.34 - 0.025 * k, 0.03, 0.085] })), { b: [0, 1.5, -0.68, 0.27, 0.035, 0.08] },
      ...[-1, 1].flatMap((s) => [0, 1, 2].flatMap((i) => [{ b: [s * (0.34 - 0.04 * i), 0.25 + 0.5 * i, -0.26 - 0.16 * i, 0.04, 0.25, 0.085] }, { b: [s * (0.34 - 0.04 * i), 0.25 + 0.5 * i, -1.07 + 0.15 * i, 0.035, 0.25, 0.08] }])),
      ...[-1, 1].map((s) => ({ b: [s * 1.05, 1.875, -0.62, 0.08, 1.875, 0.08] })), { b: [0, 3.62, -0.62, 1.35, 0.075, 0.075] }, { b: [0, 3.34, -0.62, 1.15, 0.04, 0.04] }, { b: [0, 3.12, -0.62, 0.22, 0.25, 0.22] }],
  },
};

const at = (type: string, x: number, z: number, r = 0): Placement => ({ type, x, z, r });

// The NXL 2026 World Cup layout scaled by 0.8: the Herons' half, which the Foxes' half mirrors.
const HALF: [string, number, number, number][] = [
  ['fuji', 12.69, 8.97, -PI / 2], ['fujiS', 9.16, 10.34, 0], ['fuji', 6.11, 11.46, 0], ['fuji', 2.01, 11.46, 0],
  ['keep', 5.56, 7.82, 0], ['keep', 10.42, 2.4, 0], ['keep', 15.34, -5.4, 0], ['keep', 12.84, -7.1, 0],
  ['casks', 15.37, 6.06, 0], ['casks', 3.68, 2.88, 0], ['barrel', 0.8, 2.2, 0],
  ['tansu', 14.6, 0, PI / 2], ['tansu', 8.94, -11.55, PI / 2], ['shrine', 4.32, -3.47, PI / 2], ['byobu', 8.31, -2.44, PI / 2], ['byobu', 1.49, -11.55, PI / 2],
  ['log', 7.34, -4.22, 2.17], ['log', 5.94, -6.25, 2.167], ['log', 2.6, -8.53, 2.518], ['taiko', 4.56, -7.3, 0], ['planter', 5.12, -12.2, PI / 4],
];

export const COVER: Placement[] = [
  at('barrel', 0, 7.73), at('cart', 0, 4.85, PI / 2), at('cart', 0, -1.19, PI / 2), at('barrel', 0, -6.9), at('dragon', 0, -9.56),
  ...[1, -1].flatMap((s) => [
    ...HALF.map(([type, x, z, r]) => at(type, s * x, z, s * r)),
    ...[-1.04, 1.04].map((z) => at('bamboo', s * (18.29 - 0.35), z, 0)),
    at('bell', s * (18.29 - 1.9), 0, (-s * PI) / 2),
  ]),
];

function inShape(p: Shape, x: number, y: number, z: number): boolean {
  if ('b' in p) {
    const [cx, cy, cz, hx, hy, hz, turn = 0] = p.b;
    const c = cos(turn), s = sin(turn);
    return abs((x - cx) * c - (z - cz) * s) <= hx && abs(y - cy) <= hy && abs((x - cx) * s + (z - cz) * c) <= hz;
  }
  if ('d' in p) {
    const [r, halfLength, cy] = p.d;
    return abs(x) < halfLength && (y - cy) ** 2 + z * z < r * r;
  }
  if ('p' in p) {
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
  const profile = p.l;
  if (y < profile[0][0] || y > profile.at(-1)![0]) return false;
  let i = 1;
  while (profile[i][0] < y) i++;
  const [y0, r0] = profile[i - 1], [y1, r1] = profile[i];
  return hypot(x, z) < mix(r0, r1, (y - y0) / (y1 - y0 || 1));
}

const pieces = COVER.map((p) => ({ ...p, ...KINDS[p.type], c: cos(p.r), s: sin(p.r) }));

export function inCover(x: number, y: number, z: number): boolean {
  for (const piece of pieces) {
    const dx = x - piece.x, dz = z - piece.z;
    if (y > piece.h + 0.05 || dx * dx + dz * dz > piece.rad * piece.rad * 1.1) continue;
    const u = dx * piece.c - dz * piece.s, w = dx * piece.s + dz * piece.c;
    if (piece.span && (abs(u) > piece.span[0] || abs(w) > piece.span[1])) continue;
    if (piece.hit.some((shape) => inShape(shape, u, y, w))) return true;
  }
  return false;
}
