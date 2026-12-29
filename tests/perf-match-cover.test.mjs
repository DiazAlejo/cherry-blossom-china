import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import * as NetShared from '../backend/shared/browser.ts';
import { MAPS, placements } from '../backend/shared/maps.ts';

const source = (path) => readFileSync(new URL(`../game/${path}`, import.meta.url), 'utf8');
const between = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));
const core = source('core.js'), field = source('world/field.js'), darts = source('blaster/darts.js');
const { bunkers, bunker, segClear, THIN } = runInNewContext(`
  const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;
  ${between(core, 'const TAU=', '\n')}
  ${source('world/covers.js')}
  const bunkers = [], kinds = new Map(Object.keys(BK).map(type => [type, { list: [], n: 0 }]));
  ${between(field, 'function bunker(', '// where each piece stands')}
  ${between(darts, 'const THIN=', '\n')}
  ${between(darts, 'const inWay=', 'const segS=')}
  ({ bunkers, bunker, segClear, THIN });
`, {
  NetShared,
  Col: class { multiplyScalar() {} },
  THREE: { Object3D: class { position = { set() {} }; rotation = {}; updateMatrixWorld() {} } },
  cBox() {}, cCirc() {},
});

// Reference from before sight bounds: the same segment-wide circle, then every interior sample of each candidate.
function unfiltered(a, b, step = THIN) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const n = Math.ceil(Math.hypot(dx, dy, dz) / step);
  const candidates = bunkers.filter((k) => {
    const t = Math.max(0, Math.min(1, ((k.x - a.x) * dx + (k.z - a.z) * dz) / (dx * dx + dz * dz + 1e-6)));
    const x = a.x + dx * t - k.x, z = a.z + dz * t - k.z;
    return x * x + z * z < k.rad * k.rad * 1.1;
  });
  for (let i = 1; i < n; i++) {
    const t = i / n, x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t;
    for (const k of candidates) {
      if (y > k.h + 0.05) continue;
      const ex = x - k.x, ez = z - k.z;
      if (k.inside(ex * k.c - ez * k.s, y, ex * k.s + ez * k.c)) return false;
    }
  }
  return true;
}

const add = ({ type, x, z, r }) => bunker(type, x, z, r);
function piece(type) {
  bunkers.length = 0;
  return add(placements(MAPS[0]).find((p) => p.type === type));
}
const point = (k, x, y, z) => ({ x: k.x + x * k.c + z * k.s, y, z: k.z - x * k.s + z * k.c });

function check(name, clear, a, b, step) {
  assert.equal(unfiltered(a, b, step), clear, `${name}: reference`);
  assert.equal(segClear(a, b, step), clear, name);
}

test('keeps the clear and blocked sides of rotated corners, slopes and thin cover', () => {
  const chest = piece('tansu');
  check('just inside the rotated chest corner', false, point(chest, 0.72999, 0.87, 0.53499), point(chest, 0.72999, 0.93, 0.53499));
  check('just outside the rotated chest corner', true, point(chest, 0.73001, 0.87, 0.53499), point(chest, 0.73001, 0.93, 0.53499));

  const mountain = piece('fuji');
  check('wide end of the sloped face', false, point(mountain, 0.58, 0.4, -0.5), point(mountain, 0.62, 0.4, -0.5), 0.01);
  check('air beside the same face higher up', true, point(mountain, 0.58, 1.45, -0.5), point(mountain, 0.62, 1.45, -0.5), 0.01);

  const screen = piece('byobu');
  const leaf = (offset, y = 0.55) => point(screen, -0.768 + Math.sin(0.6) * offset, y, Math.cos(0.6) * offset);
  check('through a 6 cm screen leaf', false, leaf(-1), leaf(1));
  check('over that leaf', true, leaf(-1, 1.11), leaf(1, 1.11));
  check('a short line with only its excluded endpoint in the leaf', true, leaf(-0.04), leaf(0.001));
  check('the same line with a 1 cm muzzle step finds an interior sample', false, leaf(-0.04), leaf(0.001), 0.01);

  const bell = piece('bell');
  check('the only interior sample hits the beam outside the candidate circle', false,
    point(bell, 1.55, 3.62, -0.68), point(bell, 1.14, 3.62, -0.68), 0.21);
});

test('skips shape checks on long lines while keeping the exact blocking sample', (t) => {
  const chest = piece('tansu'), inside = chest.inside;
  let trace;
  chest.inside = (...p) => {
    trace.push(p);
    return inside(...p);
  };
  const measured = (fn, a, b) => {
    trace = [];
    return { clear: fn(a, b), samples: trace };
  };
  for (const [name, z, clear] of [['clear along the chest', 0.58, true], ['blocked across the chest', 0, false]]) {
    const a = point(chest, -8, 0.9, z), b = point(chest, 8, 0.9, z);
    const old = measured(unfiltered, a, b), result = measured(segClear, a, b);
    assert.equal(old.clear, clear, name);
    assert.equal(result.clear, clear, name);
    if (!clear) assert.deepEqual(result.samples.at(-1), old.samples.at(-1), 'identical coordinates at first contact');
    assert.ok(result.samples.length < old.samples.length / 10, name);
    t.diagnostic(`${name}: ${old.samples.length} → ${result.samples.length} inside calls; clear=${result.clear}`);
  }
});

test('keeps cover without a static footprint on the live predicate', () => {
  bunkers.length = 0;
  let x = 3;
  bunkers.push({ get x() { return x; }, z: 0, c: 1, s: 0, h: 1, rad: 1,
    inside: (ex, y, ez) => Math.abs(ex) < 0.2 && Math.abs(ez) < 0.2 ? [0, 0, 1] : null });
  const a = { x: -1, y: 0.6, z: 0 }, b = { x: 1, y: 0.6, z: 0 };
  check('moving target off the line', true, a, b);
  x = 0;
  check('moving target on the line', false, a, b);
});

test('agrees with unfiltered sampling across all four shipped fields', (t) => {
  let seed = 507;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (const map of MAPS) {
    bunkers.length = 0;
    const cover = placements(map).map(add);
    const at = () => ({ x: (rng() * 2 - 1) * map.fx, y: 0.2 + 2 * rng(), z: (rng() * 2 - 1) * map.fz });
    let clear = 0, blocked = 0;
    for (let i = 0; i < 240; i++) {
      const a = at(), k = cover[i % cover.length];
      const b = i % 2 ? at() : point(k, rng() - 0.5, 0.2 + 2 * rng(), rng() - 0.5);
      const step = i % 8 ? THIN : 0.01;
      const expected = unfiltered(a, b, step);
      assert.equal(segClear(a, b, step), expected, `${map.id} line ${i + 1}`);
      if (expected) clear++; else blocked++;
    }
    assert.ok(clear && blocked, map.id);
    t.diagnostic(`${map.name}: ${clear} clear and ${blocked} blocked lines matched the reference`);
  }
});
