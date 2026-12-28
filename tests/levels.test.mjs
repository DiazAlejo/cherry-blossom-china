// Intent: "add better visual seetings make them so it can handel diffrent computers and power ect. for my mac always keep in low".
// Run: node --test tests/levels.test.mjs. Needs npm ci in the root and Playwright's Chromium.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';

let page, stub;
before(async () => { page = await openPage('index.html'); });
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

const value = (expression) => page.value(expression);
const ready = `!!window.OTB && !document.querySelector('#play').disabled`;
const click = (selector) => value(`document.querySelector('${selector}').click()`);
const pressed = (row) => value(`document.querySelector('#${row} [aria-pressed=true]').textContent`);
const pixels = () => value(`OTB.renderer.domElement.width * OTB.renderer.domElement.height`);

// Loads the game as a computer whose browser names this graphics chip, on a screen large enough for every level's limit to show.
async function computer(chip, saved) {
  // Every page this test opens names the chip, before the game's own scripts run.
  stub = `{ const get = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (p) { return p === 0x9246 ? ${JSON.stringify(chip)} : get.call(this, p); }; }`;
  await page.viewport({ width: 1920, height: 1200, deviceScaleFactor: 2 });
  await page.open(undefined, { drawLoad: false, beforeLoad: stub });
  await page.until(ready);
  await value(`localStorage.clear(); ${saved ? `localStorage.setItem('park-settings', ${JSON.stringify(JSON.stringify(saved))})` : ''}`);
  await page.open(undefined, { drawLoad: false, beforeLoad: stub });
  await page.until(ready);
  // The test hands the game its frames, each with the screen time it chooses; the chip counts as keeping up.
  // A page loaded without drawing has its loop on hold with one real frame queued. That frame passes first, still on hold, or it would later run in the middle of a test and settle a waiting level.
  await value(`new Promise((done) => { const real = requestAnimationFrame.bind(window); window.requestAnimationFrame = () => 0; real(done); })`);
  // The clock starts from now: the game drops a gap of over a second as time in another tab, so a slow load would shift every speed window by a frame.
  // emptyFrames counts drawn frames that left an empty canvas for the screen to show: a canvas given a new size is cleared.
  // screenTicks draws the game's picture only on the first frame of each size, or never when pictures is false, and paints the other frames white, for without a graphics chip a picture takes seconds.
  await value(`gl.getSyncParameter = () => gl.SIGNALED;
    window.drawn = 0; window.emptyFrames = 0; window.ticking = false; window.pictures = true; { const draw = renderFrame; let size; renderFrame = (o) => { drawn++; const { width, height } = gl.canvas;
      if (!ticking || size !== (size = width + 'x' + height) && pictures) return draw(o);
      renderer.setRenderTarget(null); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); renderer.resetState(); }; }
    OTB.hold(false); last = window.at = performance.now();
    window.screenTicks = (count, ms) => { ticking = true; const pixel = new Uint8Array(4); for (let i = 0; i < count; i++) { const before = drawn; frame(at += ms); if (drawn === before) continue;
      gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); if (!(pixel[0] || pixel[1] || pixel[2])) emptyFrames++; } ticking = false; }`);
}
const ticks = (count, ms, pictures = true) => value(`pictures = ${pictures}; screenTicks(${count}, ${ms})`);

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

// Intent: the owner's audit: the average on screen hides late frames, so the readout shows them beside it for five seconds.
test('shows late frames beside the average', async () => {
  await computer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', { frameRate: true, speed: '60' });
  const reading = () => value(`document.querySelector('#fps').textContent`);
  await ticks(1, 40);
  await ticks(1, 40);
  await ticks(31, 1000 / 60);
  assert.match(await reading(), /^\d+ FPS, 2 late$/);
  // Five more seconds of even frames.
  await ticks(320, 1000 / 60, false);
  assert.equal(await reading(), '60 FPS, 0 late');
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
  const second = async (hz) => { await ticks(hz, 1000 / hz, false); await value('drawn = 0'); await ticks(hz, 1000 / hz, false); return value('drawn'); };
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
  await page.open(undefined, { drawLoad: false, beforeLoad: stub });
  await page.until(ready);
  assert.equal(await pressed('graphics'), 'High');
  assert.equal(await value('OTB.quality.level'), 'high');
  assert.deepEqual(page.errors, []);
});

