// Intent: the approved plan asks for prediction, reconciliation and interpolation: your own player moves at once
// and replays unseen input after a correction, and others are drawn between two received snapshots. Also the
// walking match's ask to keep the game's correction smoothing and one-ticket rule, show others 67 ms in the past, and
// make a connection worse on purpose with delay, jitter and held-up packets.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Interpolator, Predictor, RoomClient } from '../shared/netcode.ts';
import { decodeClient, encodeServer } from '../shared/protocol.ts';
import { faultyTransport } from '../shared/transport.ts';
import { Walker } from '../shared/walker.ts';
import type { Transport } from '../shared/transport.ts';
import { MAPS } from '../shared/maps.ts';
import '../tools/rapier.ts';
import { matchBounds } from '../shared/movement.ts';

const rest = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0, hop: 0, vy: 0, slide: 0, lean: 0, held: 0, dive: 0, vault: 0, recover: 0 };
const forward = { forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0 };

test('input moves the local player before the server answers', () => {
  const player = new Predictor('match', 30, matchBounds(MAPS[0]));
  // a cart stands on the middle of the field, so the player starts on the open ground beside it
  player.reconcile({ ...rest, z: 2 }, 0);
  player.predict(forward);
  assert.ok(player.state!.z < 2);
});

test('a correction replays only the input the server has not seen', () => {
  const player = new Predictor('match', 30, matchBounds(MAPS[0]));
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

test('another player in the hub is drawn between snapshots and held at the newest one', () => {
  const others = new Interpolator();
  others.push(1, { time: 1, x: 2, z: 4, yaw: 3, pitch: 0, stance: 0, hop: 0, slide: 0, lean: 0, dive: 0, vault: 0, recover: 0, vx: 0.5, vz: 0.25 });
  others.push(1, { time: 2, x: 2.5, z: 4.25, yaw: -3, pitch: 0.5, stance: 1, hop: 0.4, slide: 0.2, lean: 0.5, dive: 0.2, vault: 0, recover: 0, vx: 0.5, vz: 0.25 });
  const half = others.sample(1, 1.5)!;
  assert.deepEqual([half.x, half.z, half.pitch, half.hop, half.lean], [2.25, 4.125, 0.25, 0.2, 0.25]);
  assert.ok(Math.abs(Math.abs(half.yaw) - Math.PI) < 1e-9, 'turns the short way round');
  assert.equal(others.sample(1, 9)!.x, 2.5);
  // Further than anyone runs between two snapshots: placed there, not slid across the field.
  others.push(1, { time: 3, x: -21.7, z: 0, yaw: -3, pitch: 0, stance: 0, hop: 0, slide: 0, lean: 0, dive: 0, vault: 0, recover: 0, vx: 0, vz: 0 });
  assert.equal(others.sample(1, 2.5)!.x, -21.7);
});

// Intent: the ask for extrapolation, which the approved plan holds to 100 ms and never through cover.
test('in a match a player whose next snapshot is late moves on for a tenth of a second, then holds, and is eased back', () => {
  const others = new Interpolator(matchBounds(MAPS[0]));
  // Along the open ground at z 12, sprinting.
  others.push(1, { ...rest, time: 1, x: 0, z: 12, vx: 6, vz: 0 });
  const x = (time: number) => others.sample(1, time)!.x;
  assert.equal(x(1), 0);
  assert.ok(Math.abs(x(1.05) - 0.3) < 0.01, `${x(1.05)}`);
  assert.ok(Math.abs(x(1.1) - 0.6) < 0.01);
  assert.ok(Math.abs(x(1.4) - 0.6) < 0.01, 'held after a tenth of a second');
  // They had stopped at once.
  others.push(1, { ...rest, time: 1.5, x: 0, z: 12 });
  assert.ok(Math.abs(x(1.4) - 0.6) < 0.01, 'no jump when the next one comes');
  assert.ok(x(1.45) > 0.2 && x(1.45) < 0.4);
  assert.ok(Math.abs(x(1.9)) < 0.01);
});

// Intent: the server keeps each soldier's step so hits match the drawn legs of a moving soldier, and the match spec: a
// player moved on past a late snapshot is walked by the page, not slid along in their last step.
test('a player moved on past a late snapshot is left to the page to walk, and one who stood still keeps their step', () => {
  const step = new Walker().walk({ ...rest, z: 12, vx: 6, vz: 0 }, 1 / 60)!.step;
  const others = new Interpolator(matchBounds(MAPS[0]));
  others.push(1, { ...rest, time: 1, x: 0, z: 12, vx: 6, vz: 0, step });
  others.push(1, { ...rest, time: 1.1, x: 0.6, z: 12, vx: 6, vz: 0, step });
  others.push(2, { ...rest, time: 1.1, x: 3, z: 12, vx: 0, vz: 0, step });
  assert.equal(others.sample(1, 1.05)!.step?.feet[0].az, step.feet[0].az);
  assert.equal(others.sample(1, 1.15)!.step, undefined);
  assert.equal(others.sample(2, 1.15)!.step?.feet[0].az, step.feet[0].az);
});

test('a player drawn moving on stops at cover', () => {
  // Toward the tansu chest at (14.6, 0), which is 0.6 m deep along x.
  const others = new Interpolator(matchBounds(MAPS[0]));
  others.push(1, { ...rest, time: 1, x: 13.7, z: 0, vx: 6, vz: 0 });
  const { x } = others.sample(1, 1.1)!;
  assert.ok(x > 13.7 && x < 14.1, `drawn at ${x}`);
});

test('a shot is sent after the inputs before it, naming no later step than others are drawn at', () => {
  const { client, server, at, sent } = connected();
  server({ type: 'snapshot', tick: 60, ackSeq: 0, players: [{ slot: 0, ...rest }] });
  client.tick(forward);
  at(1000);
  client.fire(0, 0, 0);
  assert.deepEqual(sent.map((m) => m.type), ['input', 'shot']);
  const shot = sent[1] as Extract<(typeof sent)[number], { type: 'shot' }>;
  assert.ok(Math.abs(shot.viewTick - 66) < 0.05, `step ${shot.viewTick}`);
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
    link.onMessage(encodeServer({ type: 'welcome', slot: 0, team: 0, map: 0, tickHz: 60, snapshotHz: 60, inputHz, sendHz }));
    link.onMessage(encodeServer({ type: 'snapshot', tick: 1, ackSeq: 0, players: [{ slot: 0, ...rest }] }));
    for (let i = 0; i < 4; i++) client.tick(forward);
    assert.deepEqual(sent, expected);
  }
});

/** A match client fed by hand, on a clock the test moves. */
function connected() {
  let now = 0;
  const sent: ReturnType<typeof decodeClient>[] = [];
  const closed: number[] = [];
  let shut = 0;
  const link: Transport = { send: (bytes) => sent.push(decodeClient(bytes)), close: () => { shut++; }, onMessage: () => {}, onClose: () => {} };
  const client = new RoomClient(link, 'match', () => now);
  client.onClose = (code) => closed.push(code);
  const server = (message: Parameters<typeof encodeServer>[0]) => link.onMessage(encodeServer(message));
  server({ type: 'welcome', slot: 0, team: 0, map: 0, tickHz: 60, snapshotHz: 60, inputHz: 60, sendHz: 30 });
  return { client, link, server, sent, closed, shut: () => shut, at: (ms: number) => { now = ms; } };
}

test('a small correction is eased into what is drawn, and a long one is shown at once', () => {
  const player = new Predictor('match', 60, matchBounds(MAPS[0]));
  const out = { x: 0, z: 0, hop: 0 };
  player.reconcile(rest, 0);
  player.reconcile({ ...rest, x: 0.5, hop: 0.4 }, 0);
  player.drawn(1, 0, out);
  assert.equal(out.x, 0, 'nothing moves on the frame the correction arrives');
  assert.equal(out.hop, 0, 'height is eased with the same correction');
  player.drawn(1, 0.05, out);
  assert.ok(out.x > 0.3 && out.x < 0.5, `eased to ${out.x}`);
  assert.ok(out.hop > 0.2 && out.hop < 0.4, `height eased to ${out.hop}`);
  player.reconcile({ ...rest, x: 9 }, 0);
  player.drawn(1, 0, out);
  assert.equal(out.x, 9);
});

test('a player at rest sends nothing, and coming to rest leaves no input behind', () => {
  const { client, server, sent } = connected();
  server({ type: 'snapshot', tick: 1, ackSeq: 0, players: [{ slot: 0, ...rest }] });
  const still = { ...forward, forward: 0 };
  // The first input tells the server which way the player faces; the rest say nothing new.
  for (let i = 0; i < 20; i++) client.tick(still);
  assert.deepEqual(sent.map((m) => m.type === 'input' && m.inputs.map((input) => input.seq)), [[1]]);
});

test('a stalled line is not filled with more input than the server will take at once', () => {
  const { client, server, sent } = connected();
  server({ type: 'snapshot', tick: 1, ackSeq: 0, players: [{ slot: 0, ...rest }] });
  for (let i = 0; i < 200; i++) client.tick(forward);
  assert.equal(sent.length, 24, '48 inputs in pairs');
});

test('others are drawn 67 ms behind the newest snapshot, and time with nothing newer is counted', () => {
  const { client, server, at } = connected();
  for (let tick = 1; tick <= 12; tick++) {
    at((tick / 60) * 1000);
    server({ type: 'snapshot', tick, ackSeq: 0, players: [{ slot: 0, ...rest }, { slot: 1, ...rest, x: tick / 10 }] });
  }
  // Newest is step 12; four steps earlier the other player stood at 0.8.
  assert.ok(Math.abs(client.remote(1)!.x - 0.8) < 1e-6, `drawn at ${client.remote(1)!.x}`);
  client.frame(0.016, forward);
  assert.equal(client.staleMs, 0);
  at(400);
  client.frame(0.016, forward);
  assert.equal(client.staleMs, 16);
});

test('one ticket opens one connection: once closed, by either side, a client says so once and stays closed', () => {
  const lost = connected();
  lost.link.onClose(1006);
  lost.client.close();
  lost.client.frame(0.1, forward);
  assert.deepEqual([lost.closed, lost.sent.length], [[1006], 0]);
  const left = connected();
  left.client.close();
  left.link.onClose(1000);
  assert.deepEqual([left.closed, left.shut()], [[1000], 1]);
});

test('a server message that cannot be read, or claims input never sent, closes the connection', () => {
  const garbled = connected();
  garbled.link.onMessage(Uint8Array.of(1, 11));
  assert.deepEqual([garbled.closed, garbled.shut()], [[4002], 1]);
  const ahead = connected();
  ahead.server({ type: 'snapshot', tick: 1, ackSeq: 7, players: [{ slot: 0, ...rest }] });
  assert.deepEqual(ahead.closed, [4002]);
});

test('a worse line delays both ways, keeps the order and holds everything while it is stopped', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pass = (ms: number) => { for (let i = 0; i < ms; i++) { now++; t.mock.timers.tick(1); } };
  const up: number[] = [], down: number[] = [];
  const inner: Transport = { send: (bytes) => up.push(bytes[0]), close: () => {}, onMessage: () => {}, onClose: () => {} };
  const line = faultyTransport(inner, { lagMs: 80, holdMs: 200, holdEveryMs: 1000 });
  line.onMessage = (bytes) => down.push(bytes[0]);
  line.send(Uint8Array.of(1));
  inner.onMessage(Uint8Array.of(2));
  pass(39);
  assert.deepEqual([up, down], [[], []]);
  pass(1);
  assert.deepEqual([up, down], [[1], [2]]);
  // Due at 1,010 ms, inside the hold that lasts from 1,000 to 1,200.
  pass(930);
  line.send(Uint8Array.of(3));
  pass(100);
  line.send(Uint8Array.of(4));
  pass(129);
  assert.deepEqual(up, [1]);
  pass(1);
  assert.deepEqual(up, [1, 3, 4]);
});

test('a client closed as it is welcomed says nothing more', () => {
  const said: string[] = [];
  const link: Transport = { send: () => {}, close: () => {}, onMessage: () => {}, onClose: () => {} };
  const client = new RoomClient(link, 'match');
  client.onReady = () => client.close();
  client.onRoster = () => said.push('roster');
  client.onClose = () => said.push('closed');
  link.onMessage(encodeServer({ type: 'welcome', slot: 0, team: 255, map: 0, tickHz: 15, snapshotHz: 15, inputHz: 10, sendHz: 10 }));
  assert.deepEqual(said, ['closed']);
});

test('a long stall is made up only as far as the quarter second the server saves', () => {
  const { client, server, sent } = connected();
  server({ type: 'snapshot', tick: 1, ackSeq: 0, players: [{ slot: 0, ...rest }] });
  client.frame(3, forward);
  // A quarter second at 60 inputs a second is 15: seven full messages, and the fifteenth waits for its pair.
  assert.equal(sent.filter((m) => m.type === 'input').length, 7);
});
