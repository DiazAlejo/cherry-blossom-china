// Hub section 16: walk. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, abs, ceil, clamp, cos, exp, hypot, sin, MAP, MOVE, ZONES, decks, solids, camera, PODIUM, me } = hub;
/* ============================================================================
   16. WALK
   ========================================================================== */
me.y = PODIUM.y; me.eye = PODIUM.y + MOVE.eye;
function floorAt(x, z, y) { let top = 0; for (const d of decks) { const a = x - d.x, b = z - d.z; if (abs(a * d.c - b * d.s) <= d.hx && abs(a * d.s + b * d.c) <= d.hz && d.top > top && d.top <= y + MOVE.step) top = d.top; } return top; }
function pushOut(p, y) { // moves p clear of every solid; three times, so corners settle
  const r = MOVE.radius; for (let n = 0; n < 3; n++) for (const o of solids) {
    if (y >= o.y1 - 0.02 || y + 1.75 <= o.y0) continue; const a = p.x - o.x, b = p.z - o.z;
    if (o.r) { const d = hypot(a, b), q = o.r + r; if (d < q && d > 1e-6) { p.x = o.x + a / d * q; p.z = o.z + b / d * q; } continue; }
    let u = a * o.c - b * o.s, w = a * o.s + b * o.c; const X = clamp(u, -o.hx, o.hx), Z = clamp(w, -o.hz, o.hz), d = hypot(u - X, w - Z); if (d >= r) continue;
    if (d > 1e-6) { u = X + (u - X) / d * r; w = Z + (w - Z) / d * r; } else if (o.hx - abs(u) < o.hz - abs(w)) u = (u < 0 ? -1 : 1) * (o.hx + r); else w = (w < 0 ? -1 : 1) * (o.hz + r);
    p.x = o.x + u * o.c + w * o.s; p.z = o.z - u * o.s + w * o.c;
  }
}
const atDoor = () => abs(me.x) < MAP.door.half && me.z - MOVE.radius < MAP.door.z + 0.15; // touching it: its front is 12 cm out
let leaving = false;
function enterArena() { leaving = true; keys.clear(); $('veil').textContent = 'Entering the arena…'; $('veil').classList.remove('gone'); location.href = 'index.html#match'; }
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // the browser's Back brings this page as it was left, at the door with the veil up
const keys = new Set(), WALK = { forward: 'f', back: 'b', left: 'l', right: 'r', sprint: 'run', leanLeft: 'leanL', leanRight: 'leanR' }, walkKey = (code) => WALK[actionOf(code)]; // the player's own keys, from Settings
function step(dt) {
  if (leaving) return;
  const f = keys.has('f') - keys.has('b'), s = keys.has('r') - keys.has('l'), l = hypot(f, s) || 1, aims = hub.held && gun.ads > 0.5, runs = keys.has('run') && !aims, v = runs ? MOVE.sprint : aims ? MOVE.aim : MOVE.walk, S = sin(me.yaw), C = cos(me.yaw), k = 1 - exp(-MOVE.accel * dt);
  me.vx += ((-S * f + C * s) / l * v - me.vx) * k; me.vz += ((-C * f - S * s) / l * v - me.vz) * k;
  for (let n = ceil(hypot(me.vx, me.vz) * dt / 0.15) || 1, i = 0; i < n; i++) { const p = { x: me.x + me.vx * dt / n, z: me.z + me.vz * dt / n }; pushOut(p, me.y); me.x = p.x; me.z = p.z; me.y = floorAt(p.x, p.z, me.y); }
  gun.sprint = runs && f > 0 && hypot(me.vx, me.vz) > 4 && gun.q <= 0; // a run lowers the blaster, a shot asked for raises it
  me.eye += (me.y + MOVE.eye - me.eye) * (1 - exp(-14 * dt)); me.lean += ((keys.has('run') ? 0 : keys.has('leanR') - keys.has('leanL')) - me.lean) * (1 - exp(-10 * dt));
  if (atDoor()) enterArena();
}
const inSolid = (x, y, z, r) => solids.some((o) => { if (y < o.y0 || y > o.y1) return false; const a = x - o.x, b = z - o.z; return o.r ? hypot(a, b) < o.r + r : abs(a * o.c - b * o.s) < o.hx + r && abs(a * o.s + b * o.c) < o.hz + r; });
function lookOut() { // the camera at the player's eye, leaning as in the game: 46 cm out, 7 cm down, 9 degrees over, and never into a wall
  const C = cos(me.yaw), S = sin(me.yaw), full = me.lean * 0.46; let L = 0; for (let i = 1; i <= 12; i++) { const l = full * i / 12; if (inSolid(me.x + C * l, me.eye, me.z - S * l, 0.12)) break; L = l; }
  camera.position.set(me.x + C * L, me.eye - abs(me.lean) * 0.07, me.z - S * L); camera.rotation.set(clamp(me.pitch + (hub.held ? gun.kickP * 0.02 : 0), -1.5, 1.5), me.yaw, -me.lean * 0.16); camera.updateMatrixWorld();
}
const zoneAt = (x, z) => ZONES.find((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);

Object.defineProperty(hub, 'leaving', { get: () => leaving, set: (v) => { leaving = v; }, enumerable: true });
Object.assign(hub, { floorAt, zoneAt, inSolid, keys, walkKey, step, lookOut, pushOut });
})();
