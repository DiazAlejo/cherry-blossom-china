// Intent: the game plays from its separate files and still opens straight from disk; each later test names its own.
// Run: node --test tests/game.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { copyWithout, openPage } from './page.mjs';

let page;
before(async () => { page = await openPage('index.html'); });
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

const value = (expression) => page.value(expression), until = (expression) => page.until(expression), open = (root, hash, how = { drawLoad: false }) => page.open(root, hash, how), send = (method, params) => page.send(method, params);
// Hold stops the RAF draw loop once the title is ready, so software CI does not paint while tests wait.
const ready = `!!window.OTB && !document.querySelector('#play').disabled && (OTB.hold(true), true)`;
// The test stops the drawing loop and advances the game itself, so the computer's speed does not change what happens.
const play = (seconds) => value(`for (let i = 0; i < ${Math.round(seconds * 60)}; i++) OTB.step(1 / 60, false)`);
const click = (selector) => value(`document.querySelector('${selector}').click()`);
const key = (type, code) => value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
const text = (selector) => value(`document.querySelector('${selector}').textContent`);

// A key goes to whatever has the focus, as a real one does.
const press = async (code) => {
  await value(`for (const t of ['keydown', 'keyup']) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(t, { code: '${code}', bubbles: true }))`);
};
const screen = () => value('OTB.app.screen');
const shown = (selector) => value(`document.querySelector('${selector}').checkVisibility()`);
const focused = () => value('document.activeElement.textContent.trim()');
const fresh = async (how) => {
  await value('localStorage.clear()').catch(() => {});
  await open(undefined, undefined, how);
  await until(ready);
};
const FIELDS = ['tournament', 'shoothouse', 'shipment', 'dallas'];
/** The page as it opens for someone who last picked this field. */
const openField = async (id) => {
  await open();
  await until(ready);
  await value(`localStorage.clear(); localStorage.setItem('park-settings', JSON.stringify({ field: '${id}' }))`);
  await open();
  await until(ready);
};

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
  await open(undefined, `#debug&room=ws://127.0.0.1:9/ws?ticket=${ticket}.x`);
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
  await open(undefined, undefined, { drawLoad: true }); // some drivers finish a shader only when it first draws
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
  await open(undefined, `#debug&room=ws://127.0.0.1:${room.address().port}`);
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

test('says what to do when a game file is missing', async (t) => {
  const copy = copyWithout(t, 'index.html', 'game/match/rules.js');
  await open(copy);
  await until(`document.querySelector('#err')?.hidden === false`);
  assert.equal(await text('#err'), 'The game did not load. Keep the game folder beside index.html and reload.');
});

test('stops at the message when models.js is missing', async (t) => {
  const copy = copyWithout(t, 'index.html', 'models.js');
  await open(copy);
  await until(`document.querySelector('#err')?.hidden === false`);
  // Long enough for the later files to have loaded and thrown, had the loader gone on to them.
  await new Promise((r) => setTimeout(r, 2000));
  assert.equal(await text('#err'), 'The players and blasters did not load. Keep models.js in the same folder as index.html and reload.');
  assert.equal(page.errors.length, 1, page.errors.join('\n'));
});

// Loads a match with everyone standing still, so a test decides who moves and when.
// Saved keys are dropped first, because a test that rebinds them would hand them to a later match; other settings stay.
const match = async () => {
  await value("localStorage.removeItem('park-binds')").catch(() => {});
  await open();
  await until(ready);
  await value('OTB.hold(true)');
  await click('#play');
  await play(6);
  // A bot can be caught crouched, diving or in the air over cover, and nothing moves it on once the tick is replaced.
  await value(`game.tick = (dt) => { player(dt); stepDarts(dt); }; game.clock = 1e6;
    game.chars.forEach((c, i) => { if (c !== game.you) Object.assign(c, { x: -18, z: 14 + i * 0.7, y: 0, vx: 0, vz: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, dive: 0, vault: 0, recover: 0 }); }); 0`);
};
// Runs in the page. It adds `fingerGaps`: how many millimetres of air lie between each finger, past its knuckle, and the
// blaster or the magazine, as they are drawn. Order: index, middle, ring, little, thumb.
const addFingerGaps = () => {
  const faces = (g) => {
    const p = g.attributes.position, I = g.index.array, out = [];
    for (let i = 0; i < I.length; i += 3) {
      const t = new THREE.Triangle(...[0, 1, 2].map((k) => new V3().fromBufferAttribute(p, I[i + k]))), s = new THREE.Sphere();
      t.getMidpoint(s.center);
      s.radius = Math.max(...[t.a, t.b, t.c].map((v) => v.distanceTo(s.center)));
      out.push([t, s]);
    }
    return out;
  };
  const parts = (names) => joined(names.map((n) => model('gun_' + n)));
  const solids = {
    blaster: faces(parts(['body', 'bolt', 'charge', 'trigger', 'mag', 'smoke'])),
    magazine: faces(parts(['mag', 'smoke']).translate(-MAGC.x, -MAGC.y, -MAGC.z)),
  };
  const skin = (piece, first) => {
    const { position: p, skinIndex: bone, skinWeight: pull } = model(piece, true).attributes, fingers = [[], [], [], [], []];
    for (let i = 0; i < p.count; i++) {
      const j = bone.getX(i) - first;
      if (j >= 0 && j < 15 && j % 3) fingers[Math.floor(j / 3)].push([new V3().fromBufferAttribute(p, i), [0, 1, 2, 3].map((k) => [bone.getComponent(i, k), pull.getComponent(i, k)]).filter(([, w]) => w)]);
    }
    return fingers;
  };
  const first = { L: skin('handL', 1), R: skin('handR', 1) }, third = { L: skin('body', 18), R: skin('body', 33) }, near = new V3();
  const placed = (fingers, skeleton, solid) => {
    skeleton.update();
    const back = solid.matrixWorld.clone().invert(), bones = skeleton.bones.map((_, i) => back.clone().multiply(new M4().fromArray(skeleton.boneMatrices, i * 16)));
    return fingers.map((points) => points.map(([v, pulls]) => pulls.reduce((sum, [b, w]) => sum.addScaledVector(near.copy(v).applyMatrix4(bones[b]), w), new V3())));
  };
  const measure = (fingers, skeleton, solid, what) => {
    return placed(fingers, skeleton, solid).map((P) => {
      const hull = new THREE.Sphere().setFromPoints(P);
      let best = 0.2;
      for (const [t, s] of solids[what]) {
        if (s.center.distanceTo(hull.center) - s.radius - hull.radius >= best) continue;
        for (const p of P) if (s.center.distanceTo(p) - s.radius < best) { t.closestPointToPoint(p, near); best = Math.min(best, near.distanceTo(p)); }
      }
      return Math.round(best * 1e4) / 10;
    });
  };
  // How far the fingers are inside the foregrip. A sideways line from a point in there leaves through one more wall than it enters by.
  const grip = faces(model('gun_body')).map(([t]) => t).filter((t) => [t.a, t.b, t.c].every((v) => v.y < -0.04 && v.z < -0.15)), box = new THREE.Box3().setFromPoints(grip.flatMap((t) => [t.a, t.b, t.c]));
  const walls = grip.map((t) => [t, Math.sign(t.getNormal(new V3()).x)]).filter(([, way]) => way), line = new THREE.Ray(new V3(), new V3(1, 0, 0));
  const sunk = (fingers, skeleton, solid) => {
    let most = 0;
    for (const p of placed(fingers, skeleton, solid).flat()) {
      if (!box.containsPoint(p)) continue;
      line.origin.copy(p);
      if (walls.reduce((n, [t, way]) => n + (line.intersectTriangle(t.a, t.b, t.c, false, near) ? way : 0), 0) > 0) most = Math.max(most, Math.min(...grip.map((t) => t.closestPointToPoint(p, near).distanceTo(p))));
    }
    return Math.round(most * 1e4) / 10;
  };
  window.fingerGaps = {
    first(k, what = 'blaster') { vmScene.updateMatrixWorld(true); const P = vmG[gun.id]; return measure(first[k], hands[k].g.skeleton, what === 'magazine' ? P.mag : P.g, what); },
    third(c, k, what = 'blaster') { c.root.updateMatrixWorld(true); return measure(third[k], c.skel, what === 'magazine' ? c.magazine : c.gun, what); },
    firstSunk() { vmScene.updateMatrixWorld(true); return sunk(first.L, hands.L.g.skeleton, vmG[gun.id].g); },
    thirdSunk(c) { c.root.updateMatrixWorld(true); return sunk(third.L, c.skel, c.gun); },
  };
};
const TOUCHING = 4; // millimetres: the grips are fitted to within 3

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

