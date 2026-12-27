// Intent: the project's rule that where the server copies the game page's numbers, a test compares them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EYE, fieldOf, LEAN } from '../server/combat.ts';
import { MOVE } from '../shared/config.ts';
import { coverOf, KINDS } from '../shared/cover.ts';
import * as NetShared from '../shared/browser.ts';
import { MAPS, placements } from '../shared/maps.ts';
import { matchBounds, vaultAhead, walkOf } from '../shared/solids.ts';
import { aimSpread, BLASTERS, DART, fly, launch, stepDart, SWAP } from '../shared/darts.ts';

// The game files that hold the copied numbers and rules.
const page = ['world/ground', 'world/covers', 'world/field', 'blaster/darts', 'blaster/blasters', 'blaster/gun', 'player/movement', 'match/draw']
  .map((name) => readFileSync(new URL(`../../game/${name}.js`, import.meta.url), 'utf8'))
  .join('\n');
const between = (from: string, to: string) => {
  const start = page.indexOf(from), end = page.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `the game no longer has ${from}`);
  return page.slice(start, end);
};
const run = (names: Record<string, unknown>, body: string) => new Function(...Object.keys(names), body)(...Object.values(names));
const { PI, abs, atan2, cos, hypot, max, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const math = { PI, abs, atan2, cos, hypot, max, sin, mix, clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) };
/** The half field the page builds when this one is picked on the title screen. */
const pageHalf = (id: string): [number, number] => {
  const lines = between('const ROOM_FIELD=', '// water level');
  return run({ NetShared, location: { hash: '' }, settings: { field: id } }, `${lines}\nreturn [FX,FZ]`);
};

test('the darts, blasters, sight lift and eye heights are the game page’s', () => {
  const AIR = run(math, `return ${between('const AIR=', ',DART={').slice('const AIR='.length)}`);
  const theirs = run(math, `return ${between('DART={', '; // darts fall').slice('DART='.length)}`);
  assert.deepEqual(DART, { m: theirs.m, r: theirs.r, cd: theirs.cd, g: theirs.g });
  const blasters = run(math, `${between('const BL=[', '// Blaster space')}return BL`);
  assert.deepEqual(
    BLASTERS,
    blasters.map(({ v, back, fwd, zero, stab, reload, mags }: Record<string, number>) => ({ v, back, fwd, zero, stab, reload, mags })),
  );

  const solve = run({ ...math, DART: { ...theirs, k: 0.5 * AIR.rho * theirs.cd * PI * theirs.r ** 2 / theirs.m } }, `${between('function solve(r,dy,v0)', '\n')}; return solve`);
  BLASTERS.forEach((blaster, i) => {
    const velocity = launch(i, 0, 0);
    assert.ok(Math.abs(velocity.y / -velocity.z - Math.tan(solve(blaster.zero, 0, blaster.v)[0])) < 1e-9, `lift of blaster ${i}`);
  });

  const [, stand, crouch, prone] = /stance\.st==='stand'\?([\d.]+):.*?\?\.8:([\d.]+)\).*?:(\.\d+),10,dt\)/.exec(page)!;
  assert.deepEqual(EYE, [stand, crouch, prone].map(Number));
});

// Intent: the technical audit's part "make server shots fair": a change of blaster and a lean are the offline game's.
test('a change of blaster takes as long, and a lean carries the eye as far, as on the game page', () => {
  const [, seconds] = /swap\(i\)\{.*?this\.swapT=([\d.]+);/.exec(page)!;
  const [, half] = /this\.swapT<([\d.]+)&&!this\.swapped/.exec(page)!;
  assert.deepEqual([SWAP, SWAP / 2], [Number(seconds), Number(half)]);
  const [, side] = /L=stance\.lean\*([\d.]+);/.exec(page)!;
  const [, drop] = /-abs\(stance\.lean\)\*([\d.]+)/.exec(page)!;
  assert.deepEqual(LEAN, { side: Number(side), drop: Number(drop) });
});

test('aim spread on the server is the game page’s', () => {
  const spread = /spread\(\)\{([^}]+)\}/.exec(page)![1];
  const read = (ads: number, stance: string, speed: number, id: number, air = false) => run(
    { mix, hypot: Math.hypot, stance: { st: stance, air }, me: { vx: speed, vz: 0 } },
    `const gun={ads:${ads},id:${id},spread(){${spread}}}; return gun.spread()`,
  );
  for (const [ads, stance, speed, id, serverStance, air] of [
    [0, 'stand', 0, 0, 0, false],
    [1, 'stand', 0, 0, 0, false],
    [0, 'stand', 3.9, 0, 0, false],
    [0, 'crouch', 0, 0, 1, false],
    [0, 'kneel', 0, 0, 3, false],
    [0, 'prone', 0, 0, 2, false],
    [0, 'stand', 0, 0, 0, true],
    [0, 'stand', 0, 2, 0, false],
    [0, 'stand', 3.9, 2, 0, false],
  ] as const) {
    assert.equal(aimSpread(id, ads, speed, serverStance, air), read(ads, stance, speed, id, air));
  }
});

