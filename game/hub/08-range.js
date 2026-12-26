// Hub section 08: firing range. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, cos, floor, hypot, mix, PI, round, sin, V3, DWOOD, INK, LANE_W, LANES, laneX, MAP, MOVE, ORANGE, RED, STONE, STONE2, TEAL, WHITE, WOOD, ball, box, cyl, face, Kit, own, prism, shape, sheet, panel, gable, lampAt, WAYS } = hub;
/* ============================================================================
   8. FIRING RANGE
   A timber hall open to the lane, modeled on a Japanese archery hall: shooters
   stand at the south end, targets stand on the lawn to the north, and a roofed
   sand bank stops the darts. The plaza side has one way in.
   ========================================================================== */
const TARGETS = []; // { kind, lane, distance, group, run, parts }
// [kind, lane, metres from the firing line, run]. The first three posts stand as on the sketch. A target with a run rides
// on rails: 'side' from lane to lane, 'depth' toward you and away, between two ends in those units, at up to `top` metres a second.
const SPOTS = [
  ['post', 1, 9.5, { way: 'depth', ends: [5.6, 17], top: 2.6 }], ['post', 5, 13.5, { way: 'depth', ends: [17, 6.4], top: 3.3 }], ['post', 3, 19, { way: 'side', ends: [5, 0], top: MOVE.walk }],
  ['gong', 0, 14], ['plates', 2, 14.5], ['daruma', 4, 7], ['round', 0, 24.2], ['round', 1, 24.2], ['round', 2, 24.2], ['round', 3, 24.2], ['round', 4, 24.2], ['round', 5, 24.2],
  ['post', 2.5, 11.5, { way: 'side', ends: [1.7, 4.3], top: 2.2 }],
];
const MOVERS = []; // { group, shade }: every piece whose shadow has to follow it
const RAIL = 0.22; // half the rail gauge
/* What stands still goes into k. part(act, foot, hit, draw) adds a piece that reacts to darts in its own way (ACTS, section 15):
   it moves about its foot, and hit says whether a point, measured from the target's own foot, is inside it. */
