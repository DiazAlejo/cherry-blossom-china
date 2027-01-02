// Intent: the approved plan asks for versioned binary messages between browser and rooms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeClient, decodeServer, encodeClient, encodeServer } from '../shared/protocol.ts';

const input = { seq: 70000, forward: -127, right: 64, yaw: 1.5, pitch: -0.5, buttons: 5 };

test('two inputs share a message and arrive as sent, numbered in order', () => {
  const read = decodeClient(encodeClient({ type: 'input', inputs: [input, { ...input, seq: 70001, forward: 3, buttons: 2 }] }));
  assert.ok(read.type === 'input');
  assert.deepEqual(read.inputs.map((i) => [i.seq, i.forward, i.right, i.buttons]), [[70000, -127, 64, 5], [70001, 3, 64, 2]]);
  assert.ok(Math.abs(read.inputs[1].yaw - 1.5) < 0.001 && Math.abs(read.inputs[1].pitch + 0.5) < 0.001);
});

test('a message with no input or more than two is refused', () => {
  const one = encodeClient({ type: 'input', inputs: [input] });
  assert.throws(() => decodeClient(Uint8Array.from([...one.slice(0, 6), 0])), /count/);
  assert.throws(() => decodeClient(encodeClient({ type: 'input', inputs: [input, input, input] })), /count/);
});

test('a full hub snapshot carries every player', () => {
  const players = Array.from({ length: 15 }, (_, slot) => ({ slot, x: slot + 0.5, z: -slot, vx: 1, vz: 2, yaw: 0, pitch: 0, stance: 1, hop: 0.2, vy: 1, slide: 0.1, lean: -0.3, held: 2, dive: 0.2, vault: 0.1, recover: 0.05 }));
  const read = decodeServer(encodeServer({ type: 'snapshot', tick: 9, ackSeq: 4, players }));
  assert.ok(read.type === 'snapshot');
  assert.equal(read.players.length, 15);
  assert.deepEqual([read.tick, read.ackSeq, read.players[14].slot, read.players[14].x, read.players[14].z], [9, 4, 14, 14.5, -14]);
  assert.ok(Math.abs(read.players[14].hop - 0.2) < 1e-6);
  assert.equal(read.players[14].held, 2);
  assert.ok(Math.abs(read.players[0].lean + 0.3) < 1e-6);
  assert.ok(Math.abs(read.players[14].dive - 0.2) < 1e-6);
  assert.ok(Math.abs(read.players[0].vault - 0.1) < 1e-6);
});

test('another version, a cut message and an unknown type are refused', () => {
  const good = encodeClient({ type: 'ping', time: 1 });
  // 15 is the version before hits moved to the drawn soldier.
  for (const old of [1, 7, 15]) assert.throws(() => decodeClient(Uint8Array.from([old, ...good.slice(1)])), /version/);
  assert.throws(() => decodeClient(good.slice(0, 4)), /length/);
  assert.throws(() => decodeClient(Uint8Array.from([good[0], 200])), /unknown/);
});

// Intent: the ask that rooms decide hits, and the project's rule that rooms reject malformed messages.
test('a shot arrives as sent, and one naming no blaster or view step is refused', () => {
  const shot = { type: 'shot' as const, blaster: 2, yaw: 1.5, pitch: -0.5, viewTick: 4321.25 };
  const read = decodeClient(encodeClient(shot));
  assert.ok(read.type === 'shot');
  assert.deepEqual([read.blaster, read.viewTick], [2, 4321.25]);
  assert.ok(Math.abs(read.yaw - 1.5) < 0.001 && Math.abs(read.pitch + 0.5) < 0.001);
  assert.throws(() => decodeClient(encodeClient({ ...shot, blaster: 3 })), /blaster/);
  assert.throws(() => decodeClient(encodeClient({ ...shot, viewTick: NaN })), /number/);
  assert.throws(() => decodeClient(encodeClient(shot).slice(0, -1)), /length/);
  assert.equal(decodeClient(encodeClient({ type: 'reload' })).type, 'reload');
  assert.deepEqual(decodeClient(encodeClient({ type: 'swap', blaster: 2 })), { type: 'swap', blaster: 2 });
  assert.throws(() => decodeClient(encodeClient({ type: 'swap', blaster: 3 })), /blaster/);
});

// Intent: "Preset quick chat and emotes in the hub that other players see, sent through the server": a number, never text.
test('a preset line or emote arrives as sent, and a number outside the list is refused', () => {
  assert.deepEqual(decodeClient(encodeClient({ type: 'signal', signal: 14 })), { type: 'signal', signal: 14 });
  assert.deepEqual(decodeServer(encodeServer({ type: 'signalled', slot: 3, signal: 14 })), { type: 'signalled', slot: 3, signal: 14 });
  assert.throws(() => decodeClient(encodeClient({ type: 'signal', signal: 15 })), /signal/);
  assert.throws(() => decodeClient(Uint8Array.from([...encodeClient({ type: 'signal', signal: 0 }), 65])), /length/);
});

// Intent: the hub direction that "the player's vest always shows", to the others too.
test('a vest arrives as sent, one that does not exist is refused, and a player is announced with name and vest', () => {
  assert.deepEqual(decodeClient(encodeClient({ type: 'wear', vest: 7 })), { type: 'wear', vest: 7 });
  assert.throws(() => decodeClient(encodeClient({ type: 'wear', vest: 8 })), /vest/);
  const joined = { type: 'joined' as const, slot: 3, team: 255, vest: 5, name: 'Lian \u82b1' };
  assert.deepEqual(decodeServer(encodeServer(joined)), joined);
});
