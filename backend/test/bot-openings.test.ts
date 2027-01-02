import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../tools/rapier.ts';
import { matchSpawn } from '../server/match-rules.ts';
import { ladderFoot } from '../shared/bell.ts';
import { botBrain, botPaths, OPENINGS, pickOpening, type BotPlayer } from '../shared/bots.ts';
import { BOTS, LOAD, ROUND } from '../shared/config.ts';
import { coverOf } from '../shared/cover.ts';
import { attackDir } from '../shared/ends.ts';
import { mapOf } from '../shared/maps.ts';

const distribution = (history: Parameters<typeof pickOpening>[0]) => {
  const counts = new Map(OPENINGS.map(plan => [plan, 0]));
  for (let i = 0; i < 1000; i++) {
    const { plan } = pickOpening(history, () => (i + .5) / 1000);
    counts.set(plan, counts.get(plan)! + 1);
  }
  return [...counts.values()];
};

// Approved bot openings: lean toward plans that won recent points, but keep every opening in play.
test('recent wins tilt the lottery without turning the opening into a script', () => {
  assert.deepEqual(distribution([]), [250, 250, 250, 250]);
  const bellWins = Array.from({ length: 4 }, () => ({ plan: 'bell', won: true }) as const);
  const counts = distribution(bellWins);
  assert.ok(counts[1] > 250);
  assert.ok(counts.every(n => n > 0 && n <= 400));
  const recentLosses = bellWins.map(point => ({ ...point, won: false }));
  assert.deepEqual(distribution([...bellWins, ...recentLosses]), [250, 250, 250, 250]);
});

// Bot openings, runner protection: a lone run at Go met a whole side's fire, so the Bell runner waits with its side.
test('the Bell runner breaks once its side is ahead, or a set time after Go', () => {
  const map = mapOf('tournament'), inside = coverOf(map);
  const blocks = ({ x, z }: { x: number; z: number }) => inside(x, 1, z);
  // The field's own opening points stand in for its cover, one set at each end.
  const cover = [1, -1].map(d => map.plan.map(([x, z]) => ({ x: -d * x, z, depth: (map.fx - x) / (2 * map.fx), st: 'crouch' })));
  const at = (p: { x: number; z: number }) => ({ x: p.x, y: 1.2, z: p.z });
  // No bot sees another: this is about when the runner leaves, not who it shoots.
  const { brain } = botBrain({
    findPath: botPaths(map.fx, map.fz, blocks, blocks).findPath, cover, plan: map.plan, fieldZ: map.fz, random: () => .5, range: (a, b) => (a + b) / 2,
    dir: team => attackDir(team, 1), ladder: team => ladderFoot(team, map.fx, 1), atLadder: () => false,
    clear: () => false, blocked: () => false, eye: at, muzzle: at, head: at, body: at, shot: () => {}, reload: () => {},
  });
  const opening = () => {
    const players = Array.from({ length: 6 }, (_, slot): BotPlayer => ({
      ...matchSpawn(slot % 2, slot, map, 1), i: slot >> 1, team: slot % 2, climb: null, out: false, mode: 'go', spot: null, path: null,
      tm: 0, seen: null, last: null, pump: 0, rel: 0, mag: LOAD, dartsLeft: ROUND.darts, think: 0, react: 0, aimP: 0, duck: 0, dside: 0,
      alarm: false, wait: 0, sd: 0, lim: 0, shots: 0, cy: 0, adv: BOTS.advance.first[1], wantYaw: null, wantPitch: null,
    }));
    brain.openSide(players.filter(p => p.team === 0), { plan: 'bell', flank: 1 });
    return players;
  };
  const runners = (players: BotPlayer[], sinceGo: number) => {
    const world = { players, isHuman: () => false, clock: ROUND.seconds - sinceGo, cleared: null, darts: [], skill: () => BOTS.levels[BOTS.mates] };
    for (const p of players) if (p.team === 0 && !p.out) brain.tick(p, 1 / 60, world);
    return players.filter(p => p.team === 0 && p.mode === 'ring').length;
  };
  const level = opening();
  assert.equal(runners(level, 1), 0, 'nobody runs at Go');
  assert.equal(runners(level, BOTS.opening.runnerWait - 1), 0, 'nobody runs while the sides are level and time remains');
  assert.equal(runners(level, BOTS.opening.runnerWait), 1, 'one runner when the wait is over');
  const ahead = opening();
  ahead.find(p => p.team === 1)!.out = true;
  assert.equal(runners(ahead, 3), 1, 'one runner as soon as its side is ahead');
});
