// Intent: the backend's "done when": run locally, 6 players move together in a match room at 60 Hz and 20 in a
// hub room at 15 Hz, a bad or expired ticket is refused and an empty room stops its loop. Guest limits come from
// the accounts decision (guests may use everything except the store), reconnecting and restarts from the approved plan. Darts
// tagging for everyone in a live match come from the ask that match rooms decide dart hits. The round audit requires
// that a tagged player stays in place even if sending input.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import { RoomClient } from '../shared/netcode.ts';
import { decodeServer, encodeClient, PHASE, PROTOCOL_VERSION } from '../shared/protocol.ts';
import { connectWebSocket } from '../shared/transport.ts';
import { call, deviceKey, joinHub, joinMatch, signIn, signInAsGuest, socketUrl, type Player } from '../tools/client.ts';
import { startBot as connectBot, summarize, type Bot } from '../tools/sim.ts';
import type { RoomStatus } from '../shared/status.ts';
import { startServer, upgradeStatus } from './server.ts';

let server: Awaited<ReturnType<typeof startServer>>;
const gameSite = 'https://game.example';
before(async () => { server = await startServer({ ALLOWED_ORIGINS: gameSite }); });
after(async () => { await server.stop(); });

// Stopped even when a test fails, or its sockets and timers would keep the run alive.
const running: Bot[] = [];
afterEach(() => { running.splice(0).forEach((bot) => bot.stop()); });
const startBot = async (...args: Parameters<typeof connectBot>) => {
  const bot = await connectBot(...args);
  running.push(bot);
  return bot;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let named = 0;
// Sign-ins are limited by address, so each test player has their own, as players at different homes do.
const account = () => signIn(server.url, `player-${++named}`, server.key, { 'CF-Connecting-IP': `10.0.${named >> 8}.${named & 255}` });
const accounts = (n: number) => Promise.all(Array.from({ length: n }, account));
const ticketUrl = (ticket: string) => `${server.url}/ws?ticket=${encodeURIComponent(ticket)}`;
const status = async (kind: 'hub' | 'match', room: string) =>
  (await (await fetch(`${server.url}/api/dev/rooms/${kind}/${room}`, { headers: { 'X-Dev-Key': server.key } })).json()) as RoomStatus;

async function until(check: () => boolean | Promise<boolean>, ms: number, what: string) {
  for (const deadline = Date.now() + ms; Date.now() < deadline; await wait(100)) if (await check()) return;
  assert.fail(`timed out waiting for ${what}`);
}

async function connect(ticket: string) {
  const transport = await connectWebSocket(socketUrl(server.url, ticket));
  const closed = new Promise<number>((resolve) => { transport.onClose = resolve; });
  return { transport, closed };
}

async function assertStops(kind: 'hub' | 'match', room: string) {
  await until(async () => !(await status(kind, room)).running, 3000, 'the loop to stop');
  const first = (await status(kind, room)).tick;
  await wait(500);
  assert.equal((await status(kind, room)).tick, first);
}

// First in the file: matches take the fields in turn, and this walk to a clear lane is the first field's.
describe('darts', () => {
  /** A player who runs to wherever it is told and stands there. */
  async function soldier(player: Player) {
    const { ticket } = await joinMatch(server.url, player);
    const { transport } = await connect(ticket);
    const client = new RoomClient(transport, 'match');
    const me = { client, goal: null as [number, number] | null, path: [] as [number, number][], hits: [] as number[][], shots: [] as number[] };
    client.onHit = (hit) => me.hits.push([hit.by, hit.slot]);
    client.onFired = (shot) => me.shots.push(shot.slot);
    let last = performance.now();
    let owed = 0;
    const timer = setInterval(() => {
      const now = performance.now();
      owed += ((now - last) / 1000) * client.inputHz;
      last = now;
      for (; owed >= 1; owed--) {
        const at = client.predictor?.state;
        if (!at) continue;
        if (me.goal && me.path.length && Math.hypot(me.goal[0] - at.x, me.goal[1] - at.z) < 0.3) me.goal = me.path.shift()!;
        const [dx, dz] = me.goal ? [me.goal[0] - at.x, me.goal[1] - at.z] : [0, 0];
        const away = Math.hypot(dx, dz);
        client.tick({ forward: away > 0.2 ? Math.min(127, 40 * away) : 0, right: 0, yaw: away > 0.2 ? Math.atan2(-dx, -dz) : 0, pitch: 0, buttons: away > 3 ? 1 : 0 });
      }
    }, 5);
    running.push({ stop: () => { clearInterval(timer); client.close(); } } as Bot);
    return me;
  }

  test('in a live match a dart at an enemy tags them for all six players', async () => {
    const players = await accounts(6);
    const soldiers = await Promise.all(players.map(soldier));
    await until(() => soldiers.every((s) => s.client.predictor?.state), 3000, 'every player to be placed');
    const shooter = soldiers.find((s) => s.client.team === 0)!;
    const target = soldiers.find((s) => s.client.team === 1)!;
    assert.equal(shooter.client.map, 0);
    // Both run to a lane between the two carts and the casks that no piece crosses at any height, going round the cover on the way.
    shooter.goal = [-15.5, 1.5]; shooter.path = [[-6, 1]];
    target.goal = [15.5, 1.5]; target.path = [[6, 1], [3, 1]];
    const arrived = (s: typeof shooter) => !s.path.length && Math.hypot(s.client.predictor!.state!.x - s.goal![0], s.client.predictor!.state!.z - s.goal![1]) < 0.3;
    await until(() => arrived(shooter) && arrived(target) && shooter.client.phase === PHASE.live, 15_000, 'both to be in place in a live match');
    await wait(500);
    // At the chest, 0.35 m below the eye. A soldier holds their head ahead of their feet, so darts level with the eye mostly pass behind it.
    const aim = () => {
      const from = shooter.client.predictor!.state!;
      const to = shooter.client.remote(target.client.slot)!;
      const x = from.x - to.x, z = from.z - to.z;
      shooter.client.fire(0, Math.atan2(x, z), -Math.atan2(0.35, Math.hypot(x, z)), 1);
    };
    let tries = 0;
    await until(() => {
      if (soldiers.every((s) => s.hits.length === 1)) return true;
      if (tries++ < 40) aim();
      return false;
    }, 12_000, 'all six to hear of the hit');
    assert.deepEqual(soldiers[0].hits, [[shooter.client.slot, target.client.slot]]);
    assert.ok(target.client.out.has(target.client.slot));
    // A fresh ticket restores the tag, even for a client that sends movement and a shot while it is out.
    const player = soldiers.indexOf(target);
    const { room, ticket } = await joinMatch(server.url, players[player]);
    const link = await connect(ticket);
    const slot = target.client.slot;
    let ack = 0;
    let out = false;
    let fired = false;
    link.transport.onMessage = (bytes) => {
      const m = decodeServer(bytes);
      if (m.type === 'snapshot') ack = m.ackSeq;
      if (m.type === 'hit' && m.slot === slot) out = true;
    };
    shooter.client.onFired = (m) => { if (m.slot === slot) fired = true; };
    try {
      const locate = async () => (await status('match', room)).players.find((m) => m.slot === slot)!;
      await until(() => out, 3000, 'the rejoined client to be told it is still out');
      const before = await locate();
      const input = { seq: 1, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 17 };
      link.transport.send(encodeClient({ type: 'input', inputs: [input, { ...input, seq: 2 }] }));
      const viewTick = (await status('match', room)).tick;
      link.transport.send(encodeClient({ type: 'shot', blaster: 0, yaw: 0, pitch: 0, viewTick }));
      await until(() => ack === 2, 3000, 'discarded movement inputs to be acknowledged');
      assert.deepEqual(await locate(), before, 'a tagged player stays in place');
      assert.equal(fired, false, 'a tagged player fires nothing');
    } finally { link.transport.close(); }
  });
});

describe('rooms', () => {
  async function play(kind: 'match' | 'hub', count: number) {
    const players = await accounts(count);
    const bots = await Promise.all(players.map((p, i) => startBot(server.url, kind, p, i)));
    await wait(5000);
    return Object.assign(bots, { players });
  }

  // Intent: the six-player CI gate measures the room's 60 Hz simulation, not WebSocket arrival timing.
  test('six players move together in one match room at 60 Hz, and it stops when they leave', async (t) => {
    const players = await accounts(6);
    const bots = await Promise.all(players.map((p, i) => startBot(server.url, 'match', p, i)));
    await until(() => bots.every((b) => b.client.phase === PHASE.live), 12_000, 'the countdown to finish');
    const room = bots[0].room;
    const first = await status('match', room);
    for (const bot of bots) {
      bot.arrivals.length = bot.ticks.length = bot.inputSends.length = bot.corrections.length = 0;
      bot.seenAt.clear();
    }
    await wait(5000);
    const last = await status('match', room);
    const seen = summarize(bots);
    const elapsedMs = last.sampledAt - first.sampledAt;
    const ticks = last.tick - first.tick;
    const serverHz = ticks * 1000 / elapsedMs;
    const pacing = JSON.stringify({ serverHz, ticks, elapsedMs, droppedMs: last.droppedMs - first.droppedMs,
      clientStepHz: seen.stepHz, snapshotHz: seen.snapshotHz, gapMs: seen.gapMs });
    t.diagnostic(pacing);
    assert.equal(seen.rooms.length, 1);
    assert.equal(seen.othersSeenMoving, 5);
    assert.ok(serverHz > 57 && serverHz < 63, pacing);
    // A late timer makes up several steps and sends only the newest, so a busy computer delivers slightly fewer.
    assert.ok(seen.snapshotHz.lowest > 50 && seen.snapshotHz.highest < 63, JSON.stringify(seen.snapshotHz));
    assert.ok(seen.inputMessagesHz.lowest > 28 && seen.inputMessagesHz.highest < 32, JSON.stringify(seen.inputMessagesHz));
    assert.deepEqual(seen.inputsPerMessage, [2]);
    assert.ok(seen.othersMovedInUpdates > 0.8, `others moved in ${seen.othersMovedInUpdates} of updates`);
    assert.ok(seen.correctionMetres.p95 < 0.05, 'prediction agrees with the server');
    assert.deepEqual(bots.map((b) => b.client.team).sort(), [0, 0, 0, 1, 1, 1]);
    assert.ok((await status('match', room)).running);

    const extra = await account();
    const seventh = await call<{ status: string }>(server.url, 'POST', '/api/queue', {}, extra.token);
    assert.equal(seventh.data.status, 'queued');
    // Left queued, they would take a place in the next test's match and leave one of its players waiting for good.
    await call(server.url, 'DELETE', '/api/queue', undefined, extra.token);

    bots.forEach((b) => b.stop());
    await assertStops('match', room);
  });

  // Intent: an audit finding, that players online walked through each other.
  test('two teammates who run at each other stop at each other, as each sees it and as the others do', async () => {
    const bots = await Promise.all((await accounts(6)).map((p, i) => startBot(server.url, 'match', p, i, false)));
    await until(() => bots.every((b) => b.client.predictor?.state), 3000, 'every player to be placed');
    const mates = bots.filter((b) => b.client.team === 0).sort((a, b) => a.client.predictor!.state!.z - b.client.predictor!.state!.z);
    await until(() => bots.every((b) => b.client.phase === PHASE.live), 12_000, 'the countdown to finish');
    // Of three along the side of the field, two next to each other have no bell between them.
    const zs = mates.map((b) => b.client.predictor!.state!.z);
    const [one, two] = (zs[0] < 0 && zs[1] < 0 ? mates : mates.slice(1)).map((b) => b.client);
    const watcher = bots.find((b) => b.client.team === 1)!.client;
    const apart = () => { const a = watcher.remote(one.slot)!, b = watcher.remote(two.slot)!; return Math.hypot(a.x - b.x, a.z - b.z); };
    const start = apart();
    let closest = start;
    for (let i = 0; i < 180; i++) {
      one.tick({ forward: 127, right: 0, yaw: Math.PI, pitch: 0, buttons: 1 });
      two.tick({ forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 1 });
      await wait(16);
      closest = Math.min(closest, apart());
    }
    assert.ok(start > 1.4 && apart() < 0.8, `from ${start} to ${apart()} m apart`);
    assert.ok(closest > 0.5, `came within ${closest} m`);
    const [a, b] = [one, two].map((c) => c.predictor!.state!);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5);
    for (const c of [one, two]) assert.ok(c.predictor!.largestCorrection < 0.25, `corrected by ${c.predictor!.largestCorrection} m`);
  });

  test('fifteen players move together in one hub at 15 Hz, a 16th goes elsewhere, and it stops when they leave', async () => {
    const bots = await play('hub', 15);
    const seen = summarize(bots);
    const room = bots[0].room;
    assert.equal(seen.rooms.length, 1);
    assert.equal(seen.othersSeenMoving, 14);
    assert.ok(seen.snapshotHz.lowest > 14 && seen.snapshotHz.highest < 16, JSON.stringify(seen.snapshotHz));
    assert.ok(seen.inputMessagesHz.lowest > 9 && seen.inputMessagesHz.highest < 11, JSON.stringify(seen.inputMessagesHz));
    assert.deepEqual(seen.inputsPerMessage, [1]);
    assert.ok(seen.correctionMetres.p95 < 0.05);

    assert.notEqual((await joinHub(server.url, await account())).room, room);
    // A second ticket for this same hub, since once it empties the lobby sends newcomers to a fresh one.
    const spare = await joinHub(server.url, bots.players[0]);
    assert.equal(spare.room, room);
    bots.forEach((b) => b.stop());
    await assertStops('hub', room);

    const stopped = (await status('hub', room)).tick;
    const back = await connect(spare.ticket);
    await until(async () => (await status('hub', room)).tick > stopped, 3000, 'the same loop to run again');
    back.transport.close();
  });
});

