import { DurableObject } from 'cloudflare:workers';
import { HUB_CAPACITY, JOIN_DEADLINE_MS, NO_TEAM, QUEUE_BOT_FILL_MS, QUEUE_STALE_MS, REGION, ROUND, TEAM_SIZE, TEAMS, TICKET_TTL_MS } from '../shared/config.ts';
import { MAPS } from '../shared/maps.ts';
import type { Env } from './env.ts';
import { newParty, pruneParty, resetReady, startingSlots, teamOf, updateParty, type CourtHold, type Party, type PrivateAction } from './private-party.ts';
import type { MatchResult } from './results.ts';
import { hubStub, matchStub } from './rooms.ts';
import { issueTicket } from './tokens.ts';

export interface Player { playerId: string; name: string }
export type QueueAnswer =
  | { status: 'queued'; waiting: number; needed: number }
  | { status: 'matched'; room: string; team: number; map: string; ticket: string };

const COURT_RETURN_MS = 60_000;
interface Seat extends Player { team: number; map: string; pad?: number }
interface State {
  queue: (Player & { seenAt: number; queuedAt?: number })[];
  matches: Record<string, Seat[]>;
  hubs: Record<string, { members: string[]; reserved: Record<string, number> }>;
  hubsMade: number;
  matchesMade?: number;
  privateMatches?: Record<string, string>;
  opening?: Record<string, number>;
  courts?: Record<string, CourtHold>;
}

/** One per region: the match queue and which hub a player goes to. */
export class LobbyRoom extends DurableObject<Env> {
  private lobbyWork: Promise<unknown> = Promise.resolve();
  // A restart may release waiting pads, but cannot revive readiness for a newly formed lineup.
  private parties = new Map<string, Party>();

  queue(player: Player): Promise<QueueAnswer> { return this.inOrder(() => this.enqueue(player)); }
  leaveQueue(playerId: string): Promise<QueueAnswer | { status: 'left' }> { return this.inOrder(() => this.dequeue(playerId)); }

  async privateSpot(player: Player, hub: string, pad: number, action: PrivateAction) {
    const state = await this.load();
    const playing = this.seatOf(state, player.playerId);
    if (playing && state.privateMatches?.[hub] === playing.room) return this.privateTicket(state, playing);
    // A slow hub cannot hold up other hubs' admissions, queue polls or match cleanup.
    if (!state.hubs[hub]) return { status: 'off-spot' } as const;
    const sampledAt = Date.now();
    const positions = await hubStub(this.env, hub).playersOnSpots(true);
    const entry = await this.inOrder(() => this.visitSpot(player, hub, pad, action, positions, sampledAt));
    if (entry.status !== 'start') return entry;

    const { room, map, places, seats } = entry;
    try {
      await matchStub(this.env, room).open(room, [], map, places);
    } catch (error) {
      await this.matchClosed(room);
      throw error;
    }
    const opened = await this.inOrder(async () => {
      const latest = await this.load();
      if (latest.privateMatches?.[hub] !== room || !latest.opening?.[room]) return false;
      delete latest.opening[room];
      if (latest.courts) delete latest.courts[hub];
      await this.save(latest);
      return true;
    });
    return opened ? this.seatTicket(room, seats.find(p => p.playerId === player.playerId)!) : { status: 'off-spot' } as const;
  }

  async fieldMatch(hub: string): Promise<string | null> {
    const state = await this.load();
    const room = state.privateMatches?.[hub];
    return room && !state.opening?.[room] ? room : null;
  }

  leavePrivate(playerId: string, hub: string) {
    return this.inOrder(async () => {
      const state = await this.load();
      const playing = this.seatOf(state, playerId);
      if (playing && state.privateMatches?.[hub] === playing.room) return this.privateTicket(state, playing);
      if (this.dropClaims(state, playerId)) await this.save(state);
      return { status: 'left' } as const;
    });
  }

  private privateTicket(state: State, { room, seat }: { room: string; seat: Seat }) {
    return state.opening?.[room] ? { status: 'opening' } as const : this.seatTicket(room, seat);
  }

  private dropClaims(state: State, playerId: string): boolean {
    let changed = false;
    for (const [hub, court] of Object.entries(state.courts ?? {})) {
      changed = this.keepWinners(state, hub, court, w => w.playerId !== playerId) || changed;
    }
    for (const [hub, party] of this.parties) {
      const claims = party.claims.filter(p => p.playerId !== playerId);
      if (claims.length !== party.claims.length) {
        party.claims = claims;
        resetReady(party);
      }
      pruneParty(party, Date.now());
      if (!party.claims.length) this.parties.delete(hub);
    }
    return changed;
  }

