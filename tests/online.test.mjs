// Intent: the walking match's ask that two browser windows walk in one local match at 0, 80 and 120 ms added ping,
// with no visible jumps at 80 ms without loss, and that a ticket opens one connection only. Also the movement part's
// ask that the online page can jump, slide, crouch, kneel, crawl and lean, including on frames shorter than one 60 Hz step.
// And the ask that the server decides dart hits with lag compensation, that the page sends its shots and blaster
// changes, that others' shots are heard from where they come, and that a late player is drawn moving on for a moment.
// Run: node --test tests/online.test.mjs, after `npm ci` in backend/. Needs Playwright's Chromium and the internet.
// RECORD=<folder> also writes the measured numbers there, each window's frames while 80 ms is walked, and pictures of the shots.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../tools/chromium.mjs';
import { NO_DRAWING, siteAddress } from './page.mjs';
import { call, joinMatch, signIn, socketUrl } from '../backend/tools/client.ts';
import { startBot } from '../backend/tools/sim.ts';
import { startServer } from '../backend/test/server.ts';
import { MAPS } from '../backend/shared/maps.ts';
import { botPaths } from '../backend/shared/bots.ts';
import { MOVE } from '../backend/shared/config.ts';
import { matchBounds } from '../backend/shared/movement.ts';
import { groundOf, RADIUS } from '../backend/shared/physics.ts';

let PAGE, site;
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
  await send('Page.enable'); // scripts added for a new document run only with this on
  if (!RECORD) await send('Page.addScriptToEvaluateOnNewDocument', { source: NO_DRAWING }); // a recording needs the picture
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false });
  const value = async (expression) => {
    const answer = await send('Runtime.evaluate', { expression, returnByValue: true });
    assert.ok(!answer.exceptionDetails, `${expression}: ${answer.exceptionDetails?.exception?.description}`);
    return answer.result.value;
  };
  const until = async (expression) => {
    for (let i = 0; i < 600; i++) { if (await value(expression).catch(() => false)) return; await wait(100); }
    assert.fail(`${name} never true: ${expression}\n${errors.join('\n')}\n${await value(`document.body.innerText`).catch(() => '')}`);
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
  site = await siteAddress();
  PAGE = new URL('index.html', site.base).href;
  server = await startServer({ ALLOWED_ORIGINS: new URL(site.base).origin });
  windows.push(await openWindow('left'), await openWindow('right'));
});
after(async () => {
  await Promise.all(windows.map((w) => w.close()));
  await server.stop();
  await site.stop();
  if (RECORD) writeFileSync(join(RECORD, 'numbers.json'), JSON.stringify(results, null, 2));
});

// Sign-ins are limited by address, so each test player has their own.
const account = () => signIn(server.url, `walker-${++named}`, server.key, { 'CF-Connecting-IP': `10.1.0.${named}` });

const usedRooms = new Set();
let closeMatch;

// Drain concurrent setup before teardown, even if one client fails to connect.
async function finish(jobs) {
  const settled = await Promise.allSettled(jobs);
  for (const job of settled) if (job.status === 'rejected') throw job.reason;
  return settled.map((job) => job.value);
}