// Intent: "if low looks good then the med and high will lokk good": Low leaves out only triangles nobody on the field can see, so its match shows every surface.
test('draws the same match on Low with and without the unseen triangles', async () => {
  await computer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)');
  await small(640, 400);
  await click('#play');
  await value('for (let i = 0; i < 360; i++) OTB.step(1 / 60, false)');
  const result = await value(`(() => {
    const g = OTB.renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4);
    // Time stands still, so two pictures of one spot differ only by what was left out.
    const shoot = (cull, into) => { GFX.cull = cull; lodAt.set(1e9, 0, 0); shadowDue = true; frameN = 0; OTB.step(0); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, into); };
    let worst = 0, views = 0, used = 0, moved = 0;
    for (const [x, z] of [[0, 0], [NX - 3, NZ - 3], [3 - NX, 3 - NZ], [NX - 3, 3 - NZ], [3 - NX, NZ - 3]]) for (const yaw of [0, 1.57, 3.14, 4.71]) for (const pitch of [-0.5, 0.35]) {
      Object.assign(OTB.me, { x, z, y: 0, yaw, pitch, vx: 0, vz: 0 });
      // Cover stands on the middle spot. The walk frees a body that starts inside cover over several steps, even with no time passing, which would move the eye between the two pictures.
      pushOut(OTB.me, .32, 0);
      shoot(false, a); const eye = cam.position.clone(); shoot(true, b); views++;
      moved = Math.max(moved, eye.distanceTo(cam.position));
      if (fieldCull.box.containsPoint(cam.position)) used++;
      let off = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) off++;
      worst = Math.max(worst, off / (w * h));
    }
    return { worst, views, used, moved, kept: fieldCull.list.reduce((n, [, , seen]) => n + seen.index.count, 0) / fieldCull.list.reduce((n, [, whole]) => n + whole.index.count, 0) };
  })()`);
  assert.equal(result.used, result.views);
  assert.ok(result.moved < 1e-4, `the eye moved ${result.moved} m between two pictures of one spot`);
  assert.ok(result.kept < 0.8, `Low keeps ${result.kept} of those triangles`);
  assert.ok(result.worst < 0.001, `${result.worst} of a picture differs`);
  assert.deepEqual(page.errors, []);
});

// Draws from [x, z, yaw, pitch] in the park with time standing still, so two pictures differ only by what was switched between them.
// Two steps: the first draws the shadows, and the lake's mirror waits for the second, frame 6, which is a mirror frame on every level. The film grain follows the frame number, so it is the same in every picture.
// No time at all passes in them: even a billionth of a second now and then moves the edge of something that sways by a pixel.
// differ(off) is the share of the picture that changes when the script `off` runs.
const lookAround = () => value(`{
  menu.hide(); app.mode = 'walk'; app.active = true; game.show(false); OTB.hold(true); OTB.quality.tune = () => {};
  window.stand = (x, z, yaw, pitch) => { Object.assign(OTB.me, { x, z, y: OTB.floorAt(x, z, 3)[0], yaw, pitch, vx: 0, vz: 0, moved: true }); OTB.step(1 / 60, false); };
  window.picture = () => { const g = OTB.renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, out = new Uint8Array(w * h * 4); lodAt.set(1e9, 0, 0); shadowDue = true; frameN = 4; for (let i = 0; i < 2; i++) OTB.step(0); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, out); return out; };
  window.changed = (a, b, least = 9) => { const out = new Uint8Array(a.length / 4); for (let i = 0; i < out.length; i++) out[i] = Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2]) > least; return out; };
  window.share = (mask) => mask.reduce((n, v) => n + v, 0) / mask.length;
  window.differ = (off) => { applyLevel(quality.level); const on = picture(); off(); const without = picture(); applyLevel(quality.level); return share(changed(on, without)); }; 0 }`);
const small = (width = 960, height = 600) => page.viewport({ width, height });

// Intent: the approved plan's table of effects by level: "Medium adds" and "High adds", and Low gets none of them.
test('draws each effect on the levels that have it and on no other', async () => {
  const effects = {
    'wear on paint and lacquer': { at: [-0.28, -80.13, 3.54, 0.12], off: 'U.uWear.value = 0', on: ['medium', 'high'] },
    'sun through grass': { at: [-30, 52, 0.55, -0.12], off: 'U.uThru.value = 0', on: ['medium', 'high'] },
    'sun through lantern paper': { at: [-12, 74.5, 0.9, 0.42], off: 'U.uThru.value = 0', on: ['medium', 'high'] },
    'light on the bed of shallow water': { at: [64.6, 35, -2.1, -0.42], off: 'U.uCaus.value = 0', on: ['medium', 'high'] },
    'that light moving with the waves': { at: [64.6, 35, -2.1, -0.42], off: 'U.uCaus.value = Math.min(U.uCaus.value, 1)', on: ['high'] },
    'shade in corners': { at: [-5, 66.5, 0.5, -0.12], off: 'GFX.corners = 0', on: ['high'] },
    'light shafts': { at: [-22, 82, -0.48, 0.15], off: 'GFX.shafts = 0', on: ['high'] },
  };
  await computer(M1);
  await small(640, 400);
  await lookAround();
  for (const level of ['low', 'medium', 'high']) {
    await value(`settings.graphics = '${level}'; OTB.quality.choose()`);
    for (const [name, { at, off, on }] of Object.entries(effects)) {
      const part = await value(`stand(${at}); differ(() => { ${off} })`);
      if (on.includes(level)) assert.ok(part > 0.01, `${name} changes ${part} of the picture on ${level}`);
      else assert.equal(part, 0, `${name} on ${level}`);
    }
  }
  assert.deepEqual(page.errors, []);
});

