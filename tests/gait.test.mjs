// Intent: the owner asked for soldiers who stand, walk, jog, sprint, sidestep, back off, crouch, start, stop, turn, jump and land as one body, and set the limits below; each later test names its own.
// Run: node --test tests/gait.test.mjs. Needs Playwright's Chromium and the internet, for Three.js.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { openGame, page, match, tagged, play, value } from './game-helpers.mjs';

before(openGame);
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

const SLIDE = 8, SNAP = 35, CROSS = 3; // centimetres: a boot on the ground for each metre covered, a foot against the body in a 60th of a second, and one calf into the other

// Runs in the page. `walked(script, seconds, how)` moves a soldier as the match does and keeps every posed picture. A script is a list of [second, step]:
// a step is [ahead, right, metres a second], or a function of the soldier and of the body that jumps and crouches. `read(pictures)` measures them off the drawn bones.
const addGaitLab = () => {
  const at = (c, v) => v.applyAxisAngle(UP, c.yaw).add(new V3(c.x, c.y, c.z)), SOLE = [0.085, -0.2]; // the back of the heel and the tip of the toe, before and behind the ankle
  window.walked = (script, seconds, { far = false, from = 0, direct = false } = {}) => {
    const c = game.chars[1], body = { crouch: 0, air: false, vy: 0 }, dt = 1 / 60, pictures = []; let want = [0, 0, 0], next = 0;
    Object.assign(c, { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, ready: 1, rel: 0, spd: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0, dive: 0, vault: 0, recover: 0, outT: 0, out: false, kick: 0, climb: null, gait: newGait(), fade: newFade() });
    for (let i = -60; i < seconds * 60; i++) {
      while (next < script.length && script[next][0] <= i / 60 + 1e-9) { const step = script[next++][1]; if (typeof step === 'function') step(c, body); else want = step; }
      const [ahead, right, pace] = want, n = Math.hypot(ahead, right) || 1, pull = direct ? Infinity : body.air ? PACE * 0.08 : PACE;
      c.vx = damp(c.vx, (right * Math.cos(c.yaw) - ahead * Math.sin(c.yaw)) / n * pace, pull, dt); c.vz = damp(c.vz, (-right * Math.sin(c.yaw) - ahead * Math.cos(c.yaw)) / n * pace, pull, dt); c.x += c.vx * dt; c.z += c.vz * dt;
      if (body.air) { c.y += body.vy * dt - AIR.g * dt * dt / 2; body.vy -= AIR.g * dt; if (c.y <= 0) { c.y = 0; body.air = false; } }
      c.air = damp(c.air, body.air ? 1 : 0, body.air ? 12 : 18, dt); c.crouch = damp(c.crouch, body.crouch, 10, dt); c.ready = damp(c.ready, pace > 5 ? 0 : 1, 10, dt);
      cam.position.set(c.x + (far ? 60 : 2), 1.6, c.z); c.pose(dt);
      if (i < from * 60) continue;
      const joint = c.bones.slice(0, 16).map((b) => b.position.clone()), sole = [11, 14].map((j) => SOLE.map((z) => at(c, new V3(0, -FOOT, z).applyQuaternion(c.bones[j].quaternion).add(joint[j]))));
      pictures.push({ x: c.x, z: c.z, joint, sole, hipYaw: new THREE.Euler().setFromQuaternion(c.bones[0].quaternion, 'YXZ').y, lean: new V3(0, 1, 0).applyQuaternion(c.bones[0].quaternion), aim: new V3(0, 0, -1).applyQuaternion(c.gun.quaternion) });
    }
    return pictures;
  };
  // how far apart the middles of two bones pass
  const apart = (a, b, c, d) => {
    const u = b.clone().sub(a), v = d.clone().sub(c), r = a.clone().sub(c), uu = u.dot(u), vv = v.dot(v), uv = u.dot(v), ur = u.dot(r), vr = v.dot(r), flat = uu * vv - uv * uv;
    let s = flat > 1e-9 ? clamp((uv * vr - ur * vv) / flat) : 0, t = (uv * s + vr) / vv;
    if (t < 0) { t = 0; s = clamp(-ur / uu); } else if (t > 1) { t = 1; s = clamp((uv - ur) / uu); }
    return a.clone().addScaledVector(u, s).distanceTo(c.clone().addScaledVector(v, t));
  };
  const CALF = 0.055; // metres, half as wide as the calf is drawn
  window.read = (pictures) => {
    let slid = 0, way = 0, snap = 0, cross = 0;
    pictures.forEach((now, i) => {
      cross = Math.max(cross, 2 * CALF - apart(now.joint[10], now.joint[11], now.joint[13], now.joint[14]));
      const was = pictures[i - 1]; if (!was) return;
      way += Math.hypot(now.x - was.x, now.z - was.z);
      for (const foot of [0, 1]) {
        snap = Math.max(snap, now.joint[[11, 14][foot]].distanceTo(was.joint[[11, 14][foot]]));
        // on the ground is under 2 cm; a flat boot is counted once
        const moved = [0, 1].map((end) => { const a = was.sole[foot][end], b = now.sole[foot][end]; return a.y < 0.02 && b.y < 0.02 ? Math.hypot(b.x - a.x, b.z - a.z) : 0; });
        slid += Math.max(...moved);
      }
    });
    const cm = (m) => Math.round(m * 1000) / 10;
    return { slide: cm(slid / Math.max(way, 1e-3)), slid: cm(slid), way, snap: cm(snap), cross: cm(cross) };
  };
};

