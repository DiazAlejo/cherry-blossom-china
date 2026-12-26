// Hub section 07b: models, the soldier and blaster parts. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { clamp, Color, cos, max, min, mix, PI, round, sin, sqrt, GOLD, cyl, face, memo, shape, unit, vert, MODELS } = hub;
const packed = modelBytes;
// A shape with four tags at each point in s: color slot, bone, edge wear, shade.
const piece = memo((name) => {
  const { at, nv, ni, lo, size, uv, skin } = MODELS.pieces[name]; let o = at, v = 0;
  const take = (T, n) => { const a = new T(packed.slice(o, o + n * T.BYTES_PER_ELEMENT)); o += a.byteLength; return a; }, p = take(Uint16Array, nv * 3), n = take(Int8Array, nv * 3), s = take(Uint8Array, nv * 4); if (skin) o += nv * 6; if (uv) o += nv * 4;
  return { p: Array.from(p, (q, k) => lo[k % 3] + q / 65535 * size[k % 3]), n: Array.from(n, (q) => q / 127), u: Array(nv * 2).fill(0), s: Array.from(s), i: Array.from(take(Int32Array, ni), (q) => (v += q)) };
});
function join(...list) { const o = { ...shape(), s: [] }; for (const g of list) { const n = o.p.length / 3; for (const k of ['p', 'n', 'u', 's']) for (const q of g[k]) o[k].push(q); for (const q of g.i) o.i.push(n + q); } return o; }
function only(g, keep) { // the triangles that pass, told by their place in g.i
  const o = { ...shape(), s: [] }, seen = new Map();
  for (let t = 0; t < g.i.length; t += 3) if (keep(t)) for (let k = t; k < t + 3; k++) { const a = g.i[k]; let b = seen.get(a); if (b === undefined) { seen.set(a, b = seen.size); for (const q of ['p', 'n']) o[q].push(g[q][a * 3], g[q][a * 3 + 1], g[q][a * 3 + 2]); o.u.push(0, 0); o.s.push(...g.s.slice(a * 4, a * 4 + 4)); } o.i.push(b); }
  return o;
}
const paintOn = (g, colors) => { const c = []; for (let k = 0; k < g.s.length; k += 4) { const f = (1 + 0.3 * THREE.MathUtils.smoothstep(g.s[k + 2] / 255, 0.3, 0.9)) * mix(0.6, 1, g.s[k + 3] / 255); for (const q of colors[g.s[k]]) c.push(min(q * f, 1)); } return { ...g, c }; };

