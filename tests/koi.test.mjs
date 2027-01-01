import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import * as THREE from 'three';

// The approved koi slice keeps both graphics levels inside the east maple bank.
test('the seeded school swims along its heading without crossing the bank or another fish', () => {
  const hub = { scene: new THREE.Scene(), V3: THREE.Vector3, Q4: THREE.Quaternion, M4: THREE.Matrix4, Euler: THREE.Euler };
  const scripts = ['hub/02-shapes.js', 'hub/10-grounds.js', 'world/caustics.js', 'hub/13c-koi.js'];
  runInNewContext(scripts.map(file => readFileSync(new URL(`../game/${file}`, import.meta.url), 'utf8')).join('\n'), { hub, THREE });
  const school = hub.scene.getObjectByName('eastPond.koi');
  const start = new THREE.Matrix4(), next = new THREE.Matrix4();
  const heading = new THREE.Vector3(), motion = new THREE.Vector3();
  const { w, d } = hub.EAST_POND;
  for (const [level, count] of [['low', 5], ['high', 12]]) {
    for (let t = 0; t < 24; t += 0.125) {
      hub.koi.animate(t, level);
      assert.equal(school.count, count);
      const matrices = Array.from({ length: count }, (_, i) => {
        const matrix = new THREE.Matrix4();
        school.getMatrixAt(i, matrix);
        // Allow for the complete forked tail plus its sideways flex, not just the fish origin.
        const [x, y, z] = matrix.elements.slice(12, 15);
        assert.ok(Math.abs(x) + .48 < w / 2 - .30 && Math.abs(z) + .48 < d / 2 - .30);
        assert.ok(y - .074 > .16 && y + .074 < .41);
        return matrix;
      });
      const spines = matrices.map(matrix => [-.4, -.3, -.2, -.1, 0, .1, .2, .29].map(along => new THREE.Vector3(0, 0, along).applyMatrix4(matrix)));
      // A koi body is .21 m across, so closer centerlines would show one fish inside another.
      for (let i = 0; i < count; i++) for (let j = 0; j < i; j++) for (const a of spines[i]) for (const b of spines[j]) assert.ok(a.distanceTo(b) > .21);
      hub.koi.animate(t + .01, level);
      for (let i = 0; i < count; i++) {
        start.copy(matrices[i]); school.getMatrixAt(i, next);
        heading.set(start.elements[8], 0, start.elements[10]).normalize();
        motion.set(next.elements[12] - start.elements[12], 0, next.elements[14] - start.elements[14]);
        assert.ok(motion.length() > .003);
        assert.ok(heading.dot(motion.normalize()) > .999);
      }
    }
  }
});
