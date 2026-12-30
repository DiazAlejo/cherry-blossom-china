// Hub section 10: grounds. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, atan2, ceil, cos, hypot, max, min, mix, PI, round, sin, sqrt, V3, CREAM, DEEP, DWOOD, GOLD, MAP, PINK, RED, STONE, STONE2, WHITE, ball, box, cyl, disc, face, Kit, own, pick, rr, shape, sheet, sub, panel, MAT, gable, paperLantern, stoneLantern, wall, TIERS, CELL, FRONT } = hub;
/* ============================================================================
   10. GROUNDS
   Plaza, boundary walls, the arena's gate, the walkway round the netted field, the spots matches
   start from, planting. The field itself is a plain stand-in: the match map belongs to the game.
   ========================================================================== */
// Three rings around one middle: the hub, blossom trees on a rising slope, and the city on top of it.
const RINGS = { x: 1, z: -14, rise: [60, 84], top: 7, houses: 93, towers: [126, 162] };
const landY = (r) => RINGS.top * THREE.MathUtils.smoothstep(r, ...RINGS.rise) - 0.08;
const EAST_POND = { x: 14.6, z: -11.6, w: 5.2, d: 4.6 };
const SPOT = 0x1fe08a;
const TREES = []; // { x, y, z, s, ry, kind, tint }
function bench(k, x, z, ry) { k.within(x, 0, z, ry, () => { for (const s of [-1, 1]) k.add('stone', box(0.3, 0.42, 0.42, 0.03), s * 0.7, 0.21, 0, STONE2); for (let i = 0; i < 3; i++) k.add('wood', box(2.0, 0.06, 0.145, 0.012, 0.6), 0, 0.45, (i - 1) * 0.155, 0xa06a40); k.solid(0, 0, 1.0, 0.24, 0, 0.6); }); }
function shrub(k, x, y, z, r, color, draw) {
  const turn = rr(0, 6), scale = [rr(1, 1.25), 0.78, rr(0.9, 1.15)];
  if (draw) k.add('hedge', ball(r, 14, 10), x, y + r * 0.42, z, color, 0, turn, 0, scale);
}
function bed(k, x, z, w, d, trees, pond = false) { // raised planting bed with a stone kerb
  k.within(x, 0, z, 0, () => {
    for (const s of [-1, 1]) { k.add('stone', box(w, 0.46, 0.32, 0.03, 0.6), 0, 0.23, s * (d / 2 - 0.16), STONE); k.add('stone', box(0.32, 0.46, d - 0.64, 0.03, 0.6), s * (w / 2 - 0.16), 0.23, 0, STONE); }
    if (pond) k.add('stone', cyl(0.52, 0.66, 0.31, 14), 0, 0.265, 0, STONE2);
    else k.add('turf', sheet(shape(), ceil(w * 2), ceil(d * 2), (a, b) => [(a - 0.5) * (w - 0.6), 0.36 + 0.16 * sin(a * PI) * sin(b * PI), (b - 0.5) * (d - 0.6)], (a, b, p) => [p[0], p[2]], [0, 1, 0]), 0, 0, 0, 0x5d7a3a);
    k.solid(0, 0, w / 2, d / 2, 0, 0.5);
    // Keep the planting seed in step so replacing one bed does not move trees elsewhere.
    for (let i = 0, n = round(w * d / 3.2); i < n; i++) shrub(k, rr(-w / 2 + 0.75, w / 2 - 0.75), 0.4, rr(-d / 2 + 0.75, d / 2 - 0.75), rr(0.28, 0.48), pick([0x55722f, 0x6a7f33, 0x3f6233, 0x86402f]), !pond);
  });
  for (const [dx, dz, kind, s] of trees) { TREES.push({ x: x + dx, y: 0.4, z: z + dz, s, ry: rr(0, 6.28), kind }); k.post(x + dx, z + dz, 0.3, 5); }
}
function netting(k, x0, z0, x1, z1, h) { const L = hypot(x1 - x0, z1 - z0); k.within((x0 + x1) / 2, 0, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), () => {
  k.solid(0, 0, L / 2, 0.15, 0, 6); const n = max(1, round(L / 4.4)); for (let i = 0; i <= n; i++) k.add('paint', cyl(0.05, 0.06, h, 10), mix(-L / 2, L / 2, i / n), h / 2, 0, 0x3a4a44); k.rod('paint', [-L / 2, h - 0.03, 0], [L / 2, h - 0.03, 0], 0.03, 0x3a4a44, 6);
  k.add('paint', box(L, 0.5, 0.08, 0, 1), 0, 0.27, 0, 0x2c6a52); const s = shape(); face(s, [[-L / 2, 0.5, 0], [L / 2, 0.5, 0], [L / 2, h, 0], [-L / 2, h, 0]], [0, 0, 1], [[0, 0], [L, 0], [L, h - 0.5], [0, h - 0.5]]); k.add('net', s, 0, 0, 0, 0x1d2622); }); }