const lab = async () => { await match(); await value(`(${addGaitLab})()`); };

// Intent: "boot slide is at most 8 cm per metre in every steady move, no foot moves more than 35 cm against the body in 1/60 s, calves pass at most 3 cm into each other in any direction".
test('plants its boots and crosses no calves at every pace, in every direction, near and far', async () => {
  await lab();
  const seen = await value(`(() => {
    const out = {}, paces = { creeping: [1, 0], 'aiming walk': [2.2, 0], "a bot's walk": [2.6, 0], jogging: [3.9, 0], "a bot's run": [5.3, 0], 'crouch walk': [2.1, 1] };
    for (const far of [false, true]) for (const [name, [pace, crouch]] of Object.entries(paces)) for (let turn = 0; turn < 360; turn += 22.5)
      out[(far ? 'far, ' : '') + name + ' at ' + turn + ' degrees'] = read(walked([[-1, (c, body) => { body.crouch = crouch; }], [0, [Math.cos(turn * PI / 180), Math.sin(turn * PI / 180), pace]]], 3, { far, from: 1 }));
    for (const far of [false, true]) for (const turn of [-45, -22.5, 0, 22.5, 45]) out[(far ? 'far, ' : '') + 'sprinting at ' + turn + ' degrees'] = read(walked([[0, [Math.cos(turn * PI / 180), Math.sin(turn * PI / 180), 6.1]]], 3, { far, from: 1 }));
    return out; })()`);
  assert.equal(Object.keys(seen).length, 202);
  for (const [name, { slide, way, snap, cross }] of Object.entries(seen)) {
    assert.ok(way > 1.9, `${name}: only ${way} m covered`);
    assert.ok(slide <= SLIDE, `${name}: a boot slides ${slide} cm a metre`);
    assert.ok(snap <= SNAP, `${name}: a foot moves ${snap} cm in one picture`);
    assert.ok(cross <= CROSS, `${name}: a calf is ${cross} cm inside the other`);
  }
  assert.deepEqual(page.errors, []);
});

