// Intent: "Preset quick chat and emotes in the hub that other players see, sent through the server", with the project's
// rule that excessive messages are refused.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeServer, encodeClient } from '../shared/protocol.ts';
import '../tools/rapier.ts';
import { lobbyNamespace, roomContext } from './workers-stand-in.ts';

// Loaded after the stand-in is registered, and untyped because these files are typed for the Workers runtime.
const load = async (file: string) => import(`../server/${file}.ts`);
const { MatchRoom } = await load('match');
const { HubRoom } = await load('hub');

/** A room with two players in it, what each has been told of lines and emotes, and the codes of connections it closed. */
function roomOfTwo(Room: typeof HubRoom) {
  const room = new Room(roomContext().ctx, { LOBBY: lobbyNamespace([]).namespace });
  const told: number[][][] = [[], []], closed: number[] = [];
  const members = [0, 1].map((slot) => {
    const listeners = new Map<string, (event: { data: ArrayBuffer }) => void>();
    const socket = { addEventListener: (kind: string, fn: (event: { data: ArrayBuffer }) => void) => listeners.set(kind, fn), send: (bytes: Uint8Array) => { const m = decodeServer(bytes); if (m.type === 'signalled') told[slot].push([m.slot, m.signal]); }, close: (code: number) => void closed.push(code) };
    room.join({ playerId: `p${slot}`, name: 'Ann', team: slot }, socket);
    return listeners;
  });
  const signal = (slot: number, number: number) => members[slot].get('message')!({ data: new Uint8Array(encodeClient({ type: 'signal', signal: number })).buffer });
  return { told, closed, signal };
}

test('everyone in the hub is told of a line or emote, and of one player no more than one a second', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const { told, closed, signal } = roomOfTwo(HubRoom);
  signal(0, 2);
  signal(0, 3);
  signal(1, 9);
  t.mock.timers.tick(1000);
  signal(0, 14);
  assert.deepEqual(told, [[[0, 2], [1, 9], [0, 14]], [[0, 2], [1, 9], [0, 14]]]);
  assert.deepEqual(closed, []);
});

test('a match closes a connection that sends one', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const { told, closed, signal } = roomOfTwo(MatchRoom);
  signal(0, 2);
  assert.deepEqual([told, closed], [[[], []], [4002]]);
});