/** Two windows and four simulated players, in six active seats in a fresh public room (CHB2-253). */
async function match(t, hash, botsWalk = true) {
  await closeMatch?.();
  const players = [], bots = [];
  let ready = false;
  const close = closeMatch = async () => {
    if (closeMatch !== close) return;
    bots.forEach((bot) => bot.stop());
    await finish([
      ...windows.map(async (w) => {
        try { await w.value('window.OTB?.online.close()'); }
        finally {
          const page = await w.send('Page.navigate', { url: 'about:blank' });
          assert.ok(!page.errorText, `${w.name} could not leave the fixture page`);
        }
      }),
      ...(!ready ? players.map(async (p) => {
        const { status } = await call(server.url, 'DELETE', '/api/queue', undefined, p.token);
        assert.equal(status, 200, 'clear unfinished fixture queue entry');
      }) : []),
    ]);
    closeMatch = undefined;
  };
  t.after(close);
  for (let i = 0; i < 6; i++) players.push(await account());
  // Queue the windows first so they face each other. A ticket here means backfill, not a new six-seat match.
  for (const p of players.slice(0, 2)) {
    const { status, data } = await call(server.url, 'POST', '/api/queue', {}, p.token);
    assert.equal(status, 200);
    assert.equal(data.status, 'queued', 'browser fixture must queue for a fresh room');
  }
  const places = await finish([
    ...players.slice(0, 2).map((p) => joinMatch(server.url, p)),
    ...players.slice(2).map(async (p, i) => {
      const bot = await startBot(server.url, 'match', p, i, botsWalk);
      bots.push(bot);
      return bot;
    }),
  ]);
  const rooms = places.map((place) => place.room), [room] = rooms;
  assert.deepEqual(rooms, Array(6).fill(room), 'fixture rooms');
  assert.ok(!usedRooms.has(room), `fixture reused room ${room}`);
  usedRooms.add(room);

  // The room is in the address the window opens with, so the page builds that room's field.
  await finish(windows.map(async (w, i) => {
    const page = await w.send('Page.navigate', { url: `${PAGE}#${hash}&room=${socketUrl(server.url, places[i].ticket)}` })
      .catch(() => null);
    assert.ok(page && !page.errorText, `${w.name} could not open fixture room ${room}`);
    await w.until(`!!window.OTB && !document.querySelector('#play').disabled`);
    await w.value(`document.querySelector('#play').click()`);
    await w.until(`OTB.game.phase === 'live' && !!OTB.net?.predictor?.state && OTB.net.latest.size === 6`);
  }));
  const seats = [
    ...await Promise.all(windows.map((w) => w.value('OTB.net.slot'))),
    ...bots.map(({ client }) => client.slot),
  ];
  assert.deepEqual(seats.toSorted((a, b) => a - b), [0, 1, 2, 3, 4, 5], `active seats in ${room}`);
  ready = true;
  return { players };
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
  // A walking teammate can bump into a window's player, who is then corrected at any ping: the page knows only where the
  // teammate was. The walk measures the line, so they stand still.
  await match(t, `debug&lag=${lag}`, false);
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
    await match(t, 'debug');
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
      // the face of the wall behind the start, read off the shared cover, less the walker's half width; z = 1.6 misses the bell's posts
      const from = fx - 2, wall = from + 2 * groundOf(MAPS.find((m) => m.id === named)).meets({ x: from, y: 1, z: 1.6 }, { x: fx, y: 1, z: 1.6 }) - RADIUS;
      const edge = named === 'tournament' ? 16.33 : 19.99;
      assert.ok(Math.abs(backed[k] - wall) < 0.05, `${named}: ${w.name} backed to ${backed[k]}, the wall stops at ${wall}`);
      assert.ok(Math.abs(Math.abs(z) - edge) < 0.05, `${named}: ${w.name} walked sideways to ${Math.abs(z)}, the field ends at ${edge}`);
      assert.ok(Math.hypot(sx - x, sz - z) < 0.05, `${named}: the server has ${w.name} at ${sx}, ${sz}, the page at ${x}, ${z}`);
    }
    built.push(named);
    for (const w of windows) assert.deepEqual(w.errors, [], named);
  }
  assert.deepEqual(built.toSorted(), ['dallas', 'shipment', 'shoothouse', 'tournament']);
});

