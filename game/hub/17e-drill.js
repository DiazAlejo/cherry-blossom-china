// Hub section 17e: a local timed drill, over the same targets and darts as free practice.
(function () {
'use strict';
const { $, V3, MAP, me, camera, TARGETS, inArea, pull, tickTargets, resetTargets, targetStep, setMoving, shoot, lookOut } = hub;
const SECONDS = 30, TICKS = Math.round(SECONDS / targetStep), SETTLE = Math.round(2 / targetStep);
const { bands, band } = PracticeDistance;
const onLine = () => inArea() && me.z <= MAP.range.line + 2.5;
const playScreens = ['range-setup', 'range-result'];
const tally = (fired, hits) => `${fired} fired · ${hits} ${hits === 1 ? 'target' : 'targets'} hit`;
const metres = (n) => `${n.toFixed(1)} m`;
const marker = $('range-marker'), at = new V3(), above = { post: 2.16, gong: 1.9, plates: 1.4, daruma: 1.45, round: 0.54 };
const rows = $('range-list').querySelector('tbody');
const text = (id, value) => { const e = $(id); if (e.textContent !== value) e.textContent = value; };
let drill = null, distance = 'all', blaster = 0;

function pickDistance(id) {
  distance = id;
  for (const b of $('range-distance').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.band === id);
}
function pickBlaster(id) {
  blaster = id;
  for (const [i, b] of [...$('range-blaster').querySelectorAll('button')].entries()) b.setAttribute('aria-pressed', i === id);
}
for (const b of $('range-distance').querySelectorAll('button')) b.onclick = () => pickDistance(b.dataset.band);
for (const { id, name } of BL) {
  const b = document.createElement('button'); b.textContent = name.split(' ').at(-1); b.onclick = () => pickBlaster(id); $('range-blaster').append(b);
}
function setup(fromResult = false) {
  if (!onLine() || drill) return false;
  const offer = PracticeDistance.read();
  $('range-offer').hidden = !offer;
  if (offer) text('range-offer', `${bands[offer]} is suggested: you took more tags than you gave at this distance in your last match.`);
  if (!fromResult) { pickDistance(offer ?? 'all'); pickBlaster(gun.id); }
  forgetResult(); menu.show('range-setup');
  return true;
}
function forgetResult() {
  rows.replaceChildren(); text('range-result-tally', ''); $('range-list').hidden = true;
}
function begin(id = distance, bl = blaster) {
  if (drill || !onLine()) return false;
  const selected = TARGETS.filter((t) => id === 'all' || band(t.distance) === id);
  if (!selected.length) return false;
  if (app.screen) menu.enter();
  hub.putAway(true);
  gun.id = bl; pull();
  clearDarts(); resetTargets();
  drill = { selected, cursor: -1, target: null, turn: 0, hits: 0, shots: [], pending: [], owed: 0, ticks: 0, ready: false, wasMoving: hub.moving, last: null };
  setMoving(true); markNext(drill);
  $('range-hud').hidden = false;
  gun.onFire = (dart) => {
    const d = drill, p = d.target.group.position;
    const shot = { distance: Math.hypot(p.x - dart.from.x, p.z - dart.from.z), hit: false };
    d.shots.push(shot); d.pending.push({ dart, shot, turn: d.turn, target: d.target });
  };
  return true;
}
function markNext(d) {
  d.target = null;
  for (let n = 1; n <= d.selected.length; n++) {
    const i = (d.cursor + n) % d.selected.length, t = d.selected[i];
    if (t.parts.some((p) => !p.down)) { d.cursor = i; d.target = t; d.turn++; return; }
  }
}
function cancel() {
  if (!drill) return;
  setMoving(drill.wasMoving); drill = null; gun.q = 0; gun.onFire = null;
  $('range-hud').hidden = marker.hidden = true; text('range-tally', ''); text('range-last', '');
}
function result(d) {
  cancel();
  const number = (n, tag, scope) => { const e = document.createElement(tag); if (scope) e.scope = scope; e.textContent = n; return e; };
  rows.replaceChildren(...d.shots.map(({ distance, hit }, i) => {
    const tr = document.createElement('tr'); tr.append(number(i + 1, 'th', 'row'), number(hit ? 'Hit' : 'Miss', 'td'), number(metres(distance), 'td')); return tr;
  }));
  $('range-list').hidden = !d.shots.length;
  $('range-list').scrollTop = 0;
  text('range-result-tally', tally(d.shots.length, d.hits)); menu.show('range-result');
}
function tick(d) {
  tickTargets();
  if (!d.target) markNext(d);
  lookOut(targetStep);
  gun.draw(targetStep);
  shoot(targetStep, d.ready && d.ticks < TICKS && !!d.target);
  if (!d.ready) { d.ready = gun.swapT <= 0; return; }
  d.ticks++;
  // Darts already in the air at the buzzer can land, but can never add a new shot.
  for (let i = 0; i < d.pending.length;) {
    const p = d.pending[i];
    if (p.dart.st === 1 && d.ticks < TICKS + SETTLE) { i++; continue; }
    d.pending.splice(i, 1);
    p.shot.hit = p.turn === d.turn && d.target === p.target && p.dart.who?.target === p.target;
    d.last = p.shot;
    if (p.shot.hit) { d.hits++; markNext(d); }
  }
  if (d.ticks >= TICKS && !d.pending.length) d.finished = true;
}
function advance(dt) {
  if (drill && (!inArea() || !hub.held || hub.away || document.hidden)) cancel();
  if (!drill) return false;
  const d = drill;
  // A long gap cannot make up more than one second of simulation in one picture.
  for (d.owed += Math.min(dt, 1); !d.finished && d.owed >= targetStep - 1e-9; d.owed -= targetStep) tick(d);
  return true;
}
function draw() {
  const d = drill;
  if (!d) return;
  if (d.finished) { result(d); return; }
  text('range-timer', !d.ready ? 'Get ready' : d.ticks >= TICKS ? 'Finishing shots' : `${Math.ceil((TICKS - d.ticks) * targetStep)} s`);
  text('range-tally', tally(d.shots.length, d.hits));
  text('range-last', !d.target ? 'Targets resetting' : d.last ? `${d.last.hit ? 'Hit' : 'Miss'} · ${metres(d.last.distance)}` : 'Aim at the marked target');
  if (!d.target || d.ticks >= TICKS) { marker.hidden = true; return; }
  const t = d.target;
  at.copy(t.group.position); at.y += above[t.kind]; at.project(camera);
  marker.hidden = at.z >= 1 || at.z <= -1 || Math.abs(at.x) > 0.98 || Math.abs(at.y) > 0.96;
  if (!marker.hidden) marker.style.transform = `translate(${(at.x + 1) * innerWidth / 2 - 8}px, ${(1 - at.y) * innerHeight / 2 - 11}px)`;
}
function exit() { forgetResult(); menu.enter(); }
$('range-go').onclick = () => begin();
$('range-back').onclick = $('range-done').onclick = exit;
$('range-retry').onclick = () => setup(true);
HINTS['range-setup'] = [['↑↓', 'Select'], ['← →', 'Change'], ['Enter', 'Confirm'], ['Esc', 'Back']];
HINTS['range-result'] = [['↑↓', 'Select'], ['Enter', 'Confirm'], ['Esc', 'Back']];
const menuKey = menu.key;
menu.key = function (e) {
  if (playScreens.includes(app.screen) && e.code === 'Escape') { e.preventDefault(); if (!e.repeat) exit(); }
  else if (!(document.activeElement === $('range-list') && ['ArrowUp', 'ArrowDown'].includes(e.code))) menuKey.call(this, e);
};

document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
Object.assign(hub, { drill: { onLine, playScreens, setup, begin, cancel, advance, draw, get active() { return !!drill; } } });
})();
