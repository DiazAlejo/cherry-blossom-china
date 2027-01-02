// Writes where the soldier's hit parts are in every pose for the server, read from the game page that draws them:
//   node tools/bake-soldier-shape.mjs
// Run it after anything in game/player/ or game/online.js that changes how another player's soldier is posed online.
// tests/game-moves-and-replays.test.mjs fails until then. A new move adds its row to POSES here, and its choice to poseOf
// in backend/shared/soldier.ts.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { between, CHEST_MARKS, placed, turned } from '../backend/shared/soldier.ts';
import { openPage } from '../tests/page.mjs';

const OUT = fileURLToPath(new URL('../backend/shared/soldier-shape.ts', import.meta.url));

const FULL = 127;
const LEANS = [-1, 0, 1];
// Below the first pitch the barrel dips no further (HOLD.steep in soldier.js), and the last is as high as the page looks.
// Between two readings a joint swings round the chest, so four are enough to stay within 4 cm of the aimed arms.
const AIMED = [-1.22, -0.4, 0.5, 1.5];
// A carried blaster stays on the chest, and only the head nods.
const CARRIED = [-1.22, 0, 1.5];

/**
 * How each pose is reached, by the keys a player holds. `strides` is how many starting points of a stride are averaged,
 * which leaves moving legs in the middle of their step. A move then starts with `press`, or where the field would have to
 * hold something with `set` put in the state, and a `speed` ahead. It is read while `during` runs, against the number `by`.
 */
export const POSES = {
  stand: { hold: {}, leans: LEANS, pitches: AIMED },
  walk: { hold: { forward: FULL }, strides: 4, leans: LEANS, pitches: AIMED },
  sprint: { hold: { forward: FULL, keys: ['sprint'] }, strides: 4, leans: LEANS, pitches: CARRIED },
  crouch: { hold: { keys: ['crouch'] }, leans: LEANS, pitches: AIMED },
  sneak: { hold: { forward: FULL, keys: ['crouch'] }, strides: 4, leans: LEANS, pitches: AIMED },
  kneel: { hold: { keys: ['kneel'] }, leans: LEANS, pitches: AIMED },
  prone: { hold: { keys: ['prone'] }, leans: LEANS, pitches: AIMED },
  crawl: { hold: { forward: FULL, keys: ['prone'] }, strides: 4, leans: LEANS, pitches: AIMED },
  hop: { hold: {}, press: { keys: ['jump'] }, during: 'hop', by: 'vy', leans: LEANS, pitches: AIMED },
  leap: { hold: { forward: FULL, keys: ['sprint'] }, press: { forward: FULL, keys: ['sprint', 'jump'] }, during: 'hop', by: 'vy', strides: 4, leans: LEANS, pitches: CARRIED },
  slide: { hold: { forward: FULL, keys: ['sprint'] }, press: { keys: ['crouch'] }, during: 'slide', by: 'slide', strides: 4, leans: LEANS, pitches: AIMED },
  vault: { hold: { forward: FULL, keys: ['sprint'] }, set: { vault: 0.5 }, speed: 4, during: 'vault', by: 'vault', strides: 4, leans: LEANS, pitches: CARRIED },
  dive: { hold: { forward: FULL, keys: ['sprint'] }, press: { forward: FULL, keys: ['sprint', 'prone'] }, during: 'dive', by: 'dive', strides: 4, leans: LEANS, pitches: CARRIED },
  recover: { hold: { forward: FULL, keys: ['sprint'] }, press: { forward: FULL, keys: ['sprint', 'prone'] }, during: 'recover', by: 'recover', strides: 4, leans: LEANS, pitches: CARRIED },
  climb: { hold: {}, set: { climb: 0 }, during: 'climb', by: 'climb', leans: [0], pitches: [0] },
};

