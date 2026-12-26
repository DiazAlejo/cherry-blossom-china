// Intent: the walking match's ask that two browser windows walk in one local match at 0, 80 and 120 ms added ping,
// with no visible jumps at 80 ms without loss, and that a ticket opens one connection only. Also the movement part's
// ask that the online page can jump, slide, crouch, kneel, crawl and lean, including on frames shorter than one 60 Hz step.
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
  // Asked for in turn first, so that the two windows are on opposite teams and face each other.
  for (const p of players.slice(0, 2)) await call(server.url, 'POST', '/api/queue', {}, p.token);
  const bots = Promise.all(players.slice(2).map((p, i) => startBot(server.url, 'match', p, i)));
  const places = await Promise.all(players.slice(0, 2).map((p) => joinMatch(server.url, p)));
  // The room is in the address the window opens with, so the page builds that room's field.
  for (const [i, w] of windows.entries()) {
    await w.send('Page.navigate', { url: 'about:blank' });
    await w.send('Page.navigate', { url: `${PAGE}#${hash}&room=${socketUrl(server.url, places[i].ticket)}` });
    await w.until(`!!window.OTB && !document.querySelector('#play').disabled`);
    await w.value(`document.querySelector('#play').click()`);
  }
  return { players, bots: await bots };
}

const key = (w, type, code) => w.value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
const hold = async (code, ms) => {
  await Promise.all(windows.map((w) => key(w, 'keydown', code)));
  await wait(ms);
  await Promise.all(windows.map((w) => key(w, 'keyup', code)));
};

/**
 * Notes, after each frame the game draws, where this window draws itself and the other window's player. A busy
 * graphics chip makes the game skip frames, so a step is timed from one drawn frame to the next, not one refresh to
 * the next: your own player by the game's frame time, the other by the clock its place was read from.
 */
const sample = (w, other) => w.value(`(() => {
  window.seen = []; window.snapshotGapMs = 0;
  let drawn = last, heard = performance.now();
  OTB.net.onSnapshot = () => { const now = performance.now(); snapshotGapMs = Math.max(snapshotGapMs, now - heard); heard = now; };
  requestAnimationFrame(function note() {
    const c = OTB.online.seats[${other}];
    if (c && last !== drawn) { drawn = last; seen.push([last, OTB.me.x, OTB.me.z, performance.now(), c.x, c.z]); }
    if (seen.length < 5000) requestAnimationFrame(note);
  });
})()`);

const round = (v) => Math.round(v * 1000) / 1000;
/** The longest step between two drawn frames, and how far it is beyond what running could cover in that time. */
function steps(rows, at) {
  let longest = 0, excess = 0;
  for (let i = 1; i < rows.length; i++) {
    const moved = Math.hypot(rows[i][at + 1] - rows[i - 1][at + 1], rows[i][at + 2] - rows[i - 1][at + 2]);
    longest = Math.max(longest, moved);
    excess = Math.max(excess, moved - SPRINT * (rows[i][at] - rows[i - 1][at]) / 1000);
  }
  return { longest: round(longest), beyondSprint: round(excess) };
}

// The server saves at most a quarter second for a late player and drops what does not fit, by design. A walk in which
// a window waited longer than that for a snapshot says nothing about the line, so it is thrown away whatever it showed.
const STALL_MS = 250, WALKS = 3;

/** One match walked in both windows, and what each window measured. */
async function walk(t, lag) {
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
  const seen = await Promise.all(windows.map((w) => w.value('seen')));
  const longestFrame = seen.map((rows) => Math.round(Math.max(...rows.slice(1).map((row, k) => row[0] - rows[k][0]))));
  const measured = await Promise.all(windows.map(async (w, i) => {
    const rows = seen[i];
    const numbers = await w.value(`({ pingMs: OTB.net.rttMs, largestCorrectionM: OTB.net.predictor.largestCorrection,
      withoutFreshDataS: OTB.net.staleMs / 1000, longestSnapshotGapMs: Math.round(snapshotGapMs), readout: document.querySelector('#netstat').textContent })`);
    const theirs = await w.value(`(c => [c.x, c.z])(OTB.online.seats[${slots[1 - i]}])`);
    const frames = rows.slice(1).map((row, k) => row[0] - rows[k][0]).sort((a, b) => a - b);
    return { addedPingMs: lag, window: w.name, ...numbers, ownSteps: steps(rows, 0), otherSteps: steps(rows, 3),
      frames: rows.length, medianFrameMs: round(frames[frames.length >> 1]), longestFrameMs: longestFrame[i],
      walkedM: round(Math.hypot(own[i][0] - from[i][0], own[i][1] - from[i][1])),
      otherDrawnOffByM: round(Math.hypot(theirs[0] - own[1 - i][0], theirs[1] - own[1 - i][1])) };
  }));
  bots.forEach((b) => b.stop());
  return measured;
}

