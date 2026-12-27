// Intent: the game plays from its separate files and still opens and plays through the build's local address; each later test names its own.
// Run: node --test tests/game-menus-and-body.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { copyWithout } from './page.mjs';
import { openGame, page,  key, FIELDS, POSES, TOUCHING, addArmAngles, addFingerGaps, addPosed, click, down, focused, fresh, match, open, openField, play, press, ready, screen, send, shown, still, text, trustedClick, until, up, uploaded, value } from './game-helpers.mjs';

before(openGame);
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

// Intent: "a beeter start menue for all the game", and "No separate Walk the park on the title screen": the match page sets up a match and leads back to the hub.
test('plays a match from its set-up screen, which has no walk in the park', async () => {
  await fresh({ drawLoad: true }); // the page exactly as a player loads it
  await value('OTB.hold(true)');
  assert.equal(await screen(), 'title');
  assert.equal(await focused(), 'Play match');
  assert.equal(await value('OTB.hero.root.visible'), true);
  assert.deepEqual(await value(`[...document.querySelectorAll('#title .item')].map((e) => e.textContent)`), ['Play match', 'Back to the hub', 'Settings', 'Controls']);

  await click('#play');
  assert.equal(await value('OTB.game.phase'), 'count');
  await play(6);
  assert.equal(await value('OTB.game.phase'), 'live');
  assert.equal(await value('OTB.game.chars.length'), 6);
  assert.equal(await value('OTB.hero.root.visible'), false);
  assert.deepEqual(page.errors, []);
});

// Intent: "a beeter start menue": the title, pause, result and settings screens show the soldier whole. A cover piece once stood between them and the camera.
test('keeps cover out from between the menu camera and the soldier', async () => {
  for (const field of FIELDS) {
  await openField(field);
  await value('OTB.hold(true)');
  await play(0.1);
  // the camera drifts 0.16 m to each side; the soldier is about 0.9 m wide with the blaster and 1.75 m tall
  const hidden = await value(`(() => {
    const at = [];
    for (const drift of [-0.16, 0, 0.16]) for (const side of [-0.45, 0, 0.45]) for (let y = 0.05; y <= 1.75; y += 0.17) {
      const from = OTB.cam.position.clone().setX(OTB.menu.at.x + EYEPOINT.x + drift), to = OTB.hero.root.position.clone().add({ x: side, y, z: 0 });
      if (!segClear(from, to, 0.05)) at.push([drift, side, +y.toFixed(2)]);
    }
    return at;
  })()`);
  assert.deepEqual(hidden, [], field);
  }
  await value('localStorage.clear()');
});

// Intent: "come up with 3 diferent map layout base on real one for 3v3 keep same size as current and resue assets", with a map choice at match start.
test('builds the field picked on the set-up screen, at its size, and keeps the pick', async () => {
  await fresh();
  assert.deepEqual(await value(`[...document.querySelectorAll('#field button')].map((b) => b.textContent)`), ['Tournament', 'Shoot House', 'Shipment', 'PSP Dallas']);
  assert.deepEqual(await value('[FX, FZ]'), [18.29, 14.63]);
  await click('#field button:nth-of-type(3)');
  await until(`${ready} && FX === 22.86`);
  assert.deepEqual(await value('[FX, FZ, MAP.id]'), [22.86, 18.29, 'shipment']);
  assert.equal(await focused(), 'Shipment');
  await click('#play');
  await value('OTB.hold(true)');
  // during the countdown every player still stands at their start, past the end of the tournament field
  await play(1);
  assert.equal(await value('OTB.game.phase'), 'count');
  assert.deepEqual(await value('OTB.game.chars.map((c) => Math.abs(c.x) > 18.29)'), Array(6).fill(true));
  await open();
  await until(ready);
  assert.equal(await value('MAP.id'), 'shipment');
  await value('localStorage.clear()');
  assert.deepEqual(page.errors, []);
});

// Intent: the map choice works by keyboard like the other title rows. Each load rebuilds the park, so arrowing across loads once.
test('arrows move across the fields and load only the one they stop on', async () => {
  await fresh();
  await value('window.firstLoad = true');
  await press('ArrowDown');
  await press('ArrowDown');
  assert.equal(await focused(), 'Tournament');
  for (let i = 0; i < 3; i++) await press('ArrowRight');
  assert.deepEqual(await value('[window.firstLoad, MAP.id, document.activeElement.textContent]'), [true, 'tournament', 'PSP Dallas']);
  await until(`${ready} && MAP.id === 'dallas'`);
  assert.equal(await focused(), 'PSP Dallas');
  await value('localStorage.clear()');
  assert.deepEqual(page.errors, []);
});

// Intent: a match room's address fixes the field, and the keyboard must still reach every row that can change.
test('passes over the field row when the address names a room', async () => {
  const ticket = Buffer.from(JSON.stringify({ map: 'shipment' })).toString('base64url');
  await open(`#debug&room=ws://127.0.0.1:9/ws?ticket=${ticket}.x`);
  await until(ready);
  assert.equal(await value('MAP.id'), 'shipment');
  await press('ArrowDown');
  await press('ArrowDown');
  assert.equal(await value('document.activeElement.closest(".choice").id'), 'vest');
  await press('ArrowUp');
  assert.equal(await value('document.activeElement.closest(".choice").id'), 'skill');
});