test('keeps both boots low on a slow walk, its stop and the next walk', async () => {
  await lab();
  const seen = await value(`(() => {
    const runs = [];
    for (const far of [false, true]) for (const pace of [0.3, 0.45, 0.46, 0.55, 0.6, 0.61, 1, 2.6]) {
      for (const [ahead, right] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) {
        for (const stop of [79, 103, 127, 151, 175, 200]) {
          const move = [ahead, right, pace], restart = stop + 60;
          const pictures = walked([[0, move], [stop / 60, [0, 0, 0]], [restart / 60, move]], (restart + 60) / 60, { far, direct: true });
          const ankles = pictures.map(({ joint }) => [joint[11].y, joint[14].y]);
          runs.push({ far, pace, ahead, right, stop, peak: Math.max(...ankles.flat()), still: Math.max(...ankles[restart - 1]), snap: read(pictures).snap });
        }
      }
    }
    return runs;
  })()`);
  for (const run of seen) {
    assert.ok(run.peak < 0.45, `a walking ankle rose above 45 cm: ${JSON.stringify(run)}`);
    assert.ok(run.still < 0.18, `a stopped ankle stayed above 18 cm: ${JSON.stringify(run)}`);
    assert.ok(run.snap <= SNAP, `a walking ankle snapped: ${JSON.stringify(run)}`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the same limits hold through a start, a stop, a turn-round, taps, a look round, a jump and a crouch, which the owner named as the moves that must flow into each other.
test('keeps its feet under it through every change of move', async () => {
  await lab();
  const seen = await value(`(() => {
    const jump = (c, body) => { body.air = true; body.vy = JUMP; }, spin = (n, by) => [...Array(n)].map((_, i) => [0.5 + i / 60, (c) => { c.yaw += by; }]);
    const moves = {
      'start and stop': [[0.3, [1, 0, 3.9]], [1.5, [0, 0, 0]]], 'stop from a sprint': [[0, [1, 0, 6.1]], [1.6, [0, 0, 0]]], 'left then right': [[0, [0, -1, 3.9]], [1.2, [0, 1, 3.9]]], 'ahead then back': [[0, [1, 0, 3.9]], [1.2, [-1, 0, 3.9]]],
      'taps every way': [...Array(12)].map((_, i) => [i * 0.17, i % 2 ? [0, 0, 0] : [Math.cos(i), Math.sin(i), 3.9]]), 'round on the spot': spin(30, PI / 15), 'slowly round on the spot': spin(90, -PI / 45),
      'a running jump': [[0, [1, 0, 6.1]], [0.8, jump]], 'a standing jump': [[0.5, jump]], 'down and up': [[0.3, (c, body) => { body.crouch = 1; }], [1.2, (c, body) => { body.crouch = 0; }]],
    };
    // where the boots are when you look round decides how they get past each other, so a quarter turn is made at eight moments of a stride, both ways
    for (let k = 0; k < 8; k++) for (const by of [PI / 12, -PI / 12]) moves['a quarter turn ' + (by > 0 ? 'left, ' : 'right, ') + k * 8 + ' hundredths into a stride'] = [[0, [1, 0, 3.9]], ...spin(6, by).map(([t, turn]) => [t + k * 0.08, turn])];
    return Object.fromEntries([false, true].flatMap((far) => Object.entries(moves).map(([name, script]) => [(far ? 'far, ' : '') + name, read(walked(script, 3, { far }))]))); })()`);
  assert.equal(Object.keys(seen).length, 52);
  for (const [name, { snap, cross }] of Object.entries(seen)) {
    assert.ok(snap <= SNAP, `${name}: a foot moves ${snap} cm in one picture`);
    assert.ok(cross <= CROSS, `${name}: a calf is ${cross} cm inside the other`);
  }
  // a boot that is down stays down, so a turn on the spot is stepped. Boots 15 cm out that turned with the body would slide 95 cm each in a whole turn, 190 in all
  for (const name of ['round on the spot', 'slowly round on the spot']) assert.ok(seen[name].slid < 80, `${name}: the boots slide ${seen[name].slid} cm`);
  assert.deepEqual(page.errors, []);
});

// Intent: "Hips turn toward the direction of travel, the spine turns back to the aim, ... the body leans into starts and stops, and landing sinks on a spring".
test('turns the hips into the move, leans into starts and stops and sinks on landing, with the aim held', async () => {
  await lab();
  const seen = await value(`(() => {
    const mean = (P, f) => P.reduce((s, p) => s + f(p), 0) / P.length, deg = 180 / PI, steady = (way) => walked([[0, [...way, 3.9]]], 3, { from: 1 });
    const right = steady([0, 1]), left = steady([0, -1]), ahead = steady([1, 0]), hip = (P) => mean(P, (p) => p.hipYaw) * deg, off = (P) => Math.max(...P.map((p) => Math.hypot(p.aim.x, p.aim.y))) * deg;
    const back = (p) => Math.asin(p.lean.z) * deg, go = walked([[0, [1, 0, 3.9]], [2, [0, 0, 0]]], 3), land = walked([[0, (c, body) => { body.air = true; body.vy = JUMP; }]], 2), low = land.map((p) => p.joint[0].y);
    return { right: hip(right), left: hip(left), ahead: hip(ahead), off: Math.max(off(right), off(left)), starting: Math.min(...go.slice(0, 15).map(back)), jogging: mean(go.slice(60, 110), back), stopping: Math.max(...go.slice(118, 135).map(back)), still: back(go.at(-1)), before: walked([[0, [0, 0, 0]]], 1).at(-1).joint[0].y, sunk: Math.min(...low.slice(38, 60)), after: low.at(-1) }; })()`);
  const said = JSON.stringify(seen);
  assert.ok(seen.left - seen.ahead > 25 && seen.ahead - seen.right > 25, `the hips turn both ways: ${said}`); // a left turn is positive
  assert.ok(seen.off < 3, `the blaster leaves the aim: ${said}`);
  assert.ok(seen.starting < seen.jogging - 3 && seen.stopping > seen.jogging + 6, `forward is negative: ${said}`);
  assert.ok(seen.before - seen.sunk > 0.06 && seen.before - seen.sunk < 0.3 && Math.abs(seen.after - seen.before) < 0.01, `metres: ${said}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "results match at 30, 60 and 120 frames per second".
test('puts the same boots in the same places at 30, 60 and 120 pictures a second', async () => {
  await lab();
  const seen = await value(`(() => {
    // one path, taken at 240 a second, that starts, turns, sidesteps, crouches and stops
    const path = [], s = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, crouch: 0 }, legs = [[1, 0, 3.9], [0, 1, 3.9], [-1, 0, 3.9], [1, 1, 2.1], [1, 0, 6.1], [0, 0, 0]];
    for (let i = 0; i <= 240 * 6; i++) { path.push({ ...s }); const [f, r, pace] = legs[Math.min(5, Math.floor(i / 240))], n = Math.hypot(f, r) || 1; s.yaw += Math.sin(i / 200) / 240;
      s.vx = damp(s.vx, (r * Math.cos(s.yaw) - f * Math.sin(s.yaw)) / n * pace, PACE, 1 / 240); s.vz = damp(s.vz, (-r * Math.sin(s.yaw) - f * Math.cos(s.yaw)) / n * pace, PACE, 1 / 240); s.x += s.vx / 240; s.z += s.vz / 240; s.crouch = damp(s.crouch, i >= 720 && i < 960 ? 1 : 0, 10, 1 / 240); }
    const at = (rate) => { const g = newGait(), out = [], prints = [], still = { y: 0, air: 0, prone: 0, slide: 0, vault: 0, lean: 0 };
      path.forEach((p, i) => { if (i % (240 / rate)) return; stepGait(g, { ...still, ...p }, i ? 1 / rate : 0); if (i % 8 === 0) out.push(g.height); for (const f of g.feet) if (f.down && f.x !== prints.findLast((b) => b.sd === f.sd)?.x) prints.push({ sd: f.sd, x: f.x, z: f.z, t: i / 240 }); });
      return { hips: out, prints }; };
    const truth = at(120), off = (rate) => { const mine = at(rate), worst = (list) => Math.max(...list);
      return { prints: mine.prints.length, apart: worst(mine.prints.map((b, i) => b.sd === truth.prints[i]?.sd ? Math.hypot(b.x - truth.prints[i].x, b.z - truth.prints[i].z) * 100 : 1e3)), late: worst(mine.prints.map((b, i) => Math.abs(b.t - truth.prints[i].t))), hips: worst(mine.hips.map((h, i) => Math.abs(h - truth.hips[i]) * 100)) }; };
    return { prints: truth.prints.length, 30: off(30), 60: off(60) }; })()`);
  assert.ok(seen.prints >= 18, `only ${seen.prints} boots come down in six seconds of moves`);
  for (const rate of [30, 60]) {
    const { prints, apart, late, hips } = seen[rate], said = `${rate} a second against 120: ${JSON.stringify(seen[rate])}`;
    assert.equal(prints, seen.prints, said);
    assert.ok(apart < 5 && hips < 1, `centimetres, ${said}`);
    assert.ok(late <= 1 / 30 + 1e-6, `seconds, ${said}`); // a picture at 30 a second
  }
  assert.deepEqual(page.errors, []);
});

// Intent: "Replays re-pose past moments, so the state must be rebuilt from the recorded path", so a replayed boot stands where the live one stood.
// He sidesteps, and whether he came to it walking ahead or back decides which way round the stride runs; the recording can start after that.
for (const back of [false, true]) test(`replays the strides as they were walked by one who came ${back ? 'back' : 'ahead'}`, async () => {
  assert.ok(await tagged(`
    // The replay looks from close by, so the live walk must use full detail too.
    GFX.charNear = 99;
    window.lived = [];
    const s = game.chars[5], y = game.you, to = ${back ? 1 : -1};
    // Neither walk should inherit the randomly phased bot's gait or its recorded poses.
    Object.assign(s, { gait: newGait(), fade: newFade(), spd: 0, air: 0, lean: 0 });
    replay.reset();
    for (let i = 90; i > 0; i--) {
      Object.assign(s, { x: y.x + 8 - to * i / 60, z: y.z + 3 + i / 60, vx: to, vz: -1, yaw: Math.PI / 2 });
      OTB.step(1 / 60, false);
    }
    s.vx = 0;
    const pose = s.pose;
    s.pose = function (dt) {
      pose.call(this, dt);
      lived.push({ t: replay.time, feet: [11, 14].map((j) => this.J[j].toArray()), hips: this.J[0].y });
    }`), 'the dart tags you');
  await play(1.5);
  const seen = await value(`(() => {
    const s = game.chars[5], real = renderFrame, off = [], hips = [], own = s.gait; delete s.pose; let kept = true;
    renderFrame = () => {
      if (!replay.on) return;
      const i = lived.findIndex((l) => l.t >= replay.at), a = lived[i - 1], b = lived[i]; if (!a) return; // the hold after the tag was never lived
      const f = (replay.at - a.t) / (b.t - a.t);
      [11, 14].forEach((j, k) => off.push(Math.hypot(...s.J[j].toArray().map((v, n) => v - mix(a.feet[k][n], b.feet[k][n], f))) * 100));
      hips.push(Math.abs(s.J[0].y - mix(a.hips, b.hips, f)) * 100);
    };
    for (let i = 0; i < 300; i++) { OTB.step(1 / 60, true); kept &&= s.gait === own; }
    renderFrame = real; off.sort((a, b) => a - b);
    return { pictures: hips.length, usual: off[Math.floor(off.length * 0.95)], worst: off.at(-1), hips: Math.max(...hips), kept }; })()`);
  const said = `centimetres: ${JSON.stringify(seen)}`;
  assert.ok(seen.pictures > 200, said);
  assert.ok(seen.usual < 1 && seen.worst < 6 && seen.hips < 1, said); // a replay has half the match's samples, so a boot can leave a picture late
  assert.ok(seen.kept, 'between pictures he has the stride of the match');
  assert.deepEqual(page.errors, []);
});

// Intent: a replay that opens while a soldier is over a cover keeps their body, in its first picture and in every one after it.
test('keeps the body of a soldier who is over a cover as a replay opens', async () => {
  await match();
  const seen = await value(`(() => { const c = game.chars[1], by = game.chars[4], lived = [], far = [], joints = () => c.bones.slice(0, 18).map((b) => b.position.clone());
    Object.assign(c, { x: 0, z: 0, yaw: 0, vx: 0, vz: -3, gait: newGait(), fade: newFade() }); replay.reset();
    for (let i = -30; i < 90; i++) {
      c.vault = i < 0 ? 0 : Math.max(0, VAULT - i / 60); c.y = c.vault > 0 ? sin(PI * (1 - c.vault / VAULT)) * (VAULTMAX + VAULTCLEAR) : 0; c.z += c.vz / 60; c.pose(1 / 60);
      if (i < 15) continue; // the recording starts halfway over
      replay.time += 1 / 60; replay.record(); lived.push({ t: replay.time, vault: c.vault, joints: joints() });
    }
    replay.tagged({ p: game.you.eye.clone(), by, from: by.muz.clone(), t: 0.3, id: 1, team: by.team });
    for (let on = replay.play(0); on && replay.at <= replay.time; on = replay.play(1 / 60)) {
      const i = lived.findIndex((l) => l.t >= replay.at - 1e-9), now = joints(); far.push(Math.max(...now.map((p, j) => p.distanceTo(lived[i].joints[j])))); replay.restore();
    }
    return { opens: lived[0].vault, pictures: far.length, far }; })()`);
  assert.ok(seen.opens > 0, 'the replay opens over the cover');
  assert.ok(seen.pictures > 60 && seen.far.every((m) => m < 0.1), `metres between each replayed body and the one that lived it: ${seen.far}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "Footstep sounds follow the planted boots": you hear your own step in the picture in which your boot comes down.
test('sounds your own step as your boot comes down', async () => {
  await match();
  const seen = await value(`(() => {
    const y = game.you, heard = [], landed = []; let now = 0; audio.foot = (kind, loud, at) => { if (!at) heard.push({ now, loud }); };
    // The tournament field's long cover row stops this walk with a stride still in progress.
    Object.assign(me, { x: 2, z: 7.82, yaw: -PI / 2 }); OTB.step(1 / 60, false); app.keys = { KeyW: true };
    for (let i = 0; i < 40; i++) OTB.step(1 / 60, false); heard.length = 0;
    const from = me.x;
    let was = y.gait.feet.map((f) => f.down);
    for (now = 1; now <= 150; now++) { OTB.step(1 / 60, false); const down = y.gait.feet.map((f, k) => f.down && y.bones[[11, 14][k]].position.y < FOOT + 0.06); if (down.some((d, k) => d && !was[k])) landed.push(now); was = down; }
    app.keys = {}; return { heard, landed, way: me.x - from }; })()`);
  assert.ok(seen.way < 4, `the walk should stop at cover: ${seen.way} m`);
  assert.ok(seen.landed.length >= 1 && seen.landed.length <= 4, `a stopped player should plant only the remaining boots, not ${seen.landed.length}`);
  assert.deepEqual(seen.heard.map(({ now }) => now), seen.landed);
  assert.ok(seen.heard.every(({ loud }) => loud > 0), `every planted boot has audible level: ${JSON.stringify(seen.heard)}`);
  assert.deepEqual(page.errors, []);
});

// Intent: the owner asked to leave prone alone, so your own crawl keeps the pace it had before the gait: 1.05 steps a metre, heard and seen in the view.
test('keeps the pace of your own crawl, and of the view with it', async () => {
  await match();
  const seen = await value(`(() => {
    let steps = 0, bobbed = 0, most = 0, was = 0; audio.foot = (kind, loud, at) => { if (!at) steps++; };
    // how far the view's wave moved in a picture; two are one whole wave, which cannot be seen
    const look = () => { const by = me.bob - was, seen = by - 2 * Math.round(by / 2); was = me.bob; bobbed += seen; most = Math.max(most, Math.abs(seen)); };
    const go = (seconds) => { for (let i = 0; i < seconds * 60; i++) { OTB.step(1 / 60, false); look(); } };
    Object.assign(me, { x: -14, z: 0, yaw: -PI / 2 }); stance.st = 'prone'; go(1); app.keys = { KeyW: true }; go(1);
    steps = bobbed = most = 0; const from = me.x; go(6); const crawl = { steps, bobbed, most, way: me.x - from };
    most = 0; stance.st = 'stand'; go(1.5); app.keys = {}; return { crawl, up: most, prone: game.you.prone }; })()`);
  const said = JSON.stringify(seen), { steps, bobbed, way, most } = seen.crawl;
  assert.ok(way > 4, `metres crawled: ${said}`);
  assert.ok(Math.abs(steps - way * 1.05) <= 1, `steps against the metres: ${said}`);
  assert.ok(Math.abs(bobbed - way * 1.05) < 0.1 && most < 0.05, `the view against the metres: ${said}`);
  assert.ok(seen.prone < 0.1 && seen.up < 0.25, `getting up, the view does not jump: ${said}`);
  assert.deepEqual(page.errors, []);
});
