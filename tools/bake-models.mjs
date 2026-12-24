// Turns the two showcase models, character.html and blaster.html, into models.js, the light copies the match in index.html draws.
// Run it again after changing either page:  node tools/bake-models.mjs   (Node 22 or newer, Playwright's Chromium, internet for three.js)
// The Chromium comes from Playwright's own cache (npx playwright install chromium). CHROME names another Chrome or Chromium program.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const ROOT = join(import.meta.dirname, '..');

/* Playwright keeps each Chromium build in chromium-<build>/, and the program sits at a fixed path inside it. The newest build wins. */
const BROWSERS = process.env.PLAYWRIGHT_BROWSERS_PATH ?? {
  darwin: join(homedir(), 'Library', 'Caches', 'ms-playwright'),
  win32: join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'ms-playwright'),
}[process.platform] ?? join(homedir(), '.cache', 'ms-playwright');
const PROGRAM = {
  darwin: [`chrome-mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`],
  win32: ['chrome-win64\\chrome.exe', 'chrome-win\\chrome.exe'],
  linux: ['chrome-linux64/chrome', 'chrome-linux/chrome'],
}[process.platform] ?? [];
const bundledChromium = () => {
  const builds = existsSync(BROWSERS) ? readdirSync(BROWSERS).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.slice(9)) - Number(a.slice(9))) : [];
  for (const build of builds) for (const p of PROGRAM) if (existsSync(join(BROWSERS, build, p))) return join(BROWSERS, build, p);
  throw new Error(`No Playwright Chromium under ${BROWSERS}. Run: npx playwright install chromium (or set CHROME)`);
};
const CHROME = process.env.CHROME ?? bundledChromium();

/* Both pages keep their models inside a module, so each is served with one line added that hands them out. */
const PAGES = {
  '/character.html': ['window.FIGURE = {', 'window.BAKE = { THREE, meshes, bones, figure, setJoint, RECIPE, TEAMS, BODY, teamPaint, VESTS, VEST_PARTS, INK, contrast, BIND };\n'],
  '/blaster.html': ['window.BLASTER = {', 'window.BAKE = { THREE, blaster, magPath, magDepth, columnOffset };\n'],
};

/* ---------- runs in the page ---------- */
const IN_PAGE = async () => {
  const { MeshoptSimplifier: S } = await import('https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_simplifier.module.js');
  await S.ready; S.useExperimentalFeatures = true; // simplifyWithAttributes sits behind this switch in 0.22
  const { THREE } = window.BAKE;
  // One piece per call: every source mesh is simplified alone to `error` metres, then packed into one buffer set.
  // A source is { mesh, matrix, slot, bone, uv(p, n) }; its matrix lands it in the piece's own space, in metres.
  window.pack = (sources, { error, angle = 0.6, drop = 0, crease = 0 }) => {
    const P = [], N = [], X = [], U = [], I = [];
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
      const g = mesh.geometry, p = g.attributes.position, q = g.attributes.normal, s = g.attributes.aSurf, count = p.count;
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
        if (drop && s && [0, 1, 2].every((k) => s.getZ(idx[i + k]) * 255 < drop)) continue; // sealed inside the body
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
        X.push(slot, bone, s ? s.getX(i) * 255 : 0, s ? s.getZ(i) * 255 : 255);
        const t = uv ? uv(v.fromArray(pos, i * 3), n.fromArray(nor, i * 3)) : null; U.push(t ? t[0] : -9, t ? t[1] : -9);
        return k;
      };
      for (const i of tris) for (let k = 0; k < 3; k++) I.push(put(idx[i + k]));
    }
    const box = new THREE.Box3().setFromArray(P), size = box.getSize(new THREE.Vector3()), lo = box.min, any = U.some((x) => x > -9);
    const chunks = [], add = (t) => { chunks.push(new Uint8Array(t.buffer)); };
    add(Uint16Array.from(P, (x, i) => Math.round((x - lo.getComponent(i % 3)) / (size.getComponent(i % 3) || 1) * 65535)));
    add(Int8Array.from(N, (x) => Math.round(x * 127))); add(Uint8Array.from(X, Math.round));
    if (any) add(Int16Array.from(U, (x) => Math.round(Math.max(-8, Math.min(8, x)) * 4000)));
    // Neighbouring triangles share corners, so steps between indices are small and pack well
    let last = 0; add(Int32Array.from(I, (x) => { const d = x - last; last = x; return d; }));
    let text = ''; for (const c of chunks) for (let i = 0; i < c.length; i += 8192) text += String.fromCharCode(...c.subarray(i, i + 8192));
    return { nv: P.length / 3, ni: I.length, lo: lo.toArray(), size: size.toArray(), uv: any, bytes: btoa(text) };
  };
};