// Intent: the game still opens in a browser that keeps nothing, as its settings already allow.
test('reaches the set-up screen when the browser refuses storage', async (t) => {
  await send('Page.enable');
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get() { throw new DOMException('denied', 'SecurityError'); } });` });
  t.after(() => send('Page.removeScriptToEvaluateOnNewDocument', { identifier }));
  await open();
  await until(ready);
  assert.equal(await screen(), 'title');
  assert.deepEqual(page.errors, []);
});

// Intent: the park's lanterns and the darts went missing with a new Three.js, because their shaders no longer compiled and no test noticed.
test('compiles every shader of the park and of a match', async () => {
  await open(undefined, { drawLoad: true }); // some drivers finish a shader only when it first draws
  await until(ready);
  // compile() reaches hidden objects too, but Three.js reports a broken program only when its uniforms are first read.
  await value(`(() => {
    OTB.hold(true); game.show(true);
    renderer.setRenderTarget(post.main); renderer.compile(scene, cam); renderer.compile(vmScene, vmCam);
    for (const m of [pDown, pUp, pRay, pOut]) pass(m, post.ray[0]);
    for (const p of renderer.info.programs) p.getUniforms();
  })()`);
  assert.deepEqual(page.errors, []);
});

// Intent: "ther should only be a thr top the score and bottom right the bullets".
test('shows only the score and the darts during a match', async () => {
  await fresh();
  await value('OTB.hold(true)');
  // Headless CI cannot pointer-lock; resume() would show the #hint fallback otherwise.
  await value('app.locked = true; app.free = false');
  await click('#play');
  await play(6.5);
  const panels = () => value(`[...document.querySelectorAll('body *')].filter((e) => e.checkVisibility({ opacityProperty: true }) && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' && !e.closest('#score, #cross, #hint') && e.getBoundingClientRect().width > 20).map((e) => e.id || e.tagName)`);
  await value("hint('')");
  assert.deepEqual(await panels(), ['gun']);
  assert.match(await text('#score'), /^0\d:\d\d0$/);
  assert.equal(await text('#gun'), '25/ 5');

  await key('keydown', 'Enter');
  await play(0.2);
  await key('keyup', 'Enter');
  await play(1);
  assert.equal(await text('#gun'), '24/ 5');
  await press('KeyR');
  await play(0.3);
  assert.equal(await text('#gun'), 'swapping');
  assert.deepEqual(page.errors, []);
});

// Intent: the approved flow: a start is always a new match, resume is the only way back into one, and "After a match players return to the same hub".
test('resumes a paused match, starts a new one from the result screen, and leaves for the hub', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await click('#play');
  await play(8);
  await value('OTB.game.score = [2, 1]');
  const clock = await value('OTB.game.clock');
  await value('OTB.menu.pause()');
  assert.equal(await text('#standing'), 'Lantern Foxes 2 · Stone Herons 1');
  await play(3);
  assert.equal(await value('OTB.game.clock'), clock);
  await click('#resume');
  assert.deepEqual(await value('OTB.game.score'), [2, 1]);

  await value('OTB.game.score = [3, 2]; OTB.game.chars.filter((c) => c.team === 1).forEach((c) => (c.out = true))');
  // a cleared field scores only at the bell, after the countdown and its cut scene
  await play(27);
  assert.equal(await screen(), 'result');
  assert.equal(await text('#verdict'), 'Victory');
  assert.deepEqual(await value("[...document.querySelectorAll('#result .final b')].map((b) => b.textContent)"), ['4', '2']);
  // A key still held from firing must not skip the result.
  await value("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', repeat: true, bubbles: true, cancelable: true }))");
  assert.equal(await screen(), 'result');
  await click('#again');
  assert.deepEqual(await value('[OTB.app.screen, OTB.game.score, OTB.game.phase, OTB.game.clock]'), [null, [0, 0], 'count', 180]);
  await value('OTB.menu.pause()');
  await click('#pause .quit');
  await until(`location.pathname.endsWith('/hub.html')`);
  assert.deepEqual(page.errors, []);
});

// Intent: a bug fixed: a room that closed during a pause left the offline opponents it brought back invisible after Resume.
test('shows every player after an online room closes during a pause', async (t) => {
  // A room that takes the connection and never answers, until the test drops it.
  const sockets = [];
  const room = createServer().on('upgrade', (request, socket) => sockets.push(socket));
  await new Promise((ok) => room.listen(0, '127.0.0.1', ok));
  t.after(() => room.close());
  await open(`#debug&room=ws://127.0.0.1:${room.address().port}`);
  await until(ready);
  await value('OTB.hold(true)');
  const visible = () => value('OTB.game.chars.filter((c) => c.root.visible).length');

  await click('#play');
  assert.equal(await visible(), 1);
  await value('OTB.menu.pause()');
  for (let i = 0; i < 100 && !sockets.length; i++) await new Promise((r) => setTimeout(r, 100));
  sockets.forEach((socket) => socket.destroy());
  await until('OTB.net === null');
  assert.equal(await visible(), 0);
  await click('#resume');
  assert.equal(await visible(), 6);
  assert.deepEqual(page.errors, []);
});

