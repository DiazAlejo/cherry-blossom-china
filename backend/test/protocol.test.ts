// Intent: the approved plan asks for versioned binary messages between browser and rooms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyMove, step } from '../shared/movement.ts';
import { decodeClient, decodeServer, encodeClient, encodeServer } from '../shared/protocol.ts';
import { newGait } from '../shared/gait.ts';
import { paced, Walker, type Paced } from '../shared/walker.ts';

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
  // 16 is the version before a snapshot carried each soldier's step.
  for (const old of [1, 7, 15, 16]) assert.throws(() => decodeClient(Uint8Array.from([old, ...good.slice(1)])), /version/);
  assert.throws(() => decodeClient(good.slice(0, 4)), /length/);
  assert.throws(() => decodeClient(Uint8Array.from([good[0], 200])), /unknown/);
});

// Intent: the server keeps each soldier's step and sends it, and the other pages draw them from it, so a leg must arrive
// where the server judges it: to the millimetre, its turn to within a degree and a half.
test('a walking soldier\'s step arrives in a snapshot, beside a player who has none, and a spoiled one is refused', () => {
  const walker = new Walker();
  let state = emptyMove(), walked;
  for (let i = 0; i < 40; i++) {
    state = step(state, { seq: i, forward: 127, right: 64, yaw: 0.6, pitch: 0, buttons: 0 }, 1 / 60, { x: 100, z: 100 });
    walked = walker.walk(state, 1 / 60)!.step;
  }
  const sent = encodeServer({ type: 'snapshot', tick: 40, ackSeq: 40, players: [{ slot: 2, ...state, step: walked }, { slot: 3, ...state }] });
  const read = decodeServer(sent);
  assert.ok(read.type === 'snapshot');
  const [first, second] = read.players, got = first.step!;
  assert.equal(second.step, undefined);
  assert.deepEqual([second.slot, second.x, got.go, got.flying], [3, first.x, true, false]);
  for (const [i, foot] of got.feet.entries()) {
    for (const key of ['ax', 'ay', 'az'] as const) assert.ok(Math.abs(foot[key] - walked!.feet[i][key]) <= 0.0005, `${key} of boot ${i}`);
    assert.ok(Math.abs(foot.aw - walked!.feet[i].aw) < 0.013, `turn of boot ${i}`);
  }
  assert.ok(Math.abs(got.height - walked!.height) <= 0.0005 && Math.abs(got.lean - walked!.lean) < 0.013);
  assert.ok(Math.abs(got.ph - (walked!.ph - Math.floor(walked!.ph))) <= 1 / 256);
  assert.ok(walked!.steps > 0);
  assert.equal(got.steps, walked!.steps);
  // The first player's flags follow their 53 bytes, which start after the 11 of the header, tick, answer and count.
  assert.throws(() => decodeServer(Uint8Array.from(sent, (byte, i) => (i === 64 ? 8 : byte))), /step/);
  assert.throws(() => decodeServer(sent.slice(0, -1)));
  assert.throws(() => decodeServer(Uint8Array.from([...sent, 0])), /length/);
});

// Intent: the server keeps each soldier's step and pages draw them from it, so what a page hears is the boots it draws, as it
// did when it walked them itself: one footfall each time the room's walk puts a boot down, and none for changing between the
// room's walk and the page's own.
test('a page hears the boots the room puts down, and nothing as it changes between its own walk and the room\'s', () => {
  const step = new Walker().walk({ ...emptyMove() }, 1 / 60)!.step;
  const drawn: Paced = { ...emptyMove(), y: 0, air: 0, crouch: 0, prone: 0, spd: 0, ph: 0, gait: newGait() };
  // The count the room says at each frame, or none where the page walks the soldier itself, who stands still.
  const heard = [254, 255, 0, 0, 255, null, 7, 8].map((steps) => {
    drawn.step = steps === null ? null : { ...step, steps };
    const before = drawn.gait.steps;
    paced(drawn, 1 / 60, true);
    // game/player/steps.js plays one when this changes.
    return drawn.gait.steps !== before;
  });
  assert.deepEqual(heard, [false, true, true, false, false, false, false, true]);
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
