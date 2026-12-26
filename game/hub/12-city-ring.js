// Hub section 12: city ring. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, atan2, ceil, clamp, Color, cos, floor, hypot, PI, round, sin, ball, box, cyl, face, Kit, pick, rng, rr, shape, sheet, unit, canvasTex, cv, panel, REPEAT, Sheet, TEX, MAT, U, landY, RINGS } = hub;
/* ============================================================================
   12. CITY RING
   Around the hub lie blossom trees, then this ring: the park's old houses and
   pagodas on a terrace, and skyscrapers with neon signs behind them. Nobody can
   walk there, so all of it is made to be seen from 75 metres and more.
   ========================================================================== */
class FarKit extends Kit { add(mat, ...rest) { super.add({ facade: 'facade', lamp: 'lamp', neon: 'neon' }[mat] ?? 'far', ...rest); } }
const FAR_LOOK = { tile: 'farTile', glow: ['lamp', 0xb0946c], rest: 'far' }, FAR_LANTERN = ball(0.42, 5, 3);
function park(k, make) { // one of the park's buildings, by game/world/architecture.js, with its lanterns
  const B = new Build(true); make(B); k.game(FAR_LOOK, B); for (const [x, y, z, s] of lanterns.splice(0)) k.add('lamp', FAR_LANTERN, x, y - 0.5 * s, z, 0xd8321a, 0, 0, 0, [s, s, s]);
}
// The park's neon signs, with thicker tubes and larger letters: they are read from 90 metres and more.
const FAR_NEON = { blur: 0.5, core: 86, border: 13, letter: 14, petal: 9, size: 190, room: 640, top: 110, foot: 200, halo: 0 };
const neonSheet = new Sheet(2048, 516);
const NEON_CELL = NEON.map((sign) => neonSheet.cell(160, 512, (q) => { // drawn at half size
  q.translate(16, 0); q.scale(0.5, 0.5); q.fillStyle = '#140c12'; q.fillRect(-32, 0, 320, 1024); neonArt(q, sign, FAR_NEON);
})).map((c) => { const e = (c.u1 - c.u0) * 0.1; return { ...c, u0: c.u0 + e, u1: c.u1 - e }; });
const glowOf = (hue) => new Color().setHSL(hue / 360, 1, 0.46);
function neonSign(k, x, y, z, n, h) { k.add('paint', box(h * 0.26, h * 1.02, 0.4), x, y, z, 0x1a1216); for (const s of [1, -1]) k.add('neon', panel(h * 0.25, h, NEON_CELL[n]), x, y, z + s * 0.4, 0xffffff, 0, s > 0 ? 0 : PI); } // the lettering stands off its box: from 150 metres in the walk, depth is only good to a few centimetres
/* Skyscrapers. One picture holds 16 window bays by 16 floors, glass fronts in its left half and plain walls in its
   right; it repeats up the height, and one side of a tower never spans more than the 8 bays of its half. */
