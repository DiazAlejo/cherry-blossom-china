import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

// Approved park water slice: Low has no extra draw, and High leaves pending world shadows for the full draw.
test('the hub draws a scoped High pond from first frame and releases it on Low', async () => {
  const b = await openPage('hub.html', { draws: false, viewport: { width: 1280, height: 720 } });
  try {
    await b.open('#debug&views', { beforeLoad: `(${() => {
      localStorage.setItem('park-settings', JSON.stringify({ graphics: 'high', speed: '60' }));
      const view = () => {
        if (typeof hub === 'undefined' || !hub.renderer) return requestAnimationFrame(view);
        const { renderer, camera, scene } = hub;
        const compile = renderer.compileAsync, render = renderer.render, shadow = renderer.shadowMap;
        window.pondDraws = { frames: [], disposed: 0 };
        let target, passes = [], started = false;
        renderer.compileAsync = function (stage, eye, ...rest) {
          if (stage === scene && !started) {
            hub.orbit.update = () => {};
            camera.position.set(20.4, 3.4, -14.8);
            camera.lookAt(12.1, 0.55, -11.1);
            started = true;
          }
          return compile.call(this, stage, eye, ...rest);
        };
        renderer.render = function (stage, eye) {
          const rt = this.getRenderTarget(), pending = shadow.needsUpdate;
          if (started && rt && stage !== scene && rt !== hub.sun.shadow.map) {
            if (!target) { target = rt; target.addEventListener('dispose', () => pondDraws.disposed++); }
            passes.push({ reused: rt === target, shadows: shadow.enabled, pending, depth: !!rt.depthTexture,
              size: [rt.width, rt.height] });
          }
          const result = render.call(this, stage, eye);
          if (started && stage === scene) {
            pondDraws.frames.push({ passes, screen: rt === null, pending, consumed: !shadow.needsUpdate });
            passes = [];
          }
          return result;
        };
      };
      requestAnimationFrame(view);
    }})()` });
    await b.until('!!window.HUB && pondDraws.frames.length >= 2');
    const [first, next, half] = await b.value(`(() => {
      const size = HUB.renderer.getDrawingBufferSize(new THREE.Vector2());
      return [...pondDraws.frames.slice(0, 2), [Math.floor(size.x / 2), Math.floor(size.y / 2)]];
    })()`);
    const passes.push({ reused: true, shadows: false, depth: true, size: half };
    assert.deepEqual(first, { passes: [{ ...pass, pending: true }], screen: true, pending: true, consumed: true });
    assert.deepEqual(next, { passes: [{ ...pass, pending: false }], screen: true, pending: false, consumed: true });
    await b.value(`HUB.camera.lookAt(30, 3.4, -15); pondDraws.frames.length = 0;`);
    await b.until('pondDraws.frames.length > 0');
    assert.deepEqual(await b.value('pondDraws.frames[0].passes'), []);
    assert.equal(await b.value('pondDraws.disposed'), 0);
    await b.value(`document.querySelector('#graphics [data-v=low]').click();
      HUB.camera.lookAt(12.1, 0.55, -11.1); pondDraws.frames.length = 0;`);
    await b.until('pondDraws.frames.length > 0');
    assert.deepEqual(await b.value('pondDraws.frames[0].passes'), []);
    assert.equal(await b.value('pondDraws.disposed'), 1);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
