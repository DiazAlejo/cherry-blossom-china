// Intent: the approved plan asks for versioned binary messages between browser and rooms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeClient, decodeServer, encodeClient, encodeServer } from '../shared/protocol.ts';

test('an input arrives as sent', () => {
  const read = decodeClient(encodeClient({ type: 'input', seq: 70000, forward: -127, right: 64, yaw: 1.5, pitch: -0.5, buttons: 5 }));
  assert.ok(read.type === 'input');
  assert.deepEqual([read.seq, read.forward, read.right, read.buttons], [70000, -127, 64, 5]);
  assert.ok(Math.abs(read.yaw - 1.5) < 0.001 && Math.abs(read.pitch + 0.5) < 0.001);
});

test('a full hub snapshot carries every player', () => {
  const players = Array.from({ length: 20 }, (_, slot) => ({ slot, x: slot + 0.5, z: -slot, vx: 1, vz: 2, yaw: 0, pitch: 0, stance: 1 }));
  const read = decodeServer(encodeServer({ type: 'snapshot', tick: 9, ackSeq: 4, players }));
  assert.ok(read.type === 'snapshot');
  assert.equal(read.players.length, 20);
  assert.deepEqual([read.tick, read.ackSeq, read.players[19].slot, read.players[19].x, read.players[19].z], [9, 4, 19, 19.5, -19]);
});

test('another version, a cut message and an unknown type are refused', () => {
  const good = encodeClient({ type: 'ping', time: 1 });
  assert.throws(() => decodeClient(Uint8Array.from([99, ...good.slice(1)])), /version/);
  assert.throws(() => decodeClient(good.slice(0, 4)), /length/);
  assert.throws(() => decodeClient(Uint8Array.from([good[0], 200])), /unknown/);
});