const BAY = 3.6, FLOOR = 3.5;
const facadeTex = (() => {
  const N = 1024, C = N / 16, [c, x] = cv(N, N), keep = hub.R; hub.R = rng(8);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const X = i * C, Y = j * C, glass = i < 8, on = hub.R() < (glass ? 0.2 : 0.34), dark = rr(16, 30);
    x.fillStyle = glass ? '#8f979c' : '#c9c4ba'; x.fillRect(X, Y, C, C); x.fillStyle = on ? pick(['#ffdc9a', '#ffcf80', '#ffe9c2', '#ffc06a']) : `rgb(${dark}, ${dark + 9}, ${dark + 20})`; glass ? x.fillRect(X + 2, Y + 4, C - 4, C - 14) : x.fillRect(X + 11, Y + 12, C - 22, C - 27);
    x.fillStyle = glass ? '#5d666e' : '#8d877c'; glass ? x.fillRect(X + C / 2 - 1, Y + 4, 2, C - 14) : (x.fillRect(X + C / 2 - 1.5, Y + 12, 3, C - 27), x.fillRect(X + 7, Y + C - 14, C - 14, 4)); }
  hub.R = keep; return canvasTex(c, REPEAT);
})();
Object.assign(MAT, (() => {
  const far = (o, key, frag = '') => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); // lit by the sun and one sky gradient, without shadows or the light bake
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= vColor.rgb; vUp = normal.y * 0.5 + 0.5;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkyUp, uSkyDown; varying float vUp;').replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`).replace('#include <lights_fragment_maps>', 'irradiance += mix(uSkyDown, uSkyUp, vUp) * 0.8;'); }; m.customProgramCacheKey = () => 'far' + key; return m; };
  return { far: far({}, ''), farTile: far({ map: TEX.roof.map, color: 0xb9c0cc, side: THREE.DoubleSide }, 'tile'),
    facade: far({ map: facadeTex }, 'facade', 'float on = smoothstep(0.72, 0.95, sampledDiffuseColor.r); diffuseColor.rgb = mix(diffuseColor.rgb, sampledDiffuseColor.rgb, on); totalEmissiveRadiance += sampledDiffuseColor.rgb * on * vec3(1.1, 0.85, 0.6);'),
    neon: new THREE.MeshBasicMaterial({ map: canvasTex(neonSheet.c), color: new Color().setScalar(1.5) }) };
})());
function storeys(k, outline, y0, floors, glass, tint) { // a tower's sides, whole bays wide, over an outline that runs counter-clockwise from above
  const s = shape(), h = floors * FLOOR, v = floor(hub.R() * 16) / 16, top = [];
  outline.forEach((a, i) => { const b = outline[(i + 1) % outline.length], n = clamp(round(hypot(b[0] - a[0], b[1] - a[1]) / BAY), 1, 8), u = ((glass ? 0 : 8) + floor(hub.R() * (9 - n))) / 16, N = unit([-(b[1] - a[1]), 0, b[0] - a[0]]), f = N[0] * a[0] + N[2] * a[1] < 0 ? -1 : 1; top.push([a[0], h, a[1]]);
    face(s, [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], N.map((q) => q * f), [[u, v], [u + n / 16, v], [u + n / 16, v + floors / 16], [u, v + floors / 16]]); });
  k.add('facade', s, 0, y0, 0, tint); const lid = shape(); face(lid, top, [0, 1, 0]); k.add('far', lid, 0, y0, 0, 0x6f6b68); return y0 + h;
}
const band = (k, outline, y, t, color) => outline.forEach((a, i) => { const b = outline[(i + 1) % outline.length]; k.add('lamp', box(hypot(b[0] - a[0], b[1] - a[1]) + t, t, t), (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, color, 0, atan2(-(b[1] - a[1]), b[0] - a[0])); });
const TOWERS = { // each stands on y = 0 with its sign toward +z; w and d in bays, h in floors
  slab(k, w, d, h, tint, sign) { // corner tubes and a set-back top
    const O = rect(w * BAY, d * BAY), c = glowOf(NEON[sign][2]), c2 = glowOf(NEON[sign][3]); storeys(k, rect(w * BAY + 5, d * BAY + 5), 0, 2, true, 0xb9a892); let y = storeys(k, O, 2 * FLOOR, h, w % 2 > 0, tint);
    for (const [x, z] of O) k.add('lamp', box(0.5, h * FLOOR, 0.5), x, 2 * FLOOR + h * FLOOR / 2, z, c2); band(k, O, y + 0.3, 0.6, c); y = storeys(k, rect((w - 2) * BAY, (d - 1) * BAY), y, 2, true, tint); mast(k, y, 9); neonSign(k, 0, y - 15 - h * 0.6, d * BAY / 2 + 0.4, sign, 20 + h * 0.3);
  },
  steps(k, w, d, h, tint, sign) { // sets back as it climbs, with a lit ledge at every step
    const c = glowOf(NEON[sign][2]); let y = 0, W = w * BAY, D = d * BAY; for (let i = 0; i < 4; i++) { const O = rect(W, D); y = storeys(k, O, y, ceil(h * [0.4, 0.28, 0.2, 0.12][i]), true, tint); k.add('far', box(W + 1.6, 0.8, D + 1.6), 0, y, 0, 0xb7aea2); band(k, rect(W + 1.7, D + 1.7), y + 0.1, 0.5, c); if (!i) neonSign(k, 0, y - 13, D / 2 + 0.4, sign, 21); W *= 0.78; D *= 0.78; }
    mast(k, y, 16);
  },
  round(k, w, d, h, tint, sign) { // rings of light round a drum
    const O = poly(12, w * 1.9), c = glowOf(NEON[sign][2]), c2 = glowOf(NEON[sign][3]); storeys(k, poly(12, w * 1.9 + 2.5), 0, 2, true, 0xb9a892); const y = storeys(k, O, 2 * FLOOR, h, true, tint); for (let i = 1; i <= 5; i++) band(k, poly(12, w * 1.9 + 0.25), 2 * FLOOR + h * FLOOR * i / 5, 0.5, i % 2 ? c : c2);
    k.add('far', cyl(w * 0.9, w * 1.5, 4, 12), 0, y + 2, 0, tint); mast(k, y + 4, 12); neonSign(k, 0, y - 16, w * 1.9 + 0.2, sign, 22);
  },
  crowned(k, w, d, h, tint, sign) { // the park's curved roof on top
    const O = rect(w * BAY, d * BAY), c = glowOf(NEON[sign][3]); let y = storeys(k, O, 0, h, false, tint); band(k, O, y + 0.3, 0.6, c); const I = rect((w - 1) * BAY, (d - 1) * BAY); park(k, (B) => roof(B, rect(w * BAY + 4.6, d * BAY + 4.6), I, y + 0.6, 2.6, { lift: 1.3 })); y = storeys(k, I, y + 2.6, 2, true, 0xd8b48c); const r = (w - d) * BAY / 2 + 2;
    park(k, (B) => roof(B, rect((w - 1) * BAY + 4.2, (d - 1) * BAY + 4.2), [[-r, 0.01], [r, 0.01], [r, -0.01], [-r, -0.01]], y, 6.4, { lift: 1.5, ridge: 1 })); neonSign(k, 0, y - 24, d * BAY / 2 + 0.4, sign, 22);
  },
};
function mast(k, y, h) { k.rod('paint', [0, y, 0], [0, y + h, 0], 0.28, 0x8f8a88, 4); k.add('lamp', ball(0.7, 6, 4), 0, y + h, 0, 0xff2a1a); }
function buildCity() {
  const keep = hub.R; hub.R = rng(2026); // six slices, so those behind you are not drawn
  const land = new FarKit('cityLand'), slices = Array.from({ length: 6 }, (_, i) => new FarKit(`city${i}`)), north = -PI / 2, sunAt = atan2(hub.SUN.dir.z, hub.SUN.dir.x), off = (a, b) => abs(((a - b) % (2 * PI) + 3 * PI) % (2 * PI) - PI);
  const stand = (a, r, fn) => { const k = slices[floor(((a / (2 * PI)) % 1 + 1) % 1 * 6)]; k.within(RINGS.x + cos(a) * r, landY(r), RINGS.z + sin(a) * r, atan2(-cos(a), -sin(a)), () => fn(k)); };
  const ringOf = (r0, r1, n, lift, color) => land.add('far', sheet(shape(), 96, n, (a, b) => { const r = r0 * (r1 / r0) ** b; return [RINGS.x + cos(a * 2 * PI) * r, landY(r) + lift, RINGS.z + sin(a * 2 * PI) * r]; }, null, [0, 1, 0]), 0, 0, 0, color);
  ringOf(60, 81, 7, 0, 0x4f6a34); ringOf(81, 800, 12, 0, 0x7c8389); ringOf(81, 86.5, 1, 0.05, 0xb9b0a2); ringOf(103, 111, 1, 0.05, 0x55535a); ringOf(106.8, 107.2, 1, 0.08, 0xe8dcc0); // hillside, city ground, walk before the houses, street behind them
  for (let i = 0; i < 12; i++) land.within(RINGS.x, landY(200) + 0.04, RINGS.z, (i + 0.5) / 12 * 2 * PI, () => { land.add('far', box(330, 0.02, 7), 275, 0, 0, 0x55535a); land.add('far', box(330, 0.02, 0.3), 275, 0.03, 0, 0xe8dcc0); });
  const N = 30; for (let i = 0; i < N; i++) { const a = north + i / N * 2 * PI, big = i === 4 || i === N - 4, r = RINGS.houses + (big ? 6 : rr(-1.5, 2.5));
    stand(a, r, (k) => { if (!i) return park(k, (B) => hall(B, { w: 17, d: 9.5, floors: 2, fh: 4 })); if (big) return park(k, (B) => pagoda(B, {})); if (i % 6 === 2) return park(k, (B) => pagoda(B, { n: 6, r: 3, floors: 3, fh: 3.2 })); if (i % 10 === 5) return park(k, (B) => pavilion(B, { n: 6, r: 3.6, tiers: 2 }));
      park(k, (B) => hall(B, { w: 10.4, d: 6.4, floors: 2, fh: 3.3, plat: 0.3 })); neonSign(k, (i % 2 ? 1 : -1) * 7.6, 5.6, 4.4, i % NEON.length, 6.4); }); }
  const tints = [0xa9bccb, 0xd6c2a4, 0xc4a9a4, 0x9fb5b0, 0xb6b0c6, 0xcfc7ba], kinds = ['slab', 'steps', 'crowned', 'round', 'slab', 'crowned'];
  RINGS.towers.forEach((r0, row) => { const n = row ? 17 : 19; for (let i = 0; i < n; i++) { const a = north + (i + (row ? 0 : 0.5) + rr(-0.12, 0.12)) / n * 2 * PI, near = off(a, sunAt); if (row && near < 0.3) continue; // the sun shines in between low ones
      const h = near < 0.42 ? floor(rr(7, 9)) : floor(row ? rr(18, 27) : rr(10, 17)), j = i + row * 2; stand(a, r0 + rr(-6, 8), (k) => TOWERS[kinds[j % 6]](k, floor(rr(5, 7.5)), floor(rr(4, 5.5)), h, tints[(i * 5 + row) % 6], (i * 7 + row * 4) % NEON.length)); } });
  hub.R = keep; const group = new THREE.Group(); for (const k of [land, ...slices]) group.add(k.build()); group.traverse((o) => { o.castShadow = o.receiveShadow = false; }); return group;
}

Object.assign(hub, { buildCity });
})();