/** The nearest place in the open with a clear view of a stretch, 3 m long or more, that the other player can walk. */
function lane(map, shooter, target) {
  const ground = groundOf(map), side = Math.sign(shooter.x);
  const free = (x, z) => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([dx, dz]) => !ground.topAt(x + dx, z + dz));
  let best = null;
  for (let back = 1; back <= 12; back++) {
    for (let from = -11; from <= 11; from++) {
      if (!free(side * back, from)) continue;
      for (let away = 7; away <= 10; away++) {
        const x = side * (back - away), eye = { x: side * back, y: 1.6, z: from };
        const seen = (z) => free(x, z) && [0.3, 1, 1.65].every((y) => ground.meets(eye, { x, y, z }) > 1);
        for (let z = -11, run = 0; z <= 11; z += 0.25) {
          run = seen(z) ? run + 0.25 : 0;
          const middle = z - run / 2, walked = Math.hypot(shooter.x - eye.x, shooter.z - from) + Math.hypot(target.x - x, target.z - middle);
          if (run >= 3 && Math.abs(middle - from) < 3 && (!best || walked < best.walked)) best = { walked, from: { x: eye.x, z: from }, at: { x, z: middle } };
        }
      }
    }
  }
  return best;
}

/** Both windows in a live match, the left player with a clear view of the right one, who faces them. */
async function duel(t, hash) {
  await match(t, hash, false);
  const map = MAPS[await windows[0].value('OTB.net.map')];
  const at = await Promise.all(windows.map((w) => w.value('({ x: me.x, z: me.z })')));
  const { from, at: to } = lane(map, ...at);
  for (const [i, goal] of [from, to].entries()) {
    const facing = [to, from][i];
    // The route the game's bots would take, walked with the keys.
    await windows[i].value(`(() => {
      const path = findPath({ x: me.x, z: me.z }, ${JSON.stringify(goal)}), key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }));
      window.arrived = false;
      const walking = setInterval(() => {
        while (path.length && Math.hypot(path[0].x - me.x, path[0].z - me.z) < 0.15) path.shift();
        const next = path[0] ?? ${JSON.stringify(facing)};
        me.yaw = Math.atan2(me.x - next.x, me.z - next.z);
        if (path.length) return key('keydown');
        key('keyup'); clearInterval(walking); arrived = true;
      }, 8);
    })()`);
  }
  for (const w of windows) await w.until('window.arrived');
  await wait(500);
  const slots = await Promise.all(windows.map((w) => w.value('OTB.net.slot')));
  for (const w of windows) await w.value(`(() => {
    window.heard = []; window.shots = [];
    const pop = audio.fire.bind(audio), { onFired } = net;
    audio.fire = (id, at, loud, lowpass) => { heard.push({ id, at: at && [at.x, at.y, at.z] }); pop(id, at, loud, lowpass); };
    net.onFired = (message) => { shots.push(message); onFired(message); };
  })()`);
  return { slots };
}

/** Turns a window's player to the other's chest, as this window draws it, `lead` seconds of their walk ahead. */
const aimAt = (slot, lead = 0) => `(() => {
  const c = online.seats[${slot}], { vx, vz } = net.latest.get(${slot}), x = c.J[1].x + vx * ${lead} - cam.position.x, z = c.J[1].z + vz * ${lead} - cam.position.z;
  me.yaw = Math.atan2(-x, -z); me.pitch = Math.atan2(c.J[1].y - cam.position.y, Math.hypot(x, z));
  cam.rotation.set(me.pitch, me.yaw, 0);
})()`;
/** Walks a window's player back and forth, half a length first so that where they stood is the middle of the walk. */
const PACE = `(() => { const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code })); let to = 'KeyD', from = 'KeyA'; key('keydown', to);
  const turn = () => { [to, from] = [from, to]; key('keyup', from); key('keydown', to); };
  setTimeout(() => { turn(); window.pacing = setInterval(turn, 700); }, 350); })()`;
const picture = async (w, name) => {
  if (!RECORD) return;
  const { data } = await w.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(RECORD, `${name}-${w.name}.png`), Buffer.from(data, 'base64'));
};

