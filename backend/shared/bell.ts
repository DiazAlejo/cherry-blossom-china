import { ROUND } from './config.ts';
import { attackDir } from './ends.ts';

/** The enemy ladder's foot and the way a climber faces. */
export function ladderFoot(team: number, fieldX: number, round: number) {
  const dir = attackDir(team, round);
  return { x: dir * (fieldX - ROUND.bellInset), z: 0, yaw: -dir * Math.PI / 2 };
}

export function atLadder(player: { team: number; x: number; z: number }, fieldX: number, round: number): boolean {
  const foot = ladderFoot(player.team, fieldX, round);
  return Math.hypot(player.x - foot.x, player.z - foot.z) < ROUND.reach;
}

/** The pose and the dart target share the height of the climber's feet. */
export function climbRise(seconds: number): number {
  const k = Math.min(2, Math.floor(seconds / ROUND.step));
  const f = Math.max(0, Math.min(1, (seconds / ROUND.step - k - 0.25) / 0.6));
  return ROUND.rung * (k + f * f * (3 - 2 * f));
}
