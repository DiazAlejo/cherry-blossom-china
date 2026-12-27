// Intent: "Show other players in the hub, at most 15 per hub, with the server using the real hub shape": two browser
// windows in one local hub see each other arrive, walk and leave, in the vest each chose, and both stop at the real walls.
// Run: node --test tests/hub-online.test.mjs, after `npm ci` in backend/. Needs Playwright's Chromium and the internet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, siteAddress } from './page.mjs';
import { joinHub, signIn, socketUrl } from '../backend/tools/client.ts';
import { startServer } from '../backend/test/server.ts';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let server, site, ann, bo;
before(async () => {
  site = await siteAddress();
  server = await startServer({ ALLOWED_ORIGINS: new URL(site.base).origin }); // the pages come from Vite's address
  [ann, bo] = await Promise.all([1, 2].map(() => openPage('hub.html', { draws: false })));
});
after(async () => { await Promise.all([ann?.close(), bo?.close()]); await server?.stop(); await site?.stop(); });

async function enter(page, name) {
  const { ticket } = await joinHub(server.url, await signIn(server.url, name, server.key));
  await page.open(`#debug&room=${socketUrl(server.url, ticket)}`);
  await page.until(`!!window.HUB?.others.net?.predictor?.state && document.querySelector('#veil').classList.contains('gone')`);
  await page.value(`document.querySelector('#enter').click()`);
}
const key = (page, type, code) => page.value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
const place = (page) => page.value('[HUB.me.x, HUB.me.y, HUB.me.z]');
/** Where a page draws the one other player, with their name and the vest's paint. */
const drawn = (page) => page.value(`(() => { const o = HUB.others, [[slot, c]] = o.seats; return { at: [c.x, c.y, c.z], shown: c.root.visible, name: o.net.roster.get(slot).name, paint: c.paint.c.value[FIG.vestSlots[0]].toArray().slice(0, 3) }; })()`);
const paintOf = (page, vest) => page.value(`FIG.vests.${vest}.colors[0]`);
const near = (a, b, metres, what) => assert.ok(Math.hypot(...a.map((v, i) => v - b[i])) < metres, `${what}: ${a} against ${b}`);

test('two players see each other arrive, walk to the real walls, change vest and leave', async () => {
  await enter(ann, 'Ann');
  assert.equal(await ann.value('HUB.others.seats.size'), 0);
  near(await place(ann), [0, 0.5, 1.1], 0.01, 'the first place is where the page starts');
  await enter(bo, 'Bo');
  for (const page of [ann, bo]) await page.until('[...HUB.others.seats.values()].some((c) => c.root.visible)');
  const bos = await drawn(ann);
  assert.equal(bos.name, 'Bo');
  assert.equal((await drawn(bo)).name, 'Ann');
  near(bos.at, await place(bo), 0.05, 'Ann draws Bo where Bo stands');

  // Bo runs down the temple steps to the wall west of the arena entrance, and Ann sees it all from the title.
  await ann.value(`menu.pause()`);
  await bo.value('HUB.me.yaw = 0.6');
  await key(bo, 'keydown', 'ShiftLeft');
  await key(bo, 'keydown', 'KeyW');
  await wait(6000);
  await key(bo, 'keyup', 'KeyW');
  await key(bo, 'keyup', 'ShiftLeft');
  await wait(1000);
  const at = await place(bo);
  // The boundary wall's middle is at z -17.6 and it is 0.25 m to each face; a walker is 0.34 m from middle to side.
  assert.ok(Math.abs(at[2] - -17.01) < 0.01 && at[1] === 0, `Bo stopped at ${at}`);
  near((await drawn(ann)).at, at, 0.05, 'Ann draws Bo at the wall');
  assert.ok(await bo.value('HUB.others.net.predictor.largestCorrection') < 0.5);

  await bo.value(`document.querySelector('#vest [data-v=sakura]').click()`);
  const sakura = await paintOf(ann, 'sakura');
  await ann.until(`(() => { const [c] = HUB.others.seats.values(), v = c.paint.c.value[FIG.vestSlots[0]]; return Math.abs(v.x - ${sakura[0]}) + Math.abs(v.y - ${sakura[1]}) + Math.abs(v.z - ${sakura[2]}) < 1e-4; })()`);

  // Closing the connection is the leave itself. Navigating away over http does not reach the other player promptly
  // (the same on untouched main served from http), so the test does not rely on it.
  await bo.value(`HUB.others.net.close()`);
  await ann.until('HUB.others.seats.size === 0');
  assert.deepEqual([...ann.errors, ...bo.errors], []);
});

test('a used ticket and a hub that closes leave the player walking alone, and say so', async () => {
  await enter(ann, 'Cai');
  const address = await ann.value('location.hash');
  await bo.open(address);
  await bo.until(`document.querySelector('#veil')?.classList.contains('gone')`);
  await bo.until('!HUB.others.net');
  await bo.value(`document.querySelector('#enter').click()`);
  await bo.until(`document.querySelector('#hint').textContent === 'Could not join the online hub. You are walking alone.'`);
  await key(bo, 'keydown', 'KeyW');
  await bo.until('HUB.me.z < -1');
  await key(bo, 'keyup', 'KeyW');

  // Watched from before the server goes: the line stays 6 seconds, and a busy computer can take longer to start a server.
  await Promise.all([server.restart(), ann.until(`document.querySelector('#hint').textContent === 'The online hub closed. You are walking alone.'`)]);
  await key(ann, 'keydown', 'KeyW');
  await ann.until('HUB.me.z < -1');
  await key(ann, 'keyup', 'KeyW');
  assert.deepEqual([...ann.errors, ...bo.errors], []);
});
