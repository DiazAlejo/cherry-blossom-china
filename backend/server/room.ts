import { DurableObject } from 'cloudflare:workers';
import { BURST_SECONDS, FIRST_VEST, HISTORY_SECONDS, RATES, type RoomKind } from '../shared/config.ts';
import type { Bounds, MoveState } from '../shared/movement.ts';
import type { RoomStatus } from '../shared/status.ts';
import { decodeClient, encodeServer, type ClientMessage, type ServerMessage, type SnapshotPlayer } from '../shared/protocol.ts';
import { Authority } from './authority.ts';
import { History } from './history.ts';
import type { Env } from './env.ts';
import { readTicket, type Ticket } from './tokens.ts';

export interface Member {
  playerId: string;
  name: string;
  team: number;
  slot: number;
  /** Its index in VESTS. */
  vest: number;
  authority: Authority;
  history: History;
  /** The hit that put this player out, or null while they are in. */
  out: Extract<ServerMessage, { type: 'hit' }> | null;
  socket: WebSocket | null;
  pending?: boolean;
  bot?: true;
  /** Messages this connection may still send; refills with time. */
  allowance: number;
  allowanceAt: number;
}

// A late timer makes up this much at most: at least four steps, and as much time at faster rates.
const maxCatchUp = (tickHz: number) => Math.max(4, Math.ceil((tickHz * 4) / 30));

/** Connections, tickets and the fixed-step loop shared by hubs and matches. */
export abstract class Room extends DurableObject<Env> {
  protected members = new Map<string, Member>();
  protected abstract readonly kind: RoomKind;
  protected tickCount = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private nextAt = 0;
  private droppedMs = 0;

  /** Whether this ticket may take a place now. */
  protected abstract admit(ticket: Ticket): Promise<boolean>;
  protected abstract spawn(team: number, slot: number): MoveState;
  /** The vest this room shows for the one a player picked, both by index in VESTS. */
  protected shownVest(picked: number): number { return picked; }
  protected abstract bounds(playerId: string): Bounds;
  /** The match's field, as `welcome` names it. */
  protected mapIndex(): number { return 0; }
  protected abstract connected(member: Member): void;
  protected abstract disconnected(member: Member): void;
  protected abstract phase(): Omit<Extract<ServerMessage, { type: 'phase' }>, 'type'>;
  protected advance(member: Member, dt: number): void { member.authority.advance(dt); }
  protected snapshot(member: Member): SnapshotPlayer { return { slot: member.slot, ...member.authority.state }; }
  protected shouldTick(): boolean { return this.present().length > 0; }
  protected beforeStep(): void {}
  protected afterStep(): void {}
  /** Only a match has darts; anywhere else a shot is a message that should not have been sent. */
  protected shot(member: Member, _shot: Extract<ClientMessage, { type: 'shot' }>): void {
    if (member.socket) this.drop(member, member.socket, 4002, 'no shooting here');
  }

  protected reload(member: Member): void {
    if (member.socket) this.drop(member, member.socket, 4002, 'no reloading here');
  }

  protected swap(member: Member, _blaster: number): void {
    if (member.socket) this.drop(member, member.socket, 4002, 'no changing blasters here');
  }