test('the server tags who a dart meets, both windows show it, and the shot is heard from where it came', async (t) => {
  const { slots } = await duel(t, 'debug');
  const [left, right] = windows;
  for (const [i, w] of windows.entries()) await w.value(aimAt(slots[1 - i]));
  await wait(200);
  await Promise.all(windows.map((w) => picture(w, 'shot-1-aimed')));

  // A dart only drawn on this page crosses the player and tags nobody.
  const crossed = await left.value(`(() => {
    const c = online.seats[${slots[1]}], from = c.J[1].clone().add(new THREE.Vector3(0, 0, 0.8)), d = fireDart(from, new THREE.Vector3(0, 0, -1), 60, game.you.team, game.you, 0);
    for (let i = 0; i < 4; i++) stepDarts(1 / 120);
    return { flying: d.st === 1, past: c.J[1].z - d.p.z, out: c.out };
  })()`);
  assert.ok(crossed.flying && crossed.past > 0.5 && !crossed.out, JSON.stringify(crossed));

  let presses = 0;
  while (presses < 4 && !(await left.value(`OTB.net.out.has(${slots[1]})`))) {
    await left.value(`${aimAt(slots[1])}; playPress('Mouse0')`);
    presses++;
    await wait(500);
  }
  await picture(right, 'shot-2-tagged');
  await picture(left, 'shot-2-tagged');
  const [mine, theirs] = await Promise.all(windows.map((w) => w.value(`({
    out: online.seats[${slots[1]}].out, serverOut: [...net.out], pops: heard, shots, feed: document.querySelector('#feed').textContent, big: document.querySelector('#big').textContent, cam: cam.position.toArray(),
    stuck: darts.some((d) => d.st === 4 && d.who === online.seats[${slots[1]}]) })`)));
  assert.ok(mine.out && theirs.out, 'both windows show the tagged player out');
  assert.deepEqual([mine.serverOut, theirs.serverOut], [[slots[1]], [slots[1]]]);
  assert.match(mine.feed, /You tagged walker-\d+ from \d+ m/);
  assert.match(theirs.feed, /walker-\d+ tagged You from \d+ m/);
  assert.match(theirs.big, /You are out/);
  assert.ok(mine.stuck && theirs.stuck, 'the dart stays on the body in both windows');
  // The shooter hears only their own, unplaced; the other hears each from the place the server says it left.
  assert.deepEqual(mine.pops, Array(presses).fill({ id: 0 }));
  assert.equal(theirs.shots.length, presses);
  assert.deepEqual(theirs.pops, theirs.shots.map(({ x, y, z }) => ({ id: 0, at: [x, y, z] })));
  assert.ok(Math.hypot(theirs.shots[0].x - mine.cam[0], theirs.shots[0].y - mine.cam[1], theirs.shots[0].z - mine.cam[2]) < 0.1, 'and that is where the shooter’s eye is');

  await wait(6000); // the fall, then the watching
  await picture(right, 'shot-3-watching');
  const after = await right.value(`({ watching: game.spec && [game.spec.team, game.spec.out], team: game.you.team, open: !!net })`);
  assert.deepEqual(after, { watching: [after.team, false], team: after.team, open: true }, 'the tagged player watches a teammate');
  for (const w of windows) assert.deepEqual(w.errors, []);
});

