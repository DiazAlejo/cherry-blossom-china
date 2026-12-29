// Opens a page of the project in a headless Chromium, through the address of a Vite server, for the browser tests.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchChromium } from '../tools/browser.mjs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

// One Vite server serves the pages for every browser open in this process: the first open starts it, the last close stops it.
// The pages find no multiplayer server, whatever else runs on this computer, unless a test names its own in GAME_SERVER first.
process.env.GAME_SERVER ??= 'http://127.0.0.1:1';
let serving = null, users = 0, cacheDir = null;
async function serve() {
  users++;
  // Each test process has its own dependency cache: two processes that share one cache race to rename its
  // optimized dependencies, and the loser's page never loads (ENOTEMPTY on node_modules/.vite/deps).
  if (!serving) cacheDir = mkdtempSync(join(tmpdir(), 'vite-cache-'));
  serving ??= createServer({ root: ROOT, cacheDir, logLevel: 'error', clearScreen: false, server: { host: '127.0.0.1', port: 0 } }).then(async (vite) => { await vite.listen(); return vite; });
  return (await serving).resolvedUrls.local[0];
}
// The address of the Vite server for tests that drive their own browser. stop() ends it when the test is done.
export async function siteAddress() {
  const base = await serve();
  return { base, stop: release };
}

async function release() {
  if (--users) return;
  const vite = await serving; serving = null; await vite.close(); rmSync(cacheDir, { recursive: true, force: true }); cacheDir = null;
}

// TRACE_DIR set (the CI workflow sets it) keeps a Playwright trace of every page, to upload when a test fails.
const TRACE_DIR = process.env.TRACE_DIR;
let traces = 0;

// Runs in each page before its own scripts. A page's options come from its window name, which a page keeps across its own
// loads, so open() sets them before each load. The options are beforeLoad, source run before the page's scripts, and
// skipDraws. The game draws every graphics level while it loads, which takes most of the load on a computer without a
// graphics chip. skipDraws skips that drawing and stops the drawing loop before its first frame.
// Shaders still compile, a broken one is still reported, and what a test draws afterwards is drawn.
function setup() {
  let options = {};
  try { options = JSON.parse(window.name) ?? {}; } catch { options = {}; }
  if (options.beforeLoad) new Function(options.beforeLoad)();
  if (!options.skipDraws) return;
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
}

// Runs in a page before its own scripts, and leaves every picture blank for as long as the page is open. The frame loop, the
// shaders and all that the game decides still run. Without a graphics chip a drawn frame takes over a second, and whatever
// a test asks the page waits for that frame. For tests that look at no picture and need the game to run in real time.
// The online suite still runs its pages through tools/chromium.mjs, which takes this same source as a string.
export const NO_DRAWING = `(${() => {
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) gl[name] = () => {};
}})()`;

// draws: false opens every page in this window without drawing (see NO_DRAWING).
export async function openPage(file, { viewport, draws = true, backForwardCache = false } = {}) {
  const errors = [];
  const base = await serve();
  // A Chromium of its own for each page, as the hand-written driver started one per page.
  const browser = await launchChromium({ backForwardCache });
  const context = await browser.newContext(viewport
    ? { viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.deviceScaleFactor ?? 1 }
    : { viewport: null });
  let cdp = null;
  try {
    await context.addInitScript(setup);
    if (!draws) await context.addInitScript({ content: NO_DRAWING });
    if (TRACE_DIR) await context.tracing.start({ screenshots: false, snapshots: false });
    const page = await context.newPage();
    // Uncaught errors, and the shader errors Three.js logs without throwing: it only logs a shader that does not compile.
    page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    page.on('console', (m) => { if (m.type() === 'error' && /Shader Error/.test(m.text())) errors.push(m.text()); });
    const value = (expression) => page.evaluate(expression);
    const go = (url) => page.goto(url, { waitUntil: 'commit' });
    return {
      errors, page, value, go, mouse: page.mouse, keyboard: page.keyboard,
      // Under reduced motion the page's own media query answers, as a computer set to it does.
      reducedMotion: (on) => page.emulateMedia({ reducedMotion: on ? 'reduce' : null }),
      // Sets the size of the page and, with deviceScaleFactor, its pixel density. A page's density has no other setter
      // in Playwright, so this uses the Chromium session of the same page.
      async viewport({ width, height, deviceScaleFactor = 1 }) {
        cdp ??= await context.newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
      },
      // Playwright's mouse has no side buttons, so the press of one goes through the page's Chromium session.
      async sideButtonPress(x, y) {
        cdp ??= await context.newCDPSession(page);
        for (const type of ['mousePressed', 'mouseReleased']) {
          await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'back', buttons: type === 'mousePressed' ? 8 : 0, clickCount: 1 });
        }
      },
      async resetViewport() {
        cdp ??= await context.newCDPSession(page);
        await cdp.send('Emulation.clearDeviceMetricsOverride');
      },
      async close() {
        try {
          if (TRACE_DIR) {
            mkdirSync(TRACE_DIR, { recursive: true });
            await context.tracing.stop({ path: join(TRACE_DIR, `${basename(process.argv[1] ?? 'page', '.mjs')}-${process.pid}-${++traces}.zip`) });
          }
          await browser.close();
        } finally { await release(); }
      },
      // Up to 600 polls, each with its own round trip to the page, as before: a busy computer can take longer than a fixed
      // timeout would allow for the same wait.
      async until(expression) {
        for (let i = 0; i < 600; i++) { if (await value(expression).catch(() => false)) return; await new Promise((r) => setTimeout(r, 100)); }
        assert.fail(`never true: ${expression}\n${errors.join('\n')}`);
      },
      // drawLoad: false loads without drawing (see setup), on this load and on reloads the page makes itself.
      // beforeLoad: source run in the page before its scripts, on this load and on reloads the page makes itself.
      async open(hash = '#debug', { drawLoad = true, beforeLoad } = {}) {
        // about:blank first, so a change of hash alone still loads the page again.
        await go('about:blank');
        await page.evaluate((options) => { window.name = JSON.stringify(options); }, { skipDraws: !drawLoad, beforeLoad });
        await go(new URL(file, base).href + hash);
      },
    };
  } catch (e) {
    await browser.close();
    await release();
    throw e;
  }
}
