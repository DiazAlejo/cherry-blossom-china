// Measures how evenly the game draws: the same seeded match on each field and graphics level, and the same walk through a
// full hub, on this computer's own graphics chip.
// Run: node tools/measure-frames.mjs [--field dallas] [--level low] [--no-hub] [--no-memory] [--json file]
// Close other programs first, and compare only runs made on the same computer. The whole run takes about four minutes.
import { writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { parseArgs } from 'node:util';
import { FIELDS, FRAMES, LATE_MS, LEVELS, hubWalk, matchOn, memoryOn, rank } from './scenes.mjs';

const { values: ask } = parseArgs({ options: {
  field: { type: 'string', multiple: true, default: FIELDS }, level: { type: 'string', multiple: true, default: LEVELS },
  'no-hub': { type: 'boolean' }, 'no-memory': { type: 'boolean' }, json: { type: 'string' },
} });
for (const [given, known] of [[ask.field, FIELDS], [ask.level, LEVELS]]) for (const one of given) if (!known.includes(one)) throw new Error(`${one} is not one of ${known.join(', ')}`);

const round = (n, digits = 1) => +n.toFixed(digits);
const summary = (frames) => {
  const [gap, cpu, calls, triangles] = [0, 1, 2, 3].map((i) => frames.map((f) => f[i]));
  return {
    'median ms': round(rank(gap, 0.5)), '95% ms': round(rank(gap, 0.95)), '99% ms': round(rank(gap, 0.99)),
    'late %': round(gap.filter((g) => g > LATE_MS).length / gap.length * 100),
    draws: rank(calls, 0.5), 'most draws': rank(calls, 1), triangles: rank(triangles, 0.5), 'most triangles': rank(triangles, 1),
    'cpu ms': round(rank(cpu, 0.5), 2), 'cpu 95% ms': round(rank(cpu, 0.95), 2),
    replay: round(frames.at(-1)[4], 3), // where everyone stands at the end: equal when two runs drew the same match
  };
};

const load = loadavg()[0], frames = {}, memory = {};
for (const field of ask.field) for (const [level, seen] of Object.entries(await matchOn(field, ask.level))) frames[`${field} ${level}`] = summary(seen);
if (!ask['no-hub']) frames.hub = summary(await hubWalk());
console.log(`${FRAMES} drawn frames each. Late: more than ${round(LATE_MS)} ms after the frame before.`);
console.table(frames);

// Nothing here is timed, so two fields share the wait.
if (!ask['no-memory']) {
  for (let i = 0; i < ask.field.length; i += 2) await Promise.all(ask.field.slice(i, i + 2).map(async (field) => {
    const { start, after5, after30 } = await memoryOn(field);
    memory[field] = { 'start MB': round(start.heapMB), 'after 5 points MB': round(after5.heapMB), 'after 30 points MB': round(after30.heapMB), 'geometries 5 to 30': `${after5.geometries} to ${after30.geometries}`, 'textures 5 to 30': `${after5.textures} to ${after30.textures}` };
  }));
  console.log('Memory of the page in a match on Low.');
  console.table(memory);
}
if (load > 4) console.log(`This computer was busy (load ${round(load)}) when the run began, so its times may be slower than the game's own.`);
if (ask.json) writeFileSync(ask.json, JSON.stringify({ frames, memory, load }, null, 1));
