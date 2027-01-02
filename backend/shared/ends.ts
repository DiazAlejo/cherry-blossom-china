/**
 * The way a team attacks in a round: 1 toward +x, -1 toward -x. It starts at the other end and rings the bell at this one.
 * The ends swap at every countdown. The wait before the first countdown is round 0, spent where round 1 starts.
 */
export const attackDir = (team: number, round: number): 1 | -1 => ((team + (round || 1)) % 2 ? 1 : -1);
