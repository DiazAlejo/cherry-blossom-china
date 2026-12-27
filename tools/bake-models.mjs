// Turns the two showcase models, character.html and blaster.html, into models.bin, the light copies the match in index.html draws, and models.js, the tables that describe them.
// Run it again after changing either page:  node tools/bake-models.mjs   (Node 24 or newer, npm install, Playwright's Chromium)
// The Chromium comes from Playwright's own cache (npx playwright install chromium). CHROME names another Chrome or Chromium program.
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { launch } from './chromium.mjs';

const ROOT = join(import.meta.dirname, '..');

/* Both pages keep their models inside a module, so each is served with one line added that hands them out. */
const PAGES = {
  '/character.html': ['window.FIGURE = {', 'import { MeshoptSimplifier } from "meshoptimizer/simplifier";\nwindow.BAKE = { THREE, MeshoptSimplifier, meshes, bones, figure, setJoint, spreadHands, HAND_BONES, RECIPE, TEAMS, BODY, teamPaint, VESTS, VEST_PARTS, INK, contrast, BIND, bakeOcclusion };\n'],
  '/blaster.html': ['window.BLASTER = {', 'import { MeshoptSimplifier } from "meshoptimizer/simplifier";\nwindow.BAKE = { THREE, MeshoptSimplifier, blaster, magPath, magDepth, columnOffset };\n'],
};

