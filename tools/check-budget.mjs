// Intent: gate match draw calls, triangles and models.js size against ci/budget.json on Low graphics.
// Run: node tools/check-budget.mjs. Needs Playwright Chromium and network for Three.js.
// Re-measure medians on Low at 1440×900@2x before raising any limit in ci/budget.json.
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

const page = await openPage('index.html', { viewport: { width: 1440, height: 900, deviceScaleFactor: 2 } });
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
    // Step the full countdown without drawing; sample ~20 drawn live frames in short bursts.
    const burstLen = 5;
    const bursts = 4;
    const gap = 105;
    let liveStep = 0;
    let burstLeft = 0;
    let burstsDone = 0;
    for (let i = 0; i < 720; i++) {
      const live = OTB.game.phase === 'live';
      let drawFrame = false;
      if (live) {
        liveStep++;
        if (burstsDone < bursts) {
          if (burstLeft > 0) {
            drawFrame = true;
            burstLeft--;
            if (burstLeft === 0) burstsDone++;
          } else if (liveStep === 1 || (liveStep - 1) % gap === 0) {
            drawFrame = true;
            burstLeft = burstLen - 1;
          }
        }
      }
      OTB.step(1 / 60, drawFrame);
      if (drawFrame) {
        samples.push([OTB.renderer.info.render.calls, OTB.renderer.info.render.triangles]);
      }
    }
    if (!samples.length) throw new Error('match phase ' + OTB.game.phase);
    const median = (arr) => {
      const a = [...arr].sort((x, y) => x - y);
      return a[Math.floor(a.length * 0.5)];
    };
    return {
      calls: median(samples.map((s) => s[0])),
      triangles: median(samples.map((s) => s[1])),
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