// Every way a player can stand or move, as the numbers that pose one. `ph` is where in a step the legs are.
const POSES = {
  aiming: {}, 'aiming up': { pitch: 0.8 }, 'aiming down': { pitch: -0.8 }, resting: { ready: 0.2 }, walking: { vz: -1.5, ph: 1 }, running: { ready: 0, vz: -5.5, ph: 1 }, 'running, next step': { ready: 0, vz: -5.5, ph: 2.6 },
  sidestepping: { vx: 3, ph: 1 }, 'backing off': { vz: 2.5, ph: 2 }, crouching: { crouch: 1 }, 'walking crouched': { crouch: 1, vz: -1.5, ph: 4 }, kneeling: { crouch: 1, kneel: 1 }, prone: { prone: 1 }, 'prone, resting': { prone: 1, ready: 0 }, 'prone, reloading': { prone: 1, rel: 0.55 },
  crawling: { prone: 1, vz: -0.8, ph: 1.5 }, sliding: { slide: 1 }, jumping: { air: 1 }, 'leaning left': { lean: -1 }, 'leaning right': { lean: 1 }, reloading: { rel: 0.55 }, out: { outT: 1, out: true },
};
// Runs in the page. It adds `posed(c, how)`, which holds a player in one of POSES until every damped number has settled.
const addPosed = () => {
  window.posed = (c, how) => {
    Object.assign(c, { x: -10, y: 0, z: 9, yaw: 0, pitch: 0, ready: 1, rel: 0, vx: 0, vz: 0, spd: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, land: 0, lean: 0, outT: 0, out: false, kick: 0 }, how);
    for (let i = 0; i < 60; i++) { c.ph = how.ph ?? 0; c.pose(1 / 60); }
    c.root.updateMatrixWorld(true);
  };
};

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

// Intent: darts stick on what is seen. The two walls behind a start sign meet, so none passes through its middle.
// The bell and its ladder stand in front of each sign, so these darts start behind them.
test('a dart at the middle of either start sign, or just above it, stops there', async () => {
  await match();
  const hit = await value(`[-1, 1].flatMap((s) => [1.04, 1.9].map((y) => {
    clearDarts();
    const d = fireDart(new V3(s * (FX - .7), y, 0), new V3(s, 0, 0), 30, 0, game.you);
    for (let i = 0; i < 60 && d.st === 1; i++) stepDarts(1 / 120);
    return d.who?.type ?? 'nothing';
  }))`);
  assert.deepEqual(hit, ['bamboo', 'bamboo', 'bamboo', 'bamboo']);
});

// Intent: "Raw mouse switch in settings, on by default".
test('shows Raw mouse on by default', async () => {
  await fresh();
  await value(`OTB.menu.settings('mouse')`);
  assert.equal(await value(`document.querySelector('[data-s=rawMouse]').checked`), true);
  assert.equal(await value(`document.querySelector('[data-s=rawMouse]').nextElementSibling.textContent`), 'On');
  assert.deepEqual(page.errors, []);
});

// Intent: "refusal of raw input still locks the pointer".
test('falls back to a normal pointer lock when raw input is refused', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await value(`(() => {
    const canvas = document.querySelector('canvas'), calls = [];
    canvas.requestPointerLock = function (opts) {
      calls.push(opts ? { unadjustedMovement: !!opts.unadjustedMovement } : null);
      if (opts && opts.unadjustedMovement) { document.dispatchEvent(new Event('pointerlockerror')); return Promise.reject(new DOMException('refused', 'NotAllowedError')); }
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
      document.dispatchEvent(new Event('pointerlockchange'));
      return Promise.resolve();
    };
    window.__lockCalls = calls;
  })()`);
  await click('#play');
  await until('OTB.app.locked === true');
  assert.deepEqual(await value('window.__lockCalls'), [{ unadjustedMovement: true }, null]);
  assert.equal(await value('OTB.app.locked'), true);
  assert.equal(await value('OTB.app.free'), false);
  assert.equal(await shown('#hint'), false);
  assert.deepEqual(page.errors, []);
});

