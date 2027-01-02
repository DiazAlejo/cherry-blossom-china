// Shared by the game's browser tests. Each test file opens its own page with openGame, so the files run in separate browsers.
import { openPage } from './page.mjs';

export let page;
export async function openGame() { page = await openPage('index.html'); }

const value = (expression) => page.value(expression), until = (expression) => page.until(expression), open = (hash, how = { drawLoad: false }) => page.open(hash, how);

// Hold stops the RAF draw loop once the title is ready, so software CI does not paint while tests wait.
const ready = `!!window.OTB && !document.querySelector('#play').disabled && (OTB.hold(true), true)`;

// The test stops the drawing loop and advances the game itself, so the computer's speed does not change what happens.
const play = (seconds) => value(`for (let i = 0; i < ${Math.round(seconds * 60)}; i++) OTB.step(1 / 60, false)`);

const click = (selector) => value(`document.querySelector('${selector}').click()`);

const key = (type, code) => value(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);

const text = (selector) => value(`document.querySelector('${selector}').textContent`);

// A key goes to whatever has the focus, as a real one does.
const press = async (code) => {
  await value(`for (const t of ['keydown', 'keyup']) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(t, { code: '${code}', bubbles: true }))`);
};

const screen = () => value('OTB.app.screen');

const shown = (selector) => value(`document.querySelector('${selector}').checkVisibility()`);

const focused = () => value('document.activeElement.textContent.trim()');

const fresh = async (how) => {
  await value('localStorage.clear()').catch(() => {});
  await open(undefined, how);
  await until(ready);
};

const FIELDS = ['tournament', 'shoothouse', 'shipment', 'dallas'];
/** The page as it opens for someone who last picked this field. */

const openField = async (id) => {
  await open();
  await until(ready);
  await value(`localStorage.clear(); localStorage.setItem('park-settings', JSON.stringify({ field: '${id}' }))`);
  await open();
  await until(ready);
};

// Loads a match with everyone standing still, so a test decides who moves and when.
// Saved keys are dropped first, because a test that rebinds them would hand them to a later match; other settings stay.
const match = async () => {
  await value("localStorage.removeItem('park-binds')").catch(() => {});
  await open();
  await until(ready);
  await value('OTB.hold(true)');
  await click('#play');
  await play(6);
  // A bot can be caught crouched, diving or in the air over cover, and nothing moves it on once the tick is replaced.
  await value(`game.tick = (dt) => { player(dt); stepDarts(dt); }; game.clock = 1e6;
    game.chars.forEach((c, i) => { if (c !== game.you) Object.assign(c, { x: -18, z: 14 + i * 0.7, y: 0, vx: 0, vz: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, dive: 0, vault: 0, recover: 0 }); }); 0`);
};

