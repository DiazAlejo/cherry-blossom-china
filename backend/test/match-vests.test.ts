// Intent: above cover only the helmet shows, and it takes the vest's colour, so blue and yellow vests "cannot be worn in
// matches", while the hub shows every vest as picked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VESTS } from '../shared/config.ts';
import { decodeServer, encodeClient } from '../shared/protocol.ts';
import { lobbyNamespace, roomContext } from './workers-stand-in.ts';

// Loaded after the stand-in is registered, and untyped because these files are typed for the Workers runtime.
const load = async (file: string) => import(`../server/${file}.ts`);
const { MatchRoom } = await load('match');
const { HubRoom } = await load('hub');

/** What the other players are told a player wears after that player picks `vest`. */
function shown(Room: typeof MatchRoom, vest: string): string {
  const told: string[] = [];
  const room = new Room(roomContext().ctx, { LOBBY: lobbyNamespace([]).namespace });
  const socket = { send: (bytes: Uint8Array) => { const m = decodeServer(bytes); if (m.type === 'joined') told.push(VESTS[m.vest]); }, close: () => assert.fail('disconnected') };
  const member = { playerId: 'p1', name: 'Ann', team: 0, slot: 0, vest: VESTS.indexOf('sakura'), socket, allowance: 9, allowanceAt: Date.now() };
  room.members.set(member.playerId, member);
  room.receive(member, socket, new Uint8Array(encodeClient({ type: 'wear', vest: VESTS.indexOf(vest as 'blue') })).buffer);
  return told.join();
}

test('a match shows orange for a blue or yellow vest, and every other vest as picked', () => {
  assert.deepEqual(['blue', 'yellow', 'teal', 'midnight'].map((v) => shown(MatchRoom, v)), ['orange', 'orange', 'teal', 'midnight']);
});

test('a hub shows blue and yellow vests as picked', () => {
  assert.deepEqual(['blue', 'yellow'].map((v) => shown(HubRoom, v)), ['blue', 'yellow']);
});