const CHARACTER = () => {
  const { THREE, meshes, bones, figure, setJoint, RECIPE, TEAMS, BODY, teamPaint, VESTS, VEST_PARTS, INK, contrast, BIND } = window.BAKE, { renderer } = window.FIGURE;
  renderer.setAnimationLoop(null);
  // Straight limbs, hands closed round a grip. The right index finger stays out for the trigger.
  for (const [name, b] of Object.entries(bones)) {
    const f = /^(index|middle|ring|pinky|thumb)(\d)([LR])$/.exec(name); if (!f) { setJoint(name); continue; }
    const [, finger, joint, side] = f, c = side === 'R' ? (finger === 'index' ? 0.34 : 0.80) : 0.74;
    if (finger === 'thumb') setJoint(name, [14, 20, 10][joint] * c, 0, [-26, -34, -46][joint] * c); else setJoint(name, 0, 0, -[78, 92, 58][joint] * c);
  }
  bones.pelvis.position.set(...BIND.pelvis[1]); figure.updateMatrixWorld(true);
  // The page's figure faces +Z; players in the match face -Z
  const back = new THREE.Matrix4().makeRotationY(Math.PI).multiply(figure.matrixWorld.clone().invert());
  const BONE = { pelvis: 0, chest: 1, neck: 2, head: 2, upperArm: 3, foreArm: 4, hand: 5, thigh: 9, shin: 10, foot: 11, waist: 15, kneeCap: 16 };
  const boneOf = (name, side) => { const k = BONE[name] ?? 5; return side === 'R' ? k + (k === 16 ? 1 : 3) : k; };
  const slots = Object.keys(RECIPE);
  // The chest and back plates each print the player's number
  const printer = (d, at) => {
    const f = new THREE.Vector3(...d.dir).normalize(), up = new THREE.Vector3(...d.up); up.addScaledVector(f, -up.dot(f)).normalize();
    const right = up.clone().cross(f).normalize(), o = new THREE.Vector3(...d.at), q = new THREE.Vector3(), rot = back.clone().invert();
    return (p) => { q.copy(p).applyMatrix4(rot).sub(o); return [q.dot(right) / d.size[0] + 0.5, q.dot(up) / d.size[1] + 0.5]; };
  };
  const source = ({ mesh, def, side }) => {
    const print = (def.decals ?? []).find((d) => d.ink && d.art === 'number');
    return { name: def.name, joint: def.bone, mesh, matrix: back.clone().multiply(mesh.matrixWorld), slot: slots.indexOf(def.mat), bone: boneOf(def.bone, side), uv: print && printer(print, def.at) };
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
  const fine = (s) => ({ ...s, scale: /hand|thumb|index|middle|ring|pinky/.test(s.joint) ? 0.6 : 1 });
  const E = window.ERR;
  out.pieces.body = window.pack(all.map(fine), { error: E.body, drop: 6 });
  out.pieces.bodyFar = window.pack(all.map(fine), { error: E.bodyFar, drop: 10 });
  for (const [k, b] of [['L', 4], ['R', 7]]) {
    const wrist = new THREE.Vector3(...out.bind['hand' + k]), move = new THREE.Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z);
    for (const [name, bone] of [['fore', b], ['hand', b + 1]]) out.pieces[name + k] = window.pack(all.filter((s) => s.bone === bone).map((s) => ({ ...s, bone: 0, matrix: move.clone().multiply(s.matrix) })), { error: name === 'hand' ? E.hand : E.fore });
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
const server = createServer((q, r) => {
  const path = new URL(q.url, 'http://x').pathname, page = PAGES[path];
  if (!page) { r.statusCode = 404; r.end(); return; }
  const html = readFileSync(join(ROOT, path), 'utf8'), [mark, line] = page;
  if (html.split(mark).length !== 2) throw new Error(`${path} no longer holds "${mark}" exactly once`);
  r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html.replace(mark, () => line + mark));
});
await new Promise((k) => server.listen(0, '127.0.0.1', k));
const profile = mkdtempSync(join(tmpdir(), 'bake-models-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const gone = new Promise((k) => chrome.once('exit', k));
try {
  const address = await new Promise((ok, no) => { let text = ''; chrome.stderr.on('data', (d) => { text += d; const m = /ws:\/\/\S+/.exec(text); if (m) ok(m[0]); }); chrome.once('error', no); chrome.once('exit', () => no(new Error('Chrome closed before it was ready'))); });
  const ws = new WebSocket(address), waiting = new Map(); let id = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no connection to Chrome')); });
  ws.onmessage = ({ data }) => { const m = JSON.parse(data), w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const bake = async (path, ready, fn) => {
    const { targetId } = await send('Target.createTarget', { url: `http://127.0.0.1:${server.address().port}${path}` }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); if (r.exceptionDetails) throw new Error(`${path}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; };
    await run(`new Promise((ok,no)=>{const t=Date.now(),f=()=>(${ready})?ok():Date.now()-t>120000?no(new Error('the page never finished loading')):setTimeout(f,200);f()})`);
    await run(`window.ERR=${JSON.stringify(ERR)};window.WAYS=${JSON.stringify(WAYS)};window.packMarks=${PACK_MARKS}`); await run(`(${IN_PAGE})()`);
    const out = await run(`(${fn})()`); await send('Target.closeTarget', { targetId }); return out;
  };
  // Largest distance, in metres, a light surface may sit from the real one
  const ERR = { body: 0.0016, bodyFar: 0.006, hand: 0.0005, fore: 0.0008, gun: 0.0003, gunFar: 0.003 }, WAYS = ['lantern', 'carbon', 'midnight'];
  const PACK_MARKS = String((list) => {
    const { THREE } = window.BAKE, P = [], U = [], I = [], v = new THREE.Vector3();
    for (const { m, matrix } of list) { const g = m.geometry, p = g.attributes.position, u = g.attributes.uv, o = P.length / 3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(matrix); P.push(v.x, v.y, v.z); U.push(u.getX(i), u.getY(i)); } for (let i = 0; i < (g.index?.count ?? p.count); i++) I.push(o + (g.index ? g.index.getX(i) : i)); }
    const box = new THREE.Box3().setFromArray(P), size = box.getSize(new THREE.Vector3()), n = P.length / 3, chunks = [];
    chunks.push(new Uint8Array(Uint16Array.from(P, (x, i) => Math.round((x - box.min.getComponent(i % 3)) / size.getComponent(i % 3) * 65535)).buffer), new Uint8Array(n * 3), new Uint8Array(n * 4), new Uint8Array(Int16Array.from(U, (x) => Math.round(x * 4000)).buffer));
    let last = 0; chunks.push(new Uint8Array(Int32Array.from(I, (x) => { const d = x - last; last = x; return d; }).buffer));
    let text = ''; for (const c of chunks) for (let i = 0; i < c.length; i += 8192) text += String.fromCharCode(...c.subarray(i, i + 8192));
    return { nv: n, ni: I.length, lo: box.min.toArray(), size: size.toArray(), uv: true, bytes: btoa(text) };
  });
  const [figure, blaster] = await Promise.all([
    bake('/character.html', "window.BAKE && document.getElementById('boot').classList.contains('done')", CHARACTER),
    bake('/blaster.html', 'window.BLASTER && window.BAKE', BLASTER),
  ]);
  const parts = [], pieces = {}; let at = 0;
  for (const [k, { bytes, ...p }] of Object.entries({ ...figure.pieces, ...blaster.pieces })) { const b = Buffer.from(bytes, 'base64'); pieces[k] = { ...p, at }; at += b.length; parts.push(b); console.log(k.padEnd(14), String(p.ni / 3).padStart(6), 'triangles', String(p.nv).padStart(6), 'points'); }
  delete figure.pieces; delete blaster.pieces;
  const data = deflateRawSync(Buffer.concat(parts), { level: 9 }).toString('base64');
  writeFileSync(join(ROOT, 'models.js'), `// Made by tools/bake-models.mjs from character.html and blaster.html. Do not edit: change those pages and run the tool again.\nglobalThis.MODELS=${JSON.stringify({ pieces, figure, blaster })};\nglobalThis.MODELS.data='${data}';\n`);
  console.log('models.js', Math.round(readFileSync(join(ROOT, 'models.js')).length / 1024), 'KB');
  await send('Browser.close').catch(() => {});
} finally { chrome.kill(); server.close(); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
