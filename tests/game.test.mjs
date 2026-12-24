// Intent: the game plays the same when its code is split into separate files, and still opens straight from disk.
// Run: node --test tests/game.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../tools/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const errors = [];
let browser, send;

before(async () => {
  browser = await launch((m) => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  send = (method, params) => browser.send(method, params, sessionId);
  await send('Runtime.enable');
});
after(() => browser.close());

const value = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
const until = async (expression) => {
  for (let i = 0; i < 600; i++) { if (await value(expression).catch(() => false)) return; await new Promise((r) => setTimeout(r, 100)); }
  assert.fail(`never true: ${expression}\n${errors.join('\n')}`);
};
const open = async (root = ROOT) => {
  await send('Page.navigate', { url: 'about:blank' });
  await send('Page.navigate', { url: pathToFileURL(join(root, 'index.html')).href + '#debug' });
};
const ready = `!!window.OTB && !document.querySelector('#play').disabled`;
// The test stops the drawing loop and advances the game itself, so the computer's speed does not change what happens.
const play = (seconds) => value(`for (let i = 0; i < ${Math.round(seconds * 60)}; i++) OTB.step(1 / 60, false)`);
const click = (selector) => value(`document.querySelector('${selector}').click()`);
const key = (type, code) => value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
const text = (selector) => value(`document.querySelector('${selector}').textContent`);

test('walks the park, then plays a match from the countdown to a shot', async () => {
  await open();
  await until(ready);
  await value('OTB.hold(true)');

  await click('#enter');
  const from = await value('[OTB.me.x, OTB.me.z]');
  await key('keydown', 'KeyW');
  await play(2);
  await key('keyup', 'KeyW');
  const to = await value('[OTB.me.x, OTB.me.z]');
  assert.ok(Math.hypot(to[0] - from[0], to[1] - from[1]) > 3, `W walked from ${from} to ${to}`);

  await click('#toggle [data-m=game]');
  await click('#play');
  assert.equal(await value('OTB.game.phase'), 'count');
  await play(6);
  assert.equal(await value('OTB.game.phase'), 'live');
  assert.equal(await value('OTB.game.chars.length'), 6);

  assert.equal(await text('#gun .c'), 'Chronographed at 130 fps');
  await key('keydown', 'Enter');
  await play(1);
  await key('keyup', 'Enter');
  assert.match(await text('#gun .c'), /^Last shot \d+ fps at the muzzle$/);
  assert.deepEqual(errors, []);
});

test('keeps the mute setting after a reload', async () => {
  await open();
  await until(ready);
  await key('keydown', 'KeyM');
  assert.equal(await text('#mute'), 'Unmute');
  await open();
  await until(ready);
  assert.equal(await text('#mute'), 'Unmute');
  assert.deepEqual(errors, []);
});

test('says what to do when a game file is missing', async (t) => {
  const copy = mkdtempSync(join(tmpdir(), 'game-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  for (const p of ['index.html', 'models.js', 'game']) cpSync(join(ROOT, p), join(copy, p), { recursive: true });
  rmSync(join(copy, 'game/match/rules.js'));
  await open(copy);
  await until(`document.querySelector('#err')?.hidden === false`);
  assert.equal(await text('#err'), 'The game did not load. Keep the game folder beside index.html and reload.');
});

test('stops at the message when models.js is missing', async (t) => {
  const copy = mkdtempSync(join(tmpdir(), 'game-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  for (const p of ['index.html', 'game']) cpSync(join(ROOT, p), join(copy, p), { recursive: true });
  errors.length = 0;
  await open(copy);
  await until(`document.querySelector('#err')?.hidden === false`);
  // Long enough for the later files to have loaded and thrown, had the loader gone on to them.
  await new Promise((r) => setTimeout(r, 2000));
  assert.equal(await text('#err'), 'The players and blasters did not load. Keep models.js in the same folder as index.html and reload.');
  assert.equal(errors.length, 1, errors.join('\n'));
});
