import { COUNTDOWN_MS, TEAM_SIZE } from '../shared/config.ts';
import type { MoveState } from '../shared/movement.ts';
import { PHASE } from '../shared/protocol.ts';

// The match's own rules, free of Cloudflare imports so they can move to another engine unchanged.
// Rounds, objectives and combat will extend the state here.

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

export function matchSpawn(team: number, slot: number): MoveState {
  const side = team === 0 ? -1 : 1;
  const across = (slot % TEAM_SIZE) - (TEAM_SIZE - 1) / 2;
  return { x: side * 21.7, z: across * 1.5, vx: 0, vz: 0, yaw: (side * Math.PI) / 2, pitch: 0, stance: 0 };
}
