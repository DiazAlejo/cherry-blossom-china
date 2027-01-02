// Intent: the reports that darts passed through openings in the containers of Shoot House and Shipment, about 16 cm
// wide, and in the centre beam of PSP Dallas, about 30 cm. Each is cover: a dart stops on it wherever it comes from.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverOf } from '../shared/cover.ts';
import { mapOf } from '../shared/maps.ts';

const { PI, cos, sin } = Math;
// Above this the keep's roof slopes away from the chests, and a dart passes over the container, not through it.
const TOP = 1.68;
const HEIGHTS = [...Array.from({ length: 27 }, (_, i) => 0.1 + i * 0.06), TOP];
const DEGREE = PI / 180;

/**
 * Lines that meet no cover, out of those crossing a wall centred on (x, z) at every place, height and angle.
 * `turn` is 0 for a wall that runs east. `half` is how far to each side of the centre they cross it, and `reach`
 * how far they are followed before and after.
 */
function through(field: string, [x, z, turn]: number[], half: number, reach: number, steepest: number): string[] {
  const inCover = coverOf(mapOf(field)), clear: string[] = [];
  for (let across = -half; across <= half; across += 0.04) for (const y of HEIGHTS) for (let angle = -steepest; angle <= steepest; angle += steepest / 4) {
    const a = turn + angle * DEGREE, far = reach / cos(angle * DEGREE);
    let met = false;
    for (let s = -far; s <= far && !met; s += 0.025) met = inCover(x + across * cos(turn) + s * sin(a), y, z - across * sin(turn) + s * cos(a));
    if (!met) clear.push(`${field} (${x}, ${z}): ${across.toFixed(2)} across, ${y.toFixed(2)} high, ${angle} degrees`);
  }
  return clear;
}

const EAST = 0, SOUTH = PI / 2;
// The middle of each container: on the halfway line and on the Herons' side, which the Foxes' side mirrors.
const CONTAINERS: Record<string, number[][]> = {
  shoothouse: [[0, -6.2, SOUTH], [0, 5.6, SOUTH], [18.2, 0, SOUTH], [9.6, 3.9, EAST], [9.6, 7.5, EAST]],
  shipment: [[0, -12.2, EAST], [0, 15.4, EAST], [6.1, 3.6, EAST], [6.1, 7, EAST], [6.1, -5.7, EAST], [16.2, 0, SOUTH]],
};

for (const [field, walls] of Object.entries(CONTAINERS)) {
  test(`no dart passes through a container on ${field}`, () => {
    for (const wall of walls) assert.deepEqual(through(field, wall, 1.08, 1.2, 60).slice(0, 5), []);
  });
}

test('no dart passes the office wall of Shoot House beside its door', () => {
  for (const z of [-8.86, -4.34]) assert.deepEqual(through('shoothouse', [8.4, z, SOUTH], 0.54, 1.2, 60).slice(0, 5), []);
});

test('no dart passes through the centre beam of PSP Dallas', () => {
  // from the middle of one end's keep to the middle of the other's
  assert.deepEqual(through('dallas', [0, 0, SOUTH], 1.79, 1.2, 60).slice(0, 5), []);
});

test('no dart flies the length of Shipment’s closed block between its two rows', () => {
  assert.deepEqual(through('shipment', [6.1, -5.7, SOUTH], 0.5, 2.6, 4).slice(0, 5), []);
});
