import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

// Approved pond and koi scopes: one water surface, no Low target, and a fresh capture after graphics recovery.
test('the hub captures its submerged school only on visible High and rebuilds the capture on reload', async (t) => {
  const b = await openPage('hub.html', { viewport: { width: 1280, height: 720 } });
  t.after(() => b.close());
  await b.open('#debug&views', { beforeLoad: `(${() => {
    if (!sessionStorage.pondProbe) {
      sessionStorage.pondProbe = 'started';
      localStorage.setItem('park-settings', JSON.stringify({ graphics: 'low', speed: '60', mute: true }));
    }
    const probe = window.pondProbe = { born: performance.timeOrigin, frames: [], created: 0, disposed: 0, halfDepthAllocations: 0, worldDraws: 0 };
    const targetIds = new WeakMap();
    const requestFrame = window.requestAnimationFrame.bind(window);
    let previous, clock = performance.now();
    // Fix the animation step so software rendering cannot trigger adaptive resolution mid-assertion.
    window.requestAnimationFrame = (callback) => requestFrame((now) => {
      if (previous !== now) { previous = now; clock += 1000 / 60; }
      callback(clock);
    });
    const textureSizes = new WeakMap(), halfDepthBuffers = new WeakSet();
    const webgl = WebGL2RenderingContext.prototype;
    for (const name of ['texImage2D', 'texStorage2D']) {
      const allocate = webgl[name];
      webgl[name] = function (...args) {
        const result = allocate.apply(this, args);
        if (args[0] === this.TEXTURE_2D && (name === 'texStorage2D' || (args.length >= 9 && args[1] === 0))) {
          const texture = this.getParameter(this.TEXTURE_BINDING_2D);
          if (texture) textureSizes.set(texture, args.slice(3, 5));
        }
        return result;
      };
    }
    const attach = webgl.framebufferTexture2D;
    webgl.framebufferTexture2D = function (target, attachment, kind, texture, mip) {
      const result = attach.call(this, target, attachment, kind, texture, mip);
      const size = texture && textureSizes.get(texture);
      if (attachment === this.DEPTH_ATTACHMENT && size &&
          size[0] === Math.floor(this.drawingBufferWidth / 2) && size[1] === Math.floor(this.drawingBufferHeight / 2)) {
        const binding = target === this.READ_FRAMEBUFFER ? this.READ_FRAMEBUFFER_BINDING : this.DRAW_FRAMEBUFFER_BINDING;
        const buffer = this.getParameter(binding);
        if (buffer && !halfDepthBuffers.has(buffer)) {
          halfDepthBuffers.add(buffer);
          probe.halfDepthAllocations++;
        }
      }
      return result;
    };
    const install = () => {
      if (typeof hub === 'undefined' || !hub.renderer) return requestAnimationFrame(install);
      const { renderer, camera, scene } = hub;
      const { shadowMap } = renderer, gl = renderer.getContext();
      const render = renderer.render, compile = renderer.compileAsync;
      let water, started = false, passes = [], surface, worldKoi;
      const readCapture = () => {
        const { captured, colorMap, depthMap } = water.material.uniforms;
        return { captured: captured.value, clear: !colorMap.value && !depthMap.value };
      };
      renderer.compileAsync = function (stage, eye, ...rest) {
        if (stage === scene && !started) {
          hub.orbit.update = () => {};
          camera.position.set(20.4, 3.4, -14.8);
          camera.lookAt(12.1, 0.55, -11.1);
          water = scene.getObjectByName('eastMaplePond');
          probe.surfaceCount = scene.children.filter((item) => item.name === 'eastMaplePond' || item.name === 'eastPond.basin').length;
          water.onAfterRender = () => {
            const { colorMap, depthMap } = water.material.uniforms;
            const state = readCapture();
            const bound = (name, texture) => {
              const program = gl.getParameter(gl.CURRENT_PROGRAM);
              const unit = gl.getUniform(program, gl.getUniformLocation(program, name));
              const active = gl.getParameter(gl.ACTIVE_TEXTURE);
              gl.activeTexture(gl.TEXTURE0 + unit);
              const actual = gl.getParameter(gl.TEXTURE_BINDING_2D);
              gl.activeTexture(active);
              return actual != null && actual === renderer.properties.get(texture).__webglTexture;
            };
            surface = { ...state, fresh: state.captured && passes.some(({ target, drawn }) =>
              drawn && target.texture === colorMap.value && target.depthTexture === depthMap.value) &&
              bound('colorMap', colorMap.value) && bound('depthMap', depthMap.value) };
          };
          hub.koi.mesh.onAfterRender = (_renderer, stage) => {
            if (stage === scene) worldKoi = hub.koi.mesh.count;
          };
          hub.canvas.addEventListener('webglcontextlost', () => {
            const worldDraws = probe.worldDraws;
            requestAnimationFrame(() => {
              probe.loss = { ...readCapture(), disposed: probe.disposed, worldDraws };
            });
          });
          started = true;
        }
        return compile.call(this, stage, eye, ...rest);
      };
      renderer.render = function (stage, eye) {
        const rt = this.getRenderTarget(), pending = shadowMap.needsUpdate;
        const koi = started && stage !== scene && stage.getObjectByName('eastPond.koi');
        if (rt && koi) {
          if (!targetIds.has(rt)) {
            targetIds.set(rt, ++probe.created);
            rt.addEventListener('dispose', () => probe.disposed++);
          }
          const framebuffer = this.properties.get(rt).__webglFramebuffer;
          const bound = framebuffer != null && gl.getParameter(gl.FRAMEBUFFER_BINDING) === framebuffer;
          const pass = { target: rt, id: targetIds.get(rt), size: [rt.width, rt.height], shadows: shadowMap.enabled, pending, koi: koi.count,
            drawn: bound && halfDepthBuffers.has(framebuffer) && !gl.isContextLost() };
          const before = this.info.render.frame;
          const result = render.call(this, stage, eye);
          pass.drawn &&= this.info.render.frame > before && this.info.render.calls >= 2;
          passes.push(pass);
          return result;
        }
        const result = render.call(this, stage, eye);
        if (started && stage === scene) {
          probe.worldDraws++;
          if (probe.frames.length < 2) probe.frames.push({
            passes: passes.map(({ target, ...pass }) => pass),
            screen: rt === null, pending, consumed: !shadowMap.needsUpdate, surface, worldKoi, bindings: readCapture(),
          });
          passes = []; surface = worldKoi = undefined;
        }
        return result;
      };
    };
    requestAnimationFrame(install);
  }})()` });
  const { page, value, until } = b;
  const frames = () => until('!!window.HUB && pondProbe.frames.length >= 2');
  const current = () => value('pondProbe.frames[0]');
  const set = (level) => value(`document.querySelector('#graphics [data-v=${level}]').click(); pondProbe.frames.length = 0;`);
  const halfSize = () => value(`HUB.renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(0.5).floor().toArray()`);
  const empty = { captured: false, clear: true };

  await frames();
  const cold = await current();
  assert.equal(await value('pondProbe.created'), 0);
  assert.equal(await value('pondProbe.halfDepthAllocations'), 0);
  assert.equal(await value('pondProbe.surfaceCount'), 1);
  assert.deepEqual(cold.passes, []);
  assert.deepEqual(cold.surface, { ...empty, fresh: false });
  assert.equal(cold.worldKoi, 5);

  await set('high');
  await value('HUB.renderer.shadowMap.needsUpdate = true; pondProbe.frames.length = 0;');
  await frames();
  const high = await current();
  assert.deepEqual(high.passes, [{ size: await halfSize(), shadows: false, pending: true, koi: 12, drawn: true, id: 1 }]);
  assert.equal(high.worldKoi, undefined);
  assert.equal(high.screen && high.pending && high.consumed, true);
  assert.deepEqual(high.surface, { captured: true, clear: false, fresh: true });
  assert.equal(await value('pondProbe.created'), 1);
  assert.equal(await value('pondProbe.halfDepthAllocations'), 1);
  assert.equal(await value('pondProbe.frames[1].passes[0].id'), high.passes[0].id);

  await value('HUB.camera.lookAt(30, 3.4, -15); pondProbe.frames.length = 0;');
  await frames();
  const away = await current();
  assert.deepEqual(away.passes, []);
  assert.deepEqual(away.bindings, empty);

  const oldSize = high.passes[0].size;
  await page.setViewportSize({ width: 1024, height: 600 });
  await value('HUB.camera.lookAt(12.1, 0.55, -11.1); pondProbe.frames.length = 0;');
  await frames();
  const resized = (await current()).passes[0];
  assert.notDeepEqual(resized.size, oldSize);
  assert.deepEqual(resized.size, await halfSize());
  assert.equal(resized.id, high.passes[0].id);
  assert.equal(await value('pondProbe.created'), 1);

  const beforeLow = await value('pondProbe.disposed');
  await set('low');
  await frames();
  assert.deepEqual((await current()).bindings, empty);
  assert.deepEqual((await current()).passes, []);
  assert.equal(await value('pondProbe.disposed'), beforeLow + 1);

  await set('high');
  await frames();
  assert.equal(await value('pondProbe.created'), 2);
  assert.notEqual((await current()).passes[0].id, high.passes[0].id);
  const beforeLoss = await value('({ born: pondProbe.born, disposed: pondProbe.disposed })');
  await value(`HUB.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()`);
  const reload = page.getByRole('button', { name: 'Reload the hub' });
  await reload.waitFor();
  await until('!!pondProbe.loss');
  assert.deepEqual(await value('pondProbe.loss'), await value(`({ captured: false, clear: true,
    disposed: ${beforeLoss.disposed + 1}, worldDraws: pondProbe.worldDraws })`));

  await Promise.all([page.waitForEvent('framenavigated', { predicate: (frame) => frame === page.mainFrame() }), reload.click()]);
  await frames();
  assert.notEqual(await value('pondProbe.born'), beforeLoss.born);
  assert.equal(await value("performance.getEntriesByType('navigation')[0].type"), 'reload');
  assert.equal(await value('pondProbe.created'), 1);
  assert.equal(await value('pondProbe.halfDepthAllocations'), 1);
  assert.deepEqual((await current()).surface, { captured: true, clear: false, fresh: true });
  assert.deepEqual(b.errors, []);
});
