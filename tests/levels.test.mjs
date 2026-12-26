// Intent: "add better visual seetings make them so it can handel diffrent computers and power ect. for my mac always keep in low".
// Run: node --test tests/levels.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';

let page, stub;
before(async () => { page = await openPage('index.html'); await page.send('Page.enable'); });
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

const value = (expression) => page.value(expression);
const ready = `!!window.OTB && !document.querySelector('#play').disabled`;
const click = (selector) => value(`document.querySelector('${selector}').click()`);
const pressed = (row) => value(`document.querySelector('#${row} [aria-pressed=true]').textContent`);
const pixels = () => value(`OTB.renderer.domElement.width * OTB.renderer.domElement.height`);

// Loads the game as a computer whose browser names this graphics chip, on a screen large enough for every level's limit to show.
async function computer(chip, saved) {
  if (stub) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: stub });
  ({ identifier: stub } = await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `{ const get = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (p) { return p === 0x9246 ? ${JSON.stringify(chip)} : get.call(this, p); }; }`,
  }));
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1200, deviceScaleFactor: 2, mobile: false });
  await page.open();
  await page.until(ready);
  await value(`localStorage.clear(); ${saved ? `localStorage.setItem('park-settings', ${JSON.stringify(JSON.stringify(saved))})` : ''}`);
  await page.open();
  await page.until(ready);
  // The test hands the game its frames, each with the screen time it chooses; the chip counts as keeping up.
  // emptyFrames counts drawn frames that left an empty canvas for the screen to show.
  // The game has one real frame queued already. It runs here, or it would later run in the middle of a test and settle a waiting level.
  await page.send('Runtime.evaluate', { awaitPromise: true, expression: `new Promise((done) => { const real = requestAnimationFrame.bind(window); window.requestAnimationFrame = () => 0; real(done); })` });
  await value(`gl.getSyncParameter = () => gl.SIGNALED;
    window.drawn = 0; window.emptyFrames = 0; { const draw = renderFrame; renderFrame = (o) => { drawn++; draw(o); }; }
    window.at = performance.now() + 100;
    window.screenTicks = (count, ms) => { const pixel = new Uint8Array(4); for (let i = 0; i < count; i++) { const before = drawn; frame(at += ms); if (drawn === before) continue;
      gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); if (!(pixel[0] || pixel[1] || pixel[2])) emptyFrames++; } }`);
}
const ticks = (count, ms) => value(`screenTicks(${count}, ${ms})`);

// Intent: the approved plan's table of which chip starts on which level; "made-up chip names start each group on its level".
test('starts each kind of graphics chip on its level', async () => {
  await computer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)');
  const starts = [
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'low', 'low'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'low', 'low'],
    ['Apple GPU', 'low', 'low'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)', 'medium', 'medium'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)', 'medium', 'medium'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max, Unspecified Version)', 'high', 'high'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Ultra, Unspecified Version)', 'high', 'high'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high', 'high'],
    ['ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high', 'high'],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium', 'medium'],
    ['ANGLE (AMD, Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium', 'medium'],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium', 'medium'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low', 'high'],
    ['ANGLE (AMD, AMD Radeon(TM) RX Vega 10 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low', 'high'],
    ['Adreno (TM) 740', 'low', 'high'],
  ];
  for (const [name, level, top] of starts) assert.deepEqual(await value(`OTB.chipStart(${JSON.stringify(name)})`), { level, top }, name);
  assert.equal(await value(`document.querySelector('#graphics [data-v=auto]').textContent`), 'Auto: Low');
  assert.equal(await pressed('graphics'), 'Auto: Low');
  assert.deepEqual(page.errors, []);
});

