// Intent: the owner asked that nothing jumps when a soldier changes what it is doing; each later test names its own part of that.
// Run: node --test tests/pose-changes.test.mjs. Needs Playwright's Chromium.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { openGame, page, match, value } from './game-helpers.mjs';

before(openGame);
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

const RATES = [30, 60, 120];
const STATES = ['standing', 'moving', 'crouched', 'kneeling', 'prone', 'sliding', 'diving', 'vaulting', 'in the air', 'climbing', 'reloading', 'knocked out'];

// Runs in the page. `changed(from, to, rate, how)` takes a soldier from one state to another as the match does, easing the same fields at the same pace and
// setting at once what the match sets at once, and keeps every picture from just before the change.
const addChangeLab = () => {
  window.changed = (from, to, rate, { at = 0.2, watch = 0.8, far = false, phase = 0 } = {}) => {
    const c = game.chars[1], dt = 1 / rate, pictures = []; let now = null, vy = 0, slid = 0, aloft = false;
    Object.assign(c, { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, ready: 1, rel: 0, spd: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0, dive: 0, vault: 0, recover: 0, outT: 0, out: false, kick: 0, climb: null, gait: newGait(phase) });
    c.fade = newFade();
    const enter = (state) => {
      const was = now; now = state; aloft = false; c.dive = c.vault = c.recover = c.rel = 0; if (was === 'knocked out') { Object.assign(c, { out: false, outT: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0 }); }
      if (c.climb != null) { c.y = climbRise(c.climb); c.climb = null; vy = 0; aloft = c.y > 0; }
      if (state === 'climbing') Object.assign(c, { climb: 0, x: c.x + 0.4, z: c.z + 0.3, yaw: c.yaw + 0.4, y: 0, vx: 0, vz: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0 });
      if (state === 'diving') { c.dive = DIVETIME; c.vz = -DIVE / DIVETIME; }
      if (state === 'vaulting') { c.vault = VAULT; c.vz = -2.4 / VAULT; }
      if (state === 'in the air') { aloft = true; vy = JUMP; }
      if (state === 'sliding') { slid = 0.75; if (was === 'moving') c.vz = -7.4; }
      if (state === 'reloading') c.rel = 1;
      if (state === 'knocked out') c.out = true;
    };
    const step = () => {
      const pace = { moving: 3.9, diving: null, vaulting: null, sliding: null }[now] ?? 0;
      if (now === 'sliding') { slid -= dt; c.vz = c.vz > -5 && slid > 0.6 ? damp(c.vz, -7.4, PACE, dt) : c.vz * Math.exp(-1.9 * dt); } else if (now !== 'diving' && now !== 'vaulting') { c.vx = damp(c.vx, 0, aloft ? PACE * 0.08 : PACE, dt); c.vz = damp(c.vz, -pace, aloft ? PACE * 0.08 : PACE, dt); }
      c.x += c.vx * dt; c.z += c.vz * dt;
      if (c.climb != null) { c.climb += dt; return; }
      if (now === 'diving') { if (c.dive > 0) { c.dive = NetShared.runDown(c.dive, dt); const t = 1 - c.dive / DIVETIME; c.y = 4 * DIVEHOP * t * (1 - t); if (!c.dive) { c.recover = RECOVER; c.vz = 0; } } else c.recover = NetShared.runDown(c.recover, dt); }
      else if (now === 'vaulting') { c.vault = NetShared.runDown(c.vault, dt); c.y = Math.sin(PI * (1 - c.vault / VAULT)) * (VAULTMAX + VAULTCLEAR); }
      else if (aloft || c.y > 0) { c.y += vy * dt - AIR.g * dt * dt / 2; vy -= AIR.g * dt; if (c.y <= 0) { c.y = vy = 0; aloft = false; } }
      if (c.rel > 0) c.rel = Math.max(0, c.rel - dt / 2);
      const throwing = c.dive > 0 || c.recover > 0, over = c.vault > 0, low = ['crouched', 'kneeling', 'sliding', 'prone'].includes(now);
      if (c.out) { for (const [k, want, pull] of [['outT', 1, 5], ['ready', 0, 5], ['crouch', 0, 5], ['kneel', 0, 6], ['slide', 0, 8], ['air', 0, 8], ['prone', 0, 4]]) c[k] = damp(c[k], want, pull, dt); return; }
      c.crouch = throwing ? 1 : damp(c.crouch, low || over ? 1 : 0, 10, dt); c.kneel = damp(c.kneel, now === 'kneeling' ? 1 : 0, 9, dt); c.slide = damp(c.slide, now === 'sliding' && slid > 0 ? 1 : 0, 14, dt);
      c.air = damp(c.air, throwing || over ? 0 : aloft ? 1 : 0, aloft ? 12 : 18, dt); c.prone = throwing ? 1 : damp(c.prone, now === 'prone' && c.crouch > 0.5 ? 1 : 0, 9, dt); c.ready = throwing || over ? 0 : damp(c.ready, 1, 10, dt);
    };
    const timed = { diving: 1, vaulting: 1, sliding: 1, 'in the air': 1, climbing: 1, reloading: 1 }[from], before = timed ? at : 1.2;
    if (timed) enter('standing');
    const lead = timed ? 1 : 0;
    if (!timed) enter(from);
    for (let i = 1; i <= Math.round((lead + before + watch) * rate); i++) {
      if (timed && i === Math.round(lead * rate) + 1) enter(from);
      if (i === Math.round((lead + before) * rate) + 1) enter(to);
      step(); cam.position.set(c.x + (far ? 60 : 2), 1.6, c.z); c.pose(dt);
      if (i < (lead + before) * rate - 3) continue;
      const turn = new Q4().setFromAxisAngle(UP, c.yaw), here = new V3(c.x, c.y, c.z);
      pictures.push({ t: i / rate - lead - before, state: c.fade?.state, turn: [...c.bones.slice(0, 18).map((b) => turn.clone().multiply(b.quaternion)), turn.clone().multiply(c.gun.quaternion)], fingers: [...c.fingers.L, ...c.fingers.R].map((b) => b.quaternion.clone()),
        at: [...c.bones.slice(0, 18).map((b) => b.position.clone().applyQuaternion(turn).add(here)), c.gun.position.clone().applyQuaternion(turn).add(here)],
        // each hand seen from the blaster, and how far each boot on the ground is from where the stride has it
        hold: [5, 8].map((b) => c.bones[b].position.clone().sub(c.gun.position).applyQuaternion(c.gun.quaternion.clone().invert())),
        boots: c.gait.feet.map((f, k) => f.down ? c.bones[11 + 3 * k].position.distanceTo(new V3(f.ax, FOOT + f.ay, f.az)) : null) });
    }
    return pictures;
  };
  const deg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / PI;
  // the furthest any joint turns in a 60th of a second, in degrees: half of what it turns between two pictures at 30 a second, and over two pictures at 120
  const NAMES = ['hips', 'chest', 'head', 'left upper arm', 'left forearm', 'left hand', 'right upper arm', 'right forearm', 'right hand', 'left thigh', 'left shin', 'left boot', 'right thigh', 'right shin', 'right boot', 'waist', 'left knee', 'right knee', 'blaster'];
  window.quickest = (P, rate) => {
    const back = rate === 120 ? 2 : 1, part = rate === 30 ? 0.5 : 1; let turn = 0, name = '', t = 0, move = 0, mover = '';
    for (let i = back; i < P.length; i++) {
      P[i].turn.forEach((q, j) => { const d = deg(q, P[i - back].turn[j]) * part; if (d > turn) { turn = d; name = NAMES[j]; t = P[i].t; } });
      P[i].fingers.forEach((q, j) => { const d = deg(q, P[i - back].fingers[j]) * part; if (d > turn) { turn = d; name = 'finger joint ' + j; t = P[i].t; } });
      P[i].at.forEach((v, j) => { const d = v.distanceTo(P[i - back].at[j]) * part * 100; if (d > move) { move = d; mover = NAMES[j]; } });
    }
    return { turn: Math.round(turn * 10) / 10, name, t: Math.round(t * 1000) / 1000, move: Math.round(move * 10) / 10, mover };
  };
};

