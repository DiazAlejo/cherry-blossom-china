// Hub section 09: store. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, clamp, Color, cos, floor, M4, mix, PI, round, sin, V3, GOLD, INK, LANES, MAP, ORANGE, PINK, RED, STONE2, TEAL, WHITE, ball, box, cyl, face, Kit, memo, pick, prism, rr, shape, sheet, vert, blossom, COND, GOODS, panel, SANS, SERIF, SIGNS, text, goodsTex, signTex, lampAt, DARTS, dartShape, FIG, HELMET, katana, magazine, paintOn, PARTS, piece, SWORDS, TORSO, VESTS, WAYS, wearing } = hub;
/* ============================================================================
   9. STORE
   A corner convenience store: striped light band, glass front, cooler wall,
   shelves, checkout. Right of the door: blasters whole and in parts, darts,
   vests and helmets. Left: food, drink, first aid and the sword rack.
   Local frame: x along the front, z out to the plaza.
   ========================================================================== */
const [CR, CO] = ['#fff6f2', '#ff6a2b'];
const ICONS = {
  darts(x, foam = CO, tip = '#ffd03a') { for (let i = -1; i < 2; i++) { x.save(); x.translate(i * 38, 0); x.fillStyle = foam; x.fillRect(-11, -34, 22, 72); x.fillStyle = tip; x.beginPath(); x.arc(0, -36, 11, PI, 0); x.fill(); x.fillRect(-11, -37, 22, 10); x.restore(); } },
  mag(x) { x.fillStyle = '#cfd4da'; x.beginPath(); x.moveTo(-24, -46); x.lineTo(20, -46); x.lineTo(30, 46); x.lineTo(-10, 46); x.fill(); x.fillStyle = CO; for (let i = 0; i < 4; i++) x.fillRect(-14 + i * 3, -34 + i * 19, 30, 11); },
  sword(x) { for (const f of [-1, 1]) { x.save(); x.scale(f, 1); x.rotate(0.78); x.fillStyle = '#e8edf0'; x.beginPath(); x.moveTo(-5, 18); x.lineTo(-5, -58); x.lineTo(5, -48); x.lineTo(5, 18); x.fill(); x.fillStyle = '#d23a16'; x.fillRect(-6, 24, 12, 34); x.fillStyle = '#dca540'; x.fillRect(-15, 17, 30, 7); x.restore(); } },
  spring(x) { x.strokeStyle = '#e8ebee'; x.lineWidth = 9; x.beginPath(); for (let i = 0; i < 6; i++) { x.moveTo(-32, -42 + i * 16); x.lineTo(32, -34 + i * 16); } x.stroke(); },
  cell(x) { x.fillStyle = '#e9edf0'; x.fillRect(-34, -30, 68, 66); x.fillRect(-14, -42, 28, 12); x.fillStyle = '#35c46a'; x.beginPath(); x.moveTo(6, -20); x.lineTo(-16, 8); x.lineTo(0, 8); x.lineTo(-6, 28); x.lineTo(18, -4); x.lineTo(2, -4); x.fill(); },
  drop(x) { x.fillStyle = '#7fd0ff'; x.beginPath(); x.moveTo(0, -46); x.quadraticCurveTo(42, 6, 0, 40); x.quadraticCurveTo(-42, 6, 0, -46); x.fill(); },
  rings(x) { x.strokeStyle = '#22262b'; x.lineWidth = 9; for (const [a, b, r] of [[-22, -12, 22], [22, -8, 17], [0, 24, 14]]) { x.beginPath(); x.arc(a, b, r, 0, PI * 2); x.stroke(); } },
  brush(x) { x.fillStyle = '#caa06a'; x.fillRect(-50, -5, 58, 10); x.fillStyle = '#f6f6f2'; for (let i = 0; i < 9; i++) x.fillRect(8 + i * 5, -18, 3, 36); },
  bolt(x) { x.fillStyle = '#ffe14a'; x.beginPath(); x.moveTo(12, -48); x.lineTo(-28, 8); x.lineTo(-4, 8); x.lineTo(-12, 48); x.lineTo(30, -10); x.lineTo(6, -10); x.fill(); },
  leaf(x) { x.fillStyle = '#e9f5cf'; x.beginPath(); x.moveTo(-34, 30); x.quadraticCurveTo(-30, -40, 40, -40); x.quadraticCurveTo(36, 34, -34, 30); x.fill(); x.strokeStyle = '#5a8f3e'; x.lineWidth = 5; x.beginPath(); x.moveTo(-34, 30); x.lineTo(24, -24); x.stroke(); },
  flower(x) { blossom(x, 0, 0, 48, '#fff', '#e85a86'); },
  peach(x) { x.fillStyle = '#ffb08a'; x.beginPath(); x.arc(0, 4, 36, 0, PI * 2); x.fill(); x.strokeStyle = '#e0704e'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, -30); x.quadraticCurveTo(-16, 4, 4, 38); x.stroke(); },
  cross(x) { x.fillStyle = '#1c9a62'; x.fillRect(-13, -40, 26, 80); x.fillRect(-40, -13, 80, 26); },
  bowl(x) { x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 42, 0, PI); x.fill(); x.strokeStyle = '#ffdf8a'; x.lineWidth = 6; for (let i = -2; i < 3; i++) { x.beginPath(); x.moveTo(i * 14, 0); x.quadraticCurveTo(i * 14 + 8, -18, i * 14, -34); x.stroke(); } },
  chip(x) { x.fillStyle = '#ffd666'; for (const [a, b, r] of [[-20, 0, 0.3], [18, -10, -0.4], [4, 22, 0.1]]) { x.save(); x.translate(a, b); x.rotate(r); x.beginPath(); x.ellipse(0, 0, 28, 20, 0, 0, PI * 2); x.fill(); x.strokeStyle = '#d99a2b'; x.lineWidth = 3; x.stroke(); x.restore(); } },
  pad(x) { x.fillStyle = '#2b2f35'; x.beginPath(); x.roundRect(-30, -44, 60, 88, 24); x.fill(); x.fillStyle = '#8f979f'; x.beginPath(); x.roundRect(-18, -26, 36, 44, 14); x.fill(); },
  hand(x) { x.fillStyle = '#2b2f35'; x.beginPath(); x.roundRect(-26, -10, 52, 52, 14); x.fill(); for (let i = 0; i < 4; i++) { x.beginPath(); x.roundRect(-26 + i * 13.5, -42 + abs(i - 1.5) * 6, 11, 44, 5); x.fill(); } },
  paint(x) { [['#1c1f23', -26], ['#2f7d4a', 0], ['#a5743f', 26]].forEach(([c, a]) => { x.fillStyle = c; x.beginPath(); x.arc(a, 0, 17, 0, PI * 2); x.fill(); }); },
};
// name, second line, form, width, height, depth, ground color, band color, icon and its colors
const GOODS_LIST = {
  ...Object.fromEntries(DARTS.map(([name, foam, tip], i) => [`darts${i}`, [name.toUpperCase(), '72 DARTS', 'carton', 0.17, 0.21, 0.08, '#20242c', foam, 'darts', foam, tip]])),
  mag12: ['12 MAG', 'FITS SHRIKE', 'carton', 0.11, 0.21, 0.05, '#2b3037', '#ffc21a', 'mag'], mag18: ['18 MAG', 'FITS SHRIKE', 'carton', 0.12, 0.25, 0.05, '#7a1f1a', '#fff', 'mag'], spring: ['SPRING', '14 KG', 'carton', 0.1, 0.17, 0.05, '#e0a21a', '#2b2320', 'spring'], cell: ['2S PACK', '1400 MAH', 'carton', 0.12, 0.15, 0.06, '#2456a8', '#fff', 'cell'],
  lube: ['SILICONE', 'LUBE', 'can', 0.06, 0.19, 0.06, '#eceff2', '#2b77c9', 'drop'], rings: ['O-RINGS', 'SET OF 12', 'carton', 0.09, 0.12, 0.03, '#f3efe6', CO, 'rings'], clean: ['CLEAN KIT', 'BRUSH + CLOTH', 'carton', 0.2, 0.15, 0.09, '#2f6b4f', '#fff', 'brush'],
  energy: ['RUSH', 'ENERGY', 'can', 0.062, 0.165, 0.062, '#1c1f23', '#ffe14a', 'bolt'], soda: ['BLOSSOM', 'SODA', 'can', 0.066, 0.125, 0.066, '#ee7f9f', '#fff', 'flower'], water: ['LAKE', 'WATER', 'bottle', 0.066, 0.215, 0.066, '#a8dcf0', '#1f6fb0', 'drop'], tea: ['GREEN', 'TEA', 'bottle', 0.066, 0.215, 0.066, '#6f9a35', '#f6f2df', 'leaf'], peach: ['PEACH', 'TEA', 'bottle', 0.066, 0.215, 0.066, '#f0935a', '#fff', 'peach'], hydro: ['HYDRO', '+ SALT', 'bottle', 0.066, 0.215, 0.066, '#3aa5e0', '#fff', 'bolt'],
  bar: ['OAT BAR', 'PROTEIN 20 G', 'carton', 0.17, 0.11, 0.12, '#8a4f28', '#ffd99a', 'bolt'], chips: ['SEA SALT', 'CHIPS', 'pouch', 0.2, 0.26, 0.1, '#e2412e', '#ffe08a', 'chip'], nori: ['NORI', 'CHIPS', 'pouch', 0.2, 0.26, 0.1, '#1f5b46', '#ffe08a', 'chip'], noodle: ['HOT NOODLES', '3 MIN', 'cup', 0.105, 0.115, 0.105, '#d8382a', '#fff', 'bowl'], candy: ['BLOSSOM', 'GUMMIES', 'pouch', 0.14, 0.18, 0.05, '#f7b3c4', '#c9325c', 'flower'], rice: ['RICE BALL', 'SALMON', 'rice', 0.11, 0.1, 0.05, '#f7f4ec', '#22362c', 'leaf'],
  aid: ['FIRST AID', '24 PIECES', 'carton', 0.2, 0.16, 0.09, '#f4f6f4', '#1c9a62', 'cross'], wrap: ['BANDAGE', 'ELASTIC', 'carton', 0.11, 0.09, 0.06, '#dfeee6', '#1c9a62', 'cross'], knee: ['KNEE PADS', 'ONE PAIR', 'carton', 0.23, 0.25, 0.12, '#d9dde0', CO, 'pad'], glove: ['GLOVES', 'GRIP PALM', 'pouch', 0.16, 0.22, 0.04, '#c9cdd1', '#22262b', 'hand'], paint: ['FACE PAINT', '3 COLORS', 'carton', 0.13, 0.09, 0.04, '#cdb98f', '#2b2f35', 'paint'],
};
function productShape(form, w, h, d, c) { // front faces +z, stands on y = 0
  const s = shape(), U0 = (t) => mix(c.u0, c.u1, t), V0 = (t) => mix(c.v0, c.v1, t), q = (pts, n, uv) => face(s, pts, n, uv.map(([a, b]) => [U0(a), V0(b)]));
  if (form === 'carton') {
    q([[-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); q([[-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]], [0, 1, 0], [[0, 0.93], [1, 0.93], [1, 0.99], [0, 0.99]]);
    for (const e of [-1, 1]) q([[e * w / 2, 0, d / 2], [e * w / 2, h, d / 2], [e * w / 2, h, -d / 2], [e * w / 2, 0, -d / 2]], [e, 0, 0], [[0.02, 0], [0.02, 1], [0.06, 1], [0.06, 0]]);
  } else if (form === 'pouch') sheet(s, 4, 4, (a, b) => { const f = (t) => 1 - abs(2 * t - 1) ** 2.6; return [(a - 0.5) * w * (1 - 0.06 * f(b)), b * h, 0.006 + d * 0.5 * f(a) * f(b) ** 0.6]; }, (a, b) => [U0(a), V0(b)], [0, 0, 1]);
  else if (form === 'rice') { const g = prism([[-0.5, 0], [0.5, 0], [0.56, 0.12], [0.1, 0.95], [-0.1, 0.95], [-0.56, 0.12]].map((p) => [p[0] * w, p[1] * h]), d); g.u = g.p.flatMap((_, i) => (i % 3 ? [] : [U0(0.5 + g.p[i] / w * 0.86), V0(g.p[i + 1] / h)])); return g; }
  else {
    const P = form === 'can' ? [[0.8, 0], [1, 0.05], [1, 0.93], [0.82, 1]] : form === 'cup' ? [[0.74, 0], [1, 0.94], [1.04, 0.95], [1.04, 1]] : [[0.9, 0], [1, 0.05], [1, 0.62], [0.46, 0.86], [0.5, 0.87], [0.5, 1]], n = 6, arc = (i) => (i / n - 0.5) * PI * 1.24 + PI / 2; // the back is never seen on a shelf
    P.forEach(([r, y]) => { for (let i = 0; i <= n; i++) { const a = arc(i); vert(s, [cos(a) * r * w / 2, y * h, sin(a) * r * w / 2], [cos(a), 0, sin(a)], U0(1 - i / n), V0(clamp(y, 0.01, 0.99))); } });
    for (let j = 0; j + 1 < P.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; s.i.push(a, b, a + 1, a + 1, b, b + 1); }
    const [r] = P.at(-1); face(s, Array.from({ length: 6 }, (_, i) => [cos(i / 3 * PI) * r * w / 2, h, sin(i / 3 * PI) * r * w / 2]), [0, 1, 0], Array.from({ length: 6 }, () => [U0(0.05), V0(0.985)]));
  }
  return s;
}
const PRODUCT = {};
for (const [id, [a, b, form, w, h, d, bg, band, icon, ...inks]] of Object.entries(GOODS_LIST)) {
  const c = GOODS.cell(252, 252, (x, W, H) => {
    x.fillStyle = bg; x.fillRect(0, 0, W, H); const round = form === 'can' || form === 'bottle' || form === 'cup', g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const dark = parseInt(band.slice(1, band.length > 4 ? 3 : 2).padEnd(2, 'f'), 16) < 120, ink = dark ? CR : '#1d1418';
    if (form === 'bottle') { x.fillStyle = CR; x.fillRect(0, 0, W, H * 0.13); x.fillStyle = band; x.fillRect(0, H * 0.38, W, H * 0.34); text(x, a, W / 2, H * 0.47, 42, ink, COND, 800, W - 16); text(x, b, W / 2, H * 0.62, 34, ink, COND, 700, W - 16); x.save(); x.translate(W / 2, H * 0.86); x.scale(0.4, 0.4); ICONS[icon](x); x.restore(); return; }
    if (form === 'rice') { x.fillStyle = band; x.fillRect(W * 0.24, 0, W * 0.52, H); text(x, a, W / 2, H * 0.55, 34, ink, COND, 800, W * 0.5); text(x, b, W / 2, H * 0.72, 28, ink, COND, 700, W * 0.5); return; }
    x.fillStyle = band; x.fillRect(0, H * 0.09, W, H * 0.3); text(x, a, W / 2, H * 0.24, round ? 50 : 54, ink, COND, 800, W - 18); x.save(); x.translate(W / 2, H * 0.61); ICONS[icon](x, ...inks); x.restore(); text(x, b, W / 2, H * 0.89, 30, '#fff', COND, 700, W - 18);
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 4; if (!round) x.strokeRect(0, 0, W, H);
  });
  PRODUCT[id] = { w, h, d, g: productShape(form, w, h, d, c) };
}
// Fills a shelf from xa to xb with blocks of the same product, two deep.
function stock(k, xa, xb, y, z, ids, tall, deep = 2) {
  let x = xa + 0.02; const list = ids.filter((i) => PRODUCT[i].h < tall - 0.015); if (!list.length) return;
  for (let n = floor(hub.R() * list.length); ; n++) { const P = PRODUCT[list[n % list.length]], many = P.w > 0.18 ? 2 : P.w > 0.1 ? 3 : 5; for (let i = 0; i < many; i++) { if (x + P.w > xb) return; if (hub.R() > 0.035) for (let j = 0; j < deep; j++) k.add('goods', P.g, x + P.w / 2, y, z - P.d / 2 - j * (P.d + 0.012), 0xffffff, 0, rr(-0.03, 0.03)); x += P.w + 0.011; } x += 0.012; }
}
function shelf(k, len, y, z, depth, ids, tall, rail) { // one board, its price strip and what stands on it
  k.add('white', box(len, 0.025, depth, 0, 0.6), 0, y - 0.0125, z - depth / 2, 0xeef0f0); k.add('white', box(len, 0.045, 0.012, 0, 0.8), 0, y - 0.016, z + 0.006, rail);
  const s = shape(); for (let x = -len / 2 + 0.12; x < len / 2 - 0.08; x += 0.21) face(s, [[x, y - 0.034, z + 0.0135], [x + 0.075, y - 0.034, z + 0.0135], [x + 0.075, y + 0.002, z + 0.0135], [x, y + 0.002, z + 0.0135]], [0, 0, 1]); k.add('white', s, 0, 0, 0, 0xffffff);
  stock(k, -len / 2 + 0.02, len / 2 - 0.02, y, z - 0.015, ids, tall);
}
function gondola(k, x, z, len, sets, rail) { // two-sided shelf, 1.42 m high so players see over it; a set is a list of goods or its own fixture
  k.within(x, 0, z, PI / 2, () => {
    k.add('white', box(len, 1.42, 0.05, 0, 0.35), 0, 0.71, 0, 0xe4e7e8); k.add('white', box(len + 0.04, 0.1, 0.92, 0.01, 0.6), 0, 0.05, 0, 0x4a4f55); k.solid(0, 0, len / 2 + 0.02, 0.47, 0, 1.5);
    for (const f of [0, 1]) k.within(0, 0, 0, f * PI, () => { if (typeof sets[f] === 'function') return sets[f](); [0.13, 0.46, 0.77, 1.07].forEach((y, i) => shelf(k, len, y, i ? 0.4 : 0.45, i ? 0.38 : 0.43, sets[f], [0.32, 0.3, 0.29, 0.34][i], rail)); });
    for (const s of [-1, 1]) k.add('white', box(0.035, 1.46, 0.9, 0.008, 0.4), s * (len / 2 + 0.018), 0.73, 0, 0xd5d9db);
    for (const s of [-1, 1]) k.within(s * (len / 2 + 0.04), 0, 0, s * PI / 2, () => { for (const [y, t] of [[0.36, 0.34], [0.74, 0.32], [1.1, 0.34]]) shelf(k, 0.8, y, 0.24, 0.23, sets.find(Array.isArray), t, rail); k.solid(0, 0.12, 0.4, 0.13, 0, 1.5); });
  });
}
function cooler(k, x0, x1, z, sets) { // glass-door wall cooler; z is its front
  const n = round((x1 - x0) / 0.82), w = (x1 - x0) / n, cx = (x0 + x1) / 2, L = x1 - x0; k.solid(cx, z - 0.4, L / 2, 0.42, 0, 3);
  k.add('white', box(L, 0.2, 0.8, 0, 0.8), cx, 0.1, z - 0.4, 0x2d3136); k.add('white', box(L, 0.42, 0.84, 0, 0.8), cx, 2.42, z - 0.4, 0x2d3136); k.add('panelLight', box(L, 1.98, 0.02), cx, 1.21, z - 0.74, 0xdcecf4);
  for (const s of [x0, x1]) k.add('white', box(0.05, 2.0, 0.8), s, 1.2, z - 0.4, 0x2d3136);
  for (let j = 0; j < 5; j++) { const y = 0.24 + j * 0.375; k.add('white', box(L, 0.014, 0.5, 0, 0.8), cx, y - 0.007, z - 0.42, 0xaeb6bb); for (let i = 0; i < n; i++) stock(k, x0 + i * w + 0.05, x0 + (i + 1) * w - 0.05, y, z - 0.2, sets[floor(i / n * sets.length)], 0.36, 2); }
  for (let i = 0; i <= n; i++) k.add('white', box(0.055, 2.0, 0.05), x0 + i * w, 1.2, z - 0.02, 0x2d3136); for (const y of [0.22, 2.19]) k.add('white', box(L, 0.05, 0.05), cx, y, z - 0.02, 0x2d3136);
  for (let i = 0; i < n; i++) k.add('steel2', box(0.022, 0.62, 0.03, 0.005), x0 + (i + (i % 2 ? 0.1 : 0.9)) * w, 1.18, z + 0.03, 0xc9ced2);
  const g = shape(); face(g, [[x0, 0.23, z], [x1, 0.23, z], [x1, 2.18, z], [x0, 2.18, z]], [0, 0, 1]); k.add('glass', g);
}
const priceCard = memo((name, price) => SIGNS.cell(200, 56, (x, w, h) => { x.fillStyle = '#fffaf4'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff6a2b'; x.fillRect(w - 58, 0, 58, h); text(x, name.toUpperCase(), (w - 58) / 2, 29, 36, '#2b2320', COND, 800, w - 72); text(x, `${price}`, w - 29, 29, 40, '#fff', COND, 800, 50); }));
// Everything written or drawn on a sign, by name. Prices are only pictures: nothing can be bought.
const CELL = (() => {
  const S = SIGNS, bg = (x, w, h, c) => { x.fillStyle = c; x.fillRect(0, 0, w, h); }, edge = (x, w, h, c, i, l) => { x.strokeStyle = c; x.lineWidth = l; x.strokeRect(i, i, w - 2 * i, h - 2 * i); };
  const rings = (x, w, list) => { for (const [r, c] of list) { x.fillStyle = c; x.beginPath(); x.arc(w / 2, w / 2, r * w / 2, 0, PI * 2); x.fill(); } };
  const C = {};
  C.medallion = S.cell(512, 512, (x, w) => {
    bg(x, w, w, '#a59b8d'); rings(x, w, [[1, '#8f867a'], [0.97, '#c9bfb0'], [0.86, '#8e2a1c'], [0.83, '#d9cfbf'], [0.6, '#8e2a1c'], [0.575, '#cfc4b4']]);
    for (let i = 0; i < 48; i++) { const a = i * PI / 24; x.save(); x.translate(w / 2 + cos(a) * w * 0.457, w / 2 + sin(a) * w * 0.457); x.rotate(a); x.fillStyle = '#9b9184'; x.fillRect(-9, -7, 18, 14); x.restore(); }
    for (let i = 0; i < 4; i++) { x.save(); x.translate(w / 2, w / 2); x.rotate(i * PI / 2); x.fillStyle = '#8e2a1c'; x.beginPath(); x.moveTo(0, -w * 0.4); x.lineTo(w * 0.036, -w * 0.325); x.lineTo(-w * 0.036, -w * 0.325); x.fill(); x.restore(); } blossom(x, w / 2, w / 2 + 6, w * 0.26, '#c4456a', '#f3d9a4', 4);
  });
  C.temple = S.cell(1024, 320, (x, w, h) => { bg(x, w, h, '#17323f'); edge(x, w, h, '#d9a63f', 12, 8); edge(x, w, h, '#d9a63f', 28, 2); text(x, '樱 花 塔', w / 2, 132, 150, '#f3cf7a', SERIF, 900); text(x, 'CHERRY  BLOSSOM  PAGODA', w / 2, 254, 42, '#e9c069', SERIF, 700); });
  C.rules = S.cell(480, 480, (x, w, h) => {
    bg(x, w, h, '#f3ead6'); x.fillStyle = '#9c2313'; x.fillRect(0, 0, w, 92); text(x, 'RANGE RULES', w / 2, 48, 54, '#fff6e6', COND, 800);
    ['Blasters out only in this area', 'Stay behind the counter', 'Point up the lane, always', 'Put your blaster away', 'before you leave'].forEach((t, i) => { x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `700 31px ${COND}`; x.fillStyle = '#2b2320'; x.fillText(t, 78, 140 + i * 56 + (i > 3 ? -14 : 0)); if (i < 4) { x.fillStyle = '#d23a1c'; x.beginPath(); x.arc(44, 138 + i * 56, 19, 0, PI * 2); x.fill(); text(x, `${i + 1}`, 44, 139 + i * 56, 26, '#fff', COND, 800); } });
    text(x, '练习靶场守则', w / 2, 440, 40, '#9c2313', SERIF, 900);
  });
  C.pylon = S.cell(320, 432, (x, w, h) => { bg(x, w, h, '#fffaf4'); for (const [y, c] of [[0, '#178a80'], [26, '#e85a86'], [52, '#ff6a2b']]) { x.fillStyle = c; x.fillRect(0, y, w, 26); x.fillRect(0, h - 26 - y, w, 26); } blossom(x, w / 2, 152, 58, '#e85a86', '#fffaf4'); text(x, 'BLOSSOM', w / 2, 236, 60, '#178a80', COND, 800, w - 30); text(x, 'MART', w / 2, 290, 62, '#178a80', COND, 800, w - 30); text(x, '樱花便利店', w / 2, 334, 32, '#3a2a28', SANS, 700); });
  C.vend = [['#1d8f84', ['#3aa5e0', '#7cc21f', '#f0935a', '#e85a86']], ['#d2392b', ['#ff6a2b', '#1b2a4a', '#f2c230', '#0f8a80']]].map(([c, set], v) => S.cell(236, 427, (x, w, h) => {
    bg(x, w, h, c); x.fillStyle = '#eef6f8'; x.fillRect(14, 58, w - 28, 236); text(x, v ? 'DARTS & PARTS' : 'COLD DRINKS', w / 2, 30, 32, '#fff', COND, 800, w - 24);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const X = 24 + i * 32, Y = 70 + r * 76; x.fillStyle = set[(i + r) % 4]; v ? x.fillRect(X, Y + 6, 26, 40) : (x.beginPath(), x.roundRect(X + 4, Y + 2, 18, 46, 6), x.fill()); x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(X + (v ? 4 : 5), Y + 20, 16, 10); x.fillStyle = '#b8c4ca'; x.fillRect(14, Y + 50, w - 28, 5); x.fillStyle = '#ff6a2b'; x.fillRect(X + 4, Y + 58, 18, 6); }
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(22, 344, w - 44, 56); x.fillStyle = '#20262b'; x.fillRect(w - 66, 304, 46, 28); x.fillStyle = '#9ff0c4'; x.fillRect(w - 60, 310, 34, 10); blossom(x, 44, 319, 18, '#fff', c); }));
  C.poster = [['#e85a86', '#fff', 'SAKURA', 'SODA', 'soda'], ['#178a80', '#fff', 'HOT NOODLES', '3 MINUTES', 'noodle'], ['#ff6a2b', '#1d1418', 'DART REFILL', 'BY THE SCOOP', 'darts'], ['#1b1d22', '#ffd03a', 'SAMURAI', 'SWORDS', 'sword']].map(([c, ink, a, b, id]) => S.cell(200, 286, (x, w, h) => {
    bg(x, w, h, c); x.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(w / 2, 130); x.arc(w / 2, 130, 260, i * PI / 6, i * PI / 6 + PI / 12); x.fill(); } x.save(); x.translate(w / 2, 128); x.scale(1.5, 1.5); ICONS[{ soda: 'flower', noodle: 'bowl', darts: 'darts', sword: 'sword' }[id]](x, CR); x.restore(); text(x, a, w / 2, 232, 38, ink, COND, 800, w - 16); text(x, b, w / 2, 264, 25, ink, COND, 700, w - 16); }));
  C.dome = S.cell(256, 223, (x, w, h) => { bg(x, w, h, '#f4efe4'); x.save(); x.scale(w / 0.86, h / 0.75); x.translate(0.43, 0.36); for (const [r, c] of [[0.32, '#d23a1c'], [0.255, '#f4efe4'], [0.185, '#d23a1c'], [0.115, '#f4efe4'], [0.06, '#1d1f23']]) { x.fillStyle = c; x.beginPath(); x.arc(0, 0, r, 0, PI * 2); x.fill(); } x.restore(); });
  C.gong = S.cell(256, 256, (x, w) => { bg(x, w, w, '#b9bdc2'); rings(x, w, [[0.99, '#c9ccd0'], [0.8, '#ff6a2b'], [0.68, '#d6d9dc'], [0.3, '#ff6a2b']]); });
  C.kasumi = S.cell(256, 256, (x, w) => { bg(x, w, w, '#f2ede0'); rings(x, w, [[1, '#1d1f23'], [0.92, '#f2ede0'], [0.72, '#1d1f23'], [0.6, '#f2ede0'], [0.36, '#1d1f23'], [0.2, '#f2ede0']]); });
  C.mart = S.cell(1160, 160, (x, w, h) => { bg(x, w, h, '#fffaf4'); blossom(x, 96, 84, 62, '#e85a86', '#fffaf4'); text(x, 'BLOSSOM MART', 450, 84, 116, '#178a80', COND, 800, 560); text(x, '樱花便利店', 906, 84, 54, '#e85a86', SANS, 800, 270); text(x, '24', 1106, 84, 70, '#ff6a2b', COND, 800); });
  C.stripes = S.cell(64, 160, (x, w) => { bg(x, w, 160, '#fffaf4'); for (const [y, c] of [[22, '#178a80'], [62, '#e85a86'], [102, '#ff6a2b']]) { x.fillStyle = c; x.fillRect(0, y, w, 34); } });
  C.range = S.cell(1018, 193, (x, w, h) => { bg(x, w, h, '#f1e4c6'); edge(x, w, h, '#9c2313', 9, 6); text(x, '练习靶场', 190, 99, 74, '#9c2313', SERIF, 900); text(x, 'FIRING RANGE', 694, 100, 108, '#2b1c16', COND, 800, 560); });
  C.gate = S.cell(1018, 193, (x, w, h) => { bg(x, w, h, '#17323f'); edge(x, w, h, '#d9a63f', 9, 6); text(x, '软弹对战场', 220, 99, 72, '#f3cf7a', SERIF, 900); text(x, '3V3 ARENA', 700, 100, 116, '#f3cf7a', COND, 800, 560); });
  C.spots = S.cell(1018, 212, (x, w, h) => { bg(x, w, h, '#17323f'); edge(x, w, h, '#d9a63f', 9, 6); text(x, '好友对战', 206, 108, 78, '#f3cf7a', SERIF, 900); text(x, 'PRIVATE GAMES', 690, 109, 104, '#f3cf7a', COND, 800, 590); });
  C.enter = S.cell(768, 256, (x, w, h) => { bg(x, w, h, '#c4402a'); x.fillStyle = '#fff6e6'; for (let i = -1; i < 18; i++) { x.beginPath(); x.moveTo(i * 48, 0); x.lineTo(i * 48 + 24, 0); x.lineTo(i * 48 + 8, 34); x.lineTo(i * 48 - 16, 34); x.fill(); x.beginPath(); x.moveTo(i * 48, h - 34); x.lineTo(i * 48 + 24, h - 34); x.lineTo(i * 48 + 8, h); x.lineTo(i * 48 - 16, h); x.fill(); } text(x, 'SHOOTING AREA', w / 2, 104, 88, '#fff6e6', COND, 800, w - 60); text(x, 'Blasters out only past this line', w / 2, 178, 44, '#fff6e6', COND, 700, w - 60); });
  C.aisle = [['FOAM DARTS', '软弹 · 八色', '#ff6a2b'], ['VESTS & HELMETS', '背心 · 头盔', '#ff6a2b'], ['SNACKS', '零食 · 方便面', '#178a80'], ['FIRST AID & GEAR', '急救 · 护具', '#178a80']].map(([a, b, c]) => S.cell(500, 121, (x, w, h) => { bg(x, w, h, c); text(x, a, w / 2, 46, 60, '#fff', COND, 800, w - 30); text(x, b, w / 2, 96, 30, '#fff6e6', SANS, 700, w - 30); }));
  C.menu = [['SAKURA LATTE', '3', 'PEACH SLUSH', '2'], ['MEAT BUN', '2', 'RICE BALL', '2'], ['72 DARTS', '6', 'O-RING SET', '3']].map((m, k) => S.cell(400, 104, (x, w, h) => { bg(x, w, h, ['#5a2c22', '#1f5b50', '#1b2a4a'][k]); [0, 1].forEach((i) => { x.textBaseline = 'middle'; x.font = `800 38px ${COND}`; x.fillStyle = '#fff6e6'; x.textAlign = 'left'; x.fillText(m[i * 2], 18, 30 + i * 44); x.textAlign = 'right'; x.fillStyle = '#ffd03a'; x.fillText(m[i * 2 + 1], w - 18, 30 + i * 44); }); }));
  C.ice = S.cell(300, 120, (x, w, h) => { bg(x, w, h, '#2a7fc0'); text(x, 'ICE', 96, 62, 96, '#fff', COND, 800); text(x, '冰块', 226, 62, 54, '#dff2ff', SANS, 800); });
  C.cold = S.cell(1400, 48, (x, w, h) => { bg(x, w, h, '#178a80'); for (let i = 0; i < 4; i++) text(x, i % 2 ? '冷饮' : 'COLD DRINKS', w * (i + 0.5) / 4, 25, 36, '#fff', i % 2 ? SANS : COND, 800); });
  C.blasters = S.cell(1400, 48, (x, w, h) => { bg(x, w, h, '#ff6a2b'); ['BLASTERS', '软弹枪', 'PARTS', '配件'].forEach((t, i) => text(x, t, w * (i + 0.5) / 4, 25, 36, '#fff', i % 2 ? SANS : COND, 800)); });
  C.swords = S.cell(1020, 88, (x, w, h) => { bg(x, w, h, '#15100e'); edge(x, w, h, '#d9a63f', 6, 3); text(x, '武士刀', 130, 46, 52, '#f3cf7a', SERIF, 900); text(x, 'SAMURAI SWORDS', 440, 47, 58, '#f3cf7a', COND, 800, 360); text(x, 'WEAR ONE ON YOUR BACK', 834, 47, 32, '#e9c069', COND, 700, 300); });
  C.crest = S.cell(256, 256, (x, w) => { bg(x, w, w, '#7d1a10'); x.fillStyle = '#d2351a'; x.beginPath(); x.arc(w / 2, w / 2, 114, 0, PI * 2); x.fill(); blossom(x, w / 2, w / 2 + 4, 96, '#1b100d', '#d2351a', 3); });
  C.hot = S.cell(640, 64, (x, w, h) => { bg(x, w, h, '#e85a86'); text(x, 'SLUSH & COFFEE   冰沙 · 咖啡', w / 2, 33, 42, '#fff', COND, 800, w - 30); });
  C.bulk = S.cell(640, 64, (x, w, h) => { bg(x, w, h, '#ff6a2b'); text(x, 'DARTS BY THE SCOOP   散装软弹', w / 2, 33, 42, '#fff', COND, 800, w - 30); });
  C.lane = Array.from({ length: LANES }, (_, i) => S.cell(200, 84, (x, w, h) => { bg(x, w, h, '#20252a'); text(x, 'LANE', 68, 43, 44, '#f3cf7a', COND, 700); text(x, `${i + 1}`, 150, 43, 76, '#ff8a4a', COND, 800); }));
  C.crate = S.cell(204, 84, (x, w, h) => { bg(x, w, h, '#f1e4c6'); text(x, 'DARTS', w / 2, 43, 64, '#2b1c16', COND, 800); });
  C.metres = [5, 10, 15, 20].map((m) => S.cell(160, 102, (x, w, h) => { bg(x, w, h, '#f1e4c6'); text(x, `${m} m`, w / 2, 52, 68, '#9c2313', COND, 800); }));
  C.open = S.cell(180, 60, (x, w, h) => { bg(x, w, h, '#178a80'); text(x, '欢迎 OPEN', w / 2, 31, 34, '#fff', COND, 800); });
  C.screen = S.cell(128, 80, (x, w, h) => { bg(x, w, h, '#123a44'); x.fillStyle = '#4fd0c0'; x.fillRect(8, 8, 70, 10); x.fillStyle = '#cdeee8'; for (let i = 0; i < 4; i++) x.fillRect(8, 26 + i * 12, 40 + i * 9 % 22, 6); x.fillStyle = '#ff6a2b'; x.fillRect(86, 26, 34, 42); });
  C.drill = S.cell(400, 100, (x, w, h) => { bg(x, w, h, '#20252a'); text(x, 'MOVING TARGETS', w / 2, 33, 50, '#f3cf7a', COND, 800, w - 24); text(x, '移动靶', w / 2, 76, 32, '#fff6e6', SANS, 800); });
  signTex.needsUpdate = goodsTex.needsUpdate = true;
  return C;
})();
const DART_BOXES = DARTS.map((_, i) => `darts${i}`), CARE = ['spring', 'cell', 'lube', 'rings', 'clean'];
const PLAYER_SETS = [['chips', 'nori', 'candy'], ['noodle', 'bar', 'candy'], ['aid', 'wrap', 'paint'], ['knee', 'glove', 'aid', 'wrap']];
const DRINKS = [['water', 'tea'], ['peach', 'hydro'], ['energy', 'soda'], ['tea', 'water', 'rice']];
const FRONT = { x: MAP.store.x1, half: 15, deep: 10.7, door: 1.4, ceil: 3.05 };
const inStoreFrame = (k, fn) => k.within(FRONT.x, 0, 0, PI / 2, fn);
function buildShell() { // everything the weather reaches
  const k = new Kit('storeShell'), { half: H, deep: D, door, ceil: C } = FRONT;
  inStoreFrame(k, () => {
    for (const s of [-1, 1]) { k.add('plaster', box(0.2, C + 0.9, D, 0, 0.7), s * (H - 0.1), (C + 0.9) / 2, -D / 2, 0xe9e6df); k.solid(s * (H - 0.1), -D / 2, 0.14, D / 2, 0, 5); } k.add('plaster', box(2 * H, C + 0.9, 0.2, 0, 0.7), 0, (C + 0.9) / 2, -D + 0.1, 0xe9e6df); k.solid(0, -D + 0.1, H, 0.14, 0, 5);
    k.add('stone', box(2 * H - 0.2, 0.14, D - 0.2, 0, 0.8), 0, C + 0.62, -D / 2, 0x8e9194); for (const s of [-1, 1]) k.add('steel', box(0.24, 0.5, D + 0.1, 0, 0.9), s * (H - 0.1), C + 1.05, -D / 2, 0xcfd3d6); k.add('steel', box(2 * H, 0.5, 0.24, 0, 0.9), 0, C + 1.05, -D + 0.1, 0xcfd3d6);
    for (const x of [-7, 4.5, 8.5]) { k.add('steel', box(1.5, 0.9, 1.1, 0.03), x, C + 1.15, -6.5, 0xd7dadd); k.add('steel', cyl(0.4, 0.4, 0.06, 20), x, C + 1.62, -6.5, 0x5a6067); for (let i = 0; i < 5; i++) k.add('paint', box(1.3, 0.03, 0.02), x, C + 0.85 + i * 0.13, -5.94, 0x6d7379); }
    // Light band: canopy box, stripes, logo.
    k.add('white2', box(2 * H + 0.5, 1.12, 0.95, 0.02, 0.8), 0, C + 0.56, 0.3, 0xf2f2ee); k.add('signGlow', panel(2 * H + 0.44, 1.02, CELL.stripes), 0, C + 0.56, 0.782); k.add('signGlow', panel(7.4, 1.02, CELL.mart), 0, C + 0.56, 0.79);
    for (const s of [-1, 1]) k.add('signGlow', panel(0.86, 1.02, CELL.stripes), s * (H + 0.257), C + 0.56, 0.3, 0xffffff, 0, s * PI / 2); for (let i = 0; i < 10; i++) { const x = mix(-13.5, 13.5, i / 9); k.add('lamp', cyl(0.09, 0.09, 0.015, 12), x, C - 0.006, 0.42, 0xfff1d8); lampAt(k, x, C - 0.05, 0.42, [1, 0.9, 0.74], 0.9, true); }
    // Glass front.
    const bays = []; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) bays.push([s * (door + 0.12 + i * (H - 0.32 - door) / 9), s * (door + 0.12 + (i + 1) * (H - 0.32 - door) / 9)].sort((a, b) => a - b));
    for (const [a, b] of bays) { const x = (a + b) / 2, w = b - a; k.add('steel', box(w, 0.32, 0.12, 0.01, 0.5), x, 0.28, 0, 0x4a4f55); for (const y of [0.46, 2.42]) k.add('steel', box(w, 0.06, 0.09), x, y, 0, 0xb9bfc4); k.add('steel', box(0.07, 2.33, 0.1), a, 1.285, 0, 0xb9bfc4); k.add('white2', box(w, C - 2.44, 0.1, 0, 0.6), x, (C + 2.45) / 2, 0, 0xf2f2ee); const g = shape(); face(g, [[a, 0.48, 0], [b, 0.48, 0], [b, 2.4, 0], [a, 2.4, 0]], [0, 0, 1]); k.add('glass', g); }
    for (const s of [-1, 1]) { const c = (door + H - 0.2) / 2, w = (H - 0.2 - door) / 2; k.solid(s * c, 0, w, 0.08, 0, 4); k.add('steel', box(0.09, 2.6, 0.14), s * (door + 0.08), 1.42, 0, 0x8d949a);
      const x = s * (door + 0.7); k.add('steel', box(1.2, 0.09, 0.05), x, 0.2, -0.1, 0xaeb5ba); k.add('steel', box(1.2, 0.07, 0.05), x, 2.36, -0.1, 0xaeb5ba); for (const q of [-0.58, 0.58]) k.add('steel', box(0.06, 2.2, 0.05), x + q, 1.28, -0.1, 0xaeb5ba); const g = shape(); face(g, [[x - 0.56, 0.24, -0.1], [x + 0.56, 0.24, -0.1], [x + 0.56, 2.33, -0.1], [x - 0.56, 2.33, -0.1]], [0, 0, 1]); k.add('glass', g); }
    k.add('steel', box(2 * door + 0.3, 0.2, 0.26, 0.01), 0, 2.5, 0.02, 0x8d949a); k.add('steel', box(2 * door, 0.02, 0.2, 0.006), 0, 0.122, 0, 0x8d949a); k.add('white2', box(2 * door + 0.3, C - 2.6, 0.1), 0, (C + 2.6) / 2, 0, 0xf2f2ee); k.add('signGlow', panel(0.9, 0.3, CELL.open), 0, 2.79, 0.06);
    [[-12.6, 0], [-9.6, 1], [9.6, 2], [12.6, 3]].forEach(([x, i]) => k.add('sign', panel(0.98, 1.4, CELL.poster[i]), x + 0.03, 1.42, 0.012));
    // Pavement, bollards, machines and bins.
    k.add('flag', box(2 * H + 0.6, 0.12, 2.7, 0.015, 0.4), 0, 0.06, 1.3, 0xd3d2cd); k.deck(0, 1.3, H + 0.3, 1.35, 0.12); k.add('paint', box(2 * H - 1, 0.012, 0.3, 0.003, 0.9), 0, 0.124, 1.75, 0xe4b429); k.add('paint', box(2.4, 0.02, 1.0, 0.006), 0, 0.13, 0.75, 0x33373c);
    for (const x of [-12, -9, -6, -3.2, 3.2, 6, 9, 12]) { k.add('paint', cyl(0.06, 0.06, 0.8, 14), x, 0.5, 2.35, 0xe4b429); k.add('paint', cyl(0.062, 0.062, 0.1, 14), x, 0.72, 2.35, INK); k.add('paint', ball(0.06, 12, 8), x, 0.9, 2.35, 0xe4b429); k.post(x, 2.35, 0.08, 1); }
    [[4.6, 0], [5.72, 1]].forEach(([x, i]) => { k.add('white2', box(1.06, 1.86, 0.74, 0.03, 0.5), x, 1.05, 0.52, i ? 0x17857b : 0xd2392b); k.add('signGlow', panel(0.94, 1.7, CELL.vend[i]), x, 1.06, 0.895); k.solid(x, 0.52, 0.53, 0.38, 0, 2.2); });
    k.add('white2', box(1.7, 0.95, 0.72, 0.03, 0.5), 7.6, 0.6, 0.5, 0xeef1f2); k.add('sign', panel(1.5, 0.6, CELL.ice), 7.6, 0.58, 0.863); k.add('white2', box(1.62, 0.05, 0.64, 0.015), 7.6, 1.1, 0.5, 0x9fc4d8); k.solid(7.6, 0.5, 0.86, 0.38, 0, 1.4);
    ['#17857b', '#e85a86', '#4a4f55'].forEach((c, i) => { const x = -2.6 - i * 0.6; k.add('white2', box(0.54, 0.98, 0.5, 0.03, 0.5), x, 0.61, 0.42, 0xd7dbde); k.add('white2', box(0.44, 0.2, 0.012), x, 0.88, 0.675, new Color(c)); k.add('paint', cyl(0.09, 0.09, 0.012, 18), x, 0.88, 0.684, 0x15171a, PI / 2); }); k.solid(-3.2, 0.42, 0.9, 0.28, 0, 1.4);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const x = -6.1 - i * 0.5, y = 0.42 + j * 0.62; k.add('white2', box(0.46, 0.6, 0.42, 0.02), x, y, 0.4, [0xe85a86, 0xff6a2b, 0x17857b, 0xf2c230, 0x3a6fc0][(i + j * 2) % 5]); k.add('white2', box(0.38, 0.27, 0.02), x, y + 0.12, 0.605, 0xdfe8ec); for (let c = 0; c < 9; c++) k.add('paint', ball(0.045, 8, 6), x - 0.13 + (c % 4) * 0.087 + (c > 6 ? 0.04 : 0), y + 0.04 + floor(c / 4) * 0.078, 0.62, pick([RED, 0xf2c230, TEAL, PINK, WHITE])); k.add('paint', cyl(0.05, 0.05, 0.03, 14), x - 0.08, y - 0.14, 0.62, 0xe8eaec, PI / 2); k.add('paint', box(0.13, 0.1, 0.012), x + 0.1, y - 0.18, 0.615, INK); } k.solid(-7.1, 0.4, 1.25, 0.24, 0, 1.5);
  });
  // Tall sign at the corner by the arena entrance, readable from the plaza both ways.
  k.within(FRONT.x + 1.9, 0, -13.9, 0, () => { for (const s of [-0.5, 0.5]) k.add('steel', box(0.14, 5.6, 0.14, 0.01), s, 2.8, 0, 0xc4c9cd); k.add('stone', box(1.7, 0.3, 0.6, 0.03), 0, 0.15, 0, STONE2); k.add('white2', box(2.1, 2.8, 0.34, 0.03, 0.8), 0, 5.6, 0, 0xf2f2ee); for (const f of [0, PI]) k.add('signGlow', panel(2.0, 2.7, CELL.pylon), 0, 5.6, f ? -0.176 : 0.176, 0xffffff, 0, f); k.solid(0, 0, 0.9, 0.32, 0, 4); });
  return k;
}
function buildInside() { // lit by its own ceiling, not by the sky
  const k = new Kit('storeInside'), { half: H, deep: D, ceil: C } = FRONT, IH = H - 0.2, back = -D + 0.2;
  inStoreFrame(k, () => {
    k.add('floor', sheet(shape(), 150, 54, (a, b) => [mix(-IH, IH, a), 0.12, mix(back, -0.05, b)], (a, b, p) => [p[0], p[2]], [0, 1, 0]), 0, 0, 0, 0xffffff); k.deck(0, -D / 2, H, D / 2 + 0.1, 0.12);
    k.add('ceiling', sheet(shape(), 60, 22, (a, b) => [mix(-IH, IH, a), C, mix(back, -0.05, b)], (a, b, p) => [p[0], p[2]], [0, -1, 0]), 0, 0, 0, 0xffffff);
    for (const s of [-1, 1]) k.add('white', box(0.02, C, D - 0.2, 0, 0.4), s * (IH - 0.01), C / 2, -D / 2, 0xf4f3ee); k.add('white', box(2 * IH, C, 0.02, 0, 0.4), 0, C / 2, back + 0.01, 0xf4f3ee);
    for (let i = 0; i < 12; i++) for (const z of [-2.1, -5.1, -8.1]) k.add('panelLight', box(1.18, 0.02, 0.3), mix(-13.2, 13.2, i / 11), C - 0.008, z, 0xffffff);
    // Shelves.
    [4.7, 7.6, 10.5].forEach((x, i) => gondola(k, -x, -4.9, 4.5, [PLAYER_SETS[i], PLAYER_SETS[i + 1]], TEAL)); gondola(k, 4.7, -4.9, 4.5, [DART_BOXES, DART_BOXES], ORANGE); vestRow(k, 7.6, -4.9, 4.5); gondola(k, 10.5, -4.9, 4.5, [CARE, helmetShelf(k, 4.4)], ORANGE);
    const board = (c, x, z, w = 1.9) => { k.add('white', box(w + 0.06, 0.5, 0.05, 0.01), x, 2.5, z, 0xffffff); for (const f of [0, PI]) k.add('signGlow', panel(w, 0.46, c), x, 2.5, z + (f ? -0.027 : 0.027), 0xffffff, 0, f); for (const s of [-1, 1]) k.rod('steel2', [x + s * w * 0.4, 2.75, z], [x + s * w * 0.4, C, z], 0.006, 0xaeb5ba, 4); };
    [6.1, 9.0].forEach((x, i) => { board(CELL.aisle[i], x, -2.9); board(CELL.aisle[i + 2], -x, -2.9); });
    blasterWall(k, 4.1, 14.6, back); swordRack(k, -9.35, -4.1, back); cooler(k, -14.6, -9.45, back + 0.84, [DRINKS[3], DRINKS[1], DRINKS[2]]);
    k.add('signGlow', panel(5.1, 0.36, { ...CELL.cold, u1: (CELL.cold.u0 + CELL.cold.u1) / 2 }), -12.02, 2.42, back + 0.866);
    // Checkout, straight ahead of the door.
    const cz = -7.0; k.add('white', box(6.8, 0.92, 0.7, 0.015, 0.5), 0, 0.58, cz, 0xf4f3ee); for (const [y, c] of [[0.36, TEAL], [0.5, PINK], [0.64, ORANGE]]) k.add('white', box(6.82, 0.1, 0.72, 0, 0.8), 0, y, cz, c); k.add('white', box(6.95, 0.05, 0.8, 0.015, 0.4), 0, 1.06, cz, 0x5b4636); k.solid(0, cz, 3.45, 0.4, 0, 1.4); for (const s of [-1, 1]) { k.add('white', box(0.5, 0.92, 2.1, 0.015, 0.5), s * 3.2, 0.58, cz - 1.35, 0xf4f3ee); k.add('white', box(0.56, 0.05, 2.1, 0.015, 0.5), s * 3.2, 1.06, cz - 1.35, 0x5b4636); k.solid(s * 3.2, cz - 1.4, 0.28, 1.1, 0, 1.4); }
    for (const x of [-0.95, 0.95]) { k.add('white', box(0.44, 0.1, 0.42, 0.015), x, 1.135, cz - 0.05, INK); k.add('white', box(0.05, 0.2, 0.05), x, 1.28, cz - 0.08, INK); k.add('white', box(0.42, 0.28, 0.03, 0.01), x, 1.46, cz - 0.1, INK, -0.18); k.add('signGlow', panel(0.38, 0.24, CELL.screen), x, 1.462, cz - 0.118, 0xffffff, 0.18, PI); k.add('white', box(0.16, 0.09, 0.03, 0.008), x + 0.3, 1.2, cz + 0.2, INK, -0.35); k.add('white', box(0.1, 0.05, 0.16, 0.012), x - 0.34, 1.11, cz + 0.2, 0x3b4047, 0.12); }
    glassCase(k, -2.45, cz, 1.3, 0.5, 2, (y, i) => { for (let a = 0; a < 7; a++) for (let b = 0; b < 2; b++) i ? k.add('white', ball(0.062, 12, 8), -2.98 + a * 0.175, y + 0.04, cz - 0.1 + b * 0.17, 0xf3e6cf, 0, 0, 0, [1, 0.72, 1]) : k.add('white', ball(0.05, 10, 7), -2.98 + a * 0.175, y + 0.035, cz - 0.1 + b * 0.17, 0xb8692a, a, a, 0, [1.25, 0.75, 0.9]); });
    glassCase(k, 2.5, cz, 1.15, 0.34, 1, (y) => { for (let a = 0; a < 7; a++) { k.add('steel2', cyl(0.018, 0.018, 1.0, 8), 2.5, y + 0.02, cz - 0.2 + a * 0.066, 0xc9ced2, 0, 0, PI / 2); if (a < 6) for (const s of [-0.25, 0.25]) k.add('white', cyl(0.024, 0.024, 0.34, 10), 2.5 + s, y + 0.055, cz - 0.167 + a * 0.066, 0xa8442a, 0, 0, PI / 2); } });
    k.within(0, 0, cz + 0.36, 0, () => { for (const s of [-1, 1]) { k.within(s * 2.1, 0, 0, 0, () => { k.add('white', box(1.5, 0.95, 0.03), 0, 0.6, 0.02, 0xd5d9db); for (const [y, t] of [[0.2, 0.27], [0.5, 0.27], [0.8, 0.27]]) shelf(k, 1.46, y, 0.26, 0.23, ['candy', 'bar', 'rings', 'paint', 'wrap'], t, s > 0 ? ORANGE : TEAL); k.solid(0, 0.14, 0.75, 0.15, 0, 1.2); }); } });
    // Wall behind the till.
    k.add('white', box(7.4, C - 0.02, 0.06, 0, 0.5), 0, C / 2, back + 0.05, 0xc4bcae); k.within(0, 0, back + 0.42, 0, () => { for (const [y, t] of [[0.62, 0.3], [0.95, 0.3], [1.28, 0.3], [1.6, 0.28]]) shelf(k, 6.9, y, 0, 0.32, ['darts1', 'mag12', 'darts3', 'cell', 'darts4', 'mag18', 'darts2', 'spring', 'darts7'], t, ORANGE); k.add('white', box(6.95, 0.5, 0.34), 0, 0.37, -0.17, 0xe4e7e8); k.solid(0, -0.17, 3.5, 0.2, 0, 2); });
    for (let i = 0; i < 6; i++) { k.add('gear', WAYS[i + 1].whole, (i - 2.5) * 1.1, 2.12, back + 0.16, 0xffffff, 0, -PI / 2); card(k, WAYS[i + 1].name, PRICE.blaster, (i - 2.5) * 1.1, 1.86, back + 0.1, 0.22); }
    CELL.menu.forEach((c, i) => { k.add('white', box(2.2, 0.62, 0.06, 0.01), (i - 1) * 2.3, 2.62, cz - 1.0, INK, 0.16); k.add('signGlow', panel(2.12, 0.55, c), (i - 1) * 2.3, 2.62, cz - 0.965, 0xffffff, 0.16); for (const s of [-0.8, 0.8]) k.rod('steel2', [(i - 1) * 2.3 + s, 2.9, cz - 1.0], [(i - 1) * 2.3 + s, C, cz - 1.0], 0.008, 0xaeb5ba, 4); });
    // Left end: hot and frozen drinks.
    k.within(-IH + 0.02, 0, -4.9, PI / 2, () => {
      k.add('white', box(6.6, 0.9, 0.62, 0.015, 0.5), 0, 0.57, 0.32, 0xf4f3ee); k.add('white', box(6.7, 0.05, 0.68, 0.015, 0.4), 0, 1.04, 0.34, 0x3d4248); k.solid(0, 0.32, 3.35, 0.35, 0, 1.4); k.add('white', box(6.6, 1.1, 0.03, 0, 0.5), 0, 1.62, 0.02, 0x178a80);
      [[-2.5, 0xff5f8e], [-1.85, 0x37b7e8], [-1.2, 0xffa22e]].forEach(([x, c]) => { k.add('white', box(0.5, 0.26, 0.5, 0.02), x, 1.2, 0.34, 0xe9ebec); k.add('slush', cyl(0.17, 0.17, 0.42, 20), x, 1.52, 0.34, c, PI / 2); k.add('white', box(0.46, 0.12, 0.5, 0.02), x, 1.79, 0.34, 0x33383e); k.add('white', box(0.05, 0.12, 0.08, 0.01), x, 1.36, 0.6, INK); k.add('steel2', box(0.36, 0.02, 0.18), x, 1.08, 0.58, 0xaeb5ba); });
      for (const x of [0.2, 0.95]) { k.add('white', box(0.56, 0.74, 0.5, 0.03), x, 1.44, 0.32, 0x2b2f35); k.add('signGlow', panel(0.4, 0.25, CELL.screen), x, 1.62, 0.575); k.add('steel2', box(0.3, 0.03, 0.12), x, 1.42, 0.58, 0xc9ced2); k.add('steel2', box(0.4, 0.02, 0.2), x, 1.08, 0.6, 0xaeb5ba); }
      for (let i = 0; i < 6; i++) k.add('white', cyl(0.045, 0.035, 0.42 - i % 3 * 0.07, 14), 1.55 + i * 0.12, 1.27 - i % 3 * 0.035, 0.3, [0xffffff, PINK, TEAL][i % 3]);
      for (const x of [2.55]) { k.add('white', box(0.62, 0.38, 0.46, 0.02), x, 1.26, 0.32, 0xe4e7e9); k.add('white', box(0.4, 0.26, 0.012), x - 0.07, 1.27, 0.555, 0x15181b); } k.add('signGlow', panel(4.2, 0.42, CELL.hot), 0, 2.45, 0.04);
    });
    // Right end: loose darts.
    k.within(IH - 0.02, 0, -4.9, -PI / 2, () => dartBar(k, 6.6));
    // Window side: eat-in bar on the left, stacked dart crates on the right.
    k.add('white', box(9.2, 0.05, 0.5, 0.015, 0.4), -8.6, 1.02, -0.45, 0xb98455); for (const x of [-13, -10, -7.2, -4.2]) k.add('white', box(0.05, 0.9, 0.36), x, 0.57, -0.4, 0x4a4f55); k.solid(-8.6, -0.42, 4.6, 0.28, 0, 1.3);
    for (let i = 0; i < 8; i++) { const x = -12.5 + i * 1.12; k.add('steel2', cyl(0.2, 0.22, 0.03, 18), x, 0.135, -1.12, 0xaeb5ba); k.add('steel2', cyl(0.028, 0.028, 0.6, 10), x, 0.44, -1.12, 0xc9ced2); k.add('white', cyl(0.19, 0.18, 0.07, 20), x, 0.77, -1.12, i % 2 ? TEAL : ORANGE); k.post(x, -1.12, 0.2, 1); }
    [[3.4, 0, 0.1], [4.1, 0, -0.1], [3.7, 0.42, 0.04], [12.1, 0, 0.1], [12.9, 0, 0], [12.5, 0.42, -0.1]].forEach(([x, y, r]) => crateIn(k, x, 0.12 + y, -0.62, r)); k.solid(3.75, -0.62, 0.72, 0.3, 0, 1); k.solid(12.5, -0.62, 0.75, 0.3, 0, 1);
    k.within(8.2, 0, -0.55, PI, () => { k.add('white', box(3.4, 1.2, 0.04), 0, 0.72, -0.2, 0xd5d9db); for (const [y, t] of [[0.3, 0.36], [0.72, 0.36], [1.08, 0.36]]) shelf(k, 3.3, y, 0.1, 0.28, ['knee', 'glove', 'clean', 'aid'], t, ORANGE); k.solid(0, -0.05, 1.7, 0.22, 0, 1.5); });
  });
  return k;
}
const card = (k, name, price, x, y, z, w = 0.16, tilt = 0) => k.add('sign', panel(w, w * 0.28, priceCard(name, price)), x, y, z, 0xffffff, tilt);
const PRICE = { sight: 9, rail: 4, foregrip: 5, barrel: 8, handguard: 7, grip: 5, stock: 8, receiver: 14, bolt: 6, magazine: 4, blaster: 48, vest: 18, helmet: 15, sword: 30, darts: 3 };
/* Eight bays, one per colorway: the blaster, the same blaster in parts, then loaded magazines and its darts. */
function blasterWall(k, x0, x1, back) {
  const L = x1 - x0, cx = (x0 + x1) / 2, w = L / WAYS.length, z = back + 0.09;
  k.add('white', box(L, 2.3, 0.08, 0, 0.5), cx, 1.27, back + 0.05, 0xe3e6e7); for (let y = 0.95; y < 2.2; y += 0.125) k.add('white', box(L, 0.007, 0.004), cx, y, z + 0.001, 0xa9b0b4);
  k.add('white', box(L, 0.42, 0.5, 0, 0.8), cx, 2.42, back + 0.26, 0x2d3136); k.add('signGlow', panel(L - 0.1, 0.36, CELL.blasters), cx, 2.42, back + 0.515); k.add('panelLight', box(L - 0.1, 0.012, 0.09), cx, 2.205, back + 0.4, 0xfff3df);
  k.add('white', box(L, 0.7, 0.56, 0.01, 0.6), cx, 0.47, back + 0.31, 0xf4f3ee); k.add('white', box(L, 0.04, 0.6, 0.01, 0.6), cx, 0.84, back + 0.32, 0x3d4248); k.solid(cx, back + 0.31, L / 2, 0.32, 0, 2.4);
  WAYS.forEach((way, i) => k.within(x0 + (i + 0.5) * w, 0, z, 0, () => {
    k.add('white', box(w - 0.04, 0.34, 0.02, 0.004), 0, 0.5, 0.505, way.shell); if (i) k.add('steel2', box(0.02, 1.34, 0.03), -w / 2, 1.53, 0.01, 0xaeb5ba);
    k.add('gear', way.whole, -0.043, 2.03, 0.055, 0xffffff, 0, -PI / 2); card(k, way.name, PRICE.blaster, 0, 1.765, 0.006, 0.24);
    for (const [n, { at: [up, along] }] of Object.entries(PARTS)) k.add('gear', way.parts[n], -along - 0.12, 1.4 + up, 0.05, 0xffffff, 0, -PI / 2);
    k.add('gear', way.bolt, -0.31, 1.52, 0.05, 0xffffff, 0, -PI / 2); magazine(k, way, -0.12, 1.29, 0.05, -PI / 2);
    for (const [n, x, y] of [['sight', -0.03, 1.62], ['rail', -0.1, 1.475], ['stock', -0.47, 1.27], ['bolt', -0.4, 1.53], ['receiver', -0.22, 1.302], ['handguard', 0.17, 1.35], ['barrel', 0.42, 1.36], ['grip', -0.24, 1.15], ['magazine', -0.03, 1.02], ['foregrip', 0.21, 1.165]]) card(k, n, PRICE[n], x, y, 0.012, 0.1);
    for (let j = 0; j < 3; j++) magazine(k, way, -0.48 + j * 0.13, 1.09, 0.3, -PI / 2 + 0.5); for (let j = 0; j < 3; j++) k.add('goods', PRODUCT[`darts${i}`].g, 0.08 + j * 0.19, 0.86, 0.3, 0xffffff, 0, 0.04 * (j - 1)); card(k, 'mag + darts', 7, 0, 0.845, 0.535, 0.16);
  }));
}
function dartBar(k, len) { // open bins of loose darts, one per set, with full tubes above; faces +z
  const w = len / DARTS.length; k.add('white', box(len, 0.62, 0.56, 0.015, 0.5), 0, 0.43, 0.29, 0xf4f3ee); k.solid(0, 0.29, len / 2 + 0.05, 0.34, 0, 1.4); k.add('white', box(len, 0.96, 0.03, 0, 0.5), 0, 1.3, 0.02, 0x3a3f46); k.add('signGlow', panel(4.2, 0.42, CELL.bulk), 0, 2.08, 0.04);
  k.add('white', box(len + 0.1, 0.03, 0.62, 0.008, 0.5), 0, 0.745, 0.3, 0x3d4248); for (const z of [0.03, 0.59]) k.add('white', box(len + 0.1, 0.2, 0.025, 0.006), 0, 0.86, z, 0xe9ecee);
  DARTS.forEach(([name, foam], i) => k.within((i + 0.5) * w - len / 2, 0, 0, 0, () => {
    for (const x of i ? [-w / 2] : [-w / 2, w / 2 + len - w]) k.add('white', box(0.02, 0.2, 0.55), x, 0.86, 0.31, 0xe9ecee);
    const heap = (x, z) => 0.86 + 0.07 * cos(x / w * 2.6) * cos((z - 0.31) * 4.4); k.add('goodsPlain', sheet(shape(), 8, 6, (a, b) => { const x = (a - 0.5) * (w - 0.02), z = 0.04 + b * 0.54; return [x, heap(x, z) - 0.008, z]; }, null, [0, 1, 0]), 0, 0, 0, new Color(foam).multiplyScalar(0.7));
    for (let n = 0; n < 110; n++) { const x = rr(-0.45, 0.45) * w, z = rr(0.08, 0.54); k.add('dart', dartShape(0.072, i), x, heap(x, z) + rr(0, 0.012), z, 0xffffff, rr(-0.35, 0.35), rr(0, 6.3)); }
    card(k, name, PRICE.darts, 0, 0.86, 0.605, 0.26);
    for (const x of [-0.24, -0.08, 0.08, 0.24]) { for (let j = 0; j < 5; j++) for (let q = 0; q < 5; q++) { const a = q * PI * 0.4 + j * 0.3; k.add('dart', dartShape(0.072, i), x + cos(a) * 0.018, 1.25 + j * 0.074, 0.09 + sin(a) * 0.018, 0xffffff, PI / 2); } k.add('glass', cyl(0.029, 0.029, 0.39, 14, 1, true), x, 1.4, 0.09); for (const y of [1.2, 1.6]) k.add('white', cyl(0.031, 0.031, 0.03, 14), x, y, 0.09, INK); }
    card(k, '25 tube', 2, 0, 1.13, 0.04, 0.16);
  }));
}
function vestRow(k, x, z, len) { // both sides of a low stand: four vests each way, a helmet over each
  k.within(x, 0, z, PI / 2, () => {
    k.add('white', box(len, 0.16, 0.92, 0.015, 0.5), 0, 0.2, 0, 0x3d4248); k.add('white', box(len - 0.1, 0.02, 0.84, 0.006, 0.5), 0, 0.29, 0, 0xf4f3ee); k.solid(0, 0, len / 2 + 0.02, 0.47, 0, 1.9);
    VESTS.forEach((vest, i) => k.within(0, 0, 0, i > 3 ? PI : 0, () => { const X = ((i % 4) - 1.5) * len / 4, dress = wearing([0.62, 0.6, 0.56], vest);
      k.within(X, 0.08, 0.24, PI, () => { k.add('gear', paintOn(TORSO, dress)); k.add('gear', paintOn(HELMET, dress)); k.add('steel2', cyl(0.018, 0.018, 0.88, 10), 0, 0.64, 0, 0xc9ced2); k.add('steel2', cyl(0.13, 0.14, 0.02, 24), 0, 0.225, 0, 0xc9ced2); k.add('gear', ball(0.088, 14, 10), 0, 1.6, 0.0, 0xd8d5ce, 0, 0, 0, [1, 1.25, 1.1]); k.add('gear', cyl(0.05, 0.06, 0.12, 14), 0, 1.5, 0, 0xd8d5ce); });
      card(k, `${vest.name} vest`, PRICE.vest, X, 0.345, 0.43, 0.26, -0.5); }));
  });
}
const helmetShelf = (k, len) => () => { for (const [y, z, d] of [[0.13, 0.45, 0.43], [0.53, 0.43, 0.41], [0.95, 0.42, 0.4]]) { k.add('white', box(len, 0.025, d, 0, 0.6), 0, y - 0.0125, z - d / 2, 0xeef0f0); k.add('white', box(len, 0.045, 0.012, 0, 0.8), 0, y - 0.016, z + 0.006, ORANGE);
  for (let i = 0; i < 8; i++) { const vest = VESTS[(i + round(y * 7)) % 8], x = (i - 3.5) * len / 8; k.add('gear', cyl(0.07, 0.085, 0.06, 16), x, y + 0.03, z - 0.2, 0x2b2f35); k.add('gear', paintOn(HELMET, wearing([0.05, 0.05, 0.05], vest)), x, y - 1.5, z - 0.2, 0xffffff, 0, PI + 0.35); card(k, vest.name, PRICE.helmet, x, y - 0.016, z + 0.014, 0.15); } } };
/* The sword rack: eight swords in a lacquered alcove, each drawn over its sheath, and a soldier wearing one. */
function swordRack(k, x0, x1, back) {
  const L = x1 - x0, cx = (x0 + x1) / 2, d = 0.95, top = 2.62; k.within(cx, 0, back, 0, () => {
    k.add('gear', box(L, top, 0.05, 0, 0.4), 0, top / 2, 0.03, 0x17120f); k.add('sign', panel(1.35, 1.35, CELL.crest), 0, 1.62, 0.06); for (const s of [-1, 1]) { k.add('slush', box(0.13, top, d, 0.01, 0.5), s * (L / 2 - 0.065), top / 2, d / 2, 0x8e1d10); for (const y of [0.2, top - 0.09]) k.add('steel2', box(0.14, 0.05, d + 0.01, 0.006), s * (L / 2 - 0.065), y, d / 2, GOLD); }
    k.add('slush', box(L, 0.46, 0.2, 0.012, 0.6), 0, top - 0.23, d - 0.1, 0x8e1d10); k.add('signGlow', panel(L - 0.5, (L - 0.5) * 88 / 1020, CELL.swords), 0, top - 0.23, d + 0.004); k.add('slush', box(L, 0.05, d, 0, 0.6), 0, top - 0.02, d / 2, 0x5c130b);
    k.add('slush', box(L, 0.12, d, 0.012, 0.5), 0, 0.18, d / 2, 0x1c1512); k.add('steel2', box(L - 0.24, 0.02, 0.01), 0, 0.2, d + 0.004, GOLD); k.add('gear', box(L - 0.3, 0.02, d - 0.08, 0, 0.5), 0, 0.245, d / 2, 0xb9a878); k.solid(0, d / 2, L / 2, d / 2, 0, 2.4);
    SWORDS.slice(0, 8).forEach((sword, i) => { const x = (i % 2 ? 1 : -1) * 1.6 - 0.28, y = 1.95 - (i >> 1) * 0.47; k.within(x, y, 0.15, 0, () => { k.at.scale(new V3(1.3, 1.3, 1.3)); k.within(0, 0.07, 0, 0, () => katana(k, sword, 'blade')); k.within(0, -0.06, 0, 0, () => katana(k, sword, 'sheath')); for (const q of [0.12, 0.6]) { k.add('slush', box(0.03, 0.2, 0.03, 0.004), q, -0.02, -0.075, 0x8e1d10); for (const v of [0.045, -0.088]) k.add('slush', box(0.022, 0.016, 0.1, 0.003), q, v, -0.03, 0x8e1d10); } card(k, sword[0], PRICE.sword, 0.36, -0.158, -0.06, 0.17); }); });
    k.add('slush', cyl(0.42, 0.44, 0.06, 40), 0, 0.285, 0.5, 0x8e1d10); k.within(0, 0.315, 0.5, 0.25, () => { k.add('gear', paintOn(piece('body'), wearing(FIG.teams.green, VESTS[6]))); k.at = k.at.clone().multiply(new M4().makeRotationZ(-0.85).setPosition(-0.02, 1.33, 0.205)); k.at.multiply(new M4().makeTranslation(-0.22, 0, 0)); katana(k, SWORDS[3]); });
    for (const x of [-1.62, 1.62]) k.add('panelLight', box(1.3, 0.015, 0.06), x, top - 0.48, 0.55, 0xffe2b0); for (const [x, z] of [[-1.62, 0.7], [1.62, 0.7], [0, 0.85]]) lampAt(k, x, 2.1, z, [1, 0.82, 0.58], 0.55);
  });
}
function crateIn(k, x, y, z, ry) { k.within(x, y, z, ry, () => { k.add('white', box(0.6, 0.38, 0.42, 0.012), 0, 0.2, 0, 0xc08a56); k.add('white', box(0.605, 0.12, 0.425), 0, 0.22, 0, ORANGE); for (let i = 0; i < 8; i++) k.add('goodsPlain', cyl(0.022, 0.022, 0.13, 8), -0.22 + i * 0.062, 0.42, rr(-0.08, 0.08), [ORANGE, 0x2f7fe0, 0x7cc21f][i % 3], rr(0.9, 1.6), rr(-1, 1)); }); }
function glassCase(k, x, z, w, h, rows, fill) { // warm counter case
  k.add('steel2', box(w, 0.05, 0.56), x, 1.11, z, 0xc9ced2); k.add('steel2', box(w, 0.05, 0.56, 0.01), x, 1.16 + h, z, 0x3b4047); for (const a of [-1, 1]) for (const b of [-1, 1]) k.add('steel2', box(0.025, h, 0.025), x + a * (w / 2 - 0.013), 1.135 + h / 2, z + b * 0.265, 0xc9ced2);
  for (let i = 0; i < rows; i++) { const y = 1.14 + i * h / rows; k.add('steel2', box(w - 0.05, 0.012, 0.5), x, y, z, 0xd9dcde); fill(y + 0.006, i); } k.add('panelLight', box(w - 0.1, 0.012, 0.08), x, 1.13 + h, z, 0xffd59a);
  const g = shape(), a = x - w / 2, b = x + w / 2; for (const s of [-1, 1]) face(g, [[a, 1.14, z + s * 0.27], [b, 1.14, z + s * 0.27], [b, 1.14 + h, z + s * 0.27], [a, 1.14 + h, z + s * 0.27]], [0, 0, s]); k.add('glass', g);
}

Object.assign(hub, { CELL, FRONT, buildShell, buildInside });
})();