// Runs in the page. It adds `fingerGaps`: how many millimetres of air lie between each finger, past its knuckle, and the
// blaster or the magazine, as they are drawn. Order: index, middle, ring, little, thumb.
const addFingerGaps = () => {
  const faces = (g) => {
    const p = g.attributes.position, I = g.index.array, out = [];
    for (let i = 0; i < I.length; i += 3) {
      const t = new THREE.Triangle(...[0, 1, 2].map((k) => new V3().fromBufferAttribute(p, I[i + k]))), s = new THREE.Sphere();
      t.getMidpoint(s.center);
      s.radius = Math.max(...[t.a, t.b, t.c].map((v) => v.distanceTo(s.center)));
      out.push([t, s]);
    }
    return out;
  };
  const parts = (names) => joined(names.map((n) => model('gun_' + n)));
  const solids = {
    blaster: faces(parts(['body', 'bolt', 'charge', 'trigger', 'mag', 'smoke'])),
    magazine: faces(parts(['mag', 'smoke']).translate(-MAGC.x, -MAGC.y, -MAGC.z)),
  };
  const skin = (piece, first) => {
    const { position: p, skinIndex: bone, skinWeight: pull } = model(piece, true).attributes, fingers = [[], [], [], [], []];
    for (let i = 0; i < p.count; i++) {
      const j = bone.getX(i) - first;
      if (j >= 0 && j < 15 && j % 3) fingers[Math.floor(j / 3)].push([new V3().fromBufferAttribute(p, i), [0, 1, 2, 3].map((k) => [bone.getComponent(i, k), pull.getComponent(i, k)]).filter(([, w]) => w)]);
    }
    return fingers;
  };
  const first = { L: skin('handL', 1), R: skin('handR', 1) }, third = { L: skin('body', 18), R: skin('body', 33) }, near = new V3();
  const placed = (fingers, skeleton, solid) => {
    skeleton.update();
    const back = solid.matrixWorld.clone().invert(), bones = skeleton.bones.map((_, i) => back.clone().multiply(new M4().fromArray(skeleton.boneMatrices, i * 16)));
    return fingers.map((points) => points.map(([v, pulls]) => pulls.reduce((sum, [b, w]) => sum.addScaledVector(near.copy(v).applyMatrix4(bones[b]), w), new V3())));
  };
  const measure = (fingers, skeleton, solid, what) => {
    return placed(fingers, skeleton, solid).map((P) => {
      const hull = new THREE.Sphere().setFromPoints(P);
      let best = 0.2;
      for (const [t, s] of solids[what]) {
        if (s.center.distanceTo(hull.center) - s.radius - hull.radius >= best) continue;
        for (const p of P) if (s.center.distanceTo(p) - s.radius < best) { t.closestPointToPoint(p, near); best = Math.min(best, near.distanceTo(p)); }
      }
      return Math.round(best * 1e4) / 10;
    });
  };
  // How far the fingers are inside the foregrip. A sideways line from a point in there leaves through one more wall than it enters by.
  const grip = faces(model('gun_body')).map(([t]) => t).filter((t) => [t.a, t.b, t.c].every((v) => v.y < -0.04 && v.z < -0.15)), box = new THREE.Box3().setFromPoints(grip.flatMap((t) => [t.a, t.b, t.c]));
  const walls = grip.map((t) => [t, Math.sign(t.getNormal(new V3()).x)]).filter(([, way]) => way), line = new THREE.Ray(new V3(), new V3(1, 0, 0));
  const sunk = (fingers, skeleton, solid) => {
    let most = 0;
    for (const p of placed(fingers, skeleton, solid).flat()) {
      if (!box.containsPoint(p)) continue;
      line.origin.copy(p);
      if (walls.reduce((n, [t, way]) => n + (line.intersectTriangle(t.a, t.b, t.c, false, near) ? way : 0), 0) > 0) most = Math.max(most, Math.min(...grip.map((t) => t.closestPointToPoint(p, near).distanceTo(p))));
    }
    return Math.round(most * 1e4) / 10;
  };
  window.fingerGaps = {
    first(k, what = 'blaster') { vmScene.updateMatrixWorld(true); const P = vmG[gun.id]; return measure(first[k], hands[k].g.skeleton, what === 'magazine' ? P.mag : P.g, what); },
    third(c, k, what = 'blaster') { c.root.updateMatrixWorld(true); return measure(third[k], c.skel, what === 'magazine' ? c.magazine : c.gun, what); },
    firstSunk() { vmScene.updateMatrixWorld(true); return sunk(first.L, hands.L.g.skeleton, vmG[gun.id].g); },
    thirdSunk(c) { c.root.updateMatrixWorld(true); return sunk(third.L, c.skel, c.gun); },
  };
};

const TOUCHING = 4; // millimetres: the grips are fitted to within 3

// Every way a player can stand or move, as the numbers that pose one. `ph` is where in a stride the legs are, a turn a cycle.
const POSES = {
  aiming: {}, 'aiming up': { pitch: 0.8 }, 'aiming down': { pitch: -0.8 }, resting: { ready: 0.2 }, walking: { vz: -1.5, ph: 1 }, running: { ready: 0, vz: -5.5, ph: 1 }, 'running, next step': { ready: 0, vz: -5.5, ph: 2.6 },
  sidestepping: { vx: 3, ph: 1 }, 'backing off': { vz: 2.5, ph: 2 }, crouching: { crouch: 1 }, 'walking crouched': { crouch: 1, vz: -1.5, ph: 4 }, kneeling: { crouch: 1, kneel: 1 }, prone: { prone: 1 }, 'prone, resting': { prone: 1, ready: 0 }, 'prone, reloading': { prone: 1, rel: 0.55 },
  crawling: { prone: 1, vz: -0.8, ph: 1.5 }, sliding: { slide: 1 }, jumping: { air: 1 }, 'leaning left': { lean: -1 }, 'leaning right': { lean: 1 }, reloading: { rel: 0.55 }, out: { outT: 1, out: true },
};

// Runs in the page. It adds `posed(c, how)`, which holds a player in one of POSES for a second, until every damped number has settled.
// The gait reads the ground a player covers, so one who moves walks up to the spot: once to see how far the stride gets, then again so that it ends at `ph`.
const addPosed = () => {
  window.posed = (c, how) => {
    const walk = (from) => {
      Object.assign(c, { x: -10, y: 0, z: 9, yaw: 0, pitch: 0, ready: 1, rel: 0, vx: 0, vz: 0, spd: 0, crouch: 0, kneel: 0, prone: 0, slide: 0, air: 0, lean: 0, outT: 0, out: false, kick: 0, gait: newGait(from) }, how);
      for (let i = 59; i >= 0; i--) { c.x = -10 - c.vx * i / 60; c.z = 9 - c.vz * i / 60; c.pose(1 / 60); }
      return c.gait.ph - from;
    };
    const at = (how.ph ?? 0) / TAU; walk(at - walk(0));
    c.root.updateMatrixWorld(true);
  };
};

