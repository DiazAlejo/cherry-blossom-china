// The match field's cover, mirrored from the game page's `BK` hit shapes and `bunker()` placements; test/mirror.test.ts
// compares the two, so change both together. Metres, x east, y up, z south.

/** b box [x,y,z,hx,hy,hz,turn], l turned profile [[y,r],..] about the upright axis, d drum lying along x [r,halfLength,y] */
export type Shape = { b: number[] } | { l: number[][] } | { d: number[] };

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

export const KINDS: Record<string, Kind> = {
  dragon: {
    h: 1.85, rad: 13.6, span: [13.3, 1],
    hit: [...dragonRun.flatMap(({ x, z, half, turn, k }) => [{ b: [x, 0.34 * k, z, half + 0.02, 0.34 * k, 0.47 * k, turn] }, { b: [x, 0.79 * k, z, half + 0.02, 0.16 * k, 0.34 * k, turn] }]),
      { b: [-DL - 0.15, 0.25, dragonZ(DL), 0.22, 0.25, 0.2] }, { b: [-0.45 + DL, 1.12, dragonZ(DL), 0.4, 0.44, 0.38] }, { b: [DL + 0.2, 0.82, dragonZ(DL), 0.65, 0.8, 0.48] }, { b: [DL + 1.3, 0.83, dragonZ(DL), 0.45, 0.37, 0.28] }],
  },
  crates: { h: 1.62, rad: 0.95, hit: [{ b: [0, 0.5, 0, 0.62, 0.5, 0.62] }, { b: [0, 1.31, 0, 0.49, 0.31, 0.49] }] },
  jar: { h: 1.57, rad: 1, hit: [{ l: [[0, 0.67], [0.19, 0.66]] }, { l: [[0.18, 0.47], [0.36, 0.59], [0.6, 0.73], [0.82, 0.79], [0.94, 0.775], [1.08, 0.7], [1.18, 0.54], [1.31, 0.45], [1.34, 0.5], [1.45, 0.21], [1.57, 0.09]] }] },
  drum: { h: 1.5, rad: 1, hit: [{ d: [0.67, 0.3, 0.83] }, { d: [0.6, 0.56, 0.83] }, { b: [0, 0.25, 0, 0.6, 0.25, 0.55] }] },
  pagoda: { h: 2.9, rad: 1.35, hit: [{ b: [0, 0.19, 0, 0.78, 0.19, 0.78] }, { b: [0, 0.69, 0, 0.66, 0.31, 0.66] }, { b: [0, 1.07, 0, 0.88, 0.09, 0.88] }, { b: [0, 1.4, 0, 0.58, 0.28, 0.58] }, { b: [0, 1.75, 0, 0.77, 0.09, 0.77] }, { b: [0, 2.04, 0, 0.5, 0.24, 0.5] }, { b: [0, 2.36, 0, 0.66, 0.09, 0.66] }, { l: [[2.4, 0.2], [2.9, 0.04]] }] },
  bamboo: { h: 2.3, rad: 1.15, hit: [{ b: [0, 0.18, 0, 0.29, 0.18, 1.04] }, { b: [0, 1.27, 0, 0.155, 0.91, 0.93] }] },
  planter: { h: 1.3, rad: 2.2, hit: [PI / 4, -PI / 4].flatMap((r) => [{ b: [0, 0.43, 0, 2.07, 0.43, 0.53, r] }, { b: [0, 1.02, 0, 1.93, 0.25, 0.34, r] }]) },
  screen: { h: 2.05, rad: 1.6, hit: [{ b: [0, 1, 0, 0.06, 1, 1.45] }, ...[-1.31, -1.12, 1.12, 1.31].map((z) => ({ b: [0, 0.08, z, 0.17, 0.08, 0.1] }))] },
};

const at = (type: string, x: number, z: number, r = 0): Placement => ({ type, x, z, r });

export const COVER: Placement[] = [
  at('planter', 0, 0), at('dragon', 0, -12), at('crates', 0, -13.25),
  // The two halves mirror each other: a half turn stands in for the mirror.
  ...[-1, 1].flatMap((s) => {
    const turn = s > 0 ? PI : 0;
    return [
      ...[[3.4, 12.8], [8, 11.8], [13, 13]].map(([x, z]) => at('drum', s * x, z, turn)),
      ...[[15.5, -5], [5.5, 5], [17, 11]].map(([x, z]) => at('crates', s * x, z, turn)),
      ...[[5.8, -6.2], [11.5, 5.2], [17, -9]].map(([x, z]) => at('jar', s * x, z, turn)),
      at('pagoda', s * 9, -0.7, turn), at('bamboo', s * 15, 3, turn),
      at('screen', s * (22.86 - 0.35), 0, turn),
    ];
  }),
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
