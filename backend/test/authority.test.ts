// Intent: the approved plan says the server decides movement and the browser only sends intentions,
// so sending more input must not move a player faster.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Authority } from '../server/authority.ts';

const spawn = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0, hop: 0, vy: 0, slide: 0, lean: 0, held: 0, dive: 0, vault: 0, recover: 0 };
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

test('the two inputs of one message move the player over two ticks, not one', () => {
  const player = new Authority({ ...spawn }, 60, area, 2);
  // An idle half second first, so time is saved up as it is for any connected player.
  for (let tick = 0; tick < 30; tick++) player.advance(1 / 60);
  player.push(forward(1));
  player.push(forward(2));
  player.advance(1 / 60);
  assert.equal(player.ackSeq, 1);
  player.advance(1 / 60);
  assert.equal(player.ackSeq, 2);
});

test('input held up on the way is caught up, not left as lag', () => {
  const player = new Authority({ ...spawn }, 60, area, 2);
  for (let tick = 0; tick < 30; tick++) player.advance(1 / 60);
  for (let seq = 1; seq <= 6; seq++) player.push(forward(seq));
  player.advance(1 / 60);
  assert.equal(player.ackSeq, 4, 'all but one message is spent at once');
});
