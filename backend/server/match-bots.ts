import { atLadder, ladderFoot } from '../shared/bell.ts';
import { botBrain, botPaths, botTrick, type BotCover, type BotPlayer, type BotTarget } from '../shared/bots.ts';
import { BOTS, LOAD, MOVE, ROUND } from '../shared/config.ts';
import { coverOf, dragonZ, KINDS } from '../shared/cover.ts';
import { attackDir } from '../shared/ends.ts';
import { placements, type MapData } from '../shared/maps.ts';
import { BUTTON, matchBounds, type Input } from '../shared/movement.ts';
import { groundOf, vaultAhead, type Ground } from '../shared/physics.ts';
import type { ClientMessage } from '../shared/protocol.ts';
import { Body, CHEST, HEAD, type Place } from '../shared/soldier.ts';
import type { Combat } from './combat.ts';
import type { MatchState } from './match-rules.ts';
import type { Member } from './room.ts';

type Action = Extract<ClientMessage, { type: 'reload' | 'shot' }>;
const { abs, cos, hypot, max, min, PI, round, sin } = Math;

/** One path grid per field; the positions and clearances are the same ones the server walks. */
const paths = new Map<MapData, ReturnType<typeof fieldPaths>>();
function fieldPaths(map: MapData) {
  const ground = groundOf(map);
  const blocks = (p: { x: number; z: number }) => !!ground.topAt(p.x, p.z);
  const { findPath, free } = botPaths(map.fx, map.fz, blocks, blocks);
  const cover = [1, -1].map(d => placements(map).flatMap((p): BotCover[] => {
    if (p.type === 'bamboo' || p.type === 'log' || p.type === 'bell') return [];
    const depth = (p.x * d + map.fx) / (2 * map.fx);
    if (p.type === 'dragon') return [-10, -7.5, -3, 3, 7.5, 10].map(x => ({ x, z: p.z + dragonZ(x) - 1, depth: (x * d + map.fx) / (2 * map.fx), st: 'prone', up: true }));
    const { h, rad } = KINDS[p.type];
    // Find the walkable edge rather than hiding behind a piece's conservative bounding circle.
    for (let r = .48; r <= rad + 1; r += .18) {
      const spot = { x: p.x - d * r, z: p.z, depth, st: h > 1.4 ? 'stand' : 'crouch', side: (rad + .25) / .82 };
      if (free(spot) && !blocks(spot)) return [spot];
    }
    return [];
  }).filter(p => abs(p.x) < map.fx && abs(p.z) < map.fz && free(p)));
  return { findPath, cover };
}

/** Room adapter: the brain sees bodies it could see on the field and requests normal controls. */
export class MatchBots {
  private players = new Map<Member, BotPlayer>();
  private observers = new Map<BotTarget, Member>();
  private actions = new Map<Member, Action>();
  private ground: Ground;
  private bounds: ReturnType<typeof matchBounds>;
  private combat: Combat;
  private random: () => number;
  private brain: ReturnType<typeof botBrain>['brain'];
  private round = 0;

  constructor(map: MapData, combat: Combat, random = Math.random) {
    this.combat = combat;
    this.random = random;
    let nav = paths.get(map);
    if (!nav) paths.set(map, nav = fieldPaths(map));
    const ground = this.ground = groundOf(map), blocked = coverOf(map);
    this.bounds = matchBounds(map);
    const eye = (p: BotTarget) => combat.eyeOf(this.observers.get(p)!.authority.state);
    const on = (place: Place) => (p: BotTarget) => {
      const { history, authority } = this.observers.get(p)!;
      return new Body(history.latest ?? authority.state).at(place);
    };
    this.brain = botBrain({ ...nav, plan: map.plan, fieldZ: map.fz, random,
      range: (a, b) => a + (b - a) * random(),
      clear: (a, b) => ground.meets(a, b) > 1, blocked: p => blocked(p.x, p.y, p.z),
      head: on(HEAD), body: on(CHEST), eye, muzzle: eye,
      dir: team => attackDir(team, this.round), ladder: team => ladderFoot(team, map.fx, this.round), atLadder: p => atLadder(p, map.fx, this.round),
      dartInSight: (p, dart) => ground.meets(eye(p), dart.p) > 1,
      heardClimber: p => ladderFoot(p.team, map.fx, this.round), restrictToLastLook: true,
      shot: (p, yaw, pitch) => this.actions.set(this.observers.get(p)!, { type: 'shot', blaster: 0, yaw: (yaw + 3 * PI) % (2 * PI) - PI, pitch, viewTick: 0 }),
      reload: p => this.actions.set(this.observers.get(p)!, { type: 'reload' }),
    }).brain;
  }