const DOLLS = [0.17, 0.2, 0.15, 0.18], dollAt = (i) => [(i - 1.5) * 0.39, 1.015 + DOLLS[i] * 0.9], THICK = 0.05; // THICK: half the depth darts test for a board, more than they fly between two tests
const TARGET_KIT = {
  post(k, part) { // domed board on a post, as drawn
    k.add('steel', cyl(0.3, 0.34, 0.05, 20), 0, 0.025, 0, 0x55595f);
    part('tip', [0, 0.05, 0], (x, y, z) => abs(z) < THICK && (y < 1.2 ? abs(x) < THICK : y < 1.536 ? abs(x) < 0.46 : hypot(x / 0.46, (y - 1.536) / 0.464) < 1), (k) => {
    k.add('paint', cyl(0.045, 0.045, 1.25, 12), 0, 0.65, 0, 0xe9e4da); for (const y of [0.35, 0.75]) k.add('paint', cyl(0.047, 0.047, 0.16, 12), 0, y, 0, RED);
    const dome = (w, h) => [[-w, 0], [w, 0], ...Array.from({ length: 17 }, (_, i) => { const a = i / 16 * PI; return [cos(a) * w, h * 0.42 + sin(a) * h * 0.58]; })];
    k.add('wood', prism(dome(0.46, 0.8), 0.06), 0, 1.2, 0, 0xb98a58); const s = shape(), P = dome(0.43, 0.75), c = hub.CELL.dome; face(s, P.map((q) => [q[0], q[1] + 1.222, 0.034]), [0, 0, 1], P.map((q) => [mix(c.u0, c.u1, 0.5 + q[0] / 0.86), mix(c.v0, c.v1, q[1] / 0.75)])); k.add('sign', s); });
  },
  gong(k, part) { // steel disc on chains in a timber frame
    for (const s of [-1, 1]) { k.add('wood', box(0.12, 2.1, 0.12, 0.01), s * 0.75, 1.05, 0, DWOOD); k.add('wood', box(0.12, 0.1, 0.9, 0.01), s * 0.75, 0.05, 0, DWOOD); }
    k.add('wood', box(1.9, 0.13, 0.16, 0.012), 0, 2.08, 0, RED);
    part('swing', [0, 2.02, 0], (x, y, z) => abs(z) < THICK && hypot(x, y - 1.3) < 0.44, (k) => { for (const s of [-1, 1]) k.rod('steel', [s * 0.26, 2.02, 0], [s * 0.26, 1.62, 0], 0.012, 0x8b9097, 5); k.add('steel', cyl(0.44, 0.44, 0.03, 36), 0, 1.3, 0, 0xc9ccd0, PI / 2); const s = shape(), c = hub.CELL.gong; face(s, Array.from({ length: 32 }, (_, i) => [cos(i * PI / 16) * 0.42, 1.3 + sin(i * PI / 16) * 0.42, 0.017]), [0, 0, 1], Array.from({ length: 32 }, (_, i) => [mix(c.u0, c.u1, 0.5 + cos(i * PI / 16) * 0.5), mix(c.v0, c.v1, 0.5 + sin(i * PI / 16) * 0.5)])); k.add('sign', s); });
  },
  plates(k, part) { // six small falling plates on a beam
    for (const s of [-1, 1]) k.add('wood', box(0.1, 0.8, 0.5, 0.01), s * 0.72, 0.4, 0, DWOOD); k.add('wood', box(1.75, 0.12, 0.2, 0.012), 0, 0.86, 0, DWOOD);
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.27; k.add('steel', box(0.05, 0.08, 0.03), x, 0.95, 0, 0x8b9097); part('tip', [x, 0.985, 0], (X, Y, z) => abs(z) < THICK && hypot(X - x, Y - 1.1) < 0.115, (k) => { k.add('paint', cyl(0.115, 0.115, 0.018, 24), x, 1.1, 0, i % 2 ? WHITE : ORANGE, PI / 2); k.add('paint', cyl(0.045, 0.045, 0.022, 16), x, 1.1, 0, i % 2 ? ORANGE : WHITE, PI / 2); }); }
  },
  daruma(k, part) { // wish dolls to knock off a shelf
    for (const s of [-1, 1]) k.add('wood', box(0.09, 0.95, 0.3, 0.01), s * 0.66, 0.475, 0, WOOD); k.add('wood', box(1.62, 0.07, 0.36, 0.012), 0, 0.98, 0, 0xa06a40);
    DOLLS.forEach((r, i) => { const [x, y] = dollAt(i); part('tumble', [x, y, 0], (X, Y, Z) => hypot(X - x, Y - y, Z) < r, (k) => { k.add('lacquer', ball(r, 18, 12), x, y, 0, [RED, 0xe0a92e, WHITE, RED][i], 0, 0, 0, [1, 0.96, 0.94]); k.add('paint', ball(r * 0.72, 16, 10), x, y + r * 0.18, r * 0.36, 0xf2dcc0, 0, 0, 0, [1, 0.8, 0.86]); for (const s of [-1, 1]) { k.add('paint', ball(r * 0.17, 10, 8), x + s * r * 0.27, y + r * 0.26, r * 0.92, 0xffffff, 0, 0, 0, [1, 1, 0.5]); k.add('paint', ball(r * 0.08, 8, 6), x + s * r * 0.27, y + r * 0.26, r * 1.0, INK); k.add('paint', box(r * 0.34, r * 0.08, 0.02), x + s * r * 0.28, y + r * 0.5, r * 0.88, INK, 0, 0, -s * 0.3); } }); });
  },
  round(k, part) { // archery target leaning on the sand bank
    part('shake', [0, 0, 0], (x, y, z) => hypot(x, y - 0.42) < 0.39 && abs(z + (y - 0.42) * 0.22) < 0.07, (k) => { k.add('wood', cyl(0.4, 0.4, 0.09, 36), 0, 0.42, 0, 0xc79a66, PI / 2 - 0.22); const s = shape(), c = hub.CELL.kasumi; face(s, Array.from({ length: 36 }, (_, i) => [cos(i * PI / 18) * 0.39, sin(i * PI / 18) * 0.39, 0]), [0, 0, 1], Array.from({ length: 36 }, (_, i) => [mix(c.u0, c.u1, 0.5 + cos(i * PI / 18) * 0.5), mix(c.v0, c.v1, 0.5 + sin(i * PI / 18) * 0.5)])); k.add('sign', s, 0, 0.43, 0.05, 0xffffff, -0.22); });
  },
};
function buildRange() {
  const k = new Kit('range'), { x0, x1, line, back, end } = MAP.range, W = x1 - x0, cx = (x0 + x1) / 2, D = back - line, top = 3.35;
  // Hall floor and frame.
  k.add('plank', sheet(shape(), 50, 44, (a, b) => [mix(x0, x1, a), 0.12, mix(line - 0.3, back, b)], (a, b, p) => [p[2], p[0]], [0, 1, 0]), 0, 0, 0, 0xe0b98c); k.deck(cx, (line + back) / 2, W / 2, D / 2 + 0.3, 0.12);
  k.add('wood', box(W, 0.14, 0.12, 0, 0.8), cx, 0.06, line - 0.3, DWOOD); k.add('wood', box(0.12, 0.14, D + 0.3, 0, 0.8), x0, 0.06, (line + back) / 2, DWOOD);
  const PX = [x0 + 0.1, cx - 2.05, cx + 2.05, x1 - 0.1], PZ = [line + 0.05, line + 3.6, line + 7.2, back - 0.1];
  for (const x of PX) for (const z of PZ) { if (z !== PZ[0] && z !== PZ[3] && x !== PX[0] && x !== PX[3]) continue; k.add('wood', box(0.24, top, 0.24, 0.02, 0.4), x, top / 2, z, WOOD); k.add('stone', box(0.4, 0.18, 0.4, 0.03), x, 0.09, z, STONE); k.post(x, z, 0.17, 3); }
  for (const z of PZ) k.add('wood', box(W + 0.5, 0.3, 0.2, 0.02, 0.6), cx, top - 0.05, z, WOOD); for (const x of PX) k.add('wood', box(0.2, 0.26, D + 0.4, 0.02, 0.6), x, top + 0.2, (line + back) / 2, WOOD);
  k.add('lacquer', box(W + 0.5, 0.14, 0.24, 0.02, 0.6), cx, top + 0.17, PZ[0], RED);
  const half = D / 2 + 1.5, rise = 2.3, ry = top + 0.12, roofY = (t) => ry + rise * (0.42 * t + 0.58 * t * t);
  k.within(cx, 0, (line + back) / 2, 0, () => {
    gable(k, { len: W + 1.3, half, y: ry + 0.2, h: rise, rows: 6, ridgeW: 0.34, ridgeH: 0.5 });
    for (const f of [0, PI]) k.within(0, 0, 0, f, () => {
      k.add('plank', sheet(shape(), 26, 12, (a, t) => [mix(-W / 2 - 0.55, W / 2 + 0.55, a), roofY(t) + 0.1, half * (1 - t)], (a, t, p) => [p[0], p[2]], [0, -1, 0]), 0, 0, 0, 0xe2c096);
      for (let i = 0; i <= 26; i++) { const x = mix(-W / 2 - 0.45, W / 2 + 0.45, i / 26); for (let j = 0; j < 4; j++) { const a = j / 4, b = (j + 1) / 4; k.bar('wood', [x, roofY(a) + 0.03, half * (1 - a)], [x, roofY(b) + 0.03, half * (1 - b)], 0.09, 0.13, WOOD); } }
      k.bar('wood', [-W / 2 - 0.6, ry + 0.08, half + 0.02], [W / 2 + 0.6, ry + 0.08, half + 0.02], 0.06, 0.22, DWOOD);
    });
    for (const s of [-1, 1]) { const g = shape(), T = Array.from({ length: 13 }, (_, i) => { const t = i / 12 * 2 - 1; return [s * (W / 2 - 0.1), roofY(1 - abs(t) * (D / 2) / half) + 0.05, t * D / 2]; }); for (let i = 0; i < 12; i++) face(g, [[T[i][0], top + 0.2, T[i][2]], [T[i + 1][0], top + 0.2, T[i + 1][2]], T[i + 1], T[i]], [s, 0, 0]); k.add('plaster', g, 0, 0, 0, WHITE); k.add('plaster', g, -s * 0.12, 0, 0, WHITE, 0, 0, 0, [1, 1, 1]); for (const t of [-0.5, 0, 0.5]) k.add('wood', box(0.2, roofY(1 - abs(t) * D / 2 / half) - top - 0.1, 0.18), s * (W / 2 - 0.1), (roofY(1 - abs(t) * D / 2 / half) + top + 0.2) / 2, t * D / 2, WOOD); }
  });
  // Closed east and south walls: boards below, plaster above.
  const closed = (x, z, L, ry0) => k.within(x, 0, z, ry0, () => { k.add('plank', box(L, 1.1, 0.12, 0, 0.5), 0, 0.67, 0, 0xb88a5e); k.add('plaster', box(L, 2.1, 0.1, 0, 0.5), 0, 2.2, 0, WHITE); k.add('wood', box(L, 0.1, 0.18, 0, 0.8), 0, 1.24, 0, DWOOD); k.solid(0, 0, L / 2, 0.12, 0, 4); });
  closed(x1 - 0.06, (line + back) / 2, D, PI / 2); closed(cx, back - 0.06, W, 0);
  // Plaza side: low screen, with one 3 m way in.
  const door = [line + 4.2, line + 7.2];
  for (const [a, b] of [[line, door[0]], [door[1], back]]) { const L = b - a, z = (a + b) / 2; k.add('plank', box(0.12, 1.0, L, 0, 0.5), x0 + 0.06, 0.62, z, 0xb88a5e); k.add('wood', box(0.24, 0.09, L + 0.1, 0.015, 0.8), x0 + 0.06, 1.16, z, DWOOD); k.solid(x0 + 0.06, z, 0.12, L / 2, 0, 1.3); for (let i = 0, n = round(L / 0.42); i <= n; i++) k.add('wood', box(0.05, 1.7, 0.05), x0 + 0.06, 2.05, mix(a + 0.1, b - 0.1, i / n), WOOD); k.add('wood', box(0.09, 0.09, L), x0 + 0.06, 2.88, z, DWOOD); }
  for (const z of door) { k.add('lacquer', box(0.26, top, 0.26, 0.02, 0.4), x0 + 0.06, top / 2, z, RED); k.post(x0 + 0.06, z, 0.18, 3); }
  k.within(x0 - 0.34, 0, (door[0] + door[1]) / 2, -PI / 2, () => { k.add('wood', box(4.7, 0.98, 0.1, 0.02, 0.6), 0, 2.98, 0, DWOOD); k.add('sign', panel(4.56, 0.86, hub.CELL.range), 0, 2.98, 0.056); });
  const mark = (c, x, z, w, d, ry1, y) => { const s = shape(); face(s, [[-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2]], [0, 1, 0], [[c.u0, c.v0], [c.u1, c.v0], [c.u1, c.v1], [c.u0, c.v1]]); k.add('sign', s, x, y, z, 0xffffff, 0, ry1); };
  mark(hub.CELL.enter, x0 + 0.75, (door[0] + door[1]) / 2, 2.7, 0.9, -PI / 2, 0.126);
  const pendant = (x, z, power) => { k.add('steel', cyl(0.05, 0.18, 0.16, 16, 1, true), x, 3.0, z, 0x35393f); k.add('lamp', cyl(0.12, 0.12, 0.02, 14), x, 2.94, z, 0xffd9a0); k.rod('steel', [x, 3.08, z], [x, roofY(1 - abs(z - (line + back) / 2) / half) + 0.05, z], 0.01, 0x35393f, 4); lampAt(k, x, 2.88, z, [1, 0.74, 0.46], power, true); };
  for (const x of [-4.4, -1.5, 1.5, 4.4]) pendant(cx + x, back - 2.3, 6);
  // Firing line: a counter per lane, partitions between.
  const cz = line + 0.32; k.solid(cx, cz, W / 2, 0.3, 0, 1.2);
  for (let i = 0; i < LANES; i++) {
    const x = laneX(i); k.add('plank', box(LANE_W - 0.1, 0.84, 0.08, 0, 0.5), x, 0.55, cz - 0.16, 0xa87a50); k.add('wood', box(LANE_W - 0.06, 0.07, 0.62, 0.015, 0.4), x, 1.0, cz, 0xb27c4e); k.add('paint', box(LANE_W - 0.2, 0.02, 0.36, 0.005), x, 1.045, cz + 0.02, 0x2f5f56);
    k.add('paint', box(1.5, 0.02, 0.95, 0.008), x, 0.132, cz + 1.0, 0x2b2d31); k.add('paint', box(1.5, 0.004, 0.06), x, 0.145, cz + 0.62, ORANGE);
    k.add('paint', cyl(0.085, 0.07, 0.15, 14, 1, true), x + 0.62, 1.12, cz + 0.02, TEAL); k.add('paint', cyl(0.07, 0.07, 0.02, 14), x + 0.62, 1.06, cz + 0.02, TEAL); for (let a = 0; a < 7; a++) dart(k, x + 0.62 + cos(a * 0.9) * 0.045 * (a > 0), 1.13, cz + 0.02 + sin(a * 0.9) * 0.045 * (a > 0), PI / 2 + (a - 3) * 0.05);
    for (let a = 0; a < 3; a++) dart(k, x + 0.2 + a * 0.05, 1.063, cz + 0.02, 0);
    k.add('wood', box(0.86, 0.4, 0.08, 0.015), x, 2.88, PZ[0] - 0.06, DWOOD); k.add('signGlow', panel(0.78, 0.33, hub.CELL.lane[i]), x, 2.88, PZ[0] - 0.012); k.add('signGlow', panel(0.78, 0.33, hub.CELL.lane[i]), x, 2.88, PZ[0] - 0.108, 0xffffff, 0, PI);
    pendant(x, cz + 1.7, 4.5);
  }
  for (let i = 1; i < LANES; i++) { const x = x0 + 0.2 + i * LANE_W; k.add('wood', box(0.07, 1.5, 1.0, 0.01, 0.5), x, 1.35, cz + 0.1, 0xa9764a); k.add('paint', box(0.09, 1.2, 0.76, 0.012, 0.4), x, 1.4, cz + 0.1, 0x34675c); k.solid(x, cz + 0.1, 0.05, 0.5, 0, 2.1); }
  // Back wall: loaner blasters, benches, crates, rules.
  k.within(cx, 0, back - 0.14, PI, () => {
    k.add('wood', box(3.5, 1.8, 0.05, 0.01, 0.6), 0, 2.16, 0.02, 0xd9b27e);
    for (let i = 0; i < 12; i++) { const x = (i % 4 - 1.5) * 0.84, y = 2.72 - (i >> 2) * 0.54; k.add('paint', WAYS[(i + (i >> 2)) % WAYS.length].whole, x - 0.04, y, 0.12, 0xffffff, 0, -PI / 2); for (const s of [-0.14, 0.1]) k.add('steel', cyl(0.01, 0.01, 0.12, 6), x + s, y - 0.055, 0.1, 0x9a9fa6, PI / 2); }
    k.add('sign', panel(1.5, 1.5, hub.CELL.rules), 4.75, 1.95, 0.075); k.add('wood', box(1.62, 1.62, 0.05, 0.01), 4.75, 1.95, 0.045, DWOOD);
    for (const x of [-1.7, 1.7]) { k.add('wood', box(2.6, 0.07, 0.42, 0.015, 0.4), x, 0.56, 0.42, 0xb27c4e); for (const s of [-1.05, 1.05]) k.add('wood', box(0.09, 0.42, 0.36, 0.01), x + s, 0.33, 0.42, DWOOD); k.solid(x, 0.42, 1.3, 0.22, 0, 0.65); }
    [[-5.3, 0], [-4.6, 0], [-5.0, 0.42]].forEach(([x, y], i) => crate(k, x, 0.12 + y, 0.45, 0.1 * (i - 1), i === 1 ? TEAL : ORANGE)); k.solid(-4.95, 0.45, 0.75, 0.35, 0, 1);
  });
  // Lawn, lane strips and distance boards.
  k.add('turf', sheet(shape(), 26, 54, (a, b) => [mix(x0, MAP.east, a), 0.015, mix(end, line - 0.3, b)], (a, b, p) => [p[0], p[2]], [0, 1, 0]), 0, 0, 0, 0x7d9a4e);
  for (let i = 1; i < LANES; i++) k.add('stone', box(0.1, 0.035, line - 0.4 - (end + 2.9), 0, 1), x0 + 0.2 + i * LANE_W, 0.02, (line - 0.4 + end + 2.9) / 2, 0xd9d3c6);
  [5, 10, 15, 20].forEach((d, i) => { const z = line - d; k.add('paint', box(W - 0.3, 0.012, 0.07, 0, 0.8), cx, 0.026, z, WHITE); for (const x of [x0 + 0.42, x1 - 0.42]) { k.add('wood', box(0.07, 0.8, 0.07, 0.008), x, 0.4, z, DWOOD); k.add('wood', box(0.56, 0.38, 0.05, 0.012), x, 0.98, z, DWOOD); k.add('sign', panel(0.5, 0.32, hub.CELL.metres[i]), x, 0.98, z + 0.027); } });
  // Sand bank under its own roof, with a striped cloth.
  const bz = end + 2.7;
  k.add('sand', sheet(shape(), 40, 16, (a, b) => [mix(x0 + 0.1, x1 - 0.1, a), 0.02 + 1.9 * b ** 0.85 + 0.05 * sin(a * 40) * b * (1 - b), mix(bz, end + 0.7, b)], (a, b, p) => [p[0], b * 2.8], [0, 1, 1]), 0, 0, 0, 0xc7a274);
  k.add('plank', box(W, 1.35, 0.1, 0, 0.6), cx, 2.55, end + 0.62, 0x7c5436); for (const x of PX) for (const z of [end + 0.55, bz + 0.25]) k.add('wood', box(0.2, 3.05, 0.2, 0.02, 0.5), x, 1.52, z, WOOD); for (const z of [end + 0.55, bz + 0.25]) k.add('wood', box(W + 0.4, 0.22, 0.18, 0.02, 0.6), cx, 3.1, z, WOOD);
  k.within(cx, 0, end + 1.75, 0, () => { gable(k, { len: W + 0.9, half: 1.95, y: 3.3, h: 1.05, rows: 3, ridgeW: 0.28, ridgeH: 0.36 }); for (const f of [0, PI]) k.within(0, 0, 0, f, () => k.add('plank', sheet(shape(), 26, 4, (a, t) => [mix(-W / 2 - 0.4, W / 2 + 0.4, a), 3.2 + 1.05 * (0.42 * t + 0.58 * t * t), 1.93 * (1 - t)], (a, t, p) => [p[0], p[2]], [0, -1, 0]), 0, 0, 0, 0xb98f66)); });
  for (let i = 0; i < 42; i++) { const f = (a) => [mix(x0 + 0.2, x1 - 0.2, a), 0, bz + 0.4 + 0.035 * sin(a * 75)], a = f(i / 42), b = f((i + 1) / 42), s = shape(); for (const g of [1, -1]) face(s, [[a[0], 2.5 + 0.05 * sin(i * 0.9), a[2]], [b[0], 2.5 + 0.05 * sin((i + 1) * 0.9), b[2]], [b[0], 3.02, b[2]], [a[0], 3.02, a[2]]], [0, 0, g]); k.add('paint', s, 0, 0, 0, floor(i / 2) % 2 ? WHITE : 0xb8322a); }
  // Plaza side of the lawn: low wall and a net, so targets can be seen but not walked into.
  const L = line - 0.3 - end; k.within(x0, 0, (line - 0.3 + end) / 2, PI / 2, () => {
    k.add('plaster', box(L, 0.75, 0.26, 0, 0.6), 0, 0.5, 0, WHITE); k.add('stone', box(L, 0.2, 0.36, 0.02, 0.9), 0, 0.1, 0, STONE2); k.add('wood', box(L, 0.1, 0.4, 0.02, 0.9), 0, 0.92, 0, DWOOD); k.solid(0, 0, L / 2, 0.2, 0, 6);
    for (let i = 0; i <= 6; i++) { k.add('wood', box(0.13, 4.4, 0.13, 0.01, 0.6), mix(-L / 2 + 0.1, L / 2 - 0.1, i / 6), 2.7, 0, DWOOD); } k.add('wood', box(L, 0.1, 0.1, 0, 1), 0, 4.86, 0, DWOOD);
    const n = shape(); face(n, [[-L / 2, 0.97, 0], [L / 2, 0.97, 0], [L / 2, 4.82, 0], [-L / 2, 4.82, 0]], [0, 0, 1], [[0, 0], [L, 0], [L, 3.85], [0, 3.85]]); k.add('net', n, 0, 0, 0, 0x20242a);
  });
  return k;
}
function dart(k, x, y, z, tilt) { k.add('paint', cyl(0.0065, 0.0065, 0.06, 8), x, y, z, ORANGE, tilt ? 0 : PI / 2, 0, tilt ? tilt - PI / 2 : 0); k.add('paint', cyl(0.0068, 0.0068, 0.014, 8), x, y + (tilt ? 0.036 : 0), z + (tilt ? 0 : 0.036), 0xffc21a, tilt ? 0 : PI / 2); }
function crate(k, x, y, z, ry, color) { k.within(x, y, z, ry, () => { k.add('plank', box(0.62, 0.38, 0.44, 0.012), 0, 0.2, 0, 0xb07c4c); for (const s of [-1, 1]) { k.add('wood', box(0.05, 0.42, 0.47, 0.008), s * 0.29, 0.21, 0, 0x7d5333); } k.add('paint', box(0.36, 0.16, 0.452), 0, 0.21, 0, color); k.add('sign', panel(0.34, 0.14, hub.CELL.crate), 0, 0.21, 0.228); }); }
class ShadeKit extends Kit { put(mat, ...rest) { super.put('paint', ...rest); } } // one mesh for the whole thing, for drawing its shadow
function trolley(k) { // rolls along x
  k.add('steel', box(0.62, 0.05, 0.52, 0.01), 0, 0.125, 0, 0x3f444b); for (const x of [-0.2, 0.2]) for (const z of [-RAIL, RAIL]) k.add('steel', cyl(0.055, 0.055, 0.035, 14), x, 0.105, z, 0x8b9097, PI / 2); for (const s of [-1, 1]) k.add('paint', box(0.05, 0.07, 0.44, 0.01), s * 0.33, 0.125, 0, ORANGE);
}
function buildTargets() {
  const group = new THREE.Group(); group.name = 'targets';
  SPOTS.forEach(([kind, lane, distance, run], i) => {
    const g = new THREE.Group(), lift = run ? 0.15 : 0, side = run?.way === 'side', t = { kind, lane, distance, group: g, parts: [] }; g.position.set(laneX(lane), kind === 'round' ? 0.78 : 0.02, MAP.range.line - distance); group.add(g); TARGETS.push(t);
    // Each piece is built twice: as drawn, and as one plain mesh, which casts its shadow and tells a dart where it touches.
    const twice = (foot, draw) => { const [m, plain] = [new Kit(`target.${kind}`), new ShadeKit('shade')].map((k) => { k.within(-foot[0], -foot[1], -foot[2], 0, () => draw(k)); return k.build(); }); m.position.set(...foot); return { group: m, shade: plain.children[0]?.geometry }; };
    const add = (act, [x, y, z], hit, draw) => { const p = { act, hit, lift, target: t, ...twice([x, y + lift, z], (k) => k.within(0, lift, 0, 0, () => draw(k))) }; t.parts.push(p); g.add(p.group); };
    const make = () => { const still = twice([0, 0, 0], (k) => { if (run) k.within(0, 0, 0, side ? 0 : PI / 2, () => trolley(k)); k.within(0, lift, 0, 0, () => TARGET_KIT[kind](k, k instanceof ShadeKit ? () => {} : add)); }); g.add(still.group); t.still = still; };
    if (i < 12) make(); else own(i, make);
    for (const m of [run && t.still, ...t.parts.filter((p) => p.act !== 'shake')]) if (m) { MOVERS.push(m); m.group.children.forEach((c) => { c.castShadow = false; }); } // the still shadow map leaves these out; stampShadows adds them
    if (!run) return;
    const place = side ? laneX : (d) => MAP.range.line - d, home = place(side ? lane : distance); t.run = { axis: side ? 'x' : 'z', ends: run.ends.map(place), top: run.top, home, at: home, was: home, v: 0, goal: 0 };
  });
  return group;
}

