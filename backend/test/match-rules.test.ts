// Intent: the approved plan has six players, 3 against 3, start a match from their own side's spawn places.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchSpawn } from '../server/match-rules.ts';
import { RADIUS } from '../shared/movement.ts';
import { pushOut, walkOf } from '../shared/solids.ts';
import { MAPS } from '../shared/maps.ts';

test('six players spawn on six different spots, each on their own side, however teams and slots pair up', () => {
  // Slots follow the order of connection and teams the order of the queue, so any mix can happen.
  for (const teams of [[0, 1, 0, 1, 0, 1], [0, 1, 1, 0, 1, 0], [1, 1, 1, 0, 0, 0]]) {
    for (const map of MAPS) {
      const spots = teams.map((team, slot) => matchSpawn(team, slot, map));
      assert.equal(new Set(spots.map((s) => `${s.x},${s.z}`)).size, 6);
      spots.forEach((spot, i) => assert.equal(Math.sign(spot.x), teams[i] === 0 ? -1 : 1));
    }
  }
});

// Intent: the user's ask for a bell at each start must not leave a player stuck in it when an online match begins.
test('no starting place touches anything a player cannot walk through', () => {
  for (const map of MAPS) {
    for (const team of [0, 1]) {
      for (let slot = 0; slot < 6; slot++) {
        const spot = matchSpawn(team, slot, map);
        assert.equal(pushOut({ x: spot.x, z: spot.z }, RADIUS, walkOf(map)), false, `${map.id}: team ${team} slot ${slot} starts at z ${spot.z} inside a solid`);
      }
    }
  }
});