  reset(): void { this.players.clear(); this.observers.clear(); this.actions.clear(); }

  controls(seats: Member[], match: MatchState, tick: number, hz: number): { member: Member; input: Input; action?: Action }[] {
    // Read before the brain runs: a bot opens toward its cover from the end it stands at this round.
    this.round = match.round;
    const present = new Set(seats);
    for (const [p, member] of this.observers) if (!present.has(member)) { p.out = true; this.observers.delete(p); this.players.delete(member); }
    const targets = seats.map(m => {
      let p = this.players.get(m);
      const opening = !p;
      if (!p) {
        const { team, slot } = m, r = this.random;
        p = {
          ...m.authority.state, i: slot >> 1, team, climb: null, out: m.out, mode: 'go', spot: null, path: null,
          tm: 0, seen: null, last: null, pump: 0, rel: 0, mag: LOAD, dartsLeft: ROUND.darts, think: r() * BOTS.firstThink,
          react: 0, aimP: 0, duck: 0, dside: 0, alarm: false, wait: 0, sd: 0, lim: 0, shots: 0, cy: 0,
          adv: BOTS.advance.first[0] + r() * (BOTS.advance.first[1] - BOTS.advance.first[0]), wantYaw: null, wantPitch: null,
        };
        this.players.set(m, p);
        this.observers.set(p, m);
      }
      const climb = match.climbs.get(m.slot);
      // The room counts the darts, and refuses some shots a bot asks for.
      Object.assign(p, m.authority.state, { climb: climb === undefined ? null : climb / hz, out: m.out, dartsLeft: this.combat.dartsLeft(m.slot) });
      if (opening && m.bot) this.brain.open(p);
      return p;
    });
    const cleared = match.cleared;
    const combat = this.combat;
    const world = {
      players: targets, isHuman: (p: BotTarget) => !this.observers.get(p)?.bot,
      clock: (match.ends - tick) / hz,
      cleared: cleared && { team: cleared.team, t: (cleared.ends - tick) / hz },
      get darts() { return combat.visibleDarts(); }, skill: () => BOTS.levels[BOTS.mates],
    };
    this.actions.clear();
    return targets.flatMap((p, i) => {
      const member = seats[i];
      if (!member.bot || p.out) return [];
      const c = p.climb !== null ? { climb: true, mx: 0, mz: 0, sp: 0, wy: p.yaw, wp: p.pitch, cr: 0, pr: 0, ln: 0 } : this.brain.tick(p, 1 / hz, world);
      const yaw = (c.wy + 3 * PI) % (2 * PI) - PI;
      const along = -sin(yaw) * c.mx - cos(yaw) * c.mz, across = cos(yaw) * c.mx - sin(yaw) * c.mz;
      const sprint = !c.pr && c.sp > MOVE.walk && along > .3;
      const trick = botTrick(p, 1 / hz, c.sp, this.random, () => {
        const over = vaultAhead(this.ground, this.bounds, p.x, p.z, c.mx, c.mz);
        return over && { x: c.mx, z: c.mz, ...over };
      });
      const speed = c.pr ? MOVE.prone : sprint ? MOVE.sprint : c.cr > .5 ? MOVE.crouch : MOVE.walk;
      const axis = (n: number) => round(127 * max(-1, min(1, n * c.sp / speed)));
      const input = { seq: member.authority.ackSeq + 1, forward: axis(along), right: axis(across), yaw, pitch: c.wp,
        buttons: (c.climb ? BUTTON.climb : 0) | (sprint ? BUTTON.sprint : 0) | (c.pr || (trick?.dive && sprint) ? BUTTON.prone : c.cr > .5 ? BUTTON.crouch : 0)
          | (trick && !trick.dive ? BUTTON.jump : 0)
          | (c.ln < 0 ? BUTTON.leanLeft : c.ln > 0 ? BUTTON.leanRight : 0),
      };
      const action = this.actions.get(member);
      if (action?.type === 'shot') action.viewTick = tick;
      return [{ member, input, action }];
    });
  }
}
