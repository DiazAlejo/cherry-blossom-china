// Intent: the hub and match show real loading steps, and the hub fetches the match files in idle time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { launchChromium } from '../tools/browser.mjs';
import { NO_DRAWING } from './page.mjs';

test('reports actual model loading and warms the production match entry from the hub', { timeout: 90_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'game-loading-'));
  let server, browser;
  try {
    await build({ build: { outDir }, logLevel: 'error' });
    server = await preview({ build: { outDir }, logLevel: 'error', preview: { host: '127.0.0.1', port: 0, proxy: {} } });
    const base = server.resolvedUrls.local[0];
    browser = await launchChromium();
    const page = await browser.newPage();
    await page.addInitScript({ content: NO_DRAWING });
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route(/\/assets\/models-[^/]+\.bin$/, async route => { await held; await route.continue(); });
    const status = page.locator('#veil [role=status]');
    const prefetched = [];
    page.on('request', request => { if (request.headers()['sec-purpose'] === 'prefetch') prefetched.push(request.url()); });
    await page.goto(base + 'hub.html', { waitUntil: 'commit' });
    await page.waitForFunction(() => document.querySelector('#veil [role=status]')?.textContent === 'Loading soldiers and blasters…');
    assert.equal(await status.isVisible(), true);
    assert.deepEqual(prefetched, []);
    release();
    const matchEntry = await page.waitForRequest(r => /\/assets\/index-[^/]+\.js$/.test(r.url()));
    assert.equal(matchEntry.headers()['sec-purpose'], 'prefetch');
    assert.equal(await page.locator('#veil').getAttribute('aria-hidden'), 'true');

    await page.unrouteAll({ behavior: 'wait' });
    await page.goto(base + 'index.html#match&debug', { waitUntil: 'commit' });
    await page.waitForFunction(() => window.OTB?.app.ready);
    assert.equal(await page.locator('#veil').getAttribute('aria-hidden'), 'true');
    assert.equal(await page.locator('#veil').isVisible(), false);
    assert.equal(await page.locator('#hud').isVisible(), true);
  } finally {
    await browser?.close();
    await server?.close();
    await rm(outDir, { recursive: true, force: true });
  }
});
