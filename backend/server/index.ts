import { can, featuresOf, type Feature } from '../shared/access.ts';
import type { Env } from './env.ts';
import { hubStub, lobbyStub, matchStub } from './rooms.ts';
import { issueSession, readSession, readTicket, type Session } from './tokens.ts';

export { LobbyRoom } from './lobby.ts';
export { HubRoom } from './hub.ts';
export { MatchRoom } from './match.ts';

const json = (body: unknown, status = 200) => Response.json(body, { status });
const refuse = (status: number, error: string) => json({ error }, status);

async function sameKey(given: string, expected: string): Promise<boolean> {
  const digest = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  // Comparing digests of equal length keeps the time taken from hinting at the key.
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(expected));
}

const cleanName = (name: unknown) => (typeof name === 'string' ? name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 20) : '');

async function body(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function signedIn(env: Env, session: Omit<Session, 'expires'>) {
  return json({ token: await issueSession(session, env.SIGNING_SECRET), playerId: session.playerId, name: session.name, kind: session.kind, features: featuresOf(session.kind) });
}

async function guest(request: Request, env: Env): Promise<Response> {
  const { name } = await body(request);
  // Guests are not stored: nothing they do needs the server to remember them.
  return signedIn(env, { playerId: `guest-${crypto.randomUUID()}`, name: cleanName(name) || 'Guest', kind: 'guest' });
}

/** A local stand-in until a sign-in provider is registered. */
async function devSignIn(request: Request, env: Env): Promise<Response> {
  if (!env.DEV_SIGN_IN_KEY) return refuse(404, 'not found');
  const { name, key } = await body(request);
  if (typeof key !== 'string' || !(await sameKey(key, env.DEV_SIGN_IN_KEY))) return refuse(401, 'wrong sign-in key');
  const subject = cleanName(name);
  if (!subject) return refuse(400, 'name required');
  const find = () => env.DB.prepare("SELECT player_id FROM identities WHERE provider = 'dev' AND subject = ?").bind(subject).first<string>('player_id');
  let playerId = await find();
  if (!playerId) {
    const id = `player-${crypto.randomUUID()}`;
    await env.DB.batch([
      env.DB.prepare('INSERT INTO players (id, name, created_at) VALUES (?, ?, ?)').bind(id, subject, Date.now()),
      env.DB.prepare("INSERT OR IGNORE INTO identities (provider, subject, player_id) VALUES ('dev', ?, ?)").bind(subject, id),
    ]);
    // Another request may have claimed the name first; theirs is the identity.
    playerId = (await find())!;
  }
  return signedIn(env, { playerId, name: subject, kind: 'account' });
}

async function sessionFor(request: Request, env: Env, feature?: Feature): Promise<Session | Response> {
  const header = request.headers.get('Authorization') ?? '';
  const session = header.startsWith('Bearer ') ? await readSession(header.slice(7), env.SIGNING_SECRET) : null;
  if (!session) return refuse(401, 'sign in first');
  if (feature && !can(session.kind, feature)) return refuse(403, 'sign in to use this');
  return session;
}

async function connect(request: Request, env: Env): Promise<Response> {
  // Checked here first so a forged ticket never wakes a room; the room checks again and allows one use.
  const ticket = await readTicket(new URL(request.url).searchParams.get('ticket') ?? '', env.SIGNING_SECRET);
  if (!ticket) return refuse(401, 'ticket refused');
  const room = ticket.kind === 'hub' ? hubStub(env, ticket.room) : matchStub(env, ticket.room);
  return room.fetch(request);
}

async function roomStatus(request: Request, env: Env, kind: string, id: string): Promise<Response> {
  const key = request.headers.get('X-Dev-Key') ?? '';
  if (!env.DEV_SIGN_IN_KEY || !(await sameKey(key, env.DEV_SIGN_IN_KEY))) return refuse(404, 'not found');
  return json(await (kind === 'hub' ? hubStub(env, id) : matchStub(env, id)).status());
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const route = `${request.method} ${pathname}`;
    if (route === 'GET /api/health') return json({ ok: true });
    if (route === 'GET /ws') return connect(request, env);
    if (route === 'POST /api/guest') return guest(request, env);
    if (route === 'POST /api/dev/sign-in') return devSignIn(request, env);

    const status = /^GET \/api\/dev\/rooms\/(hub|match)\/([\w-]+)$/.exec(route);
    if (status) return roomStatus(request, env, status[1], status[2]);

    if (route === 'GET /api/me') {
      const session = await sessionFor(request, env);
      return session instanceof Response ? session : json({ playerId: session.playerId, name: session.name, kind: session.kind, features: featuresOf(session.kind) });
    }
    if (route === 'POST /api/hub/join') {
      const session = await sessionFor(request, env, 'hub');
      return session instanceof Response ? session : json(await lobbyStub(env).joinHub({ playerId: session.playerId, name: session.name }));
    }
    if (route === 'POST /api/queue' || route === 'DELETE /api/queue') {
      const session = await sessionFor(request, env, 'matchmaking');
      if (session instanceof Response) return session;
      if (request.method === 'DELETE') {
        await lobbyStub(env).leaveQueue(session.playerId);
        return json({ status: 'left' });
      }
      return json(await lobbyStub(env).queue({ playerId: session.playerId, name: session.name }));
    }
    return refuse(404, 'not found');
  },
} satisfies ExportedHandler<Env>;