const bindForwardToI = async () => {
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=forward][data-slot="0"]').click()`);
  await key('keydown', 'KeyI');
  await key('keyup', 'KeyI');
};

// Intent: "a chosen key works in park and match after a reload".
test('moves in a match with a rebound key after a reload', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await bindForwardToI();
  await open();
  await until(ready);
  await value('OTB.hold(true)');
  await click('#play');
  await play(6);
  const from = await value('[OTB.me.x, OTB.me.z]');
  await key('keydown', 'KeyI');
  await play(1);
  await key('keyup', 'KeyI');
  const to = await value('[OTB.me.x, OTB.me.z]');
  assert.ok(Math.hypot(to[0] - from[0], to[1] - from[1]) > 1, `I moved from ${from} to ${to}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "on-screen prompts name the chosen key".
test('names the chosen key on the Controls tab and the bell tip', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await bindForwardToI();
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=climb][data-slot="0"]').click()`);
  await key('keydown', 'KeyG');
  await key('keyup', 'KeyG');
  assert.match(await value(`document.querySelector('[data-bind=forward][data-slot="0"]').textContent`), /I/);
  assert.match(await value(`document.querySelector('[data-bind=climb][data-slot="0"]').textContent`), /G/);
  assert.match(await text('[data-panel=controls]'), /Three against three/);
  assert.match(await text('[data-panel=controls]'), /Enter fires if the pointer stays free/);
  await click('#back');
  await click('#play');
  await play(6);
  await value(`(() => { const f = ladderFoot(OTB.game.you.team); Object.assign(OTB.me, { x: f.x, z: f.z, yaw: f.yaw }); Object.assign(OTB.game.you, { x: f.x, z: f.z }); })(); OTB.step(1 / 60, true)`);
  assert.match(await text('#tip'), /G/);
  await key('keydown', 'KeyG');
  await play(0.5);
  assert.match(await text('#tip'), /Keep holding G\./);
  await key('keyup', 'KeyG');
  assert.deepEqual(page.errors, []);
});

// Intent: "the settings footer buttons no longer overlap the key hints at 1280x720". The key strip used to cover half of them.
test('keeps Back and Restore defaults clear of the key hints at 1280 x 720', async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await fresh();
  for (const tab of ['sound', 'mouse', 'picture', 'controls']) {
    await value(`OTB.menu.settings('${tab}')`);
    if (tab === 'controls') await value(`document.querySelector('#menu').scrollTop = 1e5`); // its list is longer than the window
    const low = await value(`Math.max(...['#back', '#defaults'].map((q) => document.querySelector(q).getBoundingClientRect().bottom))`);
    const strip = await value(`document.querySelector('#keys').getBoundingClientRect().top`);
    assert.ok(low <= strip, `${tab}: the buttons end at ${low}, the key hints start at ${strip}`);
  }
  await send('Emulation.clearDeviceMetricsOverride');
  assert.deepEqual(page.errors, []);
});

// Intent: "with a warning on a double use".
test('warns when two actions share a key', async () => {
  await fresh();
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=prone][data-slot="0"]').scrollIntoView({ block: 'center' })`);
  await value(`document.querySelector('[data-bind=prone][data-slot="0"]').click()`);
  await key('keydown', 'ControlLeft');
  assert.equal(await shown('#help'), true);
  assert.match(await text('#help'), /Ctrl, Alt and Command cannot be used/);
  const help = await value(`(() => { const r = document.querySelector('#help').getBoundingClientRect(); const menu = document.querySelector('#menu').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, menuTop: menu.top, menuBottom: menu.bottom }; })()`);
  assert.ok(help.top >= help.menuTop && help.bottom <= help.menuBottom, `help ${help.top}-${help.bottom} outside menu ${help.menuTop}-${help.menuBottom}`);
  await key('keydown', 'KeyC');
  await key('keyup', 'KeyC');
  assert.equal(await shown('#bindwarn'), true);
  assert.match(await text('#bindwarn'), /C/);
  const warn = await value(`(() => { const r = document.querySelector('#bindwarn').getBoundingClientRect(); const menu = document.querySelector('#menu').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, menuTop: menu.top, menuBottom: menu.bottom }; })()`);
  assert.ok(warn.top >= warn.menuTop && warn.bottom <= warn.menuBottom, `warning ${warn.top}-${warn.bottom} outside menu ${warn.menuTop}-${warn.menuBottom}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "and a Restore defaults".
test('restores the default keys', async () => {
  await fresh();
  await bindForwardToI();
  await click('#defaults');
  assert.equal(await value('binds.forward[0]'), 'KeyW');
  assert.equal(await value(`document.querySelector('[data-bind=forward][data-slot="0"]').textContent`), 'W');
  assert.deepEqual(page.errors, []);
});

// Intent: "Add mouse wheel and side buttons as choices".
test('binds an action to the wheel and a side button', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=reload][data-slot="0"]').click()`);
  await value(`dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true }))`);
  assert.equal(await value('binds.reload[0]'), 'WheelUp');
  assert.equal(await value(`document.querySelector('[data-bind=reload][data-slot="0"]').textContent`), 'Wheel up');
  await value(`document.querySelector('[data-bind=jump][data-slot="0"]').click()`);
  // A real side-button press, with the pointer still on the listening button, in a tab that already has history.
  const jumpBtn = await value(`(() => { const r = document.querySelector('[data-bind=jump][data-slot="0"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: jumpBtn.x, y: jumpBtn.y, button: 'back', buttons: 8, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: jumpBtn.x, y: jumpBtn.y, button: 'back', buttons: 0, clickCount: 1 });
  assert.equal(await value('binds.jump[0]'), 'Mouse3');
  assert.equal(await value(`document.querySelector('[data-bind=jump][data-slot="0"]').textContent`), 'Side button');
  assert.match(await value('location.href'), /index\.html/);
  await click('#back');
  await click('#play');
  await play(6);
  await key('keydown', 'Enter');
  await play(0.2);
  await key('keyup', 'Enter');
  await play(1);
  await value(`dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true }))`);
  await play(0.3);
  assert.ok(await value('gun.rel') > 0, 'wheel up reloads');
  await play(1);
  const href = await value('location.href');
  const view = await value(`(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: view.x, y: view.y, button: 'back', buttons: 8, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: view.x, y: view.y, button: 'back', buttons: 0, clickCount: 1 });
  await play(0.2);
  assert.equal(await value('location.href'), href, 'side button stays in the match');
  assert.equal(await value('stance.air'), true, 'side button jumps');
  assert.deepEqual(page.errors, []);
});

