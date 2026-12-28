// Hub section 16: walk. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, abs, ceil, clamp, cos, exp, hypot, min, sin, MAP, MOVE, ZONES, decks, solids, camera, PODIUM, me } = hub;
/* ============================================================================
   16. WALK
   ========================================================================== */
me.y = PODIUM.y; me.eye = PODIUM.y + MOVE.eye;
const ground = NetShared.hubGround(solids, decks), floorAt = (x, z, y) => NetShared.floorAt(x, z, y, ground);
const spotAt = (x, z) => MAP.spots.xs.findIndex((s) => hypot(x - s, z - MAP.spots.z) < MAP.spots.r); // -1 on none
let onSpot = -1; // stepping onto a spot opens its menu once; standing on it does not open it again
let leaving = false;
function enterArena(size) { // '2v1' is two on your side against one
  leaving = true; keys.clear(); $('veil').textContent = 'Entering the arena…'; $('veil').classList.remove('gone'); location.href = `index.html#match&size=${size}${hub.FLAGS.includes('debug') ? '&debug' : ''}`; // the tests read the match's names only with debug, so it carries the flag
}
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // the browser's Back brings this page as it was left, with the veil up
const keys = new Set(), WALK = { forward: 'f', back: 'b', left: 'l', right: 'r', sprint: 'run', leanLeft: 'leanL', leanRight: 'leanR' }, walkKey = (code) => WALK[actionOf(code)]; // the player's own keys, from Settings
const walker = NetShared.emptyMove(), ask = { seq: 0 }, place = { ...NetShared.HUB_BOUNDS, ground };
function step(dt) {
  if (leaving) return;
  const f = keys.has('f') - keys.has('b'), s = keys.has('r') - keys.has('l'), l = hypot(f, s) || 1, aims = hub.held && gun.ads > 0.5, runs = keys.has('run') && !aims, pace = 127 / l * (aims ? MOVE.aim / MOVE.walk : 1);
  Object.assign(ask, { forward: f * pace, right: s * pace, yaw: me.yaw, pitch: me.pitch, buttons: (runs ? 1 : 0) | (keys.has('leanL') ? 32 : 0) | (keys.has('leanR') ? 64 : 0) });
  if (!hub.others.walk(dt, ask)) { // alone: the same step, taken here at once
    walker.x = me.x; walker.z = me.z; walker.vx = me.vx; walker.vz = me.vz; walker.hop = me.y; NetShared.step(walker, ask, dt, place, walker, 'hub');
    me.x = walker.x; me.z = walker.z; me.vx = walker.vx; me.vz = walker.vz; me.y = walker.hop;
  }
  gun.sprint = runs && f > 0 && hypot(me.vx, me.vz) > 4 && gun.q <= 0; // a run lowers the blaster, a shot asked for raises it
  me.eye += (me.y + MOVE.eye - me.eye) * (1 - exp(-14 * dt)); me.lean += ((keys.has('run') ? 0 : keys.has('leanR') - keys.has('leanL')) - me.lean) * (1 - exp(-10 * dt));
  const spot = spotAt(me.x, me.z); if (spot !== onSpot) { onSpot = spot; if (spot >= 0) hub.openSpot(); }
}
const inSolid = (x, y, z, r) => solids.some((o) => { if (y < o.y0 || y > o.y1) return false; const a = x - o.x, b = z - o.z; return o.r ? hypot(a, b) < o.r + r : abs(a * o.c - b * o.s) < o.hx + r && abs(a * o.s + b * o.c) < o.hz + r; });
// The camera stands behind the soldier's right shoulder, and goes to the eye while the blaster is out: practice is for matches, which are in first person.
const BEHIND = { back: 2.7, side: 0.45, menu: -0.9, up: 0.14, wall: 0.2, floor: 0.2, high: 0.95, ease: 6, hides: 0.8 }; // metres; menu: the side while a spot's menu is up, which puts the soldier clear of its words; high: the most it rises over the eye, which keeps it under every ceiling; ease: per second, how fast it moves back out from a wall; hides: nearer than this to the eye it would be inside the soldier
const blocked = (x, y, z, r) => inSolid(x, y, z, r) || decks.some((o) => { const a = x - o.x, b = z - o.z; return y < o.top + BEHIND.floor && abs(a * o.c - b * o.s) < o.hx && abs(a * o.s + b * o.c) < o.hz; });
function clear(x, y, z, dx, dy, dz, far, r) { // how many of the `far` metres along a direction are free of walls, tried every few centimetres so none is stepped over
  const n = ceil(far / 0.06); for (let i = 1; i <= n; i++) { const l = far * i / n; if (blocked(x + dx * l, y + dy * l, z + dz * l, r)) return far * (i - 1) / n; } return far;
}
let boom = BEHIND.back, shoulder = BEHIND.side; // how far behind the soldier the camera is, and how far to the right
function lookOut(dt = 1, atMenu = false) {
  shoulder += ((atMenu ? BEHIND.menu : BEHIND.side) - shoulder) * (1 - exp(-BEHIND.ease * dt));
  const C = cos(me.yaw), S = sin(me.yaw), out = hub.drawn, away = 1 - out; // at the eye it leans as in the game: 46 cm out, 7 cm down, 9 degrees over
  const lean = me.lean * NetShared.LEAN.side * out, side = shoulder * away + lean, way = side < 0 ? -1 : 1, y = me.eye + BEHIND.up * away - abs(me.lean) * NetShared.LEAN.drop * out;
  const L = way * clear(me.x, y, me.z, way * C, 0, -way * S, abs(side), 0.12), x = me.x + C * L, z = me.z - S * L;
  const flat = cos(me.pitch), dx = S * flat, dy = -sin(me.pitch), dz = C * flat, feet = me.eye - MOVE.eye;
  let far = BEHIND.back; if (dy > 0) far = min(far, (BEHIND.high - BEHIND.up) / dy); else if (dy < 0) far = min(far, (y - feet - BEHIND.floor) / -dy);
  far = clear(x, y, z, dx, dy, dz, far, BEHIND.wall); boom = far < boom ? far : boom + (far - boom) * (1 - exp(-BEHIND.ease * dt)); // in at once, or the wall would fill the view
  const l = boom * away; camera.position.set(x + dx * l, y + dy * l, z + dz * l); camera.rotation.set(clamp(me.pitch + (hub.held ? gun.kickP * 0.02 : 0), -1.5, 1.5), me.yaw, -me.lean * 0.16 * out); camera.updateMatrixWorld();
  hub.others.you.hidden = hypot(camera.position.x - me.x, camera.position.y - me.eye, camera.position.z - me.z) < BEHIND.hides;
}
const zoneAt = (x, z) => ZONES.find((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);

Object.defineProperty(hub, 'leaving', { get: () => leaving, set: (v) => { leaving = v; }, enumerable: true });
Object.assign(hub, { enterArena, spotAt, floorAt, zoneAt, inSolid, keys, walkKey, step, lookOut });
})();
