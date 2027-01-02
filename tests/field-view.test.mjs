// Intent: hub visitors watch from outside the net, without a spectator mode, and read the match's real score.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { openPage } from './page.mjs';
import { startServer } from '../backend/test/server.ts';
import { call, joinHub, signInAsGuest, socketUrl } from '../backend/tools/client.ts';
import { connectWebSocket } from '../backend/shared/transport.ts';
import { RoomClient } from '../backend/shared/netcode.ts';
import { PHASE } from '../backend/shared/protocol.ts';
import { ladderFoot } from '../backend/shared/bell.ts';
import { MAPS } from '../backend/shared/maps.ts';
import { BUTTON } from '../backend/shared/movement.ts';
import '../backend/tools/rapier.ts';

async function until(check, what, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (check()) return;
    await wait(50);
  }
  assert.fail(`Timed out waiting for ${what}`);
}

async function driver(t, url, ticket, kind) {
  const client = new RoomClient(await connectWebSocket(socketUrl(url, ticket)), kind);
  const targets = [];
  let climb, last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now(), at = client.latest.get(client.slot);
    const control = { forward: 0, right: 0, yaw: climb?.yaw ?? 0, pitch: 0, buttons: climb ? BUTTON.climb : 0 };
    if (at && targets.length) {
      const [x, z] = targets[0], dx = x - at.x, dz = z - at.z, distance = Math.hypot(dx, dz);
      if (distance < 0.3) targets.shift();
      else Object.assign(control, { forward: Math.min(127, distance * 125), yaw: Math.atan2(-dx, -dz), buttons: distance > 2.2 ? BUTTON.sprint : 0 });
    }
    client.frame((now - last) / 1000, control);
    last = now;
  }, 16);
  const close = () => { clearInterval(timer); client.close(); };
  t.after(close);
  return { client, targets, close, climb: (foot) => { climb = foot; } };
}

test('a hub walker sees a private match move and score through the closed net', { timeout: 100_000 }, async (t) => {
  const server = await startServer();
  process.env.GAME_SERVER = server.url;
  let game;
  t.after(async () => { try { await game?.close(); } finally { await server.stop(); } });
  game = await openPage('hub.html', { draws: false });
  await game.page.addInitScript(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText;
    const clear = CanvasRenderingContext2D.prototype.strokeRect;
    const labels = new WeakMap();
    CanvasRenderingContext2D.prototype.strokeRect = function (...args) {
      labels.set(this.canvas, []);
      return clear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      labels.get(this.canvas)?.push(String(text));
      return fill.call(this, text, ...args);
    };
    window.boardWords = () => labels.get(HUB.scene.getObjectByName('Arena scoreboard').material.map.image);
    window.arenaPlayers = () => HUB.scene.getObjectsByProperty('name', 'Arena player').filter(c => c.visible);
  });
  await game.open();
  await game.until('document.querySelector("#veil").classList.contains("gone")');
  await game.page.locator('#asguest').click();
  await game.until('!!HUB.others.net?.predictor?.state');
  const home = await game.value('account.hubRoom');
  await game.value(`document.querySelector('#enter').click()`);
  const key = (down) => game.value(`dispatchEvent(new KeyboardEvent('${down ? 'keydown' : 'keyup'}', { code: 'KeyW' }))`);
  await game.value('HUB.me.yaw = 0');
  await key(true);
  await game.until('HUB.others.net.predictor.state.z < -21.7');
  await key(false);
  assert.deepEqual(await game.value('boardWords()'), ['Playing field', 'No match in play']);

  const players = [];
  for (const [pad, x] of [[2, -3.7], [3, 3.7]]) {
    const profile = await signInAsGuest(server.url);
    const hub = await joinHub(server.url, profile);
    assert.equal(hub.room, home);
    const walk = await driver(t, server.url, hub.ticket, 'hub');
    walk.targets.push([0, -21], [x, -25.9]);
    const visit = async (action = { kind: 'look' }) => (await call(server.url, 'POST', '/api/hub/private', { hub: home, pad, ...action }, profile.token)).data;
    players.push({ walk, visit });
  }
  await until(() => players.every(({ walk }) => !walk.targets.length), 'both real players to take their pads');
  for (const p of players) assert.equal((await p.visit()).status, 'waiting');
  for (const p of players) {
    const { lineup } = await p.visit();
    const answer = await p.visit({ kind: 'ready', ready: true, lineup });
    assert.ok(['waiting', 'matched'].includes(answer.status), answer.status);
  }
  const match = [];
  for (const p of players) {
    const place = await p.visit();
    assert.equal(place.status, 'matched');
    match.push(await driver(t, server.url, place.ticket, 'match'));
    p.walk.close();
  }
  await game.until('arenaPlayers().length === 2');
  assert.deepEqual(await game.value('boardWords()'), ['First to 4', 'Lantern Foxes', '0', 'Stone Herons', '0']);
  const heronStart = await game.value('Math.max(...arenaPlayers().map(c => c.position.x))');
  assert.ok(heronStart > 10);
  const runner = match[1], { client } = runner;
  await until(() => client.phase === PHASE.live && client.latest.has(client.slot), 'the first point to go live');
  const field = MAPS[client.map], start = client.latest.get(client.slot), foot = ladderFoot(1, field.fx, client.round.round);
  const edge = Math.sign(start.z) * (field.fz + 1.1);
  runner.targets.push([start.x, edge], [foot.x, edge], [foot.x, foot.z]);
  await game.until(`Math.max(...arenaPlayers().map(c => c.position.x)) < ${heronStart - 2}`);
  await until(() => !runner.targets.length, 'the Heron to reach the Foxes’ ladder', 25_000);
  runner.climb(foot);
  await game.until('boardWords().at(-1) === "1"');
  assert.deepEqual(await game.value('boardWords()'), ['First to 4', 'Lantern Foxes', '0', 'Stone Herons', '1']);
  assert.deepEqual(client.round.score, [0, 1]);

  await game.value(`(() => {
    const net = HUB.others.net;
    let first;
    net.onSnapshot = ({ tick, players }) => {
      const p = players.find(p => p.slot === net.slot);
      if (p.z >= -26.7 || p.vz >= -1) return;
      if (!first || Math.abs(p.z - first.z) > 0.003) first = { tick, z: p.z };
      if (tick - first.tick >= 4) window.stoppedAtNet = p.z;
    };
  })()`);
  await key(true);
  await game.until('Number.isFinite(window.stoppedAtNet)');
  await key(false);
  assert.ok(await game.value('window.stoppedAtNet > -27.4'));
  assert.equal(await game.value('HUB.app.screen'), null);
  assert.equal(new URL(game.page.url()).pathname, '/hub.html');
  for (const p of match) p.close();
  await game.until('arenaPlayers().length === 0 && boardWords().at(-1) === "No match in play"');
  assert.deepEqual(game.errors, []);
});
