// Intent: the hub behaves the same now that it takes its houses, covers and lanterns from the game's files, and still opens straight from disk.
// Run: node --test tests/hub.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { copyWithout, openPage } from './page.mjs';

let page;
before(async () => { page = await openPage('hub.html'); });
after(() => page.close());

test('stops a walker at the back of each practice cover', async () => {
  await page.open();
  await page.until('!!window.HUB');
  // From 2 m behind the cover's button, straight at it for three seconds. The test advances the walk itself, not the computer's speed.
  const stops = await page.value(`(() => {
    window.requestAnimationFrame = () => 0; HUB.show('walk');
    const { me, keys, step, SWITCHES } = HUB;
    return SWITCHES.slice(-3).map(({ x, z }) => {
      Object.assign(me, { x, z: z + 2, y: 0.12, vx: 0, vz: 0, yaw: 0 });
      keys.add('f'); for (let i = 0; i < 180; i++) step(1 / 60); keys.clear();
      return Number(me.z.toFixed(3));
    });
  })()`);
  // The covers stand at z 13.1. Half the bamboo is 0.29 m deep and half the pagoda 0.8 m, and a walker is 0.34 m from middle to side.
  assert.deepEqual(stops, [13.73, 14.24, 13.73]);
  assert.deepEqual(page.errors, []);
});

// Intent: the hub unpacks models.js with its own code. When bending hands changed how a body is packed, the store lost its soldier, vests and blasters.
test('draws every model whole', async () => {
  await page.open();
  await page.until(`document.querySelector('#veil').classList.contains('gone')`);
  const torn = await page.value(`(() => {
    const out = {};
    HUB.scene.traverse(({ name, geometry: g }) => {
      if (!g?.index) return;
      const points = g.attributes.position, stray = g.index.array.filter((i) => i >= points.count).length, lost = Array.from(points.array).filter((x) => !Number.isFinite(x)).length;
      if (stray || lost) out[name] = { stray, lost };
    });
    return out; })()`);
  assert.deepEqual(torn, {});
  assert.deepEqual(page.errors, []);
});

test('says what to do when a game file is missing', async (t) => {
  await page.open(copyWithout(t, 'hub.html', 'game/world/covers.js'));
  await page.until(`document.querySelector('#veil')?.textContent.startsWith('The buildings')`);
  assert.equal(await page.value(`document.querySelector('#veil').textContent`), 'The buildings did not load. Keep the game folder beside hub.html and reload.');
});
