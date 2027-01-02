// Intent: the ask that match rooms decide dart hits, rewinding targets to the shooter's view by step number, at
// most 150 ms, and refusing a hit when cover now blocks the dart from the target's present position; a view from a
// long freeze is judged on the newest position. One hit puts a player out, as the approved netcode plan keeps.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { ladderFoot } from '../shared/bell.ts';
import { RoomClient } from '../shared/netcode.ts';
import { decodeServer, encodeClient, encodeServer, PHASE, type ServerMessage } from '../shared/protocol.ts';
import { BLASTERS, LOAD, ROUND, SWAP, TRIGGER } from '../shared/config.ts';
import { MAPS } from '../shared/maps.ts';
import { BUTTON } from '../shared/movement.ts';
import '../tools/rapier.ts';
import { STEADY } from './steady-darts.ts';
import { lobbyNamespace, roomContext } from './workers-stand-in.ts';

// Loaded after the stand-in is registered, and untyped because this file is typed for the Workers runtime.
const load = async (file: string) => import(`../server/${file}.ts`);
const { MatchRoom } = await load('match');
const { Combat } = await load('combat');

type Spot = [x: number, z: number];
// A lane whose shots pass over the log at z -5.75, and a line past the tansu chest that stands at (14.6, 0).
const SHOOTER: Spot = [-8.3, -5.75], TARGET: Spot = [0, -5.75], ASIDE: Spot = [0, -4.55];
const BY_TANSU: Spot = [7, 0], IN_VIEW: Spot = [16, 2.5], BEHIND_TANSU: Spot = [16, 0];

async function setUp(t: TestContext, teams = [0, 1], live = true) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const context = roomContext();
  const room = new MatchRoom(context.ctx, { LOBBY: lobbyNamespace([]).namespace });
  room.combat = new Combat(60, MAPS[0], STEADY);
  // Start a real six-seat countdown, then disconnect the spare actors without starting a new point.
  const roster = Array.from({ length: 6 }, (_, slot) => ({ team: slot % 2, playerId: `reserve-${slot}`, i: -1 }));
  for (const [i, team] of teams.entries()) {
    const slot = roster.findIndex(p => p.team === team && p.i === -1);
    assert.ok(slot >= 0);
    roster[slot] = { team, playerId: `p${i}`, i };
  }
  const name = 'match-combat';
  await room.open(name, roster.map(p => p.playerId), MAPS[0].id);
  const seats = [];
  for (const { team, playerId, i } of roster) {
    const got: ServerMessage[] = [];
    let seq = 0;
    let listeners: Record<string, (event: { data?: ArrayBuffer; code?: number }) => void> = {};
    const ticket = { room: name, playerId, name: playerId, team };
    const join = () => {
      listeners = {};
      room.join(ticket, {
        addEventListener: (name: string, listener: (typeof listeners)[string]) => { listeners[name] = listener; },
        send: (bytes: Uint8Array) => { got.push(decodeServer(bytes)); },
        close: () => {},
      });
    };
    assert.equal(await room.admit(ticket), true);
    join();
    if (i < 0) { seats.push({ leave: () => listeners.close({ code: 1000 }) }); continue; }
    const member = room.members.get(playerId);
    const player = {
      got,
      reconnect: async () => {
        listeners.close({ code: 1001 });
        await context.settled();
        assert.equal(await room.admit(ticket), true);
        join();
      },
      slot: member.slot as number,
      stand: ([x, z]: Spot) => { member.authority.state = { ...member.authority.state, x, z }; },
      lean: (lean: number) => { member.authority.state = { ...member.authority.state, lean }; },
      shoot: (at: Spot, viewAge = 0, blaster = 0) => {
        const { x, z } = member.authority.state;
        const viewTick = room.status().tick - viewAge;
        listeners.message({ data: encodeClient({ type: 'shot', blaster, yaw: Math.atan2(x - at[0], z - at[1]), pitch: 0, viewTick, ads: 1 }).slice().buffer as ArrayBuffer });
      },
      input: (...inputs: { forward?: number; buttons?: number }[]) => {
        const { yaw } = member.authority.state;
        listeners.message({ data: encodeClient({ type: 'input', inputs: inputs.map((input) => ({ seq: ++seq, forward: 0, right: 0, yaw, pitch: 0, buttons: 0, ...input })) }).slice().buffer as ArrayBuffer });
      },
      recovering: (recover: number) => { member.authority.state = { ...member.authority.state, stance: 2, recover }; },
      place: (): Spot => [member.authority.state.x, member.authority.state.z],
      swap: (blaster: number) => {
        listeners.message({ data: encodeClient({ type: 'swap', blaster }).slice().buffer as ArrayBuffer });
      },
      reload: () => {
        listeners.message({ data: encodeClient({ type: 'reload' }).slice().buffer as ArrayBuffer });
      },
    };
    seats.push({ i, player });
  }
  await context.settled();
  for (const seat of seats) seat.leave?.();
  const players = seats.flatMap(seat => seat.player ? [[seat.i, seat.player] as const] : [])
    .sort(([a], [b]) => a - b).map(([, player]) => player);
  await context.settled();
  const run = (steps: number) => {
    for (const end = room.status().tick + steps; room.status().tick < end; ) t.mock.timers.tick(1);
  };
  const startLive = () => {
    run(room.match.ends - room.status().tick);
    assert.equal(room.status().phase, PHASE.live);
  };
  if (live) startLive();
  const hits = () => players[0].got.filter((m) => m.type === 'hit').map((m) => [m.by, m.slot]);
  const fired = () => players[0].got.filter((m) => m.type === 'fired').length;
  return { players, run, hits, fired, room, startLive };
}