/* ---------- runs in the page ---------- */
const IN_PAGE = async () => {
  const { THREE, MeshoptSimplifier: S } = window.BAKE;
  await S.ready;
  // Whole numbers instead of fractions: a point as 16 bits a side of the piece's box, a normal as 8 bits a side. Lists come back as base64
  window.quantize = ({ P, N, X, U, B, W, I }) => {
    const box = new THREE.Box3().setFromArray(P), size = box.getSize(new THREE.Vector3());
    const base64 = (t) => { const c = new Uint8Array(t.buffer); let text = ''; for (let i = 0; i < c.length; i += 8192) text += String.fromCharCode(...c.subarray(i, i + 8192)); return btoa(text); };
    const lists = {
      point: Uint16Array.from(P, (x, i) => Math.round((x - box.min.getComponent(i % 3)) / (size.getComponent(i % 3) || 1) * 65535)),
      normal: Int8Array.from(N, (x) => Math.round(x * 127)), tag: Uint8Array.from(X, Math.round), index: Uint32Array.from(I),
      ...(W && { bone: Uint8Array.from(B), pull: Uint8Array.from(W) }), ...(U && { uv: Int16Array.from(U, (x) => Math.round(Math.max(-8, Math.min(8, x)) * 4000)) }),
    };
    return { lo: box.min.toArray(), size: size.toArray(), lists: Object.fromEntries(Object.entries(lists).map(([k, t]) => [k, base64(t)])) };
  };
  // One piece per call: every source mesh is simplified alone to `error` metres, then packed into one buffer set.
  // A source is { mesh, matrix, slot, bone, uv(p, n) }; its matrix lands it in the piece's own space, in metres. A mesh with aSeen, the most any pose shows of each point in 255 parts, leaves out what no pose shows. bone is one number, or for a mesh with a skin the list its own bones become.
  // With `skin`, a point also keeps the three bones that pull on it after its first, and how hard, in 255 parts
  const UNCOVERED = 0.6; // shade is worked out standing: a point that a bend uncovers gets this much of the light it has then
  window.pack = (sources, { error, angle = 0.6, drop = 0, crease = 0, skin = false }) => {
    const P = [], N = [], X = [], U = [], I = [], B = [], W = [];
    // Machined parts split their points at every edge, which stops the simplifier. Join them, simplify by shape alone, then split again where faces turn by more than `crease`
    const hardEdged = (pos, idx, e, slot, bone) => {
      const at = new Map(), W = [], ids = new Uint32Array(pos.length / 3), n = new THREE.Vector3();
      for (let i = 0; i < ids.length; i++) { const k = [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 5e4)).join(); let j = at.get(k); if (j === undefined) { j = W.length / 3; at.set(k, j); W.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } ids[i] = j; }
      const w = new Float32Array(W), J = []; for (let i = 0; i < idx.length; i += 3) { const x = ids[idx[i]], y = ids[idx[i + 1]], z = ids[idx[i + 2]]; if (x !== y && y !== z && x !== z) J.push(x, y, z); }
      const [I2] = S.simplify(Uint32Array.from(J), w, 3, 0, e, ['ErrorAbsolute', 'Prune']);
      const F = [], around = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let i = 0; i < I2.length; i += 3) { a.fromArray(w, I2[i] * 3); b.fromArray(w, I2[i + 1] * 3).sub(a); c.fromArray(w, I2[i + 2] * 3).sub(a); const f = new THREE.Vector3().crossVectors(b, c); F.push({ f, u: f.clone().normalize() }); for (let k = 0; k < 3; k++) { const j = I2[i + k]; around.has(j) ? around.get(j).push(i / 3) : around.set(j, [i / 3]); } }
      const seen = new Map(), limit = Math.cos(crease);
      for (let i = 0; i < I2.length; i++) {
        const j = I2[i], own = F[i / 3 | 0]; n.set(0, 0, 0); for (const t of around.get(j)) if (F[t].u.dot(own.u) > limit) n.add(F[t].f); n.normalize();
        const k = `${j} ${n.x.toFixed(2)} ${n.y.toFixed(2)} ${n.z.toFixed(2)}`; let o = seen.get(k);
        if (o === undefined) { o = P.length / 3; seen.set(k, o); P.push(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]); N.push(n.x, n.y, n.z); X.push(slot, bone, 0, 255); U.push(-9, -9); }
        I.push(o);
      }
    };
    const n3 = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
    for (const { mesh, matrix, slot, bone = 0, uv, scale = 1 } of sources) {
      const g = mesh.geometry, p = g.attributes.position, q = g.attributes.normal, s = g.attributes.aSurf, seen = g.attributes.aSeen?.array, pull = g.attributes.skinIndex && [g.attributes.skinIndex.array, g.attributes.skinWeight.array], count = p.count;
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3); n3.getNormalMatrix(matrix);
      for (let i = 0; i < count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pos, i * 3); n.fromBufferAttribute(q, i).applyMatrix3(n3).normalize().toArray(nor, i * 3); }
      let idx = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: count }, (_, i) => i);
      if (matrix.determinant() < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      const e = error * scale, extent = Math.max(...new THREE.Box3().setFromArray(pos).getSize(v).toArray());
      if (crease) { hardEdged(pos, idx, e, slot, bone); continue; }
      // The library weighs normals in units of the part's extent: a turn of `angle` radians counts like a move of `e`
      [idx] = S.simplifyWithAttributes(idx, pos, 3, nor, 3, Array(3).fill(e / extent / angle), null, 0, e, ['ErrorAbsolute', 'Prune']);
      const face = new Float32Array(count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tris = [];
      for (let i = 0; i < idx.length; i += 3) {
        a.fromArray(pos, idx[i] * 3); b.fromArray(pos, idx[i + 1] * 3); c.fromArray(pos, idx[i + 2] * 3);
        if (drop && seen && [0, 1, 2].every((k) => seen[idx[i + k]] < drop)) continue; // sealed inside the body
        b.sub(a); c.sub(a); b.cross(c); if (b.lengthSq() < 1e-18) continue; tris.push(i);
        for (let k = 0; k < 3; k++) { const o = idx[i + k] * 3; face[o] += b.x; face[o + 1] += b.y; face[o + 2] += b.z; }
      }
      const map = new Map();
      const put = (i) => {
        if (map.has(i)) return map.get(i);
        const k = P.length / 3; map.set(i, k);
        P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        // The fine normal belongs to detail that is gone; the light mesh's own normal steadies it
        n.fromArray(face, i * 3).normalize(); v.fromArray(nor, i * 3); if (n.dot(v) > 0.2) v.lerp(n, 0.45).normalize(); N.push(v.x, v.y, v.z);
        X.push(slot, pull ? bone[pull[0][i * 4]] : bone, s ? s.getX(i) * 255 : 0, s ? Math.max(s.getZ(i) * 255, seen ? seen[i] * UNCOVERED : 0) : 255);
        if (skin) for (const c of [1, 2, 3]) { const w = pull ? pull[1][i * 4 + c] : 0; W.push(w); B.push(w ? bone[pull[0][i * 4 + c]] : 0); }
        const t = uv ? uv(v.fromArray(pos, i * 3), n.fromArray(nor, i * 3)) : null; U.push(t ? t[0] : -9, t ? t[1] : -9);
        return k;
      };
      for (const i of tris) for (let k = 0; k < 3; k++) I.push(put(idx[i + k]));
    }
    return window.quantize({ P, N, X, U: U.some((x) => x > -9) && U, B: skin && B, W: skin && W, I });
  };
};