test('the cover is the game page’s', () => {
  const shared = between('const DL=', 'const BK={');
  const pieces = between('const BK={', 'const cCircW');
  const kinds = Object.fromEntries([...pieces.matchAll(/^ (\w+):\{cls:'\w+',h:([\d.]+),rad:([\d.]+)(?:,span:(\[[^\]]+\]))?/gm)].map((found) => {
    const [, type, h, rad, span] = found;
    const hit = /hit:([\s\S]*?),\s*solid:/.exec(pieces.slice(found.index))![1];
    const shapes = run(math, `${shared}return ${hit}`);
    return [type, { h: Number(h), rad: Number(rad), ...(span && { span: JSON.parse(span) }), hit: shapes }];
  }));
  assert.deepEqual(KINDS, kinds);

  for (const map of MAPS) {
    const placed: unknown[] = [];
    run({ NetShared, MAP: NetShared.mapOf(map.id), bunker: (type: string, x: number, z: number, r: number) => placed.push({ type, x, z, r }) },
      between('for(const{type,x,z,r}of', 'for(const K of kinds'));
    assert.deepEqual(placed, placements(map), map.id);
  }
});

test('the match walk uses the game page’s pace, jump, slide, air, lean, dive, vault and field clamp', () => {
  const [, pace] = /const PACE=([\d.]+)/.exec(readFileSync(new URL('../../game/player/state.js', import.meta.url), 'utf8'))!;
  const [, jump] = /const JUMP=([\d.]+)/.exec(page)!;
  const [, slide] = /this\.slide=([\d.]+)/.exec(page)!;
  const [, slideSpeed] = /const k=([\d.]+)\/v/.exec(page)!;
  const [, slideDrag] = /exp\(-([\d.]+)\*dt\)/.exec(page)!;
  const [, air] = /stance\.air\?PACE\*([\d.]+)/.exec(page)!;
  const [, lean] = /held\('leanRight'\)-held\('leanLeft'\).*?,([\d.]+),dt\)/.exec(page)!;
  assert.equal(MOVE.pace, Number(pace));
  assert.equal(MOVE.jump, Number(jump));
  assert.equal(MOVE.slide, Number(slide));
  assert.equal(MOVE.slideSpeed, Number(slideSpeed));
  assert.equal(MOVE.slideDrag, Number(slideDrag));
  assert.equal(MOVE.air, Number(air));
  assert.equal(MOVE.lean, Number(lean));
  const [, dive, diveTime, diveHop, vault, vaultMax, recover, vaultClear] = /const DIVE=([\d.]+),DIVETIME=([\d.]+),DIVEHOP=([\d.]+),VAULT=([\d.]+),VAULTMAX=([\d.]+),RECOVER=([\d.]+),VAULTCLEAR=([\d.]+)/.exec(page)!;
  assert.equal(MOVE.dive, Number(dive));
  assert.equal(MOVE.diveTime, Number(diveTime));
  assert.equal(MOVE.diveHop, Number(diveHop));
  assert.equal(MOVE.vault, Number(vault));
  assert.equal(MOVE.vaultMax, Number(vaultMax));
  assert.equal(MOVE.recover, Number(recover));
  assert.equal(MOVE.vaultClear, Number(vaultClear));
  const [, margin] = /NX=FX\+([\d.]+),NZ=FZ\+\1,/.exec(page)!;
  for (const map of MAPS) {
    const bounds = matchBounds(map);
    assert.deepEqual([bounds.x, bounds.z], pageHalf(map.id).map((v) => Number((v + Number(margin) - 0.5).toFixed(2))), map.id);
  }
});

