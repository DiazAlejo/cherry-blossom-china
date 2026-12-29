import { DurableObject } from 'cloudflare:workers';
import { HUB_CAPACITY, NO_TEAM, QUEUE_BOT_FILL_MS, QUEUE_STALE_MS, REGION, TEAM_SIZE, TEAMS, TICKET_TTL_MS } from '../shared/config.ts';
import { MAPS } from '../shared/maps.ts';
import type { Env } from './env.ts';
import { matchStub } from './rooms.ts';
import { issueTicket } from './tokens.ts';

export interface Player { playerId: string; name: string }
export type QueueAnswer =
  | { status: 'queued'; waiting: number; needed: number }
  | { status: 'matched'; room: string; team: number; map: string; ticket: string };

interface Seat extends Player { team: number; map: string }
interface State {
  queue: (Player & { seenAt: number; queuedAt?: number })[];
  matches: Record<string, Seat[]>;
  hubs: Record<string, { members: string[]; reserved: Record<string, number> }>;
  hubsMade: number;
  matchesMade?: number;
}

/** One per region: the match queue and which hub a player goes to. */
export class LobbyRoom extends DurableObject<Env> {
  private queueWork: Promise<unknown> = Promise.resolve();

  queue(player: Player): Promise<QueueAnswer> { return this.inOrder(() => this.enqueue(player)); }
  leaveQueue(playerId: string): Promise<QueueAnswer | { status: 'left' }> { return this.inOrder(() => this.dequeue(playerId)); }

  private inOrder<T>(action: () => Promise<T>): Promise<T> {
    const run = this.queueWork.then(action);
    this.queueWork = run.catch(() => {});
    return run;
  }

  private async enqueue(player: Player): Promise<QueueAnswer> {
    let state = await this.load();
    const now = Date.now();
    const playing = this.seatOf(state, player.playerId);
    // Asking again while a match is live is how a dropped player gets a fresh ticket back into it.
    if (playing) return this.seatTicket(playing.room, playing.seat);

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
        for (const [room, seats] of Object.entries(state.matches)) {
          if (!seats.length || seats.length >= needed) continue;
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
    // Matches take the fields in turn, the tournament one first.
    state.matchesMade ??= 0;
    const map = MAPS[state.matchesMade++ % MAPS.length].id;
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
    if (playing) return this.seatTicket(playing.room, playing.seat);
    state.queue = state.queue.filter((p) => p.playerId !== playerId);
    await this.save(state);
    return { status: 'left' };
  }

  /** New arrivals go to the fullest hub with space, so hubs feel busy. */
  async joinHub(player: Player, returning?: string): Promise<{ room: string; ticket: string }> {
    const state = await this.load();
    const now = Date.now();
    for (const hub of Object.values(state.hubs)) {
      for (const [id, until] of Object.entries(hub.reserved)) if (until < now) delete hub.reserved[id];
    }
    const size = (hub: State['hubs'][string]) => new Set([...hub.members, ...Object.keys(hub.reserved)]).size;
    const hubs = Object.entries(state.hubs);
    const already = hubs.find(([, h]) => h.members.includes(player.playerId) || player.playerId in h.reserved);
    const fullest = hubs.filter(([, h]) => size(h) < HUB_CAPACITY).sort(([, a], [, b]) => size(b) - size(a))[0];
    const previous = returning && Number(new RegExp(`^hub-${REGION}-([1-9]\\d*)$`).exec(returning)?.[1]);
    // A match can empty its hub. An already allocated room can be opened again, but never bypass its capacity.
    const home = returning && previous && previous <= state.hubsMade && (!state.hubs[returning] || size(state.hubs[returning]) < HUB_CAPACITY) ? returning : null;
    const room = already?.[0] ?? home ?? fullest?.[0] ?? `hub-${REGION}-${++state.hubsMade}`;
    state.hubs[room] ??= { members: [], reserved: {} };
    // The place is held for as long as the ticket lives, so a rush cannot overfill one hub.
    state.hubs[room].reserved[player.playerId] = now + TICKET_TTL_MS;
    await this.save(state);
    const ticket = await issueTicket({ ...player, kind: 'hub', room, team: NO_TEAM }, this.env.SIGNING_SECRET);
    return { room, ticket };
  }

  async hubMembers(room: string, members: string[]): Promise<void> {
    const state = await this.load();
    const hub = (state.hubs[room] ??= { members: [], reserved: {} });
    hub.members = members;
    for (const id of members) delete hub.reserved[id];
    if (!members.length && !Object.keys(hub.reserved).length) delete state.hubs[room];
    await this.save(state);
  }

  async release(room: string, playerId: string): Promise<void> {
    const state = await this.load();
    if (state.matches[room]) state.matches[room] = state.matches[room].filter((s) => s.playerId !== playerId);
    await this.save(state);
  }

  async matchClosed(room: string): Promise<void> {
    const state = await this.load();
    delete state.matches[room];
    await this.save(state);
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
      this.env.DB.prepare('INSERT OR IGNORE INTO matches (id, region, mode, created_at) VALUES (?, ?, ?, ?)').bind(room, REGION, 'standard', now),
      ...seats.map((s) => this.env.DB.prepare('INSERT OR IGNORE INTO match_players (match_id, player_id, team) VALUES (?, ?, ?)').bind(room, s.playerId, s.team)),
    ]);
  }

  private async load(): Promise<State> {
    return (await this.ctx.storage.get<State>('lobby')) ?? { queue: [], matches: {}, hubs: {}, hubsMade: 0 };
  }

  private async save(state: State): Promise<void> {
    await this.ctx.storage.put('lobby', state);
  }
}