describe('who gets in', () => {
  test('a guest has the hub and the match queue but not the store, and the stand-in sign-in needs its key', async () => {
    const guest = await signInAsGuest(server.url);
    assert.deepEqual(guest.features, ['walk', 'bots', 'hub', 'matchmaking']);
    assert.equal((await call(server.url, 'POST', '/api/hub/join', {}, guest.token)).status, 200);
    assert.equal((await call(server.url, 'POST', '/api/queue', {}, guest.token)).status, 200);
    await call(server.url, 'DELETE', '/api/queue', undefined, guest.token);
    assert.equal((await call(server.url, 'POST', '/api/hub/join', {})).status, 401);
    assert.equal((await call(server.url, 'POST', '/api/dev/sign-in', { name: 'mallory', key: 'wrong' })).status, 401);
    assert.equal((await fetch(`${server.url}/api/dev/rooms/hub/hub-us-east-1`)).status, 404);
  });

  test('only a genuine, unused ticket opens a connection', async () => {
    const player = await account();
    const { ticket, room } = await joinHub(server.url, player);
    assert.equal(await upgradeStatus(ticketUrl('rubbish')), 401);
    assert.equal(await upgradeStatus(ticketUrl(`${ticket.slice(0, -2)}${ticket.endsWith('AA') ? 'BB' : 'AA'}`)), 401);
    assert.equal(await upgradeStatus(ticketUrl(player.token)), 401);
    assert.equal((await status('hub', room)).players.length, 0);
    assert.equal(await upgradeStatus(ticketUrl(ticket)), 101);
    assert.equal(await upgradeStatus(ticketUrl(ticket)), 401);
  });

  test('a ticket older than 30 seconds is refused', async () => {
    const { ticket } = await joinHub(server.url, await account());
    await wait(30_500);
    assert.equal(await upgradeStatus(ticketUrl(ticket)), 401);
  });

  test('input held up by a 4 second freeze and delivered at once does not disconnect the player', async () => {
    const { ticket } = await joinHub(server.url, await account());
    const link = await connect(ticket);
    let closed = false;
    void link.closed.then(() => { closed = true; });
    await wait(500);
    for (let seq = 1; seq <= 40; seq++) link.transport.send(encodeClient({ type: 'input', inputs: [{ seq, forward: 0, right: 0, yaw: 0, pitch: 0, buttons: 0 }] }));
    await wait(500);
    assert.equal(closed, false);
    link.transport.close();
  });

  test('a flood of input moves nobody faster, and a bigger flood or junk closes the connection', async () => {
    const { ticket, room } = await joinHub(server.url, await account());
    const link = await connect(ticket);
    await wait(500);
    const mine = async () => (await status('hub', room)).players;
    const before = (await mine()).at(-1)!;
    // Two seconds' worth of hub input (10 a second) sent in one burst.
    for (let seq = 1; seq <= 20; seq++) link.transport.send(encodeClient({ type: 'input', inputs: [{ seq, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0 }] }));
    await wait(500);
    const moved = before.z - (await mine()).at(-1)!.z;
    assert.ok(moved > 0 && moved < 2, `moved ${moved} m, unthrottled would be about 7`);
    for (let seq = 21; seq <= 200; seq++) link.transport.send(encodeClient({ type: 'input', inputs: [{ seq, forward: 0, right: 0, yaw: 0, pitch: 0, buttons: 0 }] }));
    assert.equal(await link.closed, 4008);

    const junk = await connect((await joinHub(server.url, await account())).ticket);
    junk.transport.send(Uint8Array.from([PROTOCOL_VERSION, 250, 0]));
    assert.equal(await junk.closed, 4002);

    const input = { seq: 1, forward: 0, right: 0, yaw: 0, pitch: 0, buttons: 0 };
    const old = encodeClient({ type: 'input', inputs: [input] });
    old[0] = 1;
    const hubShot = await connect((await joinHub(server.url, await account())).ticket);
    hubShot.transport.send(encodeClient({ type: 'shot', blaster: 0, yaw: 0, pitch: 0, viewTick: 1 }));
    assert.equal(await Promise.race([hubShot.closed, wait(3000)]), 4002, 'a shot in the hub');

    const overFull = encodeClient({ type: 'input', inputs: [input, { ...input, seq: 2 }, { ...input, seq: 3 }] });
    for (const [what, bytes] of [['version 1', old], ['three inputs', overFull]] as const) {
      const refused = await connect((await joinHub(server.url, await account())).ticket);
      refused.transport.send(bytes);
      // A server that accepted it would leave the connection open for good.
      assert.equal(await Promise.race([refused.closed, wait(3000)]), 4002, what);
      refused.transport.close();
    }
  });
});

