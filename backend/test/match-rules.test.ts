// Intent: the approved plan has six players, 3 against 3, start a match from their own side's spawn places.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decidePoint, matchSpawn, newMatch, phaseDue, startCountdown, stepClimbs, type RoundPlayer } from '../server/match-rules.ts';
import { groundOf } from '../shared/physics.ts';
import { MAPS } from '../shared/maps.ts';
import { emptyMove } from '../shared/movement.ts';
import { PHASE, POINT_REASON } from '../shared/protocol.ts';
import '../tools/rapier.ts';

test('six players spawn on six different spots, each on their own side, however teams and slots pair up', () => {
  // Slots follow the order of connection and teams the order of the queue, so any mix can happen.
  for (const teams of [[0, 1, 0, 1, 0, 1], [0, 1, 1, 0, 1, 0], [1, 1, 1, 0, 0, 0]]) {
    for (const map of MAPS) {
      const spots = teams.map((team, slot) => matchSpawn(team, slot, map, 1));
      assert.equal(new Set(spots.map((s) => `${s.x},${s.z}`)).size, 6);
      // 1.15 m in from the end of the 120 ft tournament field, or of the 150 ft others
      const end = map.id === 'tournament' ? 17.14 : 21.71;
      spots.forEach((spot, i) => assert.equal(spot.x, teams[i] === 0 ? -end : end, map.id));
    }
  }
});

// Intent: the user's ask for a bell at each start must not leave a player stuck in it when an online match begins.
test('no starting place touches anything a player cannot walk through', () => {
  for (const map of MAPS) {
    for (const team of [0, 1]) {
      for (let slot = 0; slot < 6; slot++) {
        for (const round of [1, 2]) {
          const spot = matchSpawn(team, slot, map, round);
          assert.equal(groundOf(map).topAt(spot.x, spot.z), 0, `${map.id}: team ${team} slot ${slot} starts at z ${spot.z} inside a solid in round ${round}`);
        }
      }
    }
  }
});

// Intent: the match spec gives the surviving side 20 seconds to ring, judges time at three minutes,
// and replays the point when both bells ring on the same step. The follow-up asks for bell-only rounds.
const hz = 60, field = MAPS[0];
const atBell = (team: number): RoundPlayer => ({ slot: team, team, holding: true, state: { ...emptyMove(), x: team ? -16.39 : 16.39 } });

function live() {
  const m = newMatch();
  startCountdown(m, 0, hz);
  assert.equal(phaseDue(m, 7 * hz, hz), true);
  assert.equal(m.phase, PHASE.live);
  return m;
}

test('two bells on the same step replay the point without a score', () => {
  const m = live(), players = [atBell(0), atBell(1)];
  for (let i = 1; i <= 4 * hz; i++) {
    stepClimbs(m, players, field.fx, hz);
    assert.equal(decidePoint(m, players, 7 * hz + i, hz, field.fx), i === 4 * hz);
  }
  assert.deepEqual(m.score, [0, 0]);
  assert.equal(m.reason, POINT_REASON.bothBells);
  assert.equal(m.phase, PHASE.roundEnd);
  assert.equal(phaseDue(m, m.ends, hz), true);
  assert.equal(m.phase, PHASE.countdown);
  assert.equal(m.round, 2);
});

test('the field clears for twenty seconds before the scene rings the bell', () => {
  const m = live(), players = [{ ...atBell(1), holding: false }];
  const clear = 50 * hz;
  assert.equal(decidePoint(m, players, clear, hz, field.fx), true);
  assert.deepEqual(m.score, [0, 0]);
  assert.equal(decidePoint(m, players, clear + 20 * hz - 1, hz, field.fx), false);
  assert.equal(decidePoint(m, players, clear + 20 * hz, hz, field.fx), true);
  assert.deepEqual([m.phase, m.ringer], [PHASE.ring, players[0].slot]);
  assert.deepEqual(m.score, [0, 0]);
  assert.equal(decidePoint(m, players, clear + 25 * hz, hz, field.fx), true);
  assert.equal(m.reason, POINT_REASON.automatic);
  assert.deepEqual(m.score, [0, 1]);
});

test('time scores by players standing, with no point for a level field', () => {
  const two = [atBell(0), atBell(1)], three = [...two, { ...atBell(1), slot: 3 }];
  for (const [players, reason, score] of [[two, POINT_REASON.level, [0, 0]], [three, POINT_REASON.time, [0, 1]]] as const) {
    const m = live(), time = (7 + 180) * hz;
    assert.equal(decidePoint(m, players, time - 1, hz, field.fx), false);
    assert.equal(decidePoint(m, players, time, hz, field.fx), true);
    assert.deepEqual([m.reason, m.score], [reason, score]);
  }
});

test('only one teammate can climb, and a tag on the finishing step cancels a score', () => {
  const m = live(), heron = atBell(1), fox = atBell(0);
  const mate = { ...atBell(1), slot: 3 }; mate.state.z = 0.7;
  const players = [heron, mate, { ...fox, holding: false }];
  for (let i = 0; i < 4 * hz; i++) stepClimbs(m, players, field.fx, hz);
  assert.deepEqual([...m.climbs.keys()], [heron.slot]);
  assert.equal(decidePoint(m, players.slice(1), 11 * hz, hz, field.fx), false);
  assert.deepEqual(m.score, [0, 0]);
});

// Intent: the approved plan swaps the teams' ends at every countdown, after a point nobody wins too.
test('the teams change ends at every countdown, and each climbs the ladder at the other end from its start', () => {
  const starts = (round: number) => [0, 1].map((team) => matchSpawn(team, team, field, round));
  // round 0 is the wait before the first countdown, spent where round 1 starts
  assert.deepEqual([0, 1, 2, 3].map((round) => starts(round).map((p) => p.x)), [[-17.14, 17.14], [-17.14, 17.14], [17.14, -17.14], [-17.14, 17.14]]);
  assert.deepEqual(starts(2).map((p) => p.yaw), [Math.PI / 2, -Math.PI / 2]);
  const m = live(), time = (7 + 180) * hz;
  assert.equal(decidePoint(m, [{ ...atBell(0), holding: false }, { ...atBell(1), holding: false }], time, hz, field.fx), true);
  assert.deepEqual([m.reason, m.score], [POINT_REASON.level, [0, 0]]);
  assert.equal(phaseDue(m, m.ends, hz), true);
  assert.equal(phaseDue(m, m.ends, hz), true);
  assert.deepEqual([m.phase, m.round], [PHASE.live, 2]);
  stepClimbs(m, [atBell(0), atBell(1)], field.fx, hz);
  assert.deepEqual([...m.climbs.keys()], [], 'the ladders of the first point are at the teams’ own starts now');
  const swapped = [{ ...atBell(1), slot: 0, team: 0 }, { ...atBell(0), slot: 1, team: 1 }];
  stepClimbs(m, swapped, field.fx, hz);
  assert.deepEqual([...m.climbs.keys()], [0, 1]);
  assert.deepEqual(swapped.map((p) => p.state.yaw), [Math.PI / 2, -Math.PI / 2]);
});