  /** Only a hub has quick chat and emotes. */
  protected signal(member: Member, _signal: number): void {
    if (member.socket) this.drop(member, member.socket, 4002, 'no quick chat here');
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket', { status: 426 });
    const token = new URL(request.url).searchParams.get('ticket') ?? '';
    const ticket = await readTicket(token, this.env.SIGNING_SECRET);
    const namespace = this.kind === 'hub' ? this.env.HUB : this.env.MATCH;
    if (!ticket || ticket.kind !== this.kind || !namespace.idFromName(ticket.room).equals(this.ctx.id)) {
      return new Response('ticket refused', { status: 401 });
    }

    // Storage reads and writes hold other requests back, so two uses of one ticket cannot both pass.
    const usedKey = `used:${ticket.id}`;
    if (await this.ctx.storage.get(usedKey)) return new Response('ticket already used', { status: 401 });
    const now = Date.now();
    const used = await this.ctx.storage.list<number>({ prefix: 'used:' });
    const stale = [...used].filter(([, expires]) => expires < now).map(([key]) => key).slice(0, 128);
    if (stale.length) await this.ctx.storage.delete(stale);
    await this.ctx.storage.put(usedKey, ticket.expires);

    if (!(await this.admit(ticket))) return new Response('no place in this room', { status: 403 });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    server.accept();
    server.binaryType = 'arraybuffer';
    this.join(ticket, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  status(): RoomStatus {
    return {
      running: this.timer !== null,
      tick: this.tickCount,
      sampledAt: Date.now(),
      droppedMs: this.droppedMs,
      phase: this.phase().phase,
      players: this.participants().map((m) => ({ slot: m.slot, team: m.team, x: m.authority.state.x, z: m.authority.state.z })),
    };
  }

  protected present(): Member[] {
    return [...this.members.values()].filter((m) => m.socket && !m.pending);
  }

  protected participants(): Member[] { return this.present(); }
  protected seatSlot(ticket: Ticket): number { return this.members.get(ticket.playerId)?.slot ?? this.freeSlot(); }
  protected waitForPoint(_member: Member): boolean { return false; }

  protected rosterEntry(member: Member): Extract<ServerMessage, { type: 'joined' }> {
    const { slot, team, vest, name, bot } = member;
    return { type: 'joined', slot, team, vest, name, ...(bot ? { bot } : {}) };
  }

  protected broadcast(message: ServerMessage, members = this.present()): void {
    const bytes = encodeServer(message);
    for (const member of members) this.send(member, bytes);
  }

  protected forget(member: Member): void {
    this.members.delete(member.playerId);
    this.broadcast({ type: 'left', slot: member.slot });
  }

  private send(member: Member, bytes: Uint8Array): void {
    try {
      member.socket?.send(bytes);
    } catch {
      // The socket closed between the last event and this send; its close event does the cleanup.
    }
  }

  private freeSlot(): number {
    const taken = new Set([...this.members.values()].map((m) => m.slot));
    let slot = 0;
    while (taken.has(slot)) slot++;
    return slot;
  }

  private join(ticket: Ticket, socket: WebSocket): void {
    const rates = RATES[this.kind];
    let member = this.members.get(ticket.playerId);
    if (member) {
      member.socket?.close(4000, 'replaced by a newer connection');
      member.name = ticket.name;
      member.authority.reset();
    } else {
      member = this.makeMember(ticket.playerId, ticket.name, ticket.team, this.seatSlot(ticket));
      this.members.set(ticket.playerId, member);
    }
    member.pending = true;
    member.socket = socket;
    member.pending = this.waitForPoint(member);
    member.allowance = rates.sendHz * BURST_SECONDS;
    member.allowanceAt = Date.now();

    const current = member;
    socket.addEventListener('message', (event) => this.receive(current, socket, event.data));
    const gone = () => this.leave(current, socket);
    socket.addEventListener('close', (event) => {
      try { socket.close(event.code === 1005 || event.code === 1006 ? 1000 : event.code); } catch { /* already closed */ }
      gone();
    });
    socket.addEventListener('error', gone);

    if (current.pending) this.send(current, encodeServer({ type: 'nextPoint' }));
    else this.activate(current);
    this.start();
  }

  protected makeMember(playerId: string, name: string, team: number, slot: number): Member {
    const { inputHz, sendHz, tickHz } = RATES[this.kind];
    return {
      playerId, name, team, slot, vest: FIRST_VEST,
      authority: new Authority(this.spawn(team, slot), inputHz, this.bounds(playerId), inputHz / sendHz, this.kind),
      history: new History(tickHz * HISTORY_SECONDS), out: null, socket: null, allowance: 0, allowanceAt: 0,
    };
  }

  protected activate(current: Member): void {
    current.pending = false;
    this.send(current, encodeServer({ type: 'welcome', slot: current.slot, team: current.team, map: this.mapIndex(), ...RATES[this.kind] }));
    for (const other of this.participants()) {
      this.send(current, encodeServer(this.rosterEntry(other)));
      if (other.out) this.send(current, encodeServer(other.out));
      if (other === current) continue;
      this.send(other, encodeServer(this.rosterEntry(current)));
      // Their 'left' made the others forget that this player is out.
      if (current.out) this.send(other, encodeServer(current.out));
    }
    this.connected(current);
    this.send(current, encodeServer({ type: 'phase', ...this.phase() }));
  }

  private leave(member: Member, socket: WebSocket): void {
    // A replaced socket closing late must not remove the connection that replaced it.
    if (member.socket !== socket) return;
    member.socket = null;
    if (!this.shouldTick()) this.stop();
    this.disconnected(member);
  }

  private drop(member: Member, socket: WebSocket, code: number, reason: string): void {
    socket.close(code, reason);
    this.leave(member, socket);
  }

  private receive(member: Member, socket: WebSocket, data: unknown): void {
    if (member.socket !== socket) return;
    const { sendHz } = RATES[this.kind];
    const now = Date.now();
    member.allowance = Math.min(sendHz * BURST_SECONDS, member.allowance + ((now - member.allowanceAt) / 1000) * sendHz * 1.5);
    member.allowanceAt = now;
    if (--member.allowance < 0) return this.drop(member, socket, 4008, 'too many messages');

    let message;
    try {
      if (!(data instanceof ArrayBuffer)) throw new Error('binary messages only');
      message = decodeClient(new Uint8Array(data));
    } catch (error) {
      return this.drop(member, socket, 4002, (error as Error).message);
    }
    if (member.pending) return;
    if (message.type === 'ping') this.send(member, encodeServer({ type: 'pong', time: message.time }));
    else this.control(member, message);
  }

  protected control(member: Member, message: Exclude<ClientMessage, { type: 'ping' }>): void {
    if (message.type === 'shot') this.shot(member, message);
    else if (message.type === 'reload') this.reload(member);
    else if (message.type === 'swap') this.swap(member, message.blaster);
    else if (message.type === 'wear') this.wear(member, message.vest);
    else if (message.type === 'signal') this.signal(member, message.signal);
    else for (const input of message.inputs) member.authority.push(input);
  }

  private wear(member: Member, picked: number): void {
    const vest = this.shownVest(picked);
    if (member.vest === vest) return;
    member.vest = vest;
    this.broadcast(this.rosterEntry(member));
  }

  private start(): void {
    if (this.timer !== null || !this.shouldTick()) return;
    this.nextAt = Date.now() + 1000 / RATES[this.kind].tickHz;
    this.schedule();
  }

  private stop(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    // Aiming at the next deadline rather than a fixed interval keeps a fractional step, such as 16.7 ms, from drifting on whole milliseconds.
    this.timer = setTimeout(() => this.run(), Math.max(0, this.nextAt - Date.now()));
  }

  private run(): void {
    const { tickHz, snapshotHz } = RATES[this.kind];
    const stepMs = 1000 / tickHz;
    const now = Date.now();
    let due = false;
    for (let i = 0; i < maxCatchUp(tickHz) && now >= this.nextAt - 1; i++) {
      this.beforeStep();
      for (const member of this.participants()) this.advance(member, 1 / tickHz);
      this.tickCount++;
      this.nextAt += stepMs;
      due ||= this.tickCount % Math.round(tickHz / snapshotHz) === 0;
      this.afterStep();
    }
    // After a long stall the missed time is dropped, not replayed in a burst.
    if (now >= this.nextAt) {
      const resumeAt = now + stepMs;
      this.droppedMs += resumeAt - this.nextAt;
      this.nextAt = resumeAt;
    }
    if (due) this.sendSnapshots();
    if (this.shouldTick()) this.schedule();
    else this.timer = null;
  }

  private sendSnapshots(): void {
    const present = this.present();
    const players: SnapshotPlayer[] = this.participants().map((m) => this.snapshot(m));
    for (const member of present) {
      this.send(member, encodeServer({ type: 'snapshot', tick: this.tickCount, ackSeq: member.authority.ackSeq, players }));
    }
  }
}
