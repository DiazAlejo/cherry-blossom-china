// Intent: the hub behaves the same now that it takes its houses, lanterns and blaster from the game's files, and still opens and plays through the build's local address.
// Run: node --test tests/hub.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { READ_SHAPE } from '../tools/bake-hub-shape.mjs';
import { openPage } from './page.mjs';

let page;
before(async () => {
  page = await openPage('hub.html', { draws: false });
  const { open } = page;
  page.open = (hash = '#debug&views') => open(hash); // the models without the title, unless a test asks for the title
});
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

// Intent: the three practice covers behind the counter are gone, with their buttons.
test('lets a walker cross the range to the counter', async () => {
  await page.open();
  await page.until('!!window.HUB');
  // Straight at each partition from the back of the hall for three seconds, two of them through where a cover stood. The test advances the walk itself, not the computer's speed.
  const stops = await page.value(`(() => {
    window.requestAnimationFrame = () => 0; HUB.show('walk');
    const { me, keys, step, SWITCHES } = HUB;
    return SWITCHES.map(({ x }) => {
      Object.assign(me, { x, z: 16, y: 0.12, vx: 0, vz: 0, yaw: 0 });
      keys.add('f'); for (let i = 0; i < 180; i++) step(1 / 60); keys.clear();
      return Number(me.z.toFixed(3));
    });
  })()`);
  // A partition between two lanes ends at z 9.92, and a walker is 0.34 m from middle to side. One button is left on each of the five.
  assert.deepEqual(stops, [10.26, 10.26, 10.26, 10.26, 10.26]);
  assert.deepEqual(page.errors, []);
});

// Intent: "the server using the real hub shape". When this fails, run tools/bake-hub-shape.mjs as it says.
test('the server has the walls, floors and vests of this page', async () => {
  await page.open();
  await page.until('!!window.HUB');
  const server = await page.value('({ solids: NetShared.HUB_BOUNDS.solids, decks: NetShared.HUB_BOUNDS.decks, vests: NetShared.VESTS })');
  const { solids, decks } = await page.value(READ_SHAPE);
  assert.ok(solids.length > 100 && decks.length > 10);
  assert.deepEqual(server.solids, solids);
  assert.deepEqual(server.decks, decks);
  assert.deepEqual(server.vests, await page.value('Object.keys(FIG.vests)'));
});

// Intent: a player can pull the blaster only inside the shooting area.
test('lets the blaster out only inside the shooting area', async () => {
  await page.open();
  await page.until('!!window.HUB');
  const seen = await page.value(`(() => {
    window.requestAnimationFrame = () => 0; HUB.show('walk');
    const { me, gun, shoot, darts } = HUB, press = (code) => dispatchEvent(new KeyboardEvent('keydown', { code })), play = (seconds) => { for (let i = 0; i < seconds * 60; i++) shoot(1 / 60); };
    const tryAt = (x, z) => { Object.assign(me, { x, z }); press('KeyG'); play(1); press('Enter'); play(0.5); const r = { held: HUB.held, fired: darts.filter((d) => d.id).length }; for (const d of darts) d.id = d.st = 0; return r; };
    const out = { temple: tryAt(0, 1), door: tryAt(22.5, 14.7), lawn: tryAt(29, 0), hall: tryAt(29, 14.7) };
    Object.assign(me, { x: 22.5, z: 14.7 }); press('Enter'); play(1); out.left = { held: HUB.held, fired: darts.filter((d) => d.id).length };
    return out;
  })()`);
  const no = { held: false, fired: 0 };
  assert.deepEqual(seen, { temple: no, door: no, lawn: no, hall: { held: true, fired: 1 }, left: no });
  assert.deepEqual(page.errors, []);
});

