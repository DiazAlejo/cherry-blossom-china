// Tries one opening's cover at many depths and widths on one field, against the other three openings.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPage } from '../tests/page.mjs';

const [field, lever, shard, shards, out] = process.argv.slice(2);
const FROM = 6001, ROUNDS = 420;
const LEVERS = {
  // A Bell depth of 0 keeps the cover nearest the field's usual spots, which is the setting in use.
  bell: { plan: 'bell', keys: ['bellDepth', 'bellSpread'], control: [0, 1], values: [[.08, .14, .20, .26, .32], [1, 3]] },
  flank: { plan: 'flank', keys: ['flankDepth', 'flankWidth'], control: [.30, .85], values: [[.22, .26, .30, .34, .38], [.65, .85, 1]] },
};
const L = LEVERS[lever];
const PAIRS = ['hold', 'bell', 'flank', 'middle'].filter(o => o !== L.plan).flatMap(o => [[L.plan, o], [o, L.plan]]);
const pairAt = i => PAIRS[(i + Math.floor(i / PAIRS.length) % 2) % PAIRS.length];

const page = await openPage('index.html', { draws: false });
const ready = '!!window.OTB && !document.querySelector("#play").disabled';
try {
  await page.open(); await page.until(ready);
  await page.value(`localStorage.setItem('park-settings', '${JSON.stringify({ field })}')`);
  await page.open(); await page.until(ready); await page.value('OTB.hold(true), 0');
  await page.value(readFileSync(new URL('./bot-rounds-page.js', import.meta.url), 'utf8'));
  const set = (a, b) => `Object.assign(NetShared.BOTS.opening, { ${L.keys[0]}: ${a}, ${L.keys[1]}: ${b} })`;
  const signature = (a, b) => page.value(`(() => { ${set(a, b)}; return JSON.stringify([0, 1].flatMap(team => [-1, 1].map(flank => {
    const side = game.chars.filter(c => c !== game.you && c.team === team);
    brain.openSide(side, { plan: '${L.plan}', flank });
    return side.map(c => c.spot && [c.spot.x.toFixed(1), c.spot.z.toFixed(1)].join(',')).sort();
  }))); })()`);
  const variants = [], seen = new Set();
  for (const [a, b] of [L.control, ...L.values[0].flatMap(a => L.values[1].map(b => [a, b]))]) {
    const spots = await signature(a, b);
    if (!seen.has(spots)) { seen.add(spots); variants.push({ a, b, spots }); }
  }
  console.log(`${field} ${lever}: ${variants.length} settings pick different cover`);
  mkdirSync(out, { recursive: true });
  const done = [];
  for (const [index, v] of variants.entries()) {
    if (index % Number(shards) !== Number(shard)) continue;
    await page.value(`${set(v.a, v.b)}, 0`);
    const results = Object.fromEntries(PAIRS.flatMap(p => p).filter(o => o !== L.plan).map(o => [o, [0, 0]]));
    for (let i = 0; i < ROUNDS; i++) {
      const plans = pairAt(i);
      const r = await page.value(`botRound(${JSON.stringify({ seed: FROM + i, foxes: 'std', herons: 'std', level: 1, first: 0, plans })})`);
      if (r.winner === null) continue;
      const other = plans.find(p => p !== L.plan);
      results[other][1]++;
      if (r.plans[r.winner] === L.plan) results[other][0]++;
    }
    done.push({ ...v, results });
    writeFileSync(join(out, `${field}-${lever}-${shard}.json`), JSON.stringify(done));
    console.log(`SWEEP ${field} ${lever} ${v.a} ${v.b} ${Object.entries(results).map(([k, [w, n]]) => `${k} ${w}/${n}`).join(' ')}`);
  }
} finally {
  await page.close();
  if (page.errors.length) throw new Error(page.errors[0]);
}
