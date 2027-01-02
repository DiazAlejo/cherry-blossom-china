// Intent: the user's ask for "Rapier for physics and actual body movent", with its approved plan's conditions: the page
// and the server move a player to identical places, a vault goes by the real height of the cover, and online players do
// not walk through each other.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dragonRun, KINDS, coverOf } from '../shared/cover.ts';
import { MAPS, mapOf, placements } from '../shared/maps.ts';
import { BUTTON, emptyMove, matchBounds, step, type Input, type MoveState } from '../shared/movement.ts';
import { groundOf, vaultAhead } from '../shared/physics.ts';
import '../tools/rapier.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const input = (over: Partial<Input>): Input => ({ seq: 1, forward: 127, right: 0, yaw: 0, pitch: 0, buttons: 0, ...over });
const { PI, cos, hypot, sin } = Math;

test('the page, the Worker and these tests run one Rapier: the same version and the same compiled file', () => {
  const version = (path: string) => JSON.parse(read(path).toString()).dependencies['@dimforge/rapier3d'];
  assert.equal(version('../../package.json'), version('../package.json'));
  const inside = read('../node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs').toString();
  const compiled = read('../node_modules/@dimforge/rapier3d/rapier_wasm3d_bg.wasm').toString('base64');
  assert.ok(inside.includes(compiled), 'the -compat package carries another build');
});

test('no piece higher than 1.1 m is vaulted from any side, and lower ones are', () => {
  const vaulted = new Set<string>();
  for (const map of MAPS) {
    const bounds = matchBounds(map);
    for (const piece of placements(map)) {
      for (let turn = 0; turn < 24; turn++) {
        const dx = cos((turn * PI) / 12), dz = sin((turn * PI) / 12), x = piece.x - dx * 1.6, z = piece.z - dz * 1.6;
        const over = vaultAhead(bounds.ground, bounds, x, z, dx, dz);
        if (!over) continue;
        const crossed = placements(map).filter((p) => {
          const along = (p.x - x) * dx + (p.z - z) * dz;
          return along > 0 && along < over.dist && hypot(p.x - x - dx * along, p.z - z - dz * along) < 0.2;
        });
        for (const p of crossed) vaulted.add(p.type);
      }
    }
  }
  assert.deepEqual([...vaulted].filter((type) => KINDS[type].h > 1.1), []);
  assert.ok(vaulted.has('log') && vaulted.has('byobu'), `only ${[...vaulted]} were vaulted`);
});

// Intent: the answered cover plan: "the long dragon row stays 0.95 m and cannot be vaulted".
test('on every field the long row stops a walker and a line at 0.9 m, lets a line over at 1.0 m and is not vaulted', () => {
  for (const map of MAPS) {
    // the row as that layout places it, with nothing else standing
    const row = { ...map, once: map.once.filter(([type]) => type === 'dragon'), half: [] };
    assert.equal(row.once.length, 1, map.id);
    const field = matchBounds(row), [, x0, z0] = row.once[0];
    // three of the row's pieces that lie along x, each walked into from both sides
    for (const piece of dragonRun.filter((p) => [-6, 0, 6].includes(p.x))) {
      const x = x0 + piece.x, z = z0 + piece.z;
      for (const side of [1, -1]) {
        const from = { x, z: z + side * 1.2 }, where = `${map.id}, x ${x}, from side ${side}`;
        assert.equal(vaultAhead(field.ground, field, from.x, from.z, 0, -side), null, `${where}: vaulted`);
        let state: MoveState = { ...emptyMove(), ...from };
        for (let i = 0; i < 60; i++) state = step(state, input({ yaw: side > 0 ? 0 : PI }), 1 / 60, field);
        const short = side * (state.z - z);
        assert.ok(short > 0.3 && short < 0.45, `${where}: stopped ${short} m from the row's middle line`);
        const meets = (y: number) => field.ground.meets({ ...from, y }, { x, y, z: z - side * 1.2 });
        assert.ok(meets(0.9) < 1, `${where}: a line at 0.9 m passes`);
        assert.equal(meets(1), Infinity, `${where}: the row stands above 0.95 m`);
      }
    }
  }
});

