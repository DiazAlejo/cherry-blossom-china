// Hub section 11: trees. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, clamp, Color, cos, floor, hypot, M4, max, min, mix, PI, sin, sqrt, _e, _p, _q, _s, cross, pick, rng, rr, shape, sub, unit, vert, canvasTex, cv, U, V3, UP, landY, RINGS, TREES } = hub;
/* ============================================================================
   11. TREES
   Branches grown once per variant, blossoms on small cards. All trees of one
   variant are drawn together.
   ========================================================================== */
function leafTextures(kind) {
  const N = 512, [c, x] = cv(N, N), [m, y] = cv(N, N), tones = kind === 'woods' ? ['#2c4420', '#3b5728', '#4e6a33', '#67803d', '#84944b'] : kind === 'cherry' ? ['#d9688f', '#ea8fae', '#f3adc2', '#f9c8d6', '#ffe3ea'] : ['#7d1512', '#a51f18', '#c42e1c', '#d94522', '#e9632e'];
  x.fillStyle = tones[1]; x.fillRect(0, 0, N, N); y.fillStyle = '#000'; y.fillRect(0, 0, N, N);
  const leaf = (q, r, fill) => { q.fillStyle = fill; q.beginPath(); if (kind === 'cherry') for (let i = 0; i < 5; i++) { const a = i * PI * 0.4; q.moveTo(cos(a) * r * 0.55 + r * 0.42, sin(a) * r * 0.55); q.arc(cos(a) * r * 0.55, sin(a) * r * 0.55, r * 0.42, 0, PI * 2); } else for (let i = 0; i <= 14; i++) { const a = i / 14 * PI * 2, t = i % 2 ? 0.34 : [1, 0.86, 0.74, 0.42, 0.42, 0.74, 0.86, 1][i / 2]; q[i ? 'lineTo' : 'moveTo'](cos(a) * r * t, sin(a) * r * t); } q.fill(); };
  for (let i = 0; i < 330; i++) {
    const a = hub.R() * PI * 2, d = hub.R() ** 0.62 * N * 0.43 * (0.78 + 0.22 * sin(a * 5 + 1)), X = N / 2 + cos(a) * d, Y = N / 2 + sin(a) * d, r = kind === 'cherry' ? rr(13, 21) : rr(17, 29), rot = hub.R() * 6.28, tone = tones[min(4, floor(i / 330 * 3 + hub.R() * 2.4))];
    for (const [q, f] of [[x, tone], [y, '#fff']]) { q.save(); q.translate(X, Y); q.rotate(rot); leaf(q, r, f); if (q === x && kind === 'cherry') { q.fillStyle = '#d0577c'; q.beginPath(); q.arc(0, 0, r * 0.2, 0, PI * 2); q.fill(); } q.restore(); }
  }
  const a = new THREE.CanvasTexture(m); a.anisotropy = 4; return { map: canvasTex(c, { anisotropy: 4 }), alphaMap: a };
}
// Leaves and bark take their sky light from one gradient; color.a holds how deep in the crown a point sits.
function leafy(mat, key, thin) {
  mat.vertexColors = true; mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN; varying float vDeep;').replace('#include <color_vertex>', '#include <color_vertex>\nvDeep = color.r; vColor.rgb = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = instanceColor.rgb;\n#endif').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkyUp, uSkyDown, uSunC, uSunD; varying vec3 vN; varying float vDeep;')
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n#ifdef USE_ALPHAMAP\ndiffuseColor.a *= smoothstep(0.06, 0.34, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))));\n#endif') // a card seen edge-on would smear into a streak
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_maps>', `vec3 wn = normalize(vN); irradiance += mix(uSkyDown, uSkyUp, wn.y * 0.5 + 0.5) * vDeep + uSunC * ${thin.toFixed(2)} * (0.35 + 0.65 * max(dot(-wn, uSunD), 0.0)) * vDeep;`);
  }; mat.customProgramCacheKey = () => key; return mat;
}
function limb(wood, a, b, r0, r1, seg, start, end, capped = false) {
  const o = wood.p.length / 3, d = unit(sub(b, a));
  for (const [p, r, axis] of [[a, r0, start ?? d], [b, r1, end ?? d]]) {
    const X = unit(cross(axis, abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), Z = cross(axis, X);
    for (let i = 0; i <= seg; i++) {
      const w = i / seg * PI * 2, n = [0, 1, 2].map((q) => X[q] * cos(w) + Z[q] * sin(w));
      vert(wood, p.map((v, q) => v + n[q] * r), n);
    }
  }
  for (let i = 0; i < seg; i++) {
    const A = o + i, B = A + seg + 1;
    wood.i.push(A, A + 1, B, A + 1, B + 1, B);
  }
  if (capped) for (let i = 1, B = o + seg + 1; i < seg - 1; i++) {
    wood.i.push(o, o + i + 1, o + i, B, B + i, B + i + 1);
  }
}
function treeGeometry(s, shade) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(shade.flatMap((v) => [v, v, v]), 3)); g.setIndex(s.i); return g; }
function growTree(kind, seed) {
  const keep = hub.R; hub.R = rng(seed); const wood = shape(), leaves = shape(), deep = [], tips = [], cherry = kind === 'cherry', big = kind === 'woods';
  const grow = (p, dir, len, r, level) => { // each limb bends, then splits
    let d = dir, q = p; for (let i = 0; i < (level ? 2 : 1); i++) { d = unit([d[0] + rr(-0.2, 0.2), d[1] + rr(-0.06, cherry ? 0.16 : 0.22), d[2] + rr(-0.2, 0.2)]); const n = q.map((v, j) => v + d[j] * len / 2), r1 = r * (i ? 0.62 : 0.8); limb(wood, q, n, r * (i ? 0.8 : 1), r1, [3, 4, 6, 8][level], undefined, undefined, kind === 'maple'); q = n; } if (level < 2) tips.push([q, level]);
    if (level) for (let i = 0, n = level > 2 ? 5 : 3, a0 = hub.R() * 6.28; i < n; i++) { const a = a0 + i / n * PI * 2 + rr(-0.35, 0.35), out = level > 2 ? rr(0.8, 1.15) : rr(0.55, 0.9), X = unit(cross(d, [0.31, 0.2, 0.93])), Z = cross(d, X); grow(q, unit(d.map((v, j) => v * 0.75 + (X[j] * cos(a) + Z[j] * sin(a)) * out)), len * rr(0.6, 0.8), r * 0.56, level - 1); }
  };
  grow([0, -0.1, 0], [0.05, 1, 0.03], 1.75, 0.2, 3);
  const mid = [0, 1, 2].map((j) => tips.reduce((s, t) => s + t[0][j], 0) / tips.length); mid[1] -= 0.7; const far = max(...tips.map((t) => hypot(...sub(t[0], mid)))) + 0.4;
  for (const [t, level] of tips) for (let i = 0, n = big ? 1 : level ? 2 : 3; i < n; i++) {
    const c = t.map((v, j) => v + rr(-0.42, 0.42) * (j === 1 ? 0.7 : 1)), s = rr(0.55, 0.85) * (big ? 1.7 : 1), a = unit([rr(-1, 1), rr(-0.5, 0.5), rr(-1, 1)]), b = unit(cross(a, [rr(-1, 1), 1, rr(-1, 1)])), o = leaves.p.length / 3, turn = hub.R() < 0.5;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.map((v, j) => v + (a[j] * x + b[j] * y) * s), n = unit(sub(p, mid)); vert(leaves, p, unit([n[0], n[1] + 0.25, n[2]]), turn ? (x + 1) / 2 : (1 - x) / 2, (y + 1) / 2); deep.push(clamp(0.3 + 0.75 * (hypot(...sub(p, mid)) / far) ** 1.5 * (0.75 + 0.25 * n[1]), 0.25, 1)); } leaves.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  hub.R = keep;
  return { wood: treeGeometry(wood, wood.p.flatMap((v, i) => (i % 3 === 1 ? [clamp(1 - v * 0.13, 0.45, 0.9)] : []))), leaves: treeGeometry(leaves, deep) };
}
// A courtyard cherry in the tree's own space: limbs reach out to each bough, then twigs grow toward points scattered in it.
const BOUGHS = [[1.85, 3.08, 0.55], [0.6, 3.16, 1.95], [-1.3, 3.06, 1.55], [-2.05, 3.2, -0.25], [-0.9, 3.08, -1.85], [1.15, 3.22, -1.55], [0.85, 3.84, 0.45], [-0.85, 3.9, 0.5], [-0.05, 3.88, -0.85], [0.05, 4.2, 0.1]];
function cherryCrown(seed) {
  const random = rng(seed), points = [], sprays = [], wood = shape(), deep = [], delta = new V3(), axis = new V3();
  const nodes = [[0, -0.1, 0, -1], [0.07, 0.5, -0.04, 0], [-0.03, 1.02, 0.02, 1], [0.05, 1.46, -0.02, 2]].map(([x, y, z, parent]) => ({ p: new V3(x, y, z), parent, mass: 1 })), TRUNK = nodes.length;
  for (const [i, [x, y, z]] of BOUGHS.entries()) {
    let parent = TRUNK - 1 - i % 2;
    const from = nodes[parent].p, low = i < 6, bend = (random() - 0.5) * 0.5;
    for (const t of [0.26, 0.5, 0.74]) {
      const lift = low ? t ** 1.35 : t, side = sin(t * PI) * bend;
      nodes.push({ p: new V3(mix(from.x, x, t) - z * side * 0.4, mix(from.y, y - 0.3, lift), mix(from.z, z, t) + x * side * 0.4), parent, mass: 1 });
      parent = nodes.length - 1;
    }
    for (let j = 0; j < 84; j++) {
      const a = random() * PI * 2, dy = random() * 2 - 1, r = random() ** 0.4, flat = sqrt(1 - dy * dy) * r;
      points.push({ p: new V3(x + cos(a) * flat * 1.04, y + dy * r * 0.68, z + sin(a) * flat * 1.04), near: -1, gap: 1.1 ** 2 });
    }
  }
  const limit = 700;
  // Keep the trunk clear: only the limbs and their twigs chase points.
  for (let step = 0, fresh = TRUNK; step < 32 && points.length && nodes.length < limit; step++) {
    const directions = new Map();
    for (let i = points.length - 1; i >= 0; i--) {
      const point = points[i];
      for (let j = fresh; j < nodes.length; j++) {
        const gap = point.p.distanceToSquared(nodes[j].p);
        if (gap < point.gap) { point.near = j; point.gap = gap; }
      }
      if (point.near < 0) continue;
      if (point.gap < 0.2 ** 2) { points.splice(i, 1); continue; }
      if (!directions.has(point.near)) directions.set(point.near, new V3(0, 0.17, 0));
      directions.get(point.near).add(delta.subVectors(point.p, nodes[point.near].p).normalize());
    }
    fresh = nodes.length;
    for (const [parent, dir] of directions) {
      const p = nodes[parent].p.clone().addScaledVector(dir.normalize(), 0.198 + 0.055 * random());
      if (!nodes.some((n) => n.p.distanceToSquared(p) < 0.115 ** 2)) nodes.push({ p, parent, mass: 1 });
      if (nodes.length === limit) break;
    }
    if (nodes.length === fresh) break;
  }
  for (let i = nodes.length - 1; i > 0; i--) {
    const node = nodes[i], parent = nodes[node.parent];
    parent.mass += node.mass;
    if (!parent.main || parent.main.mass < node.mass) parent.main = node;
  }
  const radius = (mass) => min(0.2, 0.004 + 0.0074 * mass ** 0.56);
  for (const n of nodes) {
    axis.set(0, 0, 0);
    if (n.parent >= 0) axis.copy(delta.subVectors(n.p, nodes[n.parent].p).normalize());
    if (n.main) axis.add(delta.subVectors(n.main.p, n.p).normalize());
    n.axis = axis.normalize().toArray();
  }
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i], a = nodes[n.parent], end = radius(n.mass), main = a.main === n;
    // Matching ring planes keep the strongest continuation closed through each bend. Smaller forks start inside it.
    limb(wood, a.p.toArray(), n.p.toArray(), main ? radius(a.mass) : min(radius(a.mass), end * 1.42), end,
      n.mass > 60 ? 8 : n.mass > 9 ? 5 : 3, main ? a.axis : undefined, n.axis, !n.main);
    if (n.mass <= 9) sprays.push(n.p, n.p.clone().lerp(a.p, 0.5));
  }
  for (let i = 1; i < wood.p.length; i += 3) deep.push(clamp(1.15 - wood.p[i] * 0.16, 0.5, 0.95));
  return { wood, deep, sprays };
}
// One flower to a face: petals paling to the tips, a rose heart and gold pollen.
function blossomTextures() {
  const N = 256, [c, x] = cv(N, N), [m, y] = cv(N, N), r = N * 0.49, petal = x.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [at, tone] of [[0, '#d9527f'], [0.24, '#f08fb0'], [0.6, '#fbc3d3'], [1, '#fff0f3']]) petal.addColorStop(at, tone);
  x.fillStyle = '#f7b4c8'; x.fillRect(0, 0, N, N); y.fillStyle = '#000'; y.fillRect(0, 0, N, N);
  hub.blossom(x, N / 2, N / 2, r, petal, '#e994b0', 2); hub.blossom(x, N / 2, N / 2, r, 'transparent', '#cb4a7b'); hub.blossom(y, N / 2, N / 2, r, '#fff', '#fff', 2);
  x.fillStyle = '#ffd67a'; for (let i = 0; i < 10; i++) { const a = i * PI / 5 + 0.3; x.beginPath(); x.arc(N / 2 + cos(a) * r * 0.42, N / 2 + sin(a) * r * 0.42, r * 0.055, 0, PI * 2); x.fill(); }
  const a = new THREE.CanvasTexture(m); a.anisotropy = 4; return { map: canvasTex(c, { anisotropy: 4 }), alphaMap: a };
}
// Low folds a square face along one diagonal; High cups five sides, one to a petal.
function flowerGeometry(cupped) {
  const s = shape(), at = (x, y, z) => vert(s, [x, y, z], unit([x * 0.45, 1, z * 0.45]), x / 2 + 0.5, 0.5 - z / 2);
  if (cupped) {
    at(0, 0, 0);
    for (let i = 0; i < 5; i++) { const a = (i * 0.4 - 0.5) * PI, R = 1.2; at(cos(a) * R, 0.5, sin(a) * R); }
    for (let i = 0; i < 5; i++) s.i.push(0, 1 + (i + 1) % 5, 1 + i);
  } else {
    at(-1, 0.42, -1); at(-1, 0, 1); at(1, 0.42, 1); at(1, 0, -1);
    s.i.push(0, 1, 3, 1, 2, 3);
  }
  return treeGeometry(s, Array(s.p.length / 3).fill(1));
}
// Flowers drawn on each courtyard cherry. Low takes the first of High's, which go round every spray in turn, so both fill the whole crown.
const FLOWERS = { low: 6500, high: 9000 };
function plantHeroes(group, trees, bark) {
  const low = flowerGeometry(false), high = flowerGeometry(true), petals = leafy(new THREE.MeshLambertMaterial({ ...blossomTextures(), side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true }), 'leaf', 0.3);
  const m = new M4(), p = new V3(), n = new V3(), out = new V3(), s = new V3(), q = new THREE.Quaternion(), twist = new THREE.Quaternion(), tint = new Color(), MIDDLE = new V3(0, 3.1, 0);
  const batches = trees.map((t, i) => {
    const { wood, deep, sprays } = cherryCrown(840 + i * 7), random = rng(220 + i), range = (a, b) => mix(a, b, random()), place = new M4().compose(new V3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(UP, t.ry), new V3().setScalar(t.s));
    const limbs = new THREE.InstancedMesh(treeGeometry(wood, deep), bark, 1); limbs.setMatrixAt(0, place); limbs.setColorAt(0, tint.setRGB(0.27, 0.16, 0.12));
    const flowers = new THREE.InstancedMesh(high, petals, FLOWERS.high), tones = sprays.map(() => random());
    limbs.name = 'hero.wood'; flowers.name = 'hero.blossoms'; for (const o of [limbs, flowers]) { o.castShadow = o.receiveShadow = true; group.add(o); }
    for (let j = 0; j < FLOWERS.high; j++) {
      const k = j % sprays.length, spray = sprays[k];
      out.subVectors(spray, MIDDLE).multiply(s.set(0.35, 0.75, 0.35));
      const edge = min(1, out.length()), up = range(-1, 1), a = range(0, PI * 2), flat = sqrt(1 - up * up);
      n.set(cos(a) * flat, up, sin(a) * flat).addScaledVector(out, 0.75).normalize();
      p.copy(spray).addScaledVector(n, range(0.07, 0.19));
      q.setFromUnitVectors(UP, n).multiply(twist.setFromAxisAngle(UP, range(0, PI * 2)));
      flowers.setMatrixAt(j, m.compose(p, q, s.setScalar(range(0.075, 0.112))).premultiply(place));
      // Each spray has its own pink, and flowers deep in the crown are darker and rosier.
      const light = mix(0.62, 1.04, edge) * range(0.93, 1.05), blush = mix(0.78, 1, tones[k]) * mix(0.86, 1, edge);
      flowers.setColorAt(j, tint.setRGB(light, light * blush, light * mix(blush, 1, 0.45)));
    }
    flowers.computeBoundingSphere(); // around all of High's, so a change of level cannot clip the crown
    return flowers;
  });
  // Alpha still chooses the covered samples. On High, replace their colour without writing that coverage
  // into the world picture's lettering mask. The direct canvas needs no blending.
  const foliage = new Set(group.children.map(o => o.material).filter(m => m.alphaToCoverage));
  for (const m of foliage) Object.assign(m, { blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  group.setQuality = (level) => {
    const detailed = level === 'high';
    for (const m of foliage) m.blending = detailed ? THREE.CustomBlending : THREE.NormalBlending;
    for (const f of batches) { f.geometry = detailed ? high : low; f.count = FLOWERS[detailed ? 'high' : 'low']; }
  };
  group.setQuality('low');
}

function plantTrees() {
  const group = new THREE.Group(), bark = leafy(new THREE.MeshLambertMaterial(), 'bark', 0), m = new M4(), mats = {}; group.name = 'trees'; TREES.forEach((t, i) => { t.variant = i % 3; });
  for (const kind of ['cherry', 'maple']) {
    const mat = mats[kind] = leafy(new THREE.MeshLambertMaterial({ ...leafTextures(kind), side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true }), 'leaf', 0.3);
    for (let v = 0; v < 3; v++) { const list = TREES.filter((t) => !t.hero && t.kind === kind && t.variant === v); if (!list.length) continue; const g = growTree(kind, 11 + v * 7 + (kind === 'maple' ? 100 : 0));
      for (const [geometry, material, leaf] of [[g.wood, bark, false], [g.leaves, mat, true]]) { const mesh = new THREE.InstancedMesh(geometry, material, list.length); mesh.castShadow = mesh.receiveShadow = true; mesh.name = `${kind}.${leaf ? 'leaves' : 'wood'}`;
        list.forEach((t, i) => { mesh.setMatrixAt(i, m.compose(_p.set(t.x, t.y, t.z), _q.setFromEuler(_e.set(0, t.ry, 0)), _s.setScalar(t.s))); const w = 0.9 + 0.1 * sin(i * 7.3 + v); mesh.setColorAt(i, leaf ? new Color(w, w * (kind === 'maple' ? 0.8 + 0.5 * abs(sin(i * 3.1 + v)) : 0.98), w) : new Color(0.13, 0.085, 0.07)); }); group.add(mesh); }
    }
  }
  // Middle ring: light crowns of large cards, sitting low so no trunk is needed. Two of three are in blossom.
  const crown = growTree('woods', 31).leaves, keepR = hub.R; hub.R = rng(5); mats.woods = leafy(new THREE.MeshLambertMaterial({ ...leafTextures('woods'), side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true }), 'leaf', 0.3);
  for (const [kind, many, tints] of [['cherry', 230, [[0.92, 0.72, 0.8], [0.84, 0.66, 0.76], [0.98, 0.8, 0.86]]], ['woods', 120, [[0.8, 0.85, 0.8], [1, 1, 1], [1.15, 1.05, 0.8], [1.9, 0.75, 0.6]]]]) {
    const mesh = new THREE.InstancedMesh(crown, mats[kind], many); mesh.name = `ring.${kind}`; group.add(mesh);
    for (let i = 0; i < many; i++) { const a = i * 2.399963, r = mix(54, 82, hub.R() ** 0.85), s = rr(1.4, 2.4); mesh.setMatrixAt(i, m.compose(_p.set(RINGS.x + cos(a) * r, landY(r) - 1.9 * s, RINGS.z + sin(a) * r), _q.setFromEuler(_e.set(0, hub.R() * 6, 0)), _s.set(s, s * rr(0.85, 1.2), s))); mesh.setColorAt(i, new Color(...pick(tints))); }
  }
  hub.R = keepR;
  plantHeroes(group, TREES.filter((t) => t.hero), bark);
  return group;
}

Object.assign(hub, { plantTrees });
})();