// Intent: "the huds for the seeting ans start gmae": one settings screen, reachable and usable by keys, that keeps what you set.
test('changes settings by keyboard from the title and from pause, and keeps them after a reload', async () => {
  await fresh();
  // A save from before the frame rate reading started off.
  await value(`localStorage.setItem('park-settings', JSON.stringify({ fps: true, volume: 0.5 }))`);
  await open();
  await until(ready);
  assert.equal(await shown('#fps'), false);
  await press('KeyO');
  assert.equal(await screen(), 'settings');
  await press('ArrowDown');
  assert.equal(await value('document.activeElement.dataset.s'), 'volume');
  assert.equal(await value("document.activeElement.parentElement.querySelector('output').textContent"), '50%');
  await press('ArrowUp');
  await press('ArrowRight');
  await press('ArrowRight');
  assert.equal(await focused(), 'Picture');
  await press('ArrowDown');
  await press('ArrowRight');
  assert.equal(await value("document.querySelector('#graphics [aria-pressed=true]').textContent"), 'Low');
  await press('KeyM');
  await press('Escape');
  assert.equal(await screen(), 'title');

  await open();
  await until(ready);
  assert.equal(await value("document.querySelector('[data-s=mute]').checked"), true);
  assert.equal(await value("document.querySelector('#graphics [aria-pressed=true]').textContent"), 'Low');

  await value('OTB.hold(true)');
  await click('#play');
  await press('KeyO');
  await press('Escape');
  assert.equal(await screen(), 'pause');
  assert.equal(await value('OTB.game.on'), true);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: smallest text 18 px at 1080p, and no slide between screens for who asks for less motion.
test('keeps menu and match text at 18 px or more, and stills the screens under reduced motion', async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await fresh();
  await value('OTB.hold(true)');
  const small = () => value(`[...document.querySelectorAll('body *')].filter((e) => e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 18).map((e) => e.outerHTML.slice(0, 60))`);
  assert.deepEqual(await small(), []);
  for (const tab of ['sound', 'mouse', 'picture', 'controls']) {
    await click(`#settings [data-tab=${tab}]`);
    await value(`OTB.menu.settings('${tab}')`);
    assert.deepEqual(await small(), [], tab);
  }
  const animation = () => value("getComputedStyle(document.querySelector('#settings')).animationName");
  assert.equal(await animation(), 'enter');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await animation(), 'none');
  await send('Emulation.setEmulatedMedia', { features: [] });
  await click('#back');
  await click('#play');
  await play(6.5);
  assert.deepEqual(await small(), []);
  await send('Emulation.clearDeviceMetricsOverride');
  assert.deepEqual(page.errors, []);
});

test('says what to do when a game file is missing', { skip: 'Waiting for the captain: the build joins the files before the page runs, so a missing file stops the build and no runtime message is shown.' }, async (t) => {
  const copy = copyWithout(t, 'index.html', 'game/match/rules.js');
  await open(copy);
  await until(`document.querySelector('#err')?.hidden === false`);
  assert.equal(await text('#err'), 'The game did not load. Keep the game folder beside index.html and reload.');
});

test('stops at the message when models.js is missing', { skip: 'Waiting for the captain: the build joins the files before the page runs, so a missing file stops the build and no runtime message is shown.' }, async (t) => {
  const copy = copyWithout(t, 'index.html', 'models.js');
  await open(copy);
  await until(`document.querySelector('#err')?.hidden === false`);
  // Long enough for the later files to have loaded and thrown, had the loader gone on to them.
  await new Promise((r) => setTimeout(r, 2000));
  assert.equal(await text('#err'), 'The players and blasters did not load. Keep models.js in the same folder as index.html and reload.');
  assert.equal(page.errors.length, 1, page.errors.join('\n'));
});

// Intent: players said the hands holding the blaster looked horrible, so every finger rests on it in both views.
test('keeps every finger on the blaster in both views', async () => {
  await match();
  await value(`(${addFingerGaps})()`);
  const seen = await value(`(() => {
    const out = {}, both = (name, f) => { out[name + ', left hand'] = f('L'); out[name + ', right hand'] = f('R'); };
    const go = (n) => { for (let i = 0; i < n; i++) OTB.step(1 / 60, false); gun.draw(1 / 60); };
    go(60); both('first person, standing', fingerGaps.first);
    app.mouse = 4; go(60); both('first person, aiming', fingerGaps.first); app.mouse = 0;
    app.keys = { KeyW: true, ShiftLeft: true }; go(60); both('first person, running', fingerGaps.first); app.keys = {};
    const c = game.chars[1], still = { x: -10, z: 9, yaw: 0, pitch: 0, ready: 1, rel: 0, vx: 0, vz: 0, spd: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0 };
    const stances = { aiming: {}, 'aiming up': { pitch: 0.8 }, 'aiming down': { pitch: -0.8 }, resting: { ready: 0.2 }, running: { ready: 0, vz: -5.5 }, crouching: { crouch: 1 }, kneeling: { crouch: 1, kneel: 1 },
      prone: { prone: 1 }, sliding: { slide: 1 }, jumping: { air: 1 }, 'leaning left': { lean: -1 }, 'leaning right': { lean: 1 } };
    for (const [name, how] of Object.entries(stances)) { Object.assign(c, still, how); for (let i = 0; i < 60; i++) c.pose(1 / 60); both('third person, ' + name, (k) => fingerGaps.third(c, k)); }
    return out; })()`);
  assert.equal(Object.keys(seen).length, 30);
  for (const [name, gaps] of Object.entries(seen)) assert.ok(Math.max(...gaps) < TOUCHING, `${name}: ${gaps} mm away`);
  assert.deepEqual(page.errors, []);
});

