// Intent: the approved backend plan asks for server-authoritative movement that browser and server share,
// moving as the game's own player does (both read their speeds from shared/config.ts), including
// jump, slide, kneel, lean, cover, dive and vault. The hub's walk is plainer and meets
// the hub page's own walls and floors: "the server using the real hub shape".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HUB_CAPACITY, MOVE } from '../shared/config.ts';
import { HUB_BOUNDS, hubSpawn } from '../shared/hub.ts';
import { MAPS } from '../shared/maps.ts';
import { BUTTON, emptyMove, matchBounds, step, type Input, type MoveState } from '../shared/movement.ts';
import { vaultAhead } from '../shared/physics.ts';
import '../tools/rapier.ts';

const still: MoveState = { ...emptyMove(), x: -20, z: 16 };
const press = (over: Partial<Input>): Input => ({ seq: 1, forward: 127, right: 0, yaw: -Math.PI / 2, pitch: 0, buttons: 0, ...over });
const field = matchBounds(MAPS[0]);

function after(seconds: number, input: Input, dt = 1 / 30, kind: 'match' | 'hub' = 'match', start = still) {
  let state = start;
  for (let i = 0; i < Math.round(seconds / dt); i++) state = step(state, input, dt, kind === 'hub' ? HUB_BOUNDS : field, undefined, kind);
  return state;
}
/** Whether a player standing here touches no cover. */
const clear = (at: { x: number; z: number }) => field.ground.topAt(at.x, at.z) === 0;
const speed = (s: MoveState) => Math.hypot(s.vx, s.vz);

for (const [name, buttons, expected] of [['walking', 0, 3.9], ['sprinting', BUTTON.sprint, 6.1], ['crouching', BUTTON.crouch, 2.1], ['kneeling', BUTTON.kneel, 2.1], ['prone', BUTTON.prone, 1.05]] as const) {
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
  const state = after(1, press({ yaw: 0 }), 1 / 30, 'match', { ...emptyMove(), x: -8, z: 16 });
  assert.ok(state.z < 13 && Math.abs(state.x + 8) < 1e-6);
});

test('a diagonal or oversized move is no faster than walking', () => {
  assert.ok(speed(after(3, press({ forward: 127, right: 127 }))) < 3.91);
});

test('a hub input step lands where six hub steps of a sixtieth do', () => {
  const start = emptyMove();
  assert.ok(Math.abs(after(2, press({ yaw: 0 }), 0.1, 'hub', start).z - after(2, press({ yaw: 0 }), 1 / 60, 'hub', start).z) < 1e-5); // each input's result is rounded to 32 bits, six times as often on one side
});

test('nobody leaves the walkable area', () => {
  let state = emptyMove();
  for (let i = 0; i < 90; i++) state = step(state, press({ yaw: 0 }), 1 / 30, { x: 2, z: 2 }, undefined, 'hub');
  assert.equal(state.z, -2);
});

test('match acceleration uses the game pace of 22', () => {
  const one = step(still, press({}), 1 / 60, field, undefined, 'match');
  const want = 3.9 * (1 - Math.exp(-22 / 60));
  assert.ok(Math.abs(speed(one) - want) < 1e-6, `speed ${speed(one)} is not ${want}`);
});

test('a jump rises about half a metre, as the game does', () => {
  let state = still;
  state = step(state, press({ forward: 0, buttons: BUTTON.jump }), 1 / 60, field, undefined, 'match');
  assert.ok(Math.abs(state.vy - (MOVE.jump - 9.81 / 60)) < 1e-6, `take-off vy ${state.vy}`);
  let peak = 0;
  for (let i = 0; i < 40; i++) {
    state = step(state, press({ forward: 0 }), 1 / 60, field, undefined, 'match');
    peak = Math.max(peak, state.hop);
  }
  const want = MOVE.jump * MOVE.jump / (2 * 9.81);
  assert.ok(Math.abs(peak - want) < 0.03, `peak hop ${peak} is not about ${want}`);
  assert.equal(state.hop, 0);
});

test('a sprinting crouch starts a slide', () => {
  let state = after(1, press({ buttons: BUTTON.sprint }));
  assert.ok(speed(state) > 5);
  state = step(state, press({ buttons: BUTTON.sprint | BUTTON.crouch }), 1 / 60, field, undefined, 'match');
  assert.ok(state.slide > 0.7);
  assert.equal(state.stance, 1);
  assert.ok(speed(state) > 7);
});

test('kneeling sets the kneel stance, as the game does', () => {
  assert.equal(after(1, press({ forward: 0, buttons: BUTTON.kneel })).stance, 3);
});

test('lean follows the lean keys and drops while sprinting', () => {
  const leaned = after(1, press({ forward: 0, buttons: BUTTON.leanRight }));
  assert.ok(leaned.lean > 0.9);
  const sprintLean = after(1, press({ buttons: BUTTON.sprint | BUTTON.leanRight }));
  assert.ok(Math.abs(sprintLean.lean) < 0.05);
});

