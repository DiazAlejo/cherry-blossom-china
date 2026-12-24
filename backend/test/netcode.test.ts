// Intent: the approved plan asks for prediction, reconciliation and interpolation: your own player moves at once
// and replays unseen input after a correction, and others are drawn between two received snapshots.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Interpolator, Predictor, RoomClient } from '../shared/netcode.ts';
import { decodeClient, encodeServer } from '../shared/protocol.ts';
import type { Transport } from '../shared/transport.ts';

const rest = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0 };
const forward = { forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0 };

test('input moves the local player before the server answers', () => {
  const player = new Predictor('match', 30);
  player.reconcile(rest, 0);
  player.predict(forward);
  assert.ok(player.state!.z < 0);
});

test('a correction replays only the input the server has not seen', () => {
  const player = new Predictor('match', 30);
  player.reconcile(rest, 0);
  for (let i = 0; i < 10; i++) player.predict(forward);
  // The server disagrees about x and has applied everything: take its word entirely.
  player.reconcile({ ...rest, x: 5, z: -1 }, 10);
  assert.deepEqual([player.state!.x, player.state!.z], [5, -1]);
  assert.ok(player.lastCorrection > 4);
  // With one input still unseen, that one is applied on top of the server's position.
  player.predict(forward);
  player.reconcile({ ...rest, x: 5, z: -1 }, 10);
  assert.ok(player.state!.x === 5 && player.state!.z < -1);
  assert.equal(player.lastCorrection, 0);
});

test('another player is drawn between snapshots and held at the newest one', () => {
  const others = new Interpolator();
  others.push(1, { time: 1, x: 0, z: 0, yaw: 3 });
  others.push(1, { time: 2, x: 10, z: 4, yaw: -3 });
  const half = others.sample(1, 1.5)!;
  assert.deepEqual([half.x, half.z], [5, 2]);
  assert.ok(Math.abs(Math.abs(half.yaw) - Math.PI) < 1e-9, 'turns the short way round');
  assert.equal(others.sample(1, 9)!.x, 10);
});

test('a match sends two inputs in each message, and the hub one', () => {
  for (const [inputHz, sendHz, expected] of [[60, 30, [[1, 2], [3, 4]]], [10, 10, [[1], [2], [3], [4]]]] as const) {
    const sent: number[][] = [];
    const link: Transport = {
      send: (bytes) => {
        const message = decodeClient(bytes);
        if (message.type === 'input') sent.push(message.inputs.map((i) => i.seq));
      },
      close: () => {}, onMessage: () => {}, onClose: () => {},
    };
    const client = new RoomClient(link, 'match');
    link.onMessage(encodeServer({ type: 'welcome', slot: 0, team: 0, tickHz: 60, snapshotHz: 60, inputHz, sendHz }));
    link.onMessage(encodeServer({ type: 'snapshot', tick: 1, ackSeq: 0, players: [{ slot: 0, ...rest }] }));
    for (let i = 0; i < 4; i++) client.tick(forward);
    assert.deepEqual(sent, expected);
  }
});
