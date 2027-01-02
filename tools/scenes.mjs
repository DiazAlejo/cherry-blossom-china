// The scenes the speed tools replay: a seeded match with bots on one field, and a walk through a hub of 15 soldiers.
// tools/measure-frames.mjs times them, and tools/check-budget.mjs reads what they draw with drawing left out.
// Every drawn frame moves the game on by exactly 1/60 s, however long it took, so each run draws the same frames.
import { openPage } from '../tests/page.mjs';

export const FIELDS = ['tournament', 'shoothouse', 'shipment', 'dallas'];
export const LEVELS = ['low', 'medium', 'high'];
export const FRAMES = 600;
// The game counts a frame late by this rule at 60 a second (game/main.js).
export const LATE_MS = (1000 / 60) * 1.23;
const VIEW = { width: 1440, height: 900, deviceScaleFactor: 2 };

// Runs in each page before its own scripts.
function recorder(virtualClock) {
  const real = window.requestAnimationFrame.bind(window);
  let shown = 0, clock = 0, skip = 0, last = 0, drew = false;
  window.measured = { frames: [], wanted: 0, refresh: 0, walk: null,
    watch(renderer) {
      const render = renderer.render;
      renderer.render = function (...args) { render.apply(this, args); drew = true; };
    },
    // Leaves out the first `warm` drawn frames, which upload what the scene needs, then keeps `wanted` of them.
    start(warm, wanted) { skip = warm; Object.assign(this, { frames: [], wanted }); },
    // One drawn frame: milliseconds since the one before, milliseconds of processor time, what it drew, and where everyone stands.
    add(ms, { calls, triangles }, mark, phaseChange) {
      const gap = this.refresh - last; last = this.refresh;
      if (skip-- > 0 || this.frames.length >= this.wanted) return;
      const frame = [gap, ms, calls, triangles, mark];
      if (phaseChange) frame.push(phaseChange);
      this.frames.push(frame);
    } };
  // The hub steps by the time it is handed, and lowers its picture size by it too, so there each refresh is handed 1/60 s more.
  window.requestAnimationFrame = (call) => real((at) => {
    if (at !== shown) { shown = at; clock = (clock || at) + 1000 / 60; }
    measured.refresh = at;
    const t = performance.now();
    drew = false;
    call(virtualClock ? clock : at);
    if (measured.walk && drew) { measured.add(performance.now() - t, HUB.renderer.info.render, HUB.me.x * 31 + HUB.me.z * 17); measured.walk(); }
  });
  window.seeded = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
}

const open = async (file, settings, draws) => {
  const page = await openPage(file, { viewport: VIEW, draws });
  const beforeLoad = `localStorage.setItem('park-settings', ${JSON.stringify(JSON.stringify({ speed: '60', ...settings }))}); (${recorder})(${file === 'hub.html'});`;
  try {
    await page.open('#debug', { beforeLoad });
    await page.until(file === 'hub.html' ? `!!window.HUB && document.querySelector('#veil').classList.contains('gone')` : `!!window.OTB && !document.querySelector('#play').disabled`);
  } catch (e) { await page.close(); throw e; }
  return page;
};

const WARM = 90;
const collected = async (page) => {
  const failed = () => { if (page.errors.length) throw new Error(page.errors[0]); };
  const deadline = performance.now() + 180_000;
  for (;;) {
    failed();
    const [count, wanted] = await page.value('[measured.frames.length, measured.wanted]');
    if (count === wanted) return page.value('measured.frames');
    if (performance.now() > deadline) throw new Error(`Replay drew ${count} of ${wanted} frames in three minutes`);
    await new Promise((r) => setTimeout(r, 500));
  }
};

// Runs in the page: starts the same match at its first live second, with you walking, looking about and firing.
function startMatch(points = false) {
  OTB.hold(true);
  const plain = step;
  window.originalStep = plain;
  Math.random = seeded(5);
  document.querySelector('#play').click();
  // Sounds draw their own numbers, by the sound device's clock, so they must not take the match's.
  const match = Math.random, sound = seeded(9);
  if (audio) for (const [k, f] of Object.entries(audio)) if (typeof f === 'function') audio[k] = (...a) => { const back = Math.random; Math.random = sound; try { return f(...a); } finally { Math.random = back; } };
  Math.random = match;
  game.hitChar = () => {}; // everyone stays in, so all six are drawn from first frame to last
  let n = 0;
  window.playerInput = () => {
    app.active = true;
    app.keys = { [Math.floor(n / 90) % 2 ? 'KeyA' : 'KeyD']: true, [Math.floor(n / 240) % 2 ? 'KeyS' : 'KeyW']: true };
    me.yaw = -Math.PI / 2 + 0.9 * Math.sin(n / 45);
    me.pitch = 0.08 * Math.sin(n / 31);
    if (n % 50 === 0) gun.press();
    if (n % 400 === 399) { gun.s.spare = 9; gun.reload(); }
    n++;
  };
  for (let i = 0; i < 400; i++) { playerInput(); plain(1 / 60, false); }
  if (game.phase !== 'live') throw new Error(`the match is at ${game.phase}`);
  // A long frame asks for extra undrawn steps to catch up. The replay leaves them out.
  let drawn = 0;
  step = (dt, draw = true) => {
    if (!draw) return;
    const t = performance.now(), phase = game.phase;
    playerInput();
    // Expire one live point after warm-up; let the game run the usual result and next countdown.
    if (points && ++drawn === 120) game.clock = 1 / 120;
    plain(1 / 60);
    const change = points && phase !== game.phase ? `${phase} to ${game.phase}` : undefined;
    measured.add(performance.now() - t, OTB.renderer.info.render, game.chars.reduce((sum, c) => sum + c.x * 31 + c.z * 17, 0), change);
  };
}

