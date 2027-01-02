// Intent: the technical audit's approved part "make server shots fair". Its faults: changing blaster refilled it (223
// darts in 60 s), spread was the same in every match so a client could cancel it, a leaning player's dart began at the
// upright eye and met their own cover, and a leaning body was hit where it was not.
import assert from 'node:assert/strict';
import { createCipheriv } from 'node:crypto';
import { test } from 'node:test';
import { Combat, EYE } from '../server/combat.ts';
import { History } from '../server/history.ts';
import { LEAN, RATES } from '../shared/config.ts';
import { coverOf } from '../shared/cover.ts';
import { MAPS, placements } from '../shared/maps.ts';
import { emptyMove, matchBounds, type MoveState } from '../shared/movement.ts';
import { shotRng } from '../shared/rng.ts';
import '../tools/rapier.ts';
import { STEADY } from './steady-darts.ts';

const HZ = RATES.match.tickHz;
const stand = (x: number, z: number, more: Partial<MoveState> = {}): MoveState => ({ ...emptyMove(), x, z, ...more });
const shot = (blaster: number, tick: number, yaw = 0, pitch = 0) => ({ blaster, yaw, pitch, viewTick: tick, ads: 1 });

/** One shooter in the open whose darts go over everything. */
function shooter() {
  const combat = new Combat(HZ, MAPS[0]);
  const who = { slot: 0, team: 0, state: stand(-8, -5.75) };
  let tick = 0;
  return {
    combat,
    now: () => tick,
    fire: (blaster: number) => combat.fire(who, shot(blaster, tick, 0, 0.5), tick),
    wait: (seconds: number) => { for (const end = tick + Math.round(seconds * HZ); tick < end;) combat.step(++tick, []); },
  };
}

test('changing blaster never refills it: two blasters hold fifty darts between them, however often they change', () => {
  const gun = shooter();
  let fired = 0, inRow = 0, blaster = 0;
  for (let i = 0; i < 60 * HZ; i++) {
    if (gun.fire(blaster)) { fired++; inRow++; }
    if (inRow === 5) { blaster = 1 - blaster; inRow = 0; }
    gun.wait(1 / HZ);
  }
  assert.equal(fired, 50);
});

test('a change of blaster takes half a second, give or take the tenth allowed for held-up messages', () => {
  const gun = shooter();
  assert.equal(gun.fire(1), false, 'the first press only starts the change');
  gun.wait(0.35);
  assert.equal(gun.fire(1), false);
  gun.wait(0.15);
  assert.equal(gun.fire(1), true);
});

test('a blaster put away before its bolt closed closes it once back in hand', () => {
  const gun = shooter();
  assert.equal(gun.fire(2), false);
  gun.wait(0.5);
  assert.equal(gun.fire(2), true);
  assert.equal(gun.combat.swap(0, 0, gun.now()), true);
  gun.wait(0.5);
  assert.equal(gun.combat.swap(0, 2, gun.now()), true);
  // Half the change to come into the hand, then Midnight's 0.5 s bolt, less the tenth allowed for held-up messages.
  gun.wait(0.6);
  assert.equal(gun.fire(2), false);
  gun.wait(0.05);
  assert.equal(gun.fire(2), true);
});

// Intent: the ask for lag compensation. The page shoots the moment its reload or bolt is over, and an uneven line brings
// that shot up to a tenth early: it must count, and buy no time.
test('a shot that a held-up line brings a little early counts, and the next is not sooner for it', () => {
  const gun = shooter();
  gun.wait(1);
  assert.equal(gun.fire(0), true);
  gun.wait(0.25);
  assert.equal(gun.fire(0), false);
  gun.wait(0.05);
  assert.equal(gun.fire(0), true, 'a tenth before the bolt is over');
  gun.wait(0.35);
  assert.equal(gun.fire(0), false, 'the second bolt runs from when the first was over');
  gun.wait(0.05);
  assert.equal(gun.fire(0), true);

  gun.wait(1);
  assert.equal(gun.combat.reload(0, gun.now()), true);
  gun.wait(1.6);
  assert.equal(gun.fire(0), false);
  gun.wait(0.06);
  assert.equal(gun.fire(0), true, 'a tenth before the 1.75 s reload is over');
  gun.wait(0.35);
  assert.equal(gun.fire(0), false);
  gun.wait(0.05);
  assert.equal(gun.fire(0), true);
});

