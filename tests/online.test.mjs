// Intent: the walking match's ask that two browser windows walk in one local match at 0, 80 and 120 ms added ping,
// with no visible jumps at 80 ms without loss, and that a ticket opens one connection only.
// Run: node --test tests/online.test.mjs, after `npm ci` in backend/. Needs Playwright's Chromium and the internet.
// RECORD=<folder> also writes the measured numbers there, and each window's frames while 80 ms is walked.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../tools/chromium.mjs';
import { call, joinMatch, signIn, socketUrl } from '../backend/tools/client.ts';
import { startBot } from '../backend/tools/sim.ts';
import { startServer } from '../backend/test/server.ts';

const PAGE = pathToFileURL(fileURLToPath(new URL('../index.html', import.meta.url))).href;
const RECORD = process.env.RECORD;
const SPRINT = 6.1; // metres a second, the fastest anyone moves here
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let server, named = 0;
const windows = [];

async function openWindow(name) {
  const errors = [];
  let onFrame = null;
  const browser = await launch((m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Page.screencastFrame') onFrame?.(m.params);
  });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false });
  const value = async (expression) => {
    const answer = await send('Runtime.evaluate', { expression, returnByValue: true });
    assert.ok(!answer.exceptionDetails, `${expression}: ${answer.exceptionDetails?.exception?.description}`);
    return answer.result.value;
  };
  const until = async (expression) => {
    for (let i = 0; i < 600; i++) { if (await value(expression).catch(() => false)) return; await wait(100); }
    assert.fail(`${name} never true: ${expression}\n${errors.join('\n')}`);
  };
  const film = async (folder) => {
    mkdirSync(folder, { recursive: true });
    const frames = [];
    onFrame = ({ data, metadata, sessionId: frame }) => {
      const file = `${String(frames.length).padStart(5, '0')}.jpg`;
      writeFileSync(join(folder, file), Buffer.from(data, 'base64'));
      frames.push({ file, at: metadata.timestamp });
      send('Page.screencastFrameAck', { sessionId: frame }).catch(() => {});
    };
    await send('Page.startScreencast', { format: 'jpeg', quality: 80 });
    return async () => { await send('Page.stopScreencast'); onFrame = null; writeFileSync(join(folder, 'frames.json'), JSON.stringify(frames)); };
  };
  return { name, errors, send, value, until, film, close: () => browser.close() };
}

before(async () => {
  // A page opened from disk names "null" as its origin.
  server = await startServer({ ALLOWED_ORIGINS: 'null' });
  windows.push(await openWindow('left'), await openWindow('right'));
});
after(async () => {
  await Promise.all(windows.map((w) => w.close()));
  await server.stop();
  if (RECORD) writeFileSync(join(RECORD, 'numbers.json'), JSON.stringify(results, null, 2));
});

// Sign-ins are limited by address, so each test player has their own.
const account = () => signIn(server.url, `walker-${++named}`, server.key, { 'CF-Connecting-IP': `10.1.0.${named}` });