for (const lag of [0, 80, 120]) {
  test(`two windows walk in one match at ${lag} ms added ping`, async (t) => {
    let measured, stalled;
    for (let attempt = 1; attempt <= WALKS; attempt++) {
      measured = await walk(t, lag);
      stalled = measured.some((r) => r.longestSnapshotGapMs > STALL_MS);
      for (const result of measured) {
        results.push({ ...result, stalled });
        t.diagnostic(JSON.stringify({ ...result, stalled }));
      }
      if (!stalled) break;
    }
    assert.ok(!stalled, `snapshots stopped for more than ${STALL_MS} ms in all ${WALKS} walks`);

    for (const [i, w] of windows.entries()) {
      const result = measured[i];
      // A window that stops drawing sends nothing meanwhile, so the other one sees its player wait and then hop.
      const gap = `longest wait for a snapshot ${result.longestSnapshotGapMs} ms, longest frame ${result.longestFrameMs} ms here and ${measured[1 - i].longestFrameMs} ms in the other window`;
      assert.ok(result.walkedM > 5, `${w.name} walked ${result.walkedM} m, ${gap}`);
      assert.ok(result.otherDrawnOffByM < 0.05, `${w.name} draws the other ${result.otherDrawnOffByM} m from where they stand, ${gap}`);
      assert.ok(result.pingMs >= lag && result.pingMs < lag + 80, `ping ${result.pingMs}, ${gap}`);
      assert.ok(result.largestCorrectionM < 0.1, `corrected by ${result.largestCorrectionM} m, ${gap}`);
      // A quarter metre more than sprinting is a visible jump.
      assert.ok(result.ownSteps.beyondSprint < 0.25, `own jump of ${result.ownSteps.beyondSprint} m, ${gap}`);
      assert.ok(result.otherSteps.beyondSprint < 0.25, `other jump of ${result.otherSteps.beyondSprint} m, ${gap}`);
      assert.match(result.readout, /^Ping \d+ ms · correction [\d.]+ m, largest [\d.]+ m · without fresh data [\d.]+ s$/);
      assert.deepEqual(w.errors, []);
    }
  });
}

// Intent: each extra map plays online: the server names the room's field, and both windows build it and walk it.
test('matches take the fields in turn, and each window builds the one its room plays', async (t) => {
  const built = [];
  for (let i = 0; i < 4; i++) {
    const { bots } = await match('debug');
    t.after(() => bots.forEach((b) => b.stop()));
    for (const w of windows) await w.until(`OTB.game.phase === 'live' && !!OTB.net?.predictor?.state`);
    const fields = await Promise.all(windows.map((w) => w.value('[NetShared.MAPS[OTB.net.map].id, MAP.id, FX, FZ]')));
    assert.deepEqual(fields[0], fields[1]);
    const [named, drawn, fx, fz] = fields[0];
    assert.equal(drawn, named);
    assert.deepEqual([fx, fz], named === 'tournament' ? [18.29, 14.63] : [22.86, 18.29], named);
    // In front of the two bamboo walls behind the start, back into them, then sideways to the edge of the field.
    // Online spawns stand wider apart than those walls, and the bell's posts, 1.05 m off the middle, bar the way there.
    const outward = [];
    await Promise.all(windows.map(async (w, k) => {
      // right is south for the team that faces east, and north for the other
      const code = await w.value(`(OTB.me.z > 0) === (OTB.me.x < 0) ? 'KeyA' : 'KeyD'`);
      outward[k] = code === 'KeyA' ? 'KeyD' : 'KeyA';
      await key(w, 'keydown', code);
      await w.until('Math.abs(OTB.me.z) < 1.9');
      await key(w, 'keyup', code);
    }));
    await hold('KeyS', 1500);
    const backed = await Promise.all(windows.map((w) => w.value('Math.abs(OTB.me.x)')));
    await Promise.all(windows.map((w, k) => key(w, 'keydown', outward[k])));
    await wait(7000);
    await Promise.all(windows.map((w, k) => key(w, 'keyup', outward[k])));
    await wait(1000);
    const slots = await Promise.all(windows.map((w) => w.value('OTB.net.slot')));
    for (const [k, w] of windows.entries()) {
      const [x, z] = await w.value('[OTB.me.x, OTB.me.z]');
      // The other window draws this player where the server has them. The largest correction would not do: a dropped
      // frame makes one of a few steps with page and server in full agreement.
      const [sx, sz] = await windows[1 - k].value(`(c => [c.x, c.z])(OTB.online.seats[${slots[k]}])`);
      const [wall, edge] = named === 'tournament' ? [17.33, 16.33] : [21.9, 19.99];
      assert.ok(Math.abs(backed[k] - wall) < 0.05, `${named}: ${w.name} backed to ${backed[k]}, the wall stops at ${wall}`);
      assert.ok(Math.abs(Math.abs(z) - edge) < 0.05, `${named}: ${w.name} walked sideways to ${Math.abs(z)}, the field ends at ${edge}`);
      assert.ok(Math.hypot(sx - x, sz - z) < 0.05, `${named}: the server has ${w.name} at ${sx}, ${sz}, the page at ${x}, ${z}`);
    }
    built.push(named);
    for (const w of windows) assert.deepEqual(w.errors, [], named);
    bots.forEach((b) => b.stop());
  }
  assert.deepEqual(built.toSorted(), ['dallas', 'shipment', 'shoothouse', 'tournament']);
});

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

