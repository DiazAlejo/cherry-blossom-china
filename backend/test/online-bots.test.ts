// Intent: the approved online bots slice fills an active queue after 15–30 seconds and exchanges seats only between points.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { test, type TestContext } from 'node:test';
import { RoomClient } from '../shared/netcode.ts';
import { PHASE } from '../shared/protocol.ts';
import { connectWebSocket } from '../shared/transport.ts';
import { call, joinMatch, signInAsGuest, socketUrl, type Matched } from '../tools/client.ts';
import { startServer } from './server.ts';

async function until(check: () => boolean, what: string, limit = 12_000) {
  for (const end = Date.now() + limit; Date.now() < end; ) {
    if (check()) return;
    await wait(25);
  }
  assert.fail(`timed out waiting for ${what}`);
}

async function enter(t: TestContext, url: string, match: Matched) {
  const client = new RoomClient(await connectWebSocket(socketUrl(url, match.ticket)), 'match');
  t.after(() => client.close());
  return client;
}

const botCount = (client: RoomClient) => [...client.roster.values()].filter(p => p.bot).length;

test('one guest gets a full match after the queue wait; a new arrival takes a bot seat at the next point', { timeout: 250_000 }, async (t) => {
  const { url, stop } = await startServer();
  t.after(stop);
  const [solo, arriving] = await Promise.all([signInAsGuest(url), signInAsGuest(url)]);
  const queuedAt = Date.now();
  const first = await call(url, 'POST', '/api/queue', {}, solo.token);
  assert.deepEqual(first.data, { status: 'queued', waiting: 1, needed: 6 });
  const place = await joinMatch(url, solo);
  const elapsed = Date.now() - queuedAt;
  assert.ok(elapsed >= 15_000 && elapsed <= 30_000, `queued for ${elapsed} ms`);
  const player = await enter(t, url, place);
  await until(() => player.phase === PHASE.countdown && botCount(player) === 5 && player.latest.size === 6, 'five marked bots with authoritative positions');
  assert.deepEqual([...player.roster.values()].reduce((teams, p) => (teams[p.team]++, teams), [0, 0]), [3, 3]);
  const opening = new Map(player.latest);
  let botShot = false;
  player.onFired = m => { botShot ||= !!player.roster.get(m.slot)?.bot; };
  await until(() => player.phase === PHASE.live && [...player.latest].some(([slot, at]) => {
    const start = opening.get(slot)!;
    return player.roster.get(slot)?.bot === true && Math.hypot(at.x - start.x, at.z - start.z) > 2;
  }), 'a bot to run out from its own spawn');
  const latePlace = await joinMatch(url, arriving);
  assert.equal(latePlace.room, place.room);
  const late = new RoomClient(await connectWebSocket(socketUrl(url, latePlace.ticket)), 'match');
  t.after(() => late.close());
  let waiting = false;
  late.onNextPoint = () => { waiting = true; };
  await until(() => waiting, 'the room to offer the next point instead of a live seat');
  assert.equal(late.slot, -1, 'no active seat while the current point is live');
  assert.equal(botCount(player), 5, 'a live bot remains in place');
  await until(() => botShot, 'a bot shot accepted and broadcast by the room', 60_000);
  const point = player.round!.round;
  await until(() => late.closed || (late.slot >= 0 && late.latest.size === 6 && botCount(player) === 4), 'one bot to yield after the live point', 200_000);
  assert.equal(late.closed, false);
  assert.equal(late.round?.round, point + 1);
  assert.equal(player.roster.get(late.slot)?.bot, undefined);
  t.diagnostic(`Solo queue matched after ${elapsed} ms; five marked bots played until a new guest joined at point ${late.round!.round}.`);
});

test('a vacant seat goes to a bot at the next point; its returning player replaces it during countdown', { timeout: 100_000 }, async (t) => {
  const { url, stop } = await startServer();
  t.after(stop);
  const players = await Promise.all(Array.from({ length: 6 }, () => signInAsGuest(url)));
  for (const player of players) await call(url, 'POST', '/api/queue', {}, player.token);
  const seats = await Promise.all(players.map(p => joinMatch(url, p)));
  const clients = await Promise.all(seats.map(s => enter(t, url, s)));
  const observer = clients[0], returning = clients[2];
  await until(() => clients.every(c => c.phase === PHASE.live), 'the first point with six humans');
  const returnSlot = returning.slot;
  assert.notEqual(returnSlot, -1);
  for (const c of clients.filter(c => c.team === 1)) c.close();
  await until(() => observer.roster.size === 3 && observer.phase === PHASE.live, 'the departing team to disappear without live replacements');
  assert.equal(botCount(observer), 0);
  await until(() => observer.phase === PHASE.roundEnd, 'the field-clearing point', 45_000);
  returning.close();
  await until(() => observer.round?.round === 2 && observer.phase === PHASE.countdown && observer.roster.get(returnSlot)?.bot === true, 'a bot in the leaver’s place at the next point');
  assert.equal(botCount(observer), 4);
  const again = await joinMatch(url, players[2]);
  const back = await enter(t, url, again);
  await until(() => back.closed || (back.latest.has(returnSlot) && observer.roster.get(returnSlot)?.bot === undefined), 'the returning player to receive their original spawn');
  assert.equal(back.closed, false, 'welcome must arrive before any roster updates');
  const entry = observer.roster.get(returnSlot);
  assert.equal(entry?.name, players[2].name);
  assert.equal(entry?.bot, undefined);
  assert.equal(again.room, seats[2].room);
  assert.equal(back.slot, returnSlot);
  assert.equal(back.phase, PHASE.countdown);
  assert.equal(botCount(observer), 3);
});
