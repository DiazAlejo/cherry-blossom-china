import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HUB_CAPACITY } from '../shared/config.ts';
import type { MatchResult } from '../server/results.ts';
import { roomContext } from './workers-stand-in.ts';

const { LobbyRoom } = await import('../server/' + 'lobby.ts');
const player = (name: string) => ({ playerId: name.toLowerCase().replaceAll(' ', '-'), name });
const fox = player('Red Comet'), heron = player('Blue Gale'), next = player('Paper Kite');
const look = { kind: 'look' } as const;
const ready = (lineup: string) => ({ kind: 'ready', ready: true, lineup } as const);
const namespace = <T>(get: (name: string) => T) => ({ idFromName: (name: string) => name, get });

async function firstGame() {
  const storage = roomContext();
  const positions: Record<string, Record<string, number>> = {};
  const games = new Map<string, { map: string; places: { playerId: string | null; slot: number }[] }>();
  const env = {
    HUB: namespace(room => ({ playersOnSpots: () => positions[room] ?? {} })),
    MATCH: namespace(() => ({ open: (room: string, _players: string[], map: string, places: { playerId: string | null; slot: number }[]) => games.set(room, { map, places }) })),
    SIGNING_SECRET: 'a-disposable-signing-key-for-court-tests',
  };
  const lobby = new LobbyRoom(storage.ctx, env);
  const { room: hub } = await lobby.joinHub(fox);
  positions[hub] = { [fox.playerId]: 2, [heron.playerId]: 4, [next.playerId]: 3 };
  await lobby.hubMembers(hub, Object.keys(positions[hub]));
  const visit = (p: typeof fox, pad: number, action: unknown = look) => lobby.privateSpot(p, hub, pad, action);
  await visit(fox, 2);
  await visit(heron, 4);
  const waiting = await visit(heron, 4, { kind: 'bots', team: 1, count: 1 });
  await visit(fox, 2, ready(waiting.lineup));
  const first = await visit(heron, 4, ready(waiting.lineup));
  assert.equal(first.status, 'matched');
  const result: MatchResult = {
    room: first.room, mode: 'private', field: first.map, score: [0, 4],
    startedAt: Date.now() - 90_000, finishedAt: Date.now(), courtSlots: [1, 3, 4],
    players: [{ id: fox.playerId, team: 0, tags: 0, bells: 0, finished: true }, { id: heron.playerId, team: 1, tags: 2, bells: 4, finished: true }],
  };
  return { visit, lobby, storage, env, hub, positions: positions[hub], games, first, result };
}

// Intent: CHB2-153 keeps the court's winners and admits a single opposing Next lineup in the same hub.
test('a finished court keeps its winning side, field and bot, and only admits challengers on the other side', async () => {
  const { lobby, storage, env, hub, positions, games, first, result } = await firstGame();
  assert.deepEqual(await lobby.privateSpot(next, hub, 3, look), { status: 'busy' });
  await lobby.matchClosed(first.room, result);
  const restarted = new LobbyRoom(storage.ctx, env);
  const visit = (p: typeof fox, pad: number, action: unknown = look) => restarted.privateSpot(p, hub, pad, action);

  assert.deepEqual(await visit(next, 3), { status: 'held', nextTeam: 0 });
  const { room, courtPad } = await restarted.joinHub(heron, hub);
  assert.deepEqual({ room, courtPad }, { room: hub, courtPad: 4 });
  assert.equal((await restarted.joinHub(fox, hub)).courtPad, undefined);
  delete positions[heron.playerId];
  assert.deepEqual(await visit(heron, 4), { status: 'off-spot' });
  positions[heron.playerId] = -1;
  const winner = await visit(heron, 4);
  assert.equal(winner.winnerTeam, 1);
  assert.equal((await visit(heron, 4, ready(winner.lineup))).status, 'waiting');
  positions[fox.playerId] = -1;
  positions[next.playerId] = 2;
  const challenger = await visit(next, 2);
  assert.deepEqual(challenger.roster, [{ pad: 4, name: heron.name, ready: false }, { pad: 2, name: next.name, ready: false }]);
  assert.deepEqual((await visit(next, 2, { kind: 'bots', team: 1, count: 0 })).bots, [0, 1]);
  await visit(heron, 4, ready(challenger.lineup));
  await restarted.matchClosed(first.room, result);
  const second = await visit(next, 2, ready(challenger.lineup));
  assert.equal(second.status, 'matched');
  assert.notEqual(second.room, first.room);
  assert.deepEqual(games.get(second.room), {
    map: first.map,
    places: [{ playerId: null, slot: 1 }, { playerId: heron.playerId, slot: 3 }, { playerId: next.playerId, slot: 4 }],
  });
  assert.equal((await visit(heron, 4)).room, second.room);
});

// Intent: CHB2-153 ties private matches to their own hub, including while the court players are in a match.
test('a full hub does not fill the places vacated by its court players', async () => {
  const { lobby, hub, first, result } = await firstGame();
  const spectators = Array.from({ length: HUB_CAPACITY - 2 }, (_, i) => player(`Watcher ${i}`));
  await lobby.hubMembers(hub, spectators.map(p => p.playerId));
  assert.notEqual((await lobby.joinHub(player('Passing Walker'))).room, hub);
  await lobby.matchClosed(first.room, result);
  assert.notEqual((await lobby.joinHub(player('Late Walker'))).room, hub);
  assert.equal((await lobby.joinHub(fox, hub)).room, hub);
  assert.equal((await lobby.joinHub(heron, hub)).room, hub);
});

// Intent: the winning side stays reserved only while its players return to it or keep their places.
test('an unclaimed winning side opens when the winners do not return', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const { lobby, hub, first, result } = await firstGame();
  await lobby.matchClosed(first.room, result);
  t.mock.timers.tick(59_999);
  assert.deepEqual(await lobby.privateSpot(next, hub, 3, look), { status: 'held', nextTeam: 0 });
  t.mock.timers.tick(1);
  assert.equal((await lobby.joinHub(heron, hub)).courtPad, undefined);
  const waiting = await lobby.privateSpot(next, hub, 3, look);
  assert.equal(waiting.status, 'waiting');
  assert.equal(waiting.winnerTeam, undefined);
});
