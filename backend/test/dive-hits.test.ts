// Intent: the dive and vault ask that no shot leaves in the air or during recovery, and that hit bodies follow
// the pose, including hop and the vault's crouched body.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Combat } from '../server/combat.ts';
import { History } from '../server/history.ts';
import { MAPS } from '../shared/maps.ts';
import type { Vec } from '../shared/darts.ts';
import { emptyMove } from '../shared/movement.ts';
import { Body, type Doing } from '../shared/soldier.ts';
import '../tools/rapier.ts';
import { STEADY } from './steady-darts.ts';

const shot = { blaster: 0, yaw: 0, pitch: 0, viewTick: 1, ads: 1 };

const inBody = (state: Doing, p: Vec) => new Body(state).meets(p) !== null;

test('a dive, a vault and the recovery refuse a shot', () => {
  const combat = new Combat(60, MAPS[0]);
  assert.equal(combat.fire({ slot: 0, team: 0, state: emptyMove() }, shot, 1), true);
  assert.equal(combat.fire({ slot: 1, team: 0, state: { ...emptyMove(), dive: 0.2 } }, shot, 1), false);
  assert.equal(combat.fire({ slot: 2, team: 0, state: { ...emptyMove(), vault: 0.2 } }, shot, 1), false);
  assert.equal(combat.fire({ slot: 3, team: 0, state: { ...emptyMove(), recover: 0.2, stance: 2 } }, shot, 1), false);
});

test('hit bodies follow dive hop and the vault pose', () => {
  const stand = emptyMove();
  assert.equal(inBody(stand, { x: 0, y: 1.6, z: -0.1 }), true);
  const diving = { ...emptyMove(), stance: 2, hop: 0.28, dive: 0.2 };
  assert.equal(inBody(diving, { x: 0, y: 1.6, z: -0.1 }), false);
  assert.equal(inBody(diving, { x: 0, y: 0.7, z: 0 }), true);
  const vaulting = { ...emptyMove(), stance: 0, hop: 0.9, vault: 0.25 };
  assert.equal(inBody(vaulting, { x: 0, y: 1.95, z: -0.25 }), true);
  // Only a standing body lifted by the same hop reaches this high.
  assert.equal(inBody({ ...emptyMove(), hop: 0.9 }, { x: 0, y: 2.5, z: -0.1 }), true);
  assert.equal(inBody(vaulting, { x: 0, y: 2.5, z: -0.1 }), false);
});

test('a target seen in the air who has since landed behind cover is not tagged', () => {
  // Past the tansu chest at (14.6, 0): the dart clears its 1.8 m top to reach a head lifted by hop.
  const seen = { ...emptyMove(), x: 16, z: 0, hop: 0.9 };
  for (const [hopNow, tags] of [[0.9, 1], [0, 0]]) {
    const combat = new Combat(60, MAPS[0], STEADY);
    const history = new History(120);
    for (let tick = 0; tick < 120; tick++) history.record(tick, seen);
    const target = { slot: 1, team: 1, state: { ...seen, hop: hopNow }, history };
    combat.fire({ slot: 0, team: 0, state: { ...emptyMove(), x: 7, z: 0 } }, { ...shot, yaw: -Math.PI / 2, pitch: 0.08, viewTick: 51 }, 60);
    let hits = 0;
    for (let tick = 61; tick < 120; tick++) hits += combat.step(tick, [target]).length;
    assert.equal(hits, tags, `hop now ${hopNow}`);
  }
});
