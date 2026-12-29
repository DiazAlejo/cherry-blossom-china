// Intent: the red door starts nothing; stepping on a field spot offers the public queue.
// A player can leave before matching, but a room already assigned opens without another Play press.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';
import { call, signInAsGuest } from '../backend/tools/client.ts';
import { startServer } from '../backend/test/server.ts';
import { readTicket } from '../backend/server/tokens.ts';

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
    await until(`HUB.app.screen === 'private'`);
    await key('keyup');
    await page.locator('#private-public').click();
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

// Intent: CHB2-66, the same hub's players ready up from opposite pads and can add bots without opening a public seat.
test('two guests ready from opposite pads and play a 2v1 private match in the same room', async (t) => {
  const server = await startServer();
  process.env.GAME_SERVER = server.url;
  const games = [];
  t.after(async () => { try { await Promise.all(games.map(g => g.close())); } finally { await server.stop(); } });

  async function walkToGate() {
    const game = await openPage('hub.html', { draws: false });
    games.push(game);
    const { page, value, until } = game;
    await game.open();
    await until(`document.querySelector('#veil').classList.contains('gone')`);
    await page.locator('#asguest').click();
    await until('!!HUB.others.net?.predictor?.state');
    await page.locator('#enter').click();
    const key = type => value(`dispatchEvent(new KeyboardEvent('${type}', { code: 'KeyW' }))`);
    await value('HUB.me.yaw = -Math.atan2(-HUB.me.x, HUB.me.z + 20)');
    await key('keydown');
    await until('HUB.others.net.predictor.state.z < -19');
    await key('keyup');
    return game;
  }

  async function takePad(game, x) {
    const { value, until } = game;
    const key = type => value(`dispatchEvent(new KeyboardEvent('${type}', { code: 'KeyW' }))`);
    await value(`HUB.me.yaw = -Math.atan2(${x} - HUB.me.x, 25.9 + HUB.me.z)`);
    await key('keydown');
    await until('HUB.app.screen === "private"');
    await key('keyup');
  }

  const left = await walkToGate(), right = await walkToGate(), third = await walkToGate();
  await Promise.all([takePad(left, -3.7), takePad(right, 3.7)]);
  const nameOf = game => game.value('account.me.name');
  await left.page.getByRole('list', { name: 'Stone Herons players' }).getByText(await nameOf(right), { exact: true }).waitFor();
  await right.page.getByRole('list', { name: 'Lantern Foxes players' }).getByText(await nameOf(left), { exact: true }).waitFor();
  const hub = await left.value('account.hubRoom');
  assert.equal(await right.value('account.hubRoom'), hub);
  assert.equal(await third.value('account.hubRoom'), hub);
  const offPad = await third.value("account.ask('POST', '/api/hub/private', { hub: account.hubRoom, pad: 0, kind: 'look' })");
  assert.deepEqual(offPad.data, { status: 'off-spot' });
  const outsider = await signInAsGuest(server.url);
  const wrongHub = await call(server.url, 'POST', '/api/hub/private', { hub, pad: 0, kind: 'look' }, outsider.token);
  assert.deepEqual(wrongHub.data, { status: 'off-spot' });

  const readyButton = game => game.page.locator('#private-ready').filter({ hasText: /^Ready up$/ });
  await readyButton(left).click();
  await right.page.getByText(`${await nameOf(left)} — Ready`, { exact: true }).waitFor();
  await right.page.locator('[data-bots="0"]').getByRole('button', { name: '1', exact: true }).click();
  const selected = right.page.locator('[data-bots="0"] [aria-pressed=true]');
  await selected.filter({ hasText: /^1$/ }).waitFor();
  await right.keyboard.press('ArrowDown');
  await right.keyboard.press('ArrowUp');
  assert.equal(await selected.evaluate(button => button === document.activeElement), true);
  await left.page.locator('[data-bots="0"] [aria-pressed=true]').filter({ hasText: /^1$/ }).waitFor();
  await readyButton(left).click();
  await readyButton(right).click();
  for (const game of [left, right]) await game.until('window.OTB?.net?.phase === NetShared.PHASE.countdown && OTB.net.latest.size === 3');
  const seat = async game => {
    const address = /[#&]room=([^&]+)/.exec(new URL(game.page.url()).hash)?.[1];
    assert.ok(address);
    const ticket = new URL(address).searchParams.get('ticket');
    assert.ok(ticket);
    return readTicket(ticket, server.secret);
  };
  const [leftSeat, rightSeat] = await Promise.all([seat(left), seat(right)]);
  assert.ok(leftSeat && rightSeat);
  assert.equal(leftSeat.room, rightSeat.room);
  assert.deepEqual([leftSeat.team, rightSeat.team], [0, 1]);
  assert.deepEqual(await left.value('[...OTB.net.roster.values()].filter(p => p.bot).map(p => p.team)'), [0]);
  await takePad(third, 3.7);
  await third.page.getByText('A private game is already running.', { exact: false }).waitFor();
  assert.equal(await third.page.locator('#keys').getByText('Change bots', { exact: false }).isVisible(), false);
  await third.page.locator('#private-public').click();
  await third.page.getByText('1 of 6 players', { exact: true }).waitFor();
  await third.keyboard.press('Escape');
  await third.until('!HUB.app.screen');
  await third.value(`HUB.me.yaw = Math.PI; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))`);
  await third.until('HUB.me.z > -24.8');
  await third.value(`dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))`);
  await takePad(third, 3.7);
  await third.value('HUB.others.net.close()');
  await third.page.locator('#spot #ready').waitFor();
  assert.match(await third.page.locator('#spotnote').innerText(), /bots on/);
  assert.deepEqual(games.flatMap(g => g.errors), []);
});