test('at 80 ms added ping a shot at where a walking player is drawn tags them, with no lead for the delay', async (t) => {
  const { slots } = await duel(t, 'debug&lag=80');
  const [left, right] = windows;
  // Back and forth across the lane.
  await right.value(PACE);
  await left.value(`(() => {
    window.taken = []; let since = 0;
    (function watch() {
      if (net.out.has(${slots[1]}) || taken.length >= 8) return;
      const c = online.seats[${slots[1]}], away = Math.hypot(c.x - cam.position.x, c.z - cam.position.z);
      // Led by the dart's own flight alone.
      const lead = solve(away, c.J[1].y - cam.position.y, BL[0].v)[1];
      ${aimAt(slots[1], 'lead')};
      const { x, z, vx, vz } = net.latest.get(${slots[1]});
      // Just come to full pace, both now and where they are drawn, so that they walk straight on until the dart is there:
      // at the end of a stretch they would turn back into a dart that was not judged in the past.
      const now = performance.now();
      if (!(Math.hypot(vx, vz) > 3.8 && c.vx * vx + c.vz * vz > 3 * 3.8)) since = now;
      if (now > since && now - since < 100 && gun.s.chamber && gun.cy > 0.6) {
        const used = gun.s.mag + gun.s.chamber; playPress('Mouse0'); gun.tick(0, true);
        if (gun.s.mag + gun.s.chamber < used) taken.push({ behind: Math.hypot(x - c.x, z - c.z), speed: Math.hypot(c.vx, c.vz) });
      }
      requestAnimationFrame(watch);
    })();
  })()`);
  await left.until(`net.out.has(${slots[1]}) || taken.length >= 8`);
  await wait(400);
  await right.value('clearInterval(pacing)');
  const { taken, out } = await left.value(`({ taken, out: net.out.has(${slots[1]}) })`);
  t.diagnostic(JSON.stringify(taken));
  results.push({ addedPingMs: 80, shotsAtWalker: taken, tagged: out });
  assert.ok(out, `nobody tagged in ${taken.length} shots`);
  assert.ok(taken.length <= 4, `${taken.length} shots needed`);
  // The newest place this page knew was 40 ms old, and the shot took 40 ms more: by then they had walked clear of a
  // dart at their middle, whose trunk is 17 cm to a side. Without the rewind it would have missed.
  const { behind, speed } = taken.at(-1), walkedOn = behind + speed * 0.08;
  assert.ok(walkedOn > 0.3, `only ${walkedOn} m from where they were by then`);
  for (const w of windows) assert.deepEqual(w.errors, []);
});

test('every dart, reload and change of a walking player is taken by the server, at 80 ms with jitter, and none moves them back', async (t) => {
  // Over the other player's head, as fast as the page's own blasters allow.
  const fire = async (count) => {
    await windows[0].value(`(() => { me.pitch = 0.5; window.used = 0; const seen = gun.fire; gun.fire = function () { const fired = seen.call(this); if (fired && ++used === ${count}) { gun.fire = seen; clearInterval(pressing); } return fired; };
      window.pressing = setInterval(() => playPress('Mouse0'), 10); })()`);
    await windows[0].until(`used === ${count}`);
  };
  // A server on a busy computer drops the steps it is late with, so its blasters fall behind the page's. That says
  // nothing about the line: like a stalled walk, such a run is thrown away whatever it showed.
  let lost;
  for (let attempt = 1; attempt <= WALKS; attempt++) {
    const { slots } = await duel(t, 'debug&lag=80&jitter=20');
    const [left, right] = windows;
    await left.value(`(() => { const heard = net.onSnapshot, first = {}; window.lostMs = window.pace = 0; net.onSnapshot = (m) => { heard(m); const { vx, vz } = net.latest.get(net.slot); pace = Math.max(pace, Math.hypot(vx, vz)); first.tick ??= m.tick; first.at ??= performance.now(); lostMs = Math.max(lostMs, performance.now() - first.at - (m.tick - first.tick) * 1000 / net.tickHz); }; })()`);
    // Where the page has the player as each dart leaves, by the server's own steps.
    await left.value(`(() => { window.left = []; const { fire } = net; net.fire = function (...shot) { const { x, z } = net.predictor.state; left.push([x, z]); return fire.apply(this, shot); }; })()`);
    await left.value(PACE);
    await fire(6);
    await left.value('gun.reload()');
    await left.until('gun.rel > 0');
    await fire(20); // one more than the first load had left
    await left.value(`game.key(binds.gun3.find(Boolean))`);
    await fire(3);
    await wait(600);
    const shots = await right.value('shots');
    const ammo = await left.value('gun.state.map((s) => s.mag + s.chamber)');
    lost = await left.value('lostMs');
    const { pace, correction } = await left.value('({ pace, correction: net.predictor.largestCorrection })');
    t.diagnostic(JSON.stringify({ lostMs: Math.round(lost), taken: shots.length, pace, correction }));
    if (lost > 100) continue;
    assert.deepEqual(shots.map((s) => [s.slot, s.blaster]), [...Array(26).fill([slots[0], 0]), ...Array(3).fill([slots[0], 2])]);
    assert.deepEqual(ammo, [5, 25, 22]);
    const places = await left.value('left');
    shots.forEach((s, i) => assert.ok(Math.hypot(s.x - places[i][0], s.z - places[i][1]) < 0.01, `dart ${i} left ${s.x}, ${s.z} on the server and ${places[i]} on the page`));
    assert.ok(pace > 3 && correction < 0.1, `walked at ${pace} m/s, put back by ${correction} m`);
    for (const w of windows) assert.deepEqual(w.errors, []);
    return;
  }
  assert.fail(`the server fell ${Math.round(lost)} ms behind in all ${WALKS} runs`);
});

