import { SESSION_TTL_MS, TICKET_TTL_MS, type RoomKind } from '../shared/config.ts';
import type { AccountKind } from '../shared/access.ts';

export interface Session { playerId: string; name: string; kind: AccountKind; expires: number }
export interface Ticket { playerId: string; name: string; kind: RoomKind; room: string; team: number; map?: string; expires: number; id: string }

const encoder = new TextEncoder();
export const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const fromBase64 = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

async function hmacKey(secret: string) {
  // A missing or short secret must stop the server rather than sign with something guessable.
  if (!secret || secret.length < 32) throw new Error('SIGNING_SECRET is missing or too short');
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

// The purpose is part of what gets signed, so a session token can never be presented as a room ticket.
async function sign(purpose: 'session' | 'ticket', payload: object, secret: string): Promise<string> {
  const body = toBase64(encoder.encode(JSON.stringify(payload)));
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(`${purpose}.${body}`));
  return `${body}.${toBase64(new Uint8Array(mac))}`;
}

async function verify<T extends { expires: number }>(purpose: 'session' | 'ticket', token: string, secret: string, now: number): Promise<T | null> {
  const [body, mac, extra] = token.split('.');
  if (!body || !mac || extra !== undefined) return null;
  const key = await hmacKey(secret);
  try {
    if (!(await crypto.subtle.verify('HMAC', key, fromBase64(mac), encoder.encode(`${purpose}.${body}`)))) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64(body))) as T;
    return payload.expires > now ? payload : null;
  } catch {
    // atob and JSON.parse throw on junk, which is simply an invalid token.
    return null;
  }
}

export const issueSession = (session: Omit<Session, 'expires'>, secret: string, now = Date.now()) =>
  sign('session', { ...session, expires: now + SESSION_TTL_MS }, secret);
export const readSession = (token: string, secret: string, now = Date.now()) => verify<Session>('session', token, secret, now);

export const issueTicket = (ticket: Omit<Ticket, 'expires' | 'id'>, secret: string, now = Date.now()) =>
  sign('ticket', { ...ticket, expires: now + TICKET_TTL_MS, id: crypto.randomUUID() }, secret);
export const readTicket = (token: string, secret: string, now = Date.now()) => verify<Ticket>('ticket', token, secret, now);