// Intent: the user asked for broken wrists to be corrected and for realistic joint limits in both views. The limits are a person's: a wrist bends 55 degrees back or in and 35 sideways,
// a forearm rolls 85 and an elbow folds 145. A trigger wrist also bends at most 48 in all while aiming level, and 60 in any move.
test('bends no wrist, forearm or elbow past what a person can in both views', async () => {
  await match();
  await value(`(${addPosed})(); (${addArmAngles})()`);
  const seen = await value(`(() => {
    const out = {}, note = (name, k, a) => { const w = out[name + ', ' + k] ??= {}; for (const m in a) w[m] = Math.max(w[m] ?? 0, a[m]); };
    const c = game.chars[1], third = (name) => { for (const k of ['L', 'R']) note('third person, ' + name, k, armAngles.third(c, k)); };
    const more = { 'aiming far up': { pitch: 1.35 }, 'aiming far down': { pitch: -1.35 }, 'half ready, aiming far down': { ready: 0.55, pitch: -1.35 }, 'half ready, running': { ready: 0.5, vz: -5.5, ph: 1 },
      'crouching, aiming down': { crouch: 1, pitch: -0.8 }, 'kneeling, aiming up': { crouch: 1, kneel: 1, pitch: 0.8 }, 'prone, aiming up': { prone: 1, pitch: 0.5 }, 'leaning right, aiming far down': { lean: 1, pitch: -1.35 }, 'leaning left, aiming up': { lean: -1, pitch: 0.8 } };
    for (const [name, how] of Object.entries({ ...${JSON.stringify(POSES)}, ...more })) { posed(c, how); third(name); }
    for (const [name, how] of Object.entries({ standing: {}, crouching: { crouch: 1 }, prone: { prone: 1 } })) { posed(c, how); for (let r = 0.99; r > 0; r -= 0.01) { c.rel = r; c.pose(1 / 60); third('a whole reload, ' + name); } }
    const first = (name, steps, start, each) => {
      app.keys = {}; app.mouse = 0; stance.reset(); gun.refill(); me.pitch = 0; for (let i = 0; i < 60; i++) OTB.step(1 / 60, false);
      start(); for (let i = 0; i < steps; i++) { each?.(i); OTB.step(1 / 60, false); gun.draw(1 / 60); for (const k of ['L', 'R']) note('first person, ' + name, k, armAngles.first(k)); }
    };
    first('standing', 5, () => {}); first('aiming', 60, () => { app.mouse = 4; }); first('running', 60, () => { app.keys = { KeyW: true, ShiftLeft: true }; });
    first('looking round', 60, () => {}, (i) => { me.yaw += 0.1; me.pitch = 0.6 * Math.sin(i / 6); }); first('diving', 60, () => { me.vz = 5; stance.diveStart(); });
    first('firing', 30, () => { gun.press(); }); first('reloading', 150, () => { gun.s.mag = 9; gun.reload(); });
    first('reloading and charging', 170, () => { gun.s.mag = 0; gun.s.chamber = false; gun.reload(); });
    return out; })()`);
  const LEVEL = /person, (aiming|standing|firing|walking|sidestepping|backing off|crouching|walking crouched|kneeling|prone|crawling|sliding|jumping|leaning left|leaning right), R$/;
  assert.equal(Object.keys(seen).filter((name) => LEVEL.test(name)).length, 16);
  for (const [name, { bend, flex, side, roll = 0, elbow }] of Object.entries(seen)) {
    const said = (part, angle) => `${name}: the ${part} is at ${Math.round(angle)} degrees`;
    if (name.endsWith('R')) assert.ok(bend <= (LEVEL.test(name) ? 48 : 60), said('trigger wrist', bend));
    assert.ok(flex <= 55, said('wrist, back or in,', flex));
    assert.ok(side <= 35, said('wrist, sideways,', side));
    assert.ok(roll <= 85, said('forearm roll', roll));
    assert.ok(elbow <= 145, said('elbow', elbow));
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the user asked for natural proportions and no disconnected joints. Shouldering the blaster once drew the head 10 cm off its neck.
test('keeps the head on its neck in every pose', async () => {
  await match();
  await value(`(${addPosed})()`);
  const stretch = await value(`(() => { const out = {}, c = game.chars[1]; for (const [name, how] of Object.entries(${JSON.stringify(POSES)})) { posed(c, how);
    const [, chest, head] = c.bones; out[name] = new V3(0, BIND[2][1] - BIND[1][1], 0).applyQuaternion(chest.quaternion).add(chest.position).distanceTo(head.position); } return out; })()`);
  for (const [name, metres] of Object.entries(stretch)) assert.ok(metres < 0.05, `${name}: the neck is ${Math.round(metres * 1000)} mm longer than it was made`);
  assert.deepEqual(page.errors, []);
});

// Intent: the user asked for every part of the character to be connected. A hole shows the inside of the body, so no picture of any pose may hold a patch of it.
test('shows no hole in the body in any pose', async () => {
  await match();
  await value(`(${addPosed})()`);
  const seen = await value(`(() => {
    const W = 400, H = 300, out = {}, target = new THREE.WebGLRenderTarget(W, H), eye = new THREE.PerspectiveCamera(32, W / H, 0.05, 50), c = game.chars[1], px = new Uint8Array(W * H * 4);
    // A scene of its own, so nothing but the body can cover a hole. Faces seen from outside are green, from inside red.
    const mark = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
      vertexShader: '#include <skinning_pars_vertex>\\nvoid main() { vec3 transformed = position;\\n#include <skinbase_vertex>\\n#include <skinning_vertex>\\ngl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.); }',
      fragmentShader: 'void main() { gl_FragColor = gl_FrontFacing ? vec4(0., 1., 0., 1.) : vec4(1., 0., 0., 1.); }' });
    const body = new THREE.SkinnedMesh(c.full.geometry, mark), only = new THREE.Scene();
    body.bind(c.skel, new M4()); body.frustumCulled = body.matrixAutoUpdate = false; only.add(body);
    renderer.autoClear = true; renderer.setRenderTarget(target); renderer.setClearColor(0, 1);
    for (const [name, how] of Object.entries(${JSON.stringify(POSES)})) {
      posed(c, how); body.matrix.copy(c.full.matrixWorld); body.updateMatrixWorld(true); out[name] = { body: 0, holes: 0 };
      const mid = new THREE.Box3().setFromPoints(c.bones.slice(0, 18).map((b) => new V3().setFromMatrixPosition(b.matrixWorld))).getCenter(new V3());
      for (const [turn, tilt] of [[0, 5], [45, 10], [90, 5], [135, 15], [180, 10], [225, 15], [270, 5], [315, 10], [60, 50]]) {
        const a = turn * PI / 180, e = tilt * PI / 180; eye.position.set(mid.x + sin(a) * cos(e) * 3.2, mid.y + sin(e) * 3.2, mid.z + cos(a) * cos(e) * 3.2); eye.lookAt(mid); eye.updateMatrixWorld(true);
        renderer.render(only, eye); renderer.readRenderTargetPixels(target, 0, 0, W, H, px);
        // A hole is a point with the inside of the body all around it: 3 pixels, about 2 cm, across. Where two parts meet, a sliver is thinner.
        const inside = (x, y) => px[(y * W + x) * 4] > 127;
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          if (px[(y * W + x) * 4 + 1] > 127) out[name].body++;
          else if ([-1, 0, 1].every((j) => [-1, 0, 1].every((i) => inside(x + i, y + j)))) out[name].holes++;
        }
      }
    }
    renderer.setRenderTarget(null); return out; })()`);
  assert.equal(Object.keys(seen).length, Object.keys(POSES).length);
  for (const [name, { body, holes }] of Object.entries(seen)) {
    assert.ok(body > 20000, `${name}: only ${body} pixels of the body were drawn`);
    assert.equal(holes, 0, `${name}: the inside of the body shows`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the same request asked for the character to behave well, so nobody floats over the ground or sinks into it.
test('rests on the ground in every pose', async () => {
  await match();
  await value(`(${addPosed})()`);
  const lowest = await value(`(() => {
    const out = {}, c = game.chars[1], v = new V3(), { position, skinIndex } = c.full.geometry.attributes, TORSO = [0, 1, 15];
    for (const [name, how] of Object.entries(${JSON.stringify(POSES)})) {
      posed(c, how); c.skel.update(); const low = out[name] = { any: 1e4, torso: 1e4 };
      for (let i = 0; i < position.count; i++) { const y = c.full.getVertexPosition(i, v).applyMatrix4(c.full.matrixWorld).y * 1000; low.any = Math.min(low.any, y); if (TORSO.includes(skinIndex.getX(i))) low.torso = Math.min(low.torso, y); }
    }
    return out; })()`);
  for (const [name, { any, torso }] of Object.entries(lowest)) {
    if (name !== 'jumping') assert.ok(any > -20, `${name}: a part is ${-any} mm under the ground`);
    if (!/jumping|running/.test(name)) assert.ok(any < 10, `${name}: the lowest part is ${any} mm over the ground`);
    if (/prone|crawling/.test(name)) assert.ok(torso < 25, `${name}: the body lies ${torso} mm over the ground`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the user asked for a grip under the barrel, held as in a photo: a closed fist, four fingers stacked down the front of the grip and the thumb round its far side.
test('holds the foregrip in a closed fist in both views', async () => {
  await match();
  const seen = await value(`(() => {
    for (let i = 0; i < 60; i++) OTB.step(1 / 60, false);
    gun.draw(1 / 60); vmScene.updateMatrixWorld(true);
    const c = game.chars[1]; Object.assign(c, { x: -10, z: 9, vx: 0, vz: 0, ready: 1, rel: 0 });
    for (let i = 0; i < 60; i++) c.pose(1 / 60);
    c.root.updateMatrixWorld(true);
    const points = model('gun_body').attributes.position.array, box = (keep) => { const b = new THREE.Box3(), v = new V3(); for (let i = 0; i < points.length; i += 3) if (keep(v.fromArray(points, i))) b.expandByPoint(v); return b; };
    const guard = box((v) => v.z < -0.2325 && v.z > -0.24), grip = box((v) => v.y < -0.04 && v.y > -0.125 && v.z < -0.11); // without its foot, which is wider
    const at = (joints, solid) => joints.map((o) => new V3().setFromMatrixPosition(solid.matrixWorld.clone().invert().multiply(o.matrixWorld)));
    return { under: guard.min.y, grip, views: { 'first person': at(hands.L.joints, vmG[gun.id].g), 'third person': at(c.fingers.L, c.gun) } }; })()`);
  const { under, grip: { min, max } } = seen, mm = ({ x, y, z }) => [x, y, z].map((v) => Math.round(v * 1000)).join(', ');
  assert.ok(under - min.y > 0.09, `the grip hangs ${under - min.y} m under the barrel's sleeve`);
  for (const [view, joints] of Object.entries(seen.views)) {
    for (const j of joints) assert.ok(j.y < under && j.y > min.y, `${view}: a joint at ${mm(j)} is not between the barrel's sleeve and the foot of the grip`);
    for (const finger of [0, 1, 2, 3]) {
      const [knuckle, middle, last] = joints.slice(finger * 3, finger * 3 + 3);
      assert.ok(knuckle.x < min.x && middle.z < min.z && last.x > max.x, `${view}: finger ${finger} goes ${mm(knuckle)} to ${mm(middle)} to ${mm(last)}, not from the left round the front to the right`);
      if (finger) assert.ok(middle.y < joints[finger * 3 - 2].y - 0.012, `${view}: finger ${finger} is not below the one before it`);
    }
    const [root, middle, last] = joints.slice(12);
    assert.ok(root.x < min.x && middle.z > max.z && last.x > max.x, `${view}: the thumb goes ${mm(root)} to ${mm(middle)} to ${mm(last)}, not from the left round the back to the right`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: players said the hands looked like an octopus, so a hand is one skin from the forearm to every fingertip, not tubes set side by side.
test('gives each hand one unbroken skin', async () => {
  await open();
  await until(ready);
  const pieces = await value(`Object.fromEntries(['L', 'R'].map((k) => {
    const g = model('hand' + k, true), p = g.attributes.position, I = g.index.array, bone = g.attributes.skinIndex, ids = new Map(), up = [];
    const point = Array.from({ length: p.count }, (_, i) => { const at = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join(); if (!ids.has(at)) { ids.set(at, up.length); up.push(up.length); } return ids.get(at); });
    const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let i = 0; i < I.length; i += 3) for (const j of [1, 2]) up[root(point[I[i + j]])] = root(point[I[i]]);
    return [k, { skins: new Set(point.map(root)).size, joints: new Set(Array.from({ length: p.count }, (_, i) => bone.getX(i))).size }];
  }))`);
  assert.deepEqual(pieces, { L: { skins: 1, joints: 17 }, R: { skins: 1, joints: 17 } }); // the palm, three joints in each of five fingers and the forearm
  assert.deepEqual(page.errors, []);
});

// Intent: the same feedback asked for a better reload. Both hands stay in the picture, the left one never jumps, and a
// magazine that is out of the blaster is in that hand. That hand holds the foregrip the user asked for later, and never passes through it on its way.
test('changes the magazine by hand in both views', async () => {
  await match();
  await value(`(${addFingerGaps})()`);
  const seen = await value(`(() => {
    const from = (o, solid) => new V3().setFromMatrixPosition(solid.matrixWorld.clone().invert().multiply(o.matrixWorld)), out = {};
    // Fingers close on a fresh magazine in the first hundredths of a second after the hand finds it.
    const watch = (name, change, step, shown, hand, solid, magazine, gaps, sunk) => {
      const o = out[name] = { frames: 0, hidden: 0, fastest: 0, carried: 0, loosest: 0, sunk: 0 };
      let last = null, run = 0;
      while (change() && o.frames < 300) {
        step(); o.frames++;
        if (!shown()) o.hidden++;
        o.sunk = Math.max(o.sunk, sunk());
        const at = from(hand, solid);
        if (last) o.fastest = Math.max(o.fastest, at.distanceTo(last) * 60);
        last = at;
        const away = magazine.visible && from(magazine, solid).distanceTo(MAGC) > 0.004;
        run = away ? run + 1 : 0;
        if (run > 4) { o.carried++; const g = gaps(); o.loosest = Math.max(o.loosest, g[4], [...g.slice(0, 4)].sort((a, b) => a - b)[2]); }
      }
    };
    for (const id of [0, 1, 2]) for (const empty of [false, true]) {
      gun.refill(); gun.id = id; for (let i = 0; i < 30; i++) OTB.step(1 / 60, false); gun.draw(1 / 60);
      const s = gun.s, P = vmG[id];
      s.mag = empty ? 0 : 9; if (empty) s.chamber = false;
      gun.reload();
      watch(BL[id].name + (empty ? ', empty' : ''), () => gun.rel || gun.rack, () => { OTB.step(1 / 60, false); gun.draw(1 / 60); vmScene.updateMatrixWorld(true); },
        () => ['L', 'R'].every((k) => hands[k].g.visible && hands[k].arm.visible), hands.L.wrist, P.g, P.mag, () => fingerGaps.first('L', 'magazine'), fingerGaps.firstSunk);
      out[BL[id].name + (empty ? ', empty' : '')].darts = s.mag + s.chamber;
    }
    const c = game.chars[1]; Object.assign(c, { x: -10, z: 9, vx: 0, vz: 0, ready: 1, rel: 1 }); c.pose(1 / 60);
    watch('third person', () => c.rel > 0, () => { c.rel = Math.max(0, c.rel - 1 / 105); c.pose(1 / 60); c.root.updateMatrixWorld(true); }, () => c.root.visible, c.bones[5], c.gun, c.magazine, () => fingerGaps.third(c, 'L', 'magazine'), () => fingerGaps.thirdSunk(c));
    return out; })()`);
  assert.equal(Object.keys(seen).length, 7);
  for (const [name, o] of Object.entries(seen)) {
    assert.equal(o.hidden, 0, `${name}: a hand is missing in ${o.hidden} of ${o.frames} frames`);
    assert.ok(o.fastest < 3, `${name}: the left hand moves at ${o.fastest} m/s`);
    assert.ok(o.carried >= 15, `${name}: the hand carries a magazine for ${o.carried} frames`);
    assert.ok(o.loosest < TOUCHING, `${name}: the magazine is ${o.loosest} mm from the thumb and three fingers`);
    assert.ok(o.sunk < 2, `${name}: a finger goes ${o.sunk} mm into the foregrip`);
    if (name !== 'third person') assert.equal(o.darts, 25, name);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: players asked for darts that differ by side and match the team's color.
test('gives darts the color of the team that fires them', async () => {
  await match();
  const hues = await value(`(() => {
    const hue = (c) => Math.round(c.getHSL({}).h * 360), of = (a, i) => hue(new Col().fromArray(a.array, i * 3)), out = [];
    for (const team of [0, 1]) {
      clearDarts(); game.you.team = team; gun.refill();
      const d = fireDart(new V3(0, 2, 0), new V3(0, 0, -1), 30, team, game.you), P = vmG[gun.id];
      stepDarts(1 / 60); drawDarts(); gun.draw(1 / 60); hud();
      out.push({ team: hue(new Col(TEAM[team].c)), flying: of(dartI.instanceColor, d.i), trail: of(trailI.instanceColor, 0), magazine: of(P.foam.instanceColor, 0), barrel: of(P.round.instanceColor, 0),
        counter: hue(new Col(getComputedStyle(document.querySelector('#gun')).borderBottomColor)) });
    }
    game.you.team = 0; return out; })()`);
  const apart = (a, b) => Math.abs((a - b + 540) % 360 - 180);
  assert.ok(apart(hues[0].team, hues[1].team) > 90, `the teams are ${hues[0].team} and ${hues[1].team} degrees`);
  for (const { team, ...darts } of hues) for (const [where, h] of Object.entries(darts)) assert.ok(apart(h, team) <= 6, `${where}: hue ${h}, team ${team}`);
  assert.deepEqual(page.errors, []);
});

// Intent: changing blaster once left the sights down until the next round.
test('aims again after changing blaster', async () => {
  await match();
  await key('keydown', 'Digit2');
  await play(1);
  await value(`document.querySelector('canvas').dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))`);
  await play(1);
  assert.equal(await value('gun.id'), 1);
  assert.ok(await value('gun.ads') > 0.9);
  assert.deepEqual(page.errors, []);
});

// Intent: with eyes closed you can place the other players, so all five are heard, sprinting loudest, crouching faint and prone silent.
test('gives the five other players footsteps that follow their stance', async () => {
  await match();
  const heard = await value(`(() => {
    const others = game.chars.filter((c) => c !== game.you), calls = [];
    let own = 0; // your own steps are the calls with no place
    audio.foot = (kind, loud, at) => { if (at) calls.push([at.name, loud]); else own++; };
    const run = (how) => {
      for (const c of others) Object.assign(c, { vx: 0, vz: 0, crouch: 0, prone: 0 }, how);
      for (let i = 0; i < 60; i++) OTB.step(1 / 60, false); // the stride settles before anything is counted
      calls.length = 0;
      for (let i = 0; i < 180; i++) OTB.step(1 / 60, false);
      return { names: [...new Set(calls.map(([n]) => n))].sort(), loud: [...new Set(calls.map(([, v]) => v))], steps: calls.length };
    };
    const stances = { walking: run({ vx: 3.9 }), sprinting: run({ vx: 6.1 }), crouching: run({ vx: 2.1, crouch: 1 }), prone: run({ vx: 1.05, crouch: 1, prone: 1 }) };
    own = 0;
    app.keys = { KeyW: true };
    const together = run({ vx: 3.9 });
    app.keys = {};
    others[0].out = true;
    return { ...stances, together: { ...together, own }, oneOut: { ...run({ vx: 3.9 }), gone: others[0].name } }; })()`);
  const five = ['Bao', 'Dov', 'Ines', 'Lian', 'Otis'];
  for (const stance of ['walking', 'sprinting', 'crouching']) {
    assert.deepEqual(heard[stance].names, five, stance);
    assert.equal(heard[stance].loud.length, 1, `${stance}: ${heard[stance].loud}`);
  }
  assert.ok(heard.sprinting.loud[0] > heard.walking.loud[0] && heard.walking.loud[0] > heard.crouching.loud[0], JSON.stringify(heard));
  // One step a stride: 3 s at 3.9 m/s is 11.7 m, and a stride is half of the .85 + .33 × 3.9 m walk cycle, so about 11 steps each.
  assert.ok(heard.walking.steps >= 50 && heard.walking.steps <= 60, `${heard.walking.steps} steps from five walkers`);
  assert.equal(heard.prone.steps, 0);
  assert.ok(heard.together.own > 0, 'you walked too');
  assert.deepEqual(heard.together.names, five, 'your own steps are not played a second time, placed where you stand');
  assert.deepEqual(heard.oneOut.names, five.filter((n) => n !== heard.oneOut.gone), 'a player who is out is silent');
  assert.deepEqual(page.errors, []);
});

// Intent: a step behind cover sounds muffled, so it can be told from one in the open.
test('muffles a footstep that cover blocks', async () => {
  await match();
  const muffled = await value(`(() => {
    const c = game.chars[1], calls = [];
    audio.foot = (kind, loud, at, lowpass) => { if (at === c) calls.push(lowpass); };
    // The castle keep at (5.56, 7.82): the listener stands on one side of them, the walker behind them or beside them.
    Object.assign(me, { x: 2, z: 7.82, yaw: -Math.PI / 2 });
    const walk = (x, z) => {
      Object.assign(c, { x, z, vx: 0, vz: 3.9 });
      for (let i = 0; i < 30; i++) OTB.step(1 / 60, false);
      calls.length = 0;
      for (let i = 0; i < 60; i++) OTB.step(1 / 60, false);
      return [...new Set(calls)];
    };
    return { behind: walk(6.8, 7.82), open: walk(2, 9.8) }; })()`);
  assert.ok(muffled.behind.length && muffled.behind.every((hz) => hz > 0), `behind cover: ${muffled.behind}`);
  assert.ok(muffled.open.length && muffled.open.every((hz) => hz === 0), `in the open: ${muffled.open}`);
  assert.deepEqual(page.errors, []);
});

// Intent: bots finish points on every field without getting stuck. A spot sealed off by pieces gets a path
// straight through one of them, and a walker pushes against it for good.
test('a walker gets from every cover spot to every other along the path found for it', async () => {
  for (const field of FIELDS) {
  await openField(field);
  const stuck = await value(`COVER.flatMap((spots) => spots.flatMap((a) => spots.filter((b) => {
    const path = findPath(a, b), c = { x: a.x, z: a.z };
    for (let i = 0; i < 1800 && path.length; i++) {
      const dx = path[0].x - c.x, dz = path[0].z - c.z, l = Math.hypot(dx, dz);
      if (l < .28) { path.shift(); continue; }
      c.vx = dx / l * 5.3; c.vz = dz / l * 5.3; step2(c, 1 / 60);
    }
    return a !== b && path.length > 0;
  }).map((b) => [a.x, a.z, b.x, b.z].map((n) => n.toFixed(1)).join())))`);
  assert.deepEqual(stuck.slice(0, 5), [], `${field}: a walker never arrives for ${stuck.length} pairs of spots`);
  }
  await value('localStorage.clear()');
});

// Intent: draw a real match frame, with the first-person view, before Play is enabled, so the first one uploads nothing new.
test('uploads nothing new for the first match frame after Play', async () => {
  await open();
  await until(ready);
  await value('OTB.step(1 / 60)'); // the title is on screen before anyone can press Play
  const before = await uploaded();
  await click('#play');
  await value('OTB.step(1 / 60)');
  assert.deepEqual(await uploaded(), before);
  assert.deepEqual(page.errors, []);
});

// Intent: build the sound while the page loads, suspended, and only resume it on the first click.
test('builds the sound silent while loading and starts it on the first click', async () => {
  await open();
  await until(ready);
  assert.deepEqual(await value('[audio, built.ctx.state]'), [null, 'suspended']);
  await trustedClick('#play');
  await until(`audio?.ctx.state === 'running'`);
  assert.equal(await value('audio === built'), true);
  assert.deepEqual(page.errors, []);
});

// Intent: a match entered from the hub's arena entrance has had no click, so it schedules no sound until one.
test('stays silent in a match from the arena entrance until the first key', async () => {
  await open('#match&debug');
  await until(`!!window.OTB && OTB.app.mode === 'game'`);
  await value('OTB.hold(true)');
  await play(1);
  assert.equal(await value('audio'), null);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w' });
  await until(`audio?.ctx.state === 'running'`);
  assert.deepEqual(page.errors, []);
});

// Intent: private games "from 1v1 to 3v3" with bots, "any custom size such as 1v1 or 2v2".
test('plays a match of the size its address asks for', async () => {
  const sides = (hash) => open(hash).then(() => until(`!!window.OTB && OTB.app.mode === 'game'`)).then(() => value('OTB.hold(true); [0, 1].map((t) => OTB.game.chars.filter((c) => c.team === t).length)'));
  assert.deepEqual(await sides('#match&size=2v1&debug'), [2, 1]);
  assert.deepEqual(await sides('#match&size=4v1&debug'), [3, 3]);
  assert.deepEqual(await sides('#match&size=1v1&debug'), [1, 1]);
  // Tagged with no teammate to watch, the picture follows the opponent, who goes on to win the point.
  await play(6);
  await value(`OTB.game.hitChar(OTB.game.you, { by: OTB.game.chars[1], from: { x: 0, z: 0 } })`);
  await play(3);
  assert.equal(await value('game.spec === game.chars[1]'), true);
  await play(27); // the opponent has 20 seconds to ring, and then a scene rings it for them
  assert.deepEqual(await value('game.score'), [0, 1]);
  assert.deepEqual(page.errors, []);
});

// Intent: a browser with no Web Audio still loads the game and plays without sound, as it did before sound was built at load.
test('loads and plays where the browser has no Web Audio', async (t) => {
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: 'delete window.AudioContext; delete window.webkitAudioContext' });
  t.after(() => send('Page.removeScriptToEvaluateOnNewDocument', { identifier }));
  await open();
  await until(ready);
  assert.deepEqual(page.errors, []);
  await click('#play');
  assert.equal(await value('OTB.app.mode'), 'game');
});
