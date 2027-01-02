import { atLadder, climbRise, ladderFoot } from '../shared/bell.ts';
import { COUNTDOWN_MS, NO_TEAM, ROUND, TEAM_SIZE, TEAMS } from '../shared/config.ts';
import { attackDir } from '../shared/ends.ts';
import type { MapData } from '../shared/maps.ts';
import { emptyMove, type MoveState } from '../shared/movement.ts';
import { NO_SLOT, PHASE, POINT_REASON, type RoundStatus } from '../shared/protocol.ts';

export interface RoundPlayer { slot: number; team: number; state: MoveState; holding: boolean }
export interface MatchState {
  phase: number;
  ends: number;
  round: number;
  score: [number, number];
  pointTeam: number;
  reason: number;
  ringer: number;
  cleared: { team: number; ends: number } | null;
  climbs: Map<number, number>;
  sceneAt: number;
}

const steps = (seconds: number, hz: number) => Math.ceil(seconds * hz);
export const newMatch = (): MatchState => ({
  phase: PHASE.waiting, ends: 0, round: 0, score: [0, 0], pointTeam: NO_TEAM, reason: POINT_REASON.none,
  ringer: NO_SLOT, cleared: null, climbs: new Map(), sceneAt: 0,
});

export function roundStatus(m: MatchState, tick: number, hz: number): RoundStatus {
  return {
    round: m.round, score: [...m.score], pointTeam: m.pointTeam, reason: m.reason, ringer: m.ringer,
    clearedTeam: m.cleared?.team ?? NO_TEAM, clearedMs: m.cleared ? remaining(m.cleared.ends, tick, hz) : 0,
  };
}

export const remaining = (end: number, tick: number, hz: number) => Math.max(0, Math.ceil((end - tick) * 1000 / hz));

export function startCountdown(m: MatchState, tick: number, hz: number): void {
  m.phase = PHASE.countdown;
  m.ends = tick + steps(COUNTDOWN_MS / 1000, hz);
  m.round++;
  m.ringer = NO_SLOT;
  m.pointTeam = NO_TEAM;
  m.reason = POINT_REASON.none;
  m.cleared = null;
  m.climbs.clear();
}

export function phaseDue(m: MatchState, tick: number, hz: number): boolean {
  if (tick < m.ends) return false;
  if (m.phase === PHASE.countdown) {
    m.phase = PHASE.live;
    m.ends = tick + steps(ROUND.seconds, hz);
  } else if (m.phase === PHASE.roundEnd) {
    if (m.score.includes(ROUND.points)) { m.phase = PHASE.matchEnd; m.ends = 0; }
    else startCountdown(m, tick, hz);
  } else return false;
  return true;
}

const standAtBell = (p: RoundPlayer, fieldX: number, round: number): MoveState => ({ ...emptyMove(), ...ladderFoot(p.team, fieldX, round), pitch: -0.62 });

/** Process holds together, before dart impacts. A tag on the finishing step still cancels the climb. */
export function stepClimbs(m: MatchState, standing: RoundPlayer[], fieldX: number, hz: number): void {
  if (m.phase !== PHASE.live) return;
  for (const slot of m.climbs.keys()) {
    if (!standing.some((p) => p.slot === slot && p.holding)) m.climbs.delete(slot);
  }
  for (const p of standing) {
    let climb = m.climbs.get(p.slot);
    if (!p.holding) continue;
    if (climb === undefined) {
      if (p.state.hop > 0 || p.state.vy > 0 || p.state.slide > 0 || p.state.recover > 0 || p.state.dive > 0 || p.state.vault > 0
        || !atLadder({ team: p.team, ...p.state }, fieldX, m.round)
        || standing.some((other) => other.team === p.team && m.climbs.has(other.slot))) continue;
      Object.assign(p.state, standAtBell(p, fieldX, m.round));
      climb = 0;
    }
    m.climbs.set(p.slot, ++climb);
    p.state.hop = Math.fround(climbRise(climb / hz));
  }
}

function point(m: MatchState, team: number, reason: number, tick: number, hz: number, ringer = NO_SLOT): void {
  m.pointTeam = team;
  m.reason = reason;
  m.ringer = ringer;
  m.cleared = null;
  for (const slot of m.climbs.keys()) if (slot !== ringer) m.climbs.delete(slot);
  if (team !== NO_TEAM) m.score[team]++;
  m.phase = PHASE.roundEnd;
  m.ends = tick + steps(m.score.includes(ROUND.points) ? ROUND.over : ROUND.won, hz);
}

/** Returns true when the next broadcast should change what players see. */
export function decidePoint(m: MatchState, standing: RoundPlayer[], tick: number, hz: number, fieldX: number): boolean {
  if (m.phase === PHASE.ring) {
    const ringer = standing.find((p) => p.slot === m.ringer);
    if (ringer) {
      const climb = Math.max(0, tick - m.sceneAt);
      m.climbs.set(ringer.slot, climb);
      ringer.state.hop = Math.fround(climbRise(climb / hz));
    }
    if (tick < m.ends) return false;
    point(m, m.pointTeam, POINT_REASON.automatic, tick, hz, m.ringer);
    return true;
  }
  if (m.phase !== PHASE.live) return false;
  const rung = standing.filter((p) => (m.climbs.get(p.slot) ?? 0) >= steps(ROUND.climb, hz));
  const a = standing.filter((p) => p.team === 0).length, b = standing.length - a;
  if (rung.length > 1) point(m, NO_TEAM, POINT_REASON.bothBells, tick, hz);
  else if (rung.length) point(m, rung[0].team, POINT_REASON.bell, tick, hz, rung[0].slot);
  else if (!a && !b) point(m, NO_TEAM, POINT_REASON.allOut, tick, hz);
  else if (tick >= m.ends) point(m, a === b ? NO_TEAM : a > b ? 0 : 1, a === b ? POINT_REASON.level : POINT_REASON.time, tick, hz);
  else if (a && b) {
    if (!m.cleared) return false;
    m.cleared = null;
  } else {
    const team = a ? 0 : 1;
    if (m.cleared?.team !== team) m.cleared = { team, ends: tick + steps(ROUND.ring, hz) };
    else if (tick >= m.cleared.ends) {
      const ringer = standing.find((p) => m.climbs.has(p.slot)) ?? standing[0];
      m.phase = PHASE.ring;
      m.pointTeam = team;
      m.ringer = ringer.slot;
      m.cleared = null;
      m.ends = tick + steps(ROUND.scene, hz);
      m.sceneAt = m.ends - steps(ROUND.climb, hz);
      m.climbs.clear();
      m.climbs.set(ringer.slot, 0);
      Object.assign(ringer.state, standAtBell(ringer, fieldX, m.round));
    } else return false;
  }
  return true;
}

export function matchSpawn(team: number, slot: number, map: MapData, round: number): MoveState {
  const side = -attackDir(team, round);
  // Slots are unique across both teams and do not follow team order, so the slot alone keeps any two players apart.
  const across = slot - (TEAM_SIZE * TEAMS - 1) / 2;
  // The team's ladder stands in front of the middle of its end, so the places leave the middle open.
  return { ...emptyMove(), x: side * Math.round((map.fx - 1.15) * 100) / 100, z: (across + Math.sign(across)) * 1.5, yaw: (side * Math.PI) / 2 };
}
