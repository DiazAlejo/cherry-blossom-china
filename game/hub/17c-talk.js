// Hub section 17c: talk. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, app, COND, cv, canvas, canvasTex, camera, hypot, min, max, scene, others } = hub;
const { CHAT_LINES, EMOTES, SIGNALS, SIGNAL_GAP_MS } = NetShared, SHOWN = 4.5, FADE = 0.3, SEEN = 24; // seconds a line stays and takes to go; metres from which it can be read
const LISTS = { talk: { title: 'Quick chat', items: CHAT_LINES, first: 0 }, emote: { title: 'Emotes', items: EMOTES, first: CHAT_LINES.length } };
let open = null, sentAt = -Infinity;

// One picture a line, drawn the first time anyone says it.
const pictures = [], picture = (line) => pictures[line] ??= (() => {
  const [c, x] = cv(512, 128), font = `700 52px ${COND}`; x.font = font; const w = min(500, x.measureText(CHAT_LINES[line]).width + 64), l = 256 - w / 2;
  x.fillStyle = '#fff6f2'; x.beginPath(); x.roundRect(l, 6, w, 88, 26); x.moveTo(238, 92); x.lineTo(256, 122); x.lineTo(274, 92); x.fill();
  x.fillStyle = '#2a1a1f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(CHAT_LINES[line], 256, 52, 460); return canvasTex(c);
})();
function say(c, line) {
  if (!c.bubble) { c.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false })); c.bubble.center.set(0.5, 0); c.bubble.renderOrder = 3; scene.add(c.bubble); }
  c.bubble.material.map = picture(line); c.bubble.material.needsUpdate = true; c.bubble.visible = false; c.saying = SHOWN;
}
function signalled(c, signal) {
  if (signal < CHAT_LINES.length) say(c, signal); else c.emote = emoteOf(SIGNALS[signal]);
  if (c === others.you && c.hidden) others.say(`You: ${SIGNALS[signal]}`); // with the blaster out you do not see your own soldier
}
function hush(c) { c.emote = null; c.saying = 0; if (c.bubble) c.bubble.visible = false; }
// after a soldier is posed; `seen` is false for one out of the picture
function drawSaid(c, dt, seen) {
  if (!(c.saying > 0)) return; c.saying -= dt;
  const away = hypot(c.x - camera.position.x, c.z - camera.position.z), big = max(1, away / 7); // a far one is drawn larger, to stay readable
  c.bubble.visible = seen && c.saying > 0 && away < SEEN; c.bubble.position.set(c.x, c.y + (c === others.you ? 1.86 : 2.08), c.z); c.bubble.scale.set(1.36 * big, 0.34 * big, 1); c.bubble.material.opacity = min(1, c.saying / FADE, (SHOWN - c.saying) / 0.12);
}

function close() { open = null; $('talk').hidden = true; }
function toggle(list) {
  if (open === list) return close(); open = list; const { title, items } = LISTS[list];
  $('talkname').textContent = title; $('talkitems').replaceChildren(...items.map((text, i) => { const b = document.createElement('button'), k = document.createElement('kbd'); k.textContent = i + 1; b.append(k, text); b.onclick = () => { b.blur(); choose(i); }; return b; }));
  $('talkkey').textContent = `Press 1–${items.length} to choose`; $('talk').hidden = false;
}
function choose(i) {
  const list = LISTS[open], now = performance.now(); if (!list || i >= list.items.length || now - sentAt < SIGNAL_GAP_MS) return;
  const signal = list.first + i; sentAt = now; close();
  // Online, even the sender waits for the room to echo it so the rate limit applies to everyone.
  if (others.net?.predictor?.state) others.net.signal(signal); else signalled(others.you, signal);
}
function take(e, code, n) {
  if (app.screen || hub.view !== 'walk' || hub.leaving || e.metaKey || e.ctrlKey || e.altKey) return;
  const list = n ? null : actionOf(code); if (!n && !LISTS[list]) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (n) choose(n[1] - 1); else toggle(list);
}
// Before the walk's own controls: a number belongs to the list that's up, and a bound mouse button must not also fire.
addEventListener('keydown', (e) => take(e, e.code, open && /^(?:Digit|Numpad)([1-9])$/.exec(e.code)));
canvas.addEventListener('mousedown', (e) => { if (hub.locked()) take(e, mouseCode(e)); });
canvas.addEventListener('wheel', (e) => { if (hub.locked()) take(e, wheelCode(e)); }, { passive: false });
Object.assign(hub, { talk: { signalled, hush, drawSaid, close } });
})();