const CHARACTER = () => {
  const { THREE, meshes, bones, figure, setJoint, spreadHands, HAND_BONES, RECIPE, TEAMS, BODY, teamPaint, VESTS, VEST_PARTS, INK, contrast, BIND, bakeOcclusion } = window.BAKE, { renderer } = window.FIGURE;
  renderer.setAnimationLoop(null);
  // How open each point lies, most of all these poses. They bend every joint about as far as the match does, and each side of the figure is a copy of the left one
  const REACH = [
    {},
    { waist: [30, 38], neck: [-22, 35], upperArm: [-95, 40, 10], foreArm: [-125], thigh: [-100, 10, 10], shin: [120], kneeCap: [60], foot: [40], stretch: [0, 0.05, 0.07], shoulder: 0.06 },
    { waist: [-14, -38], neck: [25, -35, 20], upperArm: [40, 0, 25], foreArm: [-70], thigh: [35, 0, 6], shin: [70], kneeCap: [35], foot: [-60], stretch: [0.05, 0, 0.05] },
    { waist: [10, 20, 15], neck: [0, 0, -20], upperArm: [-30, -60, 95], foreArm: [-100], thigh: [-60, 40, 45], shin: [90], kneeCap: [45], foot: [-28] },
    { waist: [34, -20], neck: [-50, 0], upperArm: [-150, 0, 20], foreArm: [-45], thigh: [-20, 0, 25], shin: [20], kneeCap: [10], foot: [42], stretch: [-0.05, 0.04, 0.02], shoulder: 0.06 },
  ];
  const geometries = [...new Set(meshes.map((m) => m.mesh.geometry))], openness = () => geometries.map((g) => Uint8Array.from({ length: g.attributes.aSurf.count }, (_, i) => g.attributes.aSurf.array[i * 4 + 2]));
  const standing = openness(), most = standing.map((a) => a.slice()), home = Object.fromEntries(['neck', 'upperArmL', 'upperArmR'].map((n) => [n, bones[n].position.clone()]));
  for (const { stretch = [0, 0, 0], shoulder = 0, ...turns } of REACH) {
    for (const name of Object.keys(bones)) if (!/\d/.test(name)) setJoint(name, ...(turns[name.replace(/[LR]$/, '')] ?? []));
    bones.neck.position.copy(home.neck).add(new THREE.Vector3(...stretch)); for (const n of ['upperArmL', 'upperArmR']) bones[n].position.copy(home[n]).z += shoulder;
    bakeOcclusion(renderer, figure, meshes); openness().forEach((a, k) => a.forEach((x, i) => { if (x > most[k][i]) most[k][i] = x; }));
  }
  for (const n in home) bones[n].position.copy(home[n]);
  geometries.forEach((g, k) => { const a = g.attributes.aSurf.array; standing[k].forEach((x, i) => { a[i * 4 + 2] = x; }); g.setAttribute('aSeen', new THREE.BufferAttribute(most[k], 1)); });
  // Straight limbs, and hands as they lie in the mold. The match turns every finger joint itself, from this pose.
  for (const name of Object.keys(bones)) setJoint(name);
  spreadHands();
  bones.pelvis.position.set(...BIND.pelvis[1]); figure.updateMatrixWorld(true);
  // The page's figure faces +Z; players in the match face -Z
  const back = new THREE.Matrix4().makeRotationY(Math.PI).multiply(figure.matrixWorld.clone().invert());
  const BONE = { pelvis: 0, chest: 1, neck: 2, head: 2, upperArm: 3, foreArm: 4, hand: 5, thigh: 9, shin: 10, foot: 11, waist: 15, kneeCap: 16 };
  // After the 18 body bones come the finger joints, 15 a hand: five fingers of three joints, knuckle first, left hand before right
  const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'], jointOf = (name) => { const m = /^([a-z]+)([012])$/.exec(name); return m ? FINGERS.indexOf(m[1]) * 3 + +m[2] : -1; };
  const boneOf = (name, side) => { const j = jointOf(name); if (j >= 0) return 18 + (side === 'R' ? 15 : 0) + j; const k = BONE[name]; return side === 'R' ? k + (k === 16 ? 1 : 3) : k; };
  // Then two more a forearm, left first: the sleeve turned half as far as the hand, and all the way. Its elbow end stays on the forearm's own bone, so the opening keeps facing the crook of the elbow
  const sleeveOf = (side) => { const first = side === 'R' ? 50 : 48; return [boneOf('foreArm', side), first, first + 1]; };
  const follow = (g, f) => { // f(x, y, z) is [k, w]: bone k of the list pulls a point off the list's first bone, w being how hard, 0 to 1
    const { position: p } = g.attributes, I = new Uint8Array(p.count * 4), W = new Uint8Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const [k, pull] = f(p.getX(i), p.getY(i), p.getZ(i)), w = Math.round(255 * pull); I[i * 4 + 1] = k; W[i * 4] = 255 - w; W[i * 4 + 1] = w; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
  };
  const SHOULDER = 52; // and last the two shoulders, which slide with the arm but turn with the chest
  // The head leans to the sights, a shoulder slides forward in a hold and the chest turns on the waist. So the neck's foot stays in the collar, and shirt and vest go along with the shoulder at the armhole and with the waist at their lower edge, and the shirt's tail stays in the belt. The straps on the flank stay, or their buckles would skew
  const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, socket = BIND.upperArm[1], chestY = BIND.chest[1][1];
  for (const { mesh: { geometry: g }, def } of meshes) {
    if (def.name === 'neck') follow(g, (x, y) => [1, ease(0.085, -0.01, y)]);
    if (def.name === 'core') follow(g, (x, y) => [1, ease(1.095, 1.055, y + BIND.waist[1][1])]);
    if (def.bone === 'chest') follow(g, (x, y, z) => { y += chestY; return y < 1.295 ? [3, ease(1.295, 1.205, y)] : [x < 0 ? 2 : 1, /^flank/.test(def.name) ? 0 : ease(0.13, 0.075, Math.hypot(Math.abs(x) - socket[0], y - socket[1], z - socket[2]))]; });
  }
  for (const { mesh, def } of meshes) if (def.name === 'sleeveFore') {
    const { position: p } = mesh.geometry.attributes, I = new Uint8Array(p.count * 4), W = new Uint8Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (-p.getY(i) - 0.04) / 0.14)) * 2, k = Math.min(1, Math.floor(t)), w = Math.round((t - k) * 255), heavy = w > 127 ? 1 : 0; I.set([k + heavy, k + 1 - heavy], i * 4); W.set([heavy ? w : 255 - w, heavy ? 255 - w : w], i * 4); }
    mesh.geometry.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); mesh.geometry.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  }
  const slots = Object.keys(RECIPE);
  // The chest and back plates each print the player's number
  const printer = (d, at) => {
    const f = new THREE.Vector3(...d.dir).normalize(), up = new THREE.Vector3(...d.up); up.addScaledVector(f, -up.dot(f)).normalize();
    const right = up.clone().cross(f).normalize(), o = new THREE.Vector3(...d.at), q = new THREE.Vector3(), rot = back.clone().invert();
    return (p) => { q.copy(p).applyMatrix4(rot).sub(o); return [q.dot(right) / d.size[0] + 0.5, q.dot(up) / d.size[1] + 0.5]; };
  };
  const source = ({ mesh, def, side }) => {
    const print = (def.decals ?? []).find((d) => d.ink && d.art === 'number');
    return { name: def.name, joint: def.bone, side, mesh, matrix: back.clone().multiply(mesh.matrixWorld), slot: slots.indexOf(def.mat), bone: def.skin ? HAND_BONES.map((n) => n === 'foreArm' ? sleeveOf(side)[2] : boneOf(n, side)) : def.bone === 'foreArm' ? sleeveOf(side) : def.bone === 'chest' ? [BONE.chest, SHOULDER, SHOULDER + 1, BONE.waist] : def.name === 'neck' ? [BONE.neck, BONE.chest] : def.name === 'core' ? [BONE.waist, BONE.pelvis] : boneOf(def.bone, side), uv: print && printer(print, def.at) };
  };
  const all = meshes.filter((m) => !m.mesh.name.endsWith('_screws')).map(source);
  const rgb = (c) => c.toArray().map((x) => +x.toFixed(4)), inkOn = (plate) => (contrast(INK.black, plate) > contrast(INK.white, plate) ? INK.black : INK.white);
  const out = { pieces: {}, slots: slots.map((k) => ({ name: k, rough: RECIPE[k].rough, metal: RECIPE[k].metal ?? 0, color: rgb(new THREE.Color(RECIPE[k].color)) })) };
  // A team paints the body's slots and a vest its own, so any player is one of each
  out.bodySlots = BODY.map((k) => slots.indexOf(k)); out.vestSlots = Object.values(VEST_PARTS).map(([, k]) => slots.indexOf(k));
  out.teams = Object.fromEntries(Object.entries(TEAMS).map(([k, hex]) => [k, BODY.map((s) => rgb(teamPaint(s, hex)))]));
  out.vests = Object.fromEntries(Object.entries(VESTS).map(([k, v]) => [k, { hex: v, colors: v.map((h) => rgb(new THREE.Color(h))), ink: rgb(inkOn(new THREE.Color(v[3]))) }]));
  const at = (n) => { const v = new THREE.Vector3().setFromMatrixPosition(back.clone().multiply(bones[n].matrixWorld)); return v.toArray().map((x) => +x.toFixed(4)); };
  out.bind = Object.fromEntries(['pelvis', 'waist', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'thighL', 'shinL', 'footL', 'upperArmR', 'foreArmR', 'handR', 'thighR', 'shinR', 'footR'].map((n) => [n, at(n)]));
  // Where each finger joint sits from the wrist and how it is turned in the baked pose, then the knuckles' own set in degrees
  const turn = new THREE.Quaternion().setFromRotationMatrix(back), spot = new THREE.Vector3(), quat = new THREE.Quaternion(), five = (v) => v.toArray().map((x) => +x.toFixed(5));
  out.fingers = Object.fromEntries(['L', 'R'].map((k) => [k, FINGERS.flatMap((f) => [0, 1, 2].map((j) => {
    const b = bones[f + j + k]; b.getWorldQuaternion(quat).premultiply(turn).multiply(turn.clone().invert());
    return { at: five(spot.setFromMatrixPosition(back.clone().multiply(b.matrixWorld)).sub(new THREE.Vector3(...out.bind['hand' + k]))), turn: five(quat) };
  }))]));
  out.knuckles = FINGERS.map((f) => bones[f + '0L'].userData.rest);
  const fine = (s) => ({ ...s, scale: s.joint === 'hand' ? 0.4 : 1 });
  const E = window.ERR;
  out.pieces.body = window.pack(all.map(fine), { error: E.body, drop: 3, skin: true });
  out.pieces.bodyFar = window.pack(all.map(fine), { error: E.bodyFar, drop: 6, skin: true });
  for (const k of ['L', 'R']) {
    const wrist = new THREE.Vector3(...out.bind['hand' + k]), move = new THREE.Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z);
    const part = (joint, bone, options) => window.pack(all.filter((s) => s.side === k && s.joint === joint).map((s) => ({ ...s, bone, matrix: move.clone().multiply(s.matrix) })), options);
    out.pieces['fore' + k] = part('foreArm', [0, 0, 0], { error: E.fore });
    out.pieces['hand' + k] = part('hand', HAND_BONES.map((_, i) => i), { error: E.hand, skin: true }); // the hand, its 15 finger joints, the forearm
  }
  return out;
};