// The parts a blaster is sold in. A part is every loose shell whose bounds pass its test, first match wins; `at` is where
// it floats when the blaster is shown taken apart: [up, along], and `roll` turns it about its length to show its better side.
const PARTS = {
  sight: { at: [0.17, 0], is: (a, b) => a[1] > 0.036 && b[1] > 0.041 && a[2] > -0.025 && b[2] < 0.037 }, rail: { at: [0.085, 0], is: (a, b) => a[1] > 0.026 && b[1] < 0.041 },
  'palm rest': { at: [-0.1, -0.15], roll: PI / 2, is: (a, b) => b[1] < -0.024 && b[2] < -0.11 }, barrel: { at: [0, -0.32], is: (a, b) => b[2] < -0.08 && a[1] > -0.0175 && b[0] < 0.0175 }, handguard: { at: [0, -0.14], is: (a, b) => b[2] < -0.09 },
  grip: { at: [-0.075, 0.05], is: (a) => a[1] < -0.12 }, stock: { at: [0, 0.17], is: (a) => a[2] > 0.083 }, receiver: { at: [0, 0], is: () => true },
};
function takeApart(g) {
  const ids = new Map(), id = [], root = [], top = (x) => { while (root[x] !== x) x = root[x] = root[root[x]]; return x; };
  for (let k = 0; k < g.p.length / 3; k++) { const h = `${round(g.p[k * 3] * 1e4)} ${round(g.p[k * 3 + 1] * 1e4)} ${round(g.p[k * 3 + 2] * 1e4)} ${g.s[k * 4]}`; let n = ids.get(h); if (n === undefined) { ids.set(h, n = root.length); root.push(n); } id.push(n); }
  for (let t = 0; t < g.i.length; t += 3) for (const k of [1, 2]) root[top(id[g.i[t + k]])] = top(id[g.i[t]]);
  const bounds = new Map(); for (const q of g.i) { const h = top(id[q]); let b = bounds.get(h); if (!b) bounds.set(h, b = [[9, 9, 9], [-9, -9, -9]]); for (let c = 0; c < 3; c++) { const x = g.p[q * 3 + c]; b[0][c] = min(b[0][c], x); b[1][c] = max(b[1][c], x); } }
  const part = new Map([...bounds].map(([h, b]) => [h, Object.keys(PARTS).find((n) => PARTS[n].is(...b))])); return Object.fromEntries(Object.keys(PARTS).map((n) => [n, only(g, (t) => part.get(top(id[g.i[t]])) === n)]));
}
// Dart sets, named and colored as in blaster.html, in the order of the colorways they come with: name, foam, tip.
const DARTS = [['Classic', '#aaa7a2', '#ce5b19'], ['Frost', '#dbe3e8', '#1f9bea'], ['Petal', '#f3b3c4', '#e0336b'], ['Ember', '#ffb21a', '#e2500f'], ['Lagoon', '#22b3c4', '#f1ecdf'], ['Reed', '#a3ad6b', '#e89a1c'], ['Ivory', '#f0e4c8', '#24407f'], ['Lime', '#b8f01c', '#5a2bb8']];
const linear = (c) => new Color(c).toArray(), DART_R = 0.00635;
const dartShape = memo((long, set) => { // centred, tip toward -z
  const s = { ...shape(), s: [] }, a = long / 2, b = 0.0095 - a, n = 5;
  for (const [slot, r0, z0, r1, z1, nr, nz] of [[0, 0, a, 1, a, 0, 1], [0, 1, a, 1, b, 1, 0], [1, 1, b, 0.82, b - 0.0065, 1, -0.3], [1, 0.82, b - 0.0065, 0, -a, 0.5, -0.9]]) {
    const o = s.p.length / 3; for (let i = 0; i <= n; i++) { const x = cos(i / n * PI * 2), y = sin(i / n * PI * 2), N = unit([x * nr, y * nr, nz]); vert(s, [x * r0 * DART_R, y * r0 * DART_R, z0], N); vert(s, [x * r1 * DART_R, y * r1 * DART_R, z1], N); s.s.push(slot, 0, 0, 255, slot, 0, 0, 255); }
    for (let i = 0; i < n; i++) { const q = o + i * 2; if (r0) s.i.push(q, q + 1, q + 2); if (r1) s.i.push(q + 2, q + 1, q + 3); }
  }
  return paintOn(s, DARTS[set].slice(1).map(linear));
});
const GUN = piece('gunFar'), WHOLE = join(GUN, piece('gun_mag'), piece('gun_smoke')), BOLT = join(piece('gun_bolt'), piece('gun_charge'), piece('gun_trigger')), SPLIT = takeApart(GUN);
const WAYS = Object.values(MODELS.blaster.ways).map(({ name, colors }, set) => ({ name, set, shell: new Color().setRGB(...colors[MODELS.blaster.slots.findIndex((q) => q.name === 'shell')]), whole: paintOn(WHOLE, colors), mag: paintOn(piece('gun_mag'), colors), bolt: paintOn(BOLT, colors), parts: Object.fromEntries(Object.entries(SPLIT).map(([n, g]) => [n, paintOn(g, colors)])) }));
function magazine(k, way, x, y, z, ry) { // a loaded one, seen through its clear shell
  k.within(x, y, z, ry, () => { k.add('gear', way.mag); k.add('glass', piece('gun_smoke')); for (const [f, h, a, side] of MODELS.blaster.stack) k.add('dart', dartShape(0.036, way.set), side, h + sin(a) * 0.018, -f - cos(a) * 0.018, 0xffffff, a); });
}
// The soldier's colors by slot: plastic for the body, a vest set over it, a dart set in the belt loops.
const FIG = MODELS.figure, VESTS = Object.entries(FIG.vests).map(([id, v], i) => ({ name: id[0].toUpperCase() + id.slice(1), colors: v.colors, set: i }));
const wearing = (plastic, vest) => { const c = FIG.slots.map((q) => q.color); FIG.bodySlots.forEach((q, i) => { c[q] = plastic[i] ?? plastic; }); FIG.vestSlots.forEach((q, i) => { c[q] = vest.colors[i]; }); ['dartFoam', 'dartTip'].forEach((n, i) => { c[FIG.slots.findIndex((q) => q.name === n)] = linear(DARTS[vest.set][i + 1]); }); return c; };
const boneOf = (g, t) => g.s[g.i[t] * 4 + 1], slotName = (g, t) => FIG.slots[g.s[g.i[t] * 4]].name;
const TORSO = only(piece('body'), (t) => [1, 15].includes(boneOf(piece('body'), t))), HELMET = only(piece('body'), (t) => boneOf(piece('body'), t) === 2 && ['vestMain', 'strap'].includes(slotName(piece('body'), t)));

