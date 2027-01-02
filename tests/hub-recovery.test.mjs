import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

// The approved golden-hour finish and temple shadows share one High picture. Lowering quality must free the effect targets.
test('only High takes the hub offscreen, and releases its targets on a quality change', async (t) => {
  const hub = await openPage('hub.html', { draws: false, viewport: { width: 1280, height: 600 } });
  t.after(() => hub.close());
  // The overhead view is outside the courtyard mist, so it isolates the finish.
  await hub.open('#debug&views');
  await hub.until('!!window.HUB');
  const pictures = await hub.page.evaluate(async () => {
    const { renderer, scene } = HUB, render = renderer.render, gl = renderer.getContext();
    const shots = [], live = new Set();
    // On the direct canvas the lettering mask let the page background show through the board.
    const board = scene.getObjectByName('Arena scoreboard');
    for (const level of ['low', 'high', 'medium', 'high', 'low']) {
      document.querySelector(`#graphics [data-v=${level}]`).click();
      const draws = [];
      let masksBoard;
      board.onAfterRender = () => { masksBoard = gl.isEnabled(gl.BLEND) && gl.getParameter(gl.BLEND_SRC_ALPHA) === gl.ZERO; };
      renderer.render = function (world, eye) {
        const target = this.getRenderTarget();
        if (target && !live.has(target)) {
          live.add(target);
          target.addEventListener('dispose', () => live.delete(target));
        }
        const inputs = Object.values(world.children[0]?.material?.uniforms ?? {}).map(u => u.value);
        draws.push({ world: world === scene, target, inputs });
        render.call(this, world, eye);
      };
      await new Promise(done => requestAnimationFrame(done));
      renderer.render = render;
      const size = renderer.getDrawingBufferSize(new THREE.Vector2()).toArray();
      shots.push({ level, masksBoard, live: live.size, size, draws: draws.map(({ world, target, inputs }) => ({
        world, size: target ? [target.width, target.height] : null,
        reads: draws.flatMap((d, i) => d.target && (inputs.includes(d.target.texture) ||
          (d.target.depthTexture && inputs.includes(d.target.depthTexture))) ? [i] : []),
      })) });
    }
    return shots;
  });
  for (const { level, masksBoard, live, size, draws } of pictures) {
    assert.equal(masksBoard, level === 'high', `lettering mask on ${level}`);
    if (level === 'high') {
      assert.deepEqual(draws, [
        { world: true, size, reads: [] },
        { world: false, size: size.map(n => n >> 1), reads: [0] },
        { world: false, size: size.map(n => n >> 2), reads: [0] },
        { world: false, size: null, reads: [0, 1, 2] },
      ]);
      assert.equal(live, 3);
    } else {
      assert.deepEqual(draws, [{ world: true, size: null, reads: [] }]);
      assert.equal(live, 0);
    }
  }
  assert.deepEqual(hub.errors, []);
});

// The High finish mistook partial flower and leaf coverage for lettering and left those edges ungraded.
test('High keeps foliage coverage out of the lettering mask', async (t) => {
  const game = await openPage('hub.html', { draws: false });
  t.after(() => game.close());
  await game.open('#debug&views');
  await game.until('!!window.HUB');
  const { seen, leaks } = await game.page.evaluate(() => {
    document.querySelector('#graphics [data-v=high]').click();
    const gl = HUB.renderer.getContext(), seen = new Set(), leaks = new Set();
    for (const mesh of HUB.parts.trees.children) {
      if (!mesh.material.alphaToCoverage) continue;
      mesh.onAfterRender = () => {
        seen.add(mesh.name);
        if (!gl.isEnabled(gl.SAMPLE_ALPHA_TO_COVERAGE) || !gl.isEnabled(gl.BLEND) ||
            gl.getParameter(gl.BLEND_SRC_ALPHA) !== gl.ZERO || gl.getParameter(gl.BLEND_DST_ALPHA) !== gl.ONE) leaks.add(mesh.name);
      };
    }
    hub.renderPark();
    return { seen: [...seen], leaks: [...leaks] };
  });
  assert.ok(seen.includes('hero.blossoms') && seen.some(n => n.endsWith('.leaves')) && seen.includes('ring.woods'));
  assert.deepEqual(leaks, []);
  assert.deepEqual(game.errors, []);
});

