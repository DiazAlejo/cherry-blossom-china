// Intent: the owner asked for a first-person view with natural arms, subtle sway, smooth camera changes and minimal clipping, the same at any frame rate; each later test names its own part of that.
// Run: node --test tests/first-person-feel.test.mjs. Needs Playwright's Chromium.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { openGame, page, match, value } from './game-helpers.mjs';

before(async () => { await openGame(); await match(); await value(`(${addLab})()`); });
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

const RATES = [30, 60, 120];

// Runs in the page. `run(rate, parts, look)` plays parts of [seconds, keys, what happens at the start, what happens before each picture] on open ground from a standstill, and calls look after each picture.
const addLab = () => {
  const go = (rate, seconds, look, each) => { for (let i = 0; i < Math.round(seconds * rate); i++) { each?.(i / rate); OTB.step(1 / rate, false); look?.(); } };
  window.run = (rate, parts, look) => {
    app.keys = {}; app.mouse = 0; Object.assign(me, { x: -14, z: 0, yaw: -PI / 2, pitch: 0, vx: 0, vz: 0 }); stance.reset(); gun.refill(); gun.id = 0; gun.sway = gun.sx = gun.sy = 0; go(rate, 0.8);
    for (const [seconds, keys, start, each] of parts) { app.keys = Object.fromEntries(keys.map((k) => [k, true])); start?.(); go(rate, seconds, look, each); }
    app.keys = {}; app.mouse = 0;
  };
  const surface = (names) => names.map((n) => model('gun_' + n)).flatMap((g) => { const p = g.attributes.position, I = g.index.array, out = []; for (let i = 0; i < I.length; i += 3) out.push(new THREE.Triangle(...[0, 1, 2].map((k) => new V3().fromBufferAttribute(p, I[i + k])))); return out; });
  const faces = surface(['body', 'bolt', 'charge', 'trigger', 'mag', 'smoke']).map((t) => { const s = new THREE.Sphere(t.getMidpoint(new V3())); s.radius = Math.max(...[t.a, t.b, t.c].map((v) => v.distanceTo(s.center))); return [t, s]; }), eye = new V3(), near = new V3();
  // metres from the eye to the nearest of the blaster
  window.clearOfEye = () => { vmScene.updateMatrixWorld(true); vmG[gun.id].g.worldToLocal(eye.set(0, 0, 0)); let best = 9; for (const [t, s] of faces) if (s.center.distanceTo(eye) - s.radius < best) best = Math.min(best, t.closestPointToPoint(eye, near).distanceTo(eye)); return best; };
  // the part of the front hand and of its forearm that shows: inside the picture and not behind the blaster
  const fore = model('foreL').attributes.position, solid = new THREE.Mesh(model('gun_body')), ray = new THREE.Raycaster(); solid.geometry.computeBoundingSphere(); solid.matrixAutoUpdate = false;
  window.shows = (aspect) => {
    vmScene.updateMatrixWorld(true); solid.matrixWorld.copy(vmG[gun.id].g.matrixWorld); vmCam.aspect = aspect; vmCam.updateProjectionMatrix(); vmCam.updateMatrixWorld(true); const { g, arm } = hands.L; g.skeleton.update();
    const share = (count, at) => { let seen = 0, n = 0; for (let i = 0; i < count; i += Math.ceil(count / 50)) { at(i); n++; const p = near.clone().project(vmCam); if (near.z > -vmCam.near || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue; ray.set(eye.set(0, 0, 0), near.clone().normalize()); ray.far = near.length() - 0.004; if (!ray.intersectObject(solid).length) seen++; } return seen / n; };
    return { hand: share(g.geometry.attributes.position.count, (i) => g.getVertexPosition(i, near)), forearm: share(fore.count, (i) => near.fromBufferAttribute(fore, i).applyMatrix4(arm.matrixWorld)) };
  };
  window.holds = () => { const { position: p, quaternion: q } = vmG[gun.id].g; return [...p.toArray(), ...q.toArray()]; };
};

// Intent: while sprinting, the blaster comes across the chest with the front hand and its forearm in view. It used to drop to the corner with both hidden.
test('shows the front hand and its forearm through a whole sprint', async () => {
  const least = await value(`[16 / 9, 4 / 3].map((aspect) => {
    const out = { hand: 1, forearm: 1, strides: 0 }; run(60, [[0.8, ['KeyW', 'ShiftLeft']]]); app.keys = { KeyW: true, ShiftLeft: true }; const from = me.bob;
    for (let i = 0; i < 70; i++) { OTB.step(1 / 60, false); if (i % 5) continue; const s = shows(aspect); out.hand = Math.min(out.hand, s.hand); out.forearm = Math.min(out.forearm, s.forearm); }
    out.strides = (me.bob - from) / 2; app.keys = {}; return out; })`);
  for (const { hand, forearm, strides } of least) {
    const said = JSON.stringify(least);
    assert.ok(strides > 1, `a whole stride was watched: ${said}`);
    assert.ok(hand > 0.4, `the front hand: ${said}`);
    assert.ok(forearm > 0.25, `its forearm: ${said}`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: "The camera moves between standing, crouched, kneeling and prone on one smooth curve" and "never moves more than 3 cm in 1/60 s in any stance change".
// The server fires from the heights at rest, 1.6, 1.04 and 0.42 m, so the view has to end there.
const HEIGHT = { stand: 1.6, crouch: 1.04, kneel: 1.14, prone: 0.42 };
test('changes the height of the view smoothly in every stance change', async () => {
  const seen = await value(`(() => {
    const out = [], all = Object.keys(${JSON.stringify(HEIGHT)});
    const watch = (name, rate, parts, end) => {
      let most = 0, low = 9, high = 0, last = 0; const n = rate / 60;
      const seen = []; run(rate, parts, () => { seen.push(cam.position.clone().sub(me)); });
      seen.forEach((v, i) => { low = Math.min(low, v.y); high = Math.max(high, v.y); last = v.y; const k = Math.max(1, n); if (i >= k) most = Math.max(most, v.distanceTo(seen[i - k]) * Math.min(1, n)); });
      out.push({ name: name + ' at ' + rate, most: most * 100, low, high, last, ...end });
    };
    for (const rate of ${JSON.stringify(RATES)}) {
      for (const a of all) for (const b of all) if (a !== b && (rate === 60 || a + b === 'standprone' || a + b === 'pronestand')) for (const walk of [[], ['KeyW']]) watch(a + ' to ' + b + (walk.length ? ', walking' : ''), rate, [[1.2, walk, () => { stance.st = a; }], [1.5, walk, () => { stance.st = b; }]], walk.length ? {} : { a, b });
      watch('slide', rate, [[1, ['KeyW', 'ShiftLeft']], [1.5, ['KeyW'], () => stance.crouch()]]);
      watch('dive', rate, [[1, ['KeyW', 'ShiftLeft']], [2, [], () => stance.diveStart()]]);
      watch('crouch and up again', rate, [[0.2, [], () => { stance.st = 'crouch'; }], [0.2, [], () => { stance.st = 'stand'; }], [1, [], () => { stance.st = 'prone'; }]]);
    }
    return out; })()`);
  assert.equal(seen.length, 41);
  for (const { name, most, low, high, last, a, b } of seen) {
    assert.ok(most <= 3, `${name}: the view moves ${most.toFixed(2)} cm in a 60th of a second`);
    if (!a) continue;
    assert.ok(Math.abs(last - HEIGHT[b]) < 0.003, `${name}: the view ends at ${last} m`);
    assert.ok(low > Math.min(HEIGHT[a], HEIGHT[b], 1.6) - 0.003 && high < 1.603, `${name}: the view swings past, from ${low} to ${high} m`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the camera "dips on landing", and does not jump there: it once dropped 10 cm in one picture.
test('dips the view on a landing and brings it back without a jump', async () => {
  const seen = await value(`${JSON.stringify(RATES)}.map((rate) => {
    const h = []; let before = 0; run(rate, [[1.6, [], () => stance.jump()]], () => { if (stance.air) before++; h.push(cam.position.y - me.y - stance.hop); });
    const k = Math.max(1, rate / 60); let most = 0; for (let i = k; i < h.length; i++) most = Math.max(most, Math.abs(h[i] - h[i - k]) * Math.min(1, rate / 60));
    return { rate, dip: (1.6 - Math.min(...h)) * 100, over: (Math.max(...h) - 1.6) * 100, most: most * 100, left: (1.6 - h.at(-1)) * 100, before }; })`);
  for (const { dip, over, most, left, before, rate } of seen) {
    const said = JSON.stringify(seen);
    assert.ok(before > rate * 0.5, `it jumped: ${said}`);
    assert.ok(dip > 3 && dip < 8, `cm down: ${said}`);
    assert.ok(over < 0.2 && Math.abs(left) < 0.2 && most <= 3, `cm past its height, left at the end, and in a 60th of a second: ${said}`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: "the blaster never enters the near plane". The corners of the near plane are 17 mm from the eye on a 21:9 screen; closer than that, the picture could cut the blaster open.
test('keeps the blaster out of the near plane in every move', async () => {
  const seen = await value(`(() => {
    const out = {}, { near, fov } = vmCam, corner = near * Math.hypot(1, Math.tan(58 * PI / 360), Math.tan(58 * PI / 360) * 21 / 9);
    const watch = (name, parts) => { let least = 9, i = 0; run(60, parts, () => { if (i++ % 2 === 0) least = Math.min(least, clearOfEye()); }); out[name] = least * 1000; };
    const sprint = ['KeyW', 'ShiftLeft'], turn = (r) => () => { me.yaw += r; };
    watch('walking, both ways, and back', [[0.5, ['KeyW']], [0.4, ['KeyD']], [0.4, ['KeyA']], [0.5, ['KeyS']], [0.5, []]]);
    watch('sprinting and stopping', [[1, sprint], [0.5, []]]); watch('sprinting, sharp turns', [[0.6, sprint], ...Array.from({ length: 12 }, (_, i) => [0.05, sprint, turn(i < 6 ? 0.5 : -0.5)])]);
    watch('sprint to scope', [[0.6, sprint], [0.6, ['KeyW'], () => { app.mouse = 4; }], [0.6, sprint, () => { app.mouse = 0; }]]);
    watch('looking up and down', [[0.1, [], () => { me.pitch = 1.4; }], [0.3, [], () => { me.pitch = -1.4; }], [0.3, [], () => { me.pitch = 0; }]]);
    watch('jumping', [[1.2, ['KeyW'], () => stance.jump()]]); watch('sliding', [[0.8, sprint], [1, ['KeyW'], () => stance.crouch()]]); watch('diving', [[0.8, sprint], [1.2, [], () => stance.diveStart()]]);
    watch('prone', [[1, [], () => { stance.st = 'prone'; }], [1, ['KeyW']]]);
    watch('reloading', [[2.6, [], () => { gun.s.mag = 0; gun.s.chamber = false; gun.reload(); }]]); watch('changing blaster in a sprint', [[0.5, sprint], [0.7, sprint, () => gun.swap(1)]]);
    watch('firing scoped', [[0.5, [], () => { app.mouse = 4; }], [0.4, [], () => gun.press()]]);
    return { out, corner: corner * 1000 }; })()`);
  assert.equal(Object.keys(seen.out).length, 12);
  for (const [name, mm] of Object.entries(seen.out)) assert.ok(mm > seen.corner, `${name}: the blaster comes to ${mm.toFixed(1)} mm from the eye, and the near plane reaches ${seen.corner.toFixed(1)}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "Scoped aim stays still": walking, stepping sideways, turning or crouching moves no part of the blaster off the sight.
test('holds the blaster still in the scope', async () => {
  const seen = await value(`(() => {
    const out = {}, scope = () => { app.mouse = 4; };
    for (const [name, part] of Object.entries({ walking: [1, ['KeyW']], 'stepping sideways': [0.6, ['KeyD']], turning: [0.5, [], null, () => { me.yaw += 0.05; me.pitch += 0.01; }], crouching: [0.8, [], () => { stance.st = 'crouch'; }], landing: [1, [], () => stance.jump()] })) {
      let first = null, off = 0; run(60, [[1.2, [], scope]]); app.mouse = 4; app.keys = Object.fromEntries(part[1].map((k) => [k, true])); part[2]?.();
      for (let i = 0; i < part[0] * 60; i++) { part[3]?.(); OTB.step(1 / 60, false); const h = holds(); first ??= h; h.forEach((v, k) => { off = Math.max(off, Math.abs(v - first[k])); }); }
      out[name] = off * 1000; }
    app.mouse = 0; app.keys = {}; return out; })()`);
  assert.equal(Object.keys(seen).length, 5);
  for (const [name, off] of Object.entries(seen)) assert.ok(off < 0.1, `${name}: ${off.toFixed(2)} mm or thousandths of a turn off its place`);
  assert.deepEqual(page.errors, []);
});

// Intent: "Starting, stopping and stepping sideways shift it a little and it settles without ringing".
test('shifts the blaster on a start, a stop and a sidestep, and lets it settle once', async () => {
  const seen = await value(`(() => {
    const out = {};
    // the bob of the steps is taken out, so what is left is the shift
    const watch = (name, axis, lead, part) => {
      const path = []; run(60, lead); const keep = me.bobA; app.keys = Object.fromEntries(part.map((k) => [k, true]));
      for (let i = 0; i < 72; i++) { OTB.step(1 / 60, false); const b = me.bobA, t = U.uTime.value; me.bobA = 0; U.uTime.value = 0; gun.draw(0); path.push(vmG[0].g.position.getComponent(axis)); me.bobA = b; U.uTime.value = t; }
      const rest = path.at(-1), off = path.map((v) => (v - rest) * 1000), peak = off.reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a), at = off.indexOf(peak);
      out[name] = { peak, back: Math.max(...off.slice(at).map((v) => -v * Math.sign(peak))), late: Math.max(...off.slice(45).map(Math.abs)) }; };
    watch('start', 2, [], ['KeyW']); watch('stop', 2, [[1, ['KeyW']]], []); watch('sidestep right', 0, [], ['KeyD']); watch('sidestep left', 0, [], ['KeyA']);
    app.keys = {}; return out; })()`);
  const said = JSON.stringify(seen);
  for (const [name, sign] of [['start', 1], ['stop', -1], ['sidestep right', -1], ['sidestep left', 1]]) {
    const { peak, back, late } = seen[name];
    assert.ok(peak * sign > 5 && peak * sign < 30, `${name}: mm shifted, the way its weight goes: ${said}`);
    assert.ok(back < 0.5 && late < 2, `${name}: mm swung past its place, and mm left after three quarters of a second: ${said}`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the blaster's "sway follows the steps you hear": it is furthest to one side as one boot is heard, and to the other side as the next one is.
test('sways the blaster from side to side with the steps you hear', async () => {
  const seen = await value(`(() => {
    const was = audio.foot, at = {}; let heard = false; audio.foot = (kind, loud, from) => { if (!from) heard = true; };
    for (const [name, keys] of [['walk', ['KeyW']], ['sprint', ['KeyW', 'ShiftLeft']]]) {
      const x = [], steps = []; run(60, [[1, keys]]); app.keys = Object.fromEntries(keys.map((k) => [k, true])); heard = false;
      for (let i = 0; i < 90; i++) { OTB.step(1 / 60, false); if (heard) steps.push(i); heard = false; x.push(vmG[0].g.position.x); }
      const mid = (Math.max(...x) + Math.min(...x)) / 2, wide = (Math.max(...x) - Math.min(...x)) / 2; at[name] = { wide: wide * 1000, sides: steps.map((i) => (x[i] - mid) / wide) }; }
    audio.foot = was; app.keys = {}; return at; })()`);
  for (const [name, { wide, sides }] of Object.entries(seen)) {
    const said = `${name}: ${JSON.stringify(seen[name])}`;
    assert.ok(sides.length >= 4 && wide > 3 && wide < 20, said);
    sides.forEach((s, i) => assert.ok(Math.abs(s) > 0.75 && (!i || s * sides[i - 1] < 0), said));
  }
  assert.deepEqual(page.errors, []);
});

// Intent: "Everything moves in bounded time steps, so it feels the same at 30, 60 and 120 frames per second".
test('moves the view and the blaster the same at 30, 60 and 120 pictures a second', async () => {
  const seen = await value(`(() => {
    const paths = ${JSON.stringify(RATES)}.map((rate) => {
      const turn = (t) => { me.yaw += (t < 0.199 ? 9 : t < 0.399 ? -9 : 0) / rate; }; // a quick look aside and back, 9 radians a second
      let i = 0; const path = [], look = () => { if (++i % (rate / 30) === 0) { gun.draw(0); path.push([cam.position.y - me.y, ...vmG[0].g.position.toArray()]); } };
      gun.ly = -PI / 2; run(rate, [[1, [], null, turn], [0.5, ['KeyW']], [0.5, ['KeyD']], [0.5, []], [0.7, ['KeyW', 'ShiftLeft']], [0.5, []], [0.8, [], () => { stance.st = 'prone'; }], [1.2, [], () => { stance.st = 'stand'; }], [1, [], () => stance.jump()]], look); return path; });
    return paths.map((p) => p.reduce((m, row, i) => row.map((v, k) => Math.max(m[k], Math.abs(v - paths[1][i][k]) * 1000)), [0, 0, 0, 0])); })()`);
  // a landing or a key is felt up to one picture later at 30 a second, and that much of the way is allowed
  for (const [i, [view, ...blaster]] of seen.entries()) assert.ok(view < 16 && Math.max(...blaster) < 15, `at ${RATES[i]}, mm off the path at 60 for the view's height and the blaster's place: ${JSON.stringify(seen)}`);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved technical audit's movement slice asks for equal movement at 30, 60 and 120 Hz without delaying mouse look.
test('shares offline walk and jump results across draw cadences and shows look on the first frame', async (t) => {
  const readings = await value(`${JSON.stringify(RATES)}.map((hz) => {
    const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
    const frame = () => OTB.step(1 / hz, false);
    const picture = () => {
      let view; const draw = renderFrame;
      renderFrame = () => { view = { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: cam.rotation.y }; };
      try { OTB.step(1 / hz, true); } finally { renderFrame = draw; }
      return view;
    };
    run(hz, []);
    const x = me.x, z = me.z, yaw = me.yaw, startX = cam.position.x, startZ = cam.position.z;
    app.locked = false; app.drag = true;
    dispatchEvent(new MouseEvent('mousemove', { movementX: 12 }));
    const inputYaw = me.yaw - yaw;
    app.drag = false;
    key('keydown', 'KeyW'); const view = picture();
    const first = { yaw: view.yaw - yaw, metres: Math.hypot(view.x - startX, view.z - startZ) };
    for (let i = 1; i < hz / 2; i++) frame();
    key('keyup', 'KeyW');
    const walk = [me.x - x, me.z - z, me.vx, me.vz];

    // Tap between updates, then sample the same simulated times at each cadence.
    key('keydown', 'Space'); key('keyup', 'Space');
    const jump = [], jumpStart = cam.position.y;
    const firstLift = picture().y - jumpStart;
    for (let i = 1; i <= hz; i++) {
      if (i > 1) frame();
      if (i % (hz / 30) === 0) jump.push(stance.hop);
    }
    run(hz, []);
    const scopedFrom = [me.x, me.z];
    app.mouse = 4; key('keydown', 'KeyW');
    const scoped = [];
    for (let i = 1; i <= hz / 2; i++) {
      frame(); if (i % (hz / 30) === 0) scoped.push([me.x - scopedFrom[0], me.z - scopedFrom[1], me.vx, me.vz]);
    }
    app.mouse = 0; key('keyup', 'KeyW');
    return { hz, inputYaw, first, firstLift, walk, jump, scoped };
  })`);
  const walk60 = readings[1].walk;
  for (const { hz, inputYaw, first, firstLift, walk, jump, scoped } of readings) {
    const peak = Math.max(...jump), distance = Math.hypot(...walk.slice(0, 2));
    t.diagnostic(`${hz} Hz: walk ${distance.toFixed(6)} m; jump peak ${peak.toFixed(6)} m; first camera move ${first.metres.toFixed(6)} m; first yaw ${first.yaw.toFixed(6)} rad; first jump lift ${firstLift.toFixed(6)} m`);
    assert.ok(Math.abs(inputYaw + 0.0504) < 1e-9, 'the input event turns the view by the baseline angle');
    assert.equal(first.yaw, inputYaw);
    assert.ok(first.metres > 0, 'the first camera update moves even between simulation steps');
    assert.ok(firstLift > 0.015 && firstLift < 0.12, 'the first drawn jump already lifts the eye');
    assert.ok(scoped.at(-1)[0] > 0.9 && scoped.at(-1)[0] < 1.3, 'the same walk is slower when aiming');
    assert.deepEqual(scoped, readings[1].scoped);
    assert.ok(distance > 1.7 && distance < 1.9, 'half a second of unobstructed walking');
    assert.ok(peak > 0.47 && peak < 0.51 && jump.at(-1) === 0, 'a released jump press is consumed and lands');
    assert.deepEqual(walk, walk60);
    assert.deepEqual(jump, readings[1].jump);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the approved movement slice keeps cover, dive, vault and lean behavior independent of the draw cadence.
test('shares offline collision and movement maneuvers across draw cadences', async (t) => {
  const readings = await value(`${JSON.stringify(RATES)}.map((hz) => {
    const frame = (dt = 1 / hz) => OTB.step(dt, false);
    const playFor = (time) => { for (let i = 0; i < Math.round(time * hz); i++) frame(); };
    const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
    const tap = (code) => { key('keydown', code); key('keyup', code); };
    const place = (x, z, yaw) => {
      app.keys = {}; Object.assign(me, { x, z, yaw, pitch: 0, vx: 0, vz: 0 }); stance.reset(); gun.refill();
    };
    const state = () => [me.x, me.z, stance.hop, stance.lean, stance.dive, stance.recover, stance.vault, stance.st];

    place(-14, 16, Math.PI);
    key('keydown', 'KeyW'); playFor(0.5);
    const blocked = state();

    place(7.34, -5.2, Math.PI);
    key('keydown', 'KeyW'); playFor(0.1);
    tap('Space'); playFor(0.2);
    const vault = state();
    playFor(0.5);
    const landed = state();

    place(-20, 16, -Math.PI / 2);
    key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); playFor(0.8);
    tap('KeyZ'); frame(0.1); playFor(0.1);
    const dive = state();
    playFor(0.3);
    const recovered = state();

    place(-14, 0, -Math.PI / 2);
    tap('KeyC'); key('keydown', 'KeyE'); playFor(0.2);
    const lean = state();
    app.keys = {};
    return { hz, blocked, vault, landed, dive, recovered, lean };
  })`);
  const [, { hz: referenceHz, ...reference }] = readings;
  for (const { hz, ...run } of readings) {
    const { blocked, vault, landed, dive, recovered, lean } = run;
    t.diagnostic(`${hz} Hz: stopped at z=${blocked[1].toFixed(3)}; vault height ${vault[2].toFixed(3)} m; dive height ${dive[2].toFixed(3)} m; crouched lean ${lean[3].toFixed(3)}`);
    assert.ok(blocked[1] >= 16 && blocked[1] <= 16.33 + 1e-5, 'walking stops at the Tournament net');
    assert.ok(vault[2] > 0.5 && vault[6] > 0, 'jumping toward the log vaults');
    assert.ok(landed[1] > -4.22 && landed[2] === 0, 'the vault lands beyond the log');
    assert.ok(dive[4] > 0 && recovered[4] === 0 && recovered[5] > 0, 'a sprint dive goes into recovery');
    assert.ok(lean[3] > 0.8 && lean[7] === 'crouch', 'the lean works from a crouch');
    assert.deepEqual(run, reference, `matched movement at ${hz} and ${referenceHz} Hz`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the match spec forbids fire during a dive or vault, and the movement migration leaves dart origins and cover checks alone.
test('queued maneuvers win in press order and fractional rendering does not move shots', async (t) => {
  const seen = await value(`(() => {
    const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
    const tap = (code) => { key('keydown', code); key('keyup', code); };
    const place = (x, z, yaw) => {
      app.keys = {}; app.mouse = 0;
      Object.assign(me, { x, z, yaw, pitch: 0, vx: 0, vz: 0 }); stance.reset(); gun.refill(); gun.ads = gun.run = 0;
      for (let i = 0; i < 10; i++) OTB.step(1 / 60, false);
      clearDarts();
    };
    const orders = [['Space', 'KeyZ'], ['KeyZ', 'Space']].map((order) => {
      place(7.34, -5.2, Math.PI);
      key('keydown', 'KeyW'); key('keydown', 'ShiftLeft');
      for (const code of order) tap(code);
      tap('Enter'); OTB.step(1 / 120, false);
      const before = [stance.vault, stance.dive, darts.some((d) => d.st === 1), gun.s.chamber];
      OTB.step(1 / 120, false);
      return { before, after: [stance.vault > 0, stance.dive > 0, darts.some((d) => d.st === 1)] };
    });
    const shot = () => {
      let drawn; const draw = renderFrame;
      renderFrame = () => { drawn = cam.position.clone(); };
      key('keydown', 'KeyD');
      try { OTB.step(1 / 120, true); } finally { renderFrame = draw; }
      const view = cam.position.clone(), eye = new V3(me.x, me.y + NetShared.EYES.stand, me.z);
      cam.updateMatrixWorld(true);
      const muzzle = vmG[gun.id].g.localToWorld(AT.muzzle.clone()).applyMatrix4(cam.matrixWorld);
      gun.fire();
      const dart = darts.find((d) => d.st === 1);
      return { preview: drawn?.distanceTo(view), fromEye: dart?.p.distanceTo(eye), fromView: dart?.p.distanceTo(view), fromMuzzle: dart?.p.distanceTo(muzzle) };
    };
    place(-14, 0, -Math.PI / 2);
    const open = shot();
    // The Tournament screen at (8.31, -2.44) obstructs the muzzle from its east side.
    place(8.59, -2.44, Math.PI / 2);
    const cover = shot();
    const flat = bunkers.find((b) => b.type === 'bamboo' && b.x > 0 && b.z < 0);
    place(flat.x + 0.4, flat.z + 0.3, 0);
    key('keydown', 'KeyQ');
    for (let i = 0; i < 60; i++) OTB.step(1 / 60, false);
    const completed = { near: cam.near, projection: cam.projectionMatrix.toArray() };
    const draw = renderFrame;
    let preview;
    renderFrame = () => {
      cam.updateMatrixWorld(true);
      const corners = [-1, 1].flatMap((u) => [-1, 1].map((v) =>
        new V3(u, v, -1).applyMatrix4(cam.projectionMatrixInverse).applyMatrix4(cam.matrixWorld).x - flat.x));
      preview = { near: cam.near, nearestCorner: Math.min(...corners) };
    };
    key('keydown', 'KeyA');
    try { OTB.step(1 / 120, true); } finally { renderFrame = draw; }
    const restored = { near: cam.near, projection: cam.projectionMatrix.toArray() };
    app.keys = {};
    return { orders, open, cover, clip: { completed, preview, restored } };
  })()`);
  t.diagnostic(JSON.stringify(seen));
  assert.deepEqual(seen.orders, [
    { before: [0, 0, false, true], after: [true, false, false] },
    { before: [0, 0, false, true], after: [false, true, false] },
  ]);
  assert.ok(seen.open.preview > 0.002 && seen.open.fromMuzzle < 1e-5, 'the open shot uses the step muzzle, not the drawn muzzle');
  assert.ok(seen.cover.preview > 0.002 && seen.cover.fromEye < 1e-5 && seen.cover.fromView > 0.001 && seen.cover.fromMuzzle > 0.2, 'near the folding screen the dart starts at the completed stance eye, not the camera');
  const { completed, preview, restored } = seen.clip;
  assert.ok(preview.near < completed.near - 0.001, 'the fractional view approaching a flat pulls in the near plane');
  assert.ok(preview.nearestCorner > 0.032, 'every drawn near-plane corner stays on the player’s side of the flat');
  assert.ok(Math.abs(restored.near - completed.near) < 1e-5, 'restores the completed step’s near distance');
  assert.ok(restored.projection.every((n, i) => Math.abs(n - completed.projection[i]) < 1e-5), 'restores the actual projection as well');
  assert.deepEqual(page.errors, []);
});

// Intent: the approved cadence comparison includes scope and sprint transitions when a reload or swap finishes.
test('scoped walks and held sprints agree across cadences through weapon readiness', async (t) => {
  const seen = await value(`${JSON.stringify(RATES)}.map((hz) => {
    const frame = () => OTB.step(1 / hz, false);
    const keys = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
    const trace = (kind, sprint = false) => {
      run(hz, []); gun.run = 0;
      if (kind === 'reload') { gun.fire(); clearDarts(); }
      const code = kind === 'reload' ? 'KeyR' : 'Digit2';
      keys('keydown', code); keys('keyup', code);
      const working = kind === 'reload' ? gun.rel > 0 : gun.swapT > 0;
      if (sprint) keys('keydown', 'ShiftLeft'); else app.mouse = 4;
      const warm = kind === 'reload' ? 1.5 : 0.2;
      for (let i = 0; i < Math.round(warm * hz); i++) frame();
      keys('keydown', 'KeyW');
      const speeds = [];
      for (let i = 1; i <= hz; i++) {
        frame(); if (i % (hz / 30) === 0) speeds.push(me.vx);
      }
      keys('keyup', 'KeyW'); keys('keyup', 'ShiftLeft'); app.mouse = 0;
      return { working, speeds };
    };
    return { hz, reload: trace('reload'), swap: trace('swap'), sprint: trace('reload', true) };
  })`);
  for (const { hz, reload, swap, sprint } of seen) {
    for (const [kind, { working, speeds }] of Object.entries({ reload, swap })) {
      assert.ok(working, `${kind} was started`);
      assert.ok(Math.max(...speeds) > 3.8 && Math.abs(speeds.at(-1) - 2.2) < 0.01, `${kind} slows walking to scoped pace`);
      assert.deepEqual(speeds, seen[1][kind].speeds, `${kind} at ${hz} Hz agrees with 60 Hz`);
    }
    assert.ok(sprint.working && Math.abs(sprint.speeds[6] - 3.9) < 0.03, 'held sprint still walks just before reload completion');
    assert.ok(Math.abs(sprint.speeds.at(-1) - 6.1) < 0.01, 'held sprint reaches sprint pace after the reload');
    assert.deepEqual(sprint.speeds, seen[1].sprint.speeds, `held sprint at ${hz} Hz agrees with 60 Hz`);
  }
  t.diagnostic('Reload and swap traces match, including held sprint from walking to 6.1 m/s.');
  assert.deepEqual(page.errors, []);
});
