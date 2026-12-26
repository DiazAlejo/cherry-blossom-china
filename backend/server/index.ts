import { can, featuresOf, type Feature } from '../shared/access.ts';
import type { Env } from './env.ts';
import { hubStub, lobbyStub, matchStub } from './rooms.ts';
import { catalog, purchase, walletFor } from './store.ts';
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

// Browsers name the calling page in Origin. Other clients can send anything, so a request without one is let through:
// this stops other sites using a visitor's browser, not scripts.
function originAllowed(origin: string, request: Request, env: Env): boolean {
  if (origin === new URL(request.url).origin) return true;
  return (env.ALLOWED_ORIGINS ?? '').split(',').some((allowed) => allowed.trim() === origin);
}

/** One count for both ways of signing in, so neither is a way around the other. */
async function signInLimited(request: Request, env: Env): Promise<Response | null> {
  const { success } = await env.SIGN_IN_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
  if (success) return null;
  return Response.json({ error: 'too many sign-ins, try again in a minute' }, { status: 429, headers: { 'Retry-After': '60' } });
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

async function answer(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  const route = `${request.method} ${pathname}`;
  if (route === 'GET /api/health') return json({ ok: true });
  if (route === 'GET /ws') return connect(request, env);
  if (route === 'POST /api/guest') return (await signInLimited(request, env)) ?? guest(request, env);
  if (route === 'POST /api/dev/sign-in') return (await signInLimited(request, env)) ?? devSignIn(request, env);

  const status = /^GET \/api\/dev\/rooms\/(hub|match)\/([\w-]+)$/.exec(route);
  if (status) return roomStatus(request, env, status[1], status[2]);

  if (route === 'GET /api/me') {
    const session = await sessionFor(request, env);
    if (session instanceof Response) return session;
    const body: Record<string, unknown> = { playerId: session.playerId, name: session.name, kind: session.kind, features: featuresOf(session.kind) };
    if (session.kind === 'account') Object.assign(body, await walletFor(session.playerId, env));
    return json(body);
  }
  if (route === 'GET /api/store/catalog') {
    const session = await sessionFor(request, env, 'store');
    return session instanceof Response ? session : json({ items: catalog() });
  }
  if (route === 'POST /api/store/purchase') {
    const session = await sessionFor(request, env, 'store');
    if (session instanceof Response) return session;
    const { itemId, quantity } = await body(request);
    if (typeof itemId !== 'string') return refuse(400, 'itemId required');
    const qty = quantity === undefined ? 1 : typeof quantity === 'number' ? quantity : NaN;
    const result = await purchase(session.playerId, itemId, qty, env);
    if (result === 'unknown_item') return refuse(404, 'unknown item');
    if (result === 'bad_quantity') return refuse(400, 'quantity must be 1 to 99');
    if (result === 'insufficient') return refuse(402, 'not enough coins');
    return json(result);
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
}

export default {
  async fetch(request, env): Promise<Response> {
    const origin = request.headers.get('Origin');
    if (origin === null) return answer(request, env);
    if (!originAllowed(origin, request, env)) return refuse(403, 'origin not allowed');

    // A page on a listed site can read an answer only if the answer names it, and asks first before sending a token.
    const preflight = request.method === 'OPTIONS';
    const response = preflight ? new Response(null, { status: 204 }) : await answer(request, env);
    // A WebSocket upgrade cannot be copied, and browsers do not apply these headers to it.
    if (response.status === 101) return response;
    const shared = new Response(response.body, response);
    shared.headers.set('Access-Control-Allow-Origin', origin);
    shared.headers.append('Vary', 'Origin');
    if (preflight) {
      shared.headers.set('Access-Control-Allow-Methods', 'GET, POST, DELETE');
      shared.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    return shared;
  },
} satisfies ExportedHandler<Env>;
