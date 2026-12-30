import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

// Approved park water slice: Low never needs an extra scene draw; High must not consume a pending world shadow update.
test('east maple water isolates its High pass and releases it on Low', async () => {
  const b = await openPage('hub.html', { draws: false, viewport: { width: 1280, height: 720 } });
  try {
    await b.open('#debug&views');
    await b.until('!!window.HUB');
    const result = await b.value(`(() => {
      const { camera, renderer, scene, THREE } = HUB;
      const shadow = renderer.shadowMap, original = renderer.render, draws = [];
      const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
      camera.position.set(20.4, 3.4, -14.8);
      camera.lookAt(12.1, 0.55, -11.1);
      shadow.needsUpdate = true;
      let disposed = 0, target;
      renderer.render = function (stage, eye) {
        const rt = this.getRenderTarget();
        if (!target && rt) { target = rt; target.addEventListener('dispose', () => disposed++); }
        draws.push({ world: stage === scene, same: rt === target, shadows: shadow.enabled,
          size: rt && [rt.width, rt.height], depth: !!rt?.depthTexture });
        return original.call(this, stage, eye);
      };
      try {
        hub.pond.prepare('low');
        hub.pond.prepare('high');
        hub.pond.prepare('high');
        camera.lookAt(30, 3.4, -15);
        hub.pond.prepare('high');
        hub.pond.prepare('low');
        const { needsUpdate, enabled } = shadow;
        const restoredTarget = renderer.getRenderTarget() === null;
        renderer.render(scene, camera);
        return { draws, disposed, needsUpdate, enabled, restoredTarget, consumed: !shadow.needsUpdate,
          half: [Math.floor(buffer.x / 2), Math.floor(buffer.y / 2)] };
      } finally { renderer.render = original; }
    })()`);
    const pass = { world: false, same: true, shadows: false, size: result.half, depth: true };
    assert.deepEqual(result.draws, [pass, pass, { world: true, same: false, shadows: true, size: null, depth: false }]);
    assert.equal(result.disposed, 1);
    assert.equal(result.needsUpdate, true);
    assert.equal(result.enabled, true);
    assert.equal(result.restoredTarget, true);
    assert.equal(result.consumed, true);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