/** Both sides standing still long enough to fill the history. */
async function duel(t: TestContext, from = SHOOTER, to = TARGET) {
  const set = await setUp(t);
  const [shooter, target] = set.players;
  shooter.stand(from);
  target.stand(to);
  set.run(70);
  return { ...set, shooter, target };
}

test('a dart tags an enemy in the open, everyone is told, and whoever is out neither shoots nor is hit again', async (t) => {
  const { shooter, target, run, hits, fired, players } = await duel(t);
  shooter.shoot(TARGET);
  run(30);
  assert.deepEqual(hits(), [[shooter.slot, target.slot]]);
  assert.equal(players[1].got.filter((m) => m.type === 'hit').length, 1);
  target.shoot(SHOOTER);
  shooter.shoot(TARGET);
  run(30);
  assert.equal(fired(), 2);
  assert.equal(hits().length, 1);
});

test('a tagged player who drops and returns is still out on everyone’s screen', async (t) => {
  const { shooter, target, run } = await duel(t);
  shooter.shoot(TARGET);
  run(30);
  await target.reconnect();
  const transport = { send: () => {}, close: () => {}, onMessage: (_bytes: Uint8Array) => {}, onClose: () => {} };
  const watcher = new RoomClient(transport, 'match');
  for (const message of shooter.got) transport.onMessage(encodeServer(message));
  assert.deepEqual([...watcher.out], [target.slot]);
});

test('a teammate is never tagged, and a dart aimed wide tags nobody', async (t) => {
  const { players: [shooter, mate, enemy], run, hits } = await setUp(t, [0, 0, 1]);
  shooter.stand(SHOOTER);
  mate.stand(TARGET);
  enemy.stand(ASIDE);
  run(70);
  shooter.shoot(TARGET);
  run(60);
  assert.deepEqual(hits(), []);
});

test('a target who has stepped aside is judged where the shooter saw them', async (t) => {
  for (const [viewAge, expected] of [[9, 1], [0, 0]]) {
    const { shooter, target, run, hits } = await duel(t);
    shooter.shoot(TARGET, viewAge);
    run(9);
    target.stand(ASIDE);
    run(30);
    assert.equal(hits().length, expected, `a view ${viewAge} steps old`);
    t.mock.timers.reset();
  }
});

test('a view older than 150 ms is rewound no further than 150 ms', async (t) => {
  const { shooter, target, run, hits } = await duel(t);
  shooter.shoot(TARGET, 40);
  target.stand(ASIDE);
  run(40);
  assert.deepEqual(hits(), []);
});

test('a view older than the history, after a long freeze, is judged on the newest position', async (t) => {
  const { shooter, target, run, hits } = await duel(t);
  shooter.shoot(TARGET, 61);
  run(9);
  target.stand(ASIDE);
  run(30);
  assert.deepEqual(hits(), []);
});

test('a hit is refused when the target has since got behind cover', async (t) => {
  for (const [then, expected] of [[BEHIND_TANSU, 0], [IN_VIEW, 1]] as const) {
    const { shooter, target, run, hits } = await duel(t, BY_TANSU, IN_VIEW);
    shooter.shoot(IN_VIEW, 9);
    run(9);
    target.stand(then);
    run(30);
    assert.equal(hits().length, expected, `now at ${then}`);
    t.mock.timers.reset();
  }
});

test('a hit is refused when the way to the present position only clips a corner of cover', async (t) => {
  // At z 0.925 the bent path crosses the chest's corner for less than the gap between two points of the flight.
  const { shooter, target, run, hits } = await duel(t, BY_TANSU, IN_VIEW);
  shooter.shoot(IN_VIEW, 9);
  run(9);
  target.stand([16, 0.925]);
  run(30);
  assert.deepEqual(hits(), []);
});

test('a target behind cover all along is not tagged', async (t) => {
  const { shooter, run, hits } = await duel(t, BY_TANSU, BEHIND_TANSU);
  shooter.shoot(BEHIND_TANSU);
  run(60);
  assert.deepEqual(hits(), []);
});