const still = async () => {
  await match();
  await value(`game.chars.forEach((c) => { if (c !== game.you) c.out = true; });
    me.x = 0; me.z = 10.5; me.y = groundY(0, 10.5); me.vx = me.vz = 0; me.yaw = Math.PI; me.pitch = 0;
    stance.reset(); gun.refill(); gun.id = 0; gun.ads = 0; gun.run = 0; gun.cy = 9; app.active = true; app.mode = 'game';
    for (let i = 0; i < 8; i++) OTB.step(1 / 60, false); 0`);
};

// Intent: the approved hip-fire plan sets standing hip spread .004, scoped .0025, a steady .0015 while moving, .01 in a jump, and nothing extra for lean.
test('reads the approved hip and scoped spread', async () => {
  await still();
  const seen = await value(`(() => {
    const read = () => gun.spread();
    const out = { stand: read() };
    gun.ads = 1; out.scoped = read(); gun.ads = 0;
    me.vx = 3.9; out.walk = read(); me.vx = 0;
    stance.st = 'crouch'; out.crouch = read(); stance.st = 'kneel'; out.kneel = read(); stance.st = 'stand';
    stance.st = 'prone'; out.prone = read(); stance.st = 'stand';
    stance.lean = 1; out.lean = read(); stance.lean = 0;
    stance.air = true; out.jump = read(); stance.air = false;
    gun.id = 2; out.midnight = read(); gun.id = 0;
    return out; })()`);
  assert.equal(seen.stand, 0.004);
  assert.equal(seen.scoped, 0.0025);
  assert.equal(seen.walk, 0.0055);
  assert.equal(seen.crouch, 0.0034);
  assert.equal(seen.kneel, 0.0034);
  assert.equal(seen.prone, 0.0032);
  assert.equal(seen.lean, 0.004);
  assert.equal(seen.jump, 0.014);
  assert.equal(seen.midnight, 0.0024);
  assert.deepEqual(page.errors, []);
});

// Intent: hip darts converge on what the dot covers, including past a teammate, and a shot the dot can see leaves the look line when the muzzle is behind cover.
test('sends a hip dart toward the look line and past own cover', async () => {
  await still();
  const seen = await value(`(() => {
    const spread = gun.spread.bind(gun);
    gun.spread = () => 0;
    me.x = -12; me.z = 5; me.y = groundY(-12, 5); me.vx = me.vz = 0; me.yaw = -Math.PI / 2; me.pitch = 0;
    stance.reset(); gun.refill(); gun.id = 0; gun.ads = 0; gun.cy = 9; gun.run = 0;
    for (let i = 0; i < 8; i++) OTB.step(1 / 60, false);
    gun.draw(1 / 60); cam.updateMatrixWorld(true);
    const eye = cam.position.clone(), dir = cam.getWorldDirection(new V3());
    const far = eye.clone().addScaledVector(dir, 20);
    const mate = game.chars.find((c) => c !== game.you && c.team === game.you.team);
    Object.assign(mate, { out: false, x: eye.x + dir.x * 2, z: eye.z + dir.z * 2, y: 0, vx: 0, vz: 0 });
    mate.pose(1 / 60);
    const lookPastMate = firstLook(eye, dir).distanceTo(eye);
    mate.out = true;
    const foe = game.chars.find((c) => c.team !== game.you.team);
    // A look at eye height misses a soldier facing along the lane: the head sits off the body line and the chest sits below the look.
    Object.assign(foe, { out: false, x: far.x, z: far.z, y: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0, ready: 1 });
    foe.pose(1 / 60);
    const lookFar = firstLook(eye, dir).distanceTo(eye);
    clearDarts(); gun.refill(); gun.cy = 9;
    gun.fire();
    const hip = darts.find((d) => d.st === 1);
    const shot = hip.v.clone().setY(0).normalize(), toFar = far.clone().sub(hip.p).setY(0).normalize();
    const miss = toFar.clone().cross(shot).length() * 20;
    foe.out = true;
    gun.spread = spread;
    clearDarts(); gun.refill(); gun.cy = 9;
    let placed = false;
    // Low cover can hide the muzzle while the eye still sees over it.
    search: for (const b of bunkers) for (const dist of [0.35, 0.7, 1.1]) for (const side of [1, -1]) {
      me.x = b.x; me.z = b.z + side * (b.rad + dist); me.y = groundY(me.x, me.z); me.yaw = side > 0 ? 0 : Math.PI; me.pitch = 0;
      for (let i = 0; i < 6; i++) OTB.step(1 / 60, false);
      gun.draw(1 / 60); cam.updateMatrixWorld(true);
      const mz = vmG[gun.id].g.localToWorld(AT.muzzle.clone()); mz.applyMatrix4(cam.matrixWorld);
      const look2 = firstLook(cam.position, cam.getWorldDirection(new V3()));
      if ((bunkerHit(mz.x, mz.y, mz.z) || !segClear(cam.position, mz) || !segClear(mz, look2)) && look2.distanceTo(cam.position) > 2) { placed = true; break search; }
    }
    gun.fire();
    const cover = darts.find((d) => d.st === 1);
    const fromEye = cover ? cover.p.distanceTo(cam.position) : 99;
    return { miss, placed, fromEye, lookPastMate, lookFar };
  })()`);
  assert.ok(seen.lookPastMate > 10, `the look stopped on a teammate at ${seen.lookPastMate} m`);
  assert.ok(seen.lookFar > 18 && seen.lookFar < 21, `the look missed the 20 m target at ${seen.lookFar} m`);
  assert.ok(seen.miss < 0.04, `hip dart missed the far look point by ${seen.miss} m`);
  assert.ok(seen.placed, 'no cover stood between the muzzle and a clear look line');
  assert.ok(seen.fromEye < 0.2, `cover shot left ${seen.fromEye} m from the eye`);
  assert.deepEqual(page.errors, []);
});