/* A katana lying along x, the guard at 0, the blade toward +x and its edge up. */
const swordY = (x) => -0.14 * (x - 0.2) ** 2; // the curve every part of it follows
function tube(rings, seg = 10) { // rings of [x, half height, half width], closed at both ends
  const s = shape(), n = seg + 1, at = ([x, h, w], i) => { const a = i / seg * PI * 2; return [x, swordY(x) + sin(a) * h, cos(a) * w]; };
  rings.forEach((q, j) => { for (let i = 0; i <= seg; i++) { const a = i / seg * PI * 2; vert(s, at(q, i), unit([0, sin(a) / q[1], cos(a) / q[2]])); if (j && i < seg) { const d = j * n + i, b = d - n; s.i.push(b, d, b + 1, b + 1, d, d + 1); } } });
  for (const [q, d] of [[rings[0], -1], [rings.at(-1), 1]]) face(s, Array.from({ length: seg }, (_, i) => at(q, i)), [d, 0, 0]); return s;
}
const SWORD = {
  sheath: tube([[0.012, 0.0195, 0.013], [0.2, 0.019, 0.0125], [0.4, 0.0185, 0.012], [0.58, 0.0175, 0.0115], [0.72, 0.0165, 0.011]]), hilt: tube([[-0.262, 0.0165, 0.0115], [-0.13, 0.0152, 0.0105], [-0.006, 0.0172, 0.012]]),
  ends: [tube([[-0.276, 0.012, 0.0085], [-0.27, 0.0178, 0.0128], [-0.25, 0.0178, 0.0128]]), tube([[-0.018, 0.0184, 0.0132], [-0.004, 0.0186, 0.0134]])], collar: tube([[0.006, 0.0155, 0.0052], [0.034, 0.015, 0.005]], 8),
  caps: [tube([[0.008, 0.0208, 0.0142], [0.028, 0.0206, 0.0141]]), tube([[0.7, 0.0182, 0.0126], [0.726, 0.0176, 0.012], [0.732, 0.012, 0.008]])], cord: [0.082, 0.092, 0.102].map((x) => tube([[x, 0.0218, 0.0152], [x + 0.008, 0.0218, 0.0152]])),
  skin: (() => { const s = shape(); for (const f of [-1, 1]) for (let i = 0; i < 9; i++) { const x = -0.238 + i * 0.0265, y = swordY(x), z = f * 0.0122; face(s, [[x - 0.0105, y, z], [x, y - 0.0085, z], [x + 0.0105, y, z], [x, y + 0.0085, z]], [0, 0, f]); } return s; })(),
  blade: (() => { // five flat faces: two bright by the edge, two sides and the back
    const s = { ...shape(), c: [] }, cut = (x) => { const e = clamp((0.715 - x) / 0.055), y = swordY(x), h = mix(0.0165, 0.014, x / 0.7), top = y - h + 2 * h * sqrt(e), m = min(y + 0.003, top); return [[x, top, 0], [x, m, 0.0036 * e], [x, y - h, 0.0031 * e], [x, y - h, -0.0031 * e], [x, m, -0.0036 * e]]; };
    const X = [0.03, 0.14, 0.25, 0.36, 0.46, 0.56, 0.64, 0.66, 0.68, 0.695, 0.708, 0.7149]; const N = [[0, 0.3, 1], [0, 0, 1], [0, -1, 0], [0, 0, -1], [0, 0.3, -1]];
    for (let j = 1; j < X.length; j++) { const a = cut(X[j - 1]), b = cut(X[j]); for (let i = 0; i < 5; i++) { const q = (i + 1) % 5; face(s, [a[i], b[i], b[q], a[q]], unit(N[i])); for (let v = 0; v < 4; v++) s.c.push(...(i % 4 ? [0.42, 0.45, 0.48] : [0.9, 0.93, 0.95])); } } return s; })(),
};
// Swords to wear on the back: name, sheath, grip wrap, skin under the wrap, metal. The rack shows the first eight.
const SWORDS = [['Carbon', 0x17191c, 0x30353b, 0xd8d4c8, 0x9aa1a8], ['Arctic', 0xe6ecf0, 0x1f7fd0, 0xf4f4f0, 0xc3ccd2], ['Sakura', 0xe58fa6, 0xb52a58, 0xfff2ee, GOLD], ['Lantern', 0xd23a16, 0x241a18, 0xf6e7c4, GOLD], ['Heron', 0x0f7f92, 0xefe8d8, 0x20292d, 0xc9ced2], ['Moss', 0x4a5230, 0x7a5a32, 0xeadfbf, 0x9c8450], ['Midnight', 0x14254a, 0x0d1730, 0xf0e4c8, GOLD], ['Volt', 0x3a1b7a, 0xa9dc1c, 0x18151f, 0xa9b0b7]];
function katana(k, [, sheath, wrap, skin, metal], part = 'worn') { // 'worn' is sheathed; 'blade' and 'sheath' are the two halves
  if (part !== 'sheath') { k.add('gear', SWORD.hilt, 0, 0, 0, wrap); k.add('gear', SWORD.skin, 0, 0, 0, skin); for (const g of SWORD.ends) k.add('steel2', g, 0, 0, 0, metal); k.add('steel2', cyl(0.038, 0.038, 0.006, 20), 0.002, swordY(0), 0, metal, 0, 0, PI / 2); }
  if (part === 'blade') { k.add('steel2', SWORD.collar, 0, 0, 0, GOLD); k.add('steel2', SWORD.blade); return; }
  k.add('slush', SWORD.sheath, 0, 0, 0, sheath); for (const g of SWORD.caps) k.add('steel2', g, 0, 0, 0, metal); for (const g of SWORD.cord) k.add('gear', g, 0, 0, 0, wrap); for (const [x, l] of [[0.086, 0.13], [0.106, 0.1]]) k.rod('gear', [x, swordY(x) - 0.018, 0.013], [x + 0.006, swordY(x) - l, 0.015], 0.0032, wrap, 5);
}

Object.assign(hub, { WAYS, DARTS, PARTS, magazine, dartShape, VESTS, wearing, paintOn, TORSO, HELMET, SWORDS, katana, piece, FIG });
})();
