// Hub section 02: shapes. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { atan2, ceil, Color, cos, Euler, floor, hypot, M4, max, min, mix, PI, Q4, sin, sqrt, V3 } = hub;
/* ============================================================================
   2. SHAPES
   A shape is plain arrays: p positions, n normals, u texture coordinates in
   metres, i triangles and, where one shape has several colors, c linear colors.
   Shapes are shared, so each size is made once.
   ========================================================================== */
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let R = rng(77); const rr = (a, b) => a + (b - a) * R(), pick = (a) => a[floor(R() * a.length)];
const own = (seed, f) => { const keep = R; R = rng(seed); const r = f(); R = keep; return r; }; // so what is built after it stays the same
const memo = (f) => { const m = new Map(); return (...a) => { const k = a.join(); let v = m.get(k); if (!v) m.set(k, v = f(...a)); return v; }; };
const shape = () => ({ p: [], n: [], u: [], i: [] });
function vert(s, p, n, u = 0, v = 0) { s.p.push(p[0], p[1], p[2]); s.n.push(n[0], n[1], n[2]); s.u.push(u, v); return s.p.length / 3 - 1; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function face(s, pts, n, uv) { // a flat convex polygon, wound to face along n
  if (dot(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), n) < 0) { pts = [...pts].reverse(); uv = uv && [...uv].reverse(); }
  const o = s.p.length / 3; pts.forEach((q, k) => vert(s, q, n, uv ? uv[k][0] : 0, uv ? uv[k][1] : 0));
  for (let k = 2; k < pts.length; k++) s.i.push(o, o + k - 1, o + k);
}
// f(a, b) gives a point for a, b in 0..1. Normals are measured, facing the side that `up` points to.
function sheet(s, nu, nv, f, uv, up) {
  const o = s.p.length / 3, e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu, b = j / nv, p = f(a, b); let n = unit(cross(sub(f(min(a + e, 1), b), f(max(a - e, 0), b)), sub(f(a, min(b + e, 1)), f(a, max(b - e, 0)))));
    if (dot(n, up) < 0) n = n.map((q) => -q);
    vert(s, p, n, ...(uv ? uv(a, b, p) : [a, b]));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = o + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1, P = (k) => s.p.slice(k * 3, k * 3 + 3);
    const flip = dot(cross(sub(P(b), P(a)), sub(P(c), P(a))), up) + dot(cross(sub(P(d), P(b)), sub(P(c), P(b))), up) < 0;
    flip ? s.i.push(a, c, b, b, c, d) : s.i.push(a, b, c, b, d, c);
  }
  return s;
}
// b cuts the edges back so they catch light; step splits faces, because baked light is stored at the corners.
const box = memo((w, h, d, b = 0, step = 0) => {
  const s = shape(), H = [w / 2, h / 2, d / 2];
  for (let a = 0; a < 3; a++) {
    const U = (a + 1) % 3, V = (a + 2) % 3, lu = H[U] - b, lv = H[V] - b, nu = step ? max(1, ceil(2 * lu / step)) : 1, nv = step ? max(1, ceil(2 * lv / step)) : 1;
    for (const g of [1, -1]) {
      const n = [0, 0, 0], o = s.p.length / 3; n[a] = g;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = [0, 0, 0]; q[a] = g * H[a]; q[U] = mix(-lu, lu, i / nu); q[V] = mix(-lv, lv, j / nv); lu >= lv ? vert(s, q, n, q[U], q[V]) : vert(s, q, n, q[V], q[U]); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = o + j * (nu + 1) + i, B = A + 1, C = A + nu + 1, D = C + 1; g > 0 ? s.i.push(A, B, D, A, D, C) : s.i.push(A, D, B, A, C, D); }
    }
  }
  if (b) for (let e = 0; e < 3; e++) {
    const a = (e + 1) % 3, c = (e + 2) % 3;
    for (const g of [1, -1]) for (const q of [1, -1]) {
      const n = [0, 0, 0]; n[a] = g * Math.SQRT1_2; n[c] = q * Math.SQRT1_2;
      const P = (t, f) => { const v = [0, 0, 0]; v[e] = t * (H[e] - b); v[a] = g * (H[a] - (f ? b : 0)); v[c] = q * (H[c] - (f ? 0 : b)); return v; };
      face(s, [P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)], n);
    }
  }
  if (b) for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) face(s, [[x * H[0], y * (H[1] - b), z * (H[2] - b)], [x * (H[0] - b), y * H[1], z * (H[2] - b)], [x * (H[0] - b), y * (H[1] - b), z * H[2]]], unit([x, y, z]));
  return s;
});
const from = (g) => ({ p: [...g.attributes.position.array], n: [...g.attributes.normal.array], u: [...g.attributes.uv.array], i: g.index ? [...g.index.array] : Array.from({ length: g.attributes.position.count }, (_, i) => i) });
const cyl = memo((top, bottom, h, seg = 12, rows = 1, open = false) => { const s = from(new THREE.CylinderGeometry(top, bottom, h, seg, rows, open)); for (let i = 0; i < s.u.length; i += 2) { s.u[i] *= PI * (top + bottom); s.u[i + 1] *= h; } return s; });
const ball = memo((r, a = 12, b = 8) => from(new THREE.SphereGeometry(r, a, b)));
const ring = memo((r, t, a = 24, b = 8, arc = PI * 2) => from(new THREE.TorusGeometry(r, t, b, a, arc)));
const lathe = (pts, seg = 16) => from(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), seg));
function prism(pts, depth) { // an outline in x, y pushed through z
  const s = shape(), P = pts.map((q) => new THREE.Vector2(q[0], q[1])); if (THREE.ShapeUtils.area(P) < 0) { P.reverse(); }
  for (const t of THREE.ShapeUtils.triangulateShape(P, [])) for (const g of [1, -1]) face(s, t.map((k) => [P[k].x, P[k].y, g * depth / 2]), [0, 0, g], t.map((k) => [P[k].x, P[k].y]));
  P.forEach((a, k) => { const b = P[(k + 1) % P.length], l = a.distanceTo(b); face(s, [[a.x, a.y, -depth / 2], [b.x, b.y, -depth / 2], [b.x, b.y, depth / 2], [a.x, a.y, depth / 2]], [(b.y - a.y) / l, -(b.x - a.x) / l, 0], [[0, 0], [l, 0], [l, depth], [0, depth]]); });
  return s;
}
const disc = memo((r, seg = 48, rows = 6) => sheet(shape(), seg, rows, (a, b) => { const q = max(b, 1e-4) * r; return [cos(a * PI * 2) * q, 0, sin(a * PI * 2) * q]; }, (a, b, p) => [p[0], p[2]], [0, 1, 0]));