// Intent: the ask that the hub's range stays unlimited while a match allows each player a point's darts.
test('keeps firing on the range past the darts a match point allows', async () => {
  await page.open();
  await page.until('!!window.HUB');
  const fired = await page.value(`(() => {
    window.requestAnimationFrame = () => 0; HUB.show('walk');
    const { me, gun, shoot } = HUB, press = (code) => dispatchEvent(new KeyboardEvent('keydown', { code })), play = (seconds) => { for (let i = 0; i < seconds * 60; i++) shoot(1 / 60); };
    Object.assign(me, { x: 29, z: 14.7 }); press('KeyG'); play(1);
    let fired = 0; gun.onFire = () => fired++;
    // Three full magazines, more than a match point allows.
    for (const darts of [25, 25, 25]) { for (let i = 0; i < darts; i++) { press('Enter'); play(0.7); } press('KeyR'); play(3); }
    gun.onFire = null;
    return fired;
  })()`);
  assert.equal(fired, 75);
  assert.deepEqual(page.errors, []);
});

// Intent: "Scope stays hold right click": the hub's controls are fixed, whatever aim key the park saved.
test('scopes with a held right button when the park saved another aim key', async (t) => {
  await page.open();
  await page.until('!!window.HUB');
  await page.value(`localStorage.setItem('park-binds', JSON.stringify({ aim: ['KeyV'] }))`);
  t.after(() => page.value(`localStorage.removeItem('park-binds')`));
  await page.open();
  await page.until('!!window.HUB');
  const ads = await page.value(`(() => {
    window.requestAnimationFrame = () => 0; HUB.show('walk');
    Object.assign(HUB.me, { x: 29, z: 14.7 }); HUB.pull();
    const play = (seconds) => { for (let i = 0; i < seconds * 60; i++) HUB.shoot(1 / 60); };
    play(1); HUB.app.mouse = 4; play(1);
    const scoped = HUB.gun.ads; HUB.app.mouse = 0;
    return scoped;
  })()`);
  assert.ok(ads > 0.9, `held right button scoped to ${ads}`);
  assert.deepEqual(page.errors, []);
});

// Intent: the targets on the range react to darts, and are ready again for the next shot.
test('makes each kind of target react to a dart and then recover', async () => {
  await page.open();
  await page.until('!!window.HUB');
  const seen = await page.value(`(() => {
    window.requestAnimationFrame = () => 0;
    const { TARGETS, THREE, fireDart, runTargets, shoot } = HUB, play = (seconds) => { for (let i = 0; i < seconds * 60; i++) { runTargets(1 / 60); shoot(1 / 60); } };
    // From 2 m in front, at the middle of one piece: [kind, which piece, its place from the target's foot].
    return [['post', 0, 0, 1.75], ['gong', 0, 0, 1.3], ['plates', 1, -0.405, 1.1], ['daruma', 2, 0.195, 1.15], ['round', 0, 0, 0.42]].map(([kind, n, x, y]) => {
      const { group, parts } = TARGETS.find((t) => t.kind === kind), at = group.position;
      fireDart(new THREE.Vector3(at.x + x, at.y + (kind === 'post' ? 0.15 : 0) + y, at.z + 2), new THREE.Vector3(0, 0, -1), HUB.BL[0].v, 0, HUB);
      let most = 0; for (let i = 0; i < 60; i++) { play(1 / 60); most = Math.max(most, Math.abs(parts[n].a)); }
      const down = parts.flatMap((p, i) => p.down ? [i] : []); play(12);
      return [kind, down, most > 0.01, parts.every((p) => !p.down && p.a === 0 && p.at.equals(p.home))];
    });
  })()`);
  // [kind, pieces lying down a second later, whether the piece hit moved, whether all is back in place 12 seconds on]
  assert.deepEqual(seen, [['post', [0], true, true], ['gong', [], true, true], ['plates', [1], true, true], ['daruma', [2], true, true], ['round', [], true, true]]);
  assert.deepEqual(page.errors, []);
});

