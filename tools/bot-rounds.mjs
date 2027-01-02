// Plays rounds between the game's own bots and says how they went. The same seeds give the same rounds.
//   node tools/bot-rounds.mjs --field all --rounds 100
//   node tools/bot-rounds.mjs --field dallas --foxes rush --herons std --rounds 40 --first both --out rounds
// Bots are not people: this finds what a change does to them, and a field or a tactic that is lopsided for them.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS, mapOf, placements } from '../backend/shared/maps.ts';
import { OPENINGS } from '../backend/shared/bots.ts';
import { KINDS } from '../backend/shared/cover.ts';
import { attackDir } from '../backend/shared/ends.ts';
import { openPage } from '../tests/page.mjs';

const LEVELS = ['rookie', 'club', 'pro'], SIDES = ['foxes', 'herons'], CELL = 1.5;  // metres across a square of the maps
const BALANCE_ROUNDS = 1664, MIN_WIN_SHARE = .45, MAX_WIN_SHARE = .55;
export const TACTICS = ['std', 'hold', 'rush', 'rush1', 'late1', 'push', 'lead', 'nododge'];

const PLAN_PAIRS = OPENINGS.flatMap(a => OPENINGS.filter(b => a !== b).map(b => [a, b]));
// A multiple of the 12 ordered pairs. Each plan then decides about 830 points, enough that four even plans on four fields stay under
// the 55% cap in about 97 runs of 100; at a quarter of that they did in about 23.
const STUDY_ROUNDS = 1680;
const ADAPTIVE_ROUNDS = 420;  // the adaptive series only has to show selection share, side balance and length
// With end swapping, an unshifted 12-round cycle would pin each ordered pair to one starting end.
const pairAt = (i) => PLAN_PAIRS[(i + Math.floor(i / PLAN_PAIRS.length) % 2) % PLAN_PAIRS.length];

const HELP = `node tools/bot-rounds.mjs [options]
  --field   ${MAPS.map((m) => m.id).join(', ')} or all (${MAPS[0].id})
  --rounds  how many seeds to play on each field (40). A seed is played as the point of that number: odd ones
            from the first point's ends, even ones with the ends swapped
  --from    the first seed (1)
  --foxes, --herons  a side's tactic (std):
            std the game's own bots; hold stay at the first cover; rush all to the bell at Go; rush1 one does;
            late1 one does after 15 s; push move up more often; lead stay put once a player ahead; nododge never dodge
  --level   the Herons' skill: ${LEVELS.join(', ')} (club, which the Foxes always have)
  --first   the side that decides, moves and fires first in every step: foxes, herons, or both to play each seed each way (foxes)
  --out     a folder for the rounds, dart by dart, and two maps of each field
  --balance  play equal Club bots in game order, on all fields by default (${BALANCE_ROUNDS} seeds per field);
             exit unsuccessfully if a field has no winner in any round, or either side or either end wins outside
             45–55% of decided rounds
  --openings  pair all four openings evenly (default ${STUDY_ROUNDS} seeds per field), then play ${ADAPTIVE_ROUNDS} adaptive rounds.
              Checks plan wins, selection share, adaptive side balance and Tournament length. Also checks Rookie and Pro on Tournament.`;

export function options(args) {
  const balance = args.includes('--balance'), openings = args.includes('--openings');
  if (balance && openings) throw new Error('Choose --balance or --openings');
  const o = { field: balance || openings ? 'all' : MAPS[0].id, rounds: String(openings ? STUDY_ROUNDS : balance ? BALANCE_ROUNDS : 40), from: '1', foxes: 'std', herons: 'std', level: 'club', first: 'foxes', out: '' };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--balance' || args[i] === '--openings') continue;
    const name = args[i].replace(/^--/, '');
    if (!(name in o) || args[i + 1] === undefined) throw new Error(`Unknown option ${args[i]}\n${HELP}`);
    o[name] = args[++i];
  }
  const oneOf = (name, list) => { if (!list.includes(o[name])) throw new Error(`--${name} is one of ${list.join(', ')}`); };
  oneOf('field', [...MAPS.map((m) => m.id), 'all']); oneOf('foxes', TACTICS); oneOf('herons', TACTICS); oneOf('level', LEVELS); oneOf('first', [...SIDES, 'both']);
  const whole = (name, least) => { const n = Number(o[name]); if (!Number.isSafeInteger(n) || n < least) throw new Error(`--${name} is a whole number, ${least} or more`); return n; };
  if ((balance || openings) && (o.foxes !== 'std' || o.herons !== 'std' || o.level !== 'club' || o.first !== 'foxes')) {
    throw new Error('The study uses Club bots with their usual tactics and game order');
  }
  const rounds = whole('rounds', balance || openings ? 401 : 1);
  if (openings && rounds % PLAN_PAIRS.length) throw new Error('--openings needs the same number of seeds per ordered plan pair (a multiple of 12)');
  return { ...o, balance, openings, rounds, from: whole('from', 0), level: LEVELS.indexOf(o.level),
    fields: o.field === 'all' ? MAPS.map((m) => m.id) : [o.field], orders: o.first === 'both' ? [0, 1] : [SIDES.indexOf(o.first)] };
}

