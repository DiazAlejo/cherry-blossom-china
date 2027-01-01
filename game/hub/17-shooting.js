// Hub section 17: shooting. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, clamp, hypot, max, M4, V3, MAP, solids, scene, app, bunkers, me, stance, vmScene, FIG, TARGETS, SUN, meshesOf, hitPiece, inSolid, zoneAt } = hub;
/* ============================================================================
   17. SHOOTING
   The game's blaster, hands and darts, for practice. The blaster comes out only
   inside the shooting area and goes away by itself on the way out of it.
   ========================================================================== */
// Soldiers are green in the hub; a team's color is for matches.
const green = (p) => FIG.bodySlots.forEach((s, i) => dab(p, s, FIG.teams.green[i], FIG.slots[s]));
{ const p = game.you.paint = newPaint(); FIG.slots.forEach((s, i) => dab(p, i, s.color, s)); green(p); } // for the hands
const vmSun = new THREE.DirectionalLight(SUN.color, 1.6), HAND = NetShared.SWAP / 2; vmScene.add(vmSun); vmScene.environment = scene.environment; // HAND: seconds to pull the blaster out, and to put it away
let held = false, away = false, heldFor = 0;
const inArea = () => zoneAt(me.x, me.z)?.id === 'shooting';
function pull() { // false outside the shooting area
  if (!inArea()) return false; if (held) return true; wake(); gun.refill(); gun.ads = gun.run = 0; held = true; away = false; heldFor = 0;
  gun.swapT = HAND; gun.swapped = true; audio.mag(2); return true; // the second half of the game's change of blaster: up from below the view
}
function putAway(now = false) { if (now) { held = app.active = false; app.mouse = 0; return; } if (!held || away) return; away = true; app.mouse = gun.q = gun.rel = gun.rack = 0; gun.swapT = 2 * HAND - max(0, gun.swapT); gun.swapped = true; audio?.mag(2); }
const drawn = () => { if (!held) return 0; const t = max(0, gun.swapT) / HAND; return clamp(away ? t - 1 : 1 - t); }; // 0 put away .. 1 in the hands
function shoot(dt, canFire = true) {
  if (held) {
    if (!inArea()) putAway(); app.active = !away; heldFor += dt; stance.lean = me.lean; gun.s.spare = 1; // practice never runs out of magazines
    gun.tick(dt, !away && canFire); if (away && gun.swapT <= HAND) putAway(true);
  }
  stepDarts(dt);
}
// Darts meet the real surfaces of these. A solid says where to look; the regions hold what no walker reaches: the roof, and the sand bank with its boards.
WALLS.push(...meshesOf('range', 'practice', 'temple', 'storeShell', 'grounds').filter((m) => !/paving|turf/.test(m.name))); for (const m of WALLS) m.geometry.computeBoundingSphere();
for (const o of solids) reg({ ...o }, o.r ?? hypot(o.hx, o.hz));
{ const { x0, x1, line, back, end } = MAP.range, region = (z0, z1, y0, y1) => reg({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2 + 0.8, hz: (z1 - z0) / 2, c: 1, s: 0, y0, y1, deep: true }, 10); region(line - 1.6, back + 1.6, 2.6, 7); region(end - 0.4, end + 3.6, 0, 5);
  for (const x of [x0 + 0.42, x1 - 0.42]) reg({ x, z: (line + end) / 2 + 1, hx: 0.4, hz: (line - end) / 2 - 2.6, c: 1, s: 0, y0: 0, y1: 1.3, deep: true }, 14); // the distance boards
  for (const t of TARGETS) if (!t.run && t.kind !== 'round') { const { x, z } = t.group.position; reg({ x, z, hx: 1.1, hz: 0.5, c: 1, s: 0, y0: 0, y1: 2.3, deep: true }, 2); for (const m of t.still.group.children) { m.geometry.computeBoundingSphere(); WALLS.push(m); } }
}
{ // The blaster is held in front of the eye, so its muzzle can reach into a wall. gun.fire asks bunkerHit and then fires from this side of it.
  const { bunkerHit } = globalThis; globalThis.bunkerHit = (x, y, z) => bunkerHit(x, y, z) || inSolid(x, y, z, 0);
}
for (const t of TARGETS) {
  const spot = { c: 1, s: 0, rad: 1.1, h: 2.4, moves: true }, back = new M4(), q = new V3(), knock = { gong: 'steel', plates: 'steel' }[t.kind] ?? 'wood';
  for (const p of t.parts) bunkers.push({ ...spot, knock, kind: { geo: p.shade }, m: p.group, target: t, get x() { return p.group.matrixWorld.elements[12]; }, get z() { return p.group.matrixWorld.elements[14]; }, struck: (d) => hitPiece(p, d),
    inside(x, y, z) { if (p.down) return null; q.set(this.x + x, y, this.z + z).applyMatrix4(back.copy(p.group.matrixWorld).invert()).add(p.home); return p.hit(q.x, q.y - p.lift, q.z) ? [0, 0, 1] : null; } });
  if (t.run) bunkers.push({ ...spot, knock: 'steel', kind: { geo: t.still.shade }, m: t.still.group, get x() { return t.group.position.x; }, get z() { return t.group.position.z; }, inside: (x, y, z) => y < 0.2 && abs(x) < 0.34 && abs(z) < 0.34 ? [0, 0, 1] : null });
}

Object.defineProperty(hub, 'held', { get: () => held, set: (v) => { held = v; }, enumerable: true });
Object.defineProperty(hub, 'heldFor', { get: () => heldFor, set: (v) => { heldFor = v; }, enumerable: true });
Object.defineProperty(hub, 'drawn', { get: drawn, enumerable: true });
Object.defineProperty(hub, 'away', { get: () => away, set: (v) => { away = v; }, enumerable: true });
Object.assign(hub, { inArea, putAway, pull, green, shoot, vmSun });
})();