// Runs in the page. It adds `armAngles`: the degrees a goniometer would read off an arm as it is drawn. A wrist's whole bend is `bend`,
// `flex` its part toward the palm or back and `side` its part toward the thumb or little finger; `roll` is the forearm's, and an `elbow` is 0 when straight.
const addArmAngles = () => {
  const deg = 180 / Math.PI, down = (q) => new V3(0, -1, 0).applyQuaternion(q);
  const read = (upper, fore, hand) => {
    const v = down(fore).applyQuaternion(hand.clone().invert()), turn = fore.clone().invert().multiply(hand), roll = 2 * Math.atan2(turn.y, turn.w) * deg;
    return { bend: Math.acos(Math.min(1, -v.y)) * deg, flex: Math.abs(Math.atan2(v.x, -v.y)) * deg, side: Math.abs(Math.asin(Math.max(-1, Math.min(1, v.z)))) * deg, roll: Math.abs(roll > 180 ? roll - 360 : roll < -180 ? roll + 360 : roll), elbow: down(upper).angleTo(down(fore)) * deg };
  };
  window.armAngles = {
    // your own view draws the forearm already part rolled, so its roll cannot be read
    first: (k) => { const h = hands[k], { roll, ...rest } = read(h.upper.quaternion, h.arm.quaternion, h.wrist.quaternion); return rest; },
    third: (c, k) => read(...c.bones.slice(k === 'L' ? 3 : 6).map((b) => b.quaternion)),
  };
};

const bindForwardToI = async () => {
  await value(`OTB.menu.settings('controls')`);
  await value(`document.querySelector('[data-bind=forward][data-slot="0"]').click()`);
  await key('keydown', 'KeyI');
  await key('keyup', 'KeyI');
};

const still = async () => {
  await match();
  await value(`game.chars.forEach((c) => { if (c !== game.you) c.out = true; });
    me.x = 0; me.z = 10.5; me.y = groundY(0, 10.5); me.vx = me.vz = 0; me.yaw = Math.PI; me.pitch = 0;
    stance.reset(); gun.refill(); gun.id = 0; gun.ads = 0; gun.run = 0; gun.cy = 9; app.active = true; app.mode = 'game';
    for (let i = 0; i < 8; i++) OTB.step(1 / 60, false); 0`);
};

// Otis starts 3 m to the side of a spot 8 m in front of you, walks to it in three seconds, stands for one and fires one real
// dart at your chest. Returns where you stood and where the dart is drawn on you, at the step that tags you. `first` runs in the page before he sets off.
const tagged = async (first = '') => {
  await match();
  await value(`${first};0`);
  return value(`(() => {
    const s = game.chars[5], y = game.you, step = (n) => { for (let i = 0; i < n; i++) OTB.step(1 / 60, false); };
    for (let i = 0; i < 180; i++) { Object.assign(s, { x: y.x + 8, z: y.z + 3 * (1 - i / 180), vz: -1, yaw: Math.PI / 2 }); step(1); }
    Object.assign(s, { z: y.z, vz: 0 });
    step(60);
    const to = y.J[1], yaw = Math.atan2(s.muz.x - to.x, s.muz.z - to.z), [pitch] = solve(Math.hypot(to.x - s.muz.x, to.z - s.muz.z), to.y - s.muz.y, BL[0].v);
    fireDart(s.muz, new V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), BL[0].v, s.team, s, 0);
    for (let i = 0; i < 120 && !y.out; i++) step(1);
    const d = darts.find((d) => d.st === 4 && d.who === y);
    return d && { slot: d.i, at: new V3().setFromMatrixPosition(new M4().multiplyMatrices(d.o.matrixWorld, d.m)).toArray(), you: [y.x, y.z] }; })()`);
};

const WATCHING = /^Watching Ines\./;

// Intent: dive throws a sprinting player about 2.5 m into prone, refuses a shot in the air, then recovers.
// Vault carries a player over cover up to about 1.1 m in about half a second with the blaster down.
const down = (code) => key('keydown', code);

const up = (code) => key('keyup', code);

// a click the browser counts as the player's own, which element.click() is not
const trustedClick = async (selector) => {
  const { x, y } = await value(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await page.mouse.click(x, y);
};

const uploaded = () => value('[OTB.renderer.info.memory.geometries, OTB.renderer.info.memory.textures]');

// Takes the graphics away as a computer does. cameBack waits for the page that a reload, or the restored context, builds.
const loseGraphics = () => value(`window.before = true; window.graphics = OTB.renderer.getContext().getExtension('WEBGL_lose_context'); graphics.loseContext(); 0`);
const cameBack = () => until(`!window.before && ${ready}`);

export { FIELDS, POSES, TOUCHING, WATCHING, addArmAngles, addFingerGaps, addPosed, bindForwardToI, cameBack, click, down, focused, fresh,  key, loseGraphics, match, open, openField, play, press, ready, screen, shown, still, tagged, text, trustedClick, until, up, uploaded, value };
