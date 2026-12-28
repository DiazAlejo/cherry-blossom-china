// Hub section 17d: recording practice. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, me, app, keys, camera, TARGETS } = hub;
/* ============================================================================
   17d. RECORDING PRACTICE
   One round is the time the blaster is out. It keeps the same log as a match,
   with where you stood and looked at every step and the keys you held. The step
   replay is for matches: a round here is read from its log.
   ========================================================================== */
let round = null, log = null, mouse = [0, 0], was = '', move = '';
const at4 = (v) => Math.round(v * 1e4) / 1e4, held = () => [...keys, ...['fire', 'aim'].filter((_, i) => app.mouse & [1, 4][i])].sort();
// a target is named by its kind and its place among them, from the line outward as the map lists them
function landsOn(d) {
  if (d.st === 2) return { field: true }; if (d.st !== 4 && d.st !== 3) return { gone: true };
  const i = TARGETS.findIndex((t) => t.parts.some((p) => p.group === d.who.m)); return i < 0 ? { stand: true } : { target: TARGETS[i].kind, number: i };
}
function finish() { if (!round) return; round.log = log.events; const done = round; round = null; record.mark(); if (done.steps.length > 1) record.keep(done); }
record.ends = finish; record.writing = () => !!round;
// after a picture's short steps; gone is the time they add up to
function noteRange(gone) {
  if (!record.on || !hub.held || app.screen) { finish(); return; }
  if (!round) { round = { where: 'range', columns: ['seconds', 'x', 'y', 'z', 'yaw', 'pitch', 'aiming', 'mouse across', 'mouse down'], steps: [], inputs: [], log: [] }; log = new RoundLog(); was = move = ''; mouse = [0, 0]; record.mark(); }
  log.step(gone); round.steps.push([gone, me.x, me.y, me.z, me.yaw, me.pitch, gun.ads].map(at4).concat(mouse)); mouse = [0, 0];
  const now = held(), said = now.join(); if (said !== was) { was = said; round.inputs.push([round.steps.length, 'hold', now]); }
  const v = Math.hypot(me.vx, me.vz), doing = gun.rel ? 'reloading' : v > 4.5 ? 'running' : v > 0.3 ? 'walking' : 'standing'; if (doing !== move) { move = doing; log.add('move', { who: 0, to: doing, at: place3(me) }); }
  log.darts(landsOn);
}
addEventListener('mousemove', (e) => { if (round && !app.screen) { mouse[0] += e.movementX; mouse[1] += e.movementY; } });
addEventListener('keydown', (e) => { if (round && !e.repeat && !app.screen && (actionOf(e.code) || e.code === 'KeyG')) round.inputs.push([round.steps.length, 'key', e.code]); });
function offerRangeSave(reload) {
  finish();
  if (!record.unsaved) return;
  const save = document.createElement('button');
  save.type = 'button'; save.dataset.recsave = '';
  save.onclick = () => { record.save(); reload.focus(); };
  reload.before(save); record.draw(); save.focus();
}
Object.assign(hub, { noteRange, offerRangeSave });
})();
