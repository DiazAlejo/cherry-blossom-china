import { HUB_CAPACITY, RATES, ROUND, SIGNAL_EARLY_MS, SIGNAL_GAP_MS, type RoomKind } from '../shared/config.ts';
import { atHubArena, HUB_BOUNDS, hubSpawn, hubSpotAt } from '../shared/hub.ts';
import { emptyMove, type MoveState } from '../shared/movement.ts';
import { PHASE } from '../shared/protocol.ts';
import { Room, type Member } from './room.ts';
import { lobbyStub, matchStub } from './rooms.ts';
import type { Ticket } from './tokens.ts';

// How often an occupied hub re-reports itself, which also clears players a restart dropped silently.
const REPORT_MS = 30_000;
const FIELD_LOOKUP_MS = 2_000;
const FIELD_FRAME_TICKS = RATES.hub.tickHz / 5;
const byField = ({ authority: { state: { x, z } } }: Member) => atHubArena(x, z);

export class HubRoom extends Room {
  protected readonly kind: RoomKind = 'hub';
  private lobby: ReturnType<typeof lobbyStub> | null = null;
  private reports = 0;
  private room: string | null = null;
  private fieldRoom: string | null = null;
  private fieldLookupAt = 0;
  private fieldBusy = false;
  private fieldShowing = false;
  private signalledAt = new WeakMap<Member, number>();

  protected async admit(ticket: Ticket): Promise<boolean> {
    if (!this.members.has(ticket.playerId) && this.members.size >= HUB_CAPACITY) return false;
    await this.ctx.storage.put('room', ticket.room);
    this.room = ticket.room;
    return true;
  }

  playersOnSpots(includeOffSpot = false): Record<string, number> {
    return Object.fromEntries(this.present().flatMap(({ playerId, authority }) => {
      const pad = hubSpotAt(authority.state.x, authority.state.z);
      return pad < 0 && !includeOffSpot ? [] : [[playerId, pad]];
    }));
  }

  protected bounds() { return HUB_BOUNDS; }

  protected spawn(_team: number, slot: number): MoveState {
    const { x, z, y } = hubSpawn(slot);
    return { ...emptyMove(), x, z, hop: y };
  }

  protected connected(): void { this.report(); }

  protected disconnected(member: Member): void {
    this.forget(member);
    this.report();
  }

  /** One that comes too soon after the last is dropped without a word, so nobody can fill the others' view. */
  protected override signal(member: Member, signal: number): void {
    const now = Date.now();
    if (now - (this.signalledAt.get(member) ?? -Infinity) < SIGNAL_GAP_MS - SIGNAL_EARLY_MS) return;
    this.signalledAt.set(member, now);
    this.broadcast({ type: 'signalled', slot: member.slot, signal });
  }

  protected override afterStep(): void {
    if (this.tickCount % FIELD_FRAME_TICKS || this.fieldBusy || !this.room || !this.present().some(byField)) return;
    if (!this.fieldRoom && Date.now() < this.fieldLookupAt) return;
    this.fieldBusy = true;
    this.ctx.waitUntil(this.relayField(this.room).catch(() => {
      this.fieldRoom = null;
      this.fieldLookupAt = Date.now() + FIELD_LOOKUP_MS;
      this.clearField();
    }).finally(() => { this.fieldBusy = false; }));
  }

  private clearField(): void {
    if (!this.fieldShowing) return;
    this.fieldShowing = false;
    this.broadcast({ type: 'field', view: null }, this.present().filter(byField));
  }

  private async relayField(hub: string): Promise<void> {
    const old = this.fieldRoom;
    if (Date.now() >= this.fieldLookupAt) {
      this.fieldLookupAt = Date.now() + FIELD_LOOKUP_MS;
      this.fieldRoom = await lobbyStub(this.env).fieldMatch(hub);
      if (old !== this.fieldRoom) this.clearField();
    }
    // The lobby can release a finished room between samples. Read its last score once, never its old poses.
    const room = this.fieldRoom ?? old;
    if (!room) return;
    const view = await matchStub(this.env, room).fieldView();
    if (!view) return this.clearField();
    const { map, round, players, score: [foxes, herons] } = view;
    const final = foxes === ROUND.points || herons === ROUND.points;
    if (!this.fieldRoom && !final) return this.clearField();
    this.fieldShowing = !!this.fieldRoom;
    this.broadcast({ type: 'field', view: { map, round, players: final ? [] : players, score: [foxes, herons] } }, this.present().filter(byField));
  }

  protected phase() { return { phase: PHASE.open, remainingMs: 0 }; }

  override async alarm(): Promise<void> { this.report(); }

  private report(): void {
    // Every change of members starts a report, so only the newest one may say there is nothing left to retry.
    const report = ++this.reports;
    this.ctx.waitUntil((async () => {
      const room = await this.ctx.storage.get<string>('room');
      if (!room) return;
      // Set before the call, so that one which fails is made again.
      await this.ctx.storage.setAlarm(Date.now() + REPORT_MS);
      // One stub while it works, so the lobby receives these in the order they were sent.
      this.lobby ??= lobbyStub(this.env);
      // Read after the awaits, so an older list can never be sent after a newer one.
      const members = [...this.members.keys()];
      try {
        await this.lobby.hubMembers(room, members);
      } catch {
        // A stub that has thrown can stay broken.
        this.lobby = null;
        return;
      }
      if (report === this.reports && !members.length) await this.ctx.storage.deleteAlarm();
    })());
  }
}
