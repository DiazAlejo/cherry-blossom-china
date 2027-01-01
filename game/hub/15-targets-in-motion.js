// Hub section 15: targets in motion. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, abs, clamp, hypot, min, mix, PI, sin, sqrt, V3, MAP, U, MOVERS, TARGETS, sun } = hub;
/* ============================================================================
   15. TARGETS IN MOTION
   One button for all: the targets on rails run between their ends until it is
   pressed again, then roll home. They advance in even steps of time, so they run
   alike on every machine; what is drawn lies between the last two steps.
   ========================================================================== */
const RUNNERS = TARGETS.filter((t) => t.run).map(({ group, run }) => ({ ...run, group })), TICK = 1 / 60, PUSH = 5; // PUSH: metres a second gained or lost each second
let moving = false, rolling = false, owed = 0;
function setMoving(on) {
  moving = on; U.uMoving.value = on ? 1 : 0; if (on) { rolling = true; for (const r of RUNNERS) r.goal = 0; }
  $('drill').setAttribute('aria-pressed', on); $('drill').textContent = on ? 'Stop the moving targets' : 'Start the moving targets';
}
function roll(r) { // one tick toward the goal, never faster than it can still brake from
  r.was = r.at; const to = moving ? r.ends[r.goal] : r.home, d = to - r.at, want = Math.sign(d) * min(r.top, sqrt(1.6 * PUSH * abs(d))); r.v += clamp(want - r.v, -PUSH * TICK, PUSH * TICK);
  if (d * r.v >= 0 && abs(r.v * TICK) >= abs(d)) { r.at = to; r.v = 0; if (moving) r.goal = 1 - r.goal; } else r.at += r.v * TICK;
}
function advanceTargets() {
  if (rolling) RUNNERS.forEach(roll);
  if (struck) react();
}
function poseTargets(fraction) {
  for (const r of RUNNERS) { r.group.position[r.axis] = mix(r.was, r.at, fraction); r.group.updateMatrixWorld(true); }
  for (const p of PIECES) { p.group.rotation.x = mix(p.was.a, p.a, fraction); p.group.position.lerpVectors(p.was.at, p.at, fraction); p.group.updateMatrixWorld(true); }
  if (!moving && RUNNERS.every((r) => r.at === r.home && r.was === r.home)) rolling = false;
  stamp = true;
}
function runTargets(dt) {
  if (!rolling && !struck) return;
  for (owed += dt; owed >= TICK; owed -= TICK) advanceTargets();
  poseTargets(owed / TICK);
}
function tickTargets() {
  advanceTargets();
  poseTargets(1); // collision sees this step's pose, never the interpolated pose of a picture
}
function resetTargets() {
  owed = 0;
  struck = false;
  for (const r of RUNNERS) { r.at = r.was = r.home; r.v = 0; }
  for (const p of PIECES) {
    Object.assign(p, { a: 0, w: 0, down: false, live: false, up: 0 });
    p.at.copy(p.home); p.v.set(0, 0, 0); p.was.a = 0; p.was.at.copy(p.home);
  }
  poseTargets(1);
}

/* What a dart does to each piece. a is its turn about its foot, w how fast that turns, at and v its place and speed.
   A fallen piece stands up again 2 seconds after the last of its target fell, or 8 seconds after the last hit. */