test('a match player is pushed out of the planter and cannot stand inside it', () => {
  let state = { ...emptyMove(), x: 5.12, z: -15 };
  for (let i = 0; i < 90; i++) state = step(state, press({ yaw: Math.PI }), 1 / 30, field, undefined, 'match');
  // two thin flats cross at 45 degrees to this walk, so the notch stops a 0.32 m walker about half a metre short of the middle
  assert.ok(state.z > -15 && state.z < -12.2 && Math.hypot(state.x - 5.12, state.z + 12.2) > 0.45, `still at ${state.x}, ${state.z}`);
  assert.equal(clear({ x: 5.12, z: -12.2 }), false);
});

test('a match player cannot walk through a chest, the dragon, or past the field net', () => {
  let chest = { ...emptyMove(), x: 14.6, z: 3 };
  for (let i = 0; i < 90; i++) chest = step(chest, press({ yaw: 0 }), 1 / 30, field, undefined, 'match');
  assert.ok(chest.z > 0.9, `walked into the chest at z ${chest.z}`);
  let dragon = { ...emptyMove(), x: -1, z: -8 };
  for (let i = 0; i < 90; i++) dragon = step(dragon, press({ yaw: 0 }), 1 / 30, field, undefined, 'match');
  assert.ok(dragon.z > -9, `walked into the dragon at z ${dragon.z}`);
  let net = { ...emptyMove(), x: -18.5, z: -14 };
  for (let i = 0; i < 90; i++) net = step(net, press({ yaw: 0 }), 1 / 30, field, undefined, 'match');
  assert.equal(net.z, Math.fround(-field.z));
});

test('a sprinting prone throws the player about 2.5 m into prone, then a short recovery', () => {
  let state = after(1, press({ buttons: BUTTON.sprint }));
  assert.ok(speed(state) > 5);
  const from = { x: state.x, z: state.z };
  state = step(state, press({ buttons: BUTTON.sprint | BUTTON.prone }), 1 / 60, field, undefined, 'match');
  assert.ok(state.dive > 0.4, `dive ${state.dive}`);
  assert.equal(state.stance, 2);
  for (let i = 0; i < 40 && state.dive > 0; i++) state = step(state, press({ buttons: BUTTON.sprint | BUTTON.prone }), 1 / 60, field, undefined, 'match');
  const travelled = Math.hypot(state.x - from.x, state.z - from.z);
  assert.ok(Math.abs(travelled - MOVE.dive) < 0.35, `dove ${travelled} m`);
  assert.equal(state.stance, 2);
  assert.equal(state.dive, 0);
  assert.ok(state.recover > 0.2, `recovery ${state.recover}`);
  assert.ok(clear(state));
});

test('pressing prone while walking still drops in place', () => {
  let state = after(1, press({}));
  const from = { x: state.x, z: state.z };
  state = step(state, press({ buttons: BUTTON.prone }), 1 / 60, field, undefined, 'match');
  assert.equal(state.dive, 0);
  assert.equal(state.stance, 2);
  assert.ok(Math.hypot(state.x - from.x, state.z - from.z) < 0.2);
});

test('a dive, its recovery and a vault last the same steps when replayed from a snapshot’s 32-bit timers', () => {
  const rounded = (s: MoveState): MoveState => ({ ...s, dive: Math.fround(s.dive), vault: Math.fround(s.vault), recover: Math.fround(s.recover) });
  for (const [timer, start, steps] of [['dive', { dive: MOVE.diveTime }, 27], ['recover', { recover: MOVE.recover }, 21], ['vault', { vault: MOVE.vault }, 30]] as const) {
    for (const through of [(s: MoveState) => s, rounded]) {
      let state: MoveState = through({ ...still, ...start }), taken = 0;
      for (; state[timer] > 0 && taken < 60; taken++) state = through(step(state, press({ forward: 0 }), 1 / 60, field, undefined, 'match'));
      assert.equal(taken, steps, `${timer} ${through === rounded ? 'from a snapshot' : 'on the server'}`);
    }
  }
});

test('a jump into the log vaults over it and lands clear', () => {
  let state = { ...emptyMove(), x: 7.34, z: -5.2, yaw: Math.PI };
  const over = vaultAhead(field.ground, field, state.x, state.z, 0, 1);
  assert.ok(over, 'the log is vaultable from the south');
  state = step(state, press({ yaw: Math.PI, buttons: BUTTON.jump }), 1 / 60, field, undefined, 'match');
  assert.ok(state.vault > 0.4, `vault ${state.vault}`);
  let peak = 0;
  for (let i = 0; i < 40 && (state.vault > 0 || i < 2); i++) {
    state = step(state, press({ yaw: Math.PI, forward: 127 }), 1 / 60, field, undefined, 'match');
    peak = Math.max(peak, state.hop);
  }
  assert.ok(peak > 1.1, `vault hop ${peak}`);
  assert.ok(state.z > -4.22, `landed at z ${state.z}, still short of the log`);
  assert.equal(state.vault, 0);
  assert.ok(clear(state));
});