test('the walk solids are the game page’s cover footprints at each placement', () => {
  const shared = between('const DL=', 'const BK={');
  const pieces = between('const BK={', 'const cCircW');
  const kinds = run(math, `${shared}const cBox=(x,z,hx,hz,y0,y1,turn=0)=>({x,z,hx,hz,c:cos(turn),s:sin(turn)});const cCirc=(x,z,r)=>({x,z,r});const cBoxW=(b,hx,hz,turn=0)=>({x:b.x,z:b.z,hx,hz,c:cos(b.r+turn),s:sin(b.r+turn)});const cCircW=(b,r)=>({x:b.x,z:b.z,r});const BK={${pieces.slice('const BK={'.length)};${/^const mountain=.*$/m.exec(page)![0]}\nreturn BK`);
  for (const map of MAPS) {
    const solids: { x: number; z: number; hx?: number; hz?: number; r?: number; c?: number; s?: number }[] = [];
    for (const place of placements(map)) {
      for (const solid of kinds[place.type].solid({ ...place, c: cos(place.r), s: sin(place.r) })) solids.push(solid);
    }
    const walk = walkOf(map);
    assert.equal(walk.length, solids.length, map.id);
    for (const [i, solid] of solids.entries()) {
      const ours = walk[i], piece = `${map.id} piece ${i}`;
      assert.ok(Math.abs(ours.x - solid.x) < 1e-9 && Math.abs(ours.z - solid.z) < 1e-9, `${piece} at ${ours.x}, ${ours.z} is not ${solid.x}, ${solid.z}`);
      if (solid.r !== undefined) {
        assert.ok('r' in ours && ours.r === solid.r, `${piece} is not circle ${solid.r}`);
      } else {
        assert.ok('hx' in ours && ours.hx === solid.hx && ours.hz === solid.hz, `${piece} is not box ${solid.hx} by ${solid.hz}`);
        assert.ok(Math.abs(ours.c - solid.c!) < 1e-9 && Math.abs(ours.s - solid.s!) < 1e-9, `${piece} turn ${ours.c}, ${ours.s} is not ${solid.c}, ${solid.s}`);
      }
    }
  }
});

// Intent: the approved maps keep the spot 1.7 m in from each end clear, for the ladder there.
// An empty plan leaves only what stands at every end: the walls, and the bell with its ladder.
test('leaves 1.2 m clear round the spot 1.7 m in from each end of every field', () => {
  for (const map of MAPS) {
    for (const x of [-(map.fx - 1.7), map.fx - 1.7]) {
      const ends = new Set(walkOf({ ...map, once: [], half: [] }).map((o) => JSON.stringify(o)));
      for (const o of walkOf(map).filter((solid) => !ends.has(JSON.stringify(solid)))) {
        const gap = 'r' in o ? hypot(x - o.x, o.z) - o.r
          : hypot(max(abs((x - o.x) * o.c - -o.z * o.s) - o.hx, 0), max(abs((x - o.x) * o.s + -o.z * o.c) - o.hz, 0));
        assert.ok(gap >= 1.2, `${map.id}: a piece at ${o.x}, ${o.z} is ${gap.toFixed(2)} m from the spot at ${x}`);
      }
    }
  }
});

test('vaulting low cover is the game page’s', () => {
  const shared = between('const DL=', 'const BK={');
  const pieces = between('const BK={', 'const cCircW');
  const kinds = run(math, `${shared}const cBox=(x,z,hx,hz,y0,y1,turn=0)=>({x,z,hx,hz,c:cos(turn),s:sin(turn)});const cCirc=(x,z,r)=>({x,z,r});const cBoxW=(b,hx,hz,turn=0)=>({x:b.x,z:b.z,hx,hz,c:cos(b.r+turn),s:sin(b.r+turn)});const cCircW=(b,r)=>({x:b.x,z:b.z,r});const BK={${pieces.slice('const BK={'.length)};${/^const mountain=.*$/m.exec(page)![0]}\nreturn BK`);
  let vaults = 0;
  for (const map of MAPS) {
    const bunkers = placements(map).map((place) => ({
      ...place,
      kind: { h: KINDS[place.type].h },
      solids: kinds[place.type].solid({ ...place, c: cos(place.r), s: sin(place.r) }),
    }));
    const theirs = run({ ...math, bunkers, VAULTMAX: MOVE.vaultMax }, `${between('function hitsSolid', 'const stance=')}; return vaultAhead`);
    for (const place of bunkers) {
      for (const [x, z, dx, dz] of [[place.x, place.z - 1.1, 0, 1], [place.x, place.z + 1.1, 0, -1], [place.x - 1.1, place.z, 1, 0], [place.x + 1.1, place.z, -1, 0]]) {
        const there = theirs(x, z, dx, dz), here = vaultAhead(walkOf(map), x, z, dx, dz);
        const spot = `${map.id} at ${x}, ${z} toward ${dx}, ${dz}`;
        assert.equal(there === null, here === null, spot);
        if (!there || !here) continue;
        vaults++;
        assert.ok(Math.abs(there.dist - here.dist) < 1e-9, `${spot}: ${there.dist} is not ${here.dist}`);
      }
    }
  }
  assert.ok(vaults > 0, 'no field has cover to vault');
});

