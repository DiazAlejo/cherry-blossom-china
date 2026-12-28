import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { PerspectiveCamera } from 'three';
import * as NetShared from '../backend/shared/browser.ts';
import { DECKS, SOLIDS } from '../backend/shared/hub-shape.ts';

const script = (name) => readFileSync(new URL(`../game/hub/${name}.js`, import.meta.url), 'utf8');
const map = script('01-map');
const walk = script('16-walk');

function hubCamera() {
  const reads = { solids: 0, decks: 0 };
  const solids = SOLIDS.map((o) => ({ ...o, get y0() { reads.solids++; return o.y0; } }));
  const decks = DECKS.map((o) => ({ ...o, get x() { reads.decks++; return o.x; } }));
  const hub = {
    abs: Math.abs, ceil: Math.ceil, clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    cos: Math.cos, exp: Math.exp, hypot: Math.hypot, min: Math.min, sin: Math.sin,
    camera: new PerspectiveCamera(), me: { lean: 0 }, others: { you: {} },
    PODIUM: { y: 0 }, solids, decks, drawn: 0, held: false,
  };
  const env = { hub, NetShared, addEventListener() {} };
  runInNewContext(map, env, { filename: 'game/hub/01-map.js' });
  runInNewContext(walk, env, { filename: 'game/hub/16-walk.js' });
  reads.solids = reads.decks = 0;
  return { hub, reads };
}

function look(hub, { x, z, floor = 0, yaw = 0, pitch = 0 }, dt = 0) {
  Object.assign(hub.me, { x, z, eye: hub.MOVE.eye + floor, yaw, pitch });
  hub.lookOut(dt);
}

function position(hub, ...expected) {
  const actual = hub.camera.position.toArray();
  assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) < 1e-10), `camera at ${actual}, expected ${expected}`);
}

// Hub spec: the third-person camera follows the right shoulder and moves in when a wall is behind it.
test('hub camera stops at the last clear sample and eases out after leaving a wall', () => {
  const { hub } = hubCamera();
  // East range wall starts blocking at x > 35.14 - 0.12 - 0.20 = 34.82.
  look(hub, { x: 33.7, z: 14.4, floor: 0.12, yaw: Math.PI / 2 });
  const lastClear = 2.7 * 19 / 46;
  position(hub, 33.7 + lastClear, 1.92, 13.95);
  assert.equal(hub.others.you.hidden, false);
  look(hub, { x: 12, z: 0 }, Math.log(2) / 6);
  position(hub, 12.45, 1.8, (lastClear + 2.7) / 2);
});

test('hub camera checks the shoulder and rear rays against a round temple post', () => {
  const { hub } = hubCamera();
  // The shoulder stops at its second 0.45/8 sample before the post at (2.3, 2.3).
  // The rear ray's larger radius then blocks at its first sample.
  look(hub, { x: 1.7, z: 2.3, floor: 0.5 });
  position(hub, 1.8125, 2.3, 2.3);
  assert.equal(hub.others.you.hidden, true);
});

test('hub camera honors the temple deck edge without padding it like a wall', () => {
  const pitch = 0.65, z = 8.3;
  const down = Math.sin(pitch), north = Math.cos(pitch), far = 1.6 / down;
  const inside = hubCamera().hub;
  look(inside, { x: 7.54, z, yaw: Math.PI, pitch });
  // The 31st of 45 samples goes below the deck's 0.7 m clearance; the 30th is clear.
  position(inside, 7.09, 1.8 - 1.6 * 30 / 45, z - north * far * 30 / 45);
  const outside = hubCamera().hub;
  look(outside, { x: 7.56, z, yaw: Math.PI, pitch });
  position(outside, 7.11, 0.2, z - north * far);
});

// Performance slice: an unobstructed camera should not narrow-test distant map geometry at every sample.
test('hub camera keeps full spacing in open space without narrow-testing any geometry', (t) => {
  const { hub, reads } = hubCamera();
  look(hub, { ...hub.SPAWN, floor: 0.5 });
  position(hub, 0.45, 2.3, 3.8);
  assert.deepEqual(reads, { solids: 0, decks: 0 });
  // The original loop checked every object at each of 8 + 46 clear samples (2.7 / 0.06 rounds above 45).
  t.diagnostic(`Open temple: ${54 * SOLIDS.length} solid and ${54 * DECKS.length} deck narrow checks from the original loop, 0 now`);
});
