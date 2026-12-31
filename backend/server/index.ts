import './rapier.ts';
import { can, type Feature } from '../shared/access.ts';
import { REGION, TEAM_SIZE, TEAMS, VESTS } from '../shared/config.ts';
import type { Env } from './env.ts';
import { findPlayer, forgetDevice, guestOf, isDeviceKey, makeLinkCode, playerOfDevice, playerOfIdentity, profileOf, rename, signInWithGoogle, useLinkCode, wearVest } from './accounts.ts';
import { googleKeys, googleSubject } from './google.ts';
import { checkName, readTag } from './names.ts';
import type { PrivateAction } from './private-party.ts';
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

/** What a page needs after any way of signing in: a token for the other calls, and who the player is. */
async function signedIn(env: Env, playerId: string) {
  const profile = (await profileOf(env.DB, playerId))!;
  const { name, kind } = profile;
  return json({ token: await issueSession({ playerId, name, kind }, env.SIGNING_SECRET), ...profile });
}

/** The ways in, each of which counts against its address's sign-ins. */
const WAYS_IN: Record<string, (given: Record<string, unknown>, env: Env) => Promise<Response>> = {
  /** A browser that has been here before. */
  '/api/session': async ({ key }, env) => {
    if (!isDeviceKey(key)) return refuse(400, 'device key required');
    const playerId = await playerOfDevice(env.DB, key);
    return playerId ? signedIn(env, playerId) : refuse(404, 'no profile for this device');
  },
  '/api/guest': async ({ key }, env) => {
    if (!isDeviceKey(key)) return refuse(400, 'device key required');
    return signedIn(env, await guestOf(env.DB, key));
  },
  '/api/google': async ({ key, credential }, env) => {
    if (!env.GOOGLE_CLIENT_ID) return refuse(404, 'not found');
    if (!isDeviceKey(key)) return refuse(400, 'device key required');
    // Other keys than Google's count only where the stand-in sign-in is on, which a public server never has.
    const keys = googleKeys((env.DEV_SIGN_IN_KEY && env.GOOGLE_KEYS_URL) || undefined);
    const subject = typeof credential === 'string' ? await googleSubject(credential, env.GOOGLE_CLIENT_ID, keys) : null;
    if (!subject) return refuse(401, 'Google sign-in refused');
    return signedIn(env, await signInWithGoogle(env.DB, subject, key));
  },
  '/api/link': async ({ key, code }, env) => {
    if (!isDeviceKey(key)) return refuse(400, 'device key required');
    const playerId = typeof code === 'string' ? await useLinkCode(env.DB, code, key) : null;
    return playerId ? signedIn(env, playerId) : refuse(404, 'That code is wrong, used or older than 10 minutes.');
  },
  /** A local stand-in for tests, simulated players and the test page. */
  '/api/dev/sign-in': async ({ name, key }, env) => {
    if (!env.DEV_SIGN_IN_KEY) return refuse(404, 'not found');
    if (typeof key !== 'string' || !(await sameKey(key, env.DEV_SIGN_IN_KEY))) return refuse(401, 'wrong sign-in key');
    const subject = cleanName(name);
    if (!subject) return refuse(400, 'name required');
    return signedIn(env, await playerOfIdentity(env.DB, 'dev', subject, null, subject));
  },
};

async function changeProfile(request: Request, env: Env, { playerId }: Session): Promise<Response> {
  const { name, vest } = await body(request);
  // Both are checked before either is saved, so a refused change changes nothing.
  const checked = name === undefined ? null : checkName(name);
  if (checked && 'error' in checked) return refuse(400, checked.error);
  const worn = VESTS.find((v) => v === vest);
  if (vest !== undefined && !worn) return refuse(400, 'no such vest');
  if (checked && !(await rename(env.DB, playerId, checked.name))) return refuse(409, 'That name is taken by too many players. Choose another.');
  if (worn) await wearVest(env.DB, playerId, worn);
  return signedIn(env, playerId);
}

// Browsers name the calling page in Origin. Other clients can send anything, so a request without one is let through:
// this stops other sites using a visitor's browser, not scripts.
function originAllowed(origin: string, request: Request, env: Env): boolean {
  if (origin === new URL(request.url).origin) return true;
  return (env.ALLOWED_ORIGINS ?? '').split(',').some((allowed) => allowed.trim() === origin);
}

/** One count for every way of signing in, so none is a way around the others. */
async function signInLimited(request: Request, env: Env): Promise<Response | null> {
  const { success } = await env.SIGN_IN_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
  if (success) return null;
  return Response.json({ error: 'too many sign-ins, try again in a minute' }, { status: 429, headers: { 'Retry-After': '60' } });
}

