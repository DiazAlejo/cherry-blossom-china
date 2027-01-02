// Hub section 06: temple. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, cos, floor, max, min, mix, PI, round, sin, BRONZE, CREAM, DEEP, DWOOD, GOLD, GREEN, RED, STONE, WHITE, ball, box, cyl, Kit, lathe, memo, pick, prism, ring, shape, sheet, panel, ENDTILE, paperLantern, PITCH, ridge, slope } = hub;
/* ============================================================================
   6. TEMPLE
   Three tiers after the reference pagoda: vermilion frame, white plaster, gray
   tiles, rails above each roof. The ground floor has posts and no walls, so it
   can be crossed both ways.
   ========================================================================== */
const TIERS = [
  { b: 5.2, bay: 2.3, centerBrackets: 2, h: 4.3, eave: 8.9, r: 0.27 },
  { b: 3.75, bay: 1.35, centerBrackets: 1, h: 1.9, eave: 8.25, rail: 4.95, r: 0.17 },
  { b: 3.25, bay: 1.15, centerBrackets: 1, h: 1.85, eave: 7.65, rail: 4.4, r: 0.16 },
];
const PODIUM = { half: 7.1, y: 0.5 };
function tierEnvelope(tier, y, next) {
  const { b, bay: q, centerBrackets, h, eave: E, r } = tier;
  const posts = [-b, -q, q, b];
  return {
    b, q, h, r, top: y + h, E,
    posts: posts.slice(0, -1),
    bays: posts.slice(1).map((end, i) => [posts[i] + r, end - r]),
    brackets: [-(b + q) / 2, -q,
      ...Array.from({ length: centerBrackets }, (_, i) => mix(-q, q, (i + 1) / (centerBrackets + 1))),
      q, (b + q) / 2],
    roofTop: next ? next.rail - 0.45 : 0.5,
    rise: next ? 2.2 : 4.35,
  };
}
const CREST = prism([[0, 0.13], [0.11, 0.04], [0.075, -0.08], [0, -0.12], [-0.075, -0.08], [-0.11, 0.04]], 0.024);
function eaves(k, trim, { b, brackets, E, top }) {
  const y = top + 0.1, STEP = 0.42, out = 3 * STEP, soffit = y + 1.35, kink = (E - b) * 0.66, lift = 0.55;
  const under = (r, x) => { const o = r - b; return soffit + 0.32 * (out - min(o, kink)) - 0.17 * max(0, o - kink) + lift * (abs(x) / E) ** 4 * max(0, o / (E - b)) ** 1.5; };
  const arm = memo((l) => prism([[0, -0.095], [l - 0.2, -0.095], [l - 0.06, -0.05], [l, 0.02], [l, 0.095], [0, 0.095]], 0.15));
  const bow = prism([[-0.5, 0.095], [-0.5, 0.02], [-0.42, -0.06], [-0.28, -0.095], [0.28, -0.095], [0.42, -0.06], [0.5, 0.02], [0.5, 0.095]], 0.14), block = box(0.22, 0.14, 0.22, 0.02), big = box(0.42, 0.22, 0.42, 0.03);
  const stack = (x, far = 1, cross = true) => {
    k.add('paint', big, x, y + 0.2, b * far, RED);
    for (let j = 0; j < 3; j++) { const Y = y + 0.4 + j * 0.27, l = (j + 1) * STEP * far + 0.1; k.add('paint', arm(l), x, Y, b * far, RED, 0, -PI / 2); k.add('paint', block, x, Y + 0.15, (b + (j + 1) * STEP) * far, RED);
      if (cross) { const z = b + j * STEP; k.add('paint', bow, x, Y, z, j === 1 ? GREEN : RED); for (const s of [-0.41, 0.41]) k.add('paint', block, x + s, Y + 0.15, z, RED); } }
    k.bar('paint', [x, y + 1.24, b * far], [x, y + 0.72, (b + 1.72) * far], 0.14, 0.17, RED);
  };
  k.four((side) => {
    trim?.within(0, 0, 0, side * PI / 2, () => {
      for (const x of brackets) trim.add('paint', CREST, x, y + 0.2, b + 0.22, GOLD);
    });
    for (const x of brackets) stack(x);
    k.within(0, 0, 0, PI / 4, () => stack(0, Math.SQRT2, false));
    k.add('plaster', box(2 * b, 1.35, 0.1, 0, 0.6), 0, y + 0.72, b - 0.02, WHITE);
    for (let j = 0; j < 3; j++) k.add('paint', box(2 * (b + j * STEP) + 0.5, 0.15, 0.13, 0, 0.7), 0, y + 0.62 + j * 0.27, b + j * STEP, RED);
    k.add('paint', box(2 * (b + out) + 0.6, 0.22, 0.2, 0, 0.7), 0, y + 1.17, b + out, RED);
    k.add('plaster', sheet(shape(), 22, 8, (a, t) => { const r = mix(b - 0.05, E - 0.06, t), x = (a * 2 - 1) * r; return [x, under(r, x), r]; }, null, [0, -1, 0]), 0, 0, 0, WHITE);
    const n = floor((E - 0.35) / PITCH);
    for (let i = -n; i <= n; i++) {
      const x = i * PITCH, r0 = max(b, abs(x)) + 0.04, r1 = b + kink, f0 = max(r1 - 0.3, abs(x) + 0.04), f1 = E - 0.14;
      if (r1 - r0 > 0.15) k.bar('paint', [x, under(r0, x) - 0.11, r0], [x, under(r1, x) - 0.11, r1], 0.09, 0.12, DEEP);
      if (f1 - f0 > 0.15) {
        const Y = under(f1, x) - 0.05;
        k.bar('paint', [x, under(f0, x) - 0.05, f0], [x, Y, f1], 0.09, 0.11, i % 2 ? RED : DEEP);
        trim?.within(0, 0, 0, side * PI / 2, () => trim.add('paint', box(0.094, 0.114, 0.022), x, Y, f1, CREAM));
      }
    }
    for (let i = 0; i < 18; i++) { const X = (q) => mix(-1, 1, q / 18), line = (r, dy, w, h, c) => k.bar('paint', [X(i) * r, under(r, X(i) * r) + dy, r], [X(i + 1) * r, under(r, X(i + 1) * r) + dy, r], w, h, c);
      line(b + kink, 0, 0.13, 0.1, RED); line(E - 0.1, 0.05, 0.14, 0.11, RED); line(E - 0.03, 0.14, 0.13, 0.075, WHITE); }
    k.within(0, 0, 0, PI / 4, () => { // hip rafter and wind bell
      const P = (r) => [0, under(r, r) - 0.17, r * Math.SQRT2]; k.bar('paint', P(b), P(E - 0.7), 0.2, 0.26, RED); k.bar('paint', P(E - 0.8), P(E - 0.02), 0.17, 0.2, RED); k.bar('gold', P(E - 0.1), P(E - 0.005), 0.18, 0.21, GOLD);
      const q = P(E - 0.16); k.rod('bronze', [0, q[1], q[2]], [0, q[1] - 0.3, q[2]], 0.012, BRONZE, 4); k.add('bronze', BELL, 0, q[1] - 0.62, q[2], 0x7d6a3a); k.rod('bronze', [0, q[1] - 0.6, q[2]], [0, q[1] - 0.86, q[2]], 0.01, BRONZE, 4); k.add('bronze', box(0.16, 0.14, 0.012), 0, q[1] - 0.92, q[2], 0x7d6a3a);
    });
  });
  return { y: under(E, 0) + 0.2, lift };
}
const BELL = lathe([[0.15, 0], [0.135, 0.06], [0.11, 0.2], [0.08, 0.29], [0.02, 0.33], [0, 0.33]], 12);
function hipRoof(k, { E, roofTop: inn, rise: h }, { y, lift }) {
  k.four(() => {
    const at = slope(k, { eave: E, top: inn, out: E, inn, y, h, lift }), P = (t, d = 0) => { const r = mix(E, inn, t); return [r, at(r, t)[1] + d, r]; };
    const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => P(mix(a, b, i / n))); ridge(k, line(0.2, 1, 7), 0.32, 0.42); ridge(k, line(0.015, 0.2, 3), 0.26, 0.24);
    for (const [t, s] of [[0.2, 1], [0.012, 0.72]]) { const q = P(t, 0.02); k.add('stone', ENDTILE, q[0], q[1], q[2], 0x5a5f67, 0, PI / 4, 0, [s, s * 1.1, 1.2]); }
  });
}
function rail(k, half, y, h = 0.92) { // rail around a balcony, its bars crossing past the corners
  k.four(() => {
    for (const [Y, w, t] of [[0.07, 0.13, 0.12], [h * 0.56, 0.09, 0.07]]) k.add('paint', box(2 * half + 0.5, t, w, 0, 1.2), 0, y + Y, half, RED);
    k.add('paint', cyl(0.05, 0.05, 2 * half + 0.8, 8), 0, y + h, half, RED, 0, 0, PI / 2); const n = round(half * 2 / 1.1);
    for (const s of [-1, 1]) { k.bar('paint', [s * (half + 0.38), y + h, half], [s * (half + 0.62), y + h + 0.1, half], 0.09, 0.09, RED); k.bar('gold', [s * (half + 0.6), y + h + 0.09, half], [s * (half + 0.68), y + h + 0.125, half], 0.1, 0.1, GOLD); }
    for (let i = 0; i <= n; i++) { const x = mix(-half, half, i / n), end = i === 0 || i === n; k.add('paint', box(end ? 0.14 : 0.1, h, end ? 0.14 : 0.1), x, y + h / 2, half, RED); k.add('gold', box(0.125, 0.07, 0.125), x, y + h * 0.56, half, GOLD); k.add('gold', cyl(0.058, 0.058, 0.13, 8), x, y + h, half, GOLD, 0, 0, PI / 2); if (i < n) k.add('paint', box(0.06, h * 0.4, 0.05), mix(-half, half, (i + 0.5) / n), y + h * 0.32, half, RED); }
  });
}
function buildTemple(trim, columnFeet) {
  const k = new Kit('temple'), H = PODIUM.half;
  // Podium: 0.5 m, steps on all four sides.
  k.add('flag', sheet(shape(), 56, 56, (a, b) => [mix(-H, H, a), 0.5, mix(-H, H, b)], (a, b, p) => [p[0] + 0.4, p[2] + 0.2], [0, 1, 0]), 0, 0, 0, 0xe2dace);
  k.deck(0, 0, H, H, PODIUM.y);
  k.four(() => {
    for (let i = 0; i < 10; i++) k.add('stone', box(H / 5 - 0.012, 0.37, 0.4, 0.015, 0.4), mix(-H, H, (i + 0.5) / 10), 0.185, H - 0.22, pick([STONE, 0xb5ac9f, 0xc4bcae]));
    for (let i = 0; i < 6; i++) k.add('stone', box((2 * H + 0.12) / 6 - 0.008, 0.15, 0.5, 0.02, 0.4), mix(-H - 0.06, H + 0.06, (i + 0.5) / 6), 0.432, H - 0.19, 0xcfc7ba);
    for (let i = 0; i < 3; i++) { const h = 0.375 - 0.125 * i, z = H + 0.06 + 0.17 + i * 0.34; k.add('stone', box(5.8, h, 0.34, 0.015, 0.5), 0, h / 2, z, i % 2 ? 0xc6beb1 : 0xcdc5b8); k.deck(0, z, 2.9, 0.17, h); }
    for (const s of [-1, 1]) { k.add('stone', prism([[0, 0], [1.24, 0], [1.24, 0.14], [0, 0.53]], 0.36), s * 3.08, 0, H + 0.04, 0xc2baad, 0, -PI / 2); }
  });
  // Spawn mark, flush with the floor.
  k.add('sign', sheet(shape(), 40, 4, (a, b) => { const r = b * 2.05, w = a * PI * 2; return [cos(w) * r, 0.503, sin(w) * r]; }, (a, b) => { const c = hub.CELL.medallion, w = a * PI * 2; return [mix(c.u0, c.u1, 0.5 + cos(w) * b * 0.5), mix(c.v0, c.v1, 0.5 - sin(w) * b * 0.5)]; }, [0, 1, 0]), 0, 0, 0, 0xffffff);

  let y = PODIUM.y;
  TIERS.forEach((T, f) => {
    const next = TIERS[f + 1], envelope = tierEnvelope(T, y, next);
    const { b, q, r, h, top, posts, bays } = envelope, col = (x, z, R0, H0, base = true) => {
      k.add('lacquer', cyl(R0 * 0.92, R0, H0, f ? 12 : 20, f ? 1 : 9), x, y + H0 / 2, z, RED);
      if (!f) {
        if (base) {
          const radius = R0 * 1.6, foot = k.place(x, z, 0);
          k.add('stone', cyl(R0 * 1.35, radius, 0.13, 20), x, y + 0.065, z, STONE);
          columnFeet.push({ x: foot.x, z: foot.z, radius });
        }
        k.add('gold', cyl(R0 * 1.02, R0 * 1.03, 0.1, 20), x, y + 0.26, z, GOLD);
        k.add('paint', cyl(R0 * 0.965, R0 * 0.965, 0.09, 20), x, y + H0 - 0.82, z, GOLD);
        k.add('paint', cyl(R0 * 0.96, R0 * 0.96, 0.3, 20), x, y + H0 - 0.62, z, GREEN);
        k.add('paint', cyl(R0 * 0.965, R0 * 0.965, 0.09, 20), x, y + H0 - 0.42, z, GOLD);
        k.post(x, z, R0 + 0.03, 5);
      }
    };
    k.four(() => { for (const x of posts) col(x, b, r, h); k.add('lacquer', box(2 * b + 0.9, 0.32, 0.2, 0.02, 0.6), 0, top - 0.17, b, RED); k.add('lacquer', box(2 * b + 1, 0.12, 0.44, 0.02, 0.6), 0, top + 0.05, b, RED); for (const s of [-1, 1]) k.add('gold', box(0.06, 0.34, 0.22), s * (b + 0.45), top - 0.17, b, GOLD); });
    if (!f) {
      k.four(() => {
        k.add('lacquer', box(2 * b, 0.22, 0.18, 0.02, 0.6), 0, y + 3.0, b, RED);
        for (const [x0, x1] of bays) { // lattice above head height only
          const w = x1 - x0, n = round(w / 0.14); k.add('paint', box(w, 0.07, 0.1), (x0 + x1) / 2, y + 3.56, b, GREEN); for (let i = 0; i <= n; i++) k.add('paint', box(0.045, 0.88, 0.05), mix(x0, x1, i / n), y + 3.54, b, GREEN);
        }
        for (const x of [-q, q]) k.add('gold', cyl(0.12, 0.12, 0.05, 10), x, y + 3.0, b + r + 0.02, GOLD, PI / 2);
        k.add('lacquer', box(2 * b, 0.32, 0.2, 0.02, 0.6), 0, top - 0.17, q, RED); col(-q, q, 0.31, h + 0.12);
        paperLantern(k, 0, top - 0.32, 3.75, 1.0);
      });
      for (const f2 of [0, PI]) k.within(0, 0, 0, f2, () => { k.add('wood', box(2.86, 1.0, 0.09, 0.02), 0, y + 3.62, b + 0.24, DWOOD, 0.1); k.add('sign', panel(2.7, 0.84, hub.CELL.temple), 0, y + 3.62, b + 0.29, 0xffffff, 0.1); });
      // Painted ceiling in a grid of beams.
      k.add('coffer', sheet(shape(), 30, 30, (a, c) => [mix(-b, b, a), top + 0.3, mix(-b, b, c)], (a, c, p) => [p[0], p[2]], [0, -1, 0]), 0, 0, 0, 0xffffff);
      for (let i = -5; i <= 5; i++) { k.add('lacquer', box(2 * b, 0.13, 0.1, 0, 0.7), 0, top + 0.24, i * 1.04, DEEP); k.add('lacquer', box(0.1, 0.13, 2 * b, 0, 0.7), i * 1.04, top + 0.24, 0, DEEP); }
    } else {
      const g = T.rail, m = g - 0.35; // balcony on its own small brackets, then rail, doors and windows
      k.add('paint', box(2 * g + 0.2, 0.1, 2 * g + 0.2, 0, 0.7), 0, y - 0.05, 0, DEEP); k.add('paint', box(2 * g + 0.26, 0.05, 2 * g + 0.26, 0, 0.7), 0, y - 0.11, 0, WHITE); rail(k, g, y);
      k.four(() => {
        k.add('plaster', box(2 * m - 0.5, 0.7, 0.08, 0, 0.6), 0, y - 0.5, m - 0.3, WHITE); k.add('paint', box(2 * m, 0.12, 0.14, 0, 0.7), 0, y - 0.2, m, RED); for (let i = -4; i <= 4; i++) { const x = i * m / 4.4; k.add('paint', box(0.2, 0.12, 0.5), x, y - 0.32, m - 0.16, RED); k.add('paint', box(0.13, 0.4, 0.16), x, y - 0.52, m - 0.28, RED); }
        k.add('plaster', box(2 * b - 0.1, h, 0.1, 0, 0.5), 0, y + h / 2, b - 0.06, WHITE);
        for (const Y of [0.14, h * 0.74]) k.add('lacquer', box(2 * b + 0.2, 0.16, 0.16, 0.015, 0.6), 0, y + Y, b + 0.06, RED);
        for (const s of [-1, 1]) { k.add('lacquer', box(q - 0.14, h * 0.62, 0.07, 0.012), s * (q / 2 - 0.02), y + h * 0.42, b + 0.02, DEEP); for (const Y of [0.24, 0.42, 0.6]) k.add('gold', box(q - 0.14, 0.05, 0.08), s * (q / 2 - 0.02), y + h * Y, b + 0.02, GOLD); k.add('gold', cyl(0.05, 0.05, 0.04, 10), s * 0.1, y + h * 0.42, b + 0.07, GOLD, PI / 2);
          const x0 = s * (q + r + 0.06), x1 = s * (b - r - 0.06), w = abs(x1 - x0), n = round(w / 0.11); k.add('paint', box(w, h * 0.44, 0.05), (x0 + x1) / 2, y + h * 0.46, b - 0.01, 0x17382d); for (let i = 0; i <= n; i++) k.add('paint', box(0.05, h * 0.44, 0.05), mix(x0, x1, i / n), y + h * 0.46, b + 0.035, 0x3a8468); for (const Y of [0.23, 0.69]) k.add('lacquer', box(w + 0.1, 0.07, 0.1), (x0 + x1) / 2, y + h * Y, b + 0.02, RED); }
      });
    }
    const edge = eaves(k, trim, envelope);
    T.edge = edge.y; // The courtyard lantern strings start at the eave height.
    hipRoof(k, envelope, edge);
    if (next) y = edge.y + envelope.rise + 0.4;
    else spire(k, edge.y + 4.3);
  });
  return k;
}
function spire(k, y) {
  const put = (g, Y, c = BRONZE, m = 'bronze') => k.add(m, g, 0, y + Y, 0, c);
  put(box(1.3, 0.5, 1.3, 0.04), 0.22); put(box(1.5, 0.12, 1.5, 0.03), 0.52); put(lathe([[0.6, 0], [0.58, 0.16], [0.44, 0.36], [0.18, 0.46], [0, 0.46]], 24), 0.58);
  put(lathe([[0.12, 0], [0.3, 0.05], [0.56, 0.22], [0.5, 0.24], [0.16, 0.12], [0.1, 0.14]], 16), 1.02, 0x8a7434); put(cyl(0.05, 0.1, 5.6, 10), 3.7);
  for (let i = 0; i < 9; i++) { const r = 0.5 - i * 0.026; put(cyl(r, r, 0.07, 24, 1, true), 1.5 + i * 0.3); put(cyl(r * 0.94, r * 0.94, 0.07, 24, 1, true), 1.5 + i * 0.3); k.add('bronze', ring(r, 0.035, 24, 6), 0, y + 1.5 + i * 0.3, 0, 0x6a6348, PI / 2); for (let a = 0; a < 4; a++) k.add('bronze', box(r * 2, 0.05, 0.035), 0, y + 1.5 + i * 0.3, 0, BRONZE, 0, a * PI / 4); }
  const flame = prism([[0.05, 0], [0.34, 0.14], [0.46, 0.4], [0.3, 0.46], [0.36, 0.74], [0.18, 0.72], [0.16, 1.02], [0.05, 0.9]], 0.03); for (let a = 0; a < 4; a++) k.add('bronze', flame, 0, y + 4.35, 0, 0x8a7434, 0, a * PI / 2);
  put(ball(0.16, 16, 12), 5.6, GOLD, 'gold'); put(lathe([[0, 0], [0.17, 0.06], [0.22, 0.18], [0.16, 0.32], [0.05, 0.46], [0, 0.6]], 16), 5.86, GOLD, 'gold');
}

Object.assign(hub, { TIERS, buildTemple, PODIUM });
})();