test('the field’s limits and a dart’s flight are the game page’s', () => {
  const [, margin] = /NX=FX\+([\d.]+),NZ=FZ\+\1,/.exec(page)!;
  for (const map of MAPS) {
    const field = fieldOf(map);
    assert.deepEqual([field.x, field.z].map((v) => v.toFixed(3)), pageHalf(map.id).map((v) => (v + Number(margin)).toFixed(3)), map.id);
  }

  const theirs = run(math, `return ${between('DART={', '; // darts fall').slice('DART='.length)}`);
  const k = 0.5 * 1.225 * theirs.cd * PI * theirs.r ** 2 / theirs.m;
  const dartForces = run({ ...math, min: Math.min, DART: { ...theirs, k }, mood: { wind: { x: 0, z: 0 } } },
    `${between('function dartForces(d,h){', 'function bunkerHit')}return dartForces`);
  const h = 1 / 240;
  const position = { x: 0, y: 1.6, z: 0 }, velocity = { x: 30, y: 2, z: -20 };
  const at = { x: 0, y: 1.6, z: 0 };
  const game = { v: { ...velocity }, live: false, c: 0, a: 0, sp: 0, t: 0 };
  const ours = { ...position };
  const v = { ...velocity };
  for (let i = 0; i < 240; i++) {
    fly(ours, v, h);
    dartForces(game, h);
    at.x += game.v.x * h;
    at.y += game.v.y * h;
    at.z += game.v.z * h;
  }
  for (const axis of ['x', 'y', 'z'] as const) assert.ok(Math.abs(ours[axis] - at[axis]) < 1e-9, `${axis}: ${ours[axis]} is not ${at[axis]}`);

  const hooked = { x: 0, y: 1.6, z: 0 };
  const hookVel = { x: 30, y: 2, z: -20 };
  const live = { v: { ...hookVel }, c: 0.02, a: 0.5, sp: 3, t: 0, live: true };
  const there = { x: 0, y: 1.6, z: 0 };
  const hook = { c: 0.02, a: 0.5, sp: 3, t: 0, live: true };
  for (let i = 0; i < 240; i++) {
    live.t += h;
    dartForces(live, h);
    there.x += live.v.x * h;
    there.y += live.v.y * h;
    there.z += live.v.z * h;
    stepDart(hooked, hookVel, hook, h);
  }
  for (const axis of ['x', 'y', 'z'] as const) assert.ok(Math.abs(there[axis] - hooked[axis]) < 1e-9, `hook ${axis}`);
});

test('what counts as inside cover is what the game page counts', () => {
  const norm3 = run(math, `${between('const norm3=', '// hit shapes')}return norm3`);
  const inShape = run({ ...math, norm3 }, `${between('function inShape(p,x,y,z){', '// one long dragon')}return inShape`);
  const inside = between('inside:(x,y,z)=>{', ',c:cos(r)').slice('inside:'.length);
  for (const map of MAPS) {
    const inCover = coverOf(map);
    const bunkers = placements(map).map(({ type, x, z, r }) => ({
      x, z, ...KINDS[type], c: cos(r), s: sin(r), inside: run({ abs, inShape, P: KINDS[type] }, `return ${inside}`),
    }));
    // The game's own test of one point of a flight, asked about a flight of no length.
    const p = { x: 0, y: 0, z: 0 };
    const insideAt = run({ _pp: p, _sg: { x: 0, y: 0, z: 0 } }, `${between('function insideAt(b,t)', 'function outside')}return insideAt`);

    const differ: number[][] = [];
    let covered = 0;
    for (p.x = -map.fx; p.x <= map.fx; p.x += 0.17) {
      for (p.z = -map.fz; p.z <= map.fz; p.z += 0.17) {
        for (p.y = 0.05; p.y < 3; p.y += 0.17) {
          const there = bunkers.some((b) => insideAt(b, 0));
          if (there) covered++;
          if (there !== inCover(p.x, p.y, p.z)) differ.push([p.x, p.y, p.z]);
        }
      }
    }
    assert.ok(covered > 1000, `only ${covered} points were in cover, so the comparison says little`);
    assert.deepEqual(differ.slice(0, 5), [], map.id);
  }
});