// Intent: a shot the hip dot can see clears the shooter's own folding screen. The leaves are 0.06 m thick, so a 0.1 m step can miss one the muzzle has poked through.
test('keeps a hip or scoped dart behind the folding screen', async () => {
  await still();
  const seen = await value(`(() => {
    const screens = bunkers.filter((b) => b.type === 'byobu');
    const rows = [];
    const pose = (wall, st, ads, axis, side, dist) => {
      if (axis === 'x') { me.x = wall.x + side * dist; me.z = wall.z; me.yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { me.x = wall.x; me.z = wall.z + side * dist; me.yaw = side > 0 ? 0 : Math.PI; }
      me.y = groundY(me.x, me.z); me.vx = me.vz = 0; me.pitch = 0;
      stance.reset(); stance.set(st);
      gun.refill(); gun.id = 0; gun.ads = ads; gun.run = 0; gun.cy = 9; app.mouse = ads ? 4 : 0;
      for (let i = 0; i < 16; i++) OTB.step(1 / 60, false);
      if (axis === 'x') { me.x = wall.x + side * dist; me.z = wall.z; }
      else { me.x = wall.x; me.z = wall.z + side * dist; }
      me.y = groundY(me.x, me.z);
      gun.draw(1 / 60); cam.updateMatrixWorld(true);
    };
    for (const wall of screens) for (const st of ['crouch', 'kneel']) for (const ads of [0, 1]) {
      for (const axis of ['x', 'z']) for (const side of [1, -1]) for (const dist of [0.28, 0.36, 0.44, 0.52, 0.64]) {
        pose(wall, st, ads, axis, side, dist);
        const mz = vmG[gun.id].g.localToWorld(AT.muzzle.clone()); mz.applyMatrix4(cam.matrixWorld);
        const eye = cam.position.clone(), dir = cam.getWorldDirection(new V3());
        const look = firstLook(eye, dir);
        const lookFar = look.distanceTo(eye);
        const mzHit = !!bunkerHit(mz.x, mz.y, mz.z);
        const through = !segClear(eye, mz, 0.05);
        // the look point sits just inside what it hit, so the path stops short of it
        const short = look.clone().lerp(mz, Math.min(1, 0.1 / look.distanceTo(mz)));
        const blocked = !segClear(mz, short, 0.01);
        if (!(mzHit || through || blocked)) continue;
        clearDarts(); gun.refill(); gun.cy = 9; gun.fire();
        const dart = darts.find((d) => d.st === 1);
        const fromEye = dart ? dart.p.distanceTo(eye) : 99;
        const shot = dart ? dart.v.clone().normalize() : null;
        rows.push({
          st, ads, dist, mzHit, through, blocked, fromEye,
          past: !dart || (fromEye > 0.2 && !segClear(eye, dart.p, 0.05)),
          along: shot ? shot.dot(dir) : -1,
        });
      }
    }
    app.mouse = 0; stance.reset();
    return { rows, screens: screens.length };
  })()`);
  assert.ok(seen.screens > 0, 'the field has no folding screen');
  assert.ok(seen.rows.length > 0, 'no folding-screen pose put the muzzle in or through a leaf');
  for (const row of seen.rows) {
    assert.equal(row.past, false, `${row.st} ads ${row.ads} at ${row.dist} m started past the folding screen`);
    assert.ok(row.along > 0.9, `${row.st} ads ${row.ads} at ${row.dist} m aimed along ${row.along}`);
    if (row.mzHit || row.through || row.blocked) {
      assert.ok(row.fromEye < 0.2, `${row.st} ads ${row.ads} at ${row.dist} m left ${row.fromEye} m from the eye`);
    }
  }
  assert.ok(seen.rows.some((row) => row.fromEye < 0.2), 'no shot started from the eye, so the muzzle never poked through a folding-screen leaf');
  assert.ok(seen.rows.some((row) => row.blocked && !row.mzHit && !row.through), 'no pose had a clear muzzle behind a leaf that stood in the way of the look');
  assert.deepEqual(page.errors, []);
});

// Intent: bots cannot see or shoot through the thin folding screen, and no dart passes through it.
// Every line here crosses the screen below its top and at least 0.2 m in from its ends.
test('stops a bot\'s sight, its shots and every dart at the folding screen', async () => {
  await still();
  const seen = await value(`(() => {
    const bot = game.chars.find((c) => c.team !== game.you.team), you = game.you;
    bot.out = you.out = false; bot.climb = you.climb = null;
    const out = { lines: 0, saw: [], flew: [], sawOver: 0 };
    for (const wall of bunkers.filter((b) => b.type === 'byobu')) for (const side of [1, -1]) for (let along = -.8; along <= .8; along += .023) for (const deg of [-40, 0, 40]) {
      const turn = wall.r + deg * Math.PI / 180 + (side > 0 ? 0 : Math.PI), dir = new V3(Math.sin(turn), 0, Math.cos(turn));
      const at = (s, y) => new V3(wall.x + Math.cos(wall.r) * along + dir.x * s, y, wall.z - Math.sin(wall.r) * along + dir.z * s);
      const row = [wall.x, side, +along.toFixed(3), deg];
      const near = at(-.7, 0), far = at(.7, 0);
      bot.x = near.x; bot.z = near.z; you.x = far.x; you.z = far.z; bot.yaw = Math.atan2(-dir.x, -dir.z);
      you.hd.copy(at(.7, .9)); you.J[1].copy(at(.7, .6));
      bot.eye.copy(at(-.7, .9)); out.lines++;
      if (brain.see(bot)) out.saw.push(row);
      bot.eye.copy(at(-.7, 1.6)); you.hd.copy(at(.7, 1.5));
      if (brain.see(bot) === you) out.sawOver++;
      for (const speed of [65, 50, 35]) {
        clearDarts();
        const dart = fireDart(at(-.7, .7), dir, speed, bot.team, bot, 0);
        you.out = true;
        for (let i = 0; i < 30 && dart.st === 1; i++) stepDarts(1 / 120);
        you.out = false;
        if (dart.p.distanceTo(at(-.7, .7)) > 1) out.flew.push([...row, speed]); // the leaves end 0.94 m along
      }
    }
    // a bot that sees you over the screen, with its muzzle short of a leaf, in it and past it
    const wall = bunkers.find((b) => b.type === 'byobu'), dir = new V3(Math.sin(wall.r), 0, Math.cos(wall.r));
    const at = (s, y) => new V3(wall.x + Math.cos(wall.r) * .256 + dir.x * s, y, wall.z - Math.sin(wall.r) * .256 + dir.z * s);
    out.fired = [[-.4, 1.2], [0, .9], [.4, .8]].map(([s, y]) => {
      clearDarts();
      const near = at(-.6, 0), far = at(4, 0);
      Object.assign(bot, { x: near.x, z: near.z, yaw: Math.atan2(-dir.x, -dir.z), seen: you, react: -1, pump: -1, think: 9, mag: 9, rel: 0, duck: 0, alarm: false, mode: 'peek', tm: 1, shots: 0, lim: 9, adv: 9, path: null, spot: COVER[bot.team][0] });
      you.x = far.x; you.z = far.z; you.hd.copy(at(4, 1.5)); you.J[1].copy(at(4, 1.3));
      bot.eye.copy(at(-.6, 1.3)); bot.muz.copy(at(s, y));
      game.phase = 'live';
      brain.tick(bot, 1 / 60);
      return darts.filter((d) => d.st && d.by === bot).length;
    });
    clearDarts();
    return out;
  })()`);
  assert.ok(seen.lines > 500, `only ${seen.lines} lines crossed a folding screen`);
  assert.deepEqual(seen.saw.slice(0, 5), [], `a bot saw through the screen on ${seen.saw.length} of ${seen.lines} lines`);
  assert.equal(seen.sawOver, seen.lines, 'a bot did not see over the screen');
  assert.deepEqual(seen.flew.slice(0, 5), [], `${seen.flew.length} darts flew through the screen`);
  assert.deepEqual(seen.fired, [1, 0, 0], 'darts fired with the muzzle over the screen, in a leaf and past it');
  assert.deepEqual(page.errors, []);
});