test('a walker never ends a step inside cover, however they run, dive and vault about a field', () => {
  // few random walks go over low cover; this one does on the tournament field
  let seed = 3;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const map of MAPS) {
    const bounds = matchBounds(map), inside = coverOf(map);
    let state: MoveState = { ...emptyMove(), x: -(map.fx - 1.15), z: 3.4 }, walked = 0, vaults = 0, yaw = 0;
    for (let i = 0; i < 60 * 120; i++) {
      if (i % 40 === 0) yaw = random() * 2 * PI;
      const buttons = BUTTON.sprint | (random() < 0.02 ? BUTTON.jump : 0) | (random() < 0.004 ? BUTTON.prone : 0);
      const next = step(state, input({ yaw, buttons }), 1 / 60, bounds);
      walked += hypot(next.x - state.x, next.z - state.z);
      if (next.vault > 0 && !state.vault) vaults++;
      state = next;
      if (state.vault > 0) continue;
      for (let turn = 0; turn < 12; turn++) {
        const x = state.x + 0.28 * cos((turn * PI) / 6), z = state.z + 0.28 * sin((turn * PI) / 6);
        for (const y of [0.4, 0.8, 1.2, 1.4]) assert.ok(!inside(x, y, z), `${map.id}, step ${i}: at ${state.x}, ${state.z}`);
      }
    }
    assert.ok(walked > 200, `${map.id}: walked only ${walked} m`);
    if (map.id === 'tournament') assert.ok(vaults > 0, 'no vault was tried');
  }
});

test('a ray stops at cover where the dart rules say cover is, and nowhere else', () => {
  let seed = 11, met = 0;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const map of MAPS) {
    const ground = groundOf(map), inside = coverOf(map);
    for (let i = 0; i < 700; i++) {
      const place = () => ({ x: (random() * 2 - 1) * map.fx, y: 0.05 + random() * 2, z: (random() * 2 - 1) * map.fz });
      const from = place(), to = place(), length = hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      const at = (m: number, off = [0, 0, 0]) => inside(from.x + ((to.x - from.x) * m) / length + off[0], from.y + ((to.y - from.y) * m) / length + off[1], from.z + ((to.z - from.z) * m) / length + off[2]);
      if (at(0)) continue;
      const hit = Math.min(ground.meets(from, to), 1) * length;
      // The colliders are the very boxes and flat-sided roofs the rules name, so a ray stops within a step or two of this walk.
      let deep = 0;
      for (let m = 0; m < hit - 0.01; m += 0.01) deep = at(m) ? deep + 0.01 : 0;
      assert.ok(deep < 0.025, `${map.id}: ${deep.toFixed(2)} m of cover before the ray stopped at ${hit}`);
      if (hit === length) continue;
      met++;
      // Within 2 mm, since a ray can clip an edge that no point on it is inside of.
      const near = [-0.002, 0, 0.002];
      assert.ok(near.some((x) => near.some((y) => near.some((z) => at(hit, [x, y, z])))) || at(hit + 0.02), `${map.id}: stopped at ${hit} in the open`);
    }
  }
  assert.ok(met > 1000, `only ${met} rays met anything`);
});

test('a player walks round one who stands still, who is not moved', () => {
  const field = matchBounds(mapOf('tournament')), standing = { x: -10, z: 13 };
  const bounds = { ...field, others: () => [standing] };
  let state: MoveState = { ...emptyMove(), x: -13, z: 13.05 }, nearest = Infinity;
  for (let i = 0; i < 120; i++) {
    state = step(state, input({ yaw: -PI / 2, buttons: BUTTON.sprint }), 1 / 60, bounds);
    nearest = Math.min(nearest, hypot(state.x - standing.x, state.z - standing.z));
  }
  assert.ok(nearest > 0.59, `came within ${nearest} m`);
  assert.ok(state.x > -9, `was stopped at ${state.x}`);
  assert.deepEqual(standing, { x: -10, z: 13 });
});

test('two players who walk into each other both stop short, and one pressed against cover is not pushed into it', () => {
  const field = matchBounds(mapOf('tournament'));
  let a: MoveState = { ...emptyMove(), x: -12, z: 13 }, b: MoveState = { ...emptyMove(), x: -8, z: 13 };
  for (let i = 0; i < 180; i++) {
    a = step(a, input({ yaw: -PI / 2 }), 1 / 60, { ...field, others: () => [b] });
    b = step(b, input({ yaw: PI / 2 }), 1 / 60, { ...field, others: () => [a] });
  }
  assert.ok(hypot(a.x - b.x, a.z - b.z) > 0.59, `${hypot(a.x - b.x, a.z - b.z)} m apart`);
  // South of the chest at (14.6, 0), which reaches 0.73 m along z, with someone else at their back.
  let pressed: MoveState = { ...emptyMove(), x: 14.6, z: 1.06 };
  for (let i = 0; i < 60; i++) pressed = step(pressed, input({ forward: 0 }), 1 / 60, { ...field, others: () => [{ x: 14.6, z: 1.4 }] });
  assert.equal(field.ground.topAt(pressed.x, pressed.z), 0, `pushed into the chest at ${pressed.x}, ${pressed.z}`);
});
