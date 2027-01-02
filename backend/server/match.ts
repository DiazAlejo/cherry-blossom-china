import { JOIN_DEADLINE_MS, LOBBY_RETRY_MS, RATES, RECONNECT_MS, ROUND, TEAM_SIZE, TEAMS, VESTS, matchVest, type RoomKind } from '../shared/config.ts';
import { MAPS, mapOf } from '../shared/maps.ts';
import { BUTTON, matchBounds, type Bounds } from '../shared/movement.ts';
import { PHASE, POINT_REASON, quantizeInput, type ClientMessage, type FieldView } from '../shared/protocol.ts';
import { saidStep, type Doing } from '../shared/soldier.ts';
import { Combat } from './combat.ts';
import { MatchBots } from './match-bots.ts';
import { decidePoint, matchSpawn, newMatch, phaseDue, remaining, roundStatus, startCountdown, stepClimbs } from './match-rules.ts';
import { saveResult, type MatchResult } from './results.ts';
import { Room, type Member } from './room.ts';
import { lobbyStub } from './rooms.ts';
import type { Ticket } from './tokens.ts';

const HZ = RATES.match.tickHz;
const SEATS = TEAM_SIZE * TEAMS;
const BOT_NAMES = ['Ari', 'Bo', 'Cleo', 'Dara', 'Emi', 'Finn'];
const HOLD_GRACE = Math.ceil(HZ / 4);
type SavedResult = MatchResult | 'settled';

interface Saved {
  room: string;
  /** The field's id, chosen by the lobby. */
  map: string;
  /** Connected players, kept so that a restart of this room, which drops them silently, can be noticed. */
  present: string[];
  slots: Record<string, number>;
  botFill?: boolean;
  privateSlots?: number[];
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
  private bots = new Map<number, Member>();
  private botPlay: MatchBots | null = null;
  private seats = new Map<string, number>();
  private activeSlots = Array.from({ length: SEATS }, (_, slot) => slot);
  private controlAt = new Map<number, number>();
  private totals = new Map<string, { id: string; team: number; tags: number; bells: number }>();
  private startedAt = 0;
  private resultReady = false;
  private settling: Promise<void> | null = null;

  /** Called once by the lobby. Places are saved so they outlast a restart of this room. */
  async open(room: string, playerIds: string[], map: string, privateSeats?: { playerId: string | null; slot: number }[]): Promise<void> {
    const saved = await this.load(room);
    saved.map = map;
    saved.botFill = !privateSeats && playerIds.length < SEATS;
    saved.privateSlots = privateSeats?.map(p => p.slot);
    this.activeSlots = saved.privateSlots ?? this.activeSlots;
    this.build(map);
    const deadline = Date.now() + JOIN_DEADLINE_MS;
    for (const { slot, playerId } of privateSeats ?? playerIds.map((playerId, slot) => ({ playerId, slot }))) {
      if (playerId === null) continue;
      saved.slots[playerId] = slot;
      if (!saved.present.includes(playerId)) saved.away[playerId] = deadline;
    }
    saved.opened = true;
    await this.save(saved);
    this.startIfReady(saved);
  }

  protected async admit(ticket: Ticket): Promise<boolean> {
    const saved = await this.load(ticket.room);
    const id = ticket.playerId;
    if (saved.closed || !saved.opened || saved.gone.includes(id) || await this.ctx.storage.get<SavedResult>('result')
      || (saved.away[id] ?? Infinity) <= Date.now()) return false;
    // Rooms written before fixed slots still know which signed-in players reserved a place.
    if (saved.slots[id] === undefined && (saved.present.includes(id) || id in saved.away)) {
      const used = new Set(Object.values(saved.slots));
      for (let slot = ticket.team; slot < SEATS; slot += TEAMS) if (!used.has(slot)) { saved.slots[id] = slot; break; }
    }
    if (saved.slots[id] === undefined || saved.slots[id] % TEAMS !== ticket.team) return false;
    this.seats.set(id, saved.slots[id]);
    this.activeSlots = saved.privateSlots ?? this.activeSlots;
    // A restarted room has forgotten which field it is on.
    this.build(saved.map);
    delete saved.away[id];
    if (!saved.present.includes(id)) saved.present.push(id);
    await this.save(saved);
    return true;
  }

