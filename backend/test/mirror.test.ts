// Intent: the project's rule that the numbers of play have one owner, backend/shared/config.ts, that the page and the
// server both read, and that where the page still copies the server's rules, a test compares them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fieldOf } from '../server/combat.ts';
import { BOT_CELL_METERS, offlineBotPaths } from '../shared/bots.ts';
import { BLASTERS, DART, MOVE, SWAP } from '../shared/config.ts';
import { coverOf, KINDS } from '../shared/cover.ts';
import * as NetShared from '../shared/browser.ts';
import { MAPS, placements } from '../shared/maps.ts';
import { bodyOf, emptyMove, EYE, matchBounds } from '../shared/movement.ts';
import { groundOf } from '../shared/physics.ts';
import '../tools/rapier.ts';
import { aimSpread, fly, launch, stepDart } from '../shared/darts.ts';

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
const math = { NetShared, PI, abs, atan2, cos, hypot, max, sin, mix, clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) };
/** The page's table of cover, which reads its sizes from the shared one, with its solids kept as plain boxes and circles. */
const pageCover = () => run(math, `const cBox=(x,z,hx,hz,y0,y1,turn=0)=>({x,z,hx,hz,c:cos(turn),s:sin(turn)});const cCirc=(x,z,r)=>({x,z,r});${between('const flats=', "'use strict';")}return BK`);
/** The half field the page builds when this one is picked on the title screen. */
const pageHalf = (id: string): [number, number] => {
  const lines = between('const ROOM_FIELD=', '// water level');
  return run({ NetShared, location: { hash: '' }, settings: { field: id } }, `${lines}\nreturn [FX,FZ]`);
};

/** The settings with every number a quarter larger: what the page shows from these it did not copy. */
const larger = <T>(value: T): T => (typeof value === 'number' ? value * 1.25
  : Array.isArray(value) ? value.map(larger)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, larger(inner)])) : value) as T;
const TUNED = { ...NetShared, MOVE: larger(MOVE), DART: larger(DART), BLASTERS: larger(BLASTERS), SWAP: larger(SWAP) };
/** The page's darts, as its own line builds them. */
const pageDart = (shared: Record<string, unknown>) => run({ NetShared: shared }, `${between('const AIR=', ' // the numbers are')}return {...DART,air:AIR.rho}`);

test('the page’s darts, blasters and moves follow the settings file', () => {
  const dart = pageDart(TUNED);
  for (const key of ['m', 'r', 'cd', 'g'] as const) assert.equal(dart[key], DART[key] * 1.25, key);

  const blasters = run({ NetShared: TUNED }, `${between('const BL=[', '// Blaster space')}return BL`);
  assert.equal(blasters.length, BLASTERS.length);
  BLASTERS.forEach((blaster, i) => {
    for (const [key, value] of Object.entries(blaster)) assert.equal(blasters[i][key], value * 1.25, `${key} of blaster ${i}`);
  });

  const moves = run({ NetShared: TUNED }, `${between('const {jump:JUMP', 'const ARENA=')}return {jump:JUMP,dive:DIVE,diveTime:DIVETIME,diveHop:DIVEHOP,vault:VAULT,vaultMax:VAULTMAX,recover:RECOVER,vaultClear:VAULTCLEAR}`);
  for (const [key, value] of Object.entries(moves)) assert.equal(value, MOVE[key as keyof typeof MOVE] * 1.25, key);

  const swapping = run({ audio: null, NetShared: TUNED }, `const gun={id:0,swapT:0,rel:0,${between('swap(i){', ' reload(){')}};gun.swap(1);return gun.swapT`);
  assert.equal(swapping, SWAP * 1.25);
});

