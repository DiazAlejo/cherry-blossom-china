// Intent: the approved plan has a match room keep one second of each player's positions, at 60 steps a second
// from 30 messages a second carrying two inputs each, so hits can later be judged against what a shooter saw.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { History } from '../server/history.ts';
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

// Intent: the approved hits part, "Online, a dart hits what is drawn": the page blends aim and climb between two updates.
// A vault's timer jumps up from nothing when it begins, and halfway up it is the middle of a vault nobody was in.
test('aim and a climb are blended between two ticks, and a move begun between them starts whole', () => {
  const history = new History(60);
  history.record(7, { ...at(1), pitch: 0.2, climb: 1 });
  history.record(8, { ...at(1), pitch: 0.4, climb: 1.2, vault: 0.5 });
  const early = history.at(7.25)!, late = history.at(7.75)!;
  assert.deepEqual([early.pitch, late.pitch, early.climb, late.climb].map((v) => Math.round(v! * 1e6) / 1e6), [0.25, 0.35, 1.05, 1.15]);
  assert.deepEqual([early.vault, late.vault], [0, 0.5]);
  history.record(9, at(1));
  assert.equal(history.at(8.25)!.climb, 1.2);
  assert.equal(history.at(8.75)!.climb, undefined);
});

test('a match room holds every step of the last second and nothing older', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const context = roomContext();
  const match = new MatchRoom(context.ctx, { LOBBY: lobbyNamespace([]).namespace });
  const listeners: Record<string, (event: { data: ArrayBuffer }) => void> = {};
  let rates: unknown;
  const room = 'match-history';
  const players = Array.from({ length: 6 }, (_, slot) => ({ room, playerId: `p${slot + 1}`, name: `p${slot + 1}`, team: slot % 2 }));
  await match.open(room, players.map(p => p.playerId), 'tournament');
  for (const [i, player] of players.entries()) {
    assert.equal(await match.admit(player), true);
    match.join(player, {
      addEventListener: (name: string, listener: (typeof listeners)[string]) => { if (!i) listeners[name] = listener; },
      send: (bytes: Uint8Array) => {
        const message = decodeServer(bytes);
        if (!i && message.type === 'welcome') rates = [message.tickHz, message.snapshotHz, message.inputHz, message.sendHz];
      },
      close: () => {},
    });
  }
  assert.deepEqual(rates, [60, 60, 60, 30]);
  await context.settled();
  while (match.status().phase === PHASE.countdown) t.mock.timers.tick(1);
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
  assert.equal(history.at(now - 61), null);
  assert.equal(history.at(now + 1), null);
});
