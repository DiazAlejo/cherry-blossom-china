// Tries how far forward and how wide the Hold opening takes cover, against the other three openings.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPage } from '../tests/page.mjs';

const [field, index, out] = process.argv.slice(2);
const FROM = 6001, ROUNDS = 420;
const DEPTHS = [.06, .10, .14, .18, .24, .30], SPREADS = [1, 3];
const PAIRS = ['bell', 'flank', 'middle'].flatMap(o => [['hold', o], [o, 'hold']]);
const pairAt = i => PAIRS[(i + Math.floor(i / PAIRS.length) % 2) % PAIRS.length];

const page = await openPage('index.html', { draws: false });
const ready = '!!window.OTB && !document.querySelector("#play").disabled';
try {
  await page.open(); await page.until(ready);
  await page.value(`localStorage.setItem('park-settings', '${JSON.stringify({ field })}')`);
  await page.open(); await page.until(ready); await page.value('OTB.hold(true), 0');
  await page.value(readFileSync(new URL('./bot-rounds-page.js', import.meta.url), 'utf8'));
  const set = (d, s) => `Object.assign(NetShared.BOTS.opening, { holdDepth: ${d}, holdSpread: ${s} })`;
  const signature = (d, s) => page.value(`(() => { ${set(d, s)}; return JSON.stringify([0, 1].map(team => {
    const side = game.chars.filter(c => c !== game.you && c.team === team);
    brain.openSide(side, { plan: 'hold', flank: 1 });
    return side.map(c => c.spot && [c.spot.x.toFixed(1), c.spot.z.toFixed(1)].join(',')).sort();
  })); })()`);
  // Depth 0 keeps the cover nearest each start, which is the setting in use.
  const variants = [], seen = new Set();
  for (const [d, s] of [[0, 1], ...DEPTHS.flatMap(d => SPREADS.map(s => [d, s]))]) {
    const spots = await signature(d, s);
    if (!seen.has(spots)) { seen.add(spots); variants.push({ depth: d, spread: s, spots }); }
  }
  console.log(`${field}: ${variants.length} settings pick different cover`);
  const v = variants[Number(index)];
  if (v) {
    await page.value(`${set(v.depth, v.spread)}, 0`);
    const results = { bell: [0, 0], flank: [0, 0], middle: [0, 0] };
    for (let i = 0; i < ROUNDS; i++) {
      const plans = pairAt(i);
      const r = await page.value(`botRound(${JSON.stringify({ seed: FROM + i, foxes: 'std', herons: 'std', level: 1, first: 0, plans })})`);
      if (r.winner === null) continue;
      const other = plans.find(p => p !== 'hold');
      results[other][1]++;
      if (r.plans[r.winner] === 'hold') results[other][0]++;
    }
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${field}-${index}.json`), JSON.stringify({ ...v, results }));
    console.log(`${field} hold depth ${v.depth} spread ${v.spread}: ${Object.entries(results).map(([k, [w, n]]) => `vs ${k} ${w}/${n}`).join(', ')} spots ${v.spots}`);
  }
} finally {
  await page.close();
  if (page.errors.length) throw new Error(page.errors[0]);
}
