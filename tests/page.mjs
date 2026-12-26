// Opens a page of the project from disk in a headless Chromium, for the browser tests.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../tools/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Runs in the page before its own scripts. The game draws every graphics level while it loads, which takes most of the
// load on a computer without a graphics chip. This skips that drawing and stops the drawing loop before its first frame.
// Shaders still compile, a broken one is still reported, and what a test draws afterwards is drawn.
const skipLoadDraws = () => {
  let ready = false;
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
    const draw = gl[name];
    gl[name] = function (...args) { if (ready) draw.apply(this, args); };
  }
  // the game sets OTB once it is ready, just before it starts the loop
  Object.defineProperty(window, 'OTB', { configurable: true, set(game) {
    Object.defineProperty(window, 'OTB', { value: game, writable: true, configurable: true });
    game.hold(ready = true);
  } });
};

export async function openPage(file, { viewport } = {}) {
  const errors = [];
  const browser = await launch(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    // Three.js only logs a shader that does not compile, and leaves out what it draws.
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error' && /Shader Error/.test(params.args[0]?.value)) errors.push(params.args[0].value);
  });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  await send('Runtime.enable');
  await send('Page.enable'); // scripts added for a new document run only with this on
  let skipping = null;
  if (viewport) {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false });
  }
  const value = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return {
    errors, value, send, close: browser.close,
    async until(expression) {
      for (let i = 0; i < 600; i++) { if (await value(expression).catch(() => false)) return; await new Promise((r) => setTimeout(r, 100)); }
      assert.fail(`never true: ${expression}\n${errors.join('\n')}`);
    },
    // drawLoad: false loads without drawing (see skipLoadDraws), on this load and on reloads the page makes itself.
    async open(root = ROOT, hash = '#debug', { drawLoad = true } = {}) {
      await send('Page.navigate', { url: 'about:blank' });
      if (skipping) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: skipping });
      skipping = drawLoad ? null : (await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${skipLoadDraws})()` })).identifier;
      await send('Page.navigate', { url: pathToFileURL(join(root, file)).href + hash });
    },
  };
}

// A copy of the page and the files it needs, without some of them. The test t removes it at its end.
export function copyWithout(t, file, ...missing) {
  const copy = mkdtempSync(join(tmpdir(), 'page-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  for (const p of [file, 'models.js', 'game']) cpSync(join(ROOT, p), join(copy, p), { recursive: true });
  for (const p of missing) rmSync(join(copy, p));
  return copy;
}
