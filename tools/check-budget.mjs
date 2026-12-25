// Intent: CHB2-59 part 3 — gate draw calls, triangles and models.js size from ci/budget.json.
// Run: node tools/check-budget.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage } from '../tests/page.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(readFileSync(join(ROOT, 'ci/budget.json'), 'utf8'));

const modelsBytes = statSync(join(ROOT, 'models.js')).size;
assert.ok(
  modelsBytes <= budget.max.modelsJsBytes,
  `models.js is ${modelsBytes} bytes, over the ${budget.max.modelsJsBytes} byte limit`,
);

const page = await openPage('index.html');
try {
  await page.open();
  await page.until('!!window.OTB && !document.querySelector("#play").disabled');
  const draw = await page.value(`(() => {
    OTB.hold(true);
    OTB.quality.choose('low');
    document.querySelector('#toggle [data-m=game]').click();
    document.querySelector('#play').click();
    const tag = OTB.game.hitChar.bind(OTB.game);
    OTB.game.hitChar = (c, d) => { if (c === OTB.game.you) return; tag(c, d); };
    const samples = [];
    for (let i = 0; i < 720; i++) {
      OTB.step(1 / 60, true);
      if (OTB.game.phase === 'live') samples.push([OTB.renderer.info.render.calls, OTB.renderer.info.render.triangles]);
    }
    if (!samples.length) throw new Error('match phase ' + OTB.game.phase);
    const q = (arr, p) => {
      const a = [...arr].sort((x, y) => x - y);
      return a[Math.min(a.length - 1, Math.floor(a.length * p))];
    };
    return {
      calls: q(samples.map((s) => s[0]), 0.5),
      triangles: q(samples.map((s) => s[1]), 0.5),
      frames: samples.length,
      px: [OTB.renderer.domElement.width, OTB.renderer.domElement.height],
    };
  })()`);
  assert.ok(
    draw.calls <= budget.max.drawCalls,
    `match draw calls ${draw.calls}, over the ${budget.max.drawCalls} limit on Low`,
  );
  assert.ok(
    draw.triangles <= budget.max.triangles,
    `match triangles ${draw.triangles}, over the ${budget.max.triangles} limit on Low`,
  );
  console.log(JSON.stringify({ modelsJsBytes: modelsBytes, ...draw, max: budget.max }));
} finally {
  await page.close();
}