// Intent, both below: the practices approved for a public deploy, "limit sign-in requests, allow only known site origins".
describe('before the server is public', () => {
  test('a page on an unknown site is refused, and the own and listed sites are served', async () => {
    const from = (origin: string, path: string, method = 'GET') => fetch(server.url + path, { method, headers: { Origin: origin } });
    const stranger = 'https://elsewhere.example';
    assert.equal((await from(stranger, '/api/health')).status, 403);
    assert.equal((await from(stranger, '/api/guest', 'POST')).status, 403);
    assert.equal((await from('null', '/api/health')).status, 403);
    const { ticket } = await joinHub(server.url, await account());
    assert.equal(await upgradeStatus(ticketUrl(ticket), stranger), 403);
    assert.equal(await upgradeStatus(ticketUrl(ticket), gameSite), 101, 'the refused attempt did not use up the ticket');

    assert.equal((await from(server.url, '/api/health')).status, 200);
    const listed = await from(gameSite, '/api/health');
    assert.equal(listed.status, 200);
    assert.equal(listed.headers.get('Access-Control-Allow-Origin'), gameSite);
    const preflight = await from(gameSite, '/api/queue', 'OPTIONS');
    assert.equal(preflight.status, 204);
    assert.match(preflight.headers.get('Access-Control-Allow-Methods')!, /DELETE/);
    assert.match(preflight.headers.get('Access-Control-Allow-Headers')!, /Authorization/);
  });

  test('one address gets 30 sign-ins a minute across the ways in, and others are unaffected', async () => {
    // The count restarts on each minute of the clock, so the run must not straddle one.
    const left = 60_000 - (Date.now() % 60_000);
    if (left < 10_000) await wait(left + 100);
    const attempt = (path: string, address: string) =>
      call(server.url, 'POST', path, { name: 'x', key: path === '/api/guest' ? deviceKey() : 'wrong' }, undefined, { 'CF-Connecting-IP': address });
    for (let i = 0; i < 15; i++) {
      assert.equal((await attempt('/api/guest', '192.0.2.1')).status, 200);
      assert.equal((await attempt('/api/dev/sign-in', '192.0.2.1')).status, 401);
    }
    assert.equal((await attempt('/api/guest', '192.0.2.1')).status, 429);
    assert.equal((await attempt('/api/dev/sign-in', '192.0.2.1')).status, 429);
    assert.equal((await attempt('/api/guest', '192.0.2.2')).status, 200);
  });
});