const BLASTER = () => {
  const { THREE, blaster, magPath, magDepth, columnOffset } = window.BAKE, { COLORWAYS, stations: ST, sockets, setColorway } = window.BLASTER;
  const { weapon, parts, mags, paint } = blaster, slots = [];
  window.BLASTER.mech.m.bolt = 0; window.BLASTER.mech.pose();
  weapon.updateMatrixWorld(true);
  // Design frame: millimetres, +X forward, +Z right. The match: metres, -Z forward, +X right
  const frame = new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)).multiply(weapon.matrixWorld.clone().invert());
  const ZONE = { mag_polymer: 'mag', mag_rubber: 'rubber', mag_follower: 'accent', smoked_polycarbonate: 'smoke' };
  const slotOf = (m) => { let i = slots.findIndex((s) => s.name === m.name); if (i < 0) { i = slots.push({ name: m.name, zone: ZONE[m.name] ?? m.name, rough: m.roughness, metal: m.metalness, made: m.color.toArray() }) - 1; } return i; };
  const under = (o, g) => { for (; o; o = o.parent) if (o === g) return true; return false; };
  const moving = { bolt: parts.bolt.nodes.bolt_carrier.group, charge: parts.charging.nodes.charging_handle.group, trigger: parts.trigger.group, mag: mags[0].group };
  const group = { body: [], bolt: [], charge: [], trigger: [], mag: [], smoke: [], follower: [], glass: [], marks: [] };
  weapon.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || under(m, mags[1].group)) return;
    let where = Object.keys(moving).find((k) => under(m, moving[k])) ?? 'body';
    if (/markings/.test(m.name)) { if (where === 'body') group.marks.push(m); return; }
    if (/coated_glass_front/.test(m.material.name)) where = 'glass'; else if (/coated_glass/.test(m.material.name)) return;
    if (m.name === 'magazine_shell_outer') where = 'smoke'; else if (m.name === 'magazine_shell_inner') return; else if (m.name === 'magazine_follower') where = 'follower';
    group[where].push(m);
  });
  const E = window.ERR, src = (m, base = frame) => ({ mesh: m, matrix: base.clone().multiply(m.matrixWorld), slot: slotOf(m.material) }), out = { pieces: {} };
  const followerBase = new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)); // it keeps the magazine's own path, so it is baked at rest and moved by the match
  for (const k of ['body', 'bolt', 'charge', 'trigger', 'mag', 'smoke', 'glass']) out.pieces['gun_' + k] = window.pack(group[k].map((m) => src(m)), { error: E.gun, crease: 0.6 });
  out.pieces.gun_follower = window.pack(group.follower.map((m) => ({ ...src(m), matrix: followerBase })), { error: E.gun, crease: 0.6 });
  out.pieces.gunFar = window.pack(['body', 'bolt', 'charge', 'trigger'].flatMap((g) => group[g].map((m) => src(m))), { error: E.gunFar, crease: 0.7 });
  { // printed marks keep every corner: they are flat quads on one sheet
    const list = group.marks.map((m) => ({ ...src(m), slot: 0, m })); out.pieces.gun_marks = window.packMarks(list);
  }
  const m4 = (x, y, a) => [x / 1000, y / 1000, a];
  out.stack = Array.from({ length: ST.capacity }, (_, i) => { const s = magDepth(i), p = magPath(s); return [...m4(p.x, p.y, p.t), (i % 2 ? -1 : 1) * columnOffset(s) / 1000]; });
  out.followerAt = Array.from({ length: ST.capacity + 1 }, (_, i) => { const p = magPath(i ? magDepth(i) - 1.4 : 9.5); return m4(p.x, p.y, p.t); });
  out.at = Object.fromEntries(Object.entries(sockets).map(([k, p]) => { const v = new THREE.Vector3(...(p.isObject3D ? p.position.toArray() : p)).multiplyScalar(0.001); return [k.replace('SOCKET_', ''), [v.z, v.y, -v.x].map((x) => +x.toFixed(4))]; }));
  out.travel = { bolt: ST.boltTravel / 1000, charge: ST.chargeTravel / 1000 };
  out.ways = {}; const canvas = paint.map.image, small = document.createElement('canvas'); small.width = 2048; small.height = 1024;
  for (const w of COLORWAYS) {
    setColorway(w.id, 0);
    const color = (s) => (paint.coat(s.zone)?.now.toArray() ?? s.made).map((x) => +x.toFixed(4));
    const c = small.getContext('2d'); c.clearRect(0, 0, 2048, 1024); c.drawImage(canvas, 0, 0, 2048, 1024);
    out.ways[w.id] = { name: w.name, colors: slots.map(color), marks: window.WAYS.includes(w.id) ? small.toDataURL('image/webp', 0.8) : undefined };
  }
  out.slots = slots.map(({ name, rough, metal }) => ({ name, rough, metal }));
  return out;
};

