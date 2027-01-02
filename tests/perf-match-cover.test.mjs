// Intent: a match's sight lines stay cheap and answer as the cover's shapes do. One exact ray through the shared
// colliders decides them; the sampled walk is left for cover that has no colliders.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import * as NetShared from '../backend/shared/browser.ts';
import { MAPS, placements } from '../backend/shared/maps.ts';
import { groundOf } from '../backend/shared/physics.ts';
import '../backend/tools/rapier.ts';

const source = (path) => readFileSync(new URL(`../game/${path}`, import.meta.url), 'utf8');
const between = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));
const core = source('core.js'), field = source('world/field.js'), darts = source('blaster/darts.js');
const { bunkers, bunker, segClear, THIN, cover } = runInNewContext(`
  const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;
  ${between(core, 'const TAU=', '\n')}
  ${source('world/covers.js')}
  const bunkers = [], kinds = new Map(Object.keys(BK).map(type => [type, { list: [], n: 0 }]));
  let matchCover = null;
  ${between(field, 'function bunker(', '// where each piece stands')}
  ${between(darts, 'const THIN=', '\n')}
  ${between(darts, 'const inWay=', 'const segS=')}
  ({ bunkers, bunker, segClear, THIN, cover: (ground) => { matchCover = ground; } });
`, {
  NetShared,
  Col: class { multiplyScalar() {} },
  THREE: { Object3D: class { position = { set() {} }; rotation = {}; updateMatrixWorld() {} } },
  cBox() {}, cCirc() {},
});

/** Whether the shapes the page holds take the point `d` metres along the line. */
function held(a, b, d) {
  const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), t = d / l;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
  return bunkers.some((k) => {
    const ex = x - k.x, ez = z - k.z;
    return ex * ex + ez * ez < k.rad * k.rad * 1.1 && y <= k.h + 0.05 && !!k.inside(ex * k.c - ez * k.s, y, ex * k.s + ez * k.c);
  });
}

// The reference: points 5 mm apart along the line, each tried against those shapes. The last 2 mm are what the far end
// lies on.
function sampled(a, b) {
  const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  for (let d = 0.001; d < l - 0.002; d += 0.005) if (held(a, b, d)) return false;
  return true;
}

const add = ({ type, x, z, r }) => bunker(type, x, z, r);
/** The page's pieces and the shared colliders of one layout. */
function layout(map) {
  bunkers.length = 0;
  const ground = groundOf(map);
  cover(ground);
  return { ground, list: placements(map).map(add) };
}
/** The first piece of a type, where the tournament field stands it, among the start flats and bells every layout has. */
function piece(type) {
  const p = placements(MAPS[0]).find((q) => q.type === type);
  const { ground, list } = layout({ ...MAPS[0], once: [[p.type, p.x, p.z, p.r]], half: [] });
  return { ground, k: list[0] };
}
const point = (k, x, y, z) => ({ x: k.x + x * k.c + z * k.s, y, z: k.z - x * k.s + z * k.c });

function check(name, clear, a, b, step) {
  assert.equal(sampled(a, b), clear, `${name}: reference`);
  assert.equal(segClear(a, b, step), clear, name);
}

test('keeps the clear and blocked sides of rotated corners, slopes and thin cover', () => {
  const { k: tent } = piece('tansu');
  check('just inside the rotated tent corner', false, point(tent, 0.72999, 0.87, 0.53499), point(tent, 0.72999, 0.93, 0.53499));
  check('just outside the rotated tent corner', true, point(tent, 0.73001, 0.87, 0.53499), point(tent, 0.73001, 0.93, 0.53499));

  const { k: pavilion } = piece('shrine');
  check('into the wide foot of the sloped roof', false, point(pavilion, 1.05, 1.55, 0), point(pavilion, 0.99, 1.55, 0));
  check('air beside the same roof higher up', true, point(pavilion, 1.05, 1.85, 0), point(pavilion, 0.99, 1.85, 0));

  const { k: screen } = piece('byobu');
  const leaf = (offset, y = 0.55) => point(screen, -0.768 + Math.sin(0.6) * offset, y, Math.cos(0.6) * offset);
  check('through a 6 cm screen leaf', false, leaf(-1), leaf(1));
  check('over that leaf', true, leaf(-1, 1.11), leaf(1, 1.11));
  check('a short line ending past the face of the leaf', false, leaf(-0.04), leaf(0.001));
  check('the same line with a 1 cm muzzle step', false, leaf(-0.04), leaf(0.001), 0.01);
  check('a line ending on the face of the leaf', true, leaf(-0.04), leaf(-0.031));

  const { k: bell } = piece('bell');
  check('across the beam outside the candidate circle', false,
    point(bell, 1.55, 3.62, -0.68), point(bell, 1.14, 3.62, -0.68), 0.21);
});