// Intent: a muzzle that pokes through a range-hall wall still starts on the near side, from the hip and scoped, and a shot down the hall stays within 0.04 m of a known point on the look line.
test('keeps a hip or scoped hub dart behind a range-hall wall', async () => {
  await page.open();
  await page.until('!!window.HUB');
  const seen = await page.value(`(() => {
    window.requestAnimationFrame = () => 0; HUB.show('walk');
    const { me, gun, camera, MAP, solids, darts, pull, lookOut, shoot } = HUB;
    const missAt = (dart, eye, dir, range) => {
      if (!dart) return 99;
      const far = eye.clone().addScaledVector(dir, range);
      const shot = dart.v.clone().setY(0).normalize(), toFar = far.clone().sub(dart.p).setY(0).normalize();
      return toFar.cross(shot).length() * range;
    };
    const wall = solids.find((o) => o.hz === 0.12 && o.hx > 5 && Math.abs(o.z - (MAP.range.back - 0.06)) < 0.02);
    const face = wall.z - wall.hz, rows = [];
    Object.assign(me, { x: (MAP.range.x0 + MAP.range.x1) / 2, z: face - 0.34, y: 0.12, vx: 0, vz: 0, yaw: Math.PI, pitch: 0, lean: 0 });
    pull(); gun.swapT = 0; gun.cy = 9; gun.run = 0;
    const spread = gun.spread.bind(gun); gun.spread = () => 0;
    for (const ads of [0, 1]) {
      gun.ads = ads; HUB.app.mouse = ads ? 4 : 0;
      for (let i = 0; i < 12; i++) { lookOut(); gun.draw(1 / 60); shoot(1 / 60); }
      lookOut(); gun.draw(1 / 60); camera.updateMatrixWorld(true);
      const eye = camera.position.clone(), dir = camera.getWorldDirection(new HUB.THREE.Vector3());
      for (const d of darts) d.id = d.st = 0;
      gun.refill(); gun.cy = 9; gun.fire();
      const dart = darts.find((d) => d.st === 1);
      rows.push({ ads, past: dart ? dart.p.z > wall.z + wall.hz : true, miss: missAt(dart, eye, dir, 2) });
    }
    // Face the targets and fire down the hall. Hip meets the look at 20 m; scoped meets it at Lantern's 12 m zero.
    Object.assign(me, { x: (MAP.range.x0 + MAP.range.x1) / 2, z: 14.7, yaw: 0, pitch: 0 });
    const down = [];
    for (const ads of [0, 1]) {
      gun.ads = ads; HUB.app.mouse = ads ? 4 : 0;
      for (let i = 0; i < 12; i++) { lookOut(); gun.draw(1 / 60); shoot(1 / 60); }
      lookOut(); gun.draw(1 / 60); camera.updateMatrixWorld(true);
      const eye = camera.position.clone(), dir = camera.getWorldDirection(new HUB.THREE.Vector3());
      for (const d of darts) d.id = d.st = 0;
      gun.refill(); gun.cy = 9; gun.fire();
      const dart = darts.find((d) => d.st === 1);
      down.push({ ads, miss: missAt(dart, eye, dir, ads ? 12 : 20) });
    }
    gun.spread = spread; HUB.app.mouse = 0;
    return { rows, down, face, far: wall.z + wall.hz };
  })()`);
  for (const row of seen.rows) {
    assert.equal(row.past, false, `ads ${row.ads} started past the range-hall wall`);
    assert.ok(row.miss < 0.04, `ads ${row.ads} at the wall missed the look line by ${row.miss} m`);
  }
  for (const row of seen.down) assert.ok(row.miss < 0.04, `ads ${row.ads} down the hall missed the look line by ${row.miss} m`);
  assert.deepEqual(page.errors, []);
});