/* ---------- runs here ---------- */
// Packs one piece with meshoptimizer: points renumbered in the order triangles use them, then each list encoded by itself.
// The encoder wants 4 or 8 bytes a point, so lists of three get an empty fourth.
await MeshoptEncoder.ready;
function packPiece(lists, store) {
  const TYPES = { point: Uint16Array, normal: Int8Array, tag: Uint8Array, bone: Uint8Array, pull: Uint8Array, uv: Int16Array, index: Uint32Array };
  const list = Object.fromEntries(Object.entries(lists).map(([k, text]) => [k, new TYPES[k](new Uint8Array(Buffer.from(text, 'base64')).buffer)]));
  const bytes = (t) => new Uint8Array(t.buffer), { index } = list, [renumber, nv] = MeshoptEncoder.reorderMesh(index, true, true);
  const spread = (from, wide, n = wide) => { const out = new from.constructor(nv * n); renumber.forEach((to, i) => { if (to !== 0xffffffff) for (let c = 0; c < wide; c++) out[to * n + c] = from[i * wide + c]; }); return out; };
  const vertices = (t, count) => store(MeshoptEncoder.encodeVertexBuffer(bytes(t), count, t.byteLength / count));
  // A machined edge repeats a point once per face that meets there. Those pieces keep each place once, and a list of which place each point takes
  const points = spread(list.point, 3, 4), places = [], placeOf = new Uint32Array(nv), seen = new Map();
  for (let i = 0; i < nv; i++) { const p = points.subarray(i * 4, i * 4 + 4), k = p.join(); if (!seen.has(k)) { seen.set(k, seen.size); places.push(...p); } placeOf[i] = seen.get(k); }
  const np = seen.size, shared = np < nv * 0.8, sizes = {};
  if (shared) { sizes.place = vertices(Uint16Array.from(places), np); sizes.placeOf = store(MeshoptEncoder.encodeIndexSequence(bytes(placeOf), nv, 4)); } else sizes.place = vertices(points, nv);
  sizes.normal = vertices(spread(list.normal, 3, 4), nv); sizes.tag = vertices(spread(list.tag, 4), nv);
  if (list.pull) { sizes.bone = vertices(spread(list.bone, 3, 4), nv); sizes.pull = vertices(spread(list.pull, 3, 4), nv); }
  if (list.uv) sizes.uv = vertices(spread(list.uv, 2), nv);
  sizes.index = store(MeshoptEncoder.encodeIndexBuffer(bytes(index), index.length, 4));
  return { nv, ni: index.length, np: shared ? np : nv, sizes };
}

