// Who a dart tags. Free of Cloudflare imports, like the rest of the match's rules; time is the room's step number.
import {
  BLASTERS, DART, EYES, HISTORY_SECONDS, KNEE_DOWN, LEAN, LOAD, RELOAD, REWIND_MS, ROUND, SWAP, TRIGGER,
} from '../shared/config.ts';
import {
  newAmmo,
  rollDart,
  stepDart,
  velocityFromLook,
  type Ammo,
  type DartHook,
  type Vec,
} from '../shared/darts.ts';
import type { MapData } from '../shared/maps.ts';
import type { MoveState } from '../shared/movement.ts';
import { groundOf, type Ground } from '../shared/physics.ts';
import { newSecret, shotRng } from '../shared/rng.ts';
import { Body, type Doing, type Place } from '../shared/soldier.ts';
import type { History } from './history.ts';

export interface Target { slot: number; team: number; state: Doing; history: History }

export interface Shot { blaster: number; yaw: number; pitch: number; viewTick: number; ads?: number }

export interface Hit extends Vec { by: number; slot: number }

/** Eye height standing, crouched, prone, kneeling and sliding; a dart leaves from there. */
export const EYE = [EYES.stand, EYES.crouch, EYES.prone, EYES.kneel, EYES.slide];

/** Which entry of EYE a player is in. A vault uses the crouched one. */
export function bodyOf({ stance, vault, slide, vx, vz }: Pick<MoveState, 'stance' | 'vault' | 'slide' | 'vx' | 'vz'>): number {
  if (vault > 0) return 1;
  if (slide > 0) return 4;
  return stance === 3 && Math.hypot(vx, vz) > KNEE_DOWN ? 1 : stance;
}

const SUBSTEPS = 4;
/** How finely a flight is tested against bodies, whose thinnest part, the blaster, is 6 cm through with a dart's own width. */
const SAMPLE = 0.025;
const DART_SECONDS = 3;
/** Where the netting stands, past which a dart is gone. */
export const fieldOf = (map: MapData) => ({ x: Math.round((map.fx + 2.2) * 100) / 100, z: Math.round((map.fz + 2.2) * 100) / 100 });
// Held-up messages arrive together, so whatever the page does once a bolt, a change or a reload is over may arrive a
// little early. The bolt's clock runs from when it was due, so coming early never makes the next dart sooner.
const EARLY_SECONDS = 0.1;

interface Shooter {
  /** The blaster in hand, and the one a change under way is bringing up; the same when there is none. */
  held: number;
  next: number;
  swapEndsAt: number;
  ammo: Ammo[];
  /** Reload progress 0..1, or 0 when idle. */
  rel: number;
  /** The step when the open bolt finishes seating the next dart, or 0 when idle. */
  boltEndsAt: number;
  shots: number;
  /** Darts this player may still fire in the point under way. */
  dartsLeft: number;
}

/** Whether `meets` holds anywhere from just past `from` to `to`, looked at finely enough that no body slips between. */
function along(from: Vec, to: Vec, meets: (p: Vec, t: number) => boolean): boolean {
  const samples = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / SAMPLE);
  for (let s = 1; s <= samples; s++) {
    const t = s / samples;
    if (meets({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t }, t)) return true;
  }
  return false;
}

/**
 * How many steps back a shooter's targets are judged. A view past the rewind limit is held to it; one older than
 * the history, after a long freeze, or one from the future is judged on the newest positions.
 */
export function rewindSteps(now: number, viewTick: number, tickHz: number): number {
  const age = now - viewTick;
  if (age < 0 || age > HISTORY_SECONDS * tickHz) return 0;
  return Math.min(age, (REWIND_MS * tickHz) / 1000);
}

/**
 * Whether cover now stands between the muzzle and where the target has since got to. The dart's own path, bent to
 * end at the same place on the present body, keeps its arc, so a target that has not moved is never refused.
 */
function coveredSince(path: Vec[], struck: Place, seen: Body, present: Body, ground: Ground): boolean {
  const was = seen.at(struck), is = present.at(struck);
  const dx = is.x - was.x, dy = is.y - was.y, dz = is.z - was.z;
  const lengths = path.map((p, i) => (i ? Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y, p.z - path[i - 1].z) : 0));
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let travelled = 0;
  const bent = path.map((p, i) => {
    travelled += lengths[i];
    const t = travelled / total;
    return { x: p.x + dx * t, y: p.y + dy * t, z: p.z + dz * t };
  });
  return bent.some((p, i) => i > 0 && ground.meets(bent[i - 1], p) <= 1);
}

interface Dart {
  by: number;
  team: number;
  position: Vec;
  velocity: Vec;
  hook: DartHook;
  lag: number;
  /** The last step it was flown through. */
  tick: number;
  age: number;
  path: Vec[];
  dodged: number;
}

export class Combat {
  private darts: Dart[] = [];
  private shooters = new Map<number, Shooter>();
  private tickHz: number;
  private secret: Uint32Array;