const UP = new V3(0, 1, 0), ONE = new V3(1, 1, 1);
const _p = new V3(), _q = new Q4(), _s = new V3(), _e = new Euler(0, 0, 0, 'YXZ'), _m = new M4();
const solids = [], decks = []; // what the walk collides with and stands on
/* Collects parts by material, then merges them into one mesh per material. */
class Kit {
  constructor(name) { this.name = name; this.by = {}; this.at = new M4(); }
  put(mat, g, m, color = 0xffffff) { (this.by[mat] ??= []).push([g, new M4().multiplyMatrices(this.at, m), color]); }
  add(mat, g, x = 0, y = 0, z = 0, color, rx = 0, ry = 0, rz = 0, s) { this.put(mat, g, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), s ? _s.set(...s) : ONE), color); }
  bar(mat, a, b, w, h, color) { // a square beam from a to b, its height kept upright
    const X = new V3(...b).sub(_p.set(...a)), l = X.length(); X.divideScalar(l);
    const Z = new V3().crossVectors(X, UP); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize(); const Y = new V3().crossVectors(Z, X);
    this.put(mat, box(1, 1, 1), new M4().makeBasis(X.multiplyScalar(l), Y.multiplyScalar(h), Z.multiplyScalar(w)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color);
  }
  rod(mat, a, b, r, color, seg = 6) { const A = new V3(...a), d = new V3(...b).sub(A), l = d.length(); this.put(mat, cyl(1, 1, 1, seg), new M4().compose(A.addScaledVector(d, 0.5), new Q4().setFromUnitVectors(UP, d.clone().divideScalar(l)), new V3(r, l, r)), color); }
  within(x, y, z, ry, fn) { const keep = this.at; this.at = keep.clone().multiply(new M4().makeRotationY(ry).setPosition(x, y, z)); fn(); this.at = keep; }
  four(fn) { for (let i = 0; i < 4; i++) this.within(0, 0, 0, i * PI / 2, () => fn(i)); }
  // Takes over what the game's code put into B, its own collector. `look` names this page's material for each of the game's, with a color where the game's has its own picture.
  game(look, B) { for (const name in B.g) { const [mat, tint] = [look[name] ?? look.rest ?? name].flat(); for (const [{ attributes: a, index }, m, color] of B.g[name]) this.put(mat, { p: a.position.array, n: a.normal.array, u: a.uv.array, i: index.array }, m, tint ?? color); } }
  place(x, z, ry) { const e = this.at.elements, p = new V3(x, 0, z).applyMatrix4(this.at), a = atan2(-e[2], e[0]) + ry; return { x: p.x, z: p.z, c: cos(a), s: sin(a), y: e[13] }; }
  solid(x, z, hx, hz, y0 = 0, y1 = 3, ry = 0) { const o = this.place(x, z, ry); solids.push({ ...o, hx, hz, y0: o.y + y0, y1: o.y + y1 }); }
  post(x, z, r, y1 = 4) { const o = this.place(x, z, 0); solids.push({ ...o, r, y0: o.y, y1: o.y + y1 }); }
  deck(x, z, hx, hz, top) { const o = this.place(x, z, 0); decks.push({ ...o, hx, hz, top: o.y + top }); }
  build() {
    const group = new THREE.Group(), nm = new THREE.Matrix3(), v = new V3(), c = new Color(); group.name = this.name;
    for (const name in this.by) {
      const L = this.by[name], mat = hub.MAT[name]; let nv = 0, ni = 0; if (!mat) throw new Error(`no material ${name}`);
      for (const [g] of L) { nv += g.p.length / 3; ni += g.i.length; }
      const P = new Float32Array(nv * 3), N = new Int16Array(nv * 4), U = new Float32Array(nv * 2), C = new Uint8Array(nv * 4), I = new Uint32Array(ni); let o = 0, q = 0;
      for (const [g, m, color] of L) {
        nm.getNormalMatrix(m); c.set(color); const n = g.p.length / 3, flip = m.determinant() < 0;
        // Loose planks and beams each start somewhere else in the grain, or a row of them would repeat.
        const du = mat.userData.loose ? R() * 9 : 0, dv = mat.userData.loose ? R() * 9 : 0, C0 = sqrt(c.r) * 255, C1 = sqrt(c.g) * 255, C2 = sqrt(c.b) * 255;
        for (let i = 0; i < n; i++) {
          v.set(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]).applyMatrix4(m).toArray(P, (o + i) * 3);
          v.set(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]).applyMatrix3(nm).normalize(); N[(o + i) * 4] = v.x * 32767; N[(o + i) * 4 + 1] = v.y * 32767; N[(o + i) * 4 + 2] = v.z * 32767;
          U[(o + i) * 2] = g.u[i * 2] + du; U[(o + i) * 2 + 1] = g.u[i * 2 + 1] + dv; const k = (o + i) * 4; C[k] = C0; C[k + 1] = C1; C[k + 2] = C2; C[k + 3] = 255;
          if (g.c) for (let j = 0; j < 3; j++) C[k + j] = sqrt(g.c[i * 3 + j]) * 255;
        }
        for (let i = 0; i < g.i.length; i++) I[q + i] = o + g.i[flip ? (i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i) : i];
        o += n; q += g.i.length;
      }
      const G = new THREE.BufferGeometry();
      G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      G.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); G.setAttribute('aLit', new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true)); G.setIndex(new THREE.BufferAttribute(I, 1));
      const mesh = new THREE.Mesh(G, mat); mesh.name = `${this.name}.${name}`; mesh.castShadow = mesh.receiveShadow = true; if (mat.transparent || mat.userData.flat) mesh.castShadow = false;
      group.add(mesh);
    }
    this.by = {}; return group;
  }
}

Object.defineProperty(hub, 'R', { get: () => R, set: (v) => { R = v; }, enumerable: true });
Object.assign(hub, { shape, face, sheet, unit, sub, cross, vert, prism, box, lathe, cyl, ball, memo, Kit, pick, ring, own, rr, disc, rng, _p, _q, _e, _s, UP, decks, solids });
})();
