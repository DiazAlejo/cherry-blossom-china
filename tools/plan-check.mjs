// Plays one candidate setting at the study's full size, on seeds the sweeps did not use.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPage } from '../tests/page.mjs';

const CANDIDATES = [
  ['shoothouse', { holdDepth: .24, holdSpread: 1, bellDepth: .26, bellSpread: 3 }],
  ['shoothouse', { holdDepth: .18, holdSpread: 3, bellDepth: .26, bellSpread: 3 }],
  ['shoothouse', { holdDepth: .06, holdSpread: 3, bellDepth: .08, bellSpread: 3 }],
  ['shoothouse', { holdDepth: .06, holdSpread: 3, bellDepth: .26, bellSpread: 3 }],
  ['dallas', { flankDepth: .26, flankWidth: .65 }],
  ['dallas', { flankDepth: .34, flankWidth: .65 }],
];
const [index, out] = process.argv.slice(2);
const [field, setting] = CANDIDATES[Number(index)];
const FROM = 8001, ROUNDS = 1680, PLANS = ['hold', 'bell', 'flank', 'middle'];
const PAIRS = PLANS.flatMap(a => PLANS.filter(b => a !== b).map(b => [a, b]));
const pairAt = i => PAIRS[(i + Math.floor(i / PAIRS.length) % 2) % PAIRS.length];

const page = await openPage('index.html', { draws: false });
const ready = '!!window.OTB && !document.querySelector("#play").disabled';
try {
  await page.open(); await page.until(ready);
  await page.value(`localStorage.setItem('park-settings', '${JSON.stringify({ field })}')`);
  await page.open(); await page.until(ready); await page.value('OTB.hold(true), 0');
  await page.value(readFileSync(new URL('./bot-rounds-page.js', import.meta.url), 'utf8'));
  await page.value(`Object.assign(NetShared.BOTS.opening, ${JSON.stringify(setting)}), 0`);
  const wins = Object.fromEntries(PLANS.map(p => [p, [0, 0]])), matchups = {};
  for (let i = 0; i < ROUNDS; i++) {
    const plans = pairAt(i);
    const r = await page.value(`botRound(${JSON.stringify({ seed: FROM + i, foxes: 'std', herons: 'std', level: 1, first: 0, plans })})`);
    if (r.winner === null) continue;
    const won = r.plans[r.winner], [a, b] = [...plans].sort();
    for (const p of plans) wins[p][1]++;
    wins[won][0]++;
    const m = matchups[`${a} ${b}`] ??= [0, 0];
    m[1]++; if (won === a) m[0]++;
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${field}-${index}.json`), JSON.stringify({ field, setting, wins, matchups }));
  console.log(`CHECK ${index} ${field} ${JSON.stringify(setting)} ${PLANS.map(p => `${p} ${wins[p].join('/')}`).join(' ')}`);
  console.log(`MATCHUPS ${index} ${JSON.stringify(matchups)}`);
} finally {
  await page.close();
  if (page.errors.length) throw new Error(page.errors[0]);
}
