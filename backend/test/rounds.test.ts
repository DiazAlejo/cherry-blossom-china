// Intent: the round follow-up asks for a frozen countdown, bell-only first-to-four online play, and a
// saved result on signed-in and guest profiles. Run the actual room, transport, movement, and D1 migrations.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { ladderFoot } from '../shared/bell.ts';
import { MAPS } from '../shared/maps.ts';
import { BUTTON } from '../shared/movement.ts';
import { RoomClient, type Control } from '../shared/netcode.ts';
import { decodeServer, encodeClient, PHASE, POINT_REASON } from '../shared/protocol.ts';
import { connectWebSocket, type Transport } from '../shared/transport.ts';
import { call, deviceKey, joinHub, joinMatch, signIn, signInAsGuest, socketUrl, type Player } from '../tools/client.ts';
import '../tools/rapier.ts';
import { startServer } from './server.ts';

async function until(check: () => boolean, what: string, ms = 12_000) {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (check()) return;
    await wait(30);
  }
  assert.fail(`timed out waiting for ${what}`);
}

test('four enemy bells settle one online result on the players who finished', { timeout: 150_000 }, async (t) => {
  const server = await startServer();
  t.after(() => server.stop());
  const { url } = server;
  const key = deviceKey();
  const guest = await signInAsGuest(url, key);
  const players = await Promise.all(Array.from({ length: 6 }, (_, i) => signIn(url, `round player ${i}`, server.key)));
  players[1] = guest;
  const home = await joinHub(url, guest);
  const homeSocket = await connectWebSocket(socketUrl(url, home.ticket));
  t.after(() => homeSocket.close());
  const receivedHome = new Promise<void>((resolve) => {
    homeSocket.onMessage = (bytes) => { if (decodeServer(bytes).type === 'snapshot') resolve(); };
  });
  await receivedHome;
  homeSocket.close();
  for (const p of players) await call(url, 'POST', '/api/queue', {}, p.token);
  const places = await Promise.all(players.map((p) => joinMatch(url, p)));
  const links: { link: Transport; client: RoomClient }[] = [];
  for (const place of places) {
    const link = await connectWebSocket(socketUrl(url, place.ticket));
    const client = new RoomClient(link, 'match');
    t.after(() => client.close());
    links.push({ link, client });
  }
  const runner = links[5].client, observer = links[0].client, raw = links[2];
  await until(() => links.every(({ client }) => client.phase === PHASE.countdown && client.latest.has(client.slot)), 'all six countdown spawns');
  assert.equal(runner.team, 1);
  const before = observer.latest.get(raw.client.slot)!;
  const input = { seq: 1, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: BUTTON.sprint | BUTTON.jump | BUTTON.climb };
  // Use the raw transport so the server is tested independently of the browser's countdown input gate.
  let discardedAt = 0, observedAt = 0;
  observer.onSnapshot = (m) => { observedAt = m.tick; };
  raw.link.onMessage = (bytes) => {
    const m = decodeServer(bytes);
    if (m.type === 'snapshot' && m.ackSeq === 2) discardedAt ||= m.tick;
  };
  raw.link.send(encodeClient({ type: 'input', inputs: [input, { ...input, seq: 2 }] }));
  await until(() => discardedAt > 0 && observedAt >= discardedAt, 'the countdown inputs to be discarded');
  const { step, ...after } = observer.latest.get(raw.client.slot)!, { step: stood, ...was } = before;
  assert.deepEqual(after, was);
  // A soldier standing still breathes and settles, so of their step only the boots have to be where they were.
  assert.deepEqual([step!.go, step!.feet], [false, stood!.feet]);
  t.diagnostic(`Countdown: sprint, jump and climb inputs left slot ${raw.client.slot} at ${before.x}, ${before.z}`);

  const field = MAPS[runner.map];
  // 1.15 m in from the end of the 120 ft tournament field, or of the 150 ft others
  const end = field.id === 'tournament' ? 17.14 : 21.71;
  let foot = ladderFoot(1, field.fx, 1);
  let targets: number[][] = [], holding = false;
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const at = runner.latest.get(runner.slot);
    const control: Control = { forward: 0, right: 0, yaw: foot.yaw, pitch: 0, buttons: holding ? BUTTON.climb : 0 };
    if (at && targets.length) {
      const [x, z] = targets[0], dx = x - at.x, dz = z - at.z, length = Math.hypot(dx, dz);
      if (length < 0.35) targets.shift();
      else Object.assign(control, { forward: Math.min(127, length * 125), yaw: Math.atan2(-dx, -dz), buttons: length > 2.2 ? BUTTON.sprint : 0 });
    }
    runner.frame((now - last) / 1000, control);
    last = now;
  }, 8);
  t.after(() => clearInterval(timer));

  for (let i = 1; i <= 4; i++) {
    await until(() => runner.phase === PHASE.live && runner.round?.round === i, `point ${i} to go live`);
    assert.deepEqual(runner.round?.score, [0, i - 1]);
    // Leave during the last point so this result test still exercises the runner against human-controlled seats.
    if (i === 4) raw.client.close();
    // the Herons start at the east end in the first point, and the ends swap at every countdown
    const start = runner.latest.get(runner.slot)!, side = i % 2 ? 1 : -1;
    assert.ok(Math.hypot(start.x - side * end, start.z - 5.25) < 0.01, `point ${i} starts at spawn, not ${start.x}, ${start.z}`);
    foot = ladderFoot(1, field.fx, i);
    const edge = Math.sign(start.z) * (field.fz + 1.1);
    targets = [[start.x, edge], [foot.x, edge], [foot.x, foot.z]];
    try { await until(() => !targets.length, `the Heron to reach the enemy ladder in point ${i}`, 18_000); }
    catch (error) {
      t.diagnostic(`Route from ${start.x}, ${start.z} has targets ${JSON.stringify(targets)} left; last pose ${JSON.stringify(runner.latest.get(runner.slot))}`);
      throw error;
    }
    holding = true;
    if (i === 1) {
      await until(() => (runner.latest.get(runner.slot)?.climb ?? 0) > 1.5, 'the player to be climbing');
      holding = false;
      await until(() => runner.latest.get(runner.slot)?.climb === undefined && runner.latest.get(runner.slot)?.hop === 0, 'release to reset the climb and drop the player');
      assert.deepEqual(observer.round?.score, [0, 0]);
      holding = true;
    }
    await until(() => observer.phase === PHASE.roundEnd && observer.round?.round === i, `point ${i} to be awarded`);
    holding = false;
    assert.equal(observer.round?.reason, POINT_REASON.bell);
    assert.equal(observer.round?.ringer, runner.slot);
    assert.deepEqual(observer.round?.score, [0, i]);
    t.diagnostic(`Round ${i}: Herons rang the enemy bell; score ${observer.round!.score.join('–')}`);
  }

  await until(() => observer.phase === PHASE.matchEnd, 'the server to report the saved result');
  const signedInAgain = await signIn(url, players[5].name, server.key);
  const deviceAgain = (await call<Player>(url, 'POST', '/api/session', { key })).data;
  const noShowAtFinish = (await call<Player>(url, 'GET', '/api/me', undefined, players[2].token)).data;
  assert.deepEqual([signedInAgain.matches, signedInAgain.wins, deviceAgain.matches, deviceAgain.wins, noShowAtFinish.matches], [1, 1, 1, 1, 0]);
  assert.deepEqual(server.sql('SELECT field, score_foxes, score_herons, end_reason FROM matches').map((m) => Object.values(m)), [['tournament', 0, 4, 'score']]);
  assert.deepEqual(server.sql('SELECT bells, finished FROM match_players ORDER BY bells DESC, finished').map((m) => Object.values(m)), [[4, 1], [0, 0], [0, 1], [0, 1], [0, 1], [0, 1]]);
  const back = await call<{ room: string }>(url, 'POST', '/api/hub/join', { returning: home.room }, deviceAgain.token);
  assert.equal(back.data.room, home.room);
  const next = await call<{ status: string }>(url, 'POST', '/api/queue', {}, deviceAgain.token);
  assert.equal(next.data.status, 'queued');
  t.diagnostic('Completion: 0–4 in D1; signed-in and guest profiles each show one win; the leaver has no completed match; the guest got the same hub and can queue again.');
});