test('a standing jump on open ground still jumps, and bamboo is not vaulted', () => {
  let jump = still;
  jump = step(jump, press({ forward: 0, buttons: BUTTON.jump }), 1 / 60, field, undefined, 'match');
  assert.equal(jump.vault, 0);
  assert.ok(jump.vy > 2);
  const bamboo = vaultAhead(field.ground, field, 17.2, 1.04, 1, 0);
  assert.equal(bamboo, null);
});

test('hub walking does not jump, slide or meet match cover', () => {
  let state = emptyMove();
  for (let i = 0; i < 30; i++) state = step(state, press({ yaw: 0, buttons: BUTTON.jump | BUTTON.crouch }), 1 / 30, HUB_BOUNDS, undefined, 'hub');
  assert.equal(state.hop, 0.5); // the temple's floor
  assert.equal(state.slide, 0);
  assert.ok(state.z < -1, `hub player stayed at ${state.z}`);
  assert.ok(Math.abs(state.x) < 1e-9);
});

const inHub = (x: number, z: number, hop: number, yaw: number, seconds: number, buttons = 0) => {
  let state: MoveState = { ...emptyMove(), x, z, hop };
  for (let i = 0; i < seconds * 10; i++) state = step(state, press({ yaw, buttons }), 0.1, HUB_BOUNDS, undefined, 'hub');
  return state;
};

test('the hub lets a runner through the red gate up to the net, and stops one at the west wall and a temple post', () => {
  // Intent: the red door takes you "to the area where the playing field is", with "a net to keep you out". The net stands at z -27.4, 0.15 m to each face.
  assert.ok(Math.abs(inHub(0, -12, 0, 0, 4, BUTTON.sprint).z - -26.91) < 1e-3);
  // A walker is 0.34 m from middle to side. The south-west corner's wall runs along x -34.1 and is 0.25 m to each face.
  assert.ok(Math.abs(inHub(-28, 18.5, 0, Math.PI / 2, 4, BUTTON.sprint).x - -33.51) < 1e-3);
  // Straight at the middle of the post at (2.3, 2.3), 0.34 m round.
  assert.ok(Math.abs(inHub(2.3, 4.5, 0.5, 0, 2).z - 2.98) < 1e-3);
});

test('a runner gets all the way around the field, and the net keeps them off it on every side', () => {
  // Intent: "we should be able to walk around the field but there should be a net to keep you out".
  const run = (x: number, z: number, yaw: number, seconds: number) => inHub(x, z, 0, yaw, seconds, BUTTON.sprint);
  // From the red gate: west, north, east and south, each leg from where the last one ended, up to the wall that turns it. A runner is 0.34 m from middle to side and a wall 0.25 m.
  const legs: [yaw: number, axis: 'x' | 'z', wall: number][] = [[Math.PI / 2, 'x', -24.41], [0, 'z', -52.41], [-Math.PI / 2, 'x', 24.41], [Math.PI, 'z', -18.19]];
  let at = { x: 0, z: -22 };
  for (const [yaw, axis, wall] of legs) {
    at = run(at.x, at.z, yaw, 10);
    assert.ok(Math.abs(at[axis] - wall) < 1e-3, `the leg to ${axis} ${wall} ended at ${at.x}, ${at.z}`);
  }
  assert.ok(run(at.x, -22, Math.PI / 2, 10).x < -24.4, 'the last leg, back past the red gate, was blocked');
  // Straight at the net every metre along each side, the opening at mid-court included.
  for (let x = -19; x <= 19; x++) {
    assert.ok(run(x, -24, 0, 2).z > -27, `through the south net at x ${x}`);
    assert.ok(run(x, -51, Math.PI, 2).z < -48.4, `through the north net at x ${x}`);
  }
  for (let z = -47; z <= -28; z++) {
    assert.ok(run(-23, z, -Math.PI / 2, 2).x < -20.4, `through the west net at z ${z}`);
    assert.ok(run(23, z, Math.PI / 2, 2).x > 20.4, `through the east net at z ${z}`);
  }
});

test('the hub lifts a walker up the temple steps and sets them down on the other side', () => {
  assert.equal(inHub(0, 10, 0, 0, 1.5).hop, 0.5);
  assert.equal(inHub(0, 0, 0.5, 0, 3).hop, 0);
});

test('every place in a hub arrives on the temple floor, clear of the posts and of each other', () => {
  const spots = Array.from({ length: HUB_CAPACITY }, (_, slot) => hubSpawn(slot));
  for (const [i, spot] of spots.entries()) {
    assert.ok(Math.abs(spot.x) < 7.1 && Math.abs(spot.z) < 7.1 && spot.y === 0.5, `place ${i}`);
    // Half a metre each way is open, so nobody arrives inside a post or a wall.
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const at = { x: spot.x, z: spot.z };
      HUB_BOUNDS.ground.walk(at, dx, dz, spot.y);
      assert.ok(Math.hypot(at.x - spot.x - dx, at.z - spot.z - dz) < 1e-3, `place ${i} is against something`);
    }
    for (const other of spots.slice(0, i)) assert.ok(Math.hypot(other.x - spot.x, other.z - spot.z) > 1, `place ${i} is on another`);
  }
});