export async function playRounds(field, { rounds, from, foxes, herons, level, orders, openings }) {
  const page = await openPage('index.html', { draws: false });
  const ready = '!!window.OTB && !document.querySelector("#play").disabled';
  try {
    await page.open(); await page.until(ready);
    await page.value(`localStorage.setItem('park-settings', '${JSON.stringify({ field })}')`);
    await page.open(); await page.until(ready); await page.value('OTB.hold(true), 0');
    await page.value(readFileSync(new URL('./bot-rounds-page.js', import.meta.url), 'utf8'));
    const play = (seed, first, extra = {}) => page.value(`botRound(${JSON.stringify({ seed, foxes, herons, level, first, ...extra })})`);
    const played = [];
    for (let seed = from; seed < from + rounds; seed++) {
      for (const first of orders) played.push(await play(seed, first, openings ? { plans: pairAt(seed - from) } : {}));
    }
    if (openings) {
      const adaptive = [], skills = [[], [], []];
      for (let seed = from; seed < from + Math.min(rounds, ADAPTIVE_ROUNDS); seed++) adaptive.push(await play(seed, 0, { adaptive: true }));
      if (field === 'tournament') for (const skill of [0, 1, 2]) {
        for (let i = 0; i < 120; i++) skills[skill].push(await play(from + rounds + i, 0, { level: skill, plans: pairAt(i) }));
      }
      return { played, adaptive, skills };
    }
    return played;
  } finally {
    await page.close();
    if (page.errors.length) throw new Error(page.errors[0]);
  }
}