// Intent: darts can be seen. Their shader stopped compiling when Three.js gave vertex colors a fourth channel, which throws no error.
test('draws the darts', async () => {
  await page.open();
  await page.until(`document.querySelector('#veil').classList.contains('gone')`);
  await page.value(`HUB.fireDart(new HUB.THREE.Vector3(29, 1.6, 8), new HUB.THREE.Vector3(0, 0, -1), HUB.BL[0].v, 0, HUB); 0`);
  const drawn = `HUB.renderer.info.programs.filter((p) => p.cacheKey.includes('game dartw'))`;
  await page.until(`${drawn}.length > 0`);
  assert.deepEqual(await page.value(`${drawn}.map((p) => p.diagnostics?.runnable ?? true)`), [true]);
  assert.deepEqual(page.errors, []);
});

// Intent: the store keeps its soldier, vests and blasters. It lost them once, when bending hands changed how models.js packs a body and the hub still unpacked it the old way.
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

const gone = `document.querySelector('#veil')?.classList.contains('gone')`;
const screen = () => page.value('HUB.app.screen');
const click = (selector) => page.value(`document.querySelector('${selector}').click()`);
const key = (type, code) => page.value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
// Seconds of walking with a key held, advanced by the test and not by the computer's speed; how far that went.
const walkWith = async (code, seconds) => {
  await key('keydown', code);
  const went = await page.value(`(() => { const { me, step } = HUB, { x, z } = me; for (let i = 0; i < ${seconds * 60}; i++) step(1 / 60); return Math.hypot(me.x - x, me.z - z); })()`);
  await key('keyup', code);
  return went;
};
const openTitle = async () => {
  await page.open('#debug');
  await page.until(`!!window.HUB && ${gone}`);
  await page.value('window.requestAnimationFrame = () => 0');
};

// Intent: "where is my main social hub": the game starts in the hub, "Keep it as an overlay on the hub: keeps vest and settings, one extra press to start".
test('opens the game on the title over the hub, and one press starts the walk at the temple', async () => {
  await openTitle();
  assert.equal(await screen(), 'title');
  assert.equal(await page.value('document.activeElement.textContent'), 'Enter the hub');
  assert.deepEqual(await page.value(`[...document.querySelectorAll('#title .item')].filter((e) => e.checkVisibility()).map((e) => e.textContent)`), ['Enter the hub', 'Settings', 'Controls']);
  assert.equal(await page.value(`document.querySelector('#views').checkVisibility()`), false);
  await key('keydown', 'KeyW'); // walks nowhere while the title is up
  await key('keyup', 'KeyW');
  await click('#enter');
  assert.equal(await screen(), null);
  assert.equal(await page.value('HUB.zoneAt(HUB.me.x, HUB.me.z).name'), 'Spawn temple');
  assert.equal(await page.value(`document.querySelector('#menu').checkVisibility()`), false);
  assert.ok(await walkWith('KeyW', 1) > 2);
  const at = await page.value('[HUB.me.x, HUB.me.z]');
  await key('keydown', 'Escape');
  assert.equal(await screen(), 'title');
  await click('#enter');
  assert.deepEqual(await page.value('[HUB.me.x, HUB.me.z]'), at);
  assert.deepEqual(page.errors, []);
});