  private ground: Ground;
  private field: ReturnType<typeof fieldOf>;

  /** `secret` is given only by tests, which need the same darts on every run. */
  constructor(tickHz: number, map: MapData, secret = newSecret()) {
    this.tickHz = tickHz;
    this.secret = secret;
    this.ground = groundOf(map);
    this.field = fieldOf(map);
  }

  resetRound(): void {
    this.darts = [];
    for (const [slot, previous] of [...this.shooters]) {
      this.shooters.delete(slot);
      const next = this.shooter(slot);
      next.held = next.next = previous.next;
      next.shots = previous.shots;
    }
  }

  *visibleDarts() {
    for (const d of this.darts) yield {
      live: true, team: d.team, p: d.position, v: d.velocity,
      get dk() { return d.dodged; }, set dk(bits: number) { d.dodged = bits; },
    };
  }

  forget(slot: number): void { this.shooters.delete(slot); }

  dartsLeft(slot: number): number { return this.shooters.get(slot)?.dartsLeft ?? ROUND.darts; }

  /** Starts a magazine change like the game page's reload key. */
  reload(slot: number, now: number): boolean {
    const shooter = this.shooter(slot);
    this.finishReload(shooter, now);
    if (shooter.rel > 0 || this.swapping(shooter, now)) return false;
    if (this.boltOver(shooter, now)) this.closeBolt(shooter.ammo[shooter.held]);
    const { mag, chamber, spare } = shooter.ammo[shooter.held];
    if (spare <= 0 || mag + (chamber ? 1 : 0) >= LOAD) return false;
    shooter.rel = 1e-4;
    return true;
  }

  /** Starts a change of blaster like the game page's `gun.swap`. Each blaster keeps the darts it had. */
  swap(slot: number, blaster: number, now: number): boolean {
    const shooter = this.shooter(slot);
    this.finishReload(shooter, now);
    if (blaster === shooter.next || shooter.rel > 0 || this.swapping(shooter, now)) return false;
    shooter.next = blaster;
    shooter.swapEndsAt = Math.max(shooter.swapEndsAt, now) + SWAP * this.tickHz;
    return true;
  }

  /**
   * Where a dart leaves from: the eye, carried aside by a lean. Where cover is in the way the eye is drawn back toward
   * the body by the same steps as the game page's camera, and all the way when none of them is clear.
   */
  eyeOf(state: MoveState): Vec {
    const y = EYE[bodyOf(state)] + (state.hop || 0);
    const body = { x: state.x, y, z: state.z };
    let side = state.lean * LEAN.side;
    for (let k = 0; k <= 6; k++, side *= 0.7) {
      const eye = { x: state.x + Math.cos(state.yaw) * side, y: y - Math.abs(state.lean) * LEAN.drop, z: state.z - Math.sin(state.yaw) * side };
      if (this.ground.meets(body, eye) > 1) return eye;
    }
    return body;
  }

  /**
   * False when nothing left the muzzle: empty chamber, bolt, reload or a change of blaster. A shot from a blaster that
   * is not in hand only starts the change to it, so a room that missed or refused a change catches up with the player.
   * The dart flies from step `arrived`, when the shot came: the wait for the shooter's inputs must not use up the rewind.
   */
  fire(shooter: { slot: number; team: number; state: MoveState }, shot: Shot, now: number, arrived = now): boolean {
    const gun = this.shooter(shooter.slot);
    if (shot.blaster !== gun.next) {
      this.swap(shooter.slot, shot.blaster, now);
      return false;
    }
    const ammo = gun.ammo[shot.blaster];
    this.finishReload(gun, now);
    if (gun.rel > 0 || this.swapping(gun, now)) return false;
    if (!this.boltOver(gun, now)) return false;
    this.closeBolt(ammo);
    if (!ammo.chamber || !gun.dartsLeft) return false;
    if (shooter.state.dive > 0 || shooter.state.vault > 0 || shooter.state.recover > 0) return false;

    const { back, fwd, stab } = BLASTERS[shot.blaster];
    const groundSpeed = Math.hypot(shooter.state.vx, shooter.state.vz);
    const rng = shotRng(this.secret, shooter.slot, gun.shots);
    const air = shooter.state.hop > 0 || shooter.state.vy > 0;
    const velocity = velocityFromLook(shot.blaster, shot.yaw, shot.pitch, shot.ads ?? 0, groundSpeed, rng, shooter.state.stance, air);
    const hookRoll = rollDart(stab, rng);
    const hook: DartHook = { ...hookRoll, t: 0, live: true };

    ammo.chamber = false;
    gun.boltEndsAt = Math.max(gun.boltEndsAt, now) + (TRIGGER.rest + back + fwd) * this.tickHz;
    gun.shots++;
    gun.dartsLeft--;

    const position = this.eyeOf(shooter.state);
    this.darts.push({
      by: shooter.slot, team: shooter.team, position, velocity, hook,
      lag: rewindSteps(arrived, shot.viewTick, this.tickHz), tick: arrived, age: 0, path: [{ ...position }], dodged: 0,
    });
    return true;
  }