// Intent: "for my mac always keep in low": no run of good frames moves an M1 up. Other unsure chips move up after two calm minutes, never during a point.
test('never moves an M1 off Low, and moves an unsure chip up only between points', async () => {
  // Half-second windows of thirty frames, none late: five minutes of them.
  const calm = (windows) => value(`for (let i = 0; i < ${windows}; i++) { OTB.quality.tune(30, 0); OTB.quality.settle(false); }`);
  await computer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)');
  await calm(600);
  await value('OTB.quality.settle(true)');
  assert.equal(await value('OTB.quality.level'), 'low');

  await computer('Adreno (TM) 740');
  await calm(600);
  assert.equal(await value('OTB.quality.level'), 'low');
  await value('OTB.quality.settle(true)');
  assert.equal(await value('OTB.quality.level'), 'medium');
  assert.deepEqual(page.errors, []);
});

// Intent: "play with as much as lag free as possible": the approved plan cuts sharpness first, then aims for 60, then drops a level between points.
test('answers late frames with sharpness, then 60 frames a second, then a lower level between points', async () => {
  await computer('ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)');
  await click('#play');
  await value('for (let i = 0; i < 360; i++) OTB.step(1 / 60, false)');
  assert.equal(await value('OTB.game.phase'), 'live');
  assert.equal(await value('OTB.quality.level'), 'medium');
  assert.equal(await value('OTB.quality.target()'), 120);
  const sharp = await pixels();
  assert.ok(sharp > 2.2e6 && sharp <= 2.3e6, `Medium draws ${sharp} pixels`);

  // Frames forty milliseconds apart: the first windows rest, then one is late.
  await ticks(13 * 5, 40);
  const soft = await pixels();
  assert.ok(soft > 1.2e6 && soft <= 1.3e6, `late Medium draws ${soft} pixels`);
  await ticks(150, 40);
  assert.equal(await value('OTB.quality.target()'), 60);
  assert.equal(await value('OTB.quality.level'), 'medium', 'the level holds while a point is played');
  // Long enough that every recent measure of the screen was taken while frames ran slow.
  await ticks(400, 40);
  await value(`OTB.menu.pause()`);
  await ticks(1, 40);
  assert.equal(await value('OTB.quality.level'), 'low');
  assert.equal(await value('emptyFrames'), 0);
  assert.deepEqual(page.errors, []);
});

// Half-second windows handed to the speed watch: n frames drawn, late of them after their turn.
const windows = (count, n, late) => value(`for (let i = 0; i < ${count}; i++) OTB.quality.tune(${n}, ${late})`);
const M1 = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)';

// Intent: "play with as much as lag free as possible": a sharpness that has just proved too much is not tried again every few seconds.
test('waits about a minute before sharpening again after a sharper step ran late', async () => {
  await computer(M1);
  const full = await pixels();
  await windows(4, 30, 0);
  await windows(1, 20, 20);
  const soft = await pixels();
  assert.ok(soft < full * 0.7, `${soft} of ${full} pixels after late frames`);
  // Eight calm seconds sharpen one step, and that step runs late at once.
  await windows(17, 30, 0);
  assert.ok(await pixels() > soft);
  await windows(2, 25, 25);
  assert.equal(await pixels(), soft);
  await windows(100, 30, 0);
  assert.equal(await pixels(), soft, 'still soft fifty seconds later');
  await windows(40, 30, 0);
  assert.ok(await pixels() > soft);
  assert.deepEqual(page.errors, []);
});

// Intent: "play with as much as lag free as possible": one cut that did not help must not leave later late frames unanswered.
test('cuts sharpness again some time after a cut that did not help', async () => {
  await computer(M1);
  const full = await pixels();
  await windows(4, 30, 0);
  // Fewer pixels bring no more frames, so they are given back.
  await windows(3, 20, 20);
  assert.equal(await pixels(), full);
  await windows(20, 20, 20);
  assert.equal(await pixels(), full);
  await windows(22, 20, 20);
  assert.ok(await pixels() < full);
  assert.deepEqual(page.errors, []);
});