// Intent: the scope keeps its zoom and walk speed without the 15, 20 and 25 m marks; one press fires one dart from a load of 25.
test('keeps today\'s scope, drops the 15 20 25 marks, and fires one dart a press', async () => {
  await still();
  const seen = await value(`(() => {
    app.mouse = 4; for (let i = 0; i < 40; i++) OTB.step(1 / 60, false); hud();
    app.keys = { KeyW: true }; for (let i = 0; i < 60; i++) OTB.step(1 / 60, false);
    const scoped = { ads: gun.ads, fov: cam.fov, marks: document.querySelector('#cross').innerText, walk: Math.hypot(me.vx, me.vz) };
    const marks = [];
    for (const id of [0, 1, 2]) {
      gun.id = id; gun.ads = 1; app.mouse = 4;
      for (let i = 0; i < 8; i++) OTB.step(1 / 60, false);
      hud(); marks.push(document.querySelector('#cross').innerText.trim());
    }
    gun.id = 0; app.keys = {}; app.mouse = 0; for (let i = 0; i < 20; i++) OTB.step(1 / 60, false); hud();
    const hip = document.querySelector('#cross').innerHTML;
    gun.refill(); gun.cy = 9; gun.run = 0; clearDarts();
    const before = gun.s.mag + gun.s.chamber;
    gun.press(); OTB.step(1 / 60, false);
    const afterPress = darts.filter((d) => d.st).length;
    app.mouse = 1; gun.press();
    for (let i = 0; i < 90; i++) OTB.step(1 / 60, false);
    const held = darts.filter((d) => d.st).length;
    app.mouse = 0;
    gun.run = 1; gun.cy = 9; gun.s.chamber = true; const sprint = gun.fire();
    return { scoped, marks, hip, before, afterPress, held, sprint, load: LOAD, speeds: BL.map((b) => b.v), drop: DART.g };
  })()`);
  assert.ok(seen.scoped.ads > 0.9);
  assert.ok(Math.abs(seen.scoped.fov - 52) < 0.2, `scoped fov ${seen.scoped.fov}`);
  assert.ok(Math.abs(seen.scoped.walk - 2.2) < 0.15, `scoped walk ${seen.scoped.walk}`);
  assert.deepEqual(seen.marks, ['', '', '30 m']);
  assert.doesNotMatch(seen.scoped.marks, /15 m|20 m|25 m/);
  assert.match(seen.hip, /class="d"/);
  assert.equal(seen.before, 25);
  assert.equal(seen.afterPress, 1);
  assert.equal(seen.held, 1);
  assert.equal(seen.sprint, undefined);
  assert.equal(seen.load, 25);
  assert.deepEqual(seen.speeds, [65, 55, 75]);
  assert.equal(seen.drop, 0.35 * 9.81);
  assert.deepEqual(page.errors, []);
});

// Otis starts 3 m to the side of a spot 8 m in front of you, walks to it in three seconds, stands for one and fires one real
// dart at your chest. Returns where you stood and where the dart is drawn on you, at the step that tags you.
const tagged = async () => {
  await match();
  return value(`(() => {
    const s = game.chars[5], y = game.you, step = (n) => { for (let i = 0; i < n; i++) OTB.step(1 / 60, false); };
    for (let i = 0; i < 180; i++) { Object.assign(s, { x: y.x + 8, z: y.z + 3 * (1 - i / 180), vz: -1, yaw: Math.PI / 2 }); step(1); }
    Object.assign(s, { z: y.z, vz: 0 });
    step(60);
    const to = y.J[1], yaw = Math.atan2(s.muz.x - to.x, s.muz.z - to.z), [pitch] = solve(Math.hypot(to.x - s.muz.x, to.z - s.muz.z), to.y - s.muz.y, BL[0].v);
    fireDart(s.muz, new V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), BL[0].v, s.team, s, 0);
    for (let i = 0; i < 120 && !y.out; i++) step(1);
    const d = darts.find((d) => d.st === 4 && d.who === y);
    return d && { slot: d.i, at: new V3().setFromMatrixPosition(new M4().multiplyMatrices(d.o.matrixWorld, d.m)).toArray(), you: [y.x, y.z] }; })()`);
};
const WATCHING = /^Watching Ines\./;

