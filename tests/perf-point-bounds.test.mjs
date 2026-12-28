// Intent: CHB2-128's Low point reset must not scan posed soldier vertices to sort the draw list, and hub soldiers must still appear.
// Run on GitHub Actions: node --test tests/perf-point-bounds.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

test('restarts a Low point and submits the newly near body without scanning its vertices', async (t) => {
  const page = await openPage('index.html', { draws: false });
  t.after(() => page.close());
  await page.open('#debug', { drawLoad: false, beforeLoad: `localStorage.setItem('park-settings', JSON.stringify({ field: 'tournament', graphics: 'low' }))` });
  await page.until(`!!window.OTB && !document.querySelector('#play').disabled`);
  const result = await page.value(`(() => {
    const { cam, game, gun, me, quality, step } = OTB, dt = 1 / 60;
    document.querySelector('#play').click();
    const rival = game.chars.find(c => c.team !== game.you.team);
    const start = [me.x, me.z], rivalStart = [rival.x, rival.z];
    const submitted = [], scans = [];
    const watch = (mesh, label) => { mesh.onAfterRender = (_renderer, _scene, camera) => {
      if (camera === cam) submitted.push(label);
    }; };
    watch(rival.full, 'full'); watch(rival.far, 'far'); watch(game.you.own, 'own');
    for (const c of game.chars) for (const name of ['full', 'far', 'own']) {
      const m = c[name];
      if (!m) continue;
      const compute = m.computeBoundingSphere;
      m.computeBoundingSphere = function () { scans.push(c.name + ':' + name); return compute.call(this); };
    }

    step(dt);
    const opening = submitted.splice(0);
    for (let i = 0; i < 360 && game.phase === 'count'; i++) step(dt, false);
    // Expire the point with one rival out, then skip the rest of the result wait.
    game.putOut(rival); game.clock = dt / 2; step(dt, false);
    const won = game.phase;
    gun.s.mag = 0; gun.s.chamber = false;
    game.t = dt / 2;
    // Poses select LOD from the previous frame's camera. End that frame at the rivals' end
    // to draw their full bodies for the first time as the camera returns to our spawn.
    cam.position.set(rivalStart[0], 1.6, rivalStart[1]);
    scans.length = 0;
    step(dt);
    const restart = { phase: game.phase, score: [...game.score], alive: [game.alive(0), game.alive(1)],
      atStart: me.x === start[0] && me.z === start[1], darts: gun.s.mag + Number(gun.s.chamber),
      submitted: submitted.splice(0), scans: scans.splice(0) };
    me.pitch = -1.3;
    step(dt);
    return { level: quality.level, won, opening, restart, lookingDown: submitted.sort(), lookScans: scans };
  })()`);
  assert.deepEqual(result, {
    level: 'low', won: 'won', opening: ['far'],
    restart: { phase: 'count', score: [1, 0], alive: [3, 3], atStart: true, darts: 25, submitted: ['full'], scans: [] },
    lookingDown: ['far', 'own'], lookScans: [],
  });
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