// Intent: the approved hits part, "Online, a dart hits what is drawn", for the climb. The dart passes 38 cm ahead of the
// ladder's foot at eye height, where a climber's arms are and nothing of a player who stands there.
test('a climber is tagged on the arms that hold the ladder', async (t) => {
  for (const [climbs, expected] of [[true, 1], [false, 0]] as const) {
    const { x, z, yaw } = ladderFoot(1, MAPS[0].fx, 1);
    const ahead: Spot = [x - Math.sin(yaw) * 0.38, z];
    const { shooter, target, run, hits } = await duel(t, [ahead[0], 3], [x, z]);
    const buttons = climbs ? BUTTON.climb : 0;
    for (let i = 0; i < 60; i++) {
      target.input({ buttons }, { buttons });
      run(2);
    }
    shooter.shoot(ahead);
    run(10);
    assert.equal(hits().length, expected, climbs ? 'two seconds up' : 'standing at the foot');
    t.mock.timers.reset();
  }
});

// Intent: the finding that a changed page could shoot a blaster every 0.3 s where the page's own takes 0.4 s.
test('a blaster gives one dart for each cycle of its bolt, however fast it is asked', async (t) => {
  for (const [blaster, cycle] of [[0, 0.4], [1, 0.29], [2, 0.6]]) {
    const { shooter, run, fired } = await duel(t);
    shooter.swap(blaster);
    run(40);
    for (let step = 0; step < 180; step++) { shooter.shoot(ASIDE, 0, blaster); run(1); }
    // Three seconds, and the tenth by which a held-up message may be early.
    assert.equal(fired(), Math.floor(3.1 / cycle) + 1, `blaster ${blaster}`);
    t.mock.timers.reset();
  }
});

test('nothing is fired before the match is live', async (t) => {
  const { players: [shooter], run, fired } = await setUp(t, [0, 1], false);
  run(10);
  shooter.shoot(TARGET);
  run(10);
  assert.equal(fired(), 0);
});

test('a blaster carries twenty-five darts and refuses shots once they are gone until a reload', async (t) => {
  const { shooter, run, fired } = await duel(t);
  let count = 0;
  const cycle = Math.ceil((TRIGGER.rest + BLASTERS[0].back + BLASTERS[0].fwd) * 60) + 1;
  while (count < 25) {
    shooter.shoot(ASIDE);
    run(cycle);
    if (fired() > count) count = fired();
  }
  assert.equal(fired(), 25);
  shooter.shoot(ASIDE);
  run(cycle);
  assert.equal(fired(), 25);
  shooter.reload();
  run(Math.ceil(BLASTERS[0].reload * 60) + cycle + 2);
  shooter.shoot(ASIDE);
  run(cycle);
  assert.equal(fired(), 26);
});

// Intent: the ask that each player fires at most a point's darts, one total across all three blasters, that the server
// refuses the next shot, that darts in a changed magazine do not count, and that the count refills at each countdown.
test('a player fires no more than a point’s darts over all their blasters until the next countdown', async (t) => {
  const { shooter, run, fired, room, startLive } = await duel(t);
  const cycle = (blaster: number) => Math.ceil((TRIGGER.rest + BLASTERS[blaster].back + BLASTERS[blaster].fwd) * 60) + 1;
  const shoot = (blaster: number, times: number) => {
    for (let i = 0; i < times; i++) { shooter.shoot(ASIDE, 0, blaster); run(cycle(blaster)); }
  };
  // Twenty from the first magazine, changed with darts still in it, twenty from the next, then another blaster.
  shoot(0, 20);
  shooter.reload();
  run(Math.ceil(BLASTERS[0].reload * 60) + cycle(0) + 2);
  shoot(0, 20);
  shooter.swap(1);
  run(40);
  shoot(1, LOAD);
  assert.equal(fired(), ROUND.darts);
  shooter.swap(2);
  run(40);
  shoot(2, 1);
  assert.equal(fired(), ROUND.darts);

  room.match.ends = room.status().tick;
  run(Math.ceil(ROUND.won * 60) + 1);
  assert.equal(room.status().phase, PHASE.countdown);
  startLive();
  shoot(2, 1);
  assert.equal(fired(), ROUND.darts + 1);
});

// Intent: the technical audit's part "make server shots fair": a change of blaster is asked for in a message of its own,
// and everyone is told where a leaning player's dart really leaves from.
test('a player changes blaster before the match is live and shoots with it once it is', async (t) => {
  const { players: [shooter], run, fired, startLive } = await setUp(t, [0, 1], false);
  run(10);
  shooter.swap(1);
  run(31);
  startLive();
  shooter.shoot(TARGET, 0, 1);
  assert.equal(fired(), 1);
});