/**
 * Defined in the page. `soldierPoses.parts()` is the soldier's own list of hit parts, as the two joints each runs between
 * and its radius. `soldierPoses.act(how, look, stride)` plays one pose through the server's movement step and the page's
 * drawing of an online player, and gives every frame of it: the server's state, the number `by`, and where each joint is
 * drawn, followed by the two CHEST_MARKS. With `how.within` the field is that big and every frame from the first is given, for a player its edge holds up.
 * `soldierPoses.read(how, look)` averages that over the strides, with the player moved to the middle of the field.
 * `soldierPoses.draw(said)` is the page alone: it follows an online player through what a room said of them, one picture
 * each, and gives where each joint was drawn.
 */
export const SOLDIER_POSES = `(() => {
  const { BUTTON, PHASE, ROUND, climbRise, emptyMove, step } = NetShared, DT = 1 / 60, SETTLE = 60;
  const c = new Char(0, 1), joints = [...new Set(c.hit.flatMap(([a, b]) => [a, b]))];
  const fresh = Object.fromEntries(Object.entries(c).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean'));
  c.show(false);
  const marks = () => ${JSON.stringify(CHEST_MARKS)}.map(([x, y, z]) => {
    const chest = c.bones[1], p = new THREE.Vector3(x, y, z).applyQuaternion(chest.quaternion).add(chest.position), s = Math.sin(c.yaw), k = Math.cos(c.yaw);
    return { x: c.x + p.x * k + p.z * s, y: c.y + p.y, z: c.z - p.x * s + p.z * k };
  });
  const drawn = () => [...joints, ...marks()].map((v) => [v.x, v.y, v.z]);
  const restart = (at) => Object.assign(c, fresh, { climb: null, gait: newGait(0), fade: newFade() }, at);
  // Posed as up close wherever the camera is, in a match that is live.
  const matched = (play) => {
    const near = GFX.charNear;
    GFX.charNear = Infinity;
    net = { round: {}, phase: PHASE.live };
    try { return play(); } finally { net = null; GFX.charNear = near; }
  };
  const act = (how, { lean = 0, pitch = 0, yaw = 0 } = {}, stride = 0) => {
    const frames = [], bounds = how.within ?? { x: 1e3, z: 1e3 };
    restart();
    const input = ({ forward = 0, right = 0, keys = [] } = {}) => ({ seq: 0, forward, right, yaw, pitch, buttons: keys.reduce((all, key) => all | BUTTON[key], 0) });
    let s = emptyMove();
    const go = (held) => {
      s = s.climb === undefined ? step(s, held, DT, bounds) : { ...s, climb: s.climb + DT, hop: climbRise(s.climb + DT) };
      s.lean = lean;
      online.follow(c, s, DT);
    };
    const keep = (by) => frames.push({ state: { ...s }, by, joints: drawn() });
    return matched(() => {
      for (let i = 0; i < SETTLE; i++) { go(input(how.hold)); if (how.within) keep(0); }
      if (how.strides) for (const from = c.gait.ph; Math.abs(c.gait.ph - from) < stride / how.strides;) go(input(how.hold));
      if (!how.during) { if (!how.within) keep(0); }
      else {
        Object.assign(s, how.set);
        if (how.speed) Object.assign(s, { vx: -Math.sin(yaw) * how.speed, vz: -Math.cos(yaw) * how.speed });
        const runs = () => s[how.during] > 0 && !(s.climb > ROUND.climb);
        do { go(input(how.press)); if (runs()) keep(s[how.by]); } while (runs() || (how.during === 'recover' && s.dive > 0));
      }
      return frames;
    });
  };
  window.soldierPoses = {
    act,
    draw: (said) => matched(() => {
      restart({ x: said[0].x, z: said[0].z, yaw: said[0].yaw });
      return said.map((o) => { online.follow(c, o, DT); return drawn(); });
    }),
    parts: () => c.hit.map(([a, b, r]) => [joints.indexOf(a), joints.indexOf(b), r]),
    read: (how, look) => {
      const all = Array.from({ length: how.strides ?? 1 }, (_, stride) => act(how, look, stride));
      return all[0].map(({ state, by }, i) => {
        const mean = (j, k) => all.reduce((sum, frames) => sum + frames[i].joints[j][k] - [frames[i].state.x, 0, frames[i].state.z][k], 0) / all.length;
        return { state: { ...state, x: 0, z: 0 }, by, joints: all[0][i].joints.map((_, j) => [mean(j, 0), mean(j, 1), mean(j, 2)]) };
      });
    },
  };
})()`;