// Intent: the same ask: steps that proved too sharp must not make Auto slower to cut when the computer falls behind later.
test('holds off cuts for only about twenty seconds after sharper steps have failed', async () => {
  await computer(M1);
  await windows(4, 30, 0);
  await windows(1, 20, 20);
  // Twice: calm until it sharpens a step, then that step runs late. The second wait is about a minute.
  for (const wait of [17, 129]) {
    await windows(wait, 30, 0);
    await windows(2, 25, 25);
  }
  const soft = await pixels();
  // The last cut brought no more frames, so it is given back.
  await windows(2, 25, 25);
  const given = await pixels();
  assert.ok(given > soft);
  await windows(35, 20, 20);
  assert.equal(await pixels(), given);
  // The hold is over on the forty-first window after it began.
  await windows(6, 20, 20);
  assert.ok(await pixels() < given);
  assert.deepEqual(page.errors, []);
});

// Intent: "it should support up to 120 obvioslly ina goof pc but ina mac or low rang pc 60 or add the seeting and low auto puts it at 60".
// No 120 or 144 Hz screen is here, so the frames' screen times stand in for one.
test('draws 60 on Low and up to 120 on High, evenly on a faster screen, as the speed setting says', async () => {
  // Frames drawn over one second of screen refreshes, once the game has measured the screen.
  const second = async (hz) => { await ticks(hz, 1000 / hz); await value('drawn = 0'); await ticks(hz, 1000 / hz); return value('drawn'); };
  await computer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)');
  assert.equal(await pressed('speed'), 'Auto');
  assert.equal(await second(120), 60);
  await click('#speed [data-v="120"]');
  assert.equal(await second(120), 120);

  await computer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)');
  assert.equal(await second(120), 120);
  await click('#speed [data-v="60"]');
  assert.equal(await second(120), 60);
  await click('#speed [data-v="auto"]');
  assert.equal(await second(144), 144);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: a graphics choice saved before the levels changed is ignored once, and a choice made since is kept.
test('drops a graphics choice saved before the speed setting, once', async () => {
  // What the game saved before this setting existed.
  await computer(M1, { volume: 0.5, graphics: 'high', fov: 80, frameRate: false, vest: 'orange' });
  assert.equal(await pressed('graphics'), 'Auto: Low');
  assert.equal(await value(`document.querySelector('[data-s=volume]').value`), '0.5');
  await click('#graphics [data-v=high]');
  await page.open();
  await page.until(ready);
  assert.equal(await pressed('graphics'), 'High');
  assert.equal(await value('OTB.quality.level'), 'high');
  assert.deepEqual(page.errors, []);
});

// Intent: "if low looks good then the med and high will lokk good": Low leaves out only triangles nobody on the field can see, so its match shows every surface.
test('draws the same match on Low with and without the unseen triangles', async () => {
  await computer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)');
  await click('#play');
  await value('for (let i = 0; i < 360; i++) OTB.step(1 / 60, false)');
  const result = await value(`(() => {
    const g = OTB.renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4);
    // Time stands still, so two pictures of one spot differ only by what was left out.
    const shoot = (cull, into) => { GFX.cull = cull; lodAt.set(1e9, 0, 0); shadowDue = true; OTB.step(1e-9); OTB.step(1e-9); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, into); };
    let worst = 0, views = 0, used = 0;
    for (const [x, z] of [[0, 0], [NX - 3, NZ - 3], [3 - NX, 3 - NZ], [NX - 3, 3 - NZ], [3 - NX, NZ - 3]]) for (const yaw of [0, 1.57, 3.14, 4.71]) for (const pitch of [-0.5, 0.35]) {
      Object.assign(OTB.me, { x, z, y: 0, yaw, pitch, vx: 0, vz: 0 });
      shoot(false, a); shoot(true, b); views++;
      if (fieldCull.box.containsPoint(cam.position)) used++;
      let off = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) off++;
      worst = Math.max(worst, off / (w * h));
    }
    return { worst, views, used, kept: fieldCull.list.reduce((n, [, , seen]) => n + seen.index.count, 0) / fieldCull.list.reduce((n, [, whole]) => n + whole.index.count, 0) };
  })()`);
  assert.equal(result.used, result.views);
  assert.ok(result.kept < 0.8, `Low keeps ${result.kept} of those triangles`);
  assert.ok(result.worst < 0.001, `${result.worst} of a picture differs`);
  assert.deepEqual(page.errors, []);
});
