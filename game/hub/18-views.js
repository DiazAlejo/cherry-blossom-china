// Hub section 18: views. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, abs, clamp, hypot, max, min, PI, V3, MAP, camera, canvas, app, me, SWITCHES, setMoving, keys, spotAt, walkKey, inArea, OrbitControls, pull, putAway, drill } = hub;
/* ============================================================================
   18. VIEWS
   ========================================================================== */
const FLAGS = location.hash.slice(1).split('&'), VIEWER = FLAGS.includes('views'); // hub.html#views shows the models without the title; #debug hands the page to the tests
const orbit = new OrbitControls(camera, canvas); Object.assign(orbit, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: PI * 0.495, minDistance: 1.5, maxDistance: 320, zoomToCursor: true });
const touch = matchMedia('(pointer: coarse)').matches, CONTROLS = 'Click to shoot · Hold right button to aim · R reload · 1–3 switch · G put away', LOOK = () => touch ? 'Drag to look around.' : `${locked() ? 'Move' : 'Click, then move'} the mouse to look. ${['forward', 'left', 'back', 'right'].map((a) => bindName(binds[a][0])).join(' ')} to walk, ${bindLabel('sprint')} to run, ${bindName(binds.leanLeft[0])} and ${bindName(binds.leanRight[0])} to lean, ${bindName(binds.talk[0])} to chat, ${bindName(binds.emote[0])} for emotes, Esc ${VIEWER ? 'to let go' : 'for the menu'}.`, ORBIT = touch ? 'Drag to turn, pinch to zoom.' : 'Drag to turn, scroll to zoom, right-drag to move.';
const VIEWS = {
  hub: { at: [2, 5.5, -5], from: [40, 34, 56], fov: 42, label: ORBIT }, above: { at: [1, 0, -34], from: [30, 196, 164], fov: 50, label: ORBIT }, map: { at: [1, 0, -13.6], from: [1, 242, -13.5], fov: 20, label: 'North is up. The field inside the net is a plain stand-in.' },
  temple: { at: [0, 11.2, 0], from: [19, 6, 36], fov: 42, close: true }, range: { at: [28.9, 0.45, -4], from: [28.9, 2.8, 12.45], fov: 66, close: true }, store: { at: [-24, 2.6, 0], from: [-6.5, 3.4, 12.5], fov: 50, close: true }, inside: { at: [-31.5, 1.3, -1.7], from: [-23.0, 2.3, -2.2], fov: 78, close: true }, walk: { get fov() { return settings.fov - 4; } }, // as in a match
};
const TAGS = [['Store', -28, 3, 0], ['Spawn', 0, 24, 0], ['Range', 28.9, 5, 4], ['3v3 arena', 0, 0, -37.7]].map(([t, ...p]) => { const e = document.createElement('span'); e.className = 'panel'; e.textContent = t; $('tags').append(e); return { e, p: new V3(...p) }; });
let view = '', zone = '', placeTimer = 0, said = '', aimed = false, refused = -1e9, entered = 0;
function hint(t = '') { if (t === said) return; said = t; $('hint').hidden = !t; $('hint').textContent = t; }
const locked = () => document.pointerLockElement === canvas, ray = new THREE.Raycaster(), spot = new THREE.Vector2(), eye = new V3();
const onButton = (x, y, reach, slack) => { ray.setFromCamera(spot.set(x, y), camera); return SWITCHES.some((p) => p.distanceTo(view === 'walk' ? eye.set(me.x, me.eye, me.z) : camera.position) < reach && ray.ray.distanceToPoint(p) < slack); }; // x, y in -1..1 across the picture; the reach is the soldier's in the walk
function advise(now) { // the line at the foot of the walk
  const news = hub.others.notice(now); if (news) return news;
  if (now - refused < 2600 && !hub.held) return 'Blasters come out only in the shooting area of the firing range.';
  if (drill.active) return 'V to stop the drill · R to reload';
  if (aimed) return `${locked() && !hub.held ? 'Click or press F' : 'Press F'} to ${hub.moving ? 'stop' : 'start'} the moving targets.`;
  if (!touch && drill.onLine()) return hub.held ? `${CONTROLS} · V drill` : 'V for a 30-second range drill · G to practise without a timer';
  if (hub.held) return hub.heldFor < 7 && !hub.away ? CONTROLS : ''; if (!touch && inArea()) return 'Press G to pull out your blaster.'; if (spotAt(me.x, me.z) >= 0) return 'Step off this spot and back on to play again.';
  if (me.z < MAP.north && me.z > MAP.field.z1) return hub.queue.available() ? 'Step on a green spot to play with your hub or join the public queue.' : 'Step on a green spot beside the net opening for a match with bots.';
  if (me.z < MAP.north + 7 && me.z >= MAP.north && abs(me.x) < 4.5) return 'The red gate leads to the playing field.';
  return locked() && now - entered > 8000 ? '' : LOOK();
}
function show(name) { // a narrow window steps back to fit the view in, or widens it where something stands behind the camera
  drill.cancel(); view = name; const o = VIEWS[name], walk = name === 'walk', narrow = max(1, 1.4 / camera.aspect); for (const b of document.querySelectorAll('#views button')) b.setAttribute('aria-pressed', b.dataset.view === name);
  camera.fov = o.close ? min(84, 2 * Math.atan(Math.tan(o.fov * PI / 360) * narrow) * 180 / PI) : o.fov; camera.near = walk || name === 'inside' ? 0.08 : 0.5; camera.updateProjectionMatrix(); orbit.enabled = !walk; orbit.enableRotate = name !== 'map'; $('tags').hidden = name !== 'map'; if (!walk) { $('cross').hidden = true; hub.others.you.show(false); } $('drill').hidden = name !== 'range'; keys.clear(); hub.talk.close(); me.lean = 0; aimed = false; zone = ''; putAway(true); $('ammo').hidden = true;
  $('place').classList.remove('on'); if (!walk) { document.exitPointerLock?.(); camera.position.set(...o.from); orbit.target.set(...o.at); orbit.maxPolarAngle = name === 'map' ? 0.001 : PI * 0.495; if (!o.close) camera.position.sub(orbit.target).multiplyScalar(narrow).add(orbit.target); orbit.update(); }
  entered = performance.now(); hint(walk ? LOOK() : o.label); hub.fit();
}
for (const b of document.querySelectorAll('#views button')) b.onclick = () => { b.blur(); show(b.dataset.view); if (b.dataset.view === 'walk') lock(); };
function lock() { if (!touch) askLock(settings.rawMouse).catch(() => askLock(false)).catch(() => {}); } // some browsers refuse the raw mouse
$('drill').onclick = () => { $('drill').blur(); setMoving(!hub.moving); };
canvas.addEventListener('click', (e) => {
  if (view === 'walk') { if (!touch && !locked()) lock(); else if (aimed && !hub.held && !drill.active) setMoving(!hub.moving); }
  else if (view === 'range' && hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5 && onButton(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2, 30, 0.12)) setMoving(!hub.moving);
});
document.addEventListener('pointerlockchange', () => { if (locked()) { if (app.screen) document.exitPointerLock(); return; } keys.clear(); app.mouse = 0; if (!VIEWER) menu.pause(); else drill.cancel(); });
canvas.addEventListener('mousedown', (e) => { const k = view === 'walk' && locked() && walkKey(`Mouse${e.button}`); if (k) keys.add(k); if (!hub.held || !locked()) return; app.mouse |= 1 << e.button; if (e.button === 0) gun.press(); }); addEventListener('mouseup', (e) => { keys.delete(walkKey(`Mouse${e.button}`)); app.mouse &= ~(1 << e.button); }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
let dragging = false, downAt = [0, 0]; canvas.addEventListener('pointerdown', (e) => { dragging = true; downAt = [e.clientX, e.clientY]; }); for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { dragging = false; });
addEventListener('pointermove', (e) => {
  const captured = locked();
  if (app.screen || view !== 'walk' || !(dragging || captured)) return;
  if (hub.held) turnMouse(me, e, hipLook(captured) * (gun.ads > 0.5 ? scopedLook(camera.fov) : 1));
  else turnMouse(me, e, (captured ? 0.0022 : 0.004) * settings.look, Infinity);
});
// A screen that is up has already taken the key: game/ui/settings-screen.js listens first.
addEventListener('keydown', (e) => { if (!VIEWER && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { if (e.code === 'Escape') return menu.pause(); if (press(e.code)) return; }
  if (e.code === 'KeyF' && !e.repeat && !e.metaKey && !e.ctrlKey && !drill.active && (aimed || view === 'range')) setMoving(!hub.moving);
  if (view === 'walk' && !e.repeat && !e.metaKey && !e.ctrlKey) { if (e.code === 'KeyV' && !e.altKey) { if (drill.active) drill.cancel(); else if (drill.setup()) e.preventDefault(); return; }
    if (e.code === 'KeyG') { if (hub.held) { drill.cancel(); putAway(); } else if (!pull()) refused = performance.now(); }
    else if (hub.held && !hub.away) { if (e.code === 'KeyR') gun.reload(); else if (e.code === 'Enter') gun.press(); else { const id = ['gun1', 'gun2', 'gun3'].findIndex((a) => bound(a, e.code)); if (id >= 0) { gun.swap(id); return; } } } }
  if (view !== 'walk' || e.metaKey || e.ctrlKey || !walkKey(e.code)) return; keys.add(walkKey(e.code)); e.preventDefault(); }); addEventListener('keyup', (e) => keys.delete(walkKey(e.code))); addEventListener('blur', () => { keys.clear(); app.mouse = 0; dragging = false; });

Object.defineProperty(hub, 'placeTimer', { get: () => placeTimer, set: (v) => { placeTimer = v; }, enumerable: true });
Object.defineProperty(hub, 'view', { get: () => view, set: (v) => { view = v; }, enumerable: true });
Object.defineProperty(hub, 'aimed', { get: () => aimed, set: (v) => { aimed = v; }, enumerable: true });
Object.defineProperty(hub, 'zone', { get: () => zone, set: (v) => { zone = v; }, enumerable: true });
Object.assign(hub, { hint, locked, show, lock, VIEWER, onButton, advise, orbit, TAGS, VIEWS, FLAGS });
})();