test('decides long lines without shape checks and meets a piece at its face', (t) => {
  const { ground, k: tent } = piece('tansu'), inside = tent.inside;
  let calls;
  tent.inside = (...p) => {
    calls++;
    return inside(...p);
  };
  const measured = (fn, a, b) => {
    calls = 0;
    return { clear: fn(a, b), calls };
  };
  for (const [name, z, clear] of [['clear along the tent', 0.58, true], ['blocked across the tent', 0, false]]) {
    const a = point(tent, -8, 0.9, z), b = point(tent, 8, 0.9, z);
    const walked = measured(sampled, a, b), result = measured(segClear, a, b);
    assert.equal(walked.clear, clear, name);
    assert.equal(result.clear, clear, name);
    assert.equal(result.calls, 0, name);
    // the tent's near face is 0.73 m short of its middle, which is 8 m along the line
    if (!clear) assert.ok(Math.abs(ground.meets(a, b) * 16 - 7.27) < 1e-4, `${name}: met at ${ground.meets(a, b) * 16} m`);
    t.diagnostic(`${name}: ${walked.calls} → ${result.calls} inside calls; clear=${result.clear}`);
  }
});

test('keeps cover without colliders on the live predicate', () => {
  bunkers.length = 0;
  cover(null);
  let x = 3;
  bunkers.push({ get x() { return x; }, z: 0, c: 1, s: 0, h: 1, rad: 1,
    inside: (ex, y, ez) => Math.abs(ex) < 0.2 && Math.abs(ez) < 0.2 ? [0, 0, 1] : null });
  const a = { x: -1, y: 0.6, z: 0 }, b = { x: 1, y: 0.6, z: 0 };
  check('moving target off the line', true, a, b);
  x = 0;
  check('moving target on the line', false, a, b);
});

test('agrees with sampling its shapes across all four shipped fields', (t) => {
  let seed = 507;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (const map of MAPS) {
    const { ground, list } = layout(map);
    const at = () => ({ x: (rng() * 2 - 1) * map.fx, y: 0.2 + 2 * rng(), z: (rng() * 2 - 1) * map.fz });
    let clear = 0, blocked = 0;
    for (let i = 0; i < 240; i++) {
      const a = at(), k = list[i % list.length];
      const b = i % 2 ? at() : point(k, rng() - 0.5, 0.2 + 2 * rng(), rng() - 0.5);
      const step = i % 8 ? THIN : 0.01;
      const walked = sampled(a, b), answer = segClear(a, b, step);
      if (walked && !answer) {
        // a graze narrower than the samples is the ray's to find, and the shapes must hold the line where it met
        const met = ground.meets(a, b) * Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        assert.ok(Array.from({ length: 60 }, (_, n) => met + (n - 5) * 1e-5).some((d) => held(a, b, d)), `${map.id} line ${i + 1} met nothing at ${met} m`);
      } else assert.equal(answer, walked, `${map.id} line ${i + 1}`);
      if (answer) clear++; else blocked++;
    }
  assert.ok(clear && blocked, map.id);
    t.diagnostic(`${map.name}: ${clear} clear and ${blocked} blocked lines matched the reference`);
  }
});
