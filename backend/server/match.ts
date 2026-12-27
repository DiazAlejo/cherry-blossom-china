import { JOIN_DEADLINE_MS, LOBBY_RETRY_MS, RATES, RECONNECT_MS, TEAM_SIZE, TEAMS, VESTS, matchVest, type RoomKind } from '../shared/config.ts';
import { MAPS, mapOf } from '../shared/maps.ts';
import { matchBounds, type Bounds } from '../shared/movement.ts';
import { PHASE, type ClientMessage } from '../shared/protocol.ts';
import { Combat } from './combat.ts';
import { matchSpawn, newMatch, startCountdown, tickMatch } from './match-rules.ts';
import { Room, type Member } from './room.ts';
import { lobbyStub } from './rooms.ts';
import type { Ticket } from './tokens.ts';

interface Saved {
  room: string;
  /** The field's id, chosen by the lobby. */
  map: string;
  /** Connected players, kept so that a restart of this room, which drops them silently, can be noticed. */
  present: string[];
  /** Players with a place who are not connected, and when that place lapses. */
  away: Record<string, number>;
  /** Players whose place lapsed; a ticket issued just before must not let them back. */
  gone: string[];
  closed: boolean;
  /** Set once the lobby has named everyone with a place; until then nobody can tell who is still missing. */
  opened: boolean;
}

export class MatchRoom extends Room {
  protected readonly kind: RoomKind = 'match';
  private match = newMatch();
  private map = MAPS[0];
  private combat = new Combat(RATES.match.tickHz, this.map);

  /** Called once by the lobby. Places are saved so they outlast a restart of this room. */
  async open(room: string, playerIds: string[], map: string): Promise<void> {
    const saved = await this.load(room);
    saved.map = map;
    this.build(map);
    const deadline = Date.now() + JOIN_DEADLINE_MS;
    for (const id of playerIds) if (!saved.present.includes(id)) saved.away[id] = deadline;
    saved.opened = true;
    await this.save(saved);
    this.startIfReady(saved);
  }

  protected async admit(ticket: Ticket): Promise<boolean> {
    const saved = await this.load(ticket.room);
    const id = ticket.playerId;
    if (saved.closed || saved.gone.includes(id) || (saved.away[id] ?? Infinity) < Date.now()) return false;
    if (!this.members.has(id) && this.members.size >= TEAM_SIZE * TEAMS) return false;
    // A restarted room has forgotten which field it is on.
    this.build(saved.map);
    delete saved.away[id];
    if (!saved.present.includes(id)) saved.present.push(id);
    await this.save(saved);
    return true;
  }

  protected spawn(team: number, slot: number) { return matchSpawn(team, slot, this.map); }
  protected override shownVest(picked: number) { return VESTS.findIndex((v) => v === matchVest(VESTS[picked])); }
  /** Standing players block each other; one who is out walks off through everybody. */
  protected bounds(playerId: string): Bounds {
    const others = () => (this.members.get(playerId)?.out ? [] : this.present().filter((m) => m.playerId !== playerId && !m.out).map((m) => m.authority.state));
    return { ...matchBounds(this.map), others };
  }
  protected override mapIndex() { return MAPS.indexOf(this.map); }

  private build(id: string): void {
    const map = mapOf(id);
    if (map === this.map) return;
    this.map = map;
    this.combat = new Combat(RATES.match.tickHz, map);
  }

  protected connected(): void {
    this.ctx.waitUntil(this.load().then((saved) => this.startIfReady(saved)));
  }

  protected disconnected(member: Member): void {
    this.broadcast({ type: 'left', slot: member.slot });
    this.ctx.waitUntil((async () => {
      const saved = await this.load();
      if (member.socket) return;
      saved.present = saved.present.filter((id) => id !== member.playerId);
      saved.away[member.playerId] = Date.now() + RECONNECT_MS;
      await this.save(saved);
    })());
  }

  protected phase() {
    return { phase: this.match.phase, remainingMs: Math.max(0, this.match.phaseEndsAt - Date.now()) };
  }

