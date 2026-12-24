// Intent: the project's rule that where the server copies the game page's numbers, a test compares them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EYE } from '../server/combat.ts';
import { COVER, KINDS } from '../shared/cover.ts';
import { BLASTERS, DART, launch } from '../shared/darts.ts';

const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const between = (from: string, to: string) => {
  const start = page.indexOf(from), end = page.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `the page no longer has ${from}`);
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
  assert.deepEqual(BLASTERS, blasters.map(({ v, back, fwd, zero }: Record<string, number>) => ({ v, back, fwd, zero })));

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
