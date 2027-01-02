import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

// CHB2-146, part 5: Low stays direct; High uses half-size corners from one world draw's depth.
test('the temple samples the High world depth once without adding a Low shadow pass', async (t) => {
  const b = await openPage('hub.html', { viewport: { width: 960, height: 600 } });
  t.after(() => b.close());
  await b.open('#debug&views', {
    beforeLoad: `localStorage.setItem('park-settings', JSON.stringify({ graphics: 'low', speed: '60', mute: true }));`,
  });
  await b.until('!!window.HUB && document.querySelector("#veil").classList.contains("gone")');
  await b.value(() => {
    const { camera, orbit, renderer, scene } = HUB;
    camera.position.set(3.6, 2.55, 8.55);
    orbit.target.set(2.0, 1.05, 1.9);
    orbit.update();
    let corner;
    const gl = renderer.getContext();
    const { render, renderBufferDirect } = renderer;
    window.shadowFrame = () => {
      const world = [], shade = [];
      renderer.render = function (stage, eye) {
        const target = this.getRenderTarget();
        if (stage === scene) world.push(target);
        return render.call(this, stage, eye);
      };
      renderer.renderBufferDirect = function (eye, stage, geometry, material, object, group) {
        renderBufferDirect.call(this, eye, stage, geometry, material, object, group);
        const target = this.getRenderTarget();
        if (target?.texture.name !== 'temple corner shade') return;
        corner = target;
        const program = gl.getParameter(gl.CURRENT_PROGRAM);
        const unit = gl.getUniform(program, gl.getUniformLocation(program, 'tz'));
        const active = gl.getParameter(gl.ACTIVE_TEXTURE);
        gl.activeTexture(gl.TEXTURE0 + unit);
        const sampled = gl.getParameter(gl.TEXTURE_BINDING_2D);
        gl.activeTexture(active);
        const depth = world[0]?.depthTexture;
        shade.push({ size: [target.width, target.height],
          samplesWorld: !!depth && !!sampled && sampled === renderer.properties.get(depth).__webglTexture });
      };
      try {
        hub.renderPark();
        const size = renderer.getDrawingBufferSize(new THREE.Vector2()).toArray();
        return { size, world: world.map(target => target ? [target.width, target.height] : null), shade };
      } finally {
        renderer.render = render;
        renderer.renderBufferDirect = renderBufferDirect;
      }
    };
    window.shadowDisposals = 0;
    window.observeShadowDisposal = () => corner.addEventListener('dispose', () => window.shadowDisposals++);
  });

  const read = () => b.value('shadowFrame()');
  const checkLow = async () => {
    const { world, shade } = await read();
    assert.deepEqual({ world, shade }, { world: [null], shade: [] });
  };
  await checkLow();
  await b.value(`document.querySelector('#graphics [data-v=high]').click()`);
  const checkHigh = async () => {
    const { size, world, shade } = await read();
    const half = size.map(n => Math.floor(n / 2));
    assert.deepEqual({ world, shade }, { world: [size], shade: [{ size: half, samplesWorld: true }] });
    return size;
  };
  const first = await checkHigh();
  await b.viewport({ width: 800, height: 480 });
  await b.value('hub.fit()');
  assert.notDeepEqual(await checkHigh(), first);
  await b.value(`observeShadowDisposal(); document.querySelector('#graphics [data-v=low]').click();`);
  assert.equal(await b.value('shadowDisposals'), 1);
  await checkLow();
  assert.deepEqual(b.errors, []);
});