// Intent: the planned offline movement cutover keeps the shared sprint-to-crouch slide, including its first step of drag.
test('the offline player starts its slide at the shared pace and duration', () => {
  const map = NetShared.mapOf('tournament');
  const me = { x: -14, z: 0, yaw: -PI / 2, pitch: 0, vx: MOVE.sprint, vz: 0 };
  const dt = 1 / 60;
  const movement = readFileSync(new URL('../../game/player/movement.js', import.meta.url), 'utf8');
  const { slide, velocity } = run({ ...math, min: Math.min, MAP: map, me, game: { phase: 'live' }, audio: null,
    matchCover: null, matchEye: null, held: () => false, BL: BLASTERS,
    damp: (a: number, b: number, k: number, h: number) => mix(a, b, 1 - Math.exp(-k * h)), dt },
  `${movement}\nconst gun={rel:0,swapT:0,${between('reloadReadyAt(', ' tick(dt,can)')}};
    stance.crouch(); advanceOfflineMove(dt,1,0,false,true,false); return { slide: stance.slide, velocity: me.vx };`);
  assert.ok(Math.abs(slide - (MOVE.slide - dt)) < 1e-6, 'the first shared step uses one tick of slide duration');
  assert.ok(Math.abs(velocity - MOVE.slideSpeed * Math.exp(-MOVE.slideDrag * dt)) < 1e-6, 'the first shared step boosts and then drags the slide');
});

test('the page lifts its sights and its eyes as the server does', () => {
  const lift = run({ NetShared, Math }, `const {solve}=NetShared; const gun={${between('lift:b=>', '\n')}}; return gun.lift;`);
  BLASTERS.forEach((blaster, i) => {
    const velocity = launch(i, 0, 0);
    assert.ok(Math.abs(velocity.y / -velocity.z - lift({ ...blaster })) < 1e-9, `lift of blaster ${i}`);
  });

  const eye = between('stance.eye(stance.vault', ',dt)').replace('stance.eye(', '');
  const { EYES } = NetShared;
  for (const [st, stance, slide, vx] of [['stand', 0, 0, 0], ['crouch', 1, 0, 0], ['crouch', 1, 0.5, 5], ['prone', 2, 0, 0], ['kneel', 3, 0, 0], ['kneel', 3, 0, 2.1]] as const) {
    const height = run({ EYES, stance: { st, slide, vault: 0 }, asked: vx > 0 }, `return ${eye}`);
    assert.equal(EYE[bodyOf({ ...emptyMove(), stance, slide, vx })], height, `eyes: ${st}, slide ${slide}, speed ${vx}`);
  }
});

test('aim spread is the spec’s, on the server and the page', () => {
  const spread = between('spread(){', ' refill(');
  const read = (ads: number, stance: string, speed: number, id: number, air = false) => run(
    { NetShared, hypot: Math.hypot, stance: { st: stance, air }, me: { vx: speed, vz: 0 } },
    `const gun={ads:${ads},id:${id},${spread}}; return gun.spread()`,
  );
  // 0.004 from the hip and 0.0025 scoped; a crouch or kneel takes 0.85 of it, prone 0.8; moving adds 0.0015, a jump 0.01; Midnight takes 0.6 of the total
  for (const [expected, ads, stance, speed, id, serverStance, air] of [
    [0.004, 0, 'stand', 0, 0, 0, false],
    [0.0025, 1, 'stand', 0, 0, 0, false],
    [0.0055, 0, 'stand', 3.9, 0, 0, false],
    [0.0034, 0, 'crouch', 0, 0, 1, false],
    [0.0034, 0, 'kneel', 0, 0, 3, false],
    [0.0032, 0, 'prone', 0, 0, 2, false],
    [0.014, 0, 'stand', 0, 0, 0, true],
    [0.0024, 0, 'stand', 0, 2, 0, false],
    [0.0033, 0, 'stand', 3.9, 2, 0, false],
  ] as const) {
    for (const spread of [aimSpread(id, ads, speed, serverStance, air), read(ads, stance, speed, id, air)]) {
      assert.ok(Math.abs(spread - expected) < 1e-9, `${stance} at ${speed} m/s with blaster ${id}: ${spread} is not ${expected}`);
    }
  }
});

