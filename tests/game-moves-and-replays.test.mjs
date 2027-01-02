// Intent: the game plays from its separate files and still opens and plays through the build's local address; each later test names its own.
// Run: node --test tests/game-moves-and-replays.test.mjs, after `npm ci` in backend/. Needs Playwright's Chromium.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../backend/shared/soldier-shape.ts';
import { Body, saidStep } from '../backend/shared/soldier.ts';
import { RATES } from '../backend/shared/config.ts';
import { BUTTON, emptyMove, step } from '../backend/shared/movement.ts';
import { Interpolator } from '../backend/shared/netcode.ts';
import { decodeServer, encodeServer } from '../backend/shared/protocol.ts';
import { History } from '../backend/server/history.ts';
import { POSES, SOLDIER_POSES } from '../tools/bake-soldier-shape.mjs';
import { openPage } from './page.mjs';
import { openGame, page,  key, WATCHING, bindForwardToI, cameBack, click, down, fresh, loseGraphics, match, open, play, press, ready, screen, shown, still, tagged, text, until, up, value } from './game-helpers.mjs';

before(openGame);
beforeEach(() => { page.errors.length = 0; });
after(() => page.close());

// Intent: darts stick on what is seen. The two walls behind a start sign meet, so none passes through its middle.
// The bell and its ladder stand in front of each sign, so these darts start behind them.
test('a dart at the middle of either start sign, or just above it, stops there', async () => {
  await match();
  const hit = await value(`[-1, 1].flatMap((s) => [1.04, 1.9].map((y) => {
    clearDarts();
    const d = fireDart(new V3(s * (FX - .7), y, 0), new V3(s, 0, 0), 30, 0, game.you);
    for (let i = 0; i < 60 && d.st === 1; i++) stepDarts(1 / 120);
    return d.who?.type ?? 'nothing';
  }))`);
  assert.deepEqual(hit, ['bamboo', 'bamboo', 'bamboo', 'bamboo']);
});