// Intent: the review's finding that a reload a little early, before the server's bolt closed, cost the shot after it.
test('a reload that a held-up line brings before the bolt closed keeps the dart it chambers', () => {
  const gun = shooter();
  gun.wait(1);
  assert.equal(gun.fire(0), true);
  gun.wait(0.35);
  assert.equal(gun.combat.reload(0, gun.now()), true);
  gun.wait(1.75);
  assert.equal(gun.fire(0), true, 'at once after the 1.75 s reload');
});

test('a blaster is not changed during a reload, nor reloaded during a change', () => {
  const gun = shooter();
  assert.equal(gun.fire(0), true);
  gun.wait(0.5);
  assert.equal(gun.combat.reload(0, gun.now()), true);
  assert.equal(gun.combat.swap(0, 1, gun.now()), false);
  gun.wait(2);
  assert.equal(gun.fire(0), true);
  assert.equal(gun.combat.swap(0, 1, gun.now()), true);
  assert.equal(gun.combat.reload(0, gun.now()), false);
});

test('the same shot flies differently in another match', () => {
  const flights = [1, 2].map(() => {
    const combat = new Combat(HZ, MAPS[0]);
    combat.fire({ slot: 0, team: 0, state: stand(-8, -5.75) }, shot(0, 0), 0);
    return (combat as unknown as { darts: { velocity: object }[] }).darts[0].velocity;
  });
  assert.notDeepEqual(flights[0], flights[1]);
});

test('a shot’s draws are ChaCha20 under the match’s secret, which seen darts do not give away', () => {
  const secret = Uint32Array.from([0x03020100, 0x07060504, 0x0b0a0908, 0x0f0e0d0c, 0x13121110, 0x17161514, 0x1b1a1918, 0x1f1e1d1c]);
  const next = shotRng(secret, 4, 300);
  const stream = createCipheriv('chacha20', Buffer.from(secret.buffer), Buffer.from(Uint32Array.of(0, 4, 300, 0).buffer)).update(Buffer.alloc(40 * 4));
  for (let i = 0; i < 40; i++) assert.equal(next(), stream.readUInt32LE(i * 4) / 2 ** 32, `draw ${i}`);
});

// Everyone here faces along x: yaw -π/2 looks toward +x, where a lean to the right goes toward +z.
const EAST = -Math.PI / 2, WEST = Math.PI / 2;

/** Whether one dart east from `from` tags someone last seen as `seen` who is now as `present`. */
function tags(from: MoveState, seen: MoveState, present = seen, pitch = 0): boolean {
  const combat = new Combat(HZ, MAPS[0], STEADY);
  const history = new History(HZ);
  for (let tick = 0; tick <= 100; tick++) history.record(tick, tick <= 64 ? seen : present);
  const now = 61;
  assert.equal(combat.fire({ slot: 0, team: 0, state: from }, shot(0, now - 9, EAST, pitch), now), true);
  let hits = 0;
  // Judged nine steps back, so all twelve steps of the flight meet the target as seen.
  for (let tick = now; tick < now + 12; tick++) hits += combat.step(tick, [{ slot: 1, team: 1, state: present, history }]).length;
  return hits > 0;
}

test('a player leaning out of cover shoots past it, from the leaning eye', () => {
  // The chest at (14.6, 0) is 1.8 m high and reaches 0.73 m along z.
  assert.equal(tags(stand(13.6, 0.5, { yaw: EAST, lean: 1 }), stand(17, 0.96, { yaw: WEST })), true);
  assert.equal(tags(stand(13.6, 0.5, { yaw: EAST }), stand(17, 0.96, { yaw: WEST })), false, 'upright, the chest is in the way');
});

