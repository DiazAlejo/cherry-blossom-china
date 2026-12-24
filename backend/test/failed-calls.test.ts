// Intent: the approved plan has a lapsed or abandoned place freed for its player and the lobby know who is in each
// hub. One failed call between rooms must not undo that for good.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lobbyNamespace, roomContext } from './workers-stand-in.ts';

// Loaded after the stand-in is registered, and untyped because these files are typed for the Workers runtime.
const load = async (file: string) => import(`../server/${file}.ts`);
const { MatchRoom } = await load('match');
const { HubRoom } = await load('hub');
const { LobbyRoom } = await load('lobby');

const six = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

test('closing an abandoned match is told to the lobby again after a failed call', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const room = roomContext();
  const lobby = lobbyNamespace(['matchClosed']);
  const match = new MatchRoom(room.ctx, { LOBBY: lobby.namespace });
  await match.open('match-1', six);
  t.mock.timers.tick(31_000);
  await room.fire(match);
  assert.ok(room.alarm(), 'a retry is scheduled');
  t.mock.timers.tick(6_000);
  await room.fire(match);
  assert.deepEqual(lobby.calls, ['matchClosed match-1', 'matchClosed match-1']);
  assert.equal(room.alarm(), null);
});

test('an emptied hub reports again, through a new stub, after a failed call', async () => {
  const room = roomContext();
  const lobby = lobbyNamespace(['hubMembers']);
  const hub = new HubRoom(room.ctx, { LOBBY: lobby.namespace });
  await room.ctx.storage.put('room', 'hub-us-east-1');
  await room.fire(hub);
  await room.settled();
  assert.ok(room.alarm(), 'a retry is scheduled');
  await room.fire(hub);
  await room.settled();
  assert.equal(lobby.calls.length, 2);
  assert.equal(lobby.stubs(), 2);
  assert.equal(room.alarm(), null, 'an empty hub stops once the lobby has heard');
});

test('a hub whose last player leaves while a report is in flight still retries if the newer report fails', async () => {
  const room = roomContext();
  // Calls are answered by hand, so the older one can succeed after the newer one has started.
  const calls: { members: string[]; answer: () => void; fail: () => void }[] = [];
  const hubMembers = (_room: string, members: string[]) => new Promise<void>((answer, reject) => {
    calls.push({ members, answer: () => answer(), fail: () => reject(new Error('lobby unreachable')) });
  });
  const hub = new HubRoom(room.ctx, { LOBBY: { idFromName: (name: string) => name, get: () => ({ hubMembers }) } });
  await room.ctx.storage.put('room', 'hub-us-east-1');
  const called = async (count: number) => { while (calls.length < count) await new Promise((r) => setImmediate(r)); };
  const member = { playerId: 'p1', slot: 0, socket: null };

  hub.members.set(member.playerId, member);
  hub.connected();
  await called(1);
  hub.disconnected(member);
  await called(2);
  calls[0].answer();
  calls[1].fail();
  await room.settled();

  assert.deepEqual(calls.map((c) => c.members), [['p1'], []]);
  assert.ok(room.alarm(), 'the departure is still to be told');
});

test('players whose match room never opened are not left holding places in it', async () => {
  const lobbyRoom = roomContext();
  const matches = { idFromName: (name: string) => name, get: () => ({ open: async () => { throw new Error('room unreachable'); } }) };
  const lobby = new LobbyRoom(lobbyRoom.ctx, { MATCH: matches, SIGNING_SECRET: 'a-test-secret-that-is-long-enough-000' });
  for (const id of six.slice(0, 5)) await lobby.queue({ playerId: id, name: id });
  await assert.rejects(lobby.queue({ playerId: 'p6', name: 'p6' }), /unreachable/);
  assert.equal((await lobby.queue({ playerId: 'p1', name: 'p1' })).status, 'queued');
});