/* ---------- the numbers ---------- */
// Wilson's 95% range for a share of n, from 0 to 1
export function range95(won, n) {
  const z = 1.96, p = won / n, d = 1 + z * z / n, mid = p + z * z / 2 / n, half = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n);
  return [(mid - half) / d, (mid + half) / d];
}
const sorted = (list) => [...list].sort((a, b) => a - b);
const middle = (list) => { const s = sorted(list), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const teamOf = (seat) => seat > 2 ? 1 : 0;
// Placements reflect across midfield; flipping z would put north-lane events on the south lane.
const reflected = (round, seat, [x, , z]) => [attackDir(teamOf(seat), round) * x, z];

export function summary(field, played) {
  const all = (what) => played.flatMap((r) => r.log.filter((e) => e.what === what)), darts = all('dart'), outs = all('out');
  const wins = [0, 1].map((side) => played.filter((r) => r.winner === side).length), decided = wins[0] + wins[1];
  // the team attacking toward +x started at the west end
  const west = played.filter((r) => (r.winner === 0 || r.winner === 1) && attackDir(r.winner, r.seed) === 1).length;
  const seconds = sorted(played.map((r) => r.seconds)), at = (share) => seconds[Math.min(seconds.length - 1, Math.floor(seconds.length * share))];
  const why = {};
  for (const r of played) { const k = r.why.replace(/^.* rang the bell$/, 'rang the bell'); why[k] = (why[k] ?? 0) + 1; }
  return { field, first: played[0].first, rounds: played.length, foxes: wins[0], herons: wins[1], nobody: played.length - decided,
    foxesShare: decided ? wins[0] / decided : null, foxesRange: decided ? range95(wins[0], decided) : null,
    west, east: decided - west, westShare: decided ? west / decided : null,
    seconds: { median: middle(seconds), from: at(.1), to: at(.9) }, why,
    dartsEach: darts.length / played.length, outsEach: outs.length / played.length, metres: outs.length ? middle(outs.map((e) => e.apart)) : null,
    fired: played.flatMap((r) => r.log.filter((e) => e.what === 'dart').map((e) => reflected(r.seed, e.by, e.from))),
    fell: played.flatMap((r) => r.log.filter((e) => e.what === 'out').map((e) => reflected(r.seed, e.who, e.at))) };
}

/* ---------- the maps ---------- */
function squares(field, places) {
  const M = mapOf(field), wide = Math.ceil(2 * M.fx / CELL), deep = Math.ceil(2 * M.fz / CELL), n = Array.from({ length: deep }, () => Array(wide).fill(0));
  for (const [x, z] of places) { const i = Math.floor((x + M.fx) / CELL), j = Math.floor((z + M.fz) / CELL); if (n[j]?.[i] !== undefined) n[j][i]++; }
  return n;
}
function mapText(field, places) {
  const n = squares(field, places), most = Math.max(...n.flat(), 1);
  return n.map((row) => '    ' + row.map((v) => v ? '123456789'[Math.min(8, Math.floor(9 * v / most))] : '.').join('')).join('\n');
}
function mapSvg(field, places, title) {
  const M = mapOf(field), S = 20, X = (x) => ((x + M.fx) * S).toFixed(1), Z = (z) => ((z + M.fz) * S + 40).toFixed(1), n = squares(field, places), most = Math.max(...n.flat(), 1);
  const heat = n.flatMap((row, j) => row.map((v, i) => v ? `<rect x="${(i * CELL * S).toFixed(1)}" y="${(j * CELL * S + 40).toFixed(1)}" width="${CELL * S}" height="${CELL * S}" fill="#c0392b" fill-opacity="${(.1 + .8 * v / most).toFixed(2)}"><title>${v}</title></rect>` : ''));
  // each piece as its solid parts from above
  const cover = placements(M).filter((p) => p.type !== 'bell').flatMap((p) => {
    const c = Math.cos(p.r), s = Math.sin(p.r), at = ([u, w]) => `${X(p.x + u * c + w * s)},${Z(p.z - u * s + w * c)}`, box = (hx, hz) => [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    return KINDS[p.type].hit.map((h) => {
      let ring = [];
      if ('b' in h) { const [x, , z, hx, , hz, t = 0] = h.b, a = Math.cos(t), b = Math.sin(t); ring = box(hx, hz).map(([u, w]) => [x + u * a + w * b, z - u * b + w * a]); }
      else if ('p' in h) for (let i = 3; i < h.p.length; i += 2) ring.push([h.p[i], h.p[i + 1]]);
      return ring.length ? `<polygon points="${ring.map(at).join(' ')}" fill="#444"/>` : '';
    });
  });
  const w = 2 * M.fx * S, h = 2 * M.fz * S;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h + 40}" font-family="sans-serif" font-size="18"><rect width="100%" height="100%" fill="#fff"/><text x="8" y="26">${title}</text><clipPath id="field"><rect y="40" width="${w}" height="${h}"/></clipPath><g clip-path="url(#field)">${heat.join('')}${cover.join('')}</g><rect y="40" width="${w}" height="${h}" fill="none" stroke="#444"/></svg>\n`;
}

/* ---------- the command ---------- */
const percent = (v) => `${(100 * v).toFixed(0)}%`;
export function told(s) {
  const share = s.foxesShare === null ? 'nobody won a round' : `Foxes win ${percent(s.foxesShare)} of decided rounds (95% range ${percent(s.foxesRange[0])} to ${percent(s.foxesRange[1])})`;
  return `${mapOf(s.field).name}: ${s.rounds} bot rounds, the ${s.first ? 'Herons' : 'Foxes'} first in every step
  ${share}: ${s.foxes} to the Foxes, ${s.herons} to the Herons, ${s.nobody} to nobody
  By starting end: ${s.west} from the west, ${s.east} from the east
  Round length: median ${s.seconds.median.toFixed(1)} s, 8 in 10 between ${s.seconds.from.toFixed(1)} and ${s.seconds.to.toFixed(1)} s
  Darts: ${s.dartsEach.toFixed(1)} a round. Knockouts: ${s.outsEach.toFixed(1)} a round, median distance ${s.metres === null ? 'none' : s.metres.toFixed(1) + ' m'}
  Ended by: ${Object.entries(s.why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}
  Where darts were fired from, both sides attacking to the right (9 is the most, . is none):
${mapText(s.field, s.fired)}
  Where players were knocked out:
${mapText(s.field, s.fell)}
`;
}

function openingReport(field, { played, adaptive, skills }) {
  const matchup = played.filter(r => r.plans.includes('hold') && r.plans.includes('bell'));
  const decidedMatchup = matchup.filter(r => r.winner !== null);
  const holdWins = decidedMatchup.filter(r => r.plans[r.winner] === 'hold').length;
  const runnersOut = matchup.filter(r => {
    const go = r.log.find(e => e.what === 'opening');
    return r.bellRunner != null && r.log.some(e => e.what === 'out' && e.who === r.bellRunner && e.t <= go.t + 12);
  }).length;
  const climbed = matchup.filter(r => r.log.some(e => e.what === 'climb' && e.who === r.bellRunner)).length;
  console.log(`Hold vs Bell: ${holdWins}/${decidedMatchup.length} Hold wins (${matchup.length - decidedMatchup.length} draws); ${runnersOut}/${matchup.filter(r => r.bellRunner != null).length} runners out within 12 s of Go, ${climbed} started up the ladder`);
  let pass = true;
  const require = (ok, line) => { console.log(`${ok ? 'Pass' : 'Fail'}: ${line}`); pass &&= ok; };
  for (const plan of OPENINGS) {
    const trials = played.filter(r => r.plans.includes(plan)), decided = trials.filter(r => r.winner !== null);
    const wins = decided.filter(r => r.plans[r.winner] === plan).length;
    const picks = adaptive.flatMap(r => r.plans).filter(p => p === plan).length;
    require(decided.length > 0 && wins / decided.length <= .55, `${plan} won ${wins}/${decided.length} decided points (${trials.length - decided.length} draws)`);
    require(picks <= .4 * adaptive.length * 2, `${plan} picked ${picks}/${adaptive.length * 2} side openings`);
  }
  const s = summary(field, adaptive);
  require(s.foxesShare !== null && s.foxesShare >= MIN_WIN_SHARE && s.foxesShare <= MAX_WIN_SHARE,
    `adaptive side balance: ${s.foxes} Foxes, ${s.herons} Herons, ${s.nobody} draws`);
  if (field === 'tournament') {
    require(s.seconds.median >= 35 && s.seconds.median <= 55, `adaptive median ${s.seconds.median.toFixed(1)} s (35–55 s)`);
    const shares = skills.map(rounds => {
      const decided = rounds.filter(r => r.winner !== null);
      return decided.filter(r => r.winner === 1).length / decided.length;
    });
    require(shares[0] < shares[1] && shares[1] < shares[2],
      `Herons vs Club: ${LEVELS.map((name, i) => `${name} ${percent(shares[i])}`).join(', ')}`);
  }
  return pass;
}

async function main() {
  if (process.argv.includes('--help')) { console.log(HELP); return; }
  const o = options(process.argv.slice(2));
  if (o.out) mkdirSync(o.out, { recursive: true });
  for (const field of o.fields) {
    const result = await playRounds(field, o), played = o.openings ? result.adaptive : result;
    const s = summary(field, played), name = mapOf(field).name;
    if (o.openings) {
      console.log(`${name}: ${result.played.length} paired-plan rounds and ${played.length} adaptive rounds`);
      if (!openingReport(field, result)) process.exitCode = 1;
    }
    if (o.balance) {
      // the seeds take both ends in turn, so a team's share alone would even out an end that is better than the other
      const pass = [s.foxesShare, s.westShare].every((share) => share !== null && share >= MIN_WIN_SHARE && share <= MAX_WIN_SHARE);
      console.log(`${name}: ${pass ? 'within' : 'outside'} 45–55% — ${s.foxes} Foxes wins, ${s.herons} Herons wins, ${s.west} from the west end, ${s.east} from the east, ${s.nobody} draws (${s.rounds} seeds)`);
      if (!pass) process.exitCode = 1;
    }
    // the two rounds of one seed are not independent, so the two orders are never counted together
    for (const first of o.orders) console.log(told(summary(field, played.filter((r) => r.first === first))));
    if (!o.out) continue;
    writeFileSync(join(o.out, `${field}.json`), JSON.stringify(o.openings ? result : played));
    writeFileSync(join(o.out, `${field}-darts.svg`), mapSvg(field, s.fired, `${name}: where ${s.fired.length} darts were fired from, everyone attacking to the right`));
    writeFileSync(join(o.out, `${field}-knockouts.svg`), mapSvg(field, s.fell, `${name}: where ${s.fell.length} players were knocked out, everyone attacking to the right`));
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main().catch((e) => { console.error(e.message); process.exitCode = 1; });