// Intent: the approved plan: after you are out, "play the last four seconds from behind the shooter, with the dart's path
// marked, then go to the teammate view", "the replay ends on the same tag that happened", "memory stays under 1 MB", and it
// "never shows opponents' present places".
test('replays your tag from behind the shooter, ending with the dart where it struck you', async () => {
  const tag = await tagged();
  assert.ok(tag, 'the dart tags you');
  await play(1.5);
  const [on, title, told] = await value(`[replay.on, document.querySelector('#big b').textContent, document.querySelector('#big span').textContent]`);
  assert.deepEqual([on, title], [false, 'You are out']);
  // Each picture is read as it would be drawn. Otis is moved away first: that is where he is now, not where he was.
  const seen = await value(`(() => {
    const s = game.chars[5], real = renderFrame, pictures = [], m = new M4(), at = new V3();
    Object.assign(s, { x: 15, z: -10 });
    renderFrame = () => {
      if (!replay.on) return;
      m.fromArray(dartI.instanceMatrix.array, ${tag.slot} * 16); const dart = at.setFromMatrixPosition(m).toArray();
      replay.mesh.getMatrixAt(replay.mesh.count - 1, m); const end = replay.mesh.count ? new V3(0, 0, 1).applyMatrix4(m).toArray() : null;
      pictures.push({ cam: [cam.position.x, cam.position.z], otis: [s.x, s.z], dart, end, caption: document.querySelector('#replaycap').checkVisibility() && document.querySelector('#replaycap span').textContent });
    };
    let present = null;
    for (let i = 0; i < 420; i++) { OTB.step(1 / 60, true); if (i === 60) present = [s.x, s.z]; }
    renderFrame = real;
    return { pictures, present, tip: document.querySelector('#tip').textContent, on: replay.on }; })()`);
  const [first, last] = [seen.pictures[0], seen.pictures.at(-1)], [yx, yz] = tag.you;
  const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  assert.match(told, /^Otis got you from \d+ m$/);
  assert.equal(first.caption, `${told}. Any key or click skips.`);
  // Four seconds before the tag he was only just setting off, nearly 3 m to the side.
  assert.ok(first.otis[1] - yz > 2 && Math.abs(first.otis[0] - yx - 8) < .1, `Otis is first shown at ${first.otis}, you at ${tag.you}`);
  assert.deepEqual(seen.present, [15, -10], 'between pictures the match has him where he is now');
  for (const { cam, otis } of seen.pictures) assert.ok(apart(cam, otis) < 4 && (cam[0] - otis[0]) * (yx - otis[0]) + (cam[1] - otis[1]) * (yz - otis[1]) < 0, `camera ${cam} is not behind Otis at ${otis}`);
  assert.ok(apart(last.dart, tag.at) < .02, `the dart is last drawn at ${last.dart}, you saw it strike at ${tag.at}`);
  // The path follows the flight to the rounded shape a hit is judged on, which lies a few centimetres off the body's surface.
  assert.ok(last.end && apart(last.end, tag.at) < .15, `the marked path ends at ${last.end}, the dart struck at ${tag.at}`);
  // Four seconds of play and a short hold on the tag, at 60 pictures a second.
  assert.ok(seen.pictures.length > 240 && seen.pictures.length < 300, `${seen.pictures.length} pictures`);
  assert.equal(seen.on, false);
  assert.match(seen.tip, WATCHING);
  assert.ok(await value('replay.bytes') < 1e6);
  assert.deepEqual(page.errors, []);
});