describe('dropped connections', () => {
  test('a match player can return within 20 seconds to the same place, and not after', async () => {
    const players = await accounts(6);
    const bots = await Promise.all(players.map((p, i) => startBot(server.url, 'match', p, i)));
    await wait(1500);
    const [quick, slow] = bots;
    const { slot } = quick.client;
    const left = quick.client.predictor!.state!;
    quick.stop();
    slow.stop();
    await wait(500);
    const back = await startBot(server.url, 'match', players[0], 0);
    await until(() => back.arrivals.length > 0, 3000, 'a snapshot after returning');
    assert.equal(back.room, quick.room);
    assert.equal(back.client.slot, slot);
    assert.ok(Math.hypot(back.client.latest.get(slot)!.x - left.x, back.client.latest.get(slot)!.z - left.z) < 3, 'not sent back to spawn');

    const held = await joinMatch(server.url, players[1]);
    await wait(21_000);
    assert.equal(await upgradeStatus(ticketUrl((await joinMatch(server.url, players[2])).ticket)), 101, 'others keep their places');
    assert.equal(await upgradeStatus(ticketUrl(held.ticket)), 403);
    const again = await call<{ status: string }>(server.url, 'POST', '/api/queue', {}, players[1].token);
    assert.equal(again.data.status, 'queued', 'the lapsed player is free to queue for another match');
    await call(server.url, 'DELETE', '/api/queue', undefined, players[1].token);
    [back, ...bots.slice(2)].forEach((b) => b.stop());
  });
});