/* Lantern strings, from the middle roof of the temple out to posts round the plaza. On the store's side the posts stand
   on its sign. The rope hangs as it does over the game's lantern street. */
const STRINGS = () => {
  const ends = [], { eave, edge } = TIERS[1], r0 = eave - 0.05;
  for (const s of [-1, 1]) { for (const x of [3.3, 9.9, 16.5, 21.4]) ends.push([s * x, MAP.south - 0.7]); for (const x of [5.9, 11.6, 17.2, 21.4]) ends.push([s * x, MAP.north + 0.6]); } for (const z of [-13, -7.8, -2.6, 2.6, 7.8, 13]) ends.push([-22.25, z]); for (const z of [-12.6, -7.7, -2.8, 2.1, 7]) ends.push([22.25, z]);
  return ends.map(([x, z]) => {
    const q = r0 / max(abs(x), abs(z)), a = [x * q, edge - 0.1 + 0.55 * (min(abs(x), abs(z)) * q / eave) ** 4, z * q], at = [x, 5.2, z], long = hypot(...sub(at, a));
    return { at, long, foot: x > -22, rope: (t) => [mix(a[0], x, t), mix(a[1], at[1], t) - sin(PI * t) * long * 0.07, mix(a[2], z, t)] };
  });
};
function buildLanterns() {
  const points = own(74, () => STRINGS().flatMap(({ rope, long }) => { const n = round(long / 1.9); return Array.from({ length: n }, (_, i) => [...rope((i + 0.5) / n), rr(0.8, 1.05)]); }));
  const group = new THREE.Group(), { sizes, near } = hangLanterns(points, MAT.lantern), seen = new V3(1e9, 0, 0); group.add(...sizes);
  group.near = (eye) => { if (eye.distanceToSquared(seen) < 1) return; seen.copy(eye); near(eye); };
  group.near(new V3()); return group;
}
function buildGrounds() {
  const k = new Kit('grounds'), M = MAP, { half: LH } = M.gate, A = M.arena, F = M.field;
  const ground = (mat, color, x0, z0, x1, z1, step) => k.add(mat, sheet(shape(), ceil((x1 - x0) / step), ceil((z1 - z0) / step), (a, b) => [mix(x0, x1, a), 0, mix(z0, z1, b)], (a, b, p) => [p[0], p[2]], [0, 1, 0]), 0, 0, 0, color), pave = (...q) => ground('paving', 0xffffff, ...q);
  const around = (mat, color, o, i, step) => { ground(mat, color, o.x0, i.z1, o.x1, o.z1, step); ground(mat, color, o.x0, o.z0, o.x1, i.z0, step); ground(mat, color, o.x0, i.z0, i.x0, i.z1, step); ground(mat, color, i.x1, i.z0, o.x1, i.z1, step); }; // the frame between two rectangles
  pave(M.west, M.north, M.range.x0, M.south, 0.36); const edge = { x0: F.x0 - A.apron, x1: F.x1 + A.apron, z0: F.z0 - A.apron, z1: F.z1 + A.apron }; around('paving', 0xffffff, { ...A, z1: M.north }, edge, 0.5); around('paint', 0x485058, edge, F, 0.5);
  // Boundary, open only at the gate, and the wall round the arena behind it.
  wall(k, M.west, M.south, M.east, M.south); wall(k, M.west, M.south, M.west, M.north); wall(k, M.east, M.north, M.east, M.south); wall(k, M.west, M.north, -LH, M.north); wall(k, LH, M.north, M.east, M.north);
  wall(k, A.x0, M.north - 0.21, A.x0, A.z0); wall(k, A.x0, A.z0, A.x1, A.z0); wall(k, A.x1, A.z0, A.x1, M.north - 0.21);
  // Gate.
  k.within(0, 0, M.north, 0, () => {
    for (const s of [-1, 1]) { const x = s * 3.35; k.add('lacquer', cyl(0.2, 0.22, 4.5, 20, 9), x, 2.25, 0, RED); k.add('stone', cyl(0.3, 0.36, 0.24, 20), x, 0.12, 0, STONE); k.add('gold', cyl(0.225, 0.225, 0.1, 20), x, 0.32, 0, GOLD); k.post(x, 0, 0.26, 5); for (const f of [-1, 1]) { k.add('lacquer', box(0.2, 3.1, 0.2, 0.02, 0.6), x, 1.55, f * 0.95, RED); k.add('stone', box(0.34, 0.2, 0.34, 0.03), x, 0.1, f * 0.95, STONE); k.post(x, f * 0.95, 0.16, 4); k.bar('lacquer', [x, 2.7, f * 0.95], [x, 3.3, 0], 0.12, 0.16, RED); } }
    k.add('lacquer', box(8.3, 0.34, 0.26, 0.02, 0.6), 0, 3.62, 0, RED); k.add('lacquer', box(8.9, 0.3, 0.34, 0.02, 0.6), 0, 4.6, 0, RED); for (const s of [-1, 1]) { k.add('gold', box(0.07, 0.36, 0.28), s * 4.15, 3.62, 0, GOLD); k.add('gold', box(0.07, 0.32, 0.36), s * 4.45, 4.6, 0, GOLD); }
    for (const x of [-2.55, 2.55]) k.add('lacquer', box(0.18, 0.7, 0.18), x, 4.12, 0, RED); k.add('wood', box(4.4, 0.86, 0.12, 0.02, 0.6), 0, 4.12, 0.03, DWOOD); for (const f of [0, PI]) k.add('sign', panel(4.2, 0.74, CELL.gate), 0, 4.12, f ? -0.036 : 0.096, 0xffffff, 0, f);
    for (let i = 0; i <= 8; i++) { const x = mix(-4, 4, i / 8); k.add('paint', box(0.13, 0.13, 2.3), x, 4.83, 0, RED); for (const s of [-1, 1]) k.add('paint', box(0.136, 0.136, 0.03), x, 4.83, s * 1.16, CREAM); }
    for (const s of [-1, 1]) k.add('paint', box(9.3, 0.13, 0.13, 0, 0.8), 0, 4.95, s * 1.0, RED); k.add('plaster', box(9.4, 0.04, 2.6, 0, 0.6), 0, 5.03, 0, WHITE);
    gable(k, { len: 9.8, half: 1.75, y: 4.98, h: 1.15, rows: 4, ridgeW: 0.34, ridgeH: 0.46, boards: DEEP }); for (const s of [-1, 1]) { const g = shape(); face(g, [[s * 4.7, 5.02, -1.2], [s * 4.7, 5.02, 1.2], [s * 4.7, 5.85, 0]], [s, 0, 0]); k.add('plaster', g, 0, 0, 0, WHITE); }
    for (const s of [-1, 1]) paperLantern(k, s * 1.9, 3.45, 0.02, 0.85);
  });
  // The threshold under the open gate, and the beam over it.
  k.add('stone', box(7.3, 0.03, 0.5, 0.01, 0.6), 0, 0.015, -18.1, STONE); k.add('wood', box(7.3, 0.2, 0.2, 0.02, 0.6), 0, 3.5, -18.1, DWOOD);
  // The spots matches start from: flat, so they are neither a solid nor a deck and the server's walk does not know them. Each layer lies a few millimetres over the last.
  // As in 2K: a green ring lying in its own glow, and in it a cherry blossom with one petal toward the court.
  for (const x of M.spots.xs) k.within(x, 0, M.spots.z, 0, () => {
    const { r } = M.spots, band = (r0, r1, seg = 48, edge = () => 1) => sheet(shape(), seg, 4, (a, b) => { const q = mix(r0, r1 * edge(a), b), w = (a - 0.25) * PI * 2; return [cos(w) * q, 0, sin(w) * q]; }, (a, b, p) => [p[0], p[2]], [0, 1, 0]);
    const halo = band(r * 0.72, r * 1.5); halo.c = []; for (let i = 0; i < halo.p.length; i += 3) { const t = 1 - (hypot(halo.p[i], halo.p[i + 2]) / r - 0.72) / 0.78; halo.c.push(0.02 * t * t, 0.5 * t * t, 0.24 * t * t); }
    const petals = (a) => { const u = abs(cos(a * PI * 5)); return 0.3 + 0.7 * sqrt(u) - (u > 0.99 ? 0.16 : 0); }; // five round petals, each notched at its tip
    k.add('paint', disc(r), 0, 0.01, 0, 0x0c3b2a); k.add('halo', halo, 0, 0.014, 0); k.add('lamp', band(r * 0.84, r), 0, 0.018, 0, SPOT); k.add('lamp', band(r * 0.17, r * 0.72, 60, petals), 0, 0.018, 0, PINK); k.add('lamp', disc(r * 0.11, 20, 1), 0, 0.018, 0, GOLD);
  });
  for (const s of [-1, 1]) k.within(s * M.spots.xs.at(-2), 3, F.z1 + 0.12, 0, () => { k.add('lacquer', box(3.5, 0.84, 0.1, 0.015, 0.6), 0, 0, 0, RED); k.add('sign', panel(3.36, 0.7, CELL.spots), 0, 0, 0.056); });
  // Planting, lanterns and seats around the plaza, clear of both crossing paths.
  bed(k, -14.6, -11.6, 5.2, 4.6, [[0, 0, 'cherry', 1.12]]); bed(k, EAST_POND.x, EAST_POND.z, EAST_POND.w, EAST_POND.d, [[0, 0, 'maple', 1.05]], true); bed(k, -14.6, 13.4, 5.2, 4.6, [[0, 0, 'maple', 1.1]]); bed(k, 14.6, 13.4, 5.2, 4.6, [[0, 0, 'cherry', 1.15]]);
  bed(k, -28.0, 17.6, 10.4, 4.5, [[-3, 0.8, 'cherry', 0.78], [3.1, 0.6, 'cherry', 0.74]]);
  for (const x of [-14.6, 14.6]) { bench(k, x, -8.7, 0); bench(k, x, 10.5, 0); } bench(k, 18.6, 17.8, 0); bench(k, -18.6, 17.8, 0);
  for (const s of [-1, 1]) { for (const z of [-10.8, -14.8, 11.6, 16.4]) stoneLantern(k, s * 3.95, z, 1.05); for (const z of [-3.95, 3.95]) stoneLantern(k, s * 12.4, z, 1.05); for (const z of [-20.4, -23.6]) stoneLantern(k, s * 3.95, z, 0.9); }
  for (const { at: [x, y, z], foot, rope } of STRINGS()) {
    const low = foot ? 0 : FRONT.ceil + 1.05; if (foot) { k.add('stone', cyl(0.16, 0.22, 0.35, 8), x, 0.1, z, STONE2); k.post(x, z, 0.12, 5); } k.add('paint', cyl(0.05, 0.07, y - low + 0.1, 8), x, (y + low + 0.1) / 2, z, 0x5d1510);
    for (let i = 0; i < 12; i++) k.rod('lamp', rope(i / 12), rope((i + 1) / 12), 0.014, 0x1a1214, 3);
  }
  // Stand-in field: turf, lines, nets.
  k.add('turf', sheet(shape(), 60, 32, (a, b) => [mix(F.x0, F.x1, a), 0, mix(F.z0, F.z1, b)], (a, b, p) => [p[0], p[2]], [0, 1, 0]), 0, 0, 0, 0x6f9148);
  const line = (x, z, w, d) => k.add('paint', box(w, 0.012, d, 0, 1.5), x, 0.008, z, WHITE), fz = (F.z0 + F.z1) / 2, fw = F.x1 - F.x0 - 3, fd = F.z1 - F.z0 - 3;
  for (const s of [-1, 1]) { line(0, fz + s * fd / 2, fw + 0.1, 0.1); line(s * fw / 2, fz, 0.1, fd); line(s * (fw / 2 - 5), fz, 0.1, fd); } line(0, fz, 0.1, fd); for (let i = 0; i < 40; i++) { const a = (i + 0.5) / 40 * PI * 2; k.add('paint', box(0.1, 0.012, 0.475), cos(a) * 3, 0.008, fz + sin(a) * 3, WHITE, 0, -a); }
  netting(k, F.x0, F.z0, F.x1, F.z0, 5); netting(k, F.x0, F.z0, F.x0, F.z1, 5); netting(k, F.x1, F.z0, F.x1, F.z1, 5);
  netting(k, F.x0, F.z1, -F.mouth, F.z1, 5); netting(k, F.mouth, F.z1, F.x1, F.z1, 5);
  for (const { x0, x1, z0, z1, o } of [{ ...F, o: 0.3 }, { ...edge, o: -0.05 }]) { for (const z of [z0 - o, z1 + o]) line(0, z, x1 - x0 + 2 * o + 0.1, 0.1); for (const x of [x0 - o, x1 + o]) line(x, (z0 + z1) / 2, 0.1, z1 - z0 + 2 * o); } // white along both edges of the strip
  k.within(0, 0, F.z1, 0, () => { // the opening at mid-court: a red frame round two net gates, which stay shut
    const W = F.mouth, H = 3.2; k.solid(0, 0, W, 0.15, 0, 6); for (const s of [-1, 1]) { k.add('lacquer', box(0.22, H + 0.3, 0.22, 0.02, 0.6), s * W, (H + 0.3) / 2, 0, RED); k.add('stone', box(0.4, 0.2, 0.4, 0.03), s * W, 0.1, 0, STONE); }
    k.add('lacquer', box(2 * W + 0.9, 0.24, 0.28, 0.02, 0.6), 0, H + 0.12, 0, RED); k.rod('paint', [-W, 4.97, 0], [W, 4.97, 0], 0.03, 0x3a4a44, 6);
    const net = (x0, x1, y0, y1) => { const q = shape(); face(q, [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); k.add('net', q, 0, 0, 0, 0x1d2622); }; net(-W, W, H + 0.24, 5);
    for (const s of [-1, 1]) { const a = s * 0.05, b = s * (W - 0.16); net(min(a, b), max(a, b), 0.08, H - 0.05); for (const [p, q] of [[[a, 0.08, 0], [b, 0.08, 0]], [[a, H - 0.05, 0], [b, H - 0.05, 0]], [[a, 0.08, 0], [a, H - 0.05, 0]], [[b, 0.08, 0], [b, H - 0.05, 0]]]) k.rod('paint', p, q, 0.035, WHITE, 8); }
  });
  // Land beyond the walls.
  k.add('turf', disc(78, 72, 14), 0, -0.08, 0, 0x5f7440);
  for (let i = 0; i < 900; i++) { const near = pick(TREES), a = rr(0, 6.28), r = 3.6 * sqrt(hub.R()) * 1.35, x = near.x + cos(a) * r, z = near.z + sin(a) * r, q = rr(0, 6.28), s = rr(0.03, 0.055); if (near.kind !== 'cherry' || x < M.store.x1 + 2.7 || abs(x) > 22 || z < M.north + 0.4 || z > M.south - 0.4) continue; const g = shape(); face(g, [0, 1, 2, 3].map((j) => [cos(q + j * PI / 2) * s * (j % 2 ? 0.7 : 1), 0, sin(q + j * PI / 2) * s * (j % 2 ? 0.7 : 1)]), [0, 1, 0]); const inBed = abs(abs(x) - 14.6) < 2.6 && (abs(z + 11.6) < 2.3 || abs(z - 13.4) < 2.3); if (!inBed) k.add('paint', g, x, 0.009, z, pick([0xf6c3d2, 0xf1a9c0, 0xfbdde6])); }
  // First trees of the middle ring, near enough to need trunks and shadows.
  const outside = (x, z) => { const kind = hub.R() < 0.72 ? 'cherry' : 'maple'; TREES.push({ x: x + rr(-0.9, 0.9), y: -0.08, z: z + rr(-0.9, 0.9), s: rr(1.0, 1.45), ry: rr(0, 6.28), kind }); };
  for (let x = -38; x <= 40; x += 6.4) { outside(x, 25.2); outside(x + 3, 31.5); } for (let z = -20; z <= 20; z += 6.6) { outside(-40, z); outside(40.6, z); outside(-46.5, z + 3); outside(47, z + 3); }
  for (const s of [-1, 1]) for (const z of [-24, -30, -36, -42, -48, -54]) { outside(s * 30, z); outside(s * 36.5, z - 3); } for (let x = -22; x <= 22; x += 6.2) { outside(x, -58); outside(x + 3, -64); }
  return k;
}

Object.assign(hub, { EAST_POND, TREES, RINGS, landY, buildGrounds, buildLanterns });
})();
