// Intent: the project's rule that where the server copies the game page's numbers, a test compares them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EYE, FIELD } from '../server/combat.ts';
import { BOUNDS, MOVE } from '../shared/config.ts';
import { COVER, inCover, KINDS } from '../shared/cover.ts';
import { WALK } from '../shared/solids.ts';
import { BLASTERS, DART, fly, launch, stepDart } from '../shared/darts.ts';

// The game files that hold the copied numbers and rules.
const page = ['world/ground', 'world/covers', 'world/field', 'blaster/darts', 'blaster/blasters', 'player/movement']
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

  const placed: unknown[] = [];
  run({ ...math, FX: 22.86, TEAM: [{}, {}], bunker: (type: string, x: number, z: number, r: number) => placed.push({ type, x, z, r }) },
    between("bunker('planter'", 'for(const K of kinds'));
  assert.deepEqual(COVER, placed);
});

test('the match walk uses the game page’s pace, jump and field clamp', () => {
  const [, pace] = /const PACE=([\d.]+)/.exec(readFileSync(new URL('../../game/player/state.js', import.meta.url), 'utf8'))!;
  const [, jump] = /const JUMP=([\d.]+)/.exec(page)!;
  assert.equal(MOVE.pace, Number(pace));
  assert.equal(jump, '3.1');
  const [, fx, fz] = /FX=([\d.]+), FZ=([\d.]+)/.exec(page)!;
  const nx = Number(fx) + 2.2, nz = Number(fz) + 2.2;
  assert.deepEqual([BOUNDS.match.x, BOUNDS.match.z], [Number((nx - 0.5).toFixed(2)), Number((nz - 0.5).toFixed(2))]);
});

test('the walk solids are the game page’s cover footprints and field nets', () => {
  const shared = between('const DL=', 'const BK={');
  const pieces = between('const BK={', 'const cCircW');
  const solids: { hx?: number; hz?: number; r?: number; turn: number }[] = [];
  const kinds = run(math, `${shared}const cBox=(x,z,hx,hz,y0,y1,turn=0)=>({hx,hz,turn});const cBoxW=(b,hx,hz,turn=0)=>({hx,hz,turn});const cCircW=(b,r)=>({r,turn:0});const BK={${pieces.slice('const BK={'.length)};return BK`);
  for (const place of COVER) {
    const piece = kinds[place.type];
    for (const solid of piece.solid({ x: 0, z: 0, r: 0 })) solids.push(solid);
  }
  assert.equal(WALK.filter((s) => 'hx' in s && s.hx !== 0.1 && s.hz !== 0.1).length, solids.filter((s) => s.hx !== undefined).length);
  for (const solid of solids) {
    if (solid.r !== undefined) assert.ok(WALK.some((s) => 'r' in s && s.r === solid.r), `missing circle ${solid.r}`);
    else assert.ok(WALK.some((s) => 'hx' in s && s.hx === solid.hx && s.hz === solid.hz), `missing box ${solid.hx} by ${solid.hz}`);
  }
  const [, fx, fz] = /FX=([\d.]+), FZ=([\d.]+)/.exec(page)!;
  const nx = Number(fx) + 2.2, nz = Number(fz) + 2.2;
  assert.ok(WALK.some((s) => 'hx' in s && s.x === 0 && s.z === -nz && s.hx === nx && s.hz === 0.1), 'the north net');
  assert.ok(WALK.some((s) => 'r' in s && s.r === 0.12), 'a field post');
});

test('the field’s limits and a dart’s flight are the game page’s', () => {
  const [, fx, fz] = /FX=([\d.]+), FZ=([\d.]+)/.exec(page)!;
  const [, margin] = /NX=FX\+([\d.]+),NZ=FZ\+\1,/.exec(page)!;
  assert.deepEqual([FIELD.x, FIELD.z].map((v) => v.toFixed(3)), [fx, fz].map((v) => (Number(v) + Number(margin)).toFixed(3)));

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
  const bunkers = COVER.map(({ type, x, z, r }) => ({
    x, z, ...KINDS[type], c: cos(r), s: sin(r), inside: run({ abs, inShape, P: KINDS[type] }, `return ${inside}`),
  }));
  // The game's own test of one point of a flight, asked about a flight of no length.
  const p = { x: 0, y: 0, z: 0 };
  const insideAt = run({ _pp: p, _sg: { x: 0, y: 0, z: 0 } }, `${between('function insideAt(b,t)', 'function outside')}return insideAt`);

  const differ: number[][] = [];
  let covered = 0;
  for (p.x = -23; p.x <= 23; p.x += 0.17) {
    for (p.z = -18; p.z <= 18; p.z += 0.17) {
      for (p.y = 0.05; p.y < 3; p.y += 0.17) {
        const there = bunkers.some((b) => insideAt(b, 0));
        if (there) covered++;
        if (there !== inCover(p.x, p.y, p.z)) differ.push([p.x, p.y, p.z]);
      }
    }
  }
  assert.ok(covered > 1000, `only ${covered} points were in cover, so the comparison says little`);
  assert.deepEqual(differ.slice(0, 5), []);
});