  protected override afterStep(): void {
    if (tickMatch(this.match, Date.now())) this.broadcast({ type: 'phase', ...this.phase() });
    const standing = this.present().filter((m) => !m.out);
    const targets = standing.map((m) => ({ slot: m.slot, team: m.team, state: m.authority.state, history: m.history }));
    for (const hit of this.combat.step(this.tickCount, targets)) {
      const member = standing.find((m) => m.slot === hit.slot)!;
      member.out = { type: 'hit', ...hit };
      this.broadcast(member.out);
    }
  }

  protected override shot(member: Member, shot: Extract<ClientMessage, { type: 'shot' }>): void {
    const arrived = this.tickCount;
    member.authority.after(() => {
      // A shot that arrives during the countdown or after a tag is late, not hostile: it is ignored.
      if (this.match.phase !== PHASE.live || member.out) return;
      const { slot, team } = member;
      const { state } = member.authority;
      if (!this.combat.fire({ slot, team, state }, shot, this.tickCount, arrived)) return;
      const { blaster, yaw, pitch } = shot;
      this.broadcast({ type: 'fired', slot, blaster, ...this.combat.eyeOf(state), yaw, pitch });
    });
  }

  protected override reload(member: Member): void {
    // Behind the inputs like a shot, or it would overtake the shot before it.
    member.authority.after(() => {
      if (this.match.phase === PHASE.live && !member.out) this.combat.reload(member.slot, this.tickCount);
    });
  }

  /** Allowed before the match is live, so a player can start it with the blaster they want. */
  protected override swap(member: Member, blaster: number): void {
    member.authority.after(() => { if (!member.out) this.combat.swap(member.slot, blaster, this.tickCount); });
  }

  /** Lapsed places are handled here rather than in the loop, which is stopped when nobody is connected. */
  override async alarm(): Promise<void> {
    const saved = await this.load();
    if (!saved.closed) {
      const now = Date.now();
      for (const id of saved.present.filter((id) => !this.members.get(id)?.socket)) {
        saved.present = saved.present.filter((other) => other !== id);
        saved.away[id] = now + RECONNECT_MS;
      }
      for (const id of Object.keys(saved.away).filter((id) => saved.away[id] <= now)) {
        delete saved.away[id];
        saved.gone.push(id);
        const member = this.members.get(id);
        if (member) this.forget(member);
      }
      saved.closed = !saved.present.length && !Object.keys(saved.away).length;
      // Saved before calling out: a reconnect handled during those calls must not be overwritten.
      await this.save(saved);
    }

    try {
      await this.tellLobby(saved);
    } catch {
      const due = (await this.ctx.storage.getAlarm()) ?? Infinity;
      await this.ctx.storage.setAlarm(Math.min(due, Date.now() + LOBBY_RETRY_MS));
    }
    // Those who did arrive are not left waiting for ones who never will.
    this.startIfReady(await this.load());
  }

  /** Says everything the lobby should know, not only what just changed, so that a failed call can simply be repeated. */
  private async tellLobby(saved: Saved): Promise<void> {
    const lobby = lobbyStub(this.env);
    if (saved.closed) {
      this.members.clear();
      await lobby.matchClosed(saved.room);
      return;
    }
    for (const id of saved.gone) await lobby.release(saved.room, id);
  }

  private startIfReady(saved: Saved): void {
    const everyoneHere = !Object.keys(saved.away).length && saved.present.every((id) => this.members.get(id)?.socket);
    if (saved.opened && everyoneHere && this.present().length && startCountdown(this.match, Date.now())) {
      this.broadcast({ type: 'phase', ...this.phase() });
    }
  }

  private async load(room = ''): Promise<Saved> {
    const saved = (await this.ctx.storage.get<Saved>('match')) ?? { room, map: MAPS[0].id, present: [], away: {}, gone: [], closed: false, opened: false };
    saved.room ||= room;
    return saved;
  }

  private async save(saved: Saved): Promise<void> {
    await this.ctx.storage.put('match', saved);
    const times = Object.values(saved.away);
    if (saved.present.length) times.push(Date.now() + RECONNECT_MS);
    if (times.length && !saved.closed) await this.ctx.storage.setAlarm(Math.min(...times));
    else await this.ctx.storage.deleteAlarm();
  }
}