// Intent: the replay shows what happened, and the approved dive spec poses both views: a player diving now is replayed as they stood then.
test('replays a standing player standing, though they are diving by the time it shows', async () => {
  assert.ok(await tagged(), 'the dart tags you');
  await play(1.5);
  const seen = await value(`(() => {
    for (let i = 0; i < 300 && !replay.on; i++) OTB.step(1 / 60, true);
    const s = game.chars[5];
    s.dive = 0.3; s.pose(0);
    const diving = s.hd.y;
    replay.play(0);
    const shown = { head: s.hd.y, dive: s.dive };
    replay.restore();
    return { diving, shown, after: s.dive };
  })()`);
  assert.ok(seen.diving < 1.2, `the dive pose put the head at ${seen.diving} m`);
  assert.equal(seen.shown.dive, 0);
  assert.ok(seen.shown.head > 1.2, `replayed head at ${seen.shown.head} m`);
  assert.equal(seen.after, 0.3);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: "Any key skips it". A click does too, as it is what moves on in the teammate view.
test('ends the replay on any key or click, without also acting on it', async () => {
  // A click reaches the game by one path with the pointer held and by another while it is free.
  const clickView = (held) => value(`(() => { app.locked = ${held}; const c = document.querySelector('canvas'); c.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); c.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })); })()`);
  for (const [name, skip] of [['a key with no other use', () => press('KeyB')], ['Space', () => press('Space')],
    ['a click', () => clickView(true)], ['a click with the pointer free', () => clickView(false)]]) {
    await tagged();
    await play(2.5);
    assert.equal(await value('replay.on'), true, name);
    await skip();
    await play(0.1);
    // Space and a click change teammate once you are watching one, so Ines being first shows the press was spent on the replay.
    assert.equal(await value('replay.on'), false, name);
    assert.match(await text('#tip'), WATCHING, name);
    await play(1);
    assert.equal(await value('replay.on'), false, `${name}: it does not start again`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: "a setting turns it off".
test('shows the teammate view straight away when the replay is turned off in Settings', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await value(`OTB.menu.settings('picture')`);
  await click('[data-s=replay]');
  assert.equal(await value("document.querySelector('[data-s=replay]').parentElement.querySelector('output').textContent"), 'Off');
  await tagged();
  await play(2);
  assert.equal(await value('replay.on'), false);
  assert.match(await text('#tip'), WATCHING);
  await value('localStorage.clear()');
  assert.deepEqual(page.errors, []);
});

// Intent: dive throws a sprinting player about 2.5 m into prone, refuses a shot in the air, then recovers.
// Vault carries a player over cover up to about 1.1 m in about half a second with the blaster down.
const down = (code) => key('keydown', code);
const up = (code) => key('keyup', code);

test('a sprinting prone dives, a jump over the log vaults, and walking prone still drops in place', async () => {
  await match();
  await value('app.active = true; app.mode = "game"; Object.assign(me, { x: -20, z: 16, yaw: -Math.PI / 2, vx: 0, vz: 0 }); stance.reset(); gun.refill()');
  await down('KeyW');
  await down('ShiftLeft');
  await play(0.8);
  const from = await value('[me.x, me.z]');
  await down('KeyZ');
  await play(0.12);
  const diving = await value('({ dive: stance.dive, prone: game.you.prone, ready: game.you.ready, shot: gun.fire(), cam: stance.h, head: game.you.hd.y })');
  assert.ok(diving.dive > 0, `dive ${diving.dive}`);
  assert.equal(diving.shot, undefined);
  await play(0.45);
  const landed = await value('({ x: me.x, z: me.z, st: stance.st, recover: stance.recover, dive: stance.dive })');
  const travelled = Math.hypot(landed.x - from[0], landed.z - from[1]);
  assert.ok(Math.abs(travelled - 2.5) < 0.45, `dove ${travelled} m`);
  assert.equal(landed.st, 'prone');
  assert.equal(landed.dive, 0);
  assert.ok(landed.recover > 0, `recovery ${landed.recover}`);
  assert.ok(diving.head < 1.2, `dive head ${diving.head}`);
  await up('KeyZ');
  await up('ShiftLeft');
  await up('KeyW');
  await play(0.5);

  await value('Object.assign(me, { x: -20, z: 16, yaw: -Math.PI / 2, vx: 0, vz: 0 }); stance.reset()');
  await down('KeyW');
  await play(0.4);
  const walkFrom = await value('[me.x, me.z]');
  await down('KeyZ');
  await play(0.05);
  const dropped = await value('({ dive: stance.dive, st: stance.st, x: me.x, z: me.z })');
  assert.equal(dropped.dive, 0);
  assert.equal(dropped.st, 'prone');
  assert.ok(Math.hypot(dropped.x - walkFrom[0], dropped.z - walkFrom[1]) < 0.5);
  await up('KeyZ');
  await up('KeyW');

  // Aiming is not sprinting, so the key drops in place.
  await value('Object.assign(me, { x: -20, z: 16, yaw: -Math.PI / 2, vx: 0, vz: 0 }); stance.reset(); app.mouse = 4');
  await down('ShiftLeft');
  await down('KeyW');
  await play(0.5);
  await down('KeyZ');
  const aimed = await value('({ dive: stance.dive, st: stance.st })');
  assert.deepEqual(aimed, { dive: 0, st: 'prone' });
  await up('KeyZ');
  await up('KeyW');
  await up('ShiftLeft');
  await value('app.mouse = 0');
  await value('Object.assign(me, { x: 7.34, z: -5.2, yaw: Math.PI, vx: 0, vz: 0 }); stance.reset(); gun.refill()');
  await down('KeyW');
  await play(0.15);
  await value('OTB.step(1 / 60, true)');
  const raised = await value('vmG[gun.id].g.position.y');
  await down('Space');
  await play(0.2);
  await value('OTB.step(1 / 60, true)');
  const stowed = await value('vmG[gun.id].g.position.y');
  assert.ok(stowed < raised - 0.08, `the blaster in view moved from ${raised} to ${stowed}`);
  const vaulting = await value('({ vault: stance.vault, ready: game.you.ready, hop: stance.hop, shot: gun.fire() })');
  assert.ok(vaulting.vault > 0, `vault ${vaulting.vault}`);
  assert.ok(vaulting.ready < 0.4, `blaster ready ${vaulting.ready}`);
  assert.equal(vaulting.shot, undefined);
  // Step by step to the landing: the last step still moves at the vault's own pace, as the server moves it.
  const pace = await value(`(() => {
    const during = Math.hypot(me.vx, me.vz);
    for (let i = 0; i < 60 && stance.vault > 0; i++) OTB.step(1 / 60, false);
    return { during, landing: Math.hypot(me.vx, me.vz) };
  })()`);
  assert.ok(Math.abs(pace.landing - pace.during) < 0.01, `vault pace ${pace.during}, landing step ${pace.landing}`);
  await play(0.2);
  const over = await value('({ x: me.x, z: me.z, vault: stance.vault, hop: stance.hop })');
  assert.equal(over.vault, 0);
  assert.ok(over.z > -4.22, `landed at z ${over.z}`);
  const inside = await value('(() => { const p = { x: me.x, z: me.z }; return pushOut(p, 0.32, 0); })()');
  assert.equal(inside, false);
  await up('Space');
  await up('KeyW');
  assert.deepEqual(page.errors, []);
});

// Intent: bots use dive and vault at low rates and still finish points.
test('bots sometimes dive and sometimes vault, without doing either constantly', async () => {
  // Three fixed random sequences, so one unlucky run of rare rolls cannot decide the result and a failure repeats.
  const totals = { dives: 0, vaults: 0, points: 0 };
  for (const seed of [1, 2, 3]) {
    await open();
    await until(ready);
    await value('OTB.hold(true)');
    await value(`(() => { let s = ${seed}; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()`);
    await click('#play');
    await play(6);
    const seen = await value(`(() => {
      let dives = 0, vaults = 0, points = 0, burst = false, phase = game.phase;
      const was = game.chars.map((c) => ({ dive: 0, vault: 0, lastDive: -99, lastVault: -99 }));
      for (let i = 0; i < 300 * 60; i++) {
        game.score[0] = game.score[1] = 0;  // so that no side takes the match and ends the watch
        OTB.step(1 / 60, false);
        if (game.phase === 'won' && phase !== 'won') points++;
        phase = game.phase;
        game.chars.forEach((c, n) => {
          if (c === game.you) return;
          if ((c.dive ?? 0) > 0 && was[n].dive <= 0) { dives++; if (i / 60 - was[n].lastDive < 4) burst = true; was[n].lastDive = i / 60; }
          if ((c.vault ?? 0) > 0 && was[n].vault <= 0) { vaults++; if (i / 60 - was[n].lastVault < 3) burst = true; was[n].lastVault = i / 60; }
          was[n].dive = c.dive ?? 0; was[n].vault = c.vault ?? 0;
        });
      }
      return { dives, vaults, points, burst };
    })()`);
    assert.equal(seen.burst, false, 'bots dived or vaulted in a burst');
    for (const kind in totals) totals[kind] += seen[kind];
    assert.deepEqual(page.errors, []);
  }
  assert.ok(totals.dives >= 1, `bot dives ${totals.dives}`);
  assert.ok(totals.vaults >= 1, `bot vaults ${totals.vaults}`);
  assert.ok(totals.points >= 3, `points finished ${totals.points}`);
});

// a click the browser counts as the player's own, which element.click() is not
const trustedClick = async (selector) => {
  const { x, y } = await value(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
};
const uploaded = () => value('[OTB.renderer.info.memory.geometries, OTB.renderer.info.memory.textures]');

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

// Intent: a match entered from the hub's arena door has had no click, so it schedules no sound until one.
test('stays silent in a match from the arena door until the first key', async () => {
  await open(undefined, '#match&debug');
  await until(`!!window.OTB && OTB.app.mode === 'game'`);
  await value('OTB.hold(true)');
  await play(1);
  assert.equal(await value('audio'), null);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w' });
  await until(`audio?.ctx.state === 'running'`);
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
