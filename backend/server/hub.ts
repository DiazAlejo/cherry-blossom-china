import { HUB_CAPACITY, SIGNAL_EARLY_MS, SIGNAL_GAP_MS, type RoomKind } from '../shared/config.ts';
import { HUB_BOUNDS, hubSpawn, hubSpotAt } from '../shared/hub.ts';
import { emptyMove, type MoveState } from '../shared/movement.ts';
import { PHASE } from '../shared/protocol.ts';
import { Room, type Member } from './room.ts';
import { lobbyStub } from './rooms.ts';
import type { Ticket } from './tokens.ts';

// How often an occupied hub re-reports itself, which also clears players a restart dropped silently.
const REPORT_MS = 30_000;

export class HubRoom extends Room {
  protected readonly kind: RoomKind = 'hub';
  private lobby: ReturnType<typeof lobbyStub> | null = null;
  private reports = 0;
  private signalledAt = new WeakMap<Member, number>();

  protected async admit(ticket: Ticket): Promise<boolean> {
    if (!this.members.has(ticket.playerId) && this.members.size >= HUB_CAPACITY) return false;
    await this.ctx.storage.put('room', ticket.room);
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