test('the online page jumps, slides, crouches, kneels, crawls and leans, including on short frames', async (t) => {
  const { bots } = await match('debug');
  t.after(() => {
    bots.forEach((b) => b.stop());
    return Promise.all(windows.map((w) => w.value('OTB.hold(false)')));
  });
  for (const w of windows) await w.until(`OTB.game.phase === 'live' && !!OTB.net?.predictor?.state`);
  const [left, right] = windows;
  const slot = await left.value('OTB.net.slot');
  await Promise.all(windows.map((w) => w.value('OTB.hold(true)')));
  const step = (w, dt) => w.value(`OTB.step(${dt}, false)`);
  const stepBoth = async (dt) => {
    const started = performance.now();
    await Promise.all(windows.map((w) => step(w, dt)));
    const remain = dt * 1000 - (performance.now() - started);
    if (remain > 0) await wait(remain);
  };
  const play = async (seconds, dt = 1 / 120) => {
    for (let i = 0; i < Math.round(seconds / dt); i++) await stepBoth(dt);
  };
  const tap = async (code) => {
    await key(left, 'keydown', code);
    await play(0.05);
    await key(left, 'keyup', code);
    await play(0.1);
  };
  const mine = () => left.value(`({ stance: OTB.net.predictor.state.stance, hop: OTB.net.predictor.state.hop, slide: OTB.net.predictor.state.slide, lean: OTB.net.predictor.state.lean, drawn: OTB.stance.st })`);
  const theirs = () => right.value(`OTB.net.remote(${slot})`);

  // A press while moving, on a frame that runs no 60 Hz step, must still be there for the next input.
  await key(left, 'keydown', 'KeyW');
  await play(0.25);
  let seq = await left.value('OTB.net.predictor.seq');
  let stepped = false;
  for (let i = 0; i < 24; i++) {
    await stepBoth(1 / 240);
    const now = await left.value('OTB.net.predictor.seq');
    if (now !== seq) { stepped = true; break; }
  }
  assert.ok(stepped, 'a step ran while moving');
  await key(left, 'keydown', 'KeyC');
  const held = await left.value('OTB.net.predictor.seq');
  await stepBoth(1 / 240);
  const after = await left.value(`({ seq: OTB.net.predictor.seq, drawn: OTB.stance.st })`);
  assert.equal(after.seq, held, 'short frame ran no step');
  assert.equal(after.drawn, 'crouch', 'crouch kept on a short frame');
  let applied = after.seq;
  for (let i = 0; i < 24 && applied === held; i++) {
    await stepBoth(1 / 240);
    applied = await left.value('OTB.net.predictor.seq');
  }
  assert.notEqual(applied, held, 'next step ran');
  assert.equal((await mine()).stance, 1, 'crouch on a short frame');
  await key(left, 'keyup', 'KeyC');
  await key(left, 'keyup', 'KeyW');
  await play(0.2);
  await tap('KeyC');
  assert.equal((await mine()).stance, 0, 'stand after crouch');

  await tap('KeyX');
  assert.equal((await mine()).stance, 3, 'kneel');
  await tap('KeyX');
  await tap('KeyZ');
  assert.equal((await mine()).stance, 2, 'prone');
  await tap('Space');
  assert.equal((await mine()).stance, 1, 'Space from prone stands to a crouch');
  await tap('KeyC');

  await tap('Space');
  await play(0.15);
  const jumped = await mine();
  assert.ok(jumped.hop > 0.2, `jump hop ${jumped.hop}`);
  await play(0.7);
  assert.equal((await mine()).hop, 0, 'landed');

  await key(left, 'keydown', 'KeyW');
  await key(left, 'keydown', 'ShiftLeft');
  await play(0.8);
  await tap('KeyC');
  const slid = await mine();
  assert.ok(slid.slide > 0.3, `slide ${slid.slide}`);
  assert.equal(slid.stance, 1);
  await key(left, 'keyup', 'ShiftLeft');
  await key(left, 'keyup', 'KeyW');
  await play(1);

  await key(left, 'keydown', 'KeyE');
  await play(0.4);
  const leaned = await mine();
  assert.ok(leaned.lean > 0.5, `lean ${leaned.lean}`);
  await play(0.3);
  const remote = await theirs();
  assert.ok(remote.lean > 0.4, `other window lean ${remote.lean}`);
  await key(left, 'keyup', 'KeyE');
  await play(0.4);
  assert.ok(Math.abs((await mine()).lean) < 0.1, 'lean ended');
  assert.deepEqual(left.errors, []);
  assert.deepEqual(right.errors, []);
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