// Intent: "Third person in the hub, first person in matches", soldiers "are green only in the hub, and the player's vest always shows". The blaster comes out to practise for matches, so it is held in first person.
test('shows the walker\'s own green soldier and vest from behind, and looks from its eyes while the blaster is out', async (t) => {
  t.after(() => page.value('localStorage.clear()'));
  await openTitle();
  await click('#vest [data-v=sakura]');
  await click('#enter');
  const seen = await page.value(`(() => {
    window.requestAnimationFrame = () => 0;
    const { me, others, camera, gun, lookOut, shoot, step } = HUB, soldier = others.you;
    const at = (x, z, more) => { Object.assign(me, { x, z, y: 0.12, eye: 1.78, vx: 0, vz: 0, yaw: 0, pitch: 0, lean: 0, ...more }); lookOut(); others.draw(1 / 60, true); };
    const slot = (list, i) => soldier.paint.c.value[list[i]].toArray().slice(0, 3);
    const look = () => { const p = new HUB.THREE.Vector3(me.x, me.eye - 0.6, me.z).project(camera); return { back: camera.position.z - me.z, side: camera.position.x - me.x, up: camera.position.y - me.eye, soldier: soldier.root.visible, framed: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1 }; };
    const play = (seconds) => { for (let i = 0; i < seconds * 60; i++) shoot(1 / 60); lookOut(); others.draw(1 / 60, true); };
    at(28, 14.7); const out = { plastic: slot(FIG.bodySlots, 0), green: FIG.teams.green[0], vest: slot(FIG.vestSlots, 0), sakura: FIG.vests.sakura.colors[0], behind: look() };
    HUB.pull(); play(1); out.armed = look();
    HUB.putAway(); play(1); out.after = look();
    return out;
  })()`);
  const same = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-4, `${a} is not ${b}`));
  same(seen.plastic, seen.green);
  same(seen.vest, seen.sakura);
  for (const view of [seen.behind, seen.after]) assert.ok(view.back > 2 && view.soldier && view.framed, JSON.stringify(view));
  assert.ok(Math.hypot(seen.armed.back, seen.armed.side, seen.armed.up) < 0.001 && !seen.armed.soldier, JSON.stringify(seen.armed));
  assert.deepEqual(page.errors, []);
});

// Intent: the third-person hub is walked past walls, counters and under roofs, so the view must stay on the walker's side of them.
test('keeps the camera behind the walker out of walls, floors and roofs', async () => {
  await openTitle();
  await click('#enter');
  const seen = await page.value(`(() => {
    window.requestAnimationFrame = () => 0;
    const { me, camera, lookOut, WALLS, parts, THREE } = HUB, ray = new THREE.Raycaster(), eye = new THREE.Vector3(), through = [];
    const meshes = [...WALLS]; parts.storeInside.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && /plaster|floor/.test(o.name)) meshes.push(o); });
    // against the range's back wall, a temple post, the store's side wall and back shelves, the boundary wall, and the middle of each roof
    const places = [[28.9, 19.2, 0.12], [2.3, 1.6, 0.5], [-26, 14.0, 0.12], [-31.9, 9.35, 0.12], [10, 20, 0], [0, 0, 0.5], [28.9, 14.7, 0.12], [-27, 0, 0.12]];
    let tried = 0;
    for (const [x, z, y] of places) for (const yaw of [0, 1.57, 3.14, -1.57]) for (const pitch of [-1.4, -0.5, 0, 0.6]) {
      Object.assign(me, { x, z, y, eye: y + 1.66, vx: 0, vz: 0, yaw, pitch, lean: 0 }); lookOut(); tried++;
      eye.set(me.x, me.eye, me.z); const way = camera.position.clone().sub(eye), far = way.length(); if (far < 0.05) continue;
      ray.set(eye, way.normalize()); ray.far = far; const [hit] = ray.intersectObjects(meshes, false);
      if (hit) through.push([x, z, yaw, pitch, hit.object.name]);
    }
    return { tried, through };
  })()`);
  assert.equal(seen.tried, 128);
  assert.deepEqual(seen.through, []);
  assert.deepEqual(page.errors, []);
});