async function profileLimited(env: Env, { playerId }: Session): Promise<Response | null> {
  const { success } = await env.PROFILE_LIMIT.limit({ key: playerId });
  return success ? null : refuse(429, 'Too many changes. Try again in a minute.');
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
  if (route === 'GET /api/config') return json({ googleClientId: env.GOOGLE_CLIENT_ID || null });
  if (request.method === 'POST' && Object.hasOwn(WAYS_IN, pathname)) return (await signInLimited(request, env)) ?? WAYS_IN[pathname](await body(request), env);
  if (route === 'POST /api/sign-out') {
    const { key } = await body(request);
    if (isDeviceKey(key)) await forgetDevice(env.DB, key);
    return json({ status: 'signed out' });
  }

  const status = /^GET \/api\/dev\/rooms\/(hub|match)\/([\w-]+)$/.exec(route);
  if (status) return roomStatus(request, env, status[1], status[2]);

  if (route === 'GET /api/me' || route === 'PATCH /api/me') {
    const session = await sessionFor(request, env);
    if (session instanceof Response) return session;
    if (request.method === 'PATCH') return (await profileLimited(env, session)) ?? changeProfile(request, env, session);
    const profile = await profileOf(env.DB, session.playerId);
    return profile ? json(profile) : refuse(401, 'sign in first');
  }
  if (route === 'GET /api/players') {
    const session = await sessionFor(request, env);
    if (session instanceof Response) return session;
    const limited = await profileLimited(env, session);
    if (limited) return limited;
    const tag = readTag(new URL(request.url).searchParams.get('tag') ?? '');
    if (!tag) return refuse(400, 'Type a full tag, such as Jade Heron#0042.');
    const found = await findPlayer(env.DB, tag.key, tag.number);
    return found ? json({ tag: found.tag, vest: found.vest, matches: found.matches }) : refuse(404, 'No player has that tag.');
  }
  if (route === 'POST /api/link-code') {
    const session = await sessionFor(request, env);
    if (session instanceof Response) return session;
    const limited = await profileLimited(env, session);
    if (limited) return limited;
    // Read again, since a session outlives a guest's Google sign-in on another device.
    if ((await profileOf(env.DB, session.playerId))?.kind !== 'guest') return refuse(403, 'Sign in with Google on the other device.');
    return json(await makeLinkCode(env.DB, session.playerId));
  }
  if (route === 'POST /api/hub/join') {
    const session = await sessionFor(request, env, 'hub');
    if (session instanceof Response) return session;
    const { returning } = await body(request);
    return json(await lobbyStub(env).joinHub({ playerId: session.playerId, name: session.name }, typeof returning === 'string' && returning.length < 40 ? returning : undefined));
  }
  if (route === 'POST /api/hub/private' || route === 'DELETE /api/hub/private') {
    const session = await sessionFor(request, env, 'matchmaking');
    if (session instanceof Response) return session;
    const { hub, pad, kind, ready, lineup, team, count } = await body(request);
    if (typeof hub !== 'string' || hub.length >= 40 || !new RegExp(`^hub-${REGION}-[1-9]\\d*$`).test(hub)) return refuse(400, 'Choose a spot in your hub.');
    const lobby = lobbyStub(env);
    if (request.method === 'DELETE') return json(await lobby.leavePrivate(session.playerId, hub));
    if (!Number.isInteger(pad) || (pad as number) < 0 || (pad as number) >= TEAM_SIZE * TEAMS) return refuse(400, 'Choose a field spot.');
    let action: PrivateAction;
    if (kind === 'look') action = { kind };
    else if (kind === 'ready' && typeof ready === 'boolean' && typeof lineup === 'string' && lineup.length === 36) action = { kind, ready, lineup };
    else if (kind === 'bots' && typeof team === 'number' && Number.isInteger(team) && team >= 0 && team < TEAMS
      && typeof count === 'number' && Number.isInteger(count) && count >= 0 && count <= TEAM_SIZE) action = { kind, team, count };
    else return refuse(400, 'Choose a private game action.');
    return json(await lobby.privateSpot({ playerId: session.playerId, name: session.name }, hub, pad as number, action));
  }
  if (route === 'POST /api/queue' || route === 'DELETE /api/queue') {
    const session = await sessionFor(request, env, 'matchmaking');
    if (session instanceof Response) return session;
    if (request.method === 'DELETE') return json(await lobbyStub(env).leaveQueue(session.playerId));
    return json(await lobbyStub(env).queue({ playerId: session.playerId, name: session.name }));
  }
  return refuse(404, 'not found');
}

export default {
  async fetch(request, env): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    if (!pathname.startsWith('/api/') && pathname !== '/ws') return env.ASSETS.fetch(request);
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
      shared.headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE');
      shared.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    return shared;
  },
} satisfies ExportedHandler<Env>;
