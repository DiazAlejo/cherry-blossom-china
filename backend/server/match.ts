import { JOIN_DEADLINE_MS, LOBBY_RETRY_MS, RATES, RECONNECT_MS, ROUND, TEAM_SIZE, TEAMS, VESTS, matchVest, type RoomKind } from '../shared/config.ts';
import { MAPS, mapOf } from '../shared/maps.ts';
import { BUTTON, matchBounds, type Bounds } from '../shared/movement.ts';
import { PHASE, POINT_REASON, type ClientMessage } from '../shared/protocol.ts';
import { Combat } from './combat.ts';
import { decidePoint, matchSpawn, newMatch, phaseDue, remaining, roundStatus, startCountdown, stepClimbs } from './match-rules.ts';
import { saveResult, type MatchResult } from './results.ts';
import { Room, type Member } from './room.ts';
import { lobbyStub } from './rooms.ts';
import type { Ticket } from './tokens.ts';

const HZ = RATES.match.tickHz;
const HOLD_GRACE = Math.ceil(HZ / 4);
type SavedResult = MatchResult | 'settled';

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
  private combat = new Combat(HZ, this.map);
  private controlAt = new Map<number, number>();
  private totals = new Map<string, { id: string; team: number; tags: number; bells: number }>();
  private startedAt = 0;
  private resultReady = false;
  private settling: Promise<void> | null = null;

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
    if (saved.closed || await this.ctx.storage.get<SavedResult>('result') || saved.gone.includes(id) || (saved.away[id] ?? Infinity) < Date.now()) return false;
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
  /** Only standing players block movement. */
  protected bounds(playerId: string): Bounds {
    const others = () => (this.members.get(playerId)?.out ? [] : this.present().filter((m) => m.playerId !== playerId && !m.out).map((m) => m.authority.state));
    return { ...matchBounds(this.map), others };
  }
  protected override mapIndex() { return MAPS.indexOf(this.map); }

  private build(id: string): void {
    const map = mapOf(id);
    if (map === this.map) return;
    this.map = map;
    this.combat = new Combat(HZ, map);
  }

  protected connected(member: Member): void {
    const { playerId: id, team } = member;
    if (!this.totals.has(id)) this.totals.set(id, { id, team, tags: 0, bells: 0 });
    this.ctx.waitUntil(this.load().then((saved) => this.startIfReady(saved)));
  }

  protected disconnected(member: Member): void {
    this.match.climbs.delete(member.slot);
    this.controlAt.delete(member.slot);
    member.authority.state = { ...member.authority.state, held: 0 };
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
    return { phase: this.match.phase, remainingMs: remaining(this.match.ends, this.tickCount, HZ), match: roundStatus(this.match, this.tickCount, HZ) };
  }

  protected override advance(member: Member, dt: number): void {
    const live = this.match.phase === PHASE.live && !member.out;
    const ack = member.authority.ackSeq;
    member.authority.advance(dt, !live ? 'discard' : this.match.climbs.has(member.slot) ? 'hold' : 'move');
    if (live && ack !== member.authority.ackSeq) this.controlAt.set(member.slot, this.tickCount + 1);
  }

  protected override snapshot(member: Member) {
    const climb = this.match.climbs.get(member.slot);
    return { ...super.snapshot(member), climb: climb === undefined ? undefined : climb / HZ };
  }

  protected override shouldTick(): boolean { return this.match.phase !== PHASE.matchEnd && super.shouldTick(); }

  private recordStep(): void {
    for (const member of this.present()) {
      // A climb changes the pose without movement input. Older poses must stay unchanged for rewound tags.
      member.history.record(this.tickCount, { ...member.authority.state });
    }
  }

  private tellPhase(): void { this.broadcast({ type: 'phase', ...this.phase() }); }

  private resetPoint(): void {
    this.combat.resetRound();
    this.controlAt.clear();
    for (const m of this.members.values()) {
      m.authority.place(this.spawn(m.team, m.slot));
      m.history.clear();
      m.out = null;
    }
  }

  protected override afterStep(): void {
    const { match, tickCount: tick } = this;
    if (match.phase === PHASE.roundEnd && match.score.includes(ROUND.points) && !this.resultReady) return;
    if (phaseDue(match, tick, HZ)) {
      if (match.phase === PHASE.countdown) this.resetPoint();
      this.tellPhase();
      return;
    }
    const present = this.present();
    const standing = () => present.filter((m) => !m.out).map((m) => ({
      slot: m.slot, team: m.team, state: m.authority.state,
      holding: !!(m.authority.state.held & BUTTON.climb) && tick - (this.controlAt.get(m.slot) ?? -Infinity) < HOLD_GRACE,
    }));
    if (match.phase === PHASE.live) {
      stepClimbs(match, standing(), this.map.fx, HZ);
      this.recordStep();
      const targets = present.filter((m) => !m.out).map((m) => ({ slot: m.slot, team: m.team, state: m.authority.state, history: m.history }));
      for (const hit of this.combat.step(tick, targets)) {
        const member = present.find((m) => m.slot === hit.slot)!;
        const by = [...this.members.values()].find((m) => m.slot === hit.by);
        if (by) this.totals.get(by.playerId)!.tags++;
        match.climbs.delete(member.slot);
        member.out = { type: 'hit', ...hit };
        this.broadcast(member.out);
      }
    } else if (match.phase === PHASE.countdown || match.phase === PHASE.waiting) this.combat.step(tick, []);
    if (!decidePoint(match, standing(), tick, HZ, this.map.fx)) return;
    if (match.phase === PHASE.roundEnd) {
      if (match.reason === POINT_REASON.bell) {
        const ringer = present.find((m) => m.slot === match.ringer)!;
        this.totals.get(ringer.playerId)!.bells++;
      }
      if (match.score.includes(ROUND.points)) this.finish(present);
    }
    this.tellPhase();
  }

  private finish(present: Member[]): void {
    const completed = new Set(present.map((m) => m.playerId));
    const players = [...this.totals.values()].map((p) => ({ ...p, finished: completed.has(p.id) }));
    const record = async () => {
      const { room } = await this.load();
      const result: MatchResult = { room, field: this.map.id, score: [...this.match.score], startedAt: this.startedAt, finishedAt: Date.now(), players };
      // The result and its retry alarm must survive together, even if the last socket closes before D1 responds.
      await this.ctx.storage.transaction(async (tx) => {
        await tx.put('result', result);
        await tx.setAlarm(Date.now() + LOBBY_RETRY_MS);
      });
      await this.retry(() => this.settleResult(result));
    };
    this.ctx.waitUntil(record());
  }

  private async settleResult(result: MatchResult): Promise<void> {
    if (this.settling) return this.settling;
    this.settling = (async () => {
      await saveResult(this.env.DB, result);
      await lobbyStub(this.env).matchClosed(result.room);
      await this.ctx.storage.put('result', 'settled');
      this.resultReady = true;
    })();
    try { await this.settling; } finally { this.settling = null; }
  }

  protected override shot(member: Member, shot: Extract<ClientMessage, { type: 'shot' }>): void {
    if (!this.canUseBlaster(member)) return;
    const arrived = this.tickCount;
    member.authority.after(() => {
      // A shot that arrives during the countdown or after a tag is late, not hostile: it is ignored.
      if (!this.canUseBlaster(member)) return;
      const { slot, team } = member;
      const { state } = member.authority;
      if (!this.combat.fire({ slot, team, state }, shot, this.tickCount, arrived)) return;
      const { blaster, yaw, pitch } = shot;
      this.broadcast({ type: 'fired', slot, blaster, ...this.combat.eyeOf(state), yaw, pitch });
    });
  }

  protected override reload(member: Member): void {
    // Behind the inputs like a shot, or it would overtake the shot before it.
    if (!this.canUseBlaster(member)) return;
    member.authority.after(() => {
      if (this.canUseBlaster(member)) this.combat.reload(member.slot, this.tickCount);
    });
  }

  /** Allowed before the match is live, so a player can start it with the blaster they want. */
  protected override swap(member: Member, blaster: number): void {
    const allowed = () => this.canUseBlaster(member) || this.match.phase === PHASE.waiting || this.match.phase === PHASE.countdown;
    if (allowed()) member.authority.after(() => { if (allowed()) this.combat.swap(member.slot, blaster, this.tickCount); });
  }

  private canUseBlaster(member: Member): boolean {
    return this.match.phase === PHASE.live && !member.out && !this.match.climbs.has(member.slot);
  }

  /** Lapsed places are handled here rather than in the loop, which is stopped when nobody is connected. */
  override async alarm(): Promise<void> {
    const result = await this.ctx.storage.get<SavedResult>('result');
    if (result && result !== 'settled') await this.retry(() => this.settleResult(result));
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
        if (member) { this.combat.forget(member.slot); this.forget(member); }
      }
      saved.closed = !saved.present.length && !Object.keys(saved.away).length;
      // Saved before calling out: a reconnect handled during those calls must not be overwritten.
      await this.save(saved);
    }

    await this.retry(() => this.tellLobby(saved));
    // Those who did arrive are not left waiting for ones who never will.
    this.startIfReady(await this.load());
  }

  private async retry(action: () => Promise<void>): Promise<void> {
    try { await action(); }
    catch {
      const due = (await this.ctx.storage.getAlarm()) ?? Infinity;
      await this.ctx.storage.setAlarm(Math.min(due, Date.now() + LOBBY_RETRY_MS));
    }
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
    if (saved.opened && everyoneHere && this.present().length && this.match.phase === PHASE.waiting) {
      this.startedAt = Date.now();
      startCountdown(this.match, this.tickCount, HZ);
      this.resetPoint();
      this.tellPhase();
    }
  }

  private async load(room = ''): Promise<Saved> {
    const saved = (await this.ctx.storage.get<Saved>('match')) ?? { room, map: MAPS[0].id, present: [], away: {}, gone: [], closed: false, opened: false };
    saved.room ||= room;
    return saved;
  }

  private async save(saved: Saved): Promise<void> {
    await this.ctx.storage.transaction(async (tx) => {
      await tx.put('match', saved);
      const times = saved.closed ? [] : Object.values(saved.away);
      if (!saved.closed && saved.present.length) times.push(Date.now() + RECONNECT_MS);
      const result = await tx.get<SavedResult>('result');
      if (result && result !== 'settled') times.push(Date.now() + LOBBY_RETRY_MS);
      if (times.length) await tx.setAlarm(Math.min(...times));
      else await tx.deleteAlarm();
    });
  }
}