  private keepWinners(state: State, hub: string, court: CourtHold, keep: (winner: CourtHold['winners'][number]) => boolean): boolean {
    const winners = court.winners.filter(keep);
    if (winners.length === court.winners.length) return false;
    if (winners.length) court.winners = winners;
    else delete state.courts![hub];
    const party = this.parties.get(hub);
    if (party) {
      party.claims = party.claims.filter(c => teamOf(c.pad) !== court.team || winners.some(w => w.playerId === c.playerId));
      resetReady(party);
    }
    return true;
  }

  private async visitSpot(player: Player, hub: string, pad: number, action: PrivateAction, positions: Record<string, number>, sampledAt: number) {
    const state = await this.load();
    const playing = this.seatOf(state, player.playerId);
    const current = state.privateMatches?.[hub];
    if (playing && current === playing.room) return this.privateTicket(state, playing);
    const now = Date.now();
    const party = this.parties.get(hub);
    if (now - sampledAt >= QUEUE_STALE_MS || (party && sampledAt < party.sampledAt)) return { status: 'checking' } as const;
    if (!state.hubs[hub] || !Object.hasOwn(positions, player.playerId)) return { status: 'off-spot' } as const;
    if (current || playing) return positions[player.playerId] === pad ? { status: 'busy' } as const : { status: 'off-spot' } as const;
    let court = state.courts?.[hub];
    if (party) pruneParty(party, now, positions, court);
    if (court && now >= court.returnBy && this.keepWinners(state, hub, court, w => !!party?.claims.some(c => c.playerId === w.playerId))) {
      await this.save(state);
      court = state.courts?.[hub];
    }
    const winner = court?.winners.find(w => w.playerId === player.playerId);
    if (winner ? winner.pad !== pad : positions[player.playerId] !== pad) return { status: 'off-spot' } as const;
    if (court && !winner && teamOf(pad) === court.team) return { status: 'held', nextTeam: court.team === 0 ? 1 : 0 } as const;
    const waiting = party?.claims.length ? party : newParty();
    waiting.sampledAt = sampledAt;
    if (!updateParty(waiting, player, pad, action, now, court)) return { status: 'taken' } as const;
    this.parties.set(hub, waiting);
    const wasQueued = state.queue.some(p => p.playerId === player.playerId);
    if (wasQueued) state.queue = state.queue.filter(p => p.playerId !== player.playerId);
    const slots = startingSlots(waiting, now, court);
    if (!slots) {
      if (wasQueued) await this.save(state);
      return {
        status: 'waiting',
        lineup: waiting.lineup,
        roster: [
          ...(court?.winners.filter(w => !waiting.claims.some(c => c.playerId === w.playerId)).map(({ pad, name }) => ({ pad, name, ready: false })) ?? []),
          ...waiting.claims.map(({ pad, name, ready }) => ({ pad, name, ready })),
        ],
        bots: waiting.bots.map((bots, team) => court?.team === team ? court.bots : bots),
        winnerTeam: court?.team,
        filling: waiting.readySince !== undefined,
      } as const;
    }

    const room = `match-${crypto.randomUUID()}`;
    const map = court?.map ?? this.nextMap(state);
    const places = slots.flatMap((id, slot) => id !== undefined ? [{ playerId: id, slot }] : []);
    const seats = places.flatMap(({ playerId, slot }) => {
      const p = waiting.claims.find(c => c.playerId === playerId);
      return p ? [{ playerId: p.playerId, name: p.name, team: slot % TEAMS, map, pad: p.pad }] : [];
    });
    state.privateMatches ??= {};
    state.opening ??= {};
    state.privateMatches[hub] = room;
    state.opening[room] = now + JOIN_DEADLINE_MS;
    state.matches[room] = seats;
    await this.save(state);
    this.parties.delete(hub);
    return { status: 'start', room, map, places, seats } as const;
  }

  private nextMap(state: State): string {
    // Matches take the fields in turn, the tournament one first.
    state.matchesMade ??= 0;
    return MAPS[state.matchesMade++ % MAPS.length].id;
  }

  // Hub reports and matchmaking change the same stored record.
  private inOrder<T>(action: () => Promise<T>): Promise<T> {
    const run = this.lobbyWork.then(action);
    this.lobbyWork = run.catch(() => {});
    return run;
  }