// Intent: "one bounded batch of local warm pools from existing lamp anchors" on High only, and the frame-rate help does not describe it.
test('lights the floor under the six paper lanterns on High only', async (t) => {
  t.after(() => page.value("localStorage.removeItem('park-settings')"));
  await page.open('#debug');
  await page.until('!!window.HUB');
  const seen = await page.value(`(() => {
    const pick = (level) => {
      document.querySelector('#graphics [data-v=' + level + ']').click();
      const pools = HUB.hub.getObjectByName('paperLanternPools'), m = pools?.instanceMatrix.array;
      return pools?.visible ? Array.from({ length: pools.count }, (_, i) => [m[i * 16 + 12], m[i * 16 + 14], m[i * 16 + 13] - HUB.floorAt(m[i * 16 + 12], m[i * 16 + 14], 2)]) : null;
    };
    return { low: pick('low'), high: pick('high'), medium: pick('medium'), help: document.querySelector('#speed').dataset.help };
  })()`);
  assert.equal(seen.low, null);
  assert.equal(seen.medium, null);
  assert.equal(seen.high.length, 6); // four in the temple and two at the red gate
  for (const [x, z, above] of seen.high) assert.ok(above > 0 && above < 0.02, `the light at ${x}, ${z} lies ${above} m above its floor`);
  assert.doesNotMatch(seen.help, /lantern/);
  assert.deepEqual(page.errors, []);
});

// Intent: "a setting to toggle on and off" the falling petals, off by default on Low and Medium and on by default on High.
test('drops petals in the courtyard on High, or wherever the player turns them on', async (t) => {
  t.after(() => page.value('localStorage.clear()'));
  await page.open('#debug');
  await page.until(`!!window.HUB && ${gone}`);
  const falling = async (level) => {
    await click(`#graphics [data-v=${level}]`);
    return page.value(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(!!HUB.scene.getObjectByName('Courtyard petals')?.visible))))`);
  };
  assert.deepEqual([await falling('low'), await falling('medium'), await falling('high')], [false, false, true]);
  await click('#petals input'); // off, while on High
  assert.equal(await falling('high'), false);
  await click('#petals input');
  assert.equal(await falling('low'), true);
  assert.deepEqual(page.errors, []);
});

// Intent: "a chosen key works" where the game starts, and "on-screen prompts name the chosen key".
test('walks the hub with a key chosen in its settings, and names it', async (t) => {
  t.after(() => page.value('localStorage.clear()'));
  await openTitle();
  await click('[data-open=controls]');
  assert.equal(await screen(), 'settings');
  await click('[data-bind=forward][data-slot="0"]');
  await key('keydown', 'KeyI');
  await openTitle();
  await click('#enter');
  assert.match(await page.value(`document.querySelector('#hint').textContent`), /I A S D to walk, Shift to run/);
  assert.ok(await walkWith('KeyI', 1) > 2);
  await page.value('HUB.me.vx = HUB.me.vz = 0');
  assert.equal(await walkWith('KeyW', 1), 0);
  assert.deepEqual(page.errors, []);
});

// Intent: the temple plan, "High: small crests and end detail" with the joists and brackets on every level.
test('adds the small temple woodwork on High only, and says so beside the graphics choice', async (t) => {
  t.after(() => page.value('localStorage.clear()'));
  await openTitle();
  await click('[data-open=sound]');
  const shown = {};
  for (const level of ['low', 'medium', 'high']) {
    await click(`#graphics [data-v=${level}]`);
    shown[level] = await page.value('[HUB.parts.temple.visible, HUB.parts.templeTrim.visible]');
  }
  assert.deepEqual(shown, { low: [true, false], medium: [true, false], high: [true, true] });
  assert.match(await page.value(`document.querySelector('#graphics').dataset.help`), /In the hub, High adds .*temple/);
  assert.deepEqual(page.errors, []);
});

const stand = (x, z, yaw = 0) => page.value(`Object.assign(HUB.me, { x: ${x}, z: ${z}, y: 0, vx: 0, vz: 0, yaw: ${yaw} })`);
const matchOpens = (hash) => page.until(`location.pathname.endsWith('/index.html') && location.hash === '${hash}'`);

// Intent: "the red door from the hub should take you to the area where the playing field is", and matches start from the spots, "not from walking through the door".
test('walks through the red gate to the net around the field without starting a match', async () => {
  await openTitle();
  await click('#enter');
  await stand(0, -16);
  await walkWith('KeyW', 4);
  assert.ok(Math.abs(await page.value('HUB.me.z') - -26.91) < 0.01); // the net gate at z -27.4, 0.15 m to its face and 0.34 m of walker
  assert.equal(await page.value('HUB.zoneAt(HUB.me.x, HUB.me.z).name'), 'Playing field');
  assert.equal(await page.value(gone), true);
  assert.equal(await screen(), null);
  assert.deepEqual(page.errors, []);
});

