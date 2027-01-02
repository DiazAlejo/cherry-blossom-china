// Intent: the game plays from its separate files and still opens and plays through the build's local address; each later test names its own.
// Run: node --test tests/game-menus-and-body.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { FIRST_VEST, NO_TEAM, RATES, ROUND } from '../backend/shared/config.ts';
import { encodeServer, NO_SLOT, PHASE } from '../backend/shared/protocol.ts';
import { openGame, page,  key, FIELDS, POSES, TOUCHING, addArmAngles, addFingerGaps, addPosed, cameBack, click, down, focused, fresh, loseGraphics, match, open, openField, play, press, ready, screen, shown, still, text, trustedClick, until, up, uploaded, value } from './game-helpers.mjs';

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

// Intent: the helmet shows above cover and takes the vest's colour, so blue and yellow vests "cannot be worn in matches".
test('dresses a player who picked blue or yellow in orange for a match, and keeps the pick for the hub', async () => {
  const helmet = (who) => value(`${who}.paint.c.value[FIG.slots.findIndex((s) => s.name === 'vestMain')].toArray().slice(0, 3)`);
  await fresh();
  const orange = await value('FIG.vests.orange.colors[0]');
  for (const vest of ['blue', 'yellow']) {
    await value(`localStorage.setItem('park-settings', JSON.stringify({ vest: '${vest}' }))`);
    await open();
    await until(ready);
    assert.deepEqual(await value(`[...document.querySelectorAll('#vest button')].map((b) => b.dataset.v)`), ['orange', 'teal', 'arctic', 'sakura', 'midnight', 'volt']);
    assert.equal(await value(`document.querySelector('#vest [aria-pressed=true]').dataset.v`), 'orange');
    await click('#play');
    for (const who of ['game.you', 'menu.hero']) (await helmet(who)).forEach((c, i) => assert.ok(Math.abs(c - orange[i]) < 1e-4, `${who} picked ${vest}`));
    assert.equal(await value(`JSON.parse(localStorage.getItem('park-settings')).vest`), vest);
  }
  await fresh();
});

// Intent: the game still opens in a browser that keeps nothing, as its settings already allow.
test('reaches the set-up screen when the browser refuses storage', async () => {
  await open(undefined, { drawLoad: false, beforeLoad: `for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get() { throw new DOMException('denied', 'SecurityError'); } });` });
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
  // The magazine in, the spare magazines or a change under way, and the darts the point still allows.
  const bullets = () => value(`[...document.querySelectorAll('#gun b, #gun small, #gun i')].map((e) => e.textContent)`);
  assert.deepEqual(await bullets(), ['25', '/ 5', `${ROUND.darts} left`]);

  await key('keydown', 'Enter');
  await play(0.2);
  await key('keyup', 'Enter');
  await play(1);
  assert.deepEqual(await bullets(), ['24', '/ 5', `${ROUND.darts - 1} left`]);
  await press('KeyR');
  await play(0.3);
  assert.deepEqual(await bullets(), ['swapping', `${ROUND.darts - 1} left`]);
  assert.deepEqual(page.errors, []);
});

// Intent: a page that came back during a point showed full blasters and a full count while the room kept the real ones.
test('shows what the room says your blasters still hold when you come back during a point', async (t) => {
  // A room that takes the connection and never answers; the test says for it what a match room says to a returning player.
  const sockets = [];
  const room = createServer().on('upgrade', (request, socket) => sockets.push(socket));
  await new Promise((ok) => room.listen(0, '127.0.0.1', ok));
  t.after(() => { sockets.forEach((socket) => socket.destroy()); room.close(); });
  await value('localStorage.clear()').catch(() => {});
  await open(`#debug&room=ws://127.0.0.1:${room.address().port}`);
  await until(ready);
  await click('#play');
  const say = (...messages) => value(`for (const bytes of ${JSON.stringify(messages.map((m) => [...encodeServer(m)]))}) OTB.net.transport.onMessage(Uint8Array.from(bytes))`);
  const bullets = () => value(`[...document.querySelectorAll('#gun b, #gun small, #gun i')].map((e) => e.textContent)`);
  const full = { mag: 24, chamber: true, spare: 4 };
  await say(
    { type: 'welcome', slot: 0, team: 0, map: 0, ...RATES.match },
    { type: 'joined', slot: 0, team: 0, vest: FIRST_VEST, name: 'You' },
    { type: 'phase', phase: PHASE.live, remainingMs: 150_000, match: { round: 1, score: [0, 0], pointTeam: NO_TEAM, reason: 0, ringer: NO_SLOT, clearedTeam: NO_TEAM, clearedMs: 0 } },
    { type: 'blasters', held: 1, reload: 0, dartsLeft: 57, ammo: [{ mag: 22, chamber: true, spare: 5 }, { mag: 23, chamber: true, spare: 4 }, full] },
  );
  assert.deepEqual(await bullets(), ['24', '/ 4', '57 left']);
  await press('Digit1');
  await play(1);
  assert.deepEqual(await bullets(), ['23', '/ 5', '57 left']);

  // A magazine change still under way finishes on the page as it does in the room.
  await say({ type: 'blasters', held: 0, reload: 0.5, dartsLeft: 57, ammo: [{ mag: 0, chamber: true, spare: 5 }, full, full] });
  await play(0.1);
  assert.deepEqual(await bullets(), ['swapping', '57 left']);
  await play(1.2);
  assert.deepEqual(await bullets(), ['25', '/ 4', '57 left']);
  assert.deepEqual(page.errors, []);
});