const lab = async () => { await match(); await value(`(${addChangeLab})()`); };

// Fixture: every ordered pair of the twelve states, at each rate.
test('turns no joint more than 35 degrees in a 60th of a second in any change of state, at 30, 60 and 120 pictures a second', async () => {
  await lab();
  const seen = await value(`(() => { const S = ${JSON.stringify(STATES)}, out = []; for (const from of S) for (const to of S) if (from !== to) for (const rate of [${RATES}]) out.push({ from, to, rate, ...quickest(changed(from, to, rate), rate) }); return out; })()`);
  assert.equal(seen.length, STATES.length * (STATES.length - 1) * RATES.length);
  assert.deepEqual(seen.filter((c) => !(c.turn <= 35)).map((c) => `${c.from} to ${c.to} at ${c.rate}: ${c.name} ${c.turn} degrees at ${c.t} s`), []);
  assert.deepEqual(page.errors, []);
});

// Intent: "one small state file that names each soldier's state from the fields the game already keeps".
test('names each of the twelve states from the fields of the match', async () => {
  await lab();
  const names = await value(`${JSON.stringify(STATES)}.map((to) => { const from = to === 'standing' ? 'crouched' : 'standing'; return DOING[changed(from, to, 60).filter((p) => p.t < 0.4).at(-1).state]; })`);
  assert.deepEqual(names, STATES);
});