// Runs in the page: 14 others walk ahead of you, as a full online hub draws them, once round the temple.
function startWalk() {
  const { me, keys, others, floorAt } = HUB, WALK = 3.9;
  Math.random = seeded(5);
  document.querySelector('#enter').click();
  const corners = [[0, 9.5], [9, 9.5], [9, -9.5], [-9, -9.5], [-9, 9.5]];
  const sides = corners.map((from, i) => { const to = corners[(i + 1) % corners.length]; return { from, to, long: Math.hypot(to[0] - from[0], to[1] - from[1]) }; });
  const round = sides.reduce((sum, side) => sum + side.long, 0);
  const at = (far, aside = 0) => {
    far %= round;
    for (const { from, to, long } of sides) {
      if (far > long) { far -= long; continue; }
      const dx = (to[0] - from[0]) / long, dz = (to[1] - from[1]) / long;
      return { x: from[0] + dx * far - dz * aside, z: from[1] + dz * far + dx * aside, yaw: Math.atan2(-dx, -dz) };
    }
  };
  Object.assign(me, at(0), { vx: 0, vz: 0, pitch: 0 });
  let gone = 0;
  const heights = new Map();
  // Stands in for the room's connection, so the hub seats, tags and draws these players by its own code.
  others.net = {
    slot: 0, close() {}, wear() {}, predictor: null,
    roster: new Map(Array.from({ length: 15 }, (_, slot) => [slot, { name: `Player ${slot}`, vest: slot % NetShared.VESTS.length }])),
    remote(slot, out) {
      const p = at(gone + 2.5 + slot * 0.6, (slot % 3 - 1) * 1.1), hop = floorAt(p.x, p.z, heights.get(slot) ?? me.y);
      heights.set(slot, hop);
      return Object.assign(out, p, { hop, pitch: 0, lean: 0 });
    },
  };
  others.seat();
  measured.watch(HUB.renderer);
  measured.walk = () => {
    gone += WALK / 60;
    const to = at(gone + 1);
    me.yaw = Math.atan2(me.x - to.x, me.z - to.z);
    keys.add('f');
    if (Math.hypot(me.x - to.x, me.z - to.z) > 4) throw new Error(`the hub walk is stuck at ${me.x}, ${me.z}`);
  };
}

const measure = (_page, run) => run();

/**
 * The match on one field and graphics level, in a page of its own: a second match in the same page would start from what
 * the first left behind. draws: false counts what would be drawn without drawing it.
 */
export async function matchOn(field, level, { draws = true, frames = FRAMES, points = false, capture = measure } = {}) {
  const page = await open('index.html', { field, graphics: level }, draws);
  try {
    await page.value(`(${startMatch})(${points}); 0`);
    return await capture(page.page, async () => {
      await page.value(`measured.start(${WARM}, ${frames}); OTB.hold(false); 0`);
      return collected(page);
    });
  } finally { await page.close(); }
}

/** The walk through a full hub. */
export async function hubWalk({ draws = true, frames = FRAMES, capture = measure } = {}) {
  const page = await open('hub.html', { graphics: 'low' }, draws);
  try {
    const walk = await capture(page.page, async () => {
      await page.value(`(${startWalk})(); measured.start(${WARM}, ${frames}); measured.walk(); 0`);
      return collected(page);
    }), share = await page.value('HUB.share');
    if (share !== 1) throw new Error(`the hub drew ${share} of its picture size`);
    return walk;
  } finally { await page.close(); }
}

/** The page's memory in megabytes at the start of a match on Low, after 5 points and after 30, and what the graphics chip holds. */
export async function memoryOn(field) {
  const page = await open('index.html', { field, graphics: 'low' }, false);
  try {
    const cdp = await page.page.context().newCDPSession(page.page);
    const read = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      return { heapMB: (await cdp.send('Runtime.getHeapUsage')).usedSize / 2 ** 20, ...await page.value('(({ geometries, textures }) => ({ geometries, textures }))(OTB.renderer.info.memory)') };
    };
    await page.value(`(${startMatch})(); 0`);
    const points = (count) => page.value(`for (let k = 0; k < ${count}; k++) { game.newPoint(); for (let i = 0; i < 500; i++) { playerInput(); originalStep(1 / 60, i % 25 === 0); } } 0`);
    const start = await read();
    await points(5);
    const after5 = await read();
    await points(25);
    const after30 = await read();
    if (page.errors.length) throw new Error(page.errors[0]);
    return { start, after5, after30 };
  } finally { await page.close(); }
}

export const rank = (values, share) => { const a = [...values].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * share))]; };