/* The rails and buttons for the moving targets. */
const SWITCHES = []; // where the buttons are
const lineX = (i) => MAP.range.x0 + 0.2 + i * LANE_W;
function pushButton(k, x, y, z) { // faces +z
  k.within(x, y, z, 0, () => {
    k.add('paint', box(0.17, 0.17, 0.07, 0.012), 0, 0, 0.035, 0xf2b21f); k.add('steel', cyl(0.062, 0.066, 0.02, 24), 0, 0, 0.078, 0x35393f, PI / 2); k.add('button', cyl(0.043, 0.05, 0.035, 24), 0, 0, 0.1, 0xffffff, PI / 2);
    k.add('paint', box(0.42, 0.115, 0.02, 0.004), 0, 0.17, 0.012, INK); k.add('signGlow', panel(0.4, 0.1, hub.CELL.drill), 0, 0.17, 0.0235); SWITCHES.push(new V3(0, 0, 0.1).applyMatrix4(k.at));
  });
}
function buildPractice() {
  const k = new Kit('practice'), { line } = MAP.range;
  for (const [, lane, distance, run] of SPOTS) if (run) {
    const side = run.way === 'side', [a, b] = run.ends.map(side ? laneX : (d) => line - d), L = abs(a - b) + 0.86, mid = (a + b) / 2;
    k.within(side ? mid : laneX(lane), 0, side ? line - distance : mid, side ? 0 : PI / 2, () => { for (const s of [-1, 1]) { k.add('steel', box(L, 0.045, 0.045, 0.006, 1), 0, 0.045, s * RAIL, 0x767c84); k.add('paint', box(0.07, 0.2, 0.56, 0.012), s * L / 2, 0.1, 0, 0xf2b21f); } for (let i = 0, n = round(L / 0.8); i <= n; i++) k.add('wood', box(0.12, 0.03, 0.66), mix(-L / 2 + 0.2, L / 2 - 0.2, i / n), 0.022, 0, DWOOD); });
  }
  for (let i = 1; i < LANES; i++) pushButton(k, lineX(i), 1.32, line + 0.92); // on the end of each lane partition
  return k;
}

Object.assign(hub, { buildRange, buildTargets, buildPractice, MOVERS, TARGETS, SWITCHES, SPOTS });
})();