// Intent: each player fires at most a point's darts, one total across all three blasters, offline as online; darts in a
// changed magazine do not count, and the count refills at each countdown.
test('stops your blaster at the point’s darts and fills the count again for the next point', async () => {
  await match();
  const got = await value(`(() => {
    const play = (s) => { for (let i = 0; i < s * 60; i++) OTB.step(1 / 60, false); };
    let fired = 0; gun.onFire = () => fired++;
    const shoot = (n) => { for (let i = 0; i < n; i++) { gun.press(); play(0.7); } };
    const change = (how) => { how(); play(3); };
    const left = () => document.querySelector('#gun i')?.textContent;
    // Twenty from the first magazine, changed with darts still in it, twenty from the next, then the other two blasters.
    shoot(20); change(() => gun.reload()); shoot(20); change(() => gun.swap(1)); shoot(20); change(() => gun.swap(2)); shoot(3);
    const spent = [fired, left()];
    game.newPoint(); game.go(); shoot(1);
    gun.onFire = null;
    return { spent, next: [fired - spent[0], left()] };
  })()`);
  assert.deepEqual(got, { spent: [ROUND.darts, '0 left'], next: [1, `${ROUND.darts - 1} left`] });
  assert.deepEqual(page.errors, []);
});

// Intent: "A bot with none stops shooting, keeps cover and still goes for the bell."
test('a bot with no darts left holds its fire in cover and still goes for the bell', async () => {
  await fresh();
  await value('OTB.hold(true); app.locked = true; app.free = false');
  await click('#play');
  await play(6);
  const got = await value(`(() => {
    const play = (s) => { for (let i = 0; i < s * 60; i++) { OTB.step(1 / 60, false); peeks += game.chars.filter((c) => c !== game.you && c.mode === 'peek').length; } };
    let peeks = 0;
    for (const c of game.chars) c.dartsLeft = 0;
    play(20);
    const held = { fired: darts.filter((d) => d.st !== 0).length, peeks };
    for (const c of game.chars) if (c.team === game.you.team) c.out = true;
    play(2);
    return { ...held, ringing: game.chars.some((c) => !c.out && c.mode === 'ring') };
  })()`);
  assert.deepEqual(got, { fired: 0, peeks: 0, ringing: true });
  assert.deepEqual(page.errors, []);
});

