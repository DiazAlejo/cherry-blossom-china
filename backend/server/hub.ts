import { HUB_BOUNDS, HUB_CAPACITY, type RoomKind } from '../shared/config.ts';
import type { MoveState } from '../shared/movement.ts';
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

  protected async admit(ticket: Ticket): Promise<boolean> {
    if (!this.members.has(ticket.playerId) && this.members.size >= HUB_CAPACITY) return false;
    await this.ctx.storage.put('room', ticket.room);
    return true;
  }

  protected bounds() { return HUB_BOUNDS; }

  protected spawn(_team: number, slot: number): MoveState {
    return { x: (slot % 5) * 2 - 4, z: Math.floor(slot / 5) * 2 - 3, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0, hop: 0, vy: 0, slide: 0, lean: 0, held: 0, dive: 0, vault: 0, recover: 0 };
  }

  protected connected(): void { this.report(); }

  protected disconnected(member: Member): void {
    this.forget(member);
    this.report();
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
