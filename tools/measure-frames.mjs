// Measures how evenly the game draws: the same seeded match on each field and graphics level, and the same walk through a
// full hub, on this computer's own graphics chip.
// Run: node tools/measure-frames.mjs [--field dallas] [--level low] [--no-hub] [--no-memory] [--json file]
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { FIELDS, FRAMES, LATE_MS, LEVELS, hubWalk, matchOn, memoryOn, rank } from './scenes.mjs';

const { values: ask } = parseArgs({ options: {
  field: { type: 'string', multiple: true, default: FIELDS }, level: { type: 'string', multiple: true, default: LEVELS },
  'no-hub': { type: 'boolean' }, 'no-match': { type: 'boolean' }, 'no-memory': { type: 'boolean' }, json: { type: 'string' },
  profile: { type: 'string' }, 'no-draw': { type: 'boolean' }, points: { type: 'boolean' },
} });
for (const [given, known] of [[ask.field, FIELDS], [ask.level, LEVELS]]) for (const one of given) if (!known.includes(one)) throw new Error(`${one} is not one of ${known.join(', ')}`);
if (ask['no-draw'] && !ask.profile) throw new Error('--no-draw is for CPU profiles, not frame timing');
if (ask['no-hub'] && ask['no-match']) throw new Error('Choose a match, the hub, or both');
if (ask.profile) mkdirSync(ask.profile, { recursive: true });

const captureFor = (name) => !ask.profile ? undefined : async (page, run) => {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('Profiler.start');
    const frames = await run();
    const { profile } = await cdp.send('Profiler.stop');
    if (!profile.samples?.length) throw new Error(`No CPU samples for ${name}`);
    writeFileSync(join(ask.profile, `${name}.cpuprofile`), JSON.stringify(profile));
    return frames;
  } finally { await cdp.detach(); }
};

const round = (n, digits = 1) => +n.toFixed(digits);
const summary = (frames) => {
  const [gap, cpu, calls, triangles] = [0, 1, 2, 3].map((i) => frames.map((f) => f[i]));
  const late = gap.filter((g) => g > LATE_MS).length;
  return {
    'median ms': round(rank(gap, 0.5)), '95% ms': round(rank(gap, 0.95)), '99% ms': round(rank(gap, 0.99)), 'worst gap ms': round(rank(gap, 1)),
    late, 'late %': round(late / gap.length * 100),
    draws: rank(calls, 0.5), 'most draws': rank(calls, 1), triangles: rank(triangles, 0.5), 'most triangles': rank(triangles, 1),
    'main ms': round(rank(cpu, 0.5), 2), 'main 95% ms': round(rank(cpu, 0.95), 2),
    replay: round(frames.at(-1)[4], 3), // a position check, independent of frame timing
  };
};

const load = loadavg()[0], frames = {}, memory = {}, transitions = {};
const draws = !ask['no-draw'], points = !!ask.points, fields = ask['no-match'] ? [] : ask.field;
for (const field of fields) for (const level of ask.level) {
  const name = `${field} ${level}`;
  console.error(`Measuring ${name}`);
  const replay = await matchOn(field, level, { draws, points, frames: points ? 900 : FRAMES, capture: captureFor(`${field}-${level}`) });
  frames[name] = summary(replay);
  if (points) {
    transitions[name] = replay.flatMap((f, i) => f[5] ? [{ phase: f[5], frame: i + 1, 'main ms': round(f[1], 2), 'next gap ms': replay[i + 1] ? round(replay[i + 1][0]) : null }] : []);
    if (!transitions[name].some((f) => f.phase === 'count to live')) throw new Error(`${name} did not reach the next live point`);
  }
}
if (!ask['no-hub']) {
  console.error('Measuring hub');
  frames.hub = summary(await hubWalk({ draws, capture: captureFor('hub') }));
}
if (draws) console.log(`${FRAMES} drawn frames each${points && fields.length ? ' (900 per match with a point change)' : ''}. Late: more than ${round(LATE_MS)} ms after the frame before.`);
else console.log('CPU probe only: WebGL draws bypassed. Frame gaps are not gameplay timing.');
if (ask.profile) console.log('CPU sampling was active; use a run without --profile for frame pacing.');
console.log('Main: elapsed main-thread update and draw submission, not GPU time.');
console.table(frames);
for (const [name, steps] of Object.entries(transitions)) { console.log(`${name} point change`); console.table(steps); }

// Nothing here is timed, so two fields share the wait.
if (fields.length && !ask['no-memory']) {
  for (let i = 0; i < fields.length; i += 2) await Promise.all(fields.slice(i, i + 2).map(async (field) => {
    const { start, after5, after30 } = await memoryOn(field);
    memory[field] = { 'start MB': round(start.heapMB), 'after 5 points MB': round(after5.heapMB), 'after 30 points MB': round(after30.heapMB), 'geometries 5 to 30': `${after5.geometries} to ${after30.geometries}`, 'textures 5 to 30': `${after5.textures} to ${after30.textures}` };
  }));
  console.log('Memory of the page in a match on Low.');
  console.table(memory);
}
if (load > 4) console.log(`This computer was busy (load ${round(load)}) when the run began, so its times may be slower than the game's own.`);
if (ask.json) writeFileSync(ask.json, JSON.stringify({ frames, memory, load, draws, profiled: !!ask.profile, transitions }, null, 1));