// Intent: "Hands stay on the blaster and boots stay on the ground while it fades".
test('keeps both hands in their grips and the boots on the ground while a change fades', async () => {
  await lab();
  const armed = STATES.filter((s) => !['climbing', 'reloading', 'knocked out'].includes(s)), upright = ['standing', 'moving', 'crouched'];
  const seen = await value(`(() => { const S = ${JSON.stringify(armed)}, U = ${JSON.stringify(upright)}, grips = [GRIP.fore.at, GRIP.trigger.at], out = [];
    for (const from of S) for (const to of S) if (from !== to) { let hands = 0, boots = 0, planted = 0;
      for (const p of changed(from, to, 60)) { p.hold.forEach((h, k) => { hands = Math.max(hands, h.distanceTo(grips[k])); }); if (U.includes(from) && U.includes(to)) p.boots.forEach((off) => { if (off !== null) { planted++; boots = Math.max(boots, off); } }); }
      out.push({ change: from + ' to ' + to, upright: U.includes(from) && U.includes(to), hands, boots, planted }); } return out; })()`);
  assert.deepEqual(seen.filter((c) => c.hands > 0.005).map((c) => `${c.change}: a hand ${(c.hands * 100).toFixed(1)} cm out of its grip`), []);
  // a leg at the end of its reach holds its boot back by up to a centimetre
  assert.deepEqual(seen.filter((c) => c.boots > 0.015).map((c) => `${c.change}: a boot ${(c.boots * 100).toFixed(1)} cm from where the stride has it`), []);
  assert.ok(seen.every((c) => !c.upright || c.planted > 10), 'boots were on the ground to look at');
});

// Intent: the fade runs only where a soldier moved there: put somewhere else, at a new point or by the network, they stand there at once.
test('stands a soldier who was put somewhere else in the new pose at once', async () => {
  await lab();
  const far = await value(`(() => { const c = game.chars[1], at = (c) => c.bones.slice(0, 18).map((b) => b.position.clone());
    changed('standing', 'prone', 60, { watch: 1 }); Object.assign(c, { x: 5, prone: 0, crouch: 0, vx: 0, vz: 0 }); c.pose(1 / 60); const moved = at(c);
    c.fade = newFade(); c.pose(0); return Math.max(...at(c).map((p, i) => p.distanceTo(moved[i]))); })()`);
  assert.ok(far < 0.001, `${(far * 100).toFixed(1)} cm off the new pose`);
});

// Intent: "A replay that jumps in time starts without a fade", and the match goes on under it with its own.
test('starts a replay without a fade and leaves the fade of the match as it was', async () => {
  await match();
  const seen = await value(`(() => { const c = game.chars[1], at = () => c.bones.slice(0, 18).map((b) => b.position.clone()), off = (a, b) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
    const live = (dt) => { replay.time += dt; c.pose(dt); replay.record(); };
    Object.assign(c, { x: 0, z: 0, crouch: 0, prone: 0, ready: 1 }); replay.reset(); for (let i = 0; i < 40; i++) live(1 / 60);
    for (let i = 0; i < 9; i++) { c.crouch = damp(c.crouch, 1, 10, 1 / 60); c.prone = damp(c.prone, 1, 9, 1 / 60); live(1 / 60); }
    const fade = c.fade, before = at(), t = fade.t, T = fade.T;
    const by = game.chars[4]; replay.tagged({ p: game.you.eye.clone(), by, from: by.muz.clone(), t: 0.3, id: 1, team: by.team });
    // the replay opens on a standing soldier while the one in the match is halfway down
    replay.play(0); const first = c.fade, opened = { own: first !== fade, T: first.T, head: c.bones[2].position.y }; const shown = at(); c.fade = newFade(); c.pose(0); const clean = off(shown, at()); c.fade = first; replay.restore();
    const back = { same: c.fade === fade, t: c.fade.t === t, T: c.fade.T === T, off: off(before, at()) };
    // later on it fades from pose to pose itself
    let most = 0, last = null; for (let i = 0; i < 60 && replay.on; i++) { replay.play(1 / 60); if (!replay.on) break; const now = c.bones[1].quaternion.clone(); if (last) most = Math.max(most, now.angleTo(last) * 180 / PI); last = now; replay.restore(); }
    return { fading: t < T, opened, clean, back, most }; })()`);
  assert.equal(seen.fading, true);
  assert.ok(seen.opened.own && seen.opened.head > 1.2 && seen.clean < 0.001, JSON.stringify(seen.opened));
  assert.ok(seen.back.same && seen.back.t && seen.back.T && seen.back.off < 1e-6, JSON.stringify(seen.back));
  assert.ok(seen.most > 1 && seen.most <= 35, `the chest turned ${seen.most} degrees between two pictures`);
});
