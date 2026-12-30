import { QUEUE_BOT_FILL_MS, QUEUE_STALE_MS, TEAM_SIZE, TEAMS } from '../shared/config.ts';

interface Player { playerId: string; name: string }

export type PrivateAction = { kind: 'look' } | { kind: 'ready'; ready: boolean; lineup: string } | { kind: 'bots'; team: number; count: number };
export interface Claim extends Player { pad: number; seen: number; ready: boolean }
export interface Party { claims: Claim[]; bots: number[]; lineup: string; sampledAt: number; readySince?: number }
export const newParty = (): Party => ({ claims: [], bots: Array<number>(TEAMS).fill(0), lineup: crypto.randomUUID(), sampledAt: 0 });
export const teamOf = (pad: number) => Math.floor(pad / TEAM_SIZE);
export interface CourtHold {
  team: number;
  map: string;
  bots: number;
  winners: (Player & { pad: number })[];
  returnBy: number;
}
export const resetReady = (party: Party) => {
  party.lineup = crypto.randomUUID();
  for (const claim of party.claims) claim.ready = false;
  delete party.readySince;
};
export const pruneParty = (party: Party, now: number, positions?: Record<string, number>, court?: CourtHold) => {
  const claims = party.claims.filter(p => now - p.seen < QUEUE_STALE_MS && (!positions || positions[p.playerId] === p.pad ||
    (Object.hasOwn(positions, p.playerId) && court?.winners.some(w => w.playerId === p.playerId))));
  if (claims.length === party.claims.length) return;
  party.claims = claims;
  resetReady(party);
};

export function updateParty(party: Party, player: Player, pad: number, action: PrivateAction, now: number, court?: CourtHold) {
  let claim = party.claims.find(p => p.playerId === player.playerId);
  const alreadyClaimed = !!claim;
  if (!claim) {
    if (party.claims.some(p => p.pad === pad)) return null;
    party.claims.push(claim = { ...player, pad, seen: now, ready: false });
    const team = teamOf(pad), occupied = party.claims.filter(p => teamOf(p.pad) === team).length;
    if (team !== court?.team) party.bots[team] = Math.min(party.bots[team], TEAM_SIZE - occupied);
    resetReady(party);
  }
  claim.seen = now;
  claim.name = player.name;
  if (alreadyClaimed && action.kind === 'ready' && action.lineup === party.lineup) claim.ready = action.ready;
  if (alreadyClaimed && action.kind === 'bots' && action.team !== court?.team) {
    const occupied = party.claims.filter(p => teamOf(p.pad) === action.team).length;
    if (action.count <= TEAM_SIZE - occupied && action.count !== party.bots[action.team]) {
      party.bots[action.team] = action.count;
      resetReady(party);
    }
  }
  return claim;
}

export function startingSlots(party: Party, now: number, court?: CourtHold): (string | null | undefined)[] | null {
  if (!party.claims.length || !party.claims.every(p => p.ready)) { delete party.readySince; return null; }
  if (court && (!party.claims.some(p => teamOf(p.pad) !== court.team) ||
    !court.winners.every(w => party.claims.some(p => p.playerId === w.playerId)))) return null;
  party.readySince ??= now;
  const slots = Array<string | null | undefined>(TEAM_SIZE * TEAMS).fill(undefined);
  for (const p of party.claims) slots[(p.pad % TEAM_SIZE) * TEAMS + teamOf(p.pad)] = p.playerId;
  for (let team = 0; team < TEAMS; team++) {
    const open = slots.map((id, i) => id === undefined && i % TEAMS === team ? i : -1).filter(i => i >= 0);
    let bots = team === court?.team ? court.bots : party.bots[team];
    if (open.length === TEAM_SIZE && !bots) {
      if (now - party.readySince < QUEUE_BOT_FILL_MS) return null;
      bots = 1;
    }
    for (const slot of open.slice(0, bots)) slots[slot] = null;
  }
  return slots;
}
