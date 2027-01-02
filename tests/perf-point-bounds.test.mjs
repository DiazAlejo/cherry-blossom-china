// Intent: CHB2-128's Low point reset must not scan posed soldier vertices to sort the draw list, and hub soldiers must still appear.
// Run on GitHub Actions: node --test tests/perf-point-bounds.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

test('draws the first-person body after a Low point reset without scanning its posed vertices', async (t) => {
  const page = await openPage('index.html', { draws: false });
  t.after(() => page.close());
  await page.open('#debug', { drawLoad: false, beforeLoad: `localStorage.setItem('park-settings', JSON.stringify({ field: 'tournament', graphics: 'low' }))` });
  await page.until(`!!window.OTB && !document.querySelector('#play').disabled`);
  const result = await page.value(`(() => {
    const { cam, game, me, quality, step } = OTB, dt = 1 / 60;
    document.querySelector('#play').click();
    const rival = game.chars.find(c => c.team !== game.you.team);
    for (let i = 0; i < 360 && game.phase === 'count'; i++) step(dt, false);
    game.putOut(rival); game.clock = dt / 2; step(dt, false);
    const won = game.phase;
    game.t = dt / 2;
    step(dt, false);
    const { own } = game.you;
    let submitted = 0, scans = 0;
    own.onAfterRender = (_renderer, _scene, camera) => { if (camera === cam) submitted++; };
    const compute = own.computeBoundingSphere;
    own.computeBoundingSphere = function () { scans++; return compute.call(this); };
    me.pitch = -1.3;
    step(dt);
    return { level: quality.level, won, phase: game.phase, submitted, scans };
  })()`);
  assert.deepEqual(result, { level: 'low', won: 'won', phase: 'count', submitted: 1, scans: 0 });
  assert.deepEqual(page.errors, []);
});

test('submits the third-person hub soldier to the walking camera', async (t) => {
  const page = await openPage('hub.html', { draws: false });
  t.after(() => page.close());
  await page.open();
  await page.until(`!!window.HUB && document.querySelector('#veil').classList.contains('gone')`);
  const result = await page.value(`(() => {
    window.requestAnimationFrame = () => 0;
    const { camera, others, scene, renderer, lookOut, app } = HUB, soldier = others.you;
    let bodies = 0;
    for (const m of [soldier.full, soldier.far]) m.onAfterRender = (_renderer, _scene, view) => {
      if (view === camera) bodies++;
    };
    document.querySelector('#enter').click();
    lookOut(); others.draw(1 / 60, true);
    renderer.render(scene, camera);
    const chest = soldier.root.position.clone(); chest.y += 1; chest.project(camera);
    return { walking: !app.screen, framed: [chest.x, chest.y, chest.z].every(v => Math.abs(v) < 1), bodies };
  })()`);
  assert.deepEqual(result, { walking: true, framed: true, bodies: 1 });
  assert.deepEqual(page.errors, []);
});