test('the cover is the game page’s', () => {
  const kinds = Object.fromEntries(Object.entries<any>(pageCover()).map(([type, { h, rad, span, hit }]) => [type, { h, rad, ...(span && { span }), hit }]));
  assert.deepEqual(kinds, KINDS);

  for (const map of MAPS) {
    const placed: unknown[] = [];
    run({ NetShared, MAP: NetShared.mapOf(map.id), bunker: (type: string, x: number, z: number, r: number) => placed.push({ type, x, z, r }) },
      between('for(const{type,x,z,r}of', 'for(const K of kinds'));
    assert.deepEqual(placed, placements(map), map.id);
  }
});

test('the match walk is kept inside the game page’s field', () => {
  const [, margin] = /NX=FX\+([\d.]+),NZ=FZ\+\1,/.exec(page)!;
  for (const map of MAPS) {
    const bounds = matchBounds(map);
    assert.deepEqual([bounds.x, bounds.z], pageHalf(map.id).map((v) => Number((v + Number(margin) - 0.5).toFixed(2))), map.id);
  }
});

// Intent: bots plan their routes round the page's flat footprints and are then walked by the shared colliders. Where a
// route is free and the walk is not, a bot pushes against a piece for good.
test('wherever the bots’ route map is free, a player has room to stand', () => {
  const kinds = pageCover();
  const cell = BOT_CELL_METERS;
  for (const map of MAPS) {
    const columns = Math.ceil(2 * map.fx / cell);
    const bunkers = placements(map).map((place) => ({ solids: kinds[place.type].solid({ ...place, c: cos(place.r), s: sin(place.r) }) }));
    const ground = groundOf(map);
    const { free } = offlineBotPaths(map.fx, map.fz, bunkers, () => { throw new Error("Cell lookup must not walk a route"); });
    const stuck: string[] = [];
    let count = 0;
    for (let i = 0; i < columns; i++) for (let j = 0; j < Math.ceil(2 * map.fz / cell); j++) {
      const x = (i + .5 - columns / 2) * cell, z = -map.fz + (j + .5) * cell;
      if (!free({ x, z })) continue;
      count++;
      if (ground.topAt(x, z)) stuck.push(`${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
    assert.ok(count > 1000, `${map.id} must have playable routes`);
    assert.deepEqual(stuck, [], map.id);
  }
});

// Intent: the approved maps keep the spot 1.7 m in from each end clear, for the ladder there.
// An empty plan leaves only what stands at every end: the walls, and the bell with its ladder.
test('leaves 1.2 m clear round the spot 1.7 m in from each end of every field', () => {
  for (const map of MAPS) {
    const ends = groundOf({ ...map, once: [], half: [] }), all = groundOf(map);
    for (const x of [-(map.fx - 1.7), map.fx - 1.7]) {
      for (let y = 0.1; y < 1.75; y += 0.1) {
        for (let degrees = 0; degrees < 360; degrees += 3) {
          const from = { x, y, z: 0 }, to = { x: x + 1.2 * cos((degrees * PI) / 180), y, z: 1.2 * sin((degrees * PI) / 180) };
          assert.equal(all.meets(from, to), ends.meets(from, to), `${map.id}: a piece stands toward ${degrees} degrees, ${y.toFixed(1)} m up, from the spot at ${x}`);
        }
      }
    }
  }
});

// Intent: offline darts fly as the server's do, so the page's park wind, blowing here, must not push them.
test('the field’s limits and a dart’s flight are the game page’s', () => {
  const [, margin] = /NX=FX\+([\d.]+),NZ=FZ\+\1,/.exec(page)!;
  for (const map of MAPS) {
    const field = fieldOf(map);
    assert.deepEqual([field.x, field.z].map((v) => v.toFixed(3)), pageHalf(map.id).map((v) => (v + Number(margin)).toFixed(3)), map.id);
  }

  const theirs = pageDart(NetShared);
  const dartForces = run({ ...math, min: Math.min, DART: theirs, mood: { wind: { x: 0.6, z: -0.4 } } },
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
  const inShape = run({ ...math, norm3 }, `${between('function inShape(p,x,y,z){', 'const flats=')}return inShape`);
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
