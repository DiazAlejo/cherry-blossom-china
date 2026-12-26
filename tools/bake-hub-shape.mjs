// Writes what the hub's walls and floors are for the server, read from the hub page that builds them:
//   node tools/bake-hub-shape.mjs && npm --prefix backend run build:game
// Run it after anything in game/hub/ that adds, moves or removes a solid or a deck. tests/hub.test.mjs fails until then.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openPage } from '../tests/page.mjs';

const OUT = fileURLToPath(new URL('../backend/shared/hub-shape.ts', import.meta.url));

/** Read in the page: its solids and decks to a tenth of a millimetre. */
export const READ_SHAPE = `(() => {
  const r = (v) => Math.round(v * 1e4) / 1e4 + 0; // + 0 turns -0 into 0
  return {
    solids: HUB.solids.map((o) => o.r ? { x: r(o.x), z: r(o.z), y0: r(o.y0), y1: r(o.y1), r: r(o.r) } : { x: r(o.x), z: r(o.z), y0: r(o.y0), y1: r(o.y1), hx: r(o.hx), hz: r(o.hz), c: r(o.c), s: r(o.s) }),
    decks: HUB.decks.map((o) => ({ x: r(o.x), z: r(o.z), hx: r(o.hx), hz: r(o.hz), c: r(o.c), s: r(o.s), top: r(o.top) })),
  };
})()`;

if (import.meta.main) {
  const page = await openPage('hub.html');
  try {
    await page.open(undefined, '#debug&views');
    await page.until('!!window.HUB');
    const { solids, decks } = await page.value(READ_SHAPE);
    const rows = (list) => list.map((o) => `  { ${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(', ')} },\n`).join('');
    writeFileSync(OUT, `// Generated from the hub page by tools/bake-hub-shape.mjs. Do not edit.\nimport type { HubDeck, HubSolid } from './hub.ts';\n\nexport const SOLIDS: HubSolid[] = [\n${rows(solids)}];\n\nexport const DECKS: HubDeck[] = [\n${rows(decks)}];\n`);
    console.log(`${solids.length} solids and ${decks.length} decks`);
  } finally { await page.close(); }
}
