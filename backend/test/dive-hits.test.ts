// Intent: the dive and vault ask that no shot leaves in the air or during recovery, and that hit bodies follow
// the pose, including hop and the vault's crouched body.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Combat, inBody } from '../server/combat.ts';
import { MAPS } from '../shared/maps.ts';
import { emptyMove } from '../shared/movement.ts';

const shot = { blaster: 0, yaw: 0, pitch: 0, viewTick: 1, ads: 1 };

test('a dive, a vault and the recovery refuse a shot', () => {
  const combat = new Combat(60, MAPS[0]);
  assert.equal(combat.fire({ slot: 0, team: 0, state: emptyMove() }, shot, 1), true);
  assert.equal(combat.fire({ slot: 1, team: 0, state: { ...emptyMove(), dive: 0.2 } }, shot, 1), false);
  assert.equal(combat.fire({ slot: 2, team: 0, state: { ...emptyMove(), vault: 0.2 } }, shot, 1), false);
  assert.equal(combat.fire({ slot: 3, team: 0, state: { ...emptyMove(), recover: 0.2, stance: 2 } }, shot, 1), false);
});

test('hit bodies follow dive hop and the vault pose', () => {
  const stand = emptyMove();
  assert.equal(inBody(stand, { x: 0, y: 1.6, z: 0 }), true);
  const diving = { ...emptyMove(), stance: 2, hop: 0.28, dive: 0.2 };
  assert.equal(inBody(diving, { x: 0, y: 1.6, z: 0 }), false);
  assert.equal(inBody(diving, { x: 0, y: 0.7, z: 0 }), true);
  const vaulting = { ...emptyMove(), stance: 0, hop: 0.9, vault: 0.25 };
  assert.equal(inBody(vaulting, { x: 0, y: 1.95, z: 0 }), true);
  assert.equal(inBody({ ...emptyMove(), hop: 0.9 }, { x: 0, y: 1.95, z: 0 }), true);
});