/** Opens the game page, stopped, with SOLDIER_POSES in it. */
export async function openSoldier() {
  const page = await openPage('index.html', { draws: false });
  try {
    await page.open('#debug', { drawLoad: false });
    await page.until('!!window.OTB && !document.querySelector("#play").disabled');
    await page.value('OTB.hold(true)');
    await page.value(SOLDIER_POSES);
    return page;
  } catch (e) { await page.close(); throw e; }
}

/** How far, in metres, a joint may be from where it is drawn between two kept moments of a move. */
const MISS = 0.03;

/** The moments to keep from `from` up to `to`: wherever the server, going from one to the next, would miss the soldier. */
function moments(frames, from, to) {
  let worst = MISS, at = -1;
  for (let i = from + 1; i < to; i++) {
    const t = (frames[i].by - frames[from].by) / (frames[to].by - frames[from].by);
    frames[i].rows.forEach((row, n) => {
      const read = placed(between(frames[from].turned[n], frames[to].turned[n], t));
      for (let k = 0; k < row.length; k += 3) {
        const miss = Math.hypot(read[k] - row[k] / 1e3, read[k + 1] - row[k + 1] / 1e3, read[k + 2] - row[k + 2] / 1e3);
        if (miss > worst) { worst = miss; at = i; }
      }
    });
  }
  return at < 0 ? [from] : [...moments(frames, from, at), ...moments(frames, at, to)];
}

/** One pose as the file holds it. */
async function bake(page, { leans, pitches, ...how }) {
  const acts = await page.value(`(${JSON.stringify(leans)}).flatMap((lean) => ${JSON.stringify(pitches)}.map((pitch) => soldierPoses.read(${JSON.stringify(how)}, { lean, pitch })))`);
  const frames = acts[0].map(({ by }, i) => {
    // The joints of a climb keep the rise up the ladder, which is part of the pose.
    const { hop, climb } = acts[0][i].state, lift = climb === undefined ? hop : 0;
    const rows = acts.map((act) => act[i].joints.flatMap(([x, y, z]) => [x, y - lift, z].map((v) => Math.round(v * 1e3) + 0))); // + 0 turns -0 into 0
    return { by, rows, turned: rows.map(turned) };
  }).sort((a, b) => a.by - b.by);
  const last = frames.length - 1, kept = [...(last ? moments(frames, 0, last) : []), last].map((i) => frames[i]);
  return { at: kept.map(({ by }) => Math.round(by * 1e3) / 1e3), leans, pitches, rows: kept.flatMap(({ rows }) => rows) };
}

if (import.meta.main) {
  const page = await openSoldier();
  try {
    const parts = await page.value('soldierPoses.parts()');
    let text = `// Generated from the game page's soldier by tools/bake-soldier-shape.mjs. Do not edit.
import type { Readings } from './soldier.ts';

/** The soldier's hit parts, head and torso first: the two joints each runs between, and its radius in metres. */
export const PARTS: [number, number, number][] = [
${parts.map((part) => `  [${part.join(', ')}],\n`).join('')}];

export const POSES = {
`;
    for (const [name, how] of Object.entries(POSES)) {
      const { at, leans, pitches, rows } = await bake(page, how);
      text += `  ${name}: { at: [${at.join(', ')}], leans: [${leans.join(', ')}], pitches: [${pitches.join(', ')}], rows: [\n${rows.map((row) => `    [${row.join(', ')}],\n`).join('')}  ] },\n`;
      console.log(`${name}: ${at.length} moments, ${rows.length} rows`);
    }
    writeFileSync(OUT, `${text}} satisfies Record<string, Readings>;\n`);
  } finally { await page.close(); }
}