// Intent: "Today's glow, sun shafts, tone, edge filter and sharpening shaders become its passes, reused": each still reaches the screen, on the levels the spec's table gives it.
test('draws the glow, sun streaks, edge filter and sharpening on their levels', async () => {
  const effects = {
    glow: { at: [-12, 74.5, 0.9, 0.42], off: `composer.passes.find((p) => p.name === 'glow').render = () => { renderer.setRenderTarget(post.u[0]); renderer.clear(); }`, on: ['low', 'medium', 'high'] },
    // they show only close round the open sun, a five-hundredth of the picture
    'sun streaks': { at: [-4, 11, -0.48, 0.2], off: 'sunPass.render = () => { sunPass.strength = 0; }', on: ['low', 'medium', 'high'], least: 0.001 },
    'edge filter': { at: [-10, 71.5, 0.25, 0.1], off: 'pOut.uniforms.fx.value = 0', on: ['low', 'medium'] },
    'strong sharpening': { at: [-10, 71.5, 0.25, 0.1], off: 'pOut.uniforms.rcas.value = 0', on: ['low'] },
  };
  await computer(M1);
  await small();
  await lookAround();
  for (const level of ['low', 'medium', 'high']) {
    await value(`settings.graphics = '${level}'; OTB.quality.choose()`);
    for (const [name, { at, off, on, least = 0.01 }] of Object.entries(effects)) {
      const part = await value(`{ stand(${at}); const part = differ(() => { ${off} }); for (const p of composer.passes) delete p.render; part }`);
      if (on.includes(level)) assert.ok(part > least, `${name} changes ${part} of the picture on ${level}`);
      else assert.equal(part, 0, `${name} on ${level}`);
    }
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: "haze and shafts must never hide a player on one level who shows on another".
test('shows players as clearly on every level, with no shaft in front of them', async () => {
  await computer(M1);
  await small();
  await click('#play');
  await value('for (let i = 0; i < 360; i++) OTB.step(1 / 60, false)');
  await lookAround();
  // Six players cross the middle of the field, seen from its side with the low sun ahead, where shafts are strongest.
  await value(`app.mode = 'game'; game.show(true); { const G = OTB.game, draw = G.frame; G.tick = () => {};
    G.camera = () => { cam.position.set(-4, 1.6, 11); cam.rotation.set(0.02, -0.48, 0); setFov(60); };
    G.frame = function (dt) { const o = draw.call(this, dt); o.vm = null; return o; };
    G.chars.forEach((c, i) => { Object.assign(c, { x: -3 + i * 1.3, z: 5, y: 0, yaw: Math.PI, vx: 0, vz: 0, crouch: 0, out: false }); if (c === G.you) c.ghost(false); c.near = false; c.detail(); c.pose(0.016); c.pose(0.016); });
    window.crowd = (shown) => { for (const c of G.chars) c.root.visible = shown; }; } 0`);
  const seen = {};
  for (const level of ['low', 'medium', 'high']) {
    await value(`settings.graphics = '${level}'; OTB.quality.choose()`);
    seen[level] = await value(`{ const all = picture(); crowd(false); const none = picture(); crowd(true); window.players = changed(all, none, 60); share(players) }`);
  }
  assert.ok(seen.low > 0.02, `players fill ${seen.low} of the picture on Low`);
  for (const level of ['medium', 'high']) assert.ok(Math.abs(seen[level] / seen.low - 1) < 0.1, `players stand out on ${seen[level]} of the picture on ${level}, ${seen.low} on Low`);
  const shafts = await value(`{ const on = picture(); GFX.shafts = 0; const off = picture(); const lit = changed(on, off, 24), w = OTB.renderer.domElement.width; let inside = 0, over = 0, beyond = 0;
    // 24 of 765, as for the unseen triangles: fainter is the picture's glow round the brighter trees. A player's outline is blended with what lies behind it, so only pixels three or more from the outline count as the player.
    for (let i = 0; i < lit.length; i++) { if (!players[i]) { beyond += lit[i]; continue; } let deep = true; for (let y = -3; y <= 3; y += 3) for (let x = -3; x <= 3; x += 3) deep &&= !!players[i + x + y * w]; if (deep) { inside++; over += lit[i]; } }
    ({ inside, over: over / inside, beyond: beyond / lit.length }) }`);
  assert.ok(shafts.beyond > 0.01, `shafts light ${shafts.beyond} of the picture behind the field`);
  assert.ok(shafts.inside > 2000, `${shafts.inside} pixels lie inside the players`);
  assert.ok(shafts.over < 0.03, `shafts change ${shafts.over} of what shows the players`);
  assert.deepEqual(page.errors, []);
});
