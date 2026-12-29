import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OPENINGS, pickOpening } from '../shared/bots.ts';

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