describe('a short-handed match', () => {
  test('starts for those present, even if they were briefly away when the missing place lapsed', async () => {
    const players = await accounts(6);
    const places = await Promise.all(players.map((p) => joinMatch(server.url, p)));
    const formed = Date.now();
    const present = players.slice(0, 5);
    const early = await Promise.all(present.map((p, i) => startBot(server.url, 'match', p, i)));
    // Away across the sixth player's 30 second deadline, and back inside their own 20 seconds.
    await wait(formed + 20_000 - Date.now());
    early.forEach((b) => b.stop());
    await wait(formed + 32_000 - Date.now());
    const back = await Promise.all(present.map((p, i) => startBot(server.url, 'match', p, i)));
    assert.equal(back[0].room, places[0].room);
    await until(() => back.every((b) => b.client.phase === 2), 10_000, 'the short-handed match to go live');
  });
});

describe('restarts', () => {
  test('a match nobody returns to after the server restarts is closed and frees its players', async () => {
    const players = await accounts(6);
    const bots = await Promise.all(players.map((p, i) => startBot(server.url, 'match', p, i)));
    await wait(1000);
    const room = bots[0].room;
    await server.restart();
    bots.forEach((b) => b.stop());
    assert.equal((await joinMatch(server.url, players[0])).room, room, 'the place survives the restart');
    await until(async () => {
      const answer = await call<{ status: string }>(server.url, 'POST', '/api/queue', {}, players[0].token);
      return answer.data.status === 'queued';
    }, 60_000, 'the abandoned match to close');
  });
});