// Intent: a page that came back during a point showed full blasters and a full count while the room kept the real ones.
test('a player who drops and returns during a point is told, after the phase, what their blasters still hold', async (t) => {
  const { shooter, run } = await duel(t);
  const cycle = (blaster: number) => Math.ceil((TRIGGER.rest + BLASTERS[blaster].back + BLASTERS[blaster].fwd) * 60) + 1;
  const kept = () => shooter.got.filter((m) => m.type === 'blasters');
  assert.equal(kept().length, 0, 'a place that has touched no blaster is told nothing');
  // Two darts from the first blaster, one from the second, then a magazine change that is half done as the player returns.
  for (let i = 0; i < 2; i++) { shooter.shoot(ASIDE); run(cycle(0)); }
  shooter.swap(1);
  run(SWAP * 60 + 1);
  shooter.shoot(ASIDE, 0, 1);
  run(cycle(1));
  shooter.reload();
  run(30);
  await shooter.reconnect();

  assert.deepEqual(shooter.got.slice(-2).map((m) => m.type), ['phase', 'blasters']);
  const [{ reload, ...said }] = kept();
  assert.deepEqual(said, {
    type: 'blasters', held: 1, dartsLeft: ROUND.darts - 3,
    ammo: [
      { mag: LOAD - 3, chamber: true, spare: BLASTERS[0].mags },
      // The old magazine is out and the new one not yet home.
      { mag: 0, chamber: true, spare: BLASTERS[1].mags },
      { mag: LOAD - 1, chamber: true, spare: BLASTERS[2].mags },
    ],
  });
  const halfSecond = 0.5 / BLASTERS[1].reload;
  assert.ok(Math.abs(reload - halfSecond) < 0.05, `magazine change ${reload}, not ${halfSecond}`);
});

test('everyone is told that a leaning player’s dart left from the leaning eye, and from the crouched one as soon as they crouch', async (t) => {
  const { players: [shooter, other], run } = await setUp(t);
  shooter.stand(SHOOTER);
  run(10);
  shooter.lean(1);
  shooter.shoot(TARGET);
  const told = other.got.find((m) => m.type === 'fired')!;
  // Facing +x, the right is +z.
  const at = [told.x, told.y, told.z], eye = [SHOOTER[0], 1.6 - 0.07, SHOOTER[1] + 0.46];
  for (const i of [0, 1, 2]) assert.ok(Math.abs(at[i] - eye[i]) < 1e-5, `${at} is not ${eye}`);
  run(40);
  shooter.input({ buttons: BUTTON.crouch | BUTTON.leanRight });
  shooter.shoot(TARGET);
  run(3);
  const low = other.got.filter((m) => m.type === 'fired')[1]!, under = [SHOOTER[0], 1.04 - 0.07, SHOOTER[1] + 0.46];
  // the yaw now comes from an input, which rounds it
  for (const [i, is] of [low.x, low.y, low.z].entries()) assert.ok(Math.abs(is - under[i]) < 1e-4, `${[low.x, low.y, low.z]} is not ${under}`);
});

// Intent: the review's finding that a shot overtook the inputs sent before it, so a walking player's dart left from behind them.
test('a shot waits for the inputs sent before it, and what is asked after it waits behind the shot', async (t) => {
  const { shooter, run, players } = await duel(t);
  for (let i = 0; i < 10; i++) { shooter.input({ forward: 127 }, { forward: 127 }); run(2); }
  const before = shooter.place();
  shooter.input({ forward: 127 }, { forward: 127 });
  shooter.shoot(ASIDE);
  shooter.swap(1);
  run(5);
  const told = players[1].got.filter((m) => m.type === 'fired'), [x, z] = shooter.place();
  assert.equal(told.length, 1);
  assert.ok(Math.hypot(x - before[0], z - before[1]) > 0.1, 'both inputs moved the player');
  assert.ok(Math.hypot(told[0].x - x, told[0].z - z) < 1e-5, `left ${told[0].x}, ${told[0].z}, the player is at ${x}, ${z}`);
});

test('a shot asked as a dive’s recovery ends counts once the input that ends it is applied', async (t) => {
  const { shooter, run, fired } = await duel(t);
  shooter.recovering(1 / 60);
  shooter.input({}, {});
  shooter.shoot(ASIDE);
  assert.equal(fired(), 0);
  run(3);
  assert.equal(fired(), 1);
});

test('the wait for the shooter’s inputs does not shorten the rewind', async (t) => {
  // The dart needs seven steps to the target, who steps aside as the shot arrives; the four inputs take three.
  const { shooter, target, run, hits } = await duel(t, [-7.3, -5.75]);
  shooter.input({}, {});
  shooter.input({}, {});
  shooter.shoot(TARGET, 9);
  target.stand(ASIDE);
  run(30);
  assert.deepEqual(hits(), [[shooter.slot, target.slot]]);
});