  /** Flies every dart through step `tick`. `targets` are those who can be tagged; a tagged one is left to the caller to remove. */
  step(tick: number, targets: Target[]): Hit[] {
    this.advanceBlasters(tick);
    const hits: Hit[] = [];
    this.darts = this.darts.filter((dart) => {
      while (dart.tick < tick) if (!this.advance(dart, ++dart.tick, targets, hits)) return false;
      return true;
    });
    return hits;
  }

  private shooter(slot: number): Shooter {
    let shooter = this.shooters.get(slot);
    if (!shooter) {
      shooter = { held: 0, next: 0, swapEndsAt: 0, ammo: newAmmo(), rel: 0, boltEndsAt: 0, shots: 0, dartsLeft: ROUND.darts };
      this.shooters.set(slot, shooter);
    }
    return shooter;
  }

  private swapping(shooter: Shooter, now: number): boolean {
    return now < shooter.swapEndsAt - EARLY_SECONDS * this.tickHz;
  }

  /** Ends a reload with no more than the allowance for held-up messages to go. */
  private finishReload(shooter: Shooter, now: number): void {
    const left = (1 - shooter.rel) * BLASTERS[shooter.held].reload;
    if (shooter.rel > 0 && left <= EARLY_SECONDS) this.endReload(shooter, now + left * this.tickHz);
  }

  /** `due` is the step when the reload is over, from which an empty chamber's bolt runs. */
  private endReload(shooter: Shooter, due: number): void {
    const { back, fwd } = BLASTERS[shooter.held];
    shooter.rel = 0;
    shooter.boltEndsAt = Math.max(shooter.boltEndsAt, due) + (shooter.ammo[shooter.held].chamber ? 0 : (back + fwd) * this.tickHz);
  }

  private boltOver(shooter: Shooter, now: number): boolean {
    return now >= shooter.boltEndsAt - EARLY_SECONDS * this.tickHz;
  }

  private closeBolt(ammo: Ammo): void {
    if (ammo.chamber || ammo.mag <= 0) return;
    ammo.mag--;
    ammo.chamber = true;
  }

  private advanceBlasters(tick: number): void {
    for (const shooter of this.shooters.values()) {
      const halfway = shooter.swapEndsAt - (SWAP / 2) * this.tickHz;
      if (shooter.held !== shooter.next && tick >= halfway) {
        shooter.held = shooter.next;
        const { mag, chamber } = shooter.ammo[shooter.held];
        const { back, fwd } = BLASTERS[shooter.held];
        // One put away before its bolt closed closes it now, while it is still coming up.
        shooter.boltEndsAt = Math.max(shooter.swapEndsAt, halfway + (chamber || !mag ? 0 : (back + fwd) * this.tickHz));
      }

      const ammo = shooter.ammo[shooter.held];
      const { reload } = BLASTERS[shooter.held];
      if (shooter.rel > 0) {
        const was = shooter.rel;
        shooter.rel = Math.min(1, shooter.rel + 1 / this.tickHz / reload);
        const crossed = (q: number) => was < q && shooter.rel >= q;
        if (crossed(RELOAD.out)) ammo.mag = 0;
        if (crossed(RELOAD.home)) {
          ammo.mag = LOAD - (ammo.chamber ? 1 : 0);
          ammo.spare--;
        }
        if (shooter.rel >= 1) this.endReload(shooter, tick);
      }

      if (shooter.rel <= 0 && tick >= shooter.boltEndsAt) this.closeBolt(ammo);
    }
  }

  /** Returns whether the dart is still in the air. */
  private advance(dart: Dart, tick: number, targets: Target[], hits: Hit[]): boolean {
    const enemies = targets
      .filter((t) => t.team !== dart.team && !hits.some((hit) => hit.slot === t.slot))
      .map((t) => ({ target: t, seen: new Body(t.history.at(tick - dart.lag) ?? t.state) }));
    const h = 1 / this.tickHz / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      const from = { ...dart.position };
      stepDart(dart.position, dart.velocity, dart.hook, h);
      const to = dart.position;
      const cover = this.ground.meets(from, to);
      const near = enemies.filter((enemy) => enemy.seen.near(from, to));
      const stopped = along(from, to, (p, t) => {
        if (p.y < 0 || Math.abs(p.x) > this.field.x || Math.abs(p.z) > this.field.z || t >= cover) return true;
        for (const { target, seen } of near) {
          const struck = seen.meets(p);
          if (!struck) continue;
          if (!coveredSince([...dart.path, p], struck, seen, new Body(target.state), this.ground)) hits.push({ by: dart.by, slot: target.slot, ...p });
          return true;
        }
        return false;
      });
      if (stopped) return false;
      dart.path.push({ ...to });
    }
    dart.age += 1 / this.tickHz;
    return dart.age < DART_SECONDS;
  }
}