// Intent: tell a hub player when graphics stop, and let them reload into a working hub.
test('shows why the hub stopped drawing and reloads from the recovery button', async (t) => {
  const hub = await openPage('hub.html', { draws: false });
  t.after(() => hub.close());
  const { page, value, until } = hub;
  const ready = `window.HUB && document.querySelector('#veil').classList.contains('gone')`;
  const enter = page.getByRole('button', { name: 'Enter the hub' });
  const reload = page.getByRole('button', { name: 'Reload the hub' });
  await hub.open();
  await until(ready);
  assert.equal(await enter.isVisible(), true);
  assert.equal(await reload.isVisible(), false);

  await value(`HUB.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()`);
  await reload.waitFor();
  assert.equal(await value(`HUB.renderer.getContext().isContextLost()`), true);
  const status = page.getByRole('status').filter({ hasText: 'The hub’s graphics stopped.' });
  assert.equal(await status.isVisible(), true);
  assert.equal(await reload.evaluate((button) => document.activeElement === button), true);
  assert.equal(await page.locator('#veil [data-recsave]').count(), 0);

  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: (frame) => frame === page.mainFrame() }),
    reload.click(),
  ]);
  await until(ready);
  assert.equal(await value(`performance.getEntriesByType('navigation')[0].type`), 'reload');
  assert.equal(await value(`HUB.renderer.getContext().isContextLost()`), false);
  assert.equal(await enter.isVisible(), true);
  assert.equal(await reload.isVisible(), false);
  assert.deepEqual(hub.errors, []);
});

// Intent: preserve the requested explicit file save for firing-range rounds when the review's graphics-loss screen blocks the menus.
test('graphics recovery saves completed and interrupted range rounds only when asked', async (t) => {
  const hub = await openPage('hub.html', { draws: false });
  t.after(() => hub.close());
  const { page, value, until } = hub;
  const downloads = [];
  page.on('download', (download) => downloads.push(download));
  await hub.open('#debug', { beforeLoad: `localStorage.setItem('park-settings', JSON.stringify({ record: true }))` });
  await until(`window.HUB && document.querySelector('#veil').classList.contains('gone')`);
  await page.getByRole('button', { name: 'Enter the hub' }).click();
  await value(`Object.assign(HUB.me, { x: (HUB.MAP.range.x0 + HUB.MAP.range.x1) / 2, z: 14.7, y: 0.12, yaw: 0, pitch: 0 }); 0`);

  for (const completed of [true, false]) {
    const before = await value('dSeq');
    await page.keyboard.press('g');
    await until('HUB.held && HUB.gun.swapT <= 0 && record.writing()');
    await page.keyboard.press('Enter');
    await until(`dSeq > ${before}`);
    if (completed) {
      await page.keyboard.press('g');
      await until('!HUB.held && !record.writing()');
    }
  }
  await value(`HUB.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()`);
  const save = page.getByRole('button', { name: 'Save 2 recorded rounds' });
  await save.waitFor();
  assert.equal(downloads.length, 0);
  const [download] = await Promise.all([page.waitForEvent('download'), save.press('Enter')]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const file = JSON.parse(Buffer.concat(chunks).toString());
  assert.deepEqual(file.rounds.map(({ where, log }) => [where, log.filter(({ what }) => what === 'dart').length]), [['range', 1], ['range', 1]]);
  assert.equal(await save.isVisible(), false);
  assert.equal(await page.getByRole('button', { name: 'Reload the hub' }).evaluate((button) => document.activeElement === button), true);
  assert.deepEqual(hub.errors, []);
});
