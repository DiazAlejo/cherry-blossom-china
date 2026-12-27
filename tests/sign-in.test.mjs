// Intent: "The game first shows Sign in with Google, with a Continue as guest option. Signed-in players save their look to the
// account. Guests get a profile with a searchable name#1234 they can change, and a one-time code to link another device":
// two browsers against the real local server. Google itself is stood in for by keys made here; its button is not pressed.
// Run: node --test tests/sign-in.test.mjs, after `npm ci` in backend/. Needs Playwright's Chromium and the internet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';
import { startServer } from '../backend/test/server.ts';
import { CLIENT_ID, idToken, serveKeys } from '../backend/test/google-stand-in.ts';

let keys, server, ann, bo;
before(async () => {
  keys = await serveKeys();
  server = await startServer({ GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_KEYS_URL: keys.url });
  process.env.GAME_SERVER = server.url;
  [ann, bo] = await Promise.all([1, 2].map(() => openPage('hub.html', { draws: false })));
});
after(async () => { await Promise.all([ann?.close(), bo?.close()]); await server?.stop(); await keys?.stop(); });

const load = async (page) => { await page.open(); await page.until(`document.querySelector('#veil')?.classList.contains('gone')`); };
const screen = (page) => page.value(`[...document.querySelectorAll('#menu .screen')].filter((s) => s.offsetParent).map((s) => s.id).join()`);
const press = (page, selector) => page.value(`document.querySelector('${selector}').click()`);
const send = (page, form, text) => page.value(`(() => { const f = document.querySelector('${form}'); f.querySelector('input').value = ${JSON.stringify(text)}; f.querySelector('button').click(); })()`);
const text = (page, selector) => page.value(`document.querySelector('${selector}').textContent`);
const key = (page, type, code) => page.value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
/** Where the server has the player, along the ground. */
const place = (page) => page.value('[HUB.others.net.predictor.state.x, HUB.others.net.predictor.state.z]');
const said = (page, words) => page.until(`document.querySelector('#profilesay').textContent === ${JSON.stringify(words)}`);
const inHub = (page) => page.until('!!HUB.others.net?.predictor?.state');
const guest = async (page) => { await press(page, '#asguest'); await page.until(`document.querySelector('#title').offsetParent`); await inHub(page); return text(page, '#whoami'); };
/** The browser as it is on a computer that never opened the game. */
const forget = async (page) => { await page.value('localStorage.clear()'); await load(page); };
/** What Google's button hands to the page, for the person with this Google id. */
const google = (page, sub) => page.value(`void account.signIn('/api/google', { credential: '${idToken({ sub })}' })`);

test('a guest gets a profile, is in the hub with others, and is remembered', async () => {
  await Promise.all([load(ann), load(bo)]);
  assert.equal(await screen(ann), 'signin');
  assert.equal(await ann.value(`document.querySelector('#asguest').innerText.toLowerCase()`), 'continue as guest');
  const [anns, bos] = await Promise.all([guest(ann), guest(bo)]);
  for (const tag of [anns, bos]) assert.match(tag, /^[A-Za-z ]+#\d{4}$/);
  assert.notEqual(anns, bos);
  await ann.until(`[...HUB.others.seats.values()].some((c) => c.called === '${bos.split('#')[0]}')`);

  await load(ann);
  assert.equal(await screen(ann), 'title');
  assert.equal(await text(ann, '#whoami'), anns);
  await inHub(ann);
});

test('a guest changes name where they stand, rude names are refused, and others see and find the new one', async () => {
  const before = await text(ann, '#whoami');
  // Down the temple steps, away from where a player who arrives anew is put.
  await press(ann, '#enter');
  await key(ann, 'keydown', 'KeyW');
  await ann.until('HUB.others.net.predictor.state.z < -2');
  await key(ann, 'keyup', 'KeyW');
  await ann.until('Math.hypot(HUB.me.vx, HUB.me.vz) < 0.01');
  const stood = await place(ann);
  await ann.value('menu.pause()');
  await press(ann, '#openprofile');
  await send(ann, '#rename', 'Sh1thead');
  await ann.until(`document.querySelector('#profilesay').textContent`);
  assert.equal(await text(ann, '#whoami'), before);
  await send(ann, '#rename', 'Ines Rivera');
  await ann.until(`document.querySelector('#whoami').textContent.startsWith('Ines Rivera#')`);
  const tag = await text(ann, '#whoami');
  await bo.until(`[...HUB.others.seats.values()].some((c) => c.called === 'Ines Rivera')`);
  await inHub(ann);
  const now = await place(ann);
  assert.ok(Math.hypot(now[0] - stood[0], now[1] - stood[1]) < 0.3, `stood at ${stood}, then at ${now}`);
  assert.equal(await ann.value('HUB.others.said'), '');
  await press(bo, '#openprofile');
  await send(bo, '#findplayer', tag.toLowerCase());
  await bo.until(`document.querySelector('#profilesay').textContent.startsWith('Found ${tag}.')`);
});

test('a link code brings the profile to another browser once', async () => {
  const tag = await text(ann, '#whoami');
  await press(ann, '#makecode');
  await ann.until(`document.querySelector('#linkcode').textContent`);
  const code = await text(ann, '#linkcode');
  await forget(bo);
  await send(bo, '#signcode', code);
  await bo.until(`document.querySelector('#title').offsetParent`);
  assert.equal(await text(bo, '#whoami'), tag);
  await forget(bo);
  await send(bo, '#signcode', code);
  await bo.until(`!['', 'Signing in…'].includes(document.querySelector('#signsay').textContent)`);
  assert.equal(await screen(bo), 'signin');
});

test('signing in with Google keeps the guest, and the vest follows the account to another browser', async () => {
  const tag = await text(ann, '#whoami');
  await google(ann, '110169484474386276334');
  await said(ann, `This device now has the profile ${tag}.`);
  assert.equal(await text(ann, '#profilekind'), 'Signed in with Google');
  await press(ann, '#profileback');
  await press(ann, '#vest [data-v=sakura]');
  await ann.until(`account.me.vest === 'sakura'`);

  // Bo is in the hub as a guest, and changes to the player the account already has.
  await guest(bo);
  await google(bo, '110169484474386276334');
  await bo.until(`document.querySelector('#whoami').textContent === '${tag}'`);
  await bo.until(`HUB.others.net?.roster.get(HUB.others.net.slot)?.name === 'Ines Rivera'`);
  assert.equal(await bo.value('HUB.others.said'), '');
  assert.equal(await bo.value(`document.querySelector('#vest [aria-pressed=true]').dataset.v`), 'sakura');

  await press(bo, '#openprofile');
  await press(bo, '#signout');
  await bo.until(`document.querySelector('#signin').offsetParent`);
  await load(bo);
  assert.equal(await screen(bo), 'signin');
  assert.deepEqual([...ann.errors, ...bo.errors], []);
});
