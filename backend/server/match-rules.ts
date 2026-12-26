import { COUNTDOWN_MS, TEAM_SIZE, TEAMS } from '../shared/config.ts';
import type { MapData } from '../shared/maps.ts';
import type { MoveState } from '../shared/movement.ts';
import { PHASE } from '../shared/protocol.ts';

// The match's own rules, free of Cloudflare imports so they can move to another engine unchanged.
// Rounds and objectives will extend the state here; combat is in combat.ts.

export interface MatchState { phase: number; phaseEndsAt: number }

export const newMatch = (): MatchState => ({ phase: PHASE.waiting, phaseEndsAt: 0 });

export function startCountdown(match: MatchState, now: number): boolean {
  if (match.phase !== PHASE.waiting) return false;
  match.phase = PHASE.countdown;
  match.phaseEndsAt = now + COUNTDOWN_MS;
  return true;
}

/** Returns true when the phase changed. */
export function tickMatch(match: MatchState, now: number): boolean {
  if (match.phase !== PHASE.countdown || now < match.phaseEndsAt) return false;
  match.phase = PHASE.live;
  match.phaseEndsAt = 0;
  return true;
}

export function matchSpawn(team: number, slot: number, map: MapData): MoveState {
  const side = team === 0 ? -1 : 1;
  // Slots are unique across both teams and do not follow team order, so the slot alone keeps any two players apart.
  const across = slot - (TEAM_SIZE * TEAMS - 1) / 2;
  // The team's ladder stands in front of the middle of its end, so the places leave the middle open.
  return { x: side * Math.round((map.fx - 1.15) * 100) / 100, z: (across + Math.sign(across)) * 1.5, vx: 0, vz: 0, yaw: (side * Math.PI) / 2, pitch: 0, stance: 0, hop: 0, vy: 0, slide: 0, lean: 0, held: 0, dive: 0, vault: 0, recover: 0 };
}