// Intent: the cover swap's condition that what is drawn matches what blocks darts and movement. The bell is not one of the
// swapped pieces.
test('draws every flat and tent where it blocks darts, and nowhere else', async () => {
  await match();
  const seen = await value(`(() => {
    const outside = [], unseen = [], darted = [], edges = [];
    const ray = new THREE.Raycaster();
    // metres from a point on a piece to one of the shapes that block there
    const away = (p, x, y, z) => {
      if (p.b) {
        const [cx, cy, cz, hx, hy, hz, a = 0] = p.b, c = Math.cos(a), s = Math.sin(a), u = (x - cx) * c - (z - cz) * s, w = (x - cx) * s + (z - cz) * c;
        return Math.hypot(Math.max(Math.abs(u) - hx, 0), Math.max(Math.abs(y - cy) - hy, 0), Math.max(Math.abs(w) - hz, 0));
      }
      const [y0, y1, top, ...q] = p.p, shrink = 1 - (1 - top) * (Math.min(y1, Math.max(y0, y)) - y0) / (y1 - y0);
      let past = 0;
      for (let i = 0; i < q.length; i += 2) {
        const j = (i + 2) % q.length, l = Math.hypot(q[j + 1] - q[i + 1], q[i] - q[j]);
        let ex = (q[j + 1] - q[i + 1]) / l, ez = (q[i] - q[j]) / l, d = ex * q[i] + ez * q[i + 1];
        if (d < 0) { ex = -ex; ez = -ez; d = -d; }
        past = Math.max(past, ex * x + ez * z - d * shrink);
      }
      return Math.hypot(past, Math.max(y0 - y, y - y1, 0));
    };
    for (const [type, kind] of kinds) {
      if (type === 'bell') continue;
      const shapes = BK[type].hit, at = kind.geo.attributes.position;
      // the page lets go of every other attribute once it has reached the graphics card. The real materials keep a face wound the wrong way unseen, as it is on screen
      const solid = new THREE.BufferGeometry().setAttribute('position', at).setIndex(kind.geo.index);
      solid.groups = kind.geo.groups;
      const mesh = new THREE.Mesh(solid, kind.mats);
      let worst = 0;
      for (let i = 0; i < at.count; i++) {
        const y = at.getY(i);
        if (y > 0.07) worst = Math.max(worst, Math.min(...shapes.map((p) => away(p, at.getX(i), y, at.getZ(i))))); // lower are the pipe feet
      }
      if (worst > 0.03) outside.push([type, +worst.toFixed(3)]);
      mesh.updateMatrixWorld(true);
      for (const p of shapes.filter((p) => p.b)) {
        const [cx, , cz, hx, hy, hz, a = 0] = p.b, c = Math.cos(a), s = Math.sin(a);
        // each upright side wider than a pipe, as: half its width, its distance out, the way along it and the way it looks
        for (const [half, out, ax, az, nx, nz] of [[hx, hz, c, -s, s, c], [hx, hz, c, -s, -s, -c], [hz, hx, s, c, c, -s], [hz, hx, s, c, -c, s]]) {
          if (half < 0.3) continue;
          for (const along of [-0.95, -0.5, 0, 0.5, 0.95]) for (const up of [0.08, 0.35, 0.65, 0.94]) {
            const x = cx + nx * out + ax * half * along, y = up * 2 * hy, z = cz + nz * out + az * half * along;
            ray.set(new V3(x + nx * 0.3, y, z + nz * 0.3), new V3(-nx, 0, -nz));
            const met = ray.intersectObject(mesh)[0];
            if (!met || met.distance > 0.36) unseen.push([type, +x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]);
          }
        }
      }
      // each sloped face of a tent's roof and its cap, looked at from outside
      for (const { p } of shapes.filter((q) => q.p)) {
        const [y0, y1, top, ...q] = p, n = q.length / 2;
        const corner = (i, up) => {
          const j = (i % n) * 2, k = 1 - (1 - top) * up;
          return new V3(q[j] * k, y0 + (y1 - y0) * up, q[j + 1] * k);
        };
        const look = (at, out) => {
          ray.set(at.clone().addScaledVector(out, 0.3), out.clone().negate());
          const met = ray.intersectObject(mesh)[0];
          if (!met || met.distance > 0.36) unseen.push([type, ...at.toArray().map((v) => +v.toFixed(2))]);
        };
        for (let i = 0; i < n; i++) {
          const out = corner(i + 1, 0).sub(corner(i, 0)).cross(corner(i, 1).sub(corner(i, 0))).normalize();
          const middle = corner(i, 0).add(corner(i + 1, 0));
          if (out.x * middle.x + out.z * middle.z < 0) out.negate();
          for (const along of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const up of [0.15, 0.4, 0.65, 0.9]) look(corner(i, up).lerp(corner(i + 1, up), along), out);
        }
        look(new V3(0, y1, 0), new V3(0, 1, 0));
      }
      // a dart at the side of one flat or wall, and one along the same line above the piece
      const piece = kind.list[0], [cx, , cz, hx, hy, hz, a = 0] = shapes[0].b, c = Math.cos(a), s = Math.sin(a);
      const side = cx * s + cz * c < -0.001 ? -1 : 1, x = cx + c * hx * 0.5 + side * s * (hz + 0.3), z = cz - s * hx * 0.5 + side * c * (hz + 0.3);
      // from a place on the piece, level, against the face on that side
      const shoot = (x, y, z) => {
        const from = new V3(piece.x + x * piece.c + z * piece.s, y, piece.z - x * piece.s + z * piece.c);
        const way = new V3(-side * s * piece.c - side * c * piece.s, 0, side * s * piece.s - side * c * piece.c);
        clearDarts();
        const dart = fireDart(from, way, 30, 0, game.you);
        for (let i = 0; i < 12 && dart.st === 1; i++) stepDarts(1 / 120);
        return { who: dart.who?.type ?? 'nothing', went: dart.p.distanceTo(from) };
      };
      const top = Math.max(...shapes.map((p) => p.b ? p.b[1] + p.b[4] : p.p[1]));
      darted.push({ type, at: shoot(x, hy, z), over: shoot(x, top + 0.07, z) });
      // a piece of one flat is open at both sides: just inside each edge a dart sticks, just past an open one it flies on.
      // The two start flats stand end to end, so only their outer ends are open
      if (shapes.length === 1) for (const end of [-1, 1]) {
        const edge = (past) => shoot(cx + c * end * (hx + past) + side * s * (hz + 0.3), hy, cz - s * end * (hx + past) + side * c * (hz + 0.3));
        const ex = cx + c * end * hx, ez = cz - s * end * hx, tip = { x: piece.x + ex * piece.c + ez * piece.s, z: piece.z - ex * piece.s + ez * piece.c };
        const open = !kind.list.some((other) => other !== piece && Math.hypot(other.x - tip.x, other.z - tip.z) < hx + 0.1);
        edges.push({ type, inside: edge(-0.015), past: open ? edge(0.03) : null });
      }
    }
    clearDarts();
    return { outside, unseen, darted, edges };
  })()`);
  assert.deepEqual(seen.darted.map((d) => d.type).sort(), ['bamboo', 'barrel', 'byobu', 'cart', 'casks', 'dragon', 'fuji', 'fujiS', 'keep', 'log', 'planter', 'shrine', 'taiko', 'tansu']);
  assert.deepEqual(seen.outside, [], 'drawn outside what blocks, by how many metres');
  assert.deepEqual(seen.unseen.slice(0, 5), [], `blocks where nothing is drawn, at ${seen.unseen.length} points`);
  for (const { type, at, over } of seen.darted) {
    assert.equal(at.who, type, `a dart at the side of the ${type} stuck to ${at.who}`);
    assert.ok(over.went > 0.6, `a dart over the ${type} stopped after ${over.went} m`);
  }
  assert.deepEqual(seen.edges.map((e) => e.type).sort(), ['bamboo', 'bamboo', 'barrel', 'barrel']);
  assert.deepEqual(seen.edges.filter((e) => e.past).map((e) => e.type).sort(), ['bamboo', 'barrel', 'barrel'], 'the open ends');
  for (const { type, inside, past } of seen.edges) {
    assert.equal(inside.who, type, `a dart just inside the ${type}'s edge stuck to ${inside.who}`);
    if (past) assert.ok(past.went > 0.6, `a dart just past the ${type}'s edge stopped after ${past.went} m`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: cover blocks you from opponents. A flat is thin enough to lean through, so the view and the dart must stay on your
// side, whatever the field of view and the shape of the window, and a settled view leans as far as the server's eye does.
test('leaning into a flat keeps the edges of your view and your dart on your own side of it', async () => {
  await match();
  const seen = await value(`(() => {
    // the tall flats behind a start lie along z; you stand 0.4 m from their middle line and lean at it from each side,
    // far enough from their end that the muzzle stays alongside the fabric
    const flat = bunkers.find((b) => b.type === 'bamboo' && b.x > 0 && b.z < 0);
    const kept = { fov: settings.fov, aspect: cam.aspect };
    const views = [[kept.fov, kept.aspect], [100, 32 / 9]];
    const rows = views.flatMap(([fov, aspect]) => [[-1, 'KeyE'], [1, 'KeyQ']].map(([side, key]) => {
      settings.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix();
      me.x = flat.x + side * 0.4; me.z = flat.z + 0.3; me.y = groundY(me.x, me.z); me.yaw = me.pitch = me.vx = me.vz = 0;
      stance.reset(); gun.refill(); gun.ads = 0; gun.run = 0;
      app.keys = { [key]: true };
      for (let i = 0; i < 60; i++) OTB.step(1 / 60, false);
      app.keys = {};
      cam.updateMatrixWorld(true);
      // metres each corner of the near plane, which is what the edges of the view are cut by, stays on your side of the flat
      const high = cam.near * Math.tan(cam.fov * Math.PI / 360);
      const corners = [-1, 1].flatMap((u) => [-1, 1].map((v) => (new V3(u * high * cam.aspect, v * high, -cam.near).applyMatrix4(cam.matrixWorld).x - flat.x) * side));
      const lean = Math.abs(stance.lean), moved = Math.abs(me.x - flat.x - side * 0.4);
      clearDarts(); gun.refill(); gun.cy = 9; gun.fire();
      const dart = darts.find((d) => d.st === 1);
      // the second step of the lean from 0.4 m, which is the first that stops short of the flat
      const due = 0.4 - lean * NetShared.LEAN.side * 0.7;
      return { side, fov, lean, moved, due, eye: (cam.position.x - flat.x) * side, corner: Math.min(...corners), dart: dart ? (dart.p.x - flat.x) * side : null };
    }));
    settings.fov = kept.fov; cam.aspect = kept.aspect; cam.updateProjectionMatrix();
    clearDarts(); stance.reset();
    return rows;
  })()`);
  for (const row of seen) {
    assert.ok(row.lean > 0.9 && row.moved < 0.01, `did not lean in place: lean ${row.lean}, moved ${row.moved} m`);
    assert.ok(Math.abs(row.eye - row.due) < 0.002, `the eye is ${row.eye} m from the flat's middle line, and the server's ${row.due} m`);
    // the fabric itself is 0.025 m either side of the middle line
    assert.ok(row.corner > 0.025, `at ${row.fov} degrees the view is cut ${row.corner} m from the flat's middle line`);
    assert.ok(row.dart > 0.025, `the dart started ${row.dart} m from the flat's middle line`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: cover blocks darts where it is drawn. Online the server's ray counts a touch of a flat's top however short, so the
// page's dart, its line of sight and its hip dot must too.
test('a dart that only grazes the top edge of a flat sticks, and the line of sight stops there', async () => {
  await match();
  const seen = await value(`(() => {
    const flat = bunkers.find((b) => b.type === 'bamboo' && b.x > 0 && b.z < 0), z = flat.z - 0.66;
    // falling at 45 degrees through the far top edge of the fabric, 0.05 mm under it: 0.07 mm of the line is inside
    const shoot = (rise) => {
      const from = new V3(flat.x + 0.032 - 0.002, flat.h - 0.00005 + 0.002 + rise, z), way = new V3(1, -1, 0).normalize();
      clearDarts();
      const dart = fireDart(from, way, 80, 0, game.you);
      for (let i = 0; i < 6 && dart.st === 1; i++) stepDarts(1 / 120);
      return { clear: segClear(from, from.clone().addScaledVector(way, 0.6)), look: firstLook(from, way).distanceTo(from), who: dart.who?.type ?? 'nothing', went: dart.p.distanceTo(from) };
    };
    const rows = { graze: shoot(0), over: shoot(0.01) };
    clearDarts();
    return rows;
  })()`);
  assert.equal(seen.graze.clear, false, 'the line of sight passes the graze');
  assert.ok(seen.graze.look < 0.01, `the hip dot looks ${seen.graze.look} m, past the graze`);
  assert.equal(seen.graze.who, 'bamboo', `the dart stuck to ${seen.graze.who}`);
  assert.equal(seen.over.clear, true, 'a line a centimetre higher is stopped');
  assert.ok(seen.over.went > 0.6, `a dart a centimetre higher stopped after ${seen.over.went} m`);
  assert.deepEqual(page.errors, []);
});

// Intent: cover blocks you from opponents, and a shot that cannot leave the muzzle leaves from where the server starts it.
// The view rises and falls on a spring behind your stance, and a dart does not wait for it.
test('a crouching, leaning dart starts from that eye while the view is still standing', async () => {
  await match();
  const seen = await value(`(() => {
    const flat = bunkers.find((b) => b.type === 'bamboo' && b.x > 0 && b.z < 0);
    // facing the flat from 0.3 m, the muzzle is through it, so the dart leaves from the eye
    me.x = flat.x - 0.3; me.z = flat.z - 0.66; me.y = groundY(me.x, me.z); me.yaw = -Math.PI / 2; me.pitch = me.vx = me.vz = 0;
    stance.reset(); gun.refill(); gun.ads = 0; gun.run = 0;
    for (let i = 0; i < 30; i++) OTB.step(1 / 60, false);
    stance.st = 'crouch'; stance.lean = 1;
    clearDarts(); gun.cy = 9; gun.fire();
    const dart = darts.find((d) => d.st === 1);
    const out = { at: dart.p.toArray(), view: cam.position.y, body: [me.x, me.y, me.z] };
    clearDarts(); stance.reset();
    return out;
  })()`);
  const [x, y, z] = seen.body;
  assert.ok(seen.view > y + 1.5, `the view had already come down, to ${seen.view}`);
  // crouched eyes 1.04 m up, and a full lean 0.46 m aside and 0.07 m down; facing +x, the right is +z
  for (const [i, due] of [x, y + 1.04 - 0.07, z + 0.46].entries()) assert.ok(Math.abs(seen.at[i] - due) < 0.005, `the dart left from ${seen.at}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "Raw mouse switch in settings, on by default".
test('shows Raw mouse on by default', async () => {
  await fresh();
  await value(`OTB.menu.settings('mouse')`);
  assert.equal(await value(`document.querySelector('[data-s=rawMouse]').checked`), true);
  assert.equal(await value(`document.querySelector('[data-s=rawMouse]').nextElementSibling.textContent`), 'On');
  assert.deepEqual(page.errors, []);
});

// Intent: "refusal of raw input still locks the pointer".
test('falls back to a normal pointer lock when raw input is refused', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await value(`(() => {
    const canvas = document.querySelector('canvas'), calls = [];
    canvas.requestPointerLock = function (opts) {
      calls.push(opts ? { unadjustedMovement: !!opts.unadjustedMovement } : null);
      if (opts && opts.unadjustedMovement) { document.dispatchEvent(new Event('pointerlockerror')); return Promise.reject(new DOMException('refused', 'NotAllowedError')); }
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
      document.dispatchEvent(new Event('pointerlockchange'));
      return Promise.resolve();
    };
    window.__lockCalls = calls;
  })()`);
  await click('#play');
  await until('OTB.app.locked === true');
  assert.deepEqual(await value('window.__lockCalls'), [{ unadjustedMovement: true }, null]);
  assert.equal(await value('OTB.app.locked'), true);
  assert.equal(await value('OTB.app.free'), false);
  assert.equal(await shown('#hint'), false);
  assert.deepEqual(page.errors, []);
});

// Intent: "a chosen key works in park and match after a reload".
test('moves in a match with a rebound key after a reload', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await bindForwardToI();
  await open();
  await until(ready);
  await value('OTB.hold(true)');
  await click('#play');
  await play(6);
  const from = await value('[OTB.me.x, OTB.me.z]');
  await key('keydown', 'KeyI');
  await play(1);
  await key('keyup', 'KeyI');
  const to = await value('[OTB.me.x, OTB.me.z]');
  assert.ok(Math.hypot(to[0] - from[0], to[1] - from[1]) > 1, `I moved from ${from} to ${to}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "on-screen prompts name the chosen key".
test('names the chosen key on the Controls tab and the bell tip', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await bindForwardToI();
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=climb][data-slot="0"]').click()`);
  await key('keydown', 'KeyG');
  await key('keyup', 'KeyG');
  assert.match(await value(`document.querySelector('[data-bind=forward][data-slot="0"]').textContent`), /I/);
  assert.match(await value(`document.querySelector('[data-bind=climb][data-slot="0"]').textContent`), /G/);
  assert.match(await text('[data-panel=controls]'), /Three against three/);
  assert.match(await text('[data-panel=controls]'), /Enter fires if the pointer stays free/);
  await click('#back');
  await click('#play');
  await play(6);
  await value(`(() => { const f = ladderFoot(OTB.game.you.team); Object.assign(OTB.me, { x: f.x, z: f.z, yaw: f.yaw }); Object.assign(OTB.game.you, { x: f.x, z: f.z }); })(); OTB.step(1 / 60, true)`);
  assert.match(await text('#tip'), /G/);
  await key('keydown', 'KeyG');
  await play(0.5);
  assert.match(await text('#tip'), /Keep holding G\./);
  await key('keyup', 'KeyG');
  assert.deepEqual(page.errors, []);
});

// Intent: "the settings footer buttons no longer overlap the key hints at 1280x720". The key strip used to cover half of them.
test('keeps Back and Restore defaults clear of the key hints at 1280 x 720', async () => {
  await page.viewport({ width: 1280, height: 720 });
  await fresh();
  for (const tab of ['sound', 'mouse', 'picture', 'controls']) {
    await value(`OTB.menu.settings('${tab}')`);
    if (tab === 'controls') await value(`document.querySelector('#menu').scrollTop = 1e5`); // its list is longer than the window
    const low = await value(`Math.max(...['#back', '#defaults'].map((q) => document.querySelector(q).getBoundingClientRect().bottom))`);
    const strip = await value(`document.querySelector('#keys').getBoundingClientRect().top`);
    assert.ok(low <= strip, `${tab}: the buttons end at ${low}, the key hints start at ${strip}`);
  }
  await page.resetViewport();
  assert.deepEqual(page.errors, []);
});

// Intent: "with a warning on a double use".
test('warns when two actions share a key', async () => {
  await fresh();
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=prone][data-slot="0"]').scrollIntoView({ block: 'center' })`);
  await value(`document.querySelector('[data-bind=prone][data-slot="0"]').click()`);
  await key('keydown', 'ControlLeft');
  assert.equal(await shown('#help'), true);
  assert.match(await text('#help'), /Ctrl, Alt and Command cannot be used/);
  const help = await value(`(() => { const r = document.querySelector('#help').getBoundingClientRect(); const menu = document.querySelector('#menu').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, menuTop: menu.top, menuBottom: menu.bottom }; })()`);
  assert.ok(help.top >= help.menuTop && help.bottom <= help.menuBottom, `help ${help.top}-${help.bottom} outside menu ${help.menuTop}-${help.menuBottom}`);
  await key('keydown', 'KeyC');
  await key('keyup', 'KeyC');
  assert.equal(await shown('#bindwarn'), true);
  assert.match(await text('#bindwarn'), /C/);
  const warn = await value(`(() => { const r = document.querySelector('#bindwarn').getBoundingClientRect(); const menu = document.querySelector('#menu').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, menuTop: menu.top, menuBottom: menu.bottom }; })()`);
  assert.ok(warn.top >= warn.menuTop && warn.bottom <= warn.menuBottom, `warning ${warn.top}-${warn.bottom} outside menu ${warn.menuTop}-${warn.menuBottom}`);
  assert.deepEqual(page.errors, []);
});

// Intent: "and a Restore defaults".
test('restores the default keys', async () => {
  await fresh();
  await bindForwardToI();
  await click('#defaults');
  assert.equal(await value('binds.forward[0]'), 'KeyW');
  assert.equal(await value(`document.querySelector('[data-bind=forward][data-slot="0"]').textContent`), 'W');
  assert.deepEqual(page.errors, []);
});

// Intent: "Add mouse wheel and side buttons as choices".
test('binds an action to the wheel and a side button', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=reload][data-slot="0"]').click()`);
  await value(`dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true }))`);
  assert.equal(await value('binds.reload[0]'), 'WheelUp');
  assert.equal(await value(`document.querySelector('[data-bind=reload][data-slot="0"]').textContent`), 'Wheel up');
  await value(`document.querySelector('[data-bind=jump][data-slot="0"]').click()`);
  // A real side-button press, with the pointer still on the listening button, in a tab that already has history.
  const jumpBtn = await value(`(() => { const r = document.querySelector('[data-bind=jump][data-slot="0"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await page.sideButtonPress(jumpBtn.x, jumpBtn.y);
  assert.equal(await value('binds.jump[0]'), 'Mouse3');
  assert.equal(await value(`document.querySelector('[data-bind=jump][data-slot="0"]').textContent`), 'Side button');
  assert.match(await value('location.href'), /index\.html/);
  await click('#back');
  await click('#play');
  await play(6);
  await key('keydown', 'Enter');
  await play(0.2);
  await key('keyup', 'Enter');
  await play(1);
  await value(`dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true }))`);
  await play(0.3);
  assert.ok(await value('gun.rel') > 0, 'wheel up reloads');
  await play(1);
  const href = await value('location.href');
  const view = await value(`(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await page.sideButtonPress(view.x, view.y);
  await play(0.2);
  assert.equal(await value('location.href'), href, 'side button stays in the match');
  assert.equal(await value('stance.air'), true, 'side button jumps');
  assert.deepEqual(page.errors, []);
});

// A state as a match room holds it once a soldier has been in it for a second: with the walk the room kept on the way.
function inRoom(state) {
  const history = new History(RATES.match.tickHz);
  for (let tick = 0; tick < RATES.match.tickHz; tick++) history.record(tick, state);
  return history.latest;
}

// Intent: the approved hits part, "Online, a dart hits what is drawn", and its bar: every still pose has each of the twelve
// parts within 5 cm of where the page draws it, which settled poses keep now that the room walks every soldier. Before it,
// the technical audit asked that the hit body lean, and the hits part that kneeling and sliding players have their own.
// A reading holds legs in motion in the middle of their step, so a pose on the move is compared with its mean over a stride;
// the walk test below holds a room to the walking legs. The looks lie between the ones the file was read at.
test('the server hits a soldier where the page draws one, in every pose', async (t) => {
  await match();
  await value(SOLDIER_POSES);
  assert.deepEqual(PARTS, await value('soldierPoses.parts()'), 'the twelve parts and their radii');
  const looks = (leans, pitches) => leans.flatMap((lean) => pitches.map((pitch) => ({ lean, pitch, yaw: 2 })));
  const still = looks([-1, -0.5, 0, 0.5, 1], [-1.5, -0.8, 0, 0.25, 1, 1.5]), moving = looks([-1, 0.5], [0, 1]), climbing = looks([0], [0]);
  for (const [name, how] of Object.entries(POSES)) {
    const worst = { off: 0 };
    for (const look of how.during === 'climb' ? climbing : how.strides ? moving : still) {
      for (const { state, by, joints } of await value(`soldierPoses.read(${JSON.stringify(how)}, ${JSON.stringify(look)})`)) {
        const bodies = [new Body(state), ...(how.strides || how.during ? [] : [new Body(inRoom(state))])];
        for (const body of bodies) PARTS.forEach((ends, part) => [0, 1].forEach((end) => {
          const { x, y, z } = body.at({ part, t: end }), drawn = joints[ends[end]];
          const off = Math.hypot(x - drawn[0], y - drawn[1], z - drawn[2]);
          assert.ok(Number.isFinite(off), `${name}: part ${part}, end ${end}`);
          if (off > worst.off) Object.assign(worst, { off, part, end, by, ...look });
        }));
      }
    }
    t.diagnostic(`${name}: ${(worst.off * 100).toFixed(1)} cm at worst`);
    assert.ok(worst.off > 0 && worst.off <= 0.05, `${name}: ${JSON.stringify(worst)}`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: head, arms and blaster follow the page during a change of pose, not just after it has settled.
const UPPER_PARTS = [0, 3, 4, 5, 6, 11];
function upperError(body, joints) {
  let worst = { off: 0 };
  for (const part of UPPER_PARTS) for (const end of [0, 1]) {
    const { x, y, z } = body.at({ part, t: end }), [a, b, c] = joints[PARTS[part][end]];
    const off = Math.hypot(x - a, y - b, z - c);
    if (!Number.isFinite(off) || off > worst.off) worst = { off, part, end };
  }
  return worst;
}

test('the server follows the drawn head, arms and blaster as a soldier changes stance or sprints', async (t) => {
  await match();
  await value(SOLDIER_POSES);
  const stand = [60, {}], forward = { forward: 127 }, cases = [
    ['lying down and getting up', [stand, [60, { keys: ['prone'] }], stand], 0.095],
    ['starting and stopping a sprint', [stand, [90, { ...forward, keys: ['sprint'] }], [60, forward], stand], 0.08],
  ];
  const misses = [];
  for (const [name, segments, limit] of cases) {
    let worst = { off: 0 };
    for (const pitch of [-1, 0, 1]) {
      const ticks = played(segments, { pitch });
      for (const [when, moments] of [["tick", ticks], ["rewind", ticks.map(({ between }) => between)]]) {
        const drawn = await value(`soldierPoses.draw(${JSON.stringify(moments.map(({ said }) => said))})`);
        moments.forEach(({ kept }, tick) => {
          const error = upperError(new Body(kept), drawn[tick]);
          assert.ok(Number.isFinite(error.off), `${name}: ${when} ${tick} at pitch ${pitch}`);
          if (error.off > worst.off) worst = { ...error, when, tick, pitch };
        });
      }
    }
    t.diagnostic(`${name}: ${(worst.off * 100).toFixed(1)} cm at worst, including rewind between ticks`);
    if (!(worst.off <= limit)) misses.push({ name, limit, ...worst });
  }
  assert.deepEqual(misses, []);
  assert.deepEqual(page.errors, []);
});

// Intent: the review of the hits part: a player who keeps running at cover or the field's edge is drawn standing there, with
// the blaster up, while their own speed still asks for a sprint. The page's own soldier, drawn here, plants its boots by
// its own step, where others see them in the room's, so this compares everything above the legs; the walk test below holds
// a held-up player's legs. A slide is stopped half a metre after it began. The page then takes up to a quarter of a second to bring the blaster up, which is reported apart from the pose it ends in.
test('the server hits a player whom the field holds up where the page draws them', async (t) => {
  await match();
  await value(SOLDIER_POSES);
  const EASING = RATES.match.tickHz / 4;
  const held = Object.fromEntries(['walk', 'sprint', 'sneak', 'crawl'].map((name) => [name, { ...POSES[name], within: { x: 1e3, z: 0.3 } }]));
  for (const [name, how] of Object.entries({ ...held, slide: { ...POSES.slide, within: { x: 1e3, z: 6.5 } } })) {
    const worst = { off: 0 };
    let stopping = 0, upperStopping = 0;
    for (const pitch of [0.25, 1]) {
      const frames = await value(`soldierPoses.act(${JSON.stringify(how)}, { pitch: ${pitch} })`);
      const moves = frames.map(({ state }, i) => i > 0 && Math.hypot(state.x - frames[i - 1].state.x, state.z - frames[i - 1].state.z) > 1e-6);
      let stop = -1, settled = frames.length - 1;
      if (how.during) {
        const begun = frames.findIndex(({ by }) => by > 0);
        stop = moves.indexOf(false, begun);
        settled = stop + EASING;
        assert.ok(stop > begun && settled < frames.length, `${name}: under way from step ${begun}, stopped at ${stop} of ${frames.length}`);
      }
      const history = new History(RATES.match.tickHz);
      for (const [tick, { state, joints }] of frames.entries()) {
        history.record(tick, state);
        if (tick < settled && (stop < 0 || tick < stop)) continue;
        const body = new Body(history.latest);
        if (tick < settled) upperStopping = Math.max(upperStopping, upperError(body, joints).off);
        PARTS.forEach((ends, part) => part > 6 && part < 11 || [0, 1].forEach((end) => {
          const { x, y, z } = body.at({ part, t: end }), drawn = joints[ends[end]];
          const off = Math.hypot(x - drawn[0], y - drawn[1], z - drawn[2]);
          assert.ok(Number.isFinite(off), `${name}: part ${part}, end ${end}, step ${tick}`);
          if (tick < settled) stopping = Math.max(stopping, off);
          else if (off > worst.off) Object.assign(worst, { off, part, end, pitch, tick });
        }));
      }
    }
    t.diagnostic(`${name}: ${(worst.off * 100).toFixed(1)} cm at worst${stopping ? `, and ${(stopping * 100).toFixed(1)} cm while it stops` : ''}`);
    assert.ok(worst.off > 0 && worst.off <= 0.05, `${name}: ${JSON.stringify(worst)}`);
    if (name === 'slide') {
      t.diagnostic(`slide: ${(upperStopping * 100).toFixed(1)} cm at worst for head, arms and blaster while it stops`);
      assert.ok(upperStopping <= 0.30, `cover-stopped slide upper pose: ${upperStopping} m`);
    }
  }
  assert.deepEqual(page.errors, []);
});

// One player as a match room has them: moved by the server's movement step, kept in its history, and said to the pages in a
// snapshot. Each segment holds its keys for so many ticks, and turns by `turn` over the first fifth of a second. With
// `changes`, the ticks in which the soldier is still going from one pose to the next are marked. `between` is the same
// player part of the way from the tick before: what the room would judge a shot by, and what a page then draws.
function played(segments, { lean = 0, pitch = 0, yaw: facing = 2, within = { x: 1e3, z: 1e3 } } = {}) {
  const { tickHz } = RATES.match, history = new History(tickHz), others = new Interpolator(), ticks = [];
  let state = emptyMove(), yaw = facing;
  for (const [count, { forward = 0, right = 0, keys = [], turn = 0, changes = false }] of segments) {
    const from = yaw, buttons = keys.reduce((all, name) => all | BUTTON[name], 0);
    for (let i = 0; i < count; i++) {
      yaw = from + turn * Math.min(1, (i + 1) / 12);
      state = { ...step(state, { seq: 0, forward, right, yaw, pitch, buttons }, 1 / tickHz, within), lean };
      history.record(ticks.length, state);
      const kept = history.latest;
      const players = [{ slot: 1, ...kept, step: saidStep(kept) }];
      const said = decodeServer(encodeServer({ type: 'snapshot', tick: ticks.length, ackSeq: 0, players })).players[0];
      others.push(1, { time: ticks.length / tickHz, ...said });
      const view = Math.max(0, ticks.length - 0.4);
      const between = { kept: history.at(view), said: others.sample(1, view / tickHz) };
      ticks.push({ kept, said, between, changing: changes && i < 0.7 * tickHz });
    }
  }
  return ticks;
}

// Intent: the server keeps each soldier's step, so hits match the drawn legs of a moving soldier: walking forward, back,
// sideways and diagonally, standing and crouched, and with boots that stay planted after a turn on the spot or a stop.
// The bar is the settled poses': each of the twelve parts within 5 cm of where the page draws it, here at every tick and
// part of the way between each two, where a shooter's view falls.
// Whole-body transitions are reported separately from the walking bound; the upper-pose comparison owns lying down and sprinting.
test('the server hits a walking soldier where the page draws one, at every step', async (t) => {
  await match();
  await value(SOLDIER_POSES);
  const FULL = 127, ways = {
    forward: { forward: FULL }, back: { forward: -FULL }, right: { right: FULL }, left: { right: -FULL },
    'forward and right': { forward: FULL, right: FULL }, 'back and left': { forward: -FULL, right: -FULL },
  };
  const walks = [];
  for (const [stance, keys] of [['standing', []], ['crouched', ['crouch']]]) {
    const ready = [45, { keys, changes: true }];
    for (const [way, hold] of Object.entries(ways)) {
      walks.push([`${stance}, walking ${way} and stopping`, [ready, [90, { ...hold, keys }], [60, { keys }]]]);
    }
    for (const degrees of [25, 45, 90, 200]) {
      walks.push([`${stance}, turning ${degrees} degrees on the spot`, [ready, [90, { keys, turn: degrees * Math.PI / 180 }]]]);
    }
    for (const [lean, pitch] of [[-1, -0.8], [0.5, 1]]) {
      walks.push([`${stance}, leaning ${lean} and looking ${pitch}`, [ready, [90, { forward: FULL, keys }], [90, { right: FULL, keys }]], { lean, pitch }]);
    }
  }
  walks.push(['changing direction', [[30, {}], [60, ways.forward], [60, ways.right], [60, ways.back], [60, ways.left]]]);
  walks.push(['sprinting, and out of it', [[30, {}], [120, { forward: FULL, keys: ['sprint'], changes: true }], [90, { ...ways.forward, changes: true }], [60, {}]]]);
  walks.push(['crawling', [[60, { keys: ['prone'], changes: true }], [120, { forward: FULL, keys: ['prone'] }], [60, { keys: ['prone'] }]]]);
  walks.push(['kneeling out of a walk', [[30, {}], [60, ways.forward], [90, { keys: ['kneel'] }]]]);
  // Facing the edge squarely, so that a held key takes them nowhere once they are at it.
  const cover = { yaw: 0, within: { x: 1e3, z: 0.3 } };
  walks.push(['walking into cover', [[30, {}], [90, ways.forward]], cover]);
  walks.push(['sprinting into cover', [[30, {}], [90, { forward: FULL, keys: ['sprint'], changes: true }]], cover]);
  const over = [];
  for (const [name, segments, look] of walks) {
    const ticks = played(segments, look);
    if (look?.within) {
      const [then, now] = [ticks.at(-31).kept, ticks.at(-1).kept];
      assert.deepEqual([now.x, now.z], [then.x, then.z], `${name}: stopped, with the key still held`);
    }
    const worst = { off: 0 };
    let easing = 0;
    for (const [when, moments] of [['at a tick', ticks], ['between ticks', ticks.map(({ between }) => between)]]) {
      const drawn = await value(`soldierPoses.draw(${JSON.stringify(moments.map(({ said }) => said))})`);
      moments.forEach(({ kept }, tick) => {
        const body = new Body(kept);
        PARTS.forEach((ends, part) => [0, 1].forEach((end) => {
          const { x, y, z } = body.at({ part, t: end }), seen = drawn[tick][ends[end]];
          const off = Math.hypot(x - seen[0], y - seen[1], z - seen[2]);
          assert.ok(Number.isFinite(off), `${name}, ${when}: part ${part}, end ${end}, step ${tick}`);
          if (ticks[tick].changing) easing = Math.max(easing, off);
          else if (off > worst.off) Object.assign(worst, { off, part, end, tick, when });
        }));
      });
    }
    t.diagnostic(`${name}: ${(worst.off * 100).toFixed(1)} cm at worst${easing ? `, and ${(easing * 100).toFixed(1)} cm while it changes pose` : ''}`);
    if (!(worst.off > 0 && worst.off <= 0.05)) over.push({ name, ...worst });
  }
  assert.deepEqual(over, []);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved hip-fire plan sets standing hip spread .004, scoped .0025, a steady .0015 while moving, .01 in a jump, and nothing extra for lean.
test('reads the approved hip and scoped spread', async () => {
  await still();
  const seen = await value(`(() => {
    const read = () => gun.spread();
    const out = { stand: read() };
    gun.ads = 1; out.scoped = read(); gun.ads = 0;
    me.vx = 3.9; out.walk = read(); me.vx = 0;
    stance.st = 'crouch'; out.crouch = read(); stance.st = 'kneel'; out.kneel = read(); stance.st = 'stand';
    stance.st = 'prone'; out.prone = read(); stance.st = 'stand';
    stance.lean = 1; out.lean = read(); stance.lean = 0;
    stance.air = true; out.jump = read(); stance.air = false;
    gun.id = 2; out.midnight = read(); gun.id = 0;
    return out; })()`);
  assert.equal(seen.stand, 0.004);
  assert.equal(seen.scoped, 0.0025);
  assert.equal(seen.walk, 0.0055);
  assert.equal(seen.crouch, 0.0034);
  assert.equal(seen.kneel, 0.0034);
  assert.equal(seen.prone, 0.0032);
  assert.equal(seen.lean, 0.004);
  assert.equal(seen.jump, 0.014);
  assert.equal(seen.midnight, 0.0024);
  assert.deepEqual(page.errors, []);
});

// Intent: hip darts converge on what the dot covers, including past a teammate, and a shot the dot can see leaves the look line when the muzzle is behind cover.
test('sends a hip dart toward the look line and past own cover', async () => {
  await still();
  const seen = await value(`(() => {
    const spread = gun.spread.bind(gun);
    gun.spread = () => 0;
    me.x = -12; me.z = 5; me.y = groundY(-12, 5); me.vx = me.vz = 0; me.yaw = -Math.PI / 2; me.pitch = 0;
    stance.reset(); gun.refill(); gun.id = 0; gun.ads = 0; gun.cy = 9; gun.run = 0;
    for (let i = 0; i < 8; i++) OTB.step(1 / 60, false);
    gun.draw(1 / 60); cam.updateMatrixWorld(true);
    const eye = cam.position.clone(), dir = cam.getWorldDirection(new V3());
    const far = eye.clone().addScaledVector(dir, 20);
    const mate = game.chars.find((c) => c !== game.you && c.team === game.you.team);
    Object.assign(mate, { out: false, x: eye.x + dir.x * 2, z: eye.z + dir.z * 2, y: 0, vx: 0, vz: 0 });
    mate.pose(1 / 60);
    const lookPastMate = firstLook(eye, dir).distanceTo(eye);
    mate.out = true;
    const foe = game.chars.find((c) => c.team !== game.you.team);
    // The look passes over the chest and the pose holds the head off the body line, so the soldier stands where their own eyes are on the look line.
    Object.assign(foe, { out: false, x: far.x, z: far.z, y: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0, ready: 1 });
    foe.pose(1 / 60);
    foe.z -= EYE.clone().applyQuaternion(foe.bones[2].quaternion).add(foe.bones[2].position).z;
    foe.pose(1 / 60);
    const lookFar = firstLook(eye, dir).distanceTo(eye);
    clearDarts(); gun.refill(); gun.cy = 9;
    gun.fire();
    const hip = darts.find((d) => d.st === 1);
    const shot = hip.v.clone().setY(0).normalize(), toFar = far.clone().sub(hip.p).setY(0).normalize();
    const miss = toFar.clone().cross(shot).length() * 20;
    foe.out = true;
    gun.spread = spread;
    clearDarts(); gun.refill(); gun.cy = 9;
    let placed = false;
    // Low cover can hide the muzzle while the eye still sees over it.
    search: for (const b of bunkers) for (const dist of [0.35, 0.7, 1.1]) for (const side of [1, -1]) {
      me.x = b.x; me.z = b.z + side * (b.rad + dist); me.y = groundY(me.x, me.z); me.yaw = side > 0 ? 0 : Math.PI; me.pitch = 0;
      for (let i = 0; i < 6; i++) OTB.step(1 / 60, false);
      gun.draw(1 / 60); cam.updateMatrixWorld(true);
      const mz = vmG[gun.id].g.localToWorld(AT.muzzle.clone()); mz.applyMatrix4(cam.matrixWorld);
      const look2 = firstLook(cam.position, cam.getWorldDirection(new V3()));
      if ((bunkerHit(mz.x, mz.y, mz.z) || !segClear(cam.position, mz) || !segClear(mz, look2)) && look2.distanceTo(cam.position) > 2) { placed = true; break search; }
    }
    gun.fire();
    const cover = darts.find((d) => d.st === 1);
    const fromEye = cover ? cover.p.distanceTo(cam.position) : 99;
    return { miss, placed, fromEye, lookPastMate, lookFar };
  })()`);
  assert.ok(seen.lookPastMate > 10, `the look stopped on a teammate at ${seen.lookPastMate} m`);
  assert.ok(seen.lookFar > 18 && seen.lookFar < 21, `the look missed the 20 m target at ${seen.lookFar} m`);
  assert.ok(seen.miss < 0.04, `hip dart missed the far look point by ${seen.miss} m`);
  assert.ok(seen.placed, 'no cover stood between the muzzle and a clear look line');
  assert.ok(seen.fromEye < 0.2, `cover shot left ${seen.fromEye} m from the eye`);
  assert.deepEqual(page.errors, []);
});

// Intent: a hip shot goes toward what the dot covers, also while the view is still on its way to a new stance, and real
// cover stops it.
test('keeps aiming at the dot while your stance changes, and real cover stops it', async () => {
  await still();
  const seen = await value(`(() => {
    gun.spread = () => 0; gun.lift = () => 0;
    const settle = (x, z, yaw) => {
      me.x = x; me.z = z; me.y = groundY(x, z); me.yaw = yaw; me.pitch = me.vx = me.vz = 0;
      stance.reset(); gun.refill(); gun.ads = 0; gun.run = 0;
      for (let i = 0; i < 16; i++) OTB.step(1 / 60, false);
      gun.draw(1 / 60); cam.updateMatrixWorld(true);
    };
    // no step follows the change of stance, so the view is still standing
    const crouchAndFire = () => {
      const dot = firstLook(cam.position, cam.getWorldDirection(new V3()));
      stance.st = 'crouch';
      clearDarts(); gun.cy = 9; gun.fire();
      return { dot, dart: darts.find((d) => d.st === 1) };
    };
    settle(-12, 5, -Math.PI / 2);
    const far = cam.position.clone().addScaledVector(cam.getWorldDirection(new V3()), 20);
    const foe = game.chars.find((c) => c.team !== game.you.team);
    Object.assign(foe, { out: false, x: far.x, z: far.z, y: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0, ready: 1 });
    foe.pose(1 / 60);
    foe.z -= EYE.clone().applyQuaternion(foe.bones[2].quaternion).add(foe.bones[2].position).z;
    foe.pose(1 / 60);
    const head = crouchAndFire();
    const reach = head.dot.distanceTo(cam.position);
    const off = head.dart.v.angleTo(head.dot.clone().sub(head.dart.p));
    foe.out = true;
    // 1.1 m from a folding screen, with the standing view looking far over it
    let clear = false;
    search: for (const b of bunkers.filter((k) => k.type === 'byobu')) for (const side of [1, -1]) {
      settle(b.x + 0.256 * b.c + side * 1.1 * b.s, b.z - 0.256 * b.s + side * 1.1 * b.c, Math.atan2(b.s, b.c) + (side > 0 ? 0 : Math.PI));
      clear = firstLook(cam.position, cam.getWorldDirection(new V3())).distanceTo(cam.position) > 14;
      if (clear) break search;
    }
    const over = crouchAndFire();
    const start = over.dart.p.toArray(), eye = [me.x, me.y + 1.04, me.z];
    for (let i = 0; i < 60 && over.dart.st === 1; i++) stepDarts(1 / 60);
    const stuck = over.dart.who?.type;
    clearDarts(); stance.reset();
    return { reach, off, clear, start, eye, stuck };
  })()`);
  assert.ok(seen.reach > 18 && seen.reach < 21, `the dot missed the 20 m target, at ${seen.reach} m`);
  assert.ok(seen.off < 0.001, `the hip dart left ${seen.off} rad off the dot`);
  assert.ok(seen.clear, 'no folding screen had a long look over it');
  for (const [i, due] of seen.eye.entries()) assert.ok(Math.abs(seen.start[i] - due) < 0.005, `the dart left from ${seen.start}, not the crouched eye`);
  assert.equal(seen.stuck, 'byobu');
  assert.deepEqual(page.errors, []);
});

// Intent: a shot the hip dot can see clears the shooter's own folding screen, also where the line from eye to muzzle clips
// a leaf's top edge by only a few millimetres.
test('keeps a hip or scoped dart behind the folding screen', async () => {
  await still();
  const seen = await value(`(() => {
    const screens = bunkers.filter((b) => b.type === 'byobu');
    const rows = [];
    const pose = (wall, st, ads, axis, side, dist) => {
      if (axis === 'x') { me.x = wall.x + side * dist; me.z = wall.z; me.yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { me.x = wall.x; me.z = wall.z + side * dist; me.yaw = side > 0 ? 0 : Math.PI; }
      me.y = groundY(me.x, me.z); me.vx = me.vz = 0; me.pitch = 0;
      stance.reset(); stance.set(st);
      gun.refill(); gun.id = 0; gun.ads = ads; gun.run = 0; gun.cy = 9; app.mouse = ads ? 4 : 0;
      // a pose nearer than you can stand is pushed out by the walk, and is taken where it leaves you
      for (let i = 0; i < 16; i++) OTB.step(1 / 60, false);
      gun.draw(1 / 60); cam.updateMatrixWorld(true);
    };
    for (const wall of screens) for (const st of ['crouch', 'kneel']) for (const ads of [0, 1]) {
      for (const axis of ['x', 'z']) for (const side of [1, -1]) for (const dist of [0.28, 0.36, 0.44, 0.52, 0.64]) {
        pose(wall, st, ads, axis, side, dist);
        const mz = vmG[gun.id].g.localToWorld(AT.muzzle.clone()); mz.applyMatrix4(cam.matrixWorld);
        // a dart that cannot leave the muzzle leaves from the eye of the stance, crouched or kneeling
        const eye = new V3(me.x, me.y + (st === 'crouch' ? 1.04 : 1.14), me.z), dir = cam.getWorldDirection(new V3());
        const look = firstLook(cam.position, dir);
        const mzHit = !!bunkerHit(mz.x, mz.y, mz.z);
        const through = !segClear(eye, mz);
        // the look point lies on what it hit, so the path stops short of it
        const short = look.clone().lerp(mz, Math.min(1, 0.1 / look.distanceTo(mz)));
        const blocked = !segClear(mz, short);
        if (!(mzHit || through || blocked)) continue;
        clearDarts(); gun.refill(); gun.cy = 9; gun.fire();
        const dart = darts.find((d) => d.st === 1);
        const fromEye = dart ? dart.p.distanceTo(eye) : 99;
        // a scoped dart goes to the sights' zero along the view, a hip dart to what the dot covers
        const target = ads ? cam.position.clone().addScaledVector(dir, BL[gun.id].zero) : look;
        rows.push({
          st, ads, dist, mzHit, through, blocked, fromEye,
          past: !dart || (fromEye > 0.2 && !segClear(eye, dart.p)),
          along: dart ? dart.v.clone().normalize().dot(target.clone().sub(dart.p).normalize()) : -1,
        });
      }
    }
    app.mouse = 0; stance.reset();
    return { rows, screens: screens.length };
  })()`);
  assert.ok(seen.screens > 0, 'the field has no folding screen');
  assert.ok(seen.rows.length > 0, 'no folding-screen pose put the muzzle in or through a leaf');
  for (const row of seen.rows) {
    assert.equal(row.past, false, `${row.st} ads ${row.ads} at ${row.dist} m started past the folding screen`);
    assert.ok(row.along > 0.99, `${row.st} ads ${row.ads} at ${row.dist} m aimed along ${row.along}`);
    if (row.mzHit || row.through || row.blocked) {
      assert.ok(row.fromEye < 0.2, `${row.st} ads ${row.ads} at ${row.dist} m left ${row.fromEye} m from the eye`);
    }
  }
  assert.ok(seen.rows.some((row) => row.fromEye < 0.2), 'no shot started from the eye, so the muzzle never poked through a folding-screen leaf');
  assert.ok(seen.rows.some((row) => row.blocked && !row.mzHit && !row.through), 'no pose had a clear muzzle behind a leaf that stood in the way of the look');
  assert.deepEqual(page.errors, []);
});

// Intent: bots cannot see or shoot through the thin folding screen, and no dart passes through it.
// Every line here crosses the screen below its top and at least 0.2 m in from its ends.
test('stops a bot\'s sight, its shots and every dart at the folding screen', async () => {
  await still();
  const seen = await value(`(() => {
    const bot = game.chars.find((c) => c.team !== game.you.team), you = game.you;
    bot.out = you.out = false; bot.climb = you.climb = null;
    const out = { lines: 0, saw: [], flew: [], sawOver: 0 };
    for (const wall of bunkers.filter((b) => b.type === 'byobu')) for (const side of [1, -1]) for (let along = -.8; along <= .8; along += .023) for (const deg of [-40, 0, 40]) {
      const turn = wall.r + deg * Math.PI / 180 + (side > 0 ? 0 : Math.PI), dir = new V3(Math.sin(turn), 0, Math.cos(turn));
      const at = (s, y) => new V3(wall.x + Math.cos(wall.r) * along + dir.x * s, y, wall.z - Math.sin(wall.r) * along + dir.z * s);
      const row = [wall.x, side, +along.toFixed(3), deg];
      const near = at(-.7, 0), far = at(.7, 0);
      bot.x = near.x; bot.z = near.z; you.x = far.x; you.z = far.z; bot.yaw = Math.atan2(-dir.x, -dir.z);
      you.hd.copy(at(.7, .9)); you.J[1].copy(at(.7, .6));
      bot.eye.copy(at(-.7, .9)); out.lines++;
      if (brain.see(bot)) out.saw.push(row);
      bot.eye.copy(at(-.7, 1.6)); you.hd.copy(at(.7, 1.5));
      if (brain.see(bot) === you) out.sawOver++;
      for (const speed of [65, 50, 35]) {
        clearDarts();
        const dart = fireDart(at(-.7, .7), dir, speed, bot.team, bot, 0);
        you.out = true;
        for (let i = 0; i < 30 && dart.st === 1; i++) stepDarts(1 / 120);
        you.out = false;
        if (dart.p.distanceTo(at(-.7, .7)) > 1) out.flew.push([...row, speed]); // the leaves end 0.94 m along
      }
    }
    // a bot that sees you over the screen, with its muzzle short of a leaf, in it and past it
    const wall = bunkers.find((b) => b.type === 'byobu'), dir = new V3(Math.sin(wall.r), 0, Math.cos(wall.r));
    const at = (s, y) => new V3(wall.x + Math.cos(wall.r) * .256 + dir.x * s, y, wall.z - Math.sin(wall.r) * .256 + dir.z * s);
    out.fired = [[-.4, 1.2], [0, .9], [.4, .8]].map(([s, y]) => {
      clearDarts();
      const near = at(-.6, 0), far = at(4, 0);
      Object.assign(bot, { x: near.x, z: near.z, yaw: Math.atan2(-dir.x, -dir.z), seen: you, react: -1, pump: -1, think: 9, mag: 9, rel: 0, duck: 0, alarm: false, mode: 'peek', tm: 1, shots: 0, lim: 9, adv: 9, path: null, spot: COVER[bot.team][0] });
      you.x = far.x; you.z = far.z; you.hd.copy(at(4, 1.5)); you.J[1].copy(at(4, 1.3));
      bot.eye.copy(at(-.6, 1.3)); bot.muz.copy(at(s, y));
      game.phase = 'live';
      brain.tick(bot, 1 / 60);
      return darts.filter((d) => d.st && d.by === bot).length;
    });
    clearDarts();
    return out;
  })()`);
  assert.ok(seen.lines > 500, `only ${seen.lines} lines crossed a folding screen`);
  assert.deepEqual(seen.saw.slice(0, 5), [], `a bot saw through the screen on ${seen.saw.length} of ${seen.lines} lines`);
  assert.equal(seen.sawOver, seen.lines, 'a bot did not see over the screen');
  assert.deepEqual(seen.flew.slice(0, 5), [], `${seen.flew.length} darts flew through the screen`);
  assert.deepEqual(seen.fired, [1, 0, 0], 'darts fired with the muzzle over the screen, in a leaf and past it');
  assert.deepEqual(page.errors, []);
});

// Intent: the scope keeps its zoom and walk speed without the 15, 20 and 25 m marks; one press fires one dart from a load of 25.
test('keeps today\'s scope, drops the 15 20 25 marks, and fires one dart a press', async () => {
  await still();
  const seen = await value(`(() => {
    app.mouse = 4; for (let i = 0; i < 40; i++) OTB.step(1 / 60, false); hud();
    app.keys = { KeyW: true }; for (let i = 0; i < 60; i++) OTB.step(1 / 60, false);
    const scoped = { ads: gun.ads, fov: cam.fov, marks: document.querySelector('#cross').innerText, walk: Math.hypot(me.vx, me.vz) };
    const marks = [];
    for (const id of [0, 1, 2]) {
      gun.id = id; gun.ads = 1; app.mouse = 4;
      for (let i = 0; i < 8; i++) OTB.step(1 / 60, false);
      hud(); marks.push(document.querySelector('#cross').innerText.trim());
    }
    gun.id = 0; app.keys = {}; app.mouse = 0; for (let i = 0; i < 20; i++) OTB.step(1 / 60, false); hud();
    const hip = document.querySelector('#cross').innerHTML;
    gun.refill(); gun.cy = 9; gun.run = 0; clearDarts();
    const before = gun.s.mag + gun.s.chamber;
    gun.press(); OTB.step(1 / 60, false);
    const afterPress = darts.filter((d) => d.st).length;
    app.mouse = 1; gun.press();
    for (let i = 0; i < 90; i++) OTB.step(1 / 60, false);
    const held = darts.filter((d) => d.st).length;
    app.mouse = 0;
    gun.run = 1; gun.cy = 9; gun.s.chamber = true; const sprint = gun.fire();
    return { scoped, marks, hip, before, afterPress, held, sprint, load: LOAD, speeds: BL.map((b) => b.v), drop: DART.g };
  })()`);
  assert.ok(seen.scoped.ads > 0.9);
  assert.ok(Math.abs(seen.scoped.fov - 52) < 0.2, `scoped fov ${seen.scoped.fov}`);
  assert.ok(Math.abs(seen.scoped.walk - 2.2) < 0.15, `scoped walk ${seen.scoped.walk}`);
  assert.deepEqual(seen.marks, ['', '', '30 m']);
  assert.doesNotMatch(seen.scoped.marks, /15 m|20 m|25 m/);
  assert.match(seen.hip, /class="d"/);
  assert.equal(seen.before, 25);
  assert.equal(seen.afterPress, 1);
  assert.equal(seen.held, 1);
  assert.equal(seen.sprint, undefined);
  assert.equal(seen.load, 25);
  assert.deepEqual(seen.speeds, [65, 55, 75]);
  assert.equal(seen.drop, 0.35 * 9.81);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: after you are out, "play the last four seconds from behind the shooter, with the dart's path
// marked, then go to the teammate view", "the replay ends on the same tag that happened", "memory stays under 1 MB", and it
// "never shows opponents' present places".
test('replays your tag from behind the shooter, ending with the dart where it struck you', async () => {
  const tag = await tagged();
  assert.ok(tag, 'the dart tags you');
  await play(1.5);
  const [on, title, told] = await value(`[replay.on, document.querySelector('#big b').textContent, document.querySelector('#big span').textContent]`);
  assert.deepEqual([on, title], [false, 'You are out']);
  // Each picture is read as it would be drawn. Otis is moved away first: that is where he is now, not where he was.
  const seen = await value(`(() => {
    const s = game.chars[5], real = renderFrame, pictures = [], m = new M4(), at = new V3();
    Object.assign(s, { x: 15, z: -10 });
    renderFrame = () => {
      if (!replay.on) return;
      m.fromArray(dartI.instanceMatrix.array, ${tag.slot} * 16); const dart = at.setFromMatrixPosition(m).toArray();
      replay.mesh.getMatrixAt(replay.mesh.count - 1, m); const end = replay.mesh.count ? new V3(0, 0, 1).applyMatrix4(m).toArray() : null;
      pictures.push({ cam: [cam.position.x, cam.position.z], otis: [s.x, s.z], dart, end, caption: document.querySelector('#replaycap').checkVisibility() && document.querySelector('#replaycap span').textContent });
    };
    let present = null;
    for (let i = 0; i < 420; i++) { OTB.step(1 / 60, true); if (i === 60) present = [s.x, s.z]; }
    renderFrame = real;
    return { pictures, present, tip: document.querySelector('#tip').textContent, on: replay.on }; })()`);
  const [first, last] = [seen.pictures[0], seen.pictures.at(-1)], [yx, yz] = tag.you;
  const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  assert.match(told, /^Otis got you from \d+ m$/);
  assert.equal(first.caption, `${told}. Any key or click skips.`);
  // Four seconds before the tag he was only just setting off, nearly 3 m to the side.
  assert.ok(first.otis[1] - yz > 2 && Math.abs(first.otis[0] - yx - 8) < .1, `Otis is first shown at ${first.otis}, you at ${tag.you}`);
  assert.deepEqual(seen.present, [15, -10], 'between pictures the match has him where he is now');
  for (const { cam, otis } of seen.pictures) assert.ok(apart(cam, otis) < 4 && (cam[0] - otis[0]) * (yx - otis[0]) + (cam[1] - otis[1]) * (yz - otis[1]) < 0, `camera ${cam} is not behind Otis at ${otis}`);
  assert.ok(apart(last.dart, tag.at) < .02, `the dart is last drawn at ${last.dart}, you saw it strike at ${tag.at}`);
  // The path follows the flight to the rounded shape a hit is judged on, which lies a few centimetres off the body's surface.
  assert.ok(last.end && apart(last.end, tag.at) < .15, `the marked path ends at ${last.end}, the dart struck at ${tag.at}`);
  // Four seconds of play and a short hold on the tag, at 60 pictures a second.
  assert.ok(seen.pictures.length > 240 && seen.pictures.length < 300, `${seen.pictures.length} pictures`);
  assert.equal(seen.on, false);
  assert.match(seen.tip, WATCHING);
  assert.ok(await value('replay.bytes') < 1e6);
  assert.deepEqual(page.errors, []);
});

// Intent: the replay shows what happened, and the approved dive spec poses both views: a player diving now is replayed as they stood then.
test('replays a standing player standing, though they are diving by the time it shows', async () => {
  assert.ok(await tagged(), 'the dart tags you');
  await play(1.5);
  const seen = await value(`(() => {
    for (let i = 0; i < 300 && !replay.on; i++) OTB.step(1 / 60, true);
    const s = game.chars[5];
    s.dive = 0.3; s.pose(0);
    const diving = s.hd.y;
    replay.play(0);
    const shown = { head: s.hd.y, dive: s.dive };
    replay.restore();
    return { diving, shown, after: s.dive };
  })()`);
  assert.ok(seen.diving < 1.2, `the dive pose put the head at ${seen.diving} m`);
  assert.equal(seen.shown.dive, 0);
  assert.ok(seen.shown.head > 1.2, `replayed head at ${seen.shown.head} m`);
  assert.equal(seen.after, 0.3);
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: "Any key skips it". A click does too, as it is what moves on in the teammate view.
test('ends the replay on any key or click, without also acting on it', async () => {
  // A click reaches the game by one path with the pointer held and by another while it is free.
  const clickView = (held) => value(`(() => { app.locked = ${held}; const c = document.querySelector('canvas'); c.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); c.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })); })()`);
  for (const [name, skip] of [['a key with no other use', () => press('KeyB')], ['Space', () => press('Space')],
    ['a click', () => clickView(true)], ['a click with the pointer free', () => clickView(false)]]) {
    await tagged();
    await play(2.5);
    assert.equal(await value('replay.on'), true, name);
    await skip();
    await play(0.1);
    // Space and a click change teammate once you are watching one, so Ines being first shows the press was spent on the replay.
    assert.equal(await value('replay.on'), false, name);
    assert.match(await text('#tip'), WATCHING, name);
    await play(1);
    assert.equal(await value('replay.on'), false, `${name}: it does not start again`);
  }
  assert.deepEqual(page.errors, []);
});

// Intent: the approved plan: "a setting turns it off".
test('shows the teammate view straight away when the replay is turned off in Settings', async () => {
  await fresh();
  await value('OTB.hold(true)');
  await value(`OTB.menu.settings('picture')`);
  await click('[data-s=replay]');
  assert.equal(await value("document.querySelector('[data-s=replay]').parentElement.querySelector('output').textContent"), 'Off');
  await tagged();
  await play(2);
  assert.equal(await value('replay.on'), false);
  assert.match(await text('#tip'), WATCHING);
  await value('localStorage.clear()');
  assert.deepEqual(page.errors, []);
});

// Intent: the user's words about a match clip, "why are the clips shooped of apper behind the leves": the camera that shows a
// player at a start stood behind the bamboo wall there, so the bamboo filled the picture.
// Runs in the page: whether cover hides the head or the chest from the camera, or they lie outside the picture.
const lost = (c) => cam.updateMatrixWorld() || [2, 1].some((b) => { const p = c.J[b], at = p.clone().project(cam); return !segClear(cam.position, p) || Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || at.z > 1; });

test('watching a teammate at a start, the bamboo behind them does not hide them', async () => {
  await match();
  await value('settings.replay = false; game.hitChar(game.you, { by: game.chars[3], from: { x: 0, z: 0 } }); 0');
  const seen = await value(`(() => { const lost = ${lost}, m = game.chars[1], d = attacking(0), hidden = []; game.spec = m;
    for (const z of [0.9, -0.6, -2]) { Object.assign(m, { x: -d * (FX - 0.95), z, yaw: d > 0 ? -PI / 2 : PI / 2 });
      for (let i = 0; i < 180; i++) { OTB.step(1 / 60, false); if (i > 120 && lost(m)) hidden.push(z); } }
    return { hidden, out: game.you.out, watched: game.spec === m }; })()`);
  assert.deepEqual(seen, { hidden: [], out: true, watched: true });
});

test('a replay of a tag from a start shows who fired in front of the bamboo', async () => {
  await match();
  const seen = await value(`(() => { const lost = ${lost}, s = game.chars[3], y = game.you, d = attacking(1); const hidden = []; let pictures = 0;
    Object.assign(me, { x: -d * (FX - 6), z: 0 });
    for (let i = 0; i < 260; i++) { Object.assign(s, { x: -d * (FX - 0.95), z: -3.6 + i / 130, vz: 0.5, yaw: d > 0 ? -PI / 2 : PI / 2 }); OTB.step(1 / 60, false); }
    game.hitChar(y, { by: s, from: s.muz.clone(), p: y.J[1].clone(), t: 0.05, id: -1, team: 1 });
    const real = renderFrame; renderFrame = () => { if (replay.on) { pictures++; if (lost(s)) hidden.push(pictures); } };
    for (let i = 0; i < 400; i++) OTB.step(1 / 60, true);
    renderFrame = real; return { hidden, pictures }; })()`);
  assert.ok(seen.pictures > 200, `${seen.pictures} pictures`);
  assert.deepEqual(seen.hidden, [], 'pictures that do not show who fired');
});

test('a bot tagged mid-route walks off through the near sideline', async () => {
  await fresh();
  await click('#play');
  const exit = await value(`(() => {
    const bot = game.chars[1], by = game.chars[3], z = FZ - 1.5;
    const tick = brain.tick;
    brain.tick = (c, dt) => { if (c === bot) tick(c, dt); };
    game.go();
    Object.assign(bot, { x: -4, z, vx: 0, vz: 0, dartsLeft: 0 });
    brain.go(bot, { x: 4, z, st: 'stand' });
    const advance = (frames) => { for (let i = 0; i < frames; i++) OTB.step(1 / 60, false); };
    advance(12);
    const midRoute = bot.x > -4 && bot.path?.length > 0;
    game.hitChar(bot, { by, from: by });
    const taggedX = bot.x;
    advance(300);
    return { midRoute, out: bot.out, crossedNearSideline: bot.z > FZ, turnedBack: bot.x < taggedX };
  })()`);
  assert.deepEqual(exit, { midRoute: true, out: true, crossedNearSideline: true, turnedBack: true });
});

// Intent: the approved plan swaps the teams' ends at every countdown, after a point nobody wins too, offline as online, and a
// match brought back after the graphics were lost keeps its ends.
test('the teams change ends at every countdown, after a point nobody wins too, and lost graphics keep them', async () => {
  await fresh();
  await click('#play');
  // You are a Fox. The first three players are Foxes, the other three Herons. The west end is at x below 0.
  const ends = () => value(`({ you: Math.sign(OTB.me.x), yaw: OTB.me.yaw, starts: OTB.game.chars.map((c) => Math.sign(c.x)), bells: [0, 1].map((t) => Math.sign(OTB.BELLS.find((b) => b.team === t).x)) })`);
  const first = { you: -1, yaw: -Math.PI / 2, starts: [-1, -1, -1, 1, 1, 1], bells: [1, -1] };
  const swapped = { you: 1, yaw: Math.PI / 2, starts: [1, 1, 1, -1, -1, -1], bells: [-1, 1] };
  // runs the countdown out, and says on which side of the field each bot's first cover is
  const goes = () => value(`(() => { for (let i = 0; i < 900 && OTB.game.phase !== 'live'; i++) OTB.step(1 / 60, false); return OTB.game.chars.slice(1).map((c) => Math.sign(c.spot.x)); })()`);
  // loses the graphics and loads the page again, as its button does
  const comesBack = async () => {
    await loseGraphics();
    await until(`OTB.app.screen === 'lost'`);
    await click('#loadagain');
    await cameBack();
    await click('#resume');
  };
  assert.deepEqual(await ends(), first);
  assert.deepEqual(await goes(), [-1, -1, 1, 1, 1]);

  // nobody wins the point, and the graphics go before its next countdown
  await value(`OTB.game.win(null, 'Time: both sides level')`);
  await comesBack();
  assert.deepEqual(await ends(), swapped);
  assert.deepEqual(await goes(), [1, 1, -1, -1, -1]);
  await comesBack();
  assert.deepEqual(await ends(), swapped);
  assert.deepEqual(await goes(), [1, 1, -1, -1, -1]);

  // a player who is out walks off behind their own end
  assert.equal(await value(`OTB.game.putOut(OTB.game.chars[1]); OTB.step(1 / 60, false); Math.sign(OTB.game.chars[1].path.at(-1).x)`), 1);
  // the ladder a Fox climbed in the first point stands at the Foxes' own start now
  await value(`OTB.brain.tick = () => {}; Object.assign(OTB.me, OTB.ladderFoot(1)); Object.assign(OTB.game.you, OTB.ladderFoot(1))`);
  await down('KeyF');
  await play(0.5);
  assert.equal(await value('OTB.game.you.climb'), null);
  await up('KeyF');
  await value(`Object.assign(OTB.me, OTB.ladderFoot(0)); Object.assign(OTB.game.you, OTB.ladderFoot(0))`);
  assert.equal(await value('Math.sign(OTB.me.x)'), -1);
  await down('KeyF');
  await play(4.5);
  await up('KeyF');
  assert.deepEqual(await value('[OTB.game.score, OTB.game.phase]'), [[1, 0], 'won']);

  // the third point is back at the first one's ends
  await play(4.3);
  assert.deepEqual(await ends(), first);
  // in the fourth, swapped again, the scene that rings the bell for a cleared field is filmed at its ladder
  await goes();
  await value(`OTB.game.win(null, 'Time: both sides level')`);
  await play(4.3);
  await goes();
  await value(`OTB.game.cutscene(0); OTB.step(1 / 60, true)`);
  assert.equal(await value('Math.sign(OTB.cam.position.x)'), -1);
  assert.deepEqual(page.errors, []);
});

test('a sprinting prone dives, a jump over the log vaults, and walking prone still drops in place', async () => {
  await match();
  await value('app.active = true; app.mode = "game"; Object.assign(me, { x: -20, z: 16, yaw: -Math.PI / 2, vx: 0, vz: 0 }); stance.reset(); gun.refill()');
  await down('KeyW');
  await down('ShiftLeft');
  await play(0.8);
  const from = await value('[me.x, me.z]');
  await down('KeyZ');
  await play(0.12);
  const diving = await value('({ dive: stance.dive, prone: game.you.prone, ready: game.you.ready, shot: gun.fire(), cam: stance.h, head: game.you.hd.y })');
  assert.ok(diving.dive > 0, `dive ${diving.dive}`);
  assert.equal(diving.shot, undefined);
  await play(0.45);
  const landed = await value('({ x: me.x, z: me.z, st: stance.st, recover: stance.recover, dive: stance.dive })');
  const travelled = Math.hypot(landed.x - from[0], landed.z - from[1]);
  assert.ok(Math.abs(travelled - 2.5) < 0.45, `dove ${travelled} m`);
  assert.equal(landed.st, 'prone');
  assert.equal(landed.dive, 0);
  assert.ok(landed.recover > 0, `recovery ${landed.recover}`);
  assert.ok(diving.head < 1.2, `dive head ${diving.head}`);
  await up('KeyZ');
  await up('ShiftLeft');
  await up('KeyW');
  await play(0.5);

  await value('Object.assign(me, { x: -20, z: 16, yaw: -Math.PI / 2, vx: 0, vz: 0 }); stance.reset()');
  await down('KeyW');
  await play(0.4);
  const walkFrom = await value('[me.x, me.z]');
  await down('KeyZ');
  await play(0.05);
  const dropped = await value('({ dive: stance.dive, st: stance.st, x: me.x, z: me.z })');
  assert.equal(dropped.dive, 0);
  assert.equal(dropped.st, 'prone');
  assert.ok(Math.hypot(dropped.x - walkFrom[0], dropped.z - walkFrom[1]) < 0.5);
  await up('KeyZ');
  await up('KeyW');

  // Aiming is not sprinting, so the key drops in place.
  await value('Object.assign(me, { x: -20, z: 16, yaw: -Math.PI / 2, vx: 0, vz: 0 }); stance.reset(); app.mouse = 4');
  await down('ShiftLeft');
  await down('KeyW');
  await play(0.5);
  await down('KeyZ');
  const aimed = await value('({ dive: stance.dive, st: stance.st })');
  assert.deepEqual(aimed, { dive: 0, st: 'prone' });
  await up('KeyZ');
  await up('KeyW');
  await up('ShiftLeft');
  await value('app.mouse = 0');
  await value('Object.assign(me, { x: 7.34, z: -5.2, yaw: Math.PI, vx: 0, vz: 0 }); stance.reset(); gun.refill()');
  await down('KeyW');
  await play(0.15);
  await value('OTB.step(1 / 60, true)');
  const raised = await value('vmG[gun.id].g.position.y');
  await down('Space');
  await play(0.2);
  await value('OTB.step(1 / 60, true)');
  const stowed = await value('vmG[gun.id].g.position.y');
  assert.ok(stowed < raised - 0.08, `the blaster in view moved from ${raised} to ${stowed}`);
  const vaulting = await value('({ vault: stance.vault, ready: game.you.ready, hop: stance.hop, shot: gun.fire() })');
  assert.ok(vaulting.vault > 0, `vault ${vaulting.vault}`);
  assert.ok(vaulting.ready < 0.4, `blaster ready ${vaulting.ready}`);
  assert.equal(vaulting.shot, undefined);
  // Step by step to the landing: the last step still moves at the vault's own pace, as the server moves it.
  const pace = await value(`(() => {
    const during = Math.hypot(me.vx, me.vz);
    for (let i = 0; i < 60 && stance.vault > 0; i++) OTB.step(1 / 60, false);
    return { during, landing: Math.hypot(me.vx, me.vz) };
  })()`);
  assert.ok(Math.abs(pace.landing - pace.during) < 0.01, `vault pace ${pace.during}, landing step ${pace.landing}`);
  await play(0.2);
  const over = await value('({ x: me.x, z: me.z, vault: stance.vault, hop: stance.hop })');
  assert.equal(over.vault, 0);
  assert.ok(over.z > -4.22, `landed at z ${over.z}`);
  const inside = await value('(() => { const p = { x: me.x, z: me.z }; return pushOut(p, 0.32, 0); })()');
  assert.equal(inside, false);
  await up('Space');
  await up('KeyW');
  assert.deepEqual(page.errors, []);
});

// Intent: "tagged players still walk off": someone tagged halfway over the log ends beside it and walks to the side line,
// and a point or match that ends under a vault leaves nobody standing in the log.
test('a vault cut short by a tag or the end of a point leaves nobody inside the cover', async () => {
  await open();
  await until(ready);
  await value('OTB.hold(true)');
  await click('#play');
  await play(6);
  const seen = await value(`(() => {
    const bot = game.chars[1], y = game.you, by = game.chars[4], tick = brain.tick, out = {};
    // Bots choose nothing here, so only the tag or the end of the point moves them.
    brain.tick = (c, dt) => { if (game.phase !== 'live') tick.call(brain, c, dt); };
    game.clock = 1e6;
    const inLog = (c) => pushOut({ x: c.x, z: c.z }, 0.3, 0);
    const over = (c) => {
      game.phase = 'live';
      game.t = 1e6;
      game.chars.forEach((o, i) => Object.assign(o, { x: -18, z: 13 + i * 0.7, y: 0, vx: 0, vz: 0, out: false, dive: 0, vault: 0, recover: 0, path: null }));
      Object.assign(me, { x: -14, z: 16, vx: 0, vz: 0, yaw: Math.PI });
      stance.reset();
      Object.assign(c === y ? me : c, { x: 7.34, z: -5.2 });
      const { dist } = vaultAhead(7.34, -5.2, 0, 1);
      if (c === y) { me.vz = 2; stance.jump(); for (let i = 0; i < 10; i++) OTB.step(1 / 60, false); }  // early, so that braking at the end of a match stops you on top
      else Object.assign(c, { z: -5.2 + dist / 2, vault: VAULT / 2, vz: dist / VAULT });
      return inLog(c);
    };
    const run = (seconds) => { for (let i = 0; i < seconds * 60; i++) OTB.step(1 / 60, false); };
    for (const [name, c] of [['bot', bot], ['you', y]]) {
      const before = over(c);
      game.hitChar(c, { by, from: { x: 0, z: 0 } });
      const after = inLog(c);
      run(20);
      out[name + ' tagged'] = { before, after, side: Math.abs(c.z) > FZ + 0.9 };
    }
    for (const [name, c, phase] of [['bot at the end of a point', bot, 'won'], ['you at the end of the match', y, 'over']]) {
      const before = over(c);
      game.phase = phase;
      do OTB.step(1 / 60, false); while (stance.vault > 0);  // read at the landing: Rapier may ease a body out of the log later
      out[name] = { before, after: inLog(c) };
    }
    brain.tick = tick;
    return out;
  })()`);
  assert.deepEqual(seen, {
    'bot tagged': { before: true, after: false, side: true },
    'you tagged': { before: true, after: false, side: true },
    'bot at the end of a point': { before: true, after: false },
    'you at the end of the match': { before: true, after: false },
  });
  assert.deepEqual(page.errors, []);
});

// Intent: bots use dive and vault at low rates and still finish points.
test('bots sometimes dive and sometimes vault, without doing either constantly', async () => {
  // Three fixed random sequences, so one unlucky run of rare rolls cannot decide the result and a failure repeats.
  const totals = { dives: 0, vaults: 0, points: 0 };
  for (const seed of [1, 2, 3]) {
    await open();
    await until(ready);
    await value('OTB.hold(true)');
    await value(`(() => { let s = ${seed}; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()`);
    await click('#play');
    await play(6);
    const seen = await value(`(() => {
      let dives = 0, vaults = 0, points = 0, burst = false, phase = game.phase;
      const was = game.chars.map((c) => ({ dive: 0, vault: 0, lastDive: -99, lastVault: -99 }));
      for (let i = 0; i < 300 * 60; i++) {
        game.score[0] = game.score[1] = 0;  // so that no side takes the match and ends the watch
        OTB.step(1 / 60, false);
        if (game.phase === 'won' && phase !== 'won') points++;
        phase = game.phase;
        game.chars.forEach((c, n) => {
          if (c === game.you) return;
          if ((c.dive ?? 0) > 0 && was[n].dive <= 0) { dives++; if (i / 60 - was[n].lastDive < 4) burst = true; was[n].lastDive = i / 60; }
          if ((c.vault ?? 0) > 0 && was[n].vault <= 0) { vaults++; if (i / 60 - was[n].lastVault < 3) burst = true; was[n].lastVault = i / 60; }
          was[n].dive = c.dive ?? 0; was[n].vault = c.vault ?? 0;
        });
      }
      return { dives, vaults, points, burst };
    })()`);
    assert.equal(seen.burst, false, 'bots dived or vaulted in a burst');
    for (const kind in totals) totals[kind] += seen[kind];
    assert.deepEqual(page.errors, []);
  }
  assert.ok(totals.dives >= 1, `bot dives ${totals.dives}`);
  assert.ok(totals.vaults >= 1, `bot vaults ${totals.vaults}`);
  assert.ok(totals.points >= 3, `points finished ${totals.points}`);
});

// Intent: the ask that players move with one physics engine on the page and the server, whose places must be identical.
// Runs in the page and in Node: two players who keep into each other and into low cover, on every field and in the hub.
const wander = (net) => {
  // not every seed's walk goes over cover; this one does on the tournament field
  let seed = 10;
  const roll = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 4294967296) * n); };
  const { emptyMove, step } = net, places = {};
  const run = (name, bounds, kind, spots, cover) => {
    const states = spots.map(([x, z]) => ({ ...emptyMove(), x, z }));
    const inputs = spots.map(() => ({ seq: 0, forward: 0, right: 0, yaw: 0, pitch: 0, buttons: 0 }));
    const seen = (places[name] = []);
    let dives = 0, vaults = 0;
    for (let i = 0; i < 2400; i++) {
      states.forEach((state, k) => {
        const input = inputs[k], other = states[1 - k];
        if (i % 40 === 0) {
          const to = [other, ...cover][roll(1 + cover.length)];
          Object.assign(input, { forward: 127 - 60 * roll(3), right: 60 * roll(3) - 60, yaw: roll(4) ? Math.atan2(state.x - to.x, state.z - to.z) + roll(100) / 200 : roll(628) / 100 });
        }
        // sprint, crouch, prone, kneel, jump and both leans, each pressed on its own turn
        if (i % 12 === 0) input.buttons = roll(2) | (roll(3) ? 0 : 1 << (1 + roll(6)));
        const was = state.dive > 0, over = state.vault > 0;
        states[k] = step(state, input, 1 / 60, { ...bounds, others: () => [other] }, emptyMove(), kind);
        dives += !was && states[k].dive > 0; vaults += !over && states[k].vault > 0;
      });
      if (i % 20 === 0) seen.push(states.flatMap((s) => [s.x, s.z, s.vx, s.vz, s.hop]));
    }
    if (kind === 'match') seen.push([dives, vaults]);
  };
  for (const map of net.MAPS) run(map.id, net.matchBounds(map), 'match', [[-3, map.fz - 1], [3, map.fz - 1]], net.placements(map).filter((p) => ['byobu', 'log', 'planter'].includes(p.type)));
  run('hub', net.HUB_BOUNDS, 'hub', [[0, 0], [3, 3]], []);
  return places;
};
test('the page and the server put players who walk, dive and vault the same way in the same places', async () => {
  await open();
  await until(ready);
  await import('../backend/tools/rapier.ts');
  const server = JSON.parse(JSON.stringify(wander(await import('../backend/shared/browser.ts'))));
  const drawn = JSON.parse(await value(`JSON.stringify((${wander})(NetShared))`));
  assert.equal(Object.keys(drawn).length, 5, 'four fields and the hub');
  for (const name of Object.keys(server)) assert.deepEqual(drawn[name], server[name], name);
  const moves = Object.values(server).slice(0, 4).map((seen) => seen.at(-1));
  assert.ok(moves.some(([dives]) => dives > 3) && moves.some(([, vaults]) => vaults > 1), `dives and vaults by field: ${moves.join(' ')}`);
});

async function openRange(t) {
  const hub = await openPage('hub.html', { draws: false });
  t.after(() => hub.close());
  await hub.open('#debug&views');
  await hub.until('!!window.HUB');
  assert.equal(await hub.value(`HUB.show('walk'); Object.assign(HUB.me, { x: 29, z: 14.7 }); HUB.pull()`), true);
  return hub;
}

// Intent: the same mouse movement from the hip turns the view equally far in a match and on the hub range, with the pointer held or dragged.
test('matches hip yaw and pitch on the range with pointer lock and drag', async (t) => {
  await match();
  const hub = await openRange(t);
  const measure = (inMatch) => {
    const { app, me } = inMatch ? OTB : HUB;
    const canvas = document.querySelector(inMatch ? '#view' : '#stage');
    const MotionEvent = inMatch ? MouseEvent : PointerEvent;
    if (inMatch) app.locked = false;
    let locked = false;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => locked ? canvas : null });
    const send = (suffix, options) => canvas.dispatchEvent(new MotionEvent(`${inMatch ? 'mouse' : 'pointer'}${suffix}`, { bubbles: true, ...options }));
    return [false, true].map((capture) => {
      locked = capture;
      if (capture) document.dispatchEvent(new Event('pointerlockchange'));
      else send('down');
      const turns = [[100, -50], [400, -350]].map(([movementX, movementY]) => {
        me.yaw = me.pitch = 0;
        send('move', { movementX, movementY });
        return [me.yaw, me.pitch].map((angle) => Number(angle.toFixed(6)));
      });
      if (!capture) window.dispatchEvent(new MotionEvent(inMatch ? 'mouseup' : 'pointerup'));
      return turns;
    });
  };
  const inMatch = await value(`(${measure})(true)`);
  const onRange = await hub.value(`(${measure})(false)`);
  assert.deepEqual(inMatch, [[[-0.42, 0.21], [-1.26, 1.26]], [[-0.21, 0.105], [-0.63, 0.63]]], 'existing match response, in radians');
  assert.deepEqual(onRange, inMatch, 'range response for the same movement');
  t.diagnostic(`range and match yaw/pitch in radians: drag ${JSON.stringify(onRange[0])}; locked ${JSON.stringify(onRange[1])}`);
  assert.deepEqual([...page.errors, ...hub.errors], []);
});

// Intent: scoped mouse speed follows the Field of view setting by one formula in a match and on the hub range, and is unchanged at the default, 74.
test('turns the same share of the hip speed through the scope in a match and on the hub range', async (t) => {
  const settingsTried = [60, 74, 100];
  await match();
  const inMatch = await value(`(() => {
    app.drag = true;
    const turn = (buttons) => { app.mouse = buttons; for (let i = 0; i < 60; i++) OTB.step(1 / 60, false); const from = me.yaw; dispatchEvent(new MouseEvent('mousemove', { movementX: 100 })); return from - me.yaw; };
    const shares = ${JSON.stringify(settingsTried)}.map((fov) => { settings.fov = fov; return turn(4) / turn(0); });
    app.drag = false; app.mouse = 0; return shares;
  })()`);
  const hub = await openRange(t);
  await hub.value(`document.querySelector('#stage').dispatchEvent(new PointerEvent('pointerdown'))`);
  const onRange = [];
  for (const fov of settingsTried) {
    const turns = [];
    for (const [buttons, view] of [[4, 52], [0, fov - 4]]) {
      await hub.value(`settings.fov = ${fov}; HUB.app.mouse = ${buttons}`);
      await hub.until(`Math.abs(HUB.gun.ads - ${buttons ? 1 : 0}) < 0.001 && Math.abs(HUB.camera.fov - ${view}) < 0.05`);
      turns.push(await hub.value(`(() => { const from = HUB.me.yaw; dispatchEvent(new PointerEvent('pointermove', { movementX: 100 })); return from - HUB.me.yaw; })()`));
    }
    onRange.push(turns[0] / turns[1]);
  }
  // the Lantern's scope is 52 degrees wide
  for (const [i, fov] of settingsTried.entries()) {
    const want = 52 / (fov - 4) * 0.9, said = `at ${fov}: match ${inMatch[i]}, range ${onRange[i]}, expected ${want}`;
    assert.ok(Math.abs(inMatch[i] - want) < 0.002 && Math.abs(onRange[i] - want) < 0.002, said);
    t.diagnostic(said);
  }
  assert.deepEqual([...page.errors, ...hub.errors], []);
});

// Another tab comes to the front, so the window really loses focus; the page is in front again when this returns.
// Playwright keeps every page focused, so that is switched off for as long as this takes.
async function loseFocus(on) {
  const context = on.page.context(), focus = await context.newCDPSession(on.page);
  await focus.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  await on.value(`window.blurred = false; addEventListener('blur', () => { window.blurred = true; }, { once: true })`);
  const other = await context.newPage();
  try {
    await other.bringToFront();
    await on.until('window.blurred');
  } finally {
    await other.close();
    await on.page.bringToFront();
    await focus.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await focus.detach();
  }
}

// Intent: a bug fixed: with the pointer free, a drag to look stayed on after the window lost focus with the button down,
// since the release went elsewhere, and in the hub after a cancelled touch. The view then turned with nothing pressed.
test('ends a drag to look when the window loses focus or the pointer is cancelled, until a new press', async (t) => {
  // drag to look is what a browser that refuses to hold the pointer leaves the player with
  const refused = `Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('refused', 'NotAllowedError'))`;
  await fresh({ drawLoad: false, beforeLoad: refused });
  await click('#play');
  const hub = await openPage('hub.html', { draws: false });
  t.after(() => hub.close());
  await hub.open('#debug', { beforeLoad: refused });
  await hub.until(`!!window.HUB && document.querySelector('#veil').classList.contains('gone')`);
  await hub.value(`document.querySelector('#enter').click()`);

  // a turn to the right lowers yaw, so this is positive while the drag looks
  let x = 300;
  const turn = async (on, api) => {
    const from = await on.value(`${api}.me.yaw`);
    await on.mouse.move(x += 60, 300, { steps: 3 });
    return from - await on.value(`${api}.me.yaw`);
  };
  for (const [where, on, api] of [['match', page, 'OTB'], ['hub', hub, 'HUB']]) {
    await on.mouse.move(x = 300, 300);
    await on.mouse.down();
    assert.ok(await turn(on, api) > 0, `${where}: a drag looks`);
    await loseFocus(on);
    assert.equal(await turn(on, api), 0, `${where}: still looking after the window lost focus`);
    await on.mouse.up();
    await on.mouse.down();
    assert.ok(await turn(on, api) > 0, `${where}: a new press looks again`);
    await on.mouse.up();
  }

  const touch = await hub.page.context().newCDPSession(hub.page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: 300 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  assert.equal(await turn(hub, 'HUB'), 0, 'hub: still looking after the touch was cancelled');
  assert.deepEqual([...page.errors, ...hub.errors], []);
});
