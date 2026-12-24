// Intent: the approved plan says the server decides movement and the browser only sends intentions,
// so sending more input must not move a player faster.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Authority } from '../server/authority.ts';

const spawn = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0 };
const forward = (seq: number) => ({ seq, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0 });
const area = { x: 1000, z: 1000 };

test('ten seconds of input sent at once buys no more than one second of movement in one second', () => {
  const player = new Authority({ ...spawn }, 30, area);
  for (let seq = 1; seq <= 300; seq++) player.push(forward(seq));
  for (let tick = 0; tick < 30; tick++) player.advance(1 / 30);
  // Walking is 3.9 m/s, so one second cannot cover more than 3.9 m.
  assert.ok(player.state.z < 0 && player.state.z > -3.9, `moved ${player.state.z}`);
  assert.equal(player.ackSeq, 300, 'dropped inputs are acknowledged so the client stops replaying them');
});

test('an input already received is not applied again', () => {
  const player = new Authority({ ...spawn }, 30, area);
  player.push(forward(1));
  player.advance(1 / 30);
  const once = player.state.z;
  player.push(forward(1));
  player.advance(1 / 30);
  assert.equal(player.state.z, once);
});
