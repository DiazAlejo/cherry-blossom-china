// Hub section 16: walk. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, abs, clamp, cos, exp, hypot, sin, MAP, MOVE, ZONES, decks, solids, camera, PODIUM, me } = hub;
/* ============================================================================
   16. WALK
   ========================================================================== */
me.y = PODIUM.y; me.eye = PODIUM.y + MOVE.eye;
const floorAt = (x, z, y) => NetShared.floorAt(x, z, y, decks), pushOut = (p, y) => NetShared.clearSolids(p, y, solids);
const spotAt = (x, z) => MAP.spots.xs.findIndex((s) => hypot(x - s, z - MAP.spots.z) < MAP.spots.r); // -1 on none
let onSpot = -1; // stepping onto a spot opens its menu once; standing on it does not open it again
let leaving = false;
function enterArena(size = '') { // size: '2v1' for two on your side against one, and three a side without it
  leaving = true; keys.clear(); $('veil').textContent = 'Entering the arena…'; $('veil').classList.remove('gone'); location.href = `index.html#match${size && `&size=${size}`}${hub.FLAGS.includes('debug') ? '&debug' : ''}`; // the tests read the match's names only with debug, so it carries the flag
}
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // the browser's Back brings this page as it was left, with the veil up
const keys = new Set(), WALK = { forward: 'f', back: 'b', left: 'l', right: 'r', sprint: 'run', leanLeft: 'leanL', leanRight: 'leanR' }, walkKey = (code) => WALK[actionOf(code)]; // the player's own keys, from Settings
const walker = NetShared.emptyMove(), ask = { seq: 0 }, place = { ...NetShared.HUB_BOUNDS, solids, decks };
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
  if (me.z < MAP.entrance) return enterArena(); // only the gate leads that far north
  const spot = spotAt(me.x, me.z); if (spot !== onSpot) { onSpot = spot; if (spot >= 0) hub.openSpot(); }
}
const inSolid = (x, y, z, r) => solids.some((o) => { if (y < o.y0 || y > o.y1) return false; const a = x - o.x, b = z - o.z; return o.r ? hypot(a, b) < o.r + r : abs(a * o.c - b * o.s) < o.hx + r && abs(a * o.s + b * o.c) < o.hz + r; });
function lookOut() { // the camera at the player's eye, leaning as in the game: 46 cm out, 7 cm down, 9 degrees over, and never into a wall
  const C = cos(me.yaw), S = sin(me.yaw), full = me.lean * 0.46; let L = 0; for (let i = 1; i <= 12; i++) { const l = full * i / 12; if (inSolid(me.x + C * l, me.eye, me.z - S * l, 0.12)) break; L = l; }
  camera.position.set(me.x + C * L, me.eye - abs(me.lean) * 0.07, me.z - S * L); camera.rotation.set(clamp(me.pitch + (hub.held ? gun.kickP * 0.02 : 0), -1.5, 1.5), me.yaw, -me.lean * 0.16); camera.updateMatrixWorld();
}
const zoneAt = (x, z) => ZONES.find((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);

Object.defineProperty(hub, 'leaving', { get: () => leaving, set: (v) => { leaving = v; }, enumerable: true });
Object.assign(hub, { enterArena, spotAt, floorAt, zoneAt, inSolid, keys, walkKey, step, lookOut, pushOut });
})();