  /** Reserves an unclaimed bot seat without disturbing the point already underway. */
  async reserve(playerId: string): Promise<number | null> {
    const saved = await this.load();
    if (saved.closed || saved.privateSlots || !this.present().length || !this.bots.size || this.match.score.includes(ROUND.points) || saved.gone.includes(playerId)) return null;
    if (saved.slots[playerId] !== undefined) return saved.slots[playerId] % TEAMS;
    const reserved = new Set(Object.values(saved.slots));
    const slot = [...this.bots.keys()].find(s => !reserved.has(s));
    if (slot === undefined) return null;
    saved.slots[playerId] = slot;
    saved.away[playerId] = Date.now() + JOIN_DEADLINE_MS;
    await this.save(saved);
    return slot % TEAMS;
  }

  protected override seatSlot(ticket: Ticket): number { return this.seats.get(ticket.playerId)!; }

  protected override waitForPoint(member: Member): boolean {
    if (!this.bots.has(member.slot)) return false;
    if (this.match.phase !== PHASE.countdown) return true;
    this.removeBot(member.slot);
    member.authority.place(this.spawn(member.team, member.slot));
    member.history.clear();
    member.out = null;
    return false;
  }

  protected override participants(): Member[] { return [...this.present(), ...this.bots.values()]; }

  protected spawn(team: number, slot: number) { return matchSpawn(team, slot, this.map, this.match.round); }
  protected override shownVest(picked: number) { return VESTS.findIndex((v) => v === matchVest(VESTS[picked])); }
  /** Only standing players block movement. */
  protected bounds(playerId: string): Bounds {
    const others = () => (this.members.get(playerId)?.out ? [] : this.participants().filter((m) => m.playerId !== playerId && !m.out).map((m) => m.authority.state));
    return { ...matchBounds(this.map), others };
  }
  protected override mapIndex() { return MAPS.indexOf(this.map); }

  private build(id: string): void {
    const map = mapOf(id);
    if (map === this.map) return;
    this.map = map;
    this.combat = new Combat(HZ, map);
    this.botPlay = null;
  }

