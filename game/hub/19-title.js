// Hub section 19: title. A plain script hub.html loads in order; its names go on the shared hub object.
(async function () {
'use strict';
const { $, abs, max, min, mix, Q4, round, sqrt, V3, MAP, decks, solids, camera, canvas, scene, U, app, bunkers, me, vmCam, vmScene, SPOTS, SWITCHES, TARGETS, HAZE, SUN, clock0, DETAIL, hubGroup, parts, timed, took, PIECES, RUNNERS, runTargets, setMoving, drill, stampShadows, floorAt, keys, lookOut, step, enterArena, zoneAt, inArea, pull, putAway, shoot, vmSun, advise, FLAGS, hint, lock, locked, onButton, orbit, show, TAGS, VIEWER, VIEWS } = hub;
/* ============================================================================
   19. TITLE
   The game's title screen, over the hub. Esc brings it back, and entering again
   goes on from where the player stands.
   ========================================================================== */
menu.at.set(-3.7, 0, 5.6); // on the paving south of the temple, with the temple behind
let paperPools;
Object.assign(quality, {
  apply() {
    this.level = settings.graphics === 'auto' ? this.auto : settings.graphics;
    parts.trees.setQuality(this.level);
    const high = this.level === 'high';
    U.uPaperSun.value = Number(high);
    if (high && !paperPools) hubGroup.add(paperPools = hub.buildPaperPools());
    if (paperPools) paperPools.visible = high;
    parts.templeTrim.visible = high;
    hub.setFinish(high);
  },
  note: ' In the hub, High adds a soft glow, sunbeams, lantern light, temple woodwork and more blossoms and koi. High shows more detail through the pond water. Select High before loading the hub to also get stone relief and sculpted roof tile ends.',
  speedNote: ' This limit is for matches; the hub uses its own frame pacing.',
});
Object.assign(menu, {
  cover() { drill.cancel(); keys.clear(); hub.talk.close(); putAway(true); hint(); clearTimeout(hub.placeTimer); $('place').classList.remove('on'); for (const id of ['cross', 'ammo']) $(id).hidden = true; },
  stage(on) { if (on && locked()) document.exitPointerLock(); if (atSpot) { atSpot = on; return; } if (drill.playScreens.includes(app.screen)) return; if (on) { Object.assign(this.hero, { vx: 0, vz: 0, pitch: 0, lean: 0 }).show(true); camera.fov = 40; camera.near = 0.08; camera.updateProjectionMatrix(); } },
  enter() { this.hide(); show('walk'); canvas.focus(); lock(); },
  pause() { if (!app.screen && !hub.leaving && !hub.graphicsLost) this.show('title'); }, // leaving the page or losing graphics frees the pointer too
});
menu.hero = hub.others.you;
if (!VIEWER) {
  $('enter').onclick = () => menu.enter(); fieldRow(NetShared.mapOf(settings.field).id);
}
// A spot’s menu stays over the field instead of moving the camera back to the temple.
let atSpot = false; const party = { mates: 0, rivals: 1 }, sizeOf = () => [party.mates + 1, party.rivals];
HINTS.spot = [['↑↓', 'Select'], ['← →', 'Change'], ['Enter', 'Confirm'], ['Esc', 'Step off']];
function drawSpot() {
  $('spotname').textContent = sizeOf().join(' v ');
  for (const b of document.querySelectorAll('#spot [data-n]')) b.setAttribute('aria-pressed', +b.dataset.n === party[b.parentElement.id]);
}
for (const b of document.querySelectorAll('#spot [data-n]')) b.onclick = () => { party[b.parentElement.id] = +b.dataset.n; drawSpot(); };
$('ready').onclick = () => { menu.hide(); enterArena(sizeOf().join('v')); };
$('stepoff').onclick = () => menu.enter();
hub.openSpot = (pad) => { atSpot = true; me.vx = me.vz = 0; if (hub.queue.available()) return hub.privateGame.open(pad); $('spotnote').textContent = `${document.querySelector('#skill [aria-pressed=true]').textContent} bots on ${NetShared.mapOf(settings.field).name}. The title screen changes both.`; drawSpot(); menu.show('spot'); };
quality.apply(); applySettings(); app.ready = true;
{ const room = /[#&]room=(wss?:[^&]+)/.exec(location.hash)?.[1]; if (room && !VIEWER) hub.others.join(room); } // before the shaders are ready, since a ticket lasts half a minute

// The picture starts at up to 2.2 million pixels, gives some up after 3 slow seconds and takes them back after `calm`
// steady ones. Each loss doubles that wait, so a machine at its limit does not swing between the two. When the smallest
// picture is no faster than the full one, something else holds the rate, such as a browser saving battery at 30 a second:
// then the full picture comes back and that rate becomes the goal.
let ratio = 1, share = 1, calm = 6, goal = 60, before = 0;
function pace() { // once a second
  goal = max(goal, min(fps, 60)); slow = fps < goal * 0.92 ? slow + 1 : 0; good = fps < goal * 0.96 ? 0 : good + 1;
  if (slow > 2) {
    slow = 0; if (share === 1) before = fps;
    if (share > 0.6) { share *= 0.86; calm = min(calm * 2, 96); } else if (fps < before * 1.1) { share = 1; calm = 6; goal = fps; } else return;
  } else if (good >= calm && share < 1) { share = min(1, share / 0.86); good = 0; } else return;
  fit();
}
function fit() { const w = innerWidth, h = innerHeight; ratio = min(devicePixelRatio || 1, 2, sqrt(2.2e6 / (w * h))) * share; hub.renderer.setPixelRatio(ratio); hub.renderer.setSize(w, h, false); hub.resizeFinish(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
Object.assign(hub, { fit }); // before the first call below: show() reads it
addEventListener('resize', fit);
let last = performance.now(), frames = 0, late = 0, since = 0, slow = 0, good = 0, fps = 0; const tagAt = new V3(), sunTurn = new Q4();
function frame(now) {
  if (hub.graphicsLost) return;
  requestAnimationFrame(frame); const gone = (now - last) / 1000, dt = min(gone, 0.05); last = now;
  hub.privateGame.resume();
  if (app.screen) { if (atSpot || drill.playScreens.includes(app.screen)) lookOut(dt, true); else menu.film(dt); hub.others.rest(dt); }
  else if (hub.view === 'walk') step(dt);
  else orbit.update();
  if (hub.view === 'walk' && !app.screen) { if (!drill.active) lookOut(dt); $('cross').hidden = !inArea(); hub.aimed = onButton(0, 0, 2.2, 0.3); hint(advise(now)); const z = zoneAt(me.x, me.z)?.name || ''; if (z !== hub.zone) { hub.zone = z; clearTimeout(hub.placeTimer); $('place').classList.toggle('on', !!z); if (z) { $('place').textContent = z; hub.placeTimer = setTimeout(() => $('place').classList.remove('on'), 3200); } } }
  if (hub.view === 'map') for (const { e, p } of TAGS) { tagAt.copy(p).project(camera); e.style.transform = `translate(${(tagAt.x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - tagAt.y * 0.5) * innerHeight}px) translate(-50%, -50%)`; }
  hub.others.draw(dt, hub.view === 'walk' && (!app.screen || atSpot));
  hub.field.draw(dt);
  U.uTime.value += dt; globalThis.U.uTime.value += dt;
  const drilling = drill.advance(gone);
  if (!drilling) for (let left = min(gone, 1); left > 1e-6; left -= 0.05) { const h = min(left, 0.05); runTargets(h); shoot(h); } // short steps, so a slow picture changes no shot
  hub.noteRange(gone);
  if (hub.stamp) { hub.stamp = false; stampShadows(); } drawDarts();
  if (hub.view === 'walk' && !app.screen) {
    const fov = hub.held ? mix(VIEWS.walk.fov + 4 * gun.run, BL[gun.id].ads, ss(0, 1, gun.ads)) : VIEWS.walk.fov; if (abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    $('cross').classList.toggle('aiming', hub.held && gun.ads > 0.5); $('ammo').hidden = !hub.held; if (hub.held) { const n = gun.s.mag + gun.s.chamber, t = gun.rel ? 'Reloading' : `${n} ${n === 1 ? 'dart' : 'darts'}`; if ($('ammo').textContent !== t) $('ammo').textContent = t; if (!drilling) gun.draw(dt); }
  }
  drill.draw();
  parts.lanterns.near(camera.position);
  for (const [m, d, p] of DETAIL) m.visible = camera.position.distanceTo(p) < d;
  scene.fog.density = hub.view === 'map' ? 0 : HAZE.density * (hub.view === 'walk' ? 1 : min(1, 77 / camera.position.distanceTo(orbit.target))); // thinner as you zoom out past the Hub view
  if (gone > 1.23 / 60) late++; // the match's rule at 60 a second
  frames++; if (!since) since = now, frames = late = 0; else if (now - since >= 1000) { fps = round(frames * 1000 / (now - since)); showRate(fps, late, 1); pace(); frames = late = 0; since = now; } // before drawing: a new picture size clears the canvas
  hub.updateAir(quality.level, hub.view, (now - clock0) / 1000, hub.held);
  audio?.ear(); hub.pond.prepare(quality.level, now / 1000); hub.renderPark();
  if (hub.held) { vmSun.position.copy(SUN.dir).applyQuaternion(sunTurn.copy(camera.quaternion).invert()); hub.renderer.autoClear = false; hub.renderer.clearDepth(); hub.renderer.render(vmScene, vmCam); hub.renderer.autoClear = true; }
}
if (hub.graphicsLost) return;
showLoading('Preparing the hub view…');
if (VIEWER) { $('views').hidden = $('fps').hidden = false; show('hub'); } else { const first = await account.first(); if (hub.graphicsLost) return; fit(); show('walk'); menu.show(first); menu.film(0); }
{ const t = performance.now(); await hub.renderer.compileAsync(scene, camera).catch(() => {}); took.compile = round(performance.now() - t); }
if (hub.graphicsLost) return;
timed('firstFrame', () => { hub.pond.prepare(quality.level, 0); hub.renderPark(); stampShadows(); }); finishLoading(); requestAnimationFrame(frame); if (!VIEWER) prefetchMatch();
hub.renderer.compileAsync(vmScene, vmCam).catch(() => {}); // behind the open page, so the blaster does not hold it up
if (FLAGS.includes('debug')) window.HUB = { others: hub.others, THREE, U, renderer: hub.renderer, scene, camera, orbit, hub: hubGroup, parts, me, keys, solids, decks, show, step, floorAt, zoneAt, TARGETS, SPOTS, MAP, RUNNERS, SWITCHES, PIECES, darts, gun, app, bunkers, WALLS, dartI, solve, BL, pull, putAway, shoot, inArea, fireDart, get held() { return hub.held; }, setMoving, runTargets, lookOut, took, drill, get moving() { return hub.moving; }, get fps() { return fps; }, get ratio() { return ratio; }, get share() { return share; }, total: performance.now() - clock0 };
})();