// Intent: the audit's approved part "Say what went wrong", with the brief's "On-screen panels cover at most 2% of the match screen".
test('keeps the score and dart panels within 2% of the screen in the windows players use', async (t) => {
  t.after(() => page.resetViewport());
  await fresh();
  await value('app.locked = true');
  await click('#play');
  await play(6.5);
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 650], [1280, 720], [1280, 600], [1024, 640]]) {
    await page.viewport({ width, height });
    const covered = await value(`['#score', '#gun'].reduce((sum, s) => { const b = document.querySelector(s).getBoundingClientRect(); return sum + b.width * b.height; }, 0) / innerWidth / innerHeight`);
    assert.ok(covered > 0.005 && covered <= 0.02, `${width} x ${height}: ${(covered * 100).toFixed(2)}%`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: "Show a message and a way back when the graphics context is lost": the page used to load again without a word and end the match.
test('says the graphics stopped and brings an offline match back at its score', async () => {
  await fresh();
  await click('#play');
  await play(8);
  await value('OTB.game.score = [2, 1]');
  await loseGraphics();
  await until(`OTB.app.screen === 'lost'`);
  assert.equal(await shown('#lost'), true);
  assert.equal(await text('#lostmatch'), 'Your match comes back at Lantern Foxes 2 · Stone Herons 1. The point starts over.');
  assert.equal(await focused(), 'Load the game again');

  await value('graphics.restoreContext(); 0');
  await cameBack();
  assert.equal(await screen(), 'pause');
  assert.equal(await text('#standing'), 'Lantern Foxes 2 · Stone Herons 1');
  assert.equal(await shown('#lostnote'), true);
  await click('#resume');
  assert.deepEqual(await value('[OTB.game.score, OTB.game.phase]'), [[2, 1], 'count']);
  await play(6);
  assert.equal(await value('OTB.game.phase'), 'live');
  await value('OTB.menu.pause()');
  assert.equal(await shown('#lostnote'), false);

  // The computer may never give the chip back, so the button works by itself. A finished match returns to its result.
  await value('OTB.game.score = [4, 1]');
  await loseGraphics();
  await until(`OTB.app.screen === 'lost'`);
  await click('#loadagain');
  await cameBack();
  assert.deepEqual([await screen(), await text('#verdict')], ['result', 'Victory']);
  await click('#again');
  assert.deepEqual(await value('OTB.game.score'), [0, 0]);
  assert.deepEqual(page.errors, []);
});

// Intent: the same part: an online place cannot be taken up again after a reload, so the player is told so and led to the hub.
test('says an online match is left when the graphics stop, and leads to the hub', async (t) => {
  const sockets = [];
  const room = createServer().on('upgrade', (request, socket) => sockets.push(socket));
  await new Promise((ok) => room.listen(0, '127.0.0.1', ok));
  t.after(() => { sockets.forEach((socket) => socket.destroy()); room.close(); });
  await open(`#debug&room=ws://127.0.0.1:${room.address().port}`);
  await until(ready);
  await click('#play');
  await loseGraphics();
  await until(`OTB.app.screen === 'lost'`);
  assert.equal(await value('OTB.net'), null);
  assert.equal(await text('#lostmatch'), 'You have left the online match.');
  await value('graphics.restoreContext(); 0');
  await click('#loadagain');
  await until(`location.pathname.endsWith('/hub.html')`);
  assert.deepEqual(page.errors, []);
});

// Intent: the match audit requires the tagged Heron to watch their own side and hear and see their own win.
test('a tagged Heron watches living teammates first and gets their own victory cue and result', async () => {
  await fresh();
  await click('#play');
  await value(`game.go(); game.you=game.chars[3];
    for (const c of game.chars) c.ghost(c===game.you);
    game.putOut(game.you); game.downT=0; game.camera(.016);`);
  assert.match(await text('#tip'), /^Watching Lian\./);
  await key('keydown', 'Space');
  await key('keyup', 'Space');
  await value('game.camera(.016)');
  assert.match(await text('#tip'), /^Watching Otis\./);
  await value('game.putOut(game.chars[4]); game.putOut(game.chars[5]); game.camera(.016)');
  assert.equal(await value('game.spec.team'), 0, 'the camera finds an opponent after the last teammate goes out');
  assert.match(await text('#tip'), /next opponent/);
  const cue = await value(`(() => {
    const original=audio.chord, called=[];
    audio.chord=function(win,...rest){called.push(win);return original.call(this,win,...rest)};
    try { game.score=[0,3]; game.win(1,'Lian rang the bell'); } finally { audio.chord=original }
    return called;
  })()`);
  assert.deepEqual(cue, [true]);
  await play(2);
  assert.equal(await screen(), 'result');
  assert.equal(await text('#verdict'), 'Victory');
  assert.deepEqual([await text('#result .final .a'), await text('#result .final .b')], ['0', '4']);
  await value('menu.result(true)');
  assert.equal(await value(`document.activeElement.textContent.trim()`), 'Back to the hub');
  assert.equal(await value(`document.querySelector('#again').checkVisibility()`), false);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved flow: a start is always a new match, resume is the only way back into one, and "After a match players return to the same hub".
// The match is first to four points; the result names that goal.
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
  assert.equal(await text('#result .kicker'), 'Off the Break · First to four');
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
  await page.viewport({ width: 1920, height: 1080 });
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
  await page.reducedMotion(true);
  assert.equal(await animation(), 'none');
  await page.reducedMotion(false);
  await click('#back');
  await click('#play');
  await play(6.5);
  assert.deepEqual(await small(), []);
  await page.resetViewport();
  assert.deepEqual(page.errors, []);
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

// Intent: soldiers outside the camera's view are not submitted to the screen draw, while their shadows stay and nobody appears late: a soldier with any point in the picture is in that same frame.
test('draws a soldier in every frame that shows part of them, never behind you, and always their shadow', async () => {
  await match();
  await value(`(${addPosed})()`);
  const moves = { diving: { dive: 0.2 }, 'getting up': { recover: 0.1 }, vaulting: { vault: 0.2 }, 'on the ladder': { climb: 1 }, 'at the bell': { climb: 3 } }, names = [...Object.keys(POSES), ...Object.keys(moves)];
  const seen = await value(`(() => {
    const c = game.chars[1], gl = renderer.getContext(), v = new V3(), out = {}, POSES = ${JSON.stringify(POSES)}, moves = ${JSON.stringify(moves)};
    // The test counts submissions, not pixels. Each shadow update also copies the depth buffer, even with draws stubbed.
    const calls = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'blitFramebuffer'];
    for (const call of calls) gl[call] = () => {};
    renderFrame(fieldView(8, null, 1)); // the first frame of a match turns the players' shadows on
    for (const o of scene.children) if (o !== c.root && !o.isLight) o.visible = false;
    let drawn = 0, shadows = 0;
    c.full.onBeforeRender = c.far.onBeforeRender = () => { drawn++; }; c.far.onBeforeShadow = () => { shadows++; };
    for (const name of ${JSON.stringify(names)}) for (const away of [3, 9]) {
      const o = out[name + ' at ' + away + ' m'] = { inView: 0, missed: 0, behind: 0, shadowless: 0 };
      Object.assign(c, { climb: null, dive: 0, vault: 0, recover: 0 });
      cam.position.set(-10, 1.6, 9 + away); posed(c, POSES[name] ?? {});
      if (moves[name]) { Object.assign(c, moves[name]); for (let i = 0; i < 30; i++) c.pose(1 / 60); } // entered from standing, as in a match
      c.skel.update();
      const mesh = c.full.visible ? c.full : c.far, { count } = mesh.geometry.attributes.position, points = [];
      for (let i = 0; i < count; i += 7) points.push(mesh.getVertexPosition(i, new V3()).applyMatrix4(mesh.matrixWorld));
      for (let turn = 0; turn < 360; turn += 10) for (const pitch of turn % 90 ? [0] : [-0.7, 0, 0.9]) {
        cam.rotation.set(pitch, turn * PI / 180, 0); cam.updateMatrixWorld(true); drawn = shadows = 0;
        shadowMap.needsUpdate = true; renderer.render(scene, cam);
        const inView = points.some((p) => { v.copy(p).project(cam); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && Math.abs(v.z) <= 1; });
        if (inView) o.inView++; if (inView && !drawn) o.missed++; if (turn === 180 && drawn) o.behind++; if (!shadows) o.shadowless++;
      }
    }
    for (const call of calls) delete gl[call];
    return out; })()`);
  assert.equal(Object.keys(seen).length, names.length * 2);
  for (const [name, { inView, missed, behind, shadowless }] of Object.entries(seen)) {
    assert.ok(inView >= 4, `${name}: in view in only ${inView} frames`);
    assert.equal(missed, 0, `${name}: part of the soldier was in view and not drawn`);
    assert.equal(behind, 0, `${name}: drawn behind the camera`);
    assert.equal(shadowless, 0, `${name}: the shadow was left out`);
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

// Intent: "Yellow and blue, like the soldiers: one colour a side". The hexes are the soldier plastic's in docs/BRIEF.md.
test('shows a side in the colour of its soldiers on the darts, the match display and the score', async () => {
  await match();
  const sides = await value(`(() => {
    const hue = (c) => Math.round(c.getHSL({}).h * 360), of = (a, i) => hue(new Col().fromArray(a.array, i * 3)), out = [];
    const css = (q, k = 'color') => hue(new Col(getComputedStyle(document.querySelector(q))[k]));
    feed('', 0); feed('', 1);
    for (const team of [0, 1]) {
      clearDarts(); game.you.team = team; gun.refill();
      const d = fireDart(new V3(0, 2, 0), new V3(0, 0, -1), 30, team, game.you), P = vmG[gun.id], side = team ? 'b' : 'a';
      stepDarts(1 / 60); drawDarts(); gun.draw(1 / 60); hud();
      const soldier = game.chars.find((c) => c !== game.you && c.team === team), body = FIG.bodySlots.find((s) => FIG.slots[s].name === 'shell');
      out.push({
        soldier: hue(new Col().fromArray(soldier.paint.c.value[body].toArray())),
        flying: of(dartI.instanceColor, d.i), trail: of(trailI.instanceColor, 0), magazine: of(P.foam.instanceColor, 0), barrel: of(P.round.instanceColor, 0),
        counter: css('#gun', 'borderBottomColor'), score: css('#score em.' + side), pips: css('#score .pips.' + side + ' i:not(.x)', 'backgroundColor'),
        feed: css('#feed .' + (team ? 'h' : 'f')), result: css('#result .final .' + side),
      });
    }
    game.you.team = 0; return { plastic: ['#d39a12', '#1f4f96'].map((c) => hue(new Col(c))), out }; })()`);
  const apart = (a, b) => Math.abs((a - b + 540) % 360 - 180);
  sides.out.forEach((side, team) => { for (const [where, h] of Object.entries(side)) assert.ok(apart(h, sides.plastic[team]) <= 6, `${where}: hue ${h}, plastic ${sides.plastic[team]}`); });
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
      const go = (n) => { for (let i = 0; i < n; i++) { for (const c of others) c.x += c.vx / 60; OTB.step(1 / 60, false); } };
      for (const c of others) c.x = -18;
      go(60); // the stride settles before anything is counted
      calls.length = 0;
      go(180);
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
  // 3 s at 3.9 m/s is 11.7 m, and a jogging person covers about 1.25 m a step at that speed, so 9 or 10 steps each.
  assert.ok(heard.walking.steps >= 45 && heard.walking.steps <= 50, `${heard.walking.steps} steps from five walkers`);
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
      // round and round a spot a metre wide, so the whole walk is behind the cover or beside it
      const go = (from, to) => { for (let i = from; i < to; i++) { const a = i / 20; Object.assign(c, { x: x + 0.5 * Math.cos(a), z: z + 0.5 * Math.sin(a), vx: -1.5 * Math.sin(a), vz: 1.5 * Math.cos(a) }); OTB.step(1 / 60, false); } };
      go(0, 30);
      calls.length = 0;
      go(30, 120);
      return [...new Set(calls)];
    };
    return { behind: walk(6.8, 7.82), open: walk(2, 9.8) }; })()`);
  assert.ok(muffled.behind.length && muffled.behind.every((hz) => hz > 0), `behind cover: ${muffled.behind}`);
  assert.ok(muffled.open.length && muffled.open.every((hz) => hz === 0), `in the open: ${muffled.open}`);
  assert.deepEqual(page.errors, []);
});

// Runs in the page. It adds `heard(seconds, play)`: the game's own sound rendered to samples. `play` gets the sound .3 s in, once it has
// faded up, with the listener at the origin facing -z. Every render draws the same random numbers, so two differ only by what was played.
const addHeard = () => {
  const random = Math.random, device = globalThis.soundDevice;
  window.place = (x, y, z) => ({ x, y: 1.6 + y, z });
  window.heard = async (seconds, play, set = {}) => {
    let s = 7;
    Math.random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    Object.assign(settings, DEFAULTS, { nature: 0 }, set);
    cam.position.set(0, 1.6, 0); cam.rotation.set(0, 0, 0);
    globalThis.soundDevice = new OfflineAudioContext(2, 44100 * seconds, 44100);
    try {
      const a = makeAudio();
      let failed = null;
      a.ctx.suspend(0.3).then(() => { try { play(a); } catch (e) { failed = e; } a.ctx.resume(); });
      const b = await a.ctx.startRendering();
      if (failed) throw failed;
      return [b.getChannelData(0), b.getChannelData(1)];
    } finally { Math.random = random; globalThis.soundDevice = device; }
  };
  window.level = (d, from = 0.3, to = 9) => { const p = d.slice(from * 44100, to * 44100); return Math.sqrt(p.reduce((n, x) => n + x * x, 0) / p.length); };
  // how far apart two renders are, as a share of how loud the first is
  window.apart = (a, b, from, to) => level(a[0].map((x, i) => x - b[0][i]), from, to) / level(a[0], from, to);
};

const rendered = async (body) => {
  await value(`window.got = undefined; (async () => { ${body} })().then((r) => { got = r; }, (e) => { got = { failed: e.stack }; }); 0`);
  await until('got !== undefined');
  const got = await value('got');
  assert.equal(got.failed, undefined);
  return got;
};

const soundPage = async () => { await fresh(); await value(`(${addHeard})()`); };

// Intent: "Shots, footsteps, reloads and the bell carry direction all round and height, not only left and right". Left or right
// alone makes ahead, behind, above and below the same sound.
test('places sounds all round and by height, and holds them there as you turn', async () => {
  await soundPage();
  const got = await rendered(`
    const kinds = { shot: (a, p) => a.fire(0, p), step: (a, p) => a.foot('grass', 2, p), reload: (a, p) => a.mag(1, p), bell: (a, p) => a.bell(p) }, out = {};
    for (const k in kinds) {
      const r = {};
      for (const [name, p] of Object.entries({ ahead: place(0, 0, -6), behind: place(0, 0, 6), above: place(0, 4.5, -4), below: place(0, -4.5, -4), left: place(-6, 0, 0), right: place(6, 0, 0) })) r[name] = await heard(1, (a) => kinds[k](a, p));
      const toRight = (n) => level(r[n][1]) / level(r[n][0]);
      out[k] = { right: toRight('right'), left: toRight('left'), ahead: toRight('ahead'), behind: apart(r.ahead, r.behind), above: apart(r.ahead, r.above), below: apart(r.ahead, r.below) };
    }
    const turned = await heard(2, (a) => { a.bell(place(6, 0, 0)); a.ctx.suspend(1).then(() => { cam.rotation.y = Math.PI; a.tick(1 / 60, cam.position, true); a.ctx.resume(); }); });
    out.turned = [[0.4, 1], [1.2, 2]].map(([from, to]) => level(turned[1], from, to) / level(turned[0], from, to));
    return out;`);
  const { turned, ...kinds } = got;
  for (const [kind, r] of Object.entries(kinds)) {
    const all = `${kind} ${JSON.stringify(r)}`;
    assert.ok(r.right > 1.2 && r.left < 1 / 1.2, all);
    assert.ok(r.ahead > 0.9 && r.ahead < 1.1, all);
    assert.ok(Math.min(r.behind, r.above, r.below) > 0.2, `not told from ahead: ${all}`);
  }
  assert.ok(turned[0] > 1.2 && turned[1] < 1 / 1.2, `a bell on the right is on the left once you face the other way: ${turned}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "Sounds at once are capped, dropping the farthest first."
test('plays at most 20 sounds at once and drops the farthest first', async () => {
  await soundPage();
  const got = await rendered(`
    const near = Array.from({ length: 20 }, (_, i) => i + 1), all = Array.from({ length: 30 }, (_, i) => i * 7 % 30 + 1), out = {};
    const ring = (list) => (a) => { for (const d of list) a.bell(place(0, 0, -d)); };
    const only = await heard(2, ring(near));
    // the bells still ringing a second later, once the first knock and the dropped ones have died away
    out.same = apart(only, await heard(2, ring(near.map((d) => all.find((x) => x === d)).concat(all.filter((d) => d > 20)))), 1.3, 2);
    out.mixed = apart(only, await heard(2, (a) => { ring(all)(a); out.kept = a.voices.map((v) => Math.round(v.d)).sort((x, y) => x - y); a.fire(0); out.withYours = a.voices.map((v) => Math.round(v.d)).sort((x, y) => x - y); }), 1.3, 2);
    out.nearer = apart(only, await heard(2, ring(near.slice(0, 10))), 1.3, 2);
    return out;`);
  const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);
  assert.deepEqual(got.kept, upTo(20));
  assert.deepEqual(got.withYours, [0, ...upTo(19)], 'your own shot takes the place of the farthest');
  assert.ok(got.same < 0.02, `ten farther bells change nothing: ${got.same}`);
  assert.ok(got.mixed < 0.05, `the dropped bells are silent: ${got.mixed}`);
  assert.ok(got.nearer > 0.1, `a missing bell would be heard: ${got.nearer}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "Shots behind cover are muffled with the check footsteps already use."
test('muffles a shot that cover blocks', async () => {
  await match();
  const shots = await value(`(() => {
    const c = game.chars[1], heard = [];
    audio.fire = (id, at, loud, lowpass) => heard.push(lowpass);
    Object.assign(me, { x: 2, z: 7.82, yaw: -Math.PI / 2 }); // the castle keep, as in the footstep test above
    const from = (x, z) => { Object.assign(c, { x, z, vx: 0, vz: 0, yaw: Math.PI / 2 }); for (let i = 0; i < 30; i++) OTB.step(1 / 60, false); heard.length = 0; brain.shoot(c, game.chars[4], { err: 0 }); return heard[0]; };
    return { behind: from(6.8, 7.82), open: from(2, 11) }; })()`);
  assert.ok(shots.behind > 0, `behind cover: ${shots.behind}`);
  assert.equal(shots.open, 0);
  await value(`(${addHeard})()`);
  const snap = await rendered(`const high = async (hz) => { let [d] = await heard(1, (a) => a.fire(0, place(0, 0, -6), 1, hz)); for (let k = 0; k < 4; k++) d = d.map((x, i) => x - (d[i - 1] ?? 0)); return level(d); }; // each difference takes 6 dB an octave off the low notes
     return await high(${shots.behind}) / await high(0);`);
  assert.ok(snap < 0.5, `the muffled shot keeps ${snap} of its high notes`);
  assert.deepEqual(page.errors, []);
});

// Intent: "a setting to toggle on and off", off by default on Low and Medium and on by default on High, with the player's own choice kept.
test('draws falling petals by graphics level until the player chooses, then keeps that choice', async () => {
  await fresh();
  await value(`OTB.menu.settings('picture')`);
  const petals = async (level) => {
    if (level) await click(`#graphics [data-v=${level}]`);
    return value(`(OTB.step(1 / 60, false), [document.querySelector('#petals output').textContent, document.querySelector('#petals input').checked, fPet.visible])`);
  };
  const on = ['On', true, true], off = ['Off', false, false];
  const levels = async () => [await petals('low'), await petals('medium'), await petals('high')];
  assert.deepEqual(await levels(), [off, off, on]);

  await click('#petals input'); // off, while on High
  assert.deepEqual(await levels(), [off, off, off]);
  await click('#petals input');
  assert.deepEqual(await levels(), [on, on, on]);
  await petals('low');
  await open();
  await until(ready);
  assert.deepEqual(await petals(), on);

  await click('#defaults');
  assert.deepEqual(await levels(), [off, off, on]);
  await value('localStorage.clear()');
  assert.deepEqual(page.errors, []);
});

// Intent: "match signals get a volume of their own instead of sharing the music's", and a player who had turned both down keeps them down.
test('gives match signals their own volume', async () => {
  await soundPage();
  const got = await rendered(`
    const loud = async (play, set) => level((await heard(1, play, set))[0]), out = {};
    for (const [name, play] of Object.entries({ horn: (a) => a.horn(.4), count: (a) => a.ui(520, .1, .25), bell: (a) => a.bell(place(0, 0, -6)), point: (a) => a.chord(true), music: (a) => a.chord(true, 'music'), menu: (a) => a.menu('confirm') }))
      out[name] = [await loud(play, { music: 0 }) > 1e-4, await loud(play, { signals: 0 }) > 1e-4];
    return out;`);
  const signal = [true, false], music = [false, true];
  assert.deepEqual(got, { horn: signal, count: signal, bell: signal, point: signal, music, menu: music });
  await value(`localStorage.setItem('park-settings', JSON.stringify({ speed: 'auto', music: 0.3 }))`);
  await open();
  await until(ready);
  assert.deepEqual(await value('[settings.signals, settings.music]'), [0.3, 0.3]);
  await value('localStorage.clear()');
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
  await page.keyboard.down('KeyW');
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
test('loads and plays where the browser has no Web Audio', async () => {
  await open(undefined, { drawLoad: false, beforeLoad: 'delete window.AudioContext; delete window.webkitAudioContext' });
  await until(ready);
  assert.deepEqual(page.errors, []);
  await click('#play');
  assert.equal(await value('OTB.app.mode'), 'game');
});