  private async enqueue(player: Player): Promise<QueueAnswer> {
    let state = await this.load();
    const now = Date.now();
    const playing = this.seatOf(state, player.playerId);
    // Asking again while a match is live is how a dropped player gets a fresh ticket back into it.
    if (playing) return state.opening?.[playing.room]
      ? { status: 'queued', waiting: 0, needed: TEAM_SIZE * TEAMS }
      : this.seatTicket(playing.room, playing.seat);

    this.dropClaims(state, player.playerId);
    state.queue = state.queue.filter((p) => now - p.seenAt < QUEUE_STALE_MS);
    const mine = state.queue.find((p) => p.playerId === player.playerId);
    if (mine) { mine.queuedAt ??= now; mine.seenAt = now; }
    else state.queue.push({ ...player, seenAt: now, queuedAt: now });

    const needed = TEAM_SIZE * TEAMS;
    if (state.queue.length < needed) {
      const first = state.queue[0];
      await this.save(state);
      // Try the oldest waiter first so frequent polls cannot jump the line.
      if (first.playerId === player.playerId) {
        const privateRooms = new Set(Object.values(state.privateMatches ?? {}));
        for (const [room, seats] of Object.entries(state.matches)) {
          if (privateRooms.has(room) || !seats.length || seats.length >= needed) continue;
          let team: number | null;
          try { team = await matchStub(this.env, room).reserve(player.playerId); }
          catch { continue; }
          if (team === null) continue;
          const latest = await this.load();
          if (!latest.matches[room]) continue;
          const seat = { ...player, team, map: seats[0].map };
          latest.matches[room].push(seat);
          latest.queue = latest.queue.filter(p => p.playerId !== player.playerId);
          await this.save(latest);
          return this.seatTicket(room, seat);
        }
      }
      if (now - (first.queuedAt ?? now) < QUEUE_BOT_FILL_MS) return { status: 'queued', waiting: state.queue.length, needed };
      state = await this.load();
    }
    const room = `match-${crypto.randomUUID()}`;
    const map = this.nextMap(state);
    const seats: Seat[] = state.queue.splice(0, needed).map((p, i) => ({ playerId: p.playerId, name: p.name, team: i % TEAMS, map }));
    state.matches[room] = seats;
    await this.save(state);
    // The room starts its join deadline before anything else that could fail, so no match is left without one.
    try {
      await matchStub(this.env, room).open(room, seats.map((s) => s.playerId), map);
    } catch (error) {
      // A room that never opened has no join deadline, so its seats would be held for good.
      const latest = await this.load();
      delete latest.matches[room];
      await this.save(latest);
      throw error;
    }
    await this.record(room, seats, now);
    const seat = seats.find((s) => s.playerId === player.playerId);
    return seat ? this.seatTicket(room, seat) : { status: 'queued', waiting: state.queue.length, needed };
  }

  private async dequeue(playerId: string): Promise<QueueAnswer | { status: 'left' }> {
    const state = await this.load();
    // Another player's request can make the match between our last poll and Cancel.
    const playing = this.seatOf(state, playerId);
    if (playing && !state.opening?.[playing.room]) return this.seatTicket(playing.room, playing.seat);
    state.queue = state.queue.filter((p) => p.playerId !== playerId);
    await this.save(state);
    return { status: 'left' };
  }

  /** New arrivals go to the fullest hub with space, so hubs feel busy. */
  joinHub(player: Player, returning?: string): Promise<{ room: string; ticket: string; courtPad?: number }> {
    return this.inOrder(() => this.assignHub(player, returning));
  }

  private async assignHub(player: Player, returning?: string) {
    const state = await this.load();
    const now = Date.now();
    for (const hub of Object.values(state.hubs)) {
      for (const [id, until] of Object.entries(hub.reserved)) if (until < now) delete hub.reserved[id];
    }
    const hubs = Object.keys(state.hubs).map(room => {
      const hub = state.hubs[room], match = state.privateMatches?.[room];
      return { room, people: new Set([...hub.members, ...Object.keys(hub.reserved), ...(match ? state.matches[match] ?? [] : []).map(s => s.playerId)]) };
    });
    const already = hubs.find(h => h.people.has(player.playerId));
    const fullest = hubs.filter(h => h.people.size < HUB_CAPACITY).sort((a, b) => b.people.size - a.people.size)[0];
    const previous = returning && Number(new RegExp(`^hub-${REGION}-([1-9]\\d*)$`).exec(returning)?.[1]);
    // A match can empty its hub. An already allocated room can be opened again, but never bypass its capacity.
    const home = returning && previous && previous <= state.hubsMade && (!state.hubs[returning] ||
      hubs.some(h => h.room === returning && (h.people.has(player.playerId) || h.people.size < HUB_CAPACITY))) ? returning : null;
    const room = already?.room ?? home ?? fullest?.room ?? `hub-${REGION}-${++state.hubsMade}`;
    state.hubs[room] ??= { members: [], reserved: {} };
    // The place is held for as long as the ticket lives, so a rush cannot overfill one hub.
    state.hubs[room].reserved[player.playerId] = now + TICKET_TTL_MS;
    await this.save(state);
    const ticket = await issueTicket({ ...player, kind: 'hub', room, team: NO_TEAM }, this.env.SIGNING_SECRET);
    const court = state.courts?.[room];
    const courtPad = court && (now < court.returnBy || this.parties.get(room)?.claims.some(c => c.playerId === player.playerId && now - c.seen < QUEUE_STALE_MS))
      ? court.winners.find(w => w.playerId === player.playerId)?.pad : undefined;
    return { room, ticket, courtPad };
  }

