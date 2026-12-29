// Intent: equal bots should have the same routes around reflected cover (the offline side-balance plan).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botPaths } from '../shared/bots.ts';
import { coverOf } from '../shared/cover.ts';
import { mapOf } from '../shared/maps.ts';
import type { Spot } from '../shared/physics.ts';

test('the lane beside each Shipment start container has the same free cells', () => {
  const map = mapOf('shipment'), inside = coverOf(map);
  const blocks = ({ x, z }: Spot) => inside(x, 1, z);
  const { free } = botPaths(map.fx, map.fz, blocks, blocks);
  for (const x of [15.625, 16.75]) {
    for (const sign of [-1, 1]) assert.equal(free({ x: sign * x, z: -1.5 }), true, `clear lane at ${sign * x} m`);
  }
});