test('a line with jitter and held-up packets stays connected, says how long it had nothing fresh and draws the other moving on', async (t) => {
  const { slots } = await duel(t, 'debug&lag=80&jitter=20&hold=300');
  const [left, right] = windows;
  // Paced in the open, since nobody is drawn moving on into cover, and through two of the stops that come every five seconds.
  await right.value(PACE);
  await left.value(`(() => { window.beyond = 0; (function note() {
    const c = online.seats[${slots[1]}], p = net?.latest.get(${slots[1]}), pace = p && Math.hypot(p.vx, p.vz);
    if (c && pace > 3) beyond = Math.max(beyond, ((c.x - p.x) * p.vx + (c.z - p.z) * p.vz) / pace);
    requestAnimationFrame(note);
  })(); })()`);
  await wait(11000);
  await right.value('clearInterval(pacing)');
  for (const w of windows) {
    const numbers = await w.value(`({ connected: !!OTB.net, withoutFreshDataS: OTB.net?.staleMs / 1000, largestCorrectionM: OTB.net?.predictor.largestCorrection })`);
    results.push({ addedPingMs: 80, jitterMs: 20, holdMs: 300, window: w.name, ...numbers });
    t.diagnostic(JSON.stringify(numbers));
    assert.ok(numbers.connected, `${w.name} lost the match`);
    assert.ok(numbers.withoutFreshDataS > 0.1, `${w.name} went ${numbers.withoutFreshDataS} s without fresh data`);
  }
  const beyond = await left.value('beyond');
  t.diagnostic(`drawn ${beyond} m past their newest place`);
  // A tenth of a second at 3.9 m/s is 0.39 m, and what is left of an earlier guess may add to it.
  assert.ok(beyond > 0.2, `drawn ${beyond} m past their newest place`);
});

// Intent: the audit's approved part "Show a small sign when other players stop updating", which goes away when they move again.
test('a sign shows while a stalled line freezes the other players, and goes when they move again', async (t) => {
  await match(t, 'debug&hold=2000');
  const [w] = windows;
  await w.value(`(() => {
    window.signs = []; let on = false, newest = 0;
    const heard = OTB.net.onSnapshot; OTB.net.onSnapshot = (m) => { newest = performance.now(); heard(m); };
    requestAnimationFrame(function note() {
      const now = document.querySelector('#stall').checkVisibility();
      if (now !== on) { on = now; signs.push({ on, silentMs: performance.now() - newest }); }
      if (OTB.net) requestAnimationFrame(note);
    });
  })()`);
  await w.until('signs.length >= 2');
  const [shown, gone] = await w.value('signs');
  t.diagnostic(JSON.stringify([shown, gone]));
  assert.ok(shown.on && shown.silentMs >= 500, `the sign came after ${shown.silentMs} ms of silence`);
  assert.ok(!gone.on && gone.silentMs < 500, `the sign went ${gone.silentMs} ms after the newest word of the others`);
  assert.deepEqual(w.errors, []);
});