  protected override activate(member: Member): void {
    super.activate(member);
    // After the phase: a page that hears of a countdown starts the point by filling its blasters.
    const kept = this.combat.blasters(member.slot);
    if (kept) this.broadcast({ type: 'blasters', ...kept }, [member]);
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
    if (!member.pending) this.broadcast({ type: 'left', slot: member.slot });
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

  fieldView(): FieldView | null {
    if (!this.present().length && !this.match.score.includes(ROUND.points)) return null;
    return {
      map: this.mapIndex(), round: this.match.round, score: [...this.match.score],
      players: this.participants().filter(m => !m.out).map(m => ({ ...this.snapshot(m), vest: m.vest })),
    };
  }

  protected override advance(member: Member, dt: number): void {
    const live = this.match.phase === PHASE.live && !member.out;
    const ack = member.authority.ackSeq;
    member.authority.advance(dt, !live ? 'discard' : this.match.climbs.has(member.slot) ? 'hold' : 'move');
    if (live && ack !== member.authority.ackSeq) this.controlAt.set(member.slot, this.tickCount + 1);
  }

  protected override snapshot(member: Member) {
    const { latest } = member.history;
    return { ...super.snapshot(member), climb: this.doing(member).climb, step: latest ? saidStep(latest) : undefined };
  }

  /** What a player is doing now, a climb of the bell included, which changes the pose without movement input. */
  private doing(member: Member): Doing {
    const climb = this.match.climbs.get(member.slot);
    return { ...member.authority.state, climb: climb === undefined ? undefined : climb / HZ };
  }

  protected override shouldTick(): boolean {
    return this.match.phase !== PHASE.matchEnd && [...this.members.values()].some(m => m.socket);
  }

  protected override beforeStep(): void {
    if (!this.bots.size || this.match.phase !== PHASE.live) return;
    this.botPlay ??= new MatchBots(this.map, this.combat);
    for (const { member, input, action } of this.botPlay.controls(this.participants(), this.match, this.tickCount, HZ)) {
      this.control(member, { type: 'input', inputs: [quantizeInput(input)] });
      if (action) this.control(member, action);
    }
  }

  private recordStep(): void {
    for (const member of this.participants()) member.history.record(this.tickCount, this.doing(member));
  }

  private tellPhase(): void { this.broadcast({ type: 'phase', ...this.phase() }); }

  private removeBot(slot: number): void {
    this.bots.delete(slot);
    this.combat.forget(slot);
    this.broadcast({ type: 'left', slot });
  }

  private resetPoint(): void {
    this.combat.resetRound();
    this.controlAt.clear();
    this.botPlay?.reset();
    const humans = [...this.members.values()].filter(m => m.socket);
    for (const m of humans) if (this.bots.has(m.slot)) this.removeBot(m.slot);
    const joined: Member[] = [];
    for (const slot of this.activeSlots) {
      if (humans.some(m => m.slot === slot) || this.bots.has(slot)) continue;
      const bot = this.makeMember(`bot:${slot}`, BOT_NAMES[slot], slot % TEAMS, slot);
      bot.bot = true;
      this.bots.set(slot, bot);
      joined.push(bot);
    }
    for (const m of [...this.members.values(), ...this.bots.values()]) {
      m.authority.place(this.spawn(m.team, m.slot));
      m.history.clear();
      m.out = null;
    }
    for (const b of joined) this.broadcast(this.rosterEntry(b));
    for (const m of humans) if (m.pending) this.activate(m);
  }

  protected override afterStep(): void {
    const { match, tickCount: tick } = this;
    // The pages draw every soldier from the step kept here, between points too, so no walk stops in the middle of a step.
    if (match.phase !== PHASE.live) this.recordStep();
    if (match.phase === PHASE.roundEnd && match.score.includes(ROUND.points) && !this.resultReady) return;
    if (phaseDue(match, tick, HZ)) {
      if (match.phase === PHASE.countdown) this.resetPoint();
      this.tellPhase();
      if (match.phase === PHASE.matchEnd) {
        for (const m of this.members.values()) if (m.pending) m.socket?.close(1000, 'match finished');
      }
      return;
    }
    const present = this.participants();
    const standing = () => present.filter((m) => !m.out).map((m) => ({
      slot: m.slot, team: m.team, state: m.authority.state,
      holding: !!(m.authority.state.held & BUTTON.climb) && tick - (this.controlAt.get(m.slot) ?? -Infinity) < HOLD_GRACE,
    }));
    if (match.phase === PHASE.live) {
      stepClimbs(match, standing(), this.map.fx, HZ);
      this.recordStep();
      const targets = present.filter((m) => !m.out).map((m) => ({ slot: m.slot, team: m.team, state: m.history.latest!, history: m.history }));
      for (const hit of this.combat.step(tick, targets)) {
        const member = present.find((m) => m.slot === hit.slot)!;
        const by = present.find(m => m.slot === hit.by) ?? [...this.members.values()].find(m => m.slot === hit.by && !m.pending);
        const tally = by && this.totals.get(by.playerId);
        if (tally) tally.tags++;
        match.climbs.delete(member.slot);
        member.out = { type: 'hit', ...hit };
        this.broadcast(member.out);
      }
    } else if (match.phase === PHASE.countdown || match.phase === PHASE.waiting) this.combat.step(tick, []);
    if (!decidePoint(match, standing(), tick, HZ, this.map.fx)) return;
    if (match.phase === PHASE.roundEnd) {
      if (match.reason === POINT_REASON.bell) {
        const ringer = present.find((m) => m.slot === match.ringer)!;
        const tally = this.totals.get(ringer.playerId);
        if (tally) tally.bells++;
      }
      if (match.score.includes(ROUND.points)) this.finish(this.present());
    }
    this.tellPhase();
  }

  private finish(present: Member[]): void {
    const completed = new Set(present.map((m) => m.playerId));
    const players = [...this.totals.values()].map((p) => ({ ...p, finished: completed.has(p.id) }));
    const record = async () => {
      const { room, privateSlots } = await this.load();
      const result: MatchResult = { room, mode: privateSlots ? 'private' : 'standard', field: this.map.id, score: [...this.match.score], startedAt: this.startedAt, finishedAt: Date.now(), courtSlots: privateSlots, players };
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
      await lobbyStub(this.env).matchClosed(result.room, result);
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
        delete saved.slots[id];
        this.seats.delete(id);
        // A bot can already be playing in this slot. Lapsing its former occupant does not disturb it.
        this.members.delete(id);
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
      // An unsettled result owns the close; abandoning it here would drop the court handoff on retry.
      if (!await this.ctx.storage.get<SavedResult>('result')) await lobby.matchClosed(saved.room);
      return;
    }
    for (const id of saved.gone) await lobby.release(saved.room, id);
  }

  private startIfReady(saved: Saved): void {
    const everyoneHere = !Object.keys(saved.away).length && saved.present.every((id) => this.members.get(id)?.socket);
    if (saved.opened && (everyoneHere || saved.botFill) && this.present().length && this.match.phase === PHASE.waiting) {
      this.startedAt = Date.now();
      startCountdown(this.match, this.tickCount, HZ);
      this.resetPoint();
      this.tellPhase();
    }
  }

  private async load(room = ''): Promise<Saved> {
    const saved = (await this.ctx.storage.get<Saved>('match')) ?? { room, map: MAPS[0].id, present: [], slots: {}, away: {}, gone: [], closed: false, opened: false };
    saved.room ||= room;
    saved.slots ??= {};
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