test('no lean carries the eye into cover or through it, on any field', () => {
  let clear = 0, drawnBack = 0;
  for (const map of MAPS) {
    const combat = new Combat(HZ, map), inCover = coverOf(map), { x: X, z: Z, ground } = matchBounds(map);
    for (let x = -X; x <= X; x += 0.8) {
      for (let z = -Z; z <= Z; z += 0.8) {
        if (ground.topAt(x, z)) continue;
        for (const yaw of [0, EAST]) {
          for (const lean of [-1, 1]) {
            const eye = combat.eyeOf(stand(x, z, { yaw, lean, stance: 1 }));
            const dx = eye.x - x, dy = eye.y - EYE[1], dz = eye.z - z;
            for (let t = 0.02; t <= 1; t += 0.02) assert.ok(!inCover(x + dx * t, EYE[1] + dy * t, z + dz * t), `${map.id}: ${x}, ${z}, yaw ${yaw}, lean ${lean}`);
            if (Math.abs(Math.hypot(dx, dz) - 0.46) < 1e-9 && Math.abs(dy + 0.07) < 1e-9) clear++;
            else drawnBack++;
          }
        }
      }
    }
  }
  assert.ok(clear > 2000 && drawnBack > 50, `${clear} clear and ${drawnBack} drawn back say little`);
});

// Intent: cover blocks where it is drawn, and the camera and the online dart start at one spot. Beside a thin flat the
// whole lean would cross it, so the dart leaves from the next step of the lean, short of the fabric.
test('a lean into a thin flat leaves the dart from the second step of the lean', () => {
  const flat = placements(MAPS[0]).find((p) => p.type === 'bamboo' && p.x > 0 && p.z < 0)!;
  // Facing north, a lean to the right goes east, into the flat 0.4 m away.
  const eye = new Combat(HZ, MAPS[0]).eyeOf(stand(flat.x - 0.4, flat.z - 0.66, { lean: 1 }));
  assert.ok(Math.abs(flat.x - eye.x - (0.4 - LEAN.side * 0.7)) < 1e-9, `the eye is ${flat.x - eye.x} m from the flat's middle line`);
});

test('a leaning body is hit where it leans, not where it would stand upright', () => {
  // Facing west, a lean to the right goes toward -z. A lane whose shots pass over the log at z -5.75.
  const leaning = stand(0, -5.75, { yaw: WEST, lean: 1 });
  assert.equal(tags(stand(-8, -6.16), leaning), true, 'the head, 41 cm aside');
  assert.equal(tags(stand(-8, -5.75), leaning), false, 'where the head would be upright');
  assert.equal(tags(stand(-8, -5.75), { ...leaning, lean: 0 }), true);
});

test('a hit on someone who has since leaned back behind cover is refused', () => {
  // Behind the same chest, seen with the head out past its side.
  const out = stand(16, 0.55, { yaw: WEST, lean: -1 });
  assert.equal(tags(stand(7, 0.885), out), true);
  assert.equal(tags(stand(7, 0.885), out, { ...out, lean: 0 }), false);
});

// Intent: the approved hits part, "Online, a dart hits what is drawn". Three thick bodies let a dart through the drawn
// blaster and arms, and stopped it in the air between the legs.
test('a dart tags the blaster, a forearm and each shin, and passes where nothing is drawn', () => {
  // Seen from the side, in metres from the heels: the soldier faces -z, a shooter three metres off looks along x.
  // No cover stands between x -20 and -15 at z 10.
  const target = stand(-15.5, 10);
  const at = (height: number, along: number) => tags(stand(-18.5, 10 + along), target, target, Math.atan2(height - EYE[0], 3));
  assert.equal(at(1.42, -0.6), true, 'the barrel');
  assert.equal(at(1.25, -0.42), true, 'the forearm under it');
  assert.equal(at(0.25, -0.14), true, 'the shin ahead');
  assert.equal(at(0.25, 0.1), true, 'the shin behind');
  assert.equal(at(1.52, -0.6), false, 'over the barrel');
  assert.equal(at(1.05, -0.42), false, 'under the arms');
  assert.equal(at(0.25, -0.02), false, 'between the shins');
});