/** Two windows and four simulated players, matched and on the field. */
async function match(hash) {
  const players = [];
  for (let i = 0; i < 6; i++) players.push(await account());
  for (const w of windows) {
    await w.send('Page.navigate', { url: 'about:blank' });
    await w.send('Page.navigate', { url: `${PAGE}#${hash}` });
    await w.until(`!!window.OTB && !document.querySelector('#play').disabled`);
  }
  // Asked for in turn first, so that the two windows are on opposite teams and face each other.
  for (const p of players.slice(0, 2)) await call(server.url, 'POST', '/api/queue', {}, p.token);
  const bots = Promise.all(players.slice(2).map((p, i) => startBot(server.url, 'match', p, i)));
  const places = await Promise.all(players.slice(0, 2).map((p) => joinMatch(server.url, p)));
  for (const [i, w] of windows.entries()) {
    await w.value(`location.hash = ${JSON.stringify(`#${hash}&room=${socketUrl(server.url, places[i].ticket)}`)};
      document.querySelector('#toggle [data-m=game]').click(); document.querySelector('#play').click()`);
  }
  return { players, bots: await bots };
}

const key = (w, type, code) => w.value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
const hold = async (code, ms) => {
  await Promise.all(windows.map((w) => key(w, 'keydown', code)));
  await wait(ms);
  await Promise.all(windows.map((w) => key(w, 'keyup', code)));
};

/** Notes, every drawn frame, where this window draws itself and the other window's player. */
const sample = (w, other) => w.value(`window.seen = []; (function note(t) {
  const c = OTB.online.seats[${other}];
  if (c) seen.push([t, OTB.me.x, OTB.me.z, c.x, c.z]);
  if (window.seen.length < 5000) requestAnimationFrame(note);
})(performance.now())`);

const round = (v) => Math.round(v * 1000) / 1000;
/** The longest step between two frames, and how far it is beyond what running could cover in that time. */
function steps(rows, at) {
  let longest = 0, excess = 0;
  for (let i = 1; i < rows.length; i++) {
    const moved = Math.hypot(rows[i][at] - rows[i - 1][at], rows[i][at + 1] - rows[i - 1][at + 1]);
    longest = Math.max(longest, moved);
    excess = Math.max(excess, moved - SPRINT * (rows[i][0] - rows[i - 1][0]) / 1000);
  }
  return { longest: round(longest), beyondSprint: round(excess) };
}

for (const lag of [0, 80, 120]) {
  test(`two windows walk in one match at ${lag} ms added ping`, async (t) => {
    const { bots } = await match(`debug&lag=${lag}`);
    t.after(() => bots.forEach((b) => b.stop()));
    for (const w of windows) await w.until(`OTB.game.phase === 'live' && !!OTB.net?.predictor?.state`);
    const slots = await Promise.all(windows.map((w) => w.value('OTB.net.slot')));
    const from = await Promise.all(windows.map((w) => w.value('[OTB.me.x, OTB.me.z]')));
    const stops = RECORD && lag === 80 ? await Promise.all(windows.map((w) => w.film(join(RECORD, w.name)))) : [];
    for (const [i, w] of windows.entries()) await sample(w, slots[1 - i]);
    await hold('KeyW', 2500);
    await hold('KeyD', 900);
    await hold('KeyA', 1800);
    await hold('KeyW', 1200);
    await wait(2000);
    await Promise.all(stops.map((stop) => stop()));

    const own = await Promise.all(windows.map((w) => w.value('[OTB.me.x, OTB.me.z]')));
    for (const [i, w] of windows.entries()) {
      const rows = await w.value('seen');
      const numbers = await w.value(`({ pingMs: OTB.net.rttMs, largestCorrectionM: OTB.net.predictor.largestCorrection,
        withoutFreshDataS: OTB.net.staleMs / 1000, readout: document.querySelector('#netstat').textContent })`);
      const theirs = await w.value(`(c => [c.x, c.z])(OTB.online.seats[${slots[1 - i]}])`);
      const frames = rows.slice(1).map((row, k) => row[0] - rows[k][0]).sort((a, b) => a - b);
      const result = { addedPingMs: lag, window: w.name, ...numbers, ownSteps: steps(rows, 1), otherSteps: steps(rows, 3),
        frames: rows.length, medianFrameMs: round(frames[frames.length >> 1]),
        walkedM: round(Math.hypot(own[i][0] - from[i][0], own[i][1] - from[i][1])),
        otherDrawnOffByM: round(Math.hypot(theirs[0] - own[1 - i][0], theirs[1] - own[1 - i][1])) };
      results.push(result);
      t.diagnostic(JSON.stringify(result));

      assert.ok(result.walkedM > 5, `${w.name} walked ${result.walkedM} m`);
      assert.ok(result.otherDrawnOffByM < 0.05, `${w.name} draws the other ${result.otherDrawnOffByM} m from where they stand`);
      assert.ok(result.pingMs >= lag && result.pingMs < lag + 80, `ping ${result.pingMs}`);
      assert.ok(result.largestCorrectionM < 0.1, `corrected by ${result.largestCorrectionM} m`);
      // A quarter metre more than sprinting is a visible jump.
      assert.ok(result.ownSteps.beyondSprint < 0.25, `own jump of ${result.ownSteps.beyondSprint} m`);
      assert.ok(result.otherSteps.beyondSprint < 0.25, `other jump of ${result.otherSteps.beyondSprint} m`);
      assert.match(result.readout, /^Ping \d+ ms · correction [\d.]+ m, largest [\d.]+ m · without fresh data [\d.]+ s$/);
      assert.deepEqual(w.errors, []);
    }
  });
}

test('a line with jitter and held-up packets stays connected and says how long it had nothing fresh', async (t) => {
  const { bots } = await match('debug&lag=80&jitter=20&hold=300');
  t.after(() => bots.forEach((b) => b.stop()));
  for (const w of windows) await w.until(`OTB.game.phase === 'live' && !!OTB.net?.predictor?.state`);
  await hold('KeyW', 6000);
  for (const w of windows) {
    const numbers = await w.value(`({ connected: !!OTB.net, withoutFreshDataS: OTB.net?.staleMs / 1000, largestCorrectionM: OTB.net?.predictor.largestCorrection })`);
    results.push({ addedPingMs: 80, jitterMs: 20, holdMs: 300, window: w.name, ...numbers });
    t.diagnostic(JSON.stringify(numbers));
    assert.ok(numbers.connected, `${w.name} lost the match`);
    assert.ok(numbers.withoutFreshDataS > 0.1, `${w.name} went ${numbers.withoutFreshDataS} s without fresh data`);
  }
});

test('a lost connection goes back to offline play and its ticket is not used again', async (t) => {
  const { players, bots } = await match('debug');
  t.after(() => bots.forEach((b) => b.stop()));
  const [w] = windows;
  await w.until('!!OTB.net?.predictor?.state');
  // The same player connecting again, with a new ticket, makes the server close the window's connection.
  const again = await joinMatch(server.url, players[0]);
  const other = new WebSocket(socketUrl(server.url, again.ticket));
  t.after(() => other.close());
  await w.until('OTB.net === null');
  assert.match(await w.value(`document.querySelector('#feed').textContent`), /The online match closed\. Playing offline/);
  assert.equal(await w.value(`document.querySelector('#netstat')`), null);
  assert.equal(await w.value('OTB.online.join(), OTB.net'), null);
  assert.deepEqual(w.errors, []);
});
