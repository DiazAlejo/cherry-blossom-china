// Hub section 05: shared building parts. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, atan2, ceil, cos, hypot, max, min, mix, PI, round, sin, V3, BRONZE, DEEP, DWOOD, INK, STONE, STONE2, TILE, WHITE, ball, box, cross, cyl, face, lathe, prism, shape, sheet, sub, unit, vert } = hub;
/* ============================================================================
   5. SHARED BUILDING PARTS
   ========================================================================== */
const CAP_SIDES = 8, CAP_RADIUS = 0.083;
const PITCH = 0.27; // one row of round roof tiles to the next
/* One slope of a tiled roof. Local frame: x along the eave, z outward. With a
   shorter top than eave it is one side of a hipped roof; its corners rise. */
function slope(k, { eave, top, out, inn, y, h, lift = 0, rows = 8, side = 5, tint = TILE }) {
  const at = (x, t, up = 0) => [x, y + h * (0.42 * t + 0.58 * t * t) + lift * (abs(x) / eave) ** 4 * (1 - t) ** 1.5 + up, mix(out, inn, t)], half = (t) => mix(eave, top, t), run = hypot(out - inn, h);
  k.add('roof', sheet(shape(), max(2, ceil(eave * 1.4)), rows, (a, t) => at((a * 2 - 1) * half(t), t), (a, t, p) => [p[0] / PITCH, t * run / 0.3], [0, 1, 0.4]), 0, 0, 0, tint);
  const n = round(2 * eave / PITCH), s = shape(), caps = shape(), r = 0.068;
  for (let i = 0; i <= n; i++) {
    const x = (i - n / 2) * PITCH, end = top < eave ? min(1, (eave - abs(x)) / (eave - top)) : 1; if (end < 0.04 || abs(x) > eave) continue;
    const m = max(1, ceil(rows * end)), o = s.p.length / 3;
    for (let j = 0; j <= m; j++) {
      const t = end * j / m, c = at(x, t), d = unit(sub(at(x, min(t + 0.01, 1)), at(x, max(t - 0.01, 0)))), N = unit(cross(d, [1, 0, 0])).map((q) => (cross(d, [1, 0, 0])[1] < 0 ? -q : q));
      for (let a = 0; a <= side; a++) { const w = PI * a / side, X = cos(w), Y = sin(w), q = [X, N[1] * Y, N[2] * Y]; vert(s, [c[0] + X * r, c[1] + N[1] * Y * r, c[2] + N[2] * Y * r], q, 0.5, t * run / 0.3 + 0.35); }
    }
    for (let j = 0; j < m; j++) for (let a = 0; a < side; a++) { const A = o + j * (side + 1) + a, B = A + side + 1; s.i.push(A, B, A + 1, A + 1, B, B + 1); }
    const e = at(x, 0, 0.01); e[2] += 0.035; face(caps, Array.from({ length: CAP_SIDES }, (_, q) => [e[0] + cos(q * 2 * PI / CAP_SIDES) * CAP_RADIUS, e[1] + sin(q * 2 * PI / CAP_SIDES) * CAP_RADIUS, e[2]]), [0, 0, 1]);
  }
  k.add('roof', s, 0, 0, 0, tint);
  // Only the lowest temple tier is close enough to a walker for the rim to read.
  const replaceCaps = hub.highSurfaces && k.name === 'temple' && y < 7;
  k.add(replaceCaps ? 'capBake' : 'stone', caps, 0, 0, 0, 0x8d939c);
  const seg = max(2, ceil(eave * 1.2)); for (let i = 0; i < seg; i++) { const a = at(mix(-eave, eave, i / seg), 0, -0.05), b = at(mix(-eave, eave, (i + 1) / seg), 0, -0.05); k.bar('stone', a, b, 0.09, 0.075, 0x70757e); }
  return at;
}
function finishRoofCaps(temple) {
  const baked = temple.getObjectByName('temple.capBake');
  if (!baked) return;
  const { position, normal, aLit, color } = baked.geometry.attributes;
  const profile = [[0, -0.035], [CAP_RADIUS, -0.035], [CAP_RADIUS, -0.006], [0.069, 0.013], [0.055, 0.013], [0.049, 0.004], [0, 0.004]];
  const geometry = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 12).rotateX(PI / 2);
  const colors = new Uint8Array(4 * geometry.attributes.position.count);
  for (let i = 0; i < colors.length; i += 4) colors.set(color.array.subarray(0, 4), i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4, true));
  const count = position.count / CAP_SIDES, light = new Uint8Array(count * 4);
  const caps = new THREE.InstancedMesh(geometry, baked.material, count);
  const m = new THREE.Matrix4(), p = new V3(), q = new V3();
  for (let i = 0; i < count; i++) {
    const j = i * CAP_SIDES;
    p.fromBufferAttribute(position, j).add(q.fromBufferAttribute(position, j + CAP_SIDES / 2)).multiplyScalar(0.5);
    caps.setMatrixAt(i, m.makeRotationY(atan2(normal.getX(j), normal.getZ(j))).setPosition(p));
    // The face is a few centimetres across; take its baked light with it when it becomes an instance.
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let v = 0; v < CAP_SIDES; v++) sum += aLit.array[(j + v) * 4 + c] ** 2;
      light[i * 4 + c] = round(Math.sqrt(sum / CAP_SIDES));
    }
  }
  geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(light, 4, true));
  caps.name = 'temple.roofCaps'; caps.castShadow = caps.receiveShadow = true;
  temple.remove(baked); baked.geometry.dispose(); temple.add(caps);
}
// A stepped ridge of flat tiles with a round tile on top, along a list of points.
function ridge(k, pts, w, h) {
  for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], up = (p, d) => [p[0], p[1] + d, p[2]];
    k.bar('stone', up(a, h * 0.25), up(b, h * 0.25), w, h * 0.5, 0x5f646c); k.bar('stone', up(a, h * 0.62), up(b, h * 0.62), w * 0.78, h * 0.26, 0x747a83); k.rod('stone', up(a, h * 0.84), up(b, h * 0.84), w * 0.3, 0x6a7079, 8); }
}
const ENDTILE = prism([[-0.27, 0], [0.27, 0], [0.33, 0.07], [0.27, 0.16], [0.25, 0.34], [0.15, 0.48], [0.07, 0.52], [0.06, 0.62], [-0.06, 0.62], [-0.07, 0.52], [-0.15, 0.48], [-0.25, 0.34], [-0.27, 0.16], [-0.33, 0.07]], 0.11);
// A straight two-sided roof along x: used on walls, the gate and the range.
function gable(k, { len, half, y, h, rows = 3, ends = true, ridgeW = 0.24, ridgeH = 0.3, boards = DWOOD }) {
  for (const f of [0, PI]) k.within(0, 0, 0, f, () => slope(k, { eave: len / 2, top: len / 2, out: half, inn: 0, y, h, rows, side: 3 }));
  ridge(k, [[-len / 2, y + h - 0.03, 0], [len / 2, y + h - 0.03, 0]], ridgeW, ridgeH);
  if (ends) for (const s of [-1, 1]) {
    k.add('stone', ENDTILE, s * (len / 2 + 0.05), y + h, 0, 0x5f646c, 0, PI / 2, 0, [ridgeW * 2.2, ridgeW * 2.8, 1]);
    for (const f of [-1, 1]) for (let j = 0; j < rows; j++) { const P = (t) => [s * (len / 2 - 0.02), y + h * (0.42 * t + 0.58 * t * t) - 0.1, f * mix(half, 0, t)]; k.bar('wood', P(j / rows), P((j + 1) / rows), 0.07, 0.2, boards); }
  }
}
// White plaster boundary wall with a tiled cap, from one corner to the next.
function wall(k, x0, z0, x1, z1, h = 2.5) {
  const L = hypot(x1 - x0, z1 - z0);
  k.within((x0 + x1) / 2, 0, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), () => {
    k.add('plaster', box(L - 0.06, h - 0.4, 0.34, 0, 0.7), 0, 0.4 + (h - 0.4) / 2, 0, WHITE); k.add('stone', box(L, 0.42, 0.5, 0.03, 1.2), 0, 0.21, 0, STONE2);
    for (let i = 0, n = max(1, round(L / 2.9)); i <= n; i++) k.add('wood', box(0.16, h - 0.42, 0.42), mix(-L / 2 + 0.08, L / 2 - 0.08, i / n), 0.42 + (h - 0.42) / 2, 0, DWOOD);
    k.add('wood', box(L, 0.16, 0.44, 0, 1.5), 0, h - 0.04, 0, DWOOD); gable(k, { len: L + 0.1, half: 0.62, y: h + 0.08, h: 0.36, rows: 1, ends: false, ridgeW: 0.2, ridgeH: 0.2 }); k.solid(0, 0, L / 2, 0.25, 0, h + 1);
  });
}
function paperLantern(k, x, y, z, s = 1, color = 0xff4a26) { // hangs from y
  const prof = Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * PI; return [0.15 + 0.25 * max(0, cos(a)) ** 0.7, -0.98 + i / 8 * 0.78]; });
  k.add('paper', LANTERN ??= lathe(prof, 18), x, y, z, color, 0, 0, 0, [s, s, s]); for (const Y of [-0.18, -0.99]) k.add('paint', cyl(0.17, 0.17, 0.07, 14), x, y + Y * s, z, INK, 0, 0, 0, [s, s, s]);
  k.rod('bronze', [x, y, z], [x, y - 0.16 * s, z], 0.012, BRONZE, 5); k.add('paint', cyl(0.02, 0.05, 0.3, 8), x, y - 1.17 * s, z, DEEP, 0, 0, 0, [s, s, s]); lampAt(k, x, y - 0.6 * s, z, [1.0, 0.42, 0.18], 1.6 * s).paper = true;
}
let LANTERN; const lamps = []; // { at, color, power, down }, in world space, read by the light bake
function lampAt(k, x, y, z, color, power, down = false) { const lamp = { at: new V3(x, y, z).applyMatrix4(k.at), color, power, down }; lamps.push(lamp); return lamp; }
function stoneLantern(k, x, z, s = 1) {
  k.within(x, 0, z, 0, () => { const S = [s, s, s], add = (g, y, c = STONE, m = 'stone', ry = 0) => k.add(m, g, 0, y * s, 0, c, 0, ry, 0, S);
    add(cyl(0.34, 0.4, 0.18, 6), 0.09); add(cyl(0.13, 0.17, 0.92, 12), 0.62); add(cyl(0.34, 0.2, 0.16, 6), 1.14); add(box(0.32, 0.32, 0.32), 1.38, 0xffb45e, 'lamp');
    for (const a of [0, 1, 2, 3]) k.add('stone', box(0.08, 0.34, 0.08), (a & 1 ? 1 : -1) * 0.17 * s, 1.38 * s, (a & 2 ? 1 : -1) * 0.17 * s, STONE, 0, 0, 0, S);
    add(cyl(0.12, 0.5, 0.26, 6), 1.68, STONE2); add(ball(0.11, 10, 8), 1.86, STONE2); k.post(0, 0, 0.36 * s, 2); });
}

Object.assign(hub, { PITCH, slope, finishRoofCaps, ridge, ENDTILE, paperLantern, gable, lampAt, wall, stoneLantern, lamps });
})();
