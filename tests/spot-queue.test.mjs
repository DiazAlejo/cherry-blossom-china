// Intent: the red door starts nothing; stepping on a field spot joins the online queue.
// A player can leave before matching, but a room already assigned opens without another Play press.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';
import { call, signInAsGuest } from '../backend/tools/client.ts';
import { startServer } from '../backend/test/server.ts';

test('walk through the red gate, leave the spot queue, then join the assigned online room', async (t) => {
  const server = await startServer();
  let game;
  t.after(async () => { try { await game?.close(); } finally { await server.stop(); } });
  process.env.GAME_SERVER = server.url;
  game = await openPage('hub.html', { draws: false });
  const { page, value, until, keyboard } = game;
  await game.open();
  await until(`document.querySelector('#veil').classList.contains('gone')`);
  await page.locator('#asguest').click();
  await until('!!HUB.others.net?.predictor?.state');
  await page.locator('#enter').click();
  const key = (type, code = 'KeyW') => value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
  await key('keydown');
  await until('HUB.others.net.predictor.state.z < -19');
  await key('keyup');
  assert.equal(await value('HUB.app.screen'), null);

  const enterSpot = async () => {
    await key('keydown');
    await until(`HUB.app.screen === 'queue'`);
    await key('keyup');
  };
  await value(`HUB.me.yaw = -Math.atan2(3.7 - HUB.me.x, 25.9 + HUB.me.z)`);
  await enterSpot();
  await until(`document.querySelector('#queue-note').textContent === '1 of 6 players'`);
  const left = page.waitForResponse(r => r.url().endsWith('/api/queue') && r.request().method() === 'DELETE');
  await keyboard.press('Escape');
  assert.deepEqual(await (await left).json(), { status: 'left' });
  await until('!HUB.app.screen');

  await key('keydown', 'KeyS');
  await until('HUB.me.z > -24.8');
  await key('keyup', 'KeyS');

  const guests = await Promise.all(Array.from({ length: 5 }, () => signInAsGuest(server.url)));
  const join = (guest) => call(server.url, 'POST', '/api/queue', {}, guest.token);
  await enterSpot();
  await until(`document.querySelector('#queue-note').textContent === '1 of 6 players'`);
  // Hold the leave request at the browser until the other players make the match.
  await page.route('**/api/queue', async (route) => {
    if (route.request().method() === 'DELETE') {
      let answer;
      for (const guest of guests) answer = await join(guest);
      assert.equal(answer.data.status, 'matched');
    }
    await route.continue();
  });
  await page.locator('#queue-cancel').click();
  await until(`window.OTB?.net?.slot >= 0 && OTB.app.mode === 'game' && !OTB.app.screen`);
  assert.equal(await value('OTB.net.phase === NetShared.PHASE.waiting'), true);
  assert.deepEqual(game.errors, []);
});
