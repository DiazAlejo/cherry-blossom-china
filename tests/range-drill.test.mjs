import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';
import { BLASTERS } from '../backend/shared/config.ts';

// Intent: the approved range drill starts at the line and produces the same score and distances at 30, 60 and 120 FPS.
test('the drill scores the same moving-target hit and miss at three frame rates, then forgets them', async (t) => {
  const page = await openPage('hub.html', { draws: false });
  try {
    await page.open('#debug&views'); await page.until('!!window.HUB');
    await page.value(`window.requestAnimationFrame = (f) => { window.picture = f; return 0; }, 0`);
    await page.until('!!window.picture');
    await page.value(`window.now = performance.now(); HUB.show('walk'); picture(now);`);
    assert.equal(await page.value(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); HUB.app.screen`), null);
    const runs = [];
    for (const fps of [30, 60, 120]) runs.push(await page.value(`(() => {
      const fps = ${fps}, { me, app, TARGETS } = HUB;
      const play = (seconds) => { for (let i = 0; i < seconds * fps; i++) picture(now += 1000 / fps); };
      const key = (code) => dispatchEvent(new KeyboardEvent('keydown', { code }));
      Object.assign(me, { x: 25.85, z: 10.4, y: 0.12, eye: 0.12 + NetShared.EYES.stand, vx: 0, vz: 0, yaw: 0, pitch: 0 });
      picture(now += 1000 / 60);
      chance = rng(42);
      const storage = JSON.stringify(localStorage);
      key('KeyV'); const setup = app.screen;
      const choices = Array.from(document.querySelectorAll('#range-blaster button'), b => b.textContent);
      document.querySelector('#range-go').click();
      play(0.5);
      const p = TARGETS[0].group.position;
      me.yaw = Math.atan2(me.x - p.x, me.z - p.z); me.pitch = 0.02;
      play(0.5); key('Enter'); play(1);
      const hit = TARGETS[0].parts[0].down;
      const position = TARGETS[0].group.position.z;
      me.pitch = -0.6; play(1); key('Enter'); play(1);
      const live = document.querySelector('#range-tally').textContent;
      play(26); const beforeBuzzer = app.screen;
      play(1); const end = app.screen;
      const score = document.querySelector('#range-result-tally').textContent;
      const shots = Array.from(document.querySelectorAll('#range-list tbody tr'), r => Array.from(r.cells, c => c.textContent));
      document.querySelector('#range-done').click();
      return { setup, choices, hit, position, live, beforeBuzzer, end, score, shots,
        returned: app.screen, retained: document.querySelector('#range-list tbody').children.length, stored: JSON.stringify(localStorage) !== storage };
    })()`));
    for (const [i, run] of runs.entries()) {
      t.diagnostic(`${[30, 60, 120][i]} FPS: ${run.score}, ${JSON.stringify(run.shots)}`);
      assert.equal(run.setup, 'range-setup');
      assert.deepEqual(run.choices, ['Lantern', 'Carbon', 'Midnight']);
      assert.equal(run.hit, true, `the near rail post tips when struck at ${[30, 60, 120][i]} FPS`);
      assert.ok(run.position > -0.5, 'the rail post moved toward the line before it tipped');
      assert.equal(run.live, '2 fired · 1 target hit');
      assert.equal(run.beforeBuzzer, null);
      assert.equal(run.end, 'range-result');
      assert.equal(run.score, '2 fired · 1 target hit');
      assert.deepEqual(run.shots.map(([, result]) => result), ['Hit', 'Miss']);
      assert.ok(parseFloat(run.shots[0][2]) > 6 && parseFloat(run.shots[0][2]) < 11);
      assert.ok(parseFloat(run.shots[1][2]) > 12 && parseFloat(run.shots[1][2]) < 18);
      assert.deepEqual(run.shots, runs[0].shots);
      assert.equal(run.returned, null);
      assert.equal(run.retained, 0);
      assert.equal(run.stored, false);
    }
    // Picking each blaster must fire its own match-speed dart, not just change the held model.
    const launches = await page.value(`(() => {
      const { dartI, darts } = HUB, key = code => dispatchEvent(new KeyboardEvent('keydown', { code }));
      return [...document.querySelectorAll('#range-blaster button')].map((b) => {
        key('KeyV'); b.click(); document.querySelector('#range-go').click();
        chance = rng(42);
        for (let i = 0; i < 30; i++) picture(now += 1000 / 60);
        key('Enter'); picture(now += 1000 / 60);
        const shot = darts.slice(0, dartI.count).find(d => d.st !== 0);
        key('KeyV'); return shot?.v0;
      });
    })()`);
    // All three launches use the same random draw for jitter; their speed ratios must be the match's ratios.
    assert.ok(launches.every(Number.isFinite));
    t.diagnostic(`Launch speeds: ${launches.map((v) => v.toFixed(2)).join(', ')} m/s`);
    for (const [i, v] of launches.entries()) assert.ok(Math.abs(v / launches[0] - BLASTERS[i].v / BLASTERS[0].v) < 1e-9);
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});

// Intent: an offer reflects the last completed match on this device, not the score or an unfinished match.
test('a completed match offers its worst distance after returning to the hub', async () => {
  const page = await openPage('index.html', { draws: false });
  try {
    await page.open('#debug&match&size=1v1', { drawLoad: false });
    await page.until('!!window.OTB && game.on && (OTB.hold(true), true)');
    const match = await page.value(`(() => {
      const rival = game.chars[1], you = game.you;
      const tag = (by, out, distance) => { game.go(); game.hitChar(out, { by, from: { x: out.x + distance, z: out.z } }); };
      // Four points: the player gives one near tag and takes one near tag and two far tags.
      tag(you, rival, 8); game.win(1, 'Bell'); game.newPoint();
      tag(rival, you, 8); game.win(1, 'Bell'); game.newPoint();
      tag(rival, you, 23); game.win(1, 'Bell'); game.newPoint();
      tag(rival, you, 24);
      const before = PracticeDistance.read();
      game.win(1, 'Bell'); return [before, game.phase];
    })()`);
    assert.deepEqual(match, [null, 'over']);
    await page.value(`menu.result(); document.querySelector('#result .quit').click();`);
    await page.until(`location.pathname.endsWith('/hub.html') && document.querySelector('#veil').classList.contains('gone')`);
    const offer = await page.value(`(() => {
      document.querySelector('#enter').click();
      Object.assign(hub.me, { x: 25.85, z: 10.4, vx: 0, vz: 0 });
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
      return [document.querySelector('#range-offer').textContent, document.querySelector('#range-distance [aria-pressed=true]').textContent];
    })()`);
    assert.match(offer[0], /^Far is suggested:/);
    assert.equal(offer[1], 'Far');
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});
