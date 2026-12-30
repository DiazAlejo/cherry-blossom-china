// Intent: the user's ask for a bell that is rung by climbing three steps, and the approved plan's answers: a bell at each
// start, holding F for about 4 s, a tag or letting go drops the climber, only the bell or time scores, and a cleared
// field has a countdown that ends in a cut scene of the climb.
// Run: node --test tests/bell.test.mjs. Needs npm ci in the root and Playwright's Chromium.
import { describe, test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';

let page, value, errors;

// The test stops the drawing loop and advances the game itself, so the computer's speed does not change what happens.
const play = (seconds) => value(`for (let i = 0; i < ${Math.round(seconds * 60)}; i++) OTB.step(1 / 60, false)`);
const hold = (type) => value(`dispatchEvent(new KeyboardEvent('${type}', { code: 'KeyF' }))`);
const state = () => value(`(({ game }) => ({ phase: game.phase, score: game.score, climb: game.you.climb, tip: document.querySelector('#tip').textContent }))(OTB)`);
const goToTheirLadder = () => value(`Object.assign(OTB.me, OTB.ladderFoot(0))`);
const tag = (team) => value(`for (const c of OTB.game.chars) if (c.team === ${team}) OTB.game.hitChar(c, { by: OTB.game.chars[${team ? 0 : 3}], from: { x: c.x, z: c.z } })`);

function useMatchPage({ draws }) {
  before(async () => {
    page = await openPage('index.html', { draws });
    ({ value, errors } = page);
  });
  after(() => page.close());
  // A live match in which the bots stand still, so the test alone decides who does what.
  beforeEach(async () => {
    errors.length = 0;
    await page.open(undefined, { drawLoad: draws });
    await page.until(`!!window.OTB && !document.querySelector('#play').disabled`);
    await value(`OTB.hold(true); OTB.brain.tick = () => {}; document.querySelector('#play').click()`);
    await play(6);
    assert.equal((await state()).phase, 'live');
  });
}

describe('Bell rules without drawing', () => {
  useMatchPage({ draws: false });

  test('holding F for four seconds at their ladder rings the bell and scores', async () => {
    await goToTheirLadder();
    await play(0.1);
    assert.equal((await state()).tip, 'Hold F to climb to the bell');
    await hold('keydown');
    await play(3.8);
    assert.deepEqual((await state()).score, [0, 0]);
    await play(0.4);
    const rung = await state();
    assert.deepEqual([rung.phase, rung.score], ['won', [1, 0]]);
    assert.equal(await value(`document.querySelector('#big span').textContent`), 'You rang the bell');
    assert.deepEqual(errors, []);
  });

  test('letting go drops the climber and the next climb starts over', async () => {
    await goToTheirLadder();
    await hold('keydown');
    await play(3);
    await hold('keyup');
    await play(1);
    assert.equal((await state()).climb, null);
    assert.equal(await value('OTB.game.you.y'), 0);
    await hold('keydown');
    await play(3);
    assert.deepEqual((await state()).score, [0, 0]);
    await play(1.2);
    assert.deepEqual((await state()).score, [1, 0]);
  });

  test('time running out ends a climb without the bell', async () => {
    await goToTheirLadder();
    await value('OTB.game.clock = 2');
    await hold('keydown');
    await play(3);
    const after = await state();
    assert.deepEqual([after.phase, after.climb, after.score], ['won', null, [0, 0]]);
  });

  test('a tag drops the climber', async () => {
    await goToTheirLadder();
    await hold('keydown');
    await play(2);
    await value(`OTB.game.hitChar(OTB.game.you, { by: OTB.game.chars[3], from: { x: 0, z: 0 } })`);
    await play(3);
    const after = await state();
    assert.deepEqual([after.climb, after.score, after.phase], [null, [0, 0], 'live']);
  });

  test('your own bell cannot be climbed', async () => {
    await value(`Object.assign(OTB.me, OTB.ladderFoot(1))`);
    await hold('keydown');
    await play(5);
    const after = await state();
    assert.deepEqual([after.climb, after.score], [null, [0, 0]]);
  });

  test('a cleared field gives no point until the countdown ends in a cut scene of the climb', async () => {
    await tag(1);
    await play(0.1);
    let now = await state();
    assert.deepEqual([now.phase, now.score, now.tip], ['live', [0, 0], 'Ring the Herons bell  20 s']);
    await play(19.5);
    assert.equal((await state()).phase, 'live');
    await play(1);
    now = await state();
    assert.deepEqual([now.phase, now.score], ['scene', [0, 0]]);
    assert.notEqual(now.climb, null);
    await play(6);
    now = await state();
    assert.deepEqual([now.phase, now.score], ['won', [1, 0]]);
    await play(5);
    assert.equal((await state()).phase, 'count');
  });

  test('the side that was cleared out sees the other side ring it in', async () => {
    await tag(0);
    await play(3);
    assert.equal((await state()).tip.split(' · ').at(-1), 'Your side is out  18 s');
    await play(23.5);
    assert.deepEqual((await state()).score, [0, 1]);
    assert.deepEqual(errors, []);
  });

  test('ringing before the countdown ends scores at once', async () => {
    await tag(1);
    await goToTheirLadder();
    await hold('keydown');
    await play(4.2);
    const after = await state();
    assert.deepEqual([after.phase, after.score], ['won', [1, 0]]);
  });

  test('both sides out together gives no point', async () => {
    await value(`for (const c of OTB.game.chars) OTB.game.hitChar(c, { by: OTB.game.chars[c.team ? 0 : 3], from: { x: c.x, z: c.z } })`);
    await play(0.1);
    const after = await state();
    assert.deepEqual([after.phase, after.score], ['won', [0, 0]]);
  });

  const resultScreen = () => value(`[OTB.game.phase, OTB.app.screen, document.querySelector('#verdict').textContent]`);

  test('winning the match by your own ring ends on the result screen', async () => {
    await value('OTB.game.score[0] = 3');
    await goToTheirLadder();
    await hold('keydown');
    await play(7);
    assert.deepEqual(await resultScreen(), ['over', 'result', 'Victory']);
  });

  test('winning the match by the cut scene ends on the result screen', async () => {
    await value('OTB.game.score[0] = 3');
    await tag(1);
    // the cut scene rings at about 24 s; only the short wait after a match point opens the screen by 27 s
    await play(27);
    assert.deepEqual(await resultScreen(), ['over', 'result', 'Victory']);
  });

  test('a teammate who is climbing when the countdown ends is the one the cut scene shows', async () => {
    await tag(1);
    await play(18);
    await value(`const b = OTB.game.chars[1]; Object.assign(b, OTB.ladderFoot(0)); OTB.game.climb(b)`);
    await play(2.5);
    assert.equal((await state()).phase, 'scene');
    assert.deepEqual(await value('OTB.game.chars.map((c) => c.climb != null)'), [false, true, false, false, false, false]);
  });
});

describe('Bell drawing and poses', () => {
  useMatchPage({ draws: true });

  // Intent: the user's ask that the hands grip the ladder and the bell rope with the finger joints that grip the blaster.
  // Each line is a point of what is held and the way it runs, in the climber's own space: x to the side, y up, -z ahead.
  const HELD = {
    rail: { L: [[-0.294, 1.24, -0.58], [0.08, 1, -0.32]], R: [[0.294, 1.24, -0.58], [-0.08, 1, -0.32]] },
    'top rung': { L: [[0, 1.5, -0.65], [1, 0, 0]], R: [[0, 1.5, -0.65], [1, 0, 0]] },
    // the left hand stays on the ladder's top while the right one rings
    rope: { L: [[0, 1.5, -0.65], [1, 0, 0]], R: [[0, 2.43, -0.62], [0, 1, 0]] },
  };
  // how far the middle joint of each of the four fingers is from that line
  const fingersFrom = (side, [point, along]) => value(`[1, 4, 7, 10].map((i) => {
    const you = OTB.game.you, v = you.root.worldToLocal(you.fingers.${side}[i].getWorldPosition(new OTB.THREE.Vector3()));
    const axis = new OTB.THREE.Vector3(${along}).normalize(), off = v.sub(new OTB.THREE.Vector3(${point}));
    return off.addScaledVector(axis, -off.dot(axis)).length();
  })`);

  test('the fingers of both hands close round the rail and the top rung, and then the right hand round the bell rope', async () => {
    await goToTheirLadder();
    await hold('keydown');
    let at = 0;
    for (const [what, time] of [['rail', 0.6], ['top rung', 1.9], ['rope', 3.85]]) {
      await play(time - at);
      at = time;
      for (const side of ['L', 'R']) {
        const far = await fingersFrom(side, HELD[what][side]);
        assert.ok(far.every((d) => d < 0.09), `${side} hand off the ${what}: ${far.map((d) => d.toFixed(2))}`);
      }
    }
  });

  // Intent: the user's words about a match clip, "the bell animation hands are not following the bell and and not real physics":
  // the ringing hand stays closed on the rope as the rope is drawn, and pulls set the bell swinging the same at any picture rate.
  for (const rate of [30, 60, 120]) test(`at ${rate} pictures a second the ringing hand stays on the moving rope and the bell swings, strikes and settles`, async () => {
    await goToTheirLadder();
    await hold('keydown');
    await play(3.95);
    const seen = await value(`(() => { const { game: { you }, BELLS, THREE } = OTB, V = THREE.Vector3, bell = BELLS.find((b) => b.team === 0), m = new THREE.Matrix4(), strikes = [];
      const real = bell.swing.step; bell.swing.step = function (...a) { const hit = real.apply(this, a); if (hit > 0) strikes.push(hit); return hit; };
      let off = 0, most = 0, late = 0; const drawn = [], line = new THREE.Line3(), near = new V();
      for (let i = 1; i <= 12 * ${rate}; i++) { if (i === 3 * ${rate}) game.phase = 'idle';
        OTB.step(1 / ${rate}, false);
        const lean = 2 * Math.acos(Math.min(1, Math.abs(bell.bell.quaternion.dot(bell.turn)))) * 180 / Math.PI; most = Math.max(most, lean); if (i > 11 * ${rate}) late = Math.max(late, lean);
        if (i > 1.25 * ${rate}) continue;
        you.root.updateMatrixWorld(true);
        const rope = Array.from({ length: bell.rope.count }, (_, k) => { bell.rope.getMatrixAt(k, m); return new V().setFromMatrixPosition(m).applyMatrix4(bell.rope.matrixWorld); });
        drawn.push(rope[8]);
        for (const f of [1, 4, 7, 10]) { const p = you.fingers.R[f].getWorldPosition(new V()); let best = 9;
          for (let k = 1; k < rope.length; k++) { line.set(rope[k - 1], rope[k]).closestPointToPoint(p, true, near); best = Math.min(best, near.distanceTo(p)); } off = Math.max(off, best); } }
      const drew = Math.max(...drawn.map((p) => p.distanceTo(drawn[0])));
      return { off, most, late, drew, strikes: strikes.length }; })()`);
    assert.ok(seen.drew > 0.15, `the rope moved ${seen.drew.toFixed(2)} m`);
    assert.ok(seen.off < 0.09, `a finger was ${seen.off.toFixed(3)} m from the rope`);
    assert.ok(seen.most > 20 && seen.most < 28, `the bell swung ${seen.most.toFixed(1)} degrees`);
    assert.ok(seen.strikes >= 4 && seen.strikes <= 6, `${seen.strikes} strikes`);
    assert.ok(seen.late < 6, `still ${seen.late.toFixed(1)} degrees 12 s after the first pull`);
  });

  // Intent: the same ask for the grip: hands on the ladder hold it, and do not wait in the air on their way to its top.
  test('both hands stay on the rails between the first two steps', async () => {
    await goToTheirLadder();
    await hold('keydown');
    // how far out each wrist is and how its hand is turned, in the climber's own space
    const wrists = () => value('[5, 8].map((b) => ({ x: OTB.game.you.bones[b].position.x, turn: OTB.game.you.bones[b].quaternion.toArray() }))');
    await play(0.6);
    const before = await wrists();
    await play(0.5);
    (await wrists()).forEach(({ x, turn }, i) => {
      const same = Math.abs(turn.reduce((sum, v, k) => sum + v * before[i].turn[k], 0));
      assert.ok(Math.abs(x - before[i].x) < 0.02 && same > 0.999, `${'LR'[i]} hand left its rail: ${(x - before[i].x).toFixed(3)} m sideways, turned to ${same.toFixed(3)}`);
    });
  });

  // Intent: the user's words "i should see the full body connecte no matter what": their own body shows in first person,
  // with each arm joined from the shoulder down, not only hands and forearms.
  const ownBones = () => value(`(() => { const own = OTB.game.you.own, bone = own.geometry.attributes.skinIndex, I = own.geometry.index;
    return own.visible ? [...new Set(Array.from({ length: I.count }, (_, i) => bone.getX(I.getX(i))))] : []; })()`);
  // Runs in the page. Draws only the kept meshes on a flat backdrop, then looks for the backdrop across the middle of each
  // elbow, 5 cm towards the shoulder and 5 cm towards the wrist. It looks at the picture because the game drops a plain
  // mesh's points from memory once they are on the graphics card. An arm is its shoulder, elbow and wrist in the world.
  const holesIn = (scene, camera, kept, arms) => {
    const { THREE, renderer } = OTB, V = THREE.Vector3;
    const hidden = [], was = scene.background;
    scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !kept.includes(o) && o.visible) { o.visible = false; hidden.push(o); } });
    scene.background = new THREE.Color(0xff00ff); renderer.setRenderTarget(null); renderer.render(scene, camera);
    const from = renderer.domElement, canvas = document.createElement('canvas'); canvas.width = from.width; canvas.height = from.height;
    const draw = canvas.getContext('2d', { willReadFrequently: true }); draw.drawImage(from, 0, 0);
    scene.background = was; for (const o of hidden) o.visible = true;
    const eye = camera.getWorldPosition(new V());
    let seen = 0, holes = 0;
    for (const [shoulder, elbow, wrist] of arms) {
      for (const end of [shoulder, wrist]) {
        const along = new V().copy(end).sub(elbow).normalize(), across = new V().copy(elbow).sub(eye).cross(along).normalize();
        for (let t = 0; t <= 0.05; t += 0.002) for (let side = -0.035; side <= 0.0351; side += 0.0035) {
          const p = new V().copy(elbow).addScaledVector(along, t).addScaledVector(across, side).project(camera);
          if (Math.abs(p.x) >= 1 || Math.abs(p.y) >= 1 || p.z >= 1) continue;
          const [r, g, bl] = draw.getImageData((p.x + 1) / 2 * canvas.width, (1 - p.y) / 2 * canvas.height, 1, 1).data;
          seen++; if (r > 200 && g < 60 && bl > 200) holes++;
        }
      }
    }
    return { seen, holes };
  };
  // The elbow of one arm drawn with the blaster, seen square to the bend from half a metre, where neither half hides the other.
  const blasterElbow = (side) => value(`(() => { const { THREE, hands: { ${side}: { upper, arm } } } = OTB, V = THREE.Vector3, { foreArm${side}: from, hand${side}: to } = MODELS.figure.bind;
    OTB.step(0);
    for (const mesh of [upper, arm]) mesh.updateWorldMatrix(true, false);
    const shoulder = new V().setFromMatrixPosition(upper.matrixWorld), wrist = new V().setFromMatrixPosition(arm.matrixWorld);
    const elbow = new V(0, new V(...from).distanceTo(new V(...to)), 0).applyMatrix4(arm.matrixWorld);
    const camera = new THREE.OrthographicCamera(-0.16, 0.16, 0.09, -0.09, 0.01, 1);
    camera.position.copy(shoulder).sub(elbow).cross(new V().copy(wrist).sub(elbow)).setLength(0.5).add(elbow); camera.lookAt(elbow); camera.updateMatrixWorld();
    return (${holesIn})(arm.parent, camera, [upper, arm], [[shoulder, elbow, wrist]]); })()`);
  const has = (bones, wanted) => wanted.filter((b) => bones.includes(b));

  test('in first person you see your own torso, legs and feet, and whole arms on the blaster and the ladder', async () => {
    await value('OTB.me.pitch = -1.2');
    await play(0.5);
    // body bones: 1 chest, 2 head, 3 and 6 upper arms, 4 and 7 forearms, 11 and 14 feet
    assert.deepEqual(has(await ownBones(), [1, 2, 11, 14]), [1, 11, 14]);
    // kept out of the park's water reflection like every other player, where it would show without a head
    assert.equal(await value('OTB.game.you.own.layers.mask'), await value('OTB.game.chars[1].full.layers.mask'));
    for (const side of ['L', 'R']) {
      const { seen, holes } = await blasterElbow(side);
      assert.ok(seen > 500 && holes === 0, `${side} arm on the blaster: backdrop at ${holes} of ${seen} points of its elbow`);
    }
    await goToTheirLadder();
    await hold('keydown');
    await play(1);
    assert.deepEqual(has(await ownBones(), [1, 2, 3, 4, 6, 7, 11, 14]), [1, 3, 4, 6, 7, 11, 14]);
  });

  // Intent: a bug in this change. On the ladder the inside of your own collar was drawn across the middle of the view.
  test('your own collar does not cover the view while you climb', async () => {
    await goToTheirLadder();
    await value('OTB.me.pitch = 0.05');
    await hold('keydown');
    let at = 0;
    for (const time of [0.6, 1.9, 3.85]) {
      await play(time - at);
      at = time;
      // the picture's lower middle, which the arms and the rest of the body leave open, with your own body drawn and without
      const covered = await value(`(() => { const { you } = OTB.game, small = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const look = (shown) => { you.own.visible = shown; OTB.step(0); const from = OTB.renderer.domElement, w = from.width, h = from.height;
          small.drawImage(from, w * 0.43, h * 0.6, w * 0.14, h * 0.35, 0, 0, 100, 100); return small.getImageData(0, 0, 100, 100).data; };
        const without = look(false), drawn = look(true);
        return drawn.filter((v, i) => i % 4 === 0 && Math.abs(v - without[i]) > 24).length / 10000; })()`);
      assert.ok(covered < 0.02, `own body across ${(covered * 100).toFixed(0)}% of the lower middle ${time} s up the ladder`);
    }
  });

  // Intent: the user's words about the ring, "why is the character reaching back ... the arms go back that dose not look normal":
  // the bell is in front of and above the climber, and no arm goes behind the head.
  // Distances are along the way the climber faces, so more is further in front.
  const arms = () => value(`(() => { const { you } = OTB.game, ahead = (p) => -(p.x - you.x) * Math.sin(you.yaw) - (p.z - you.z) * Math.cos(you.yaw), head = you.J[2];
    return { head: ahead(head), top: you.hd2.y, sides: [3, 6].map((b) => ({ shoulder: [you.J[b].y, ahead(you.J[b])], elbow: [you.J[b + 1].y, ahead(you.J[b + 1])], hand: [you.J[b + 2].y, ahead(you.J[b + 2])] })) }; })()`);
  const behind = ({ head, sides }) => sides.flatMap(({ shoulder, elbow, hand }, side) => [['elbow', elbow], ['hand', hand]]
    .filter(([, [y, front]]) => y > shoulder[0] && (front < shoulder[1] || front < head)).map(([joint]) => `${'LR'[side]} ${joint}`));

  test('no arm goes behind the head on the ladder, at the bell or cheering', async () => {
    await goToTheirLadder();
    await hold('keydown');
    for (let tenth = 1; tenth <= 60; tenth++) {
      await play(0.1);
      assert.deepEqual(behind(await arms()), [], `${tenth / 10} s after the climb began`);
      if (tenth === 39) {
        const { top, sides: [left, right] } = await arms();
        // one hand is up at the bell, in front of its shoulder, and the other stays low on the ladder
        assert.ok(right.hand[0] > top - 0.1 && right.elbow[1] > right.shoulder[1] && right.hand[1] > right.shoulder[1] + 0.1, `ringing arm: shoulder ${right.shoulder}, elbow ${right.elbow}, hand ${right.hand}`);
        assert.ok(left.hand[0] < left.shoulder[0], `other hand at ${left.hand}`);
      }
    }
  });

  // Intent: the user's words "i should see the full body connecte no matter what": no sky through an elbow in first person.
  const elbowHoles = () => value(`(() => { const { scene, cam, game: { you } } = OTB;
    OTB.step(0);
    return (${holesIn})(scene, cam, [you.own], [3, 6].map((b) => [you.J[b], you.J[b + 1], you.J[b + 2]])); })()`);

  test('no sky shows through either elbow while you ring and cheer', async () => {
    await goToTheirLadder();
    await value('OTB.me.pitch = 0.05');
    await hold('keydown');
    let at = 0, seen = 0;
    const found = [];
    for (const time of [3.3, 3.95, 4.2, 4.4, 5.6, 6]) {
      await play(time - at);
      at = time;
      const elbows = await elbowHoles();
      seen += elbows.seen;
      if (elbows.holes) found.push(`${elbows.holes} at ${time} s`);
    }
    assert.ok(seen > 500, `only ${seen} points of the elbows were in view`);
    assert.deepEqual(found, []);
  });

  // Intent: a bug in this change. Once the bell had been drawn, a dart hitting its ladder or frame crashed the game.
  test('a dart sticks to the bell ladder after the game has drawn it', async () => {
    await goToTheirLadder();
    await value(`for (let i = 0; i < 30; i++) OTB.step(1 / 60); 0`);
    await value(`(() => { const f = OTB.ladderFoot(0); window.shot = OTB.fireDart(new OTB.THREE.Vector3(f.x, 1.02, f.z), new OTB.THREE.Vector3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw)), 30, 0, OTB.game.you); })()`);
    await play(0.3);
    assert.deepEqual([await value('window.shot.st > 1'), errors], [true, []]);
  });
});
