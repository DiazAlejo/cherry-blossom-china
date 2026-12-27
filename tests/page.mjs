// Opens a page of the project in a headless Chromium, through the address of a Vite server, for the browser tests.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launch } from '../tools/chromium.mjs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

// One Vite server serves the pages for every browser open in this process: the first open starts it, the last close stops it.
let serving = null, users = 0;
async function serve() {
  users++;
  serving ??= createServer({ root: ROOT, logLevel: 'error', clearScreen: false, server: { host: '127.0.0.1', port: 0 } }).then(async (vite) => { await vite.listen(); return vite; });
  return (await serving).resolvedUrls.local[0];
}
// The address of the Vite server for tests that drive their own browser. stop() ends it when the test is done.
export async function siteAddress() {
  const base = await serve();
  return { base, stop: release };
}

async function release() {
  if (--users) return;
  const vite = await serving; serving = null; await vite.close();
}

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

// Runs in a page before its own scripts, and leaves every picture blank for as long as the page is open. The frame loop, the
// shaders and all that the game decides still run. Without a graphics chip a drawn frame takes over a second, and whatever
// a test asks the page waits for that frame. For tests that look at no picture and need the game to run in real time.
export const NO_DRAWING = `(${() => {
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) gl[name] = () => {};
}})()`;

// draws: false opens every page in this window without drawing (see NO_DRAWING).
export async function openPage(file, { viewport, draws = true } = {}) {
  const errors = [];
  const base = await serve();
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
  if (!draws) await send('Page.addScriptToEvaluateOnNewDocument', { source: NO_DRAWING });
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
    errors, value, send,
    async close() { try { await browser.close(); } finally { await release(); } },
    async until(expression) {
      for (let i = 0; i < 600; i++) { if (await value(expression).catch(() => false)) return; await new Promise((r) => setTimeout(r, 100)); }
      assert.fail(`never true: ${expression}\n${errors.join('\n')}`);
    },
    // drawLoad: false loads without drawing (see skipLoadDraws), on this load and on reloads the page makes itself.
    async open(hash = '#debug', { drawLoad = true } = {}) {
      await send('Page.navigate', { url: 'about:blank' });
      if (skipping) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: skipping });
      skipping = drawLoad ? null : (await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${skipLoadDraws})()` })).identifier;
      await send('Page.navigate', { url: new URL(file, base).href + hash });
    },
  };
}