  hubMembers(room: string, members: string[]): Promise<void> {
    return this.inOrder(() => this.updateHubMembers(room, members));
  }

  private async updateHubMembers(room: string, members: string[]): Promise<void> {
    const state = await this.load();
    const hub = (state.hubs[room] ??= { members: [], reserved: {} });
    hub.members = members;
    for (const id of members) delete hub.reserved[id];
    if (!members.length && !Object.keys(hub.reserved).length && !state.privateMatches?.[room]) {
      delete state.hubs[room];
      if (state.courts) delete state.courts[room];
      this.parties.delete(room);
    }
    await this.save(state);
  }

  release(room: string, playerId: string): Promise<void> {
    return this.inOrder(async () => {
      const state = await this.load();
      if (state.matches[room]) state.matches[room] = state.matches[room].filter(s => s.playerId !== playerId);
      await this.save(state);
    });
  }

  matchClosed(room: string, result?: MatchResult): Promise<void> {
    return this.inOrder(async () => {
      const state = await this.load();
      for (const [hub, current] of Object.entries(state.privateMatches ?? {})) {
        if (current !== room) continue;
        delete state.privateMatches![hub];
        const team = result?.score.indexOf(ROUND.points) ?? -1;
        if (!result?.courtSlots || team < 0 || !state.hubs[hub]) continue;
        const returnBy = result.finishedAt + COURT_RETURN_MS;
        const finished = new Set(result.players.filter(p => p.finished).map(p => p.id));
        const seats = (state.matches[room] ?? []).filter(s => finished.has(s.playerId));
        for (const s of seats) state.hubs[hub].reserved[s.playerId] = returnBy;
        // Matches already open during a rollout may not have saved their original hub pads.
        if (seats.some(s => s.pad === undefined)) continue;
        const winners = seats.flatMap(({ playerId, name, pad }) => pad !== undefined && teamOf(pad) === team ? [{ playerId, name, pad }] : []);
        const bots = result.courtSlots.filter(slot => slot % TEAMS === team).length - winners.length;
        (state.courts ??= {})[hub] = { team, map: result.field, bots, winners, returnBy };
      }
      delete state.matches[room];
      if (state.opening) delete state.opening[room];
      await this.save(state);
    });
  }

  private seatOf(state: State, playerId: string) {
    for (const [room, seats] of Object.entries(state.matches)) {
      const seat = seats.find((s) => s.playerId === playerId);
      if (seat) return { room, seat };
    }
    return null;
  }

  private async seatTicket(room: string, seat: Seat): Promise<QueueAnswer> {
    const ticket = await issueTicket({ playerId: seat.playerId, name: seat.name, kind: 'match', room, team: seat.team, map: seat.map }, this.env.SIGNING_SECRET);
    return { status: 'matched', room, team: seat.team, map: seat.map, ticket };
  }

  /** Saving the same match again changes nothing. */
  private async record(room: string, seats: Seat[], now: number): Promise<void> {
    await this.env.DB.batch([
      this.env.DB.prepare('INSERT OR IGNORE INTO matches (id, region, mode, created_at) VALUES (?, ?, \'standard\', ?)').bind(room, REGION, now),
      ...seats.map((s) => this.env.DB.prepare('INSERT OR IGNORE INTO match_players (match_id, player_id, team) VALUES (?, ?, ?)').bind(room, s.playerId, s.team)),
    ]);
  }

  private async load(): Promise<State> {
    const state = (await this.ctx.storage.get<State>('lobby')) ?? { queue: [], matches: {}, hubs: {}, hubsMade: 0 };
    // A restart between reservation and the MatchRoom call must not strand a private room.
    for (const [hub, room] of Object.entries(state.privateMatches ?? {})) {
      const deadline = state.opening?.[room];
      if (deadline !== undefined && deadline <= Date.now()) {
        delete state.opening![room];
        delete state.matches[room];
        delete state.privateMatches![hub];
      }
    }
    return state;
  }

  private async save(state: State): Promise<void> {
    await this.ctx.storage.put('lobby', state);
  }
}