test('the online page jumps, slides, crouches, kneels, crawls and leans, including on short frames', async (t) => {
  await match(t, 'debug');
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

test('dive and vault work online at 80 ms delay with no visible jump', async (t) => {
  // Matches take the fields in turn and the log walk below is the tournament field's, so take matches until it comes up.
  for (let turn = 0; turn < 4; turn++) {
    await match(t, 'debug&lag=80', false); // a teammate walking into the diver would push them
    if (await windows[0].value('MAP.id') === 'tournament') break;
  }
  assert.equal(await windows[0].value('MAP.id'), 'tournament');
  const [left, right] = windows;
  const slot = await left.value('OTB.net.slot');
  await Promise.all(windows.map((w) => w.value('OTB.hold(true)')));
  const stepBoth = async (dt) => {
    const started = performance.now();
    await Promise.all(windows.map((w) => w.value(`OTB.step(${dt}, false)`)));
    const remain = dt * 1000 - (performance.now() - started);
    if (remain > 0) await wait(remain);
  };
  const play = async (seconds, dt = 1 / 60) => {
    for (let i = 0; i < Math.round(seconds / dt); i++) await stepBoth(dt);
  };
  await play(0.3);
  const map = MAPS[await left.value('OTB.net.map')];
  const bounds = matchBounds(map);
  const readSpot = () => left.value('(({ x, z }) => ({ x, z }))(OTB.net.predictor.state)');
  const others = await left.value(`Array.from(OTB.net.latest.values(), ({ slot, x, z }) => ({ slot, x, z })).filter(p => p.slot !== ${slot})`);
  const blocked = ({ x, z }) => Math.abs(x) >= bounds.x - RADIUS || Math.abs(z) >= bounds.z - RADIUS ||
    others.some((p) => Math.hypot(x - p.x, z - p.z) < 2 * RADIUS + 0.2) ||
    [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]].some(([dx, dz]) => bounds.ground.topAt(x + dx, z + dz));
  const spawn = await readSpot(), sprintSeconds = 0.8;
  const reach = MOVE.sprint * sprintSeconds + MOVE.dive;
  // Prefer running along the sideline away from the other spawn slots, but check the whole sprint and dive corridor.
  const alongSide = spawn.z < 0 ? 0 : Math.PI;
  const headings = [0, 1, -1, 2, -2, 3, -3, 4].map((offset) => alongSide + offset * Math.PI / 4);
  const samples = Math.ceil(reach / 0.1);
  const yaw = headings.find((angle) => {
    for (let i = 1; i <= samples; i++) {
      const d = reach * i / samples;
      if (blocked({ x: spawn.x - d * Math.sin(angle), z: spawn.z - d * Math.cos(angle) })) return false;
    }
    return true;
  });
  assert.notEqual(yaw, undefined, `no clear dive run-up from ${JSON.stringify(spawn)} with seats ${JSON.stringify(others)}`);
  await left.value(`me.yaw = ${yaw}`);
  await key(left, 'keydown', 'KeyW');
  await key(left, 'keydown', 'ShiftLeft');
  await play(sprintSeconds);
  const from = await left.value('[OTB.net.predictor.state.x, OTB.net.predictor.state.z]');
  await key(left, 'keydown', 'KeyZ');
  let peak = 0, remoteSawDive = false;
  for (let i = 0; i < 40; i++) {
    await stepBoth(1 / 60);
    peak = Math.max(peak, await left.value('OTB.net.predictor.lastCorrection'));
    const seen = await right.value(`OTB.net.remote(${slot})`);
    if (seen && (seen.dive > 0 || seen.stance === 2 || seen.recover > 0)) remoteSawDive = true;
  }
  const dove = await left.value('({ x: OTB.net.predictor.state.x, z: OTB.net.predictor.state.z, stance: OTB.net.predictor.state.stance, dive: OTB.net.predictor.state.dive, recover: OTB.net.predictor.state.recover })');
  const travelled = Math.hypot(dove.x - from[0], dove.z - from[1]);
  assert.ok(Math.abs(travelled - 2.5) < 0.55, `online dive ${travelled} m`);
  assert.equal(dove.stance, 2);
  assert.ok(peak < 0.25, `dive correction ${peak}`);
  assert.ok(remoteSawDive, 'other window sees the dive');
  await key(left, 'keyup', 'KeyZ');
  await key(left, 'keyup', 'ShiftLeft');
  await key(left, 'keyup', 'KeyW');
  await play(0.6);
  await key(left, 'keydown', 'Space');
  await play(0.1);
  await key(left, 'keyup', 'Space');
  await play(0.2);
  await key(left, 'keydown', 'KeyC');
  await play(0.05);
  await key(left, 'keyup', 'KeyC');
  await play(0.1);

  // Route to the offline log start on either half using the actual field and the five idle seats as blockers.
  const team = await left.value('OTB.game.you.team');
  const side = team === 0 ? -1 : 1;
  const { findPath } = botPaths(map.fx, map.fz, blocked, blocked);
  let start = await readSpot(), stepsLeft = 420;
  const path = findPath(start, { x: side * 7.34, z: -5.2 });
  await key(left, 'keydown', 'KeyW');
  await key(left, 'keydown', 'ShiftLeft');
  for (const { x, z } of path) {
    while (Math.hypot(start.x - x, start.z - z) >= 0.15 && stepsLeft > 0) {
      stepsLeft--;
      await left.value(`me.yaw = Math.atan2(${start.x - x}, ${start.z - z})`);
      await stepBoth(1 / 60);
      start = await readSpot();
    }
    if (Math.hypot(start.x - x, start.z - z) >= 0.15) {
      const authority = await left.value('(({ x, z }) => ({ x, z }))(OTB.net.latest.get(OTB.net.slot))');
      const nearby = others.filter((p) => Math.hypot(start.x - p.x, start.z - p.z) < 2).map(({ slot, x, z }) => ({ slot, x, z }));
      assert.fail(`vault approach to ${x}, ${z}: predicted ${JSON.stringify(start)}, server ${JSON.stringify(authority)}, nearby seats ${JSON.stringify(nearby)}`);
    }
  }
  assert.ok(start.z < -4.9, `vault start z ${start.z}`);
  await key(left, 'keyup', 'ShiftLeft');
  await left.value('me.yaw = Math.PI');
  await key(left, 'keydown', 'KeyW');
  await play(0.15);
  await key(left, 'keydown', 'Space');
  peak = 0;
  let vaultedOver = false, remoteSawVault = false;
  for (let i = 0; i < 40; i++) {
    await stepBoth(1 / 60);
    peak = Math.max(peak, await left.value('OTB.net.predictor.lastCorrection'));
    const now = await left.value('({ vault: OTB.net.predictor.state.vault, z: OTB.net.predictor.state.z })');
    if (now.vault > 0) vaultedOver = true;
    const seen = await right.value(`OTB.net.remote(${slot})`);
    if (seen && seen.vault > 0) remoteSawVault = true;
  }
  await key(left, 'keyup', 'Space');
  await key(left, 'keyup', 'KeyW');
  const vaulted = await left.value('({ z: OTB.net.predictor.state.z, vault: OTB.net.predictor.state.vault, x: OTB.net.predictor.state.x })');
  assert.equal(vaulted.vault, 0);
  assert.ok(vaultedOver, `online vault did not start at ${vaulted.x}, ${vaulted.z}`);
  assert.ok(vaulted.z > -4.22, `online vault landed at z ${vaulted.z}`);
  const inside = await left.value('(() => { const p = { x: OTB.net.predictor.state.x, z: OTB.net.predictor.state.z }; return pushOut(p, 0.32, 0); })()');
  assert.equal(inside, false);
  assert.ok(remoteSawVault, 'other window sees the vault');
  assert.ok(peak < 0.25, `vault correction ${peak}`);
  assert.deepEqual(left.errors, []);
  assert.deepEqual(right.errors, []);
});

test('a lost connection goes back to offline play and its ticket is not used again', async (t) => {
  const { players } = await match(t, 'debug');
  const [w] = windows;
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