// Intent: green spots, "the left and right 3 spots", "closer to the net entrance like right by the sides": "stepping on a spot opens a menu to ready up with the players there or add bots, for any custom size such as 1v1 or 2v2".
test('each of the six spots opens the match menu, which starts a match of the chosen size', async () => {
  await openTitle();
  await click('#enter');
  for (const x of [-7.7, -5.7, -3.7, 3.7, 5.7, 7.7]) {
    await stand(x, -24.6); // between the stone lantern and the nearest spot
    assert.equal(await screen(), null);
    await walkWith('KeyW', 1);
    assert.equal(await screen(), 'spot', `the spot at ${x}`);
    assert.equal(await page.value(`document.querySelector('#spot').checkVisibility()`), true);
    await key('keydown', 'Escape');
    assert.equal(await screen(), null);
    await walkWith('KeyW', 0.1); // still on it, which opens nothing
    assert.equal(await screen(), null, `still on the spot at ${x}`);
  }
  await stand(3.7, -24.6);
  await walkWith('KeyW', 0.1);
  await walkWith('KeyW', 1);
  assert.equal(await page.value(`document.querySelector('#spotname').textContent`), '1 v 1');
  await click('#mates [data-n="1"]');
  await click('#rivals [data-n="3"]');
  assert.equal(await page.value(`document.querySelector('#spotname').textContent`), '2 v 3');
  await click('#ready');
  await matchOpens('#match&size=2v3&debug');
  await page.until(`app.ready && app.screen === null`);
  assert.deepEqual(await page.value('[0, 1].map((t) => game.chars.filter((c) => c.team === t).length)'), [2, 3]);
  assert.deepEqual(page.errors, []);
});

// Intent: "there shouldn't be a play match in the home screen, you have to walk to it in the hub", with no wait before a match against bots, and "keeps vest and settings".
test('takes a player from the hub\'s address, through a spot by the field into a running match with their picks, and back', async (t) => {
  const game = await openPage('hub.html', { draws: false });
  t.after(() => game.close());
  const hub = `location.pathname.endsWith('/hub.html') && ${gone}`;
  await game.open();
  await game.until(hub);
  await game.value(`document.querySelector('#vest [data-v=blue]').click()`);
  await game.value(`document.querySelector('#skill [data-v="2"]').click()`);
  await game.value(`document.querySelector('#field [data-v=shipment]').click()`);
  await game.value(`document.querySelector('#enter').click()`);
  // From inside the red gate straight at the nearest spot on the right, at the page's own pace.
  await game.value(`Object.assign(HUB.me, { x: 0, z: -19, y: 0, yaw: -Math.atan2(3.7, 6.9) })`);
  await game.value(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))`);
  await game.until(`HUB.app.screen === 'spot'`);
  await game.value(`document.querySelector('#ready').click()`);
  await game.until(`location.pathname.endsWith('/index.html') && app.ready && app.screen === null`);
  assert.deepEqual(await game.value(`[game.on, app.active, app.mode, MAP.id, settings.skill, settings.vest]`), [true, true, 'game', 'shipment', 2, 'blue']);
  assert.equal(await game.value(`document.querySelector('#menu').checkVisibility()`), false);
  await game.value('menu.pause()');
  await game.value(`document.querySelector('#pause .quit').click()`);
  await game.until(hub);
  assert.equal(await game.value(`document.querySelector('#title').checkVisibility()`), true);
  assert.equal(await game.value(`document.querySelector('#vest [aria-pressed=true]').dataset.v`), 'blue');
  assert.deepEqual(game.errors, []);
});
