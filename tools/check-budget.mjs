// Intent: gate the draw calls and triangles of the hub and of a match on each field on Low, and the models' download
// size, against ci/budget.json. The scenes are those of tools/measure-frames.mjs, counted without drawing them.
// Run: node tools/check-budget.mjs. Needs Playwright Chromium. It prints the medians to put in ci/budget.json; a limit is 5% over its median.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { FIELDS, hubWalk, matchOn, rank } from './scenes.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(readFileSync(join(ROOT, 'ci/budget.json'), 'utf8'));

// What a first visit downloads: models.bin is compressed as it stands, models.js by the host.
const modelsBytes = readFileSync(join(ROOT, 'models.bin')).length + gzipSync(readFileSync(join(ROOT, 'models.js'))).length;
assert.ok(
  modelsBytes <= budget.max.modelsDownloadBytes,
  `models.bin and models.js download as ${modelsBytes} bytes, over the ${budget.max.modelsDownloadBytes} byte limit`,
);

// Two pages at a time: a hosted runner has few processors.
const scenes = ['hub', ...FIELDS], seen = {};
const next = async () => {
  for (let scene; (scene = scenes.shift());) {
    const frames = scene === 'hub' ? await hubWalk({ draws: false }) : (await matchOn(scene, ['low'], { draws: false })).low;
    seen[scene] = { drawCalls: rank(frames.map((f) => f[2]), 0.5), triangles: rank(frames.map((f) => f[3]), 0.5) };
  }
};
await Promise.all([next(), next()]);
console.log(JSON.stringify({ modelsDownloadBytes: modelsBytes, ...seen }, null, 1));
const over = Object.entries(seen).flatMap(([scene, counts]) => Object.entries(counts).filter(([what, n]) => n > budget.max[scene][what]).map(([what, n]) => `${scene} ${what} ${n}, over the ${budget.max[scene][what]} limit`));
assert.deepEqual(over, []);