// Vite serves the two pages as the game does, with the one line added to each page's module before it runs.
const inject = {
  name: 'bake-models-inject',
  transformIndexHtml: { order: 'pre', handler(html, { path }) {
    const page = PAGES[path];
    if (!page) return html;
    const [mark, line] = page;
    if (html.split(mark).length !== 2) throw new Error(`${path} no longer holds "${mark}" exactly once`);
    return html.replace(mark, () => line + mark);
  } },
};
const server = await createServer({ root: ROOT, logLevel: 'error', clearScreen: false, plugins: [inject], optimizeDeps: { include: ['three', 'meshoptimizer/simplifier'] }, server: { host: '127.0.0.1', port: 0 } });
await server.listen();
const base = server.resolvedUrls.local[0];
const { send, close } = await launch();
try {
  const bake = async (path, ready, fn) => {
    const { targetId } = await send('Target.createTarget', { url: new URL(path.slice(1), base).href }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); if (r.exceptionDetails) throw new Error(`${path}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; };
    await run(`new Promise((ok,no)=>{const t=Date.now(),f=()=>(${ready})?ok():Date.now()-t>120000?no(new Error('the page never finished loading')):setTimeout(f,200);f()})`);
    await run(`window.ERR=${JSON.stringify(ERR)};window.WAYS=${JSON.stringify(WAYS)};window.packMarks=${PACK_MARKS}`); await run(`(${IN_PAGE})()`);
    const out = await run(`(${fn})()`); await send('Target.closeTarget', { targetId }); return out;
  };
  // Largest distance, in metres, a light surface may sit from the real one
  const ERR = { body: 0.0016, bodyFar: 0.006, hand: 0.00015, fore: 0.00025, gun: 0.0003, gunFar: 0.003 }, WAYS = ['lantern', 'carbon', 'midnight'];
  const PACK_MARKS = String((list) => {
    const { THREE } = window.BAKE, P = [], U = [], I = [], v = new THREE.Vector3();
    for (const { m, matrix } of list) { const g = m.geometry, p = g.attributes.position, u = g.attributes.uv, o = P.length / 3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(matrix); P.push(v.x, v.y, v.z); U.push(u.getX(i), u.getY(i)); } for (let i = 0; i < (g.index?.count ?? p.count); i++) I.push(o + (g.index ? g.index.getX(i) : i)); }
    const n = P.length / 3; return window.quantize({ P, N: Array(n * 3).fill(0), X: Array(n * 4).fill(0), U, I });
  });
  const [figure, blaster] = await Promise.all([
    bake('/character.html', "window.BAKE && document.getElementById('boot').classList.contains('done')", CHARACTER),
    bake('/blaster.html', 'window.BLASTER && window.BAKE', BLASTER),
  ]);
  const parts = [], pieces = {}; let at = 0;
  const store = (bytes) => { parts.push(bytes); at += bytes.length; return bytes.length; };
  for (const [k, { lo, size, lists }] of Object.entries({ ...figure.pieces, ...blaster.pieces })) {
    pieces[k] = { lo, size, at, ...packPiece(lists, store) };
    console.log(k.padEnd(14), String(pieces[k].ni / 3).padStart(6), 'triangles', String(pieces[k].nv).padStart(6), 'points');
  }
  delete figure.pieces; delete blaster.pieces;
  for (const way of Object.values(blaster.ways)) if (way.marks) { const start = at; way.marks = [start, store(Buffer.from(way.marks.split(',')[1], 'base64'))]; }
  // Deflated here, not left to the host: many hosts send an unknown binary file as it is
  const packed = deflateRawSync(Buffer.concat(parts), { level: 9 });
  writeFileSync(join(ROOT, 'models.bin'), packed);
  const tables = `// Made by tools/bake-models.mjs from character.html and blaster.html. Do not edit: change those pages and run the tool again. The shapes these tables describe are in models.bin.\nglobalThis.MODELS=${JSON.stringify({ pieces, figure, blaster })};\n`;
  writeFileSync(join(ROOT, 'models.js'), tables);
  console.log('models.bin', packed.length, 'bytes, models.js', tables.length, 'bytes');
} finally { await server.close(); await close(); }
