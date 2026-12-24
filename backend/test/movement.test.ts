// Intent: the approved backend plan asks for server-authoritative movement that browser and server share,
// moving as the game's own player does (speeds copied from the game's game/player/movement.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, step, type Input, type MoveState } from '../shared/movement.ts';

const still: MoveState = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0 };
const press = (over: Partial<Input>): Input => ({ seq: 1, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0, ...over });
const room = { x: 1000, z: 1000 };

function after(seconds: number, input: Input, dt = 1 / 30) {
  let state = still;
  for (let i = 0; i < Math.round(seconds / dt); i++) state = step(state, input, dt, room);
  return state;
}
const speed = (s: MoveState) => Math.hypot(s.vx, s.vz);

for (const [name, buttons, expected] of [['walking', 0, 3.9], ['sprinting', BUTTON.sprint, 6.1], ['crouching', BUTTON.crouch, 2.1], ['prone', BUTTON.prone, 1.05]] as const) {
  test(`${name} settles at the game's speed`, () => {
    assert.ok(Math.abs(speed(after(3, press({ buttons }))) - expected) < 0.01);
  });
}

test('sprinting from a crouch stands the player up, as in the game', () => {
  const state = after(3, press({ buttons: BUTTON.sprint | BUTTON.crouch }));
  assert.equal(state.stance, 0);
  assert.ok(Math.abs(speed(state) - 6.1) < 0.01);
});

test('facing zero, forward goes toward negative z as the game camera does', () => {
  const state = after(1, press({}));
  assert.ok(state.z < -3 && Math.abs(state.x) < 1e-9);
});

test('a diagonal or oversized move is no faster than walking', () => {
  assert.ok(speed(after(3, press({ forward: 127, right: 127 }))) < 3.91);
});

test('a hub input step lands where six match steps do', () => {
  assert.ok(Math.abs(after(2, press({}), 0.1).z - after(2, press({}), 1 / 60).z) < 1e-9);
});

test('nobody leaves the walkable area', () => {
  let state = still;
  for (let i = 0; i < 90; i++) state = step(state, press({}), 1 / 30, { x: 2, z: 2 });
  assert.equal(state.z, -2);
});