const PIECES = TARGETS.flatMap((t) => t.parts), FLAT = -1.45, RISE = 0.6; let struck = false, stamp = true;
for (const p of PIECES) Object.assign(p, { a: 0, w: 0, at: p.group.position.clone(), home: p.group.position.clone(), v: new V3(), was: { a: 0, at: p.group.position.clone() }, down: false, up: 0, tall: p.target.kind === 'post' ? 1.4 : 0.12 });
const ACTS = {
  tip: { hit(p) { p.down = true; p.w = -1.8; }, tick(p) { p.w -= 9.81 / p.tall * sin(-p.a) * TICK; p.a += p.w * TICK; if (p.a < FLAT) { p.a = FLAT; p.w = p.w < -1 ? p.w * -0.25 : 0; } return p.w !== 0; } },
  swing: { hit(p) { p.w -= 2.4; }, tick(p) { p.w += (-14 * p.a - 0.9 * p.w) * TICK; p.a += p.w * TICK; return settled(p, 0.004); } },
  shake: { hit(p) { p.w -= 1.4; }, tick(p) { p.w += (-700 * p.a - 9 * p.w) * TICK; p.a += p.w * TICK; return settled(p, 0.001); } },
  tumble: {
    hit(p, d) { p.down = true; p.v.set(d.v.x * 0.06, 1.3, min(-2.4, d.v.z * 0.09)); p.w = -7; },
    tick(p) {
      const r = p.home.y - 1.015; p.v.y -= 9.81 * TICK; p.at.addScaledVector(p.v, TICK); p.a += p.w * TICK;
      if (p.at.y < r) { p.at.y = r; p.v.y = p.v.y < -0.8 ? p.v.y * -0.35 : 0; p.v.x *= 0.95; p.v.z *= 0.95; p.w = p.v.z / r; } // on the lawn it rolls to a stop
      if (hypot(p.v.x, p.v.y, p.v.z) < 0.08 && p.at.y === r) { p.v.set(0, 0, 0); p.w = 0; return false; } return true;
    },
  },
};
function settled(p, least) { if (abs(p.a) < least && abs(p.w) < least * 8) p.a = p.w = 0; return p.w !== 0; }
function hitPiece(p, d) { // called as a dart strikes
  const t = p.target; ACTS[p.act].hit(p, d); p.live = struck = true; t.quiet = 0; $('hit').animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], 450);
}
function react() { // one tick
  struck = false;
  for (const p of PIECES) {
    p.was.a = p.a; p.was.at.copy(p.at);
    if (p.up) { // on its way back: a doll hops onto its shelf, the rest swing up
      p.up += TICK / RISE; const k = min(p.up, 1), e = k * k * (3 - 2 * k); p.a = p.from.a * (1 - e); p.at.lerpVectors(p.from.at, p.home, e); if (p.act === 'tumble') p.at.y += sin(k * PI) * 0.5; if (k === 1) { p.up = 0; p.down = false; p.a = 0; p.at.copy(p.home); } struck = true;
    } else if (p.live) { p.live = ACTS[p.act].tick(p); struck = true; } else if (p.down) struck = true;
  }
  for (const t of TARGETS) {
    const fallen = t.parts.filter((p) => p.down && !p.up); if (!fallen.length || fallen.some((p) => p.live)) continue; t.quiet += TICK;
    if (t.quiet > (fallen.length === t.parts.length ? 2 : 8)) for (const p of fallen) { p.up = 1e-6; p.w = 0; p.a %= 2 * PI; p.from = { a: p.a, at: p.at.clone() }; }
  }
}
// The hub's shadow map is drawn once. The piece of it that moving targets can touch is kept aside without them; each time
// they move, that piece is put back and only they are drawn over it.
const stampShadows = (() => {
  const shades = new THREE.Scene(), mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.BackSide }); shades.matrixWorldAutoUpdate = false;
  for (const { shade, group } of MOVERS) { const m = new THREE.Mesh(shade, mat); m.matrixAutoUpdate = false; m.matrixWorld = group.matrixWorld; m.frustumCulled = false; shades.add(m); }
  let still, area, at;
  return () => {
    const { map, camera: eye } = sun.shadow; if (!map) return;
    if (!still) {
      const box = new THREE.Box2(), v = new V3(), { x0, x1, line, end } = MAP.range; for (const x of [x0, x1]) for (const y of [0, 2.4]) for (const z of [end, line]) { v.set(x, y, z).project(eye); box.expandByPoint(new THREE.Vector2((v.x * 0.5 + 0.5) * map.width, (v.y * 0.5 + 0.5) * map.height)); }
      box.min.floor().clampScalar(0, map.width); box.max.ceil().clampScalar(0, map.width); const size = box.getSize(new THREE.Vector2()); still = new THREE.WebGLRenderTarget(size.x, size.y); still.depthTexture = new THREE.DepthTexture(size.x, size.y, map.depthTexture.type); hub.renderer.initRenderTarget(still);
      at = box.min; area = new THREE.Box2(new THREE.Vector2(), size); hub.renderer.copyTextureToTexture(map.depthTexture, still.depthTexture, box);
    } else hub.renderer.copyTextureToTexture(still.depthTexture, map.depthTexture, area, at);
    hub.renderer.autoClear = false; hub.renderer.setRenderTarget(map); hub.renderer.render(shades, eye); hub.renderer.setRenderTarget(null); hub.renderer.autoClear = true;
  };
})();

Object.defineProperty(hub, 'moving', { get: () => moving, set: (v) => { moving = v; }, enumerable: true });
Object.defineProperty(hub, 'stamp', { get: () => stamp, set: (v) => { stamp = v; }, enumerable: true });
Object.assign(hub, { hitPiece, setMoving, runTargets, tickTargets, resetTargets, targetStep: TICK, stampShadows, RUNNERS, PIECES });
})();
