// Intent: the approved plan asks for prediction, reconciliation and interpolation: your own player moves at once
// and replays unseen input after a correction, and others are drawn between two received snapshots.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Interpolator, Predictor } from '../shared/netcode.ts';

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
