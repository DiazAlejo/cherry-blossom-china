// Intent: the approved plan has a match room keep one second of each player's positions, at 60 steps a second
// from 30 messages a second carrying two inputs each, so hits can later be judged against what a shooter saw.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { History } from '../server/history.ts';
import { BUTTON, emptyMove, step } from '../shared/movement.ts';
import { decodeServer, encodeClient, PHASE } from '../shared/protocol.ts';
import '../tools/rapier.ts';
import { lobbyNamespace, roomContext } from './workers-stand-in.ts';

// Loaded after the stand-in is registered, and untyped because this file is typed for the Workers runtime.
const load = async (file: string) => import(`../server/${file}.ts`);
const { MatchRoom } = await load('match');

const at = (x: number, yaw = 0) => ({ x, z: -x, vx: 0, vz: 0, yaw, pitch: 0, stance: 0, hop: 0, vy: 0, slide: 0, lean: 0, held: 0, dive: 0, vault: 0, recover: 0 });

test('a position between two ticks is blended, turning the short way', () => {
  const history = new History(60);
  history.record(7, at(1, 3));
  history.record(8, at(3, -3));
  const half = history.at(7.5)!;
  assert.deepEqual([half.x, half.z], [2, -2]);
  assert.ok(Math.abs(Math.abs(half.yaw) - Math.PI) < 1e-9);
});

// Intent: the approved hits part, "Online, a dart hits what is drawn": the page blends aim, a climb and a move's timer
// between two updates, even across the start of a move (Interpolator.sample).
test('aim, a climb and a move are blended between two ticks as the page blends them', () => {
  const history = new History(60);
  history.record(7, { ...at(1), pitch: 0.2, climb: 1 });
  history.record(8, { ...at(1), pitch: 0.4, climb: 1.2, vault: 0.5 });
  const early = history.at(7.25)!, late = history.at(7.75)!;
  assert.deepEqual([early.pitch, late.pitch, early.climb, late.climb].map((v) => Math.round(v! * 1e6) / 1e6), [0.25, 0.35, 1.05, 1.15]);
  assert.deepEqual([early.vault, late.vault], [0.125, 0.375]);
  history.record(9, at(1));
  assert.equal(history.at(8.25)!.climb, 1.2);
  assert.equal(history.at(8.75)!.climb, undefined);
});

// Intent: the server keeps each soldier's step, and a shot is judged against the step its shooter saw, between two ticks
// as the page blends it. Nobody walks on the ladder, and a new point starts from rest.
test('a walk is kept tick by tick and blended between them, and stops on the ladder and at a new point', () => {
  const history = new History(60);
  let state = emptyMove();
  for (let tick = 0; tick < 40; tick++) {
    state = step(state, { seq: tick, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0 }, 1 / 60, { x: 100, z: 100 });
    history.record(tick, state);
  }
  const before = history.at(38)!.stride!, after = history.at(39)!.stride!, half = history.at(38.5)!.stride!;
  assert.ok(before.step.go && after.step.go, 'walking');
  const moved = after.step.feet[0].az - before.step.feet[0].az;
  assert.ok(Math.abs(moved) > 0.001, 'the left boot moves between the two ticks');
  assert.ok(Math.abs(half.step.feet[0].az - before.step.feet[0].az - moved / 2) < 1e-9);
  history.record(40, { ...state, climb: 0.5 });
  assert.equal(history.latest!.stride, undefined);
  history.clear();
  history.record(41, { ...state, vx: 0, vz: 0 });
  assert.equal(history.latest!.stride!.step.go, false);
});

test('a match room holds every step of the last second and nothing older', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const context = roomContext();
  const match = new MatchRoom(context.ctx, { LOBBY: lobbyNamespace([]).namespace });
  const listeners: Record<string, (event: { data: ArrayBuffer }) => void> = {};
  let rates: unknown;
  // What the first player's page was last told of the second player, and in the countdown.
  let told: { step?: { go: boolean }; hop: number } | undefined, countdown: typeof told;
  const room = 'match-history';
  const players = Array.from({ length: 6 }, (_, slot) => ({ room, playerId: `p${slot + 1}`, name: `p${slot + 1}`, team: slot % 2 }));
  let jumper: (typeof listeners)[string] | undefined;
  await match.open(room, players.map(p => p.playerId), 'tournament');
  for (const [i, player] of players.entries()) {
    assert.equal(await match.admit(player), true);
    match.join(player, {
      addEventListener: (name: string, listener: (typeof listeners)[string]) => {
        if (!i) listeners[name] = listener;
        if (i === 1 && name === 'message') jumper = listener;
      },
      send: (bytes: Uint8Array) => {
        const message = decodeServer(bytes);
        if (!i && message.type === 'welcome') rates = [message.tickHz, message.snapshotHz, message.inputHz, message.sendHz];
        if (!i && message.type === 'snapshot') told = message.players.find((p: { slot: number }) => p.slot === match.members.get('p2').slot);
      },
      close: () => {},
    });
  }
  assert.deepEqual(rates, [60, 60, 60, 30]);
  await context.settled();
  while (match.status().phase === PHASE.countdown) { t.mock.timers.tick(1); countdown ??= told; }
  assert.equal(match.status().phase, PHASE.live);
  const start = match.status().tick;

  // Down the end line, where no cover stands in the way from any starting place in this half.
  const walk = { forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0 };
  let seq = 0;
  for (let ms = 1; ms <= 2000; ms++) {
    if (ms % 33 === 0) {
      const bytes = encodeClient({ type: 'input', inputs: [{ ...walk, seq: ++seq }, { ...walk, seq: ++seq }] });
      listeners.message({ data: bytes.slice().buffer });
    }
    t.mock.timers.tick(1);
  }

  const now = match.status().tick;
  assert.ok(now - start >= 118 && now - start <= 121, `${now - start} steps in two seconds`);
  const { history } = match.members.get('p1');
  const zs = Array.from({ length: 61 }, (_, i) => history.at(now - 60 + i).z);
  assert.equal(zs.at(-1), match.status().players[0].z);
  // Walking forward without a pause, so two equal neighbours would mean a message was spent in a single step.
  assert.ok(zs.slice(1).every((z, i) => z < zs[i]), 'moved on every step');
  // Every page is told how each soldier stands, before the point too, so that it draws them as the room judges them.
  assert.equal(countdown?.step?.go, false);
  assert.equal(told?.step?.go, false, 'the second player, who has not moved');
  assert.equal(history.at(now - 61), null);
  assert.equal(history.at(now + 1), null);

  // A move that hits do not judge by the step is said without one, so that a page draws it as the room judges it.
  const jump = { forward: 0, right: 0, yaw: 0, pitch: 0, buttons: BUTTON.jump };
  jumper!({ data: encodeClient({ type: 'input', inputs: [{ ...jump, seq: 1 }, { ...jump, seq: 2 }] }).slice().buffer });
  for (let ms = 0; ms < 100; ms++) t.mock.timers.tick(1);
  assert.ok(told!.hop > 0, 'in the air');
  assert.equal(told!.step, undefined);
});
