// Intent: "Signed-in players save their soldier and vest to the account. Guests get a device profile with a searchable name#1234
// they can change (rude words filtered), saved stats, and a one-time code to link another device, never identified by IP address."
// The rules for a guest who signs in with Google are the ones decided in docs/DATABASE.md. All of it runs on the real Worker.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { VESTS } from '../shared/config.ts';
import { call, deviceKey, joinMatch, signInAsGuest, type Player } from '../tools/client.ts';
import { CLIENT_ID, idToken, serveKeys, stranger } from './google-stand-in.ts';
import { startServer } from './server.ts';

let server: Awaited<ReturnType<typeof startServer>>;
let keys: Awaited<ReturnType<typeof serveKeys>>;
before(async () => {
  keys = await serveKeys();
  server = await startServer({ GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_KEYS_URL: keys.url });
});
after(async () => { await server?.stop(); await keys?.stop(); });

type Answer = Player & { error: string; code: string; expiresAt: number };
let homes = 0;
// Ways in are limited by address, so each call that is not about addresses comes from a home of its own.
const post = (path: string, body: object, token?: string) => {
  homes++;
  return call<Answer>(server.url, 'POST', path, body, token, { 'CF-Connecting-IP': `10.1.${homes >> 8}.${homes & 255}` });
};
const guest = async (key = deviceKey()) => ({ key, ...(await post('/api/guest', { key })).data });
const google = (key: string, sub: string) => post('/api/google', { key, credential: idToken({ sub }) });
const session = (key: string) => post('/api/session', { key });
const change = (token: string, to: object) => call<Answer>(server.url, 'PATCH', '/api/me', to, token);
const find = (token: string, tag: string) => call<Answer>(server.url, 'GET', `/api/players?tag=${encodeURIComponent(tag)}`, undefined, token);
const count = (table: string) => server.sql(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;

test('a guest is known by the browser’s key, not its address, and only the key’s hash is stored', async () => {
  const address = { 'CF-Connecting-IP': '203.0.113.77' };
  const [mine, theirs] = [deviceKey(), deviceKey()];
  const me = await signInAsGuest(server.url, mine, address);
  const them = await signInAsGuest(server.url, theirs, address);
  assert.match(me.tag, /^[A-Z][a-z]+ [A-Z][a-z]+#\d{4}$/);
  assert.equal(me.kind, 'guest');
  assert.notEqual(them.playerId, me.playerId);

  const elsewhere = (await session(mine)).data;
  assert.equal(elsewhere.playerId, me.playerId, 'the same browser at another address');
  assert.equal((await signInAsGuest(server.url, mine)).playerId, me.playerId, 'asking to be a guest again');
  const [one, other] = await (async (key) => Promise.all([post('/api/guest', { key }), post('/api/guest', { key })]))(deviceKey());
  assert.equal(one.data.playerId, other.data.playerId, 'two requests at once');
  assert.equal((await session(deviceKey())).status, 404);
  assert.equal((await post('/api/guest', { key: 'short' })).status, 400);

  const tables = server.sql("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'").map((t) => t.name as string);
  assert.ok(tables.includes('devices') && tables.includes('players'));
  const everything = JSON.stringify(tables.map((table) => server.sql(`SELECT * FROM ${table}`)));
  for (const secret of ['203.0.113.77', mine, theirs]) assert.ok(!everything.includes(secret), secret);
});

test('a new name is kept and searchable in any letter case, and a rude one changes nothing', async () => {
  const me = await guest();
  const named = (await change(me.token, { name: 'Tía Carmen' })).data;
  assert.equal(named.tag, `Tía Carmen#${me.tag.slice(-4)}`, 'the number stays while it is free');
  assert.equal((await session(me.key)).data.tag, named.tag);

  const other = await guest();
  assert.deepEqual((await find(other.token, named.tag.toUpperCase())).data, { tag: named.tag, vest: null, matches: 0 });
  assert.equal((await find(other.token, `Tía Carmen#${named.tag.endsWith('0001') ? '0002' : '0001'}`)).status, 404);
  assert.equal((await find(other.token, 'Tía Carmen')).status, 400);
  assert.equal((await find('', named.tag)).status, 401);

  const rude = await change(me.token, { name: 'sh1thead', vest: 'volt' });
  assert.deepEqual([rude.status, rude.data.error], [400, 'That name is not allowed. Choose another.']);
  const after = (await session(me.key)).data;
  assert.deepEqual([after.tag, after.vest], [named.tag, null]);
});

test('two players with one name, whatever its letter case, never share a number', async () => {
  const [a, b] = [await guest(), await guest()];
  const first = (await change(a.token, { name: 'Twin' })).data;
  // Puts b on a's number under another name, so taking the name would collide.
  server.sql(`UPDATE players SET number = ${Number(first.tag.slice(-4))} WHERE id = '${b.playerId}'`);
  const second = (await change(b.token, { name: 'TWIN' })).data;
  assert.equal(second.name, 'TWIN');
  assert.notEqual(second.tag.slice(-4), first.tag.slice(-4));
});

test('a link code gives another device the same profile, once and for 10 minutes', async () => {
  const me = await guest();
  const make = async () => (await post('/api/link-code', {}, me.token)).data;
  const { code, expiresAt } = await make();
  assert.match(code, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.ok(Math.abs(expiresAt - Date.now() - 600_000) < 5000);
  assert.ok(!JSON.stringify(server.sql('SELECT * FROM link_codes')).includes(code), 'only its hash is stored');

  const tablet = await guest();
  assert.equal((await post('/api/link', { key: tablet.key, code: 'WRNGC2DE' })).status, 404);
  const linked = await post('/api/link', { key: tablet.key, code: ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)}` });
  assert.equal(linked.data.playerId, me.playerId);
  assert.equal((await session(tablet.key)).data.playerId, me.playerId);
  assert.equal((await session(me.key)).data.playerId, me.playerId, 'the first device keeps it too');
  assert.equal((await post('/api/link', { key: deviceKey(), code })).status, 404, 'a second use');

  const [replaced, newest] = [await make(), await make()];
  assert.equal((await post('/api/link', { key: deviceKey(), code: replaced.code })).status, 404, 'a newer code ends the older');
  server.sql(`UPDATE link_codes SET expires_at = expires_at - 600000 WHERE player_id = '${me.playerId}'`);
  const late = await post('/api/link', { key: deviceKey(), code: newest.code });
  assert.deepEqual([late.status, late.data.error], [404, 'That code is wrong, used or older than 10 minutes.']);

  const racing = await make();
  const uses = await Promise.all(Array.from({ length: 5 }, () => post('/api/link', { key: deviceKey(), code: racing.code })));
  assert.deepEqual(uses.map((u) => u.status).sort(), [200, 404, 404, 404, 404], 'five devices at once');
});

test('a Google account keeps its vest for every device that signs in, and nothing else Google says', async () => {
  const laptop = deviceKey();
  const first = (await google(laptop, '5001')).data;
  assert.equal(first.kind, 'account');
  assert.ok(first.features.includes('store'));
  assert.doesNotMatch(first.name, /Ines|Rivera/);
  assert.equal((await change(first.token, { vest: 'sakura' })).data.vest, 'sakura');
  assert.equal((await change(first.token, { vest: 'gold' })).status, 400);

  const phone = (await google(deviceKey(), '5001')).data;
  assert.deepEqual([phone.playerId, phone.vest], [first.playerId, 'sakura']);
  assert.notEqual((await google(deviceKey(), '5002')).data.playerId, first.playerId);

  const kept = JSON.stringify(['players', 'identities', 'devices'].map((table) => server.sql(`SELECT * FROM ${table}`)));
  assert.ok(kept.includes('5001'));
  assert.doesNotMatch(kept, /ines|rivera|gmail/i);

  await post('/api/sign-out', { key: laptop });
  assert.equal((await session(laptop)).status, 404);
  assert.equal((await google(laptop, '5001')).data.playerId, first.playerId, 'signing in again finds the account');
});

test('a guest who signs in with Google keeps the player, unless that account already has one', async () => {
  const me = await guest();
  await change(me.token, { name: 'Keeper', vest: 'teal' });
  const code = (await post('/api/link-code', {}, me.token)).data.code;
  const upgraded = (await google(me.key, '6001')).data;
  assert.deepEqual([upgraded.playerId, upgraded.name, upgraded.vest, upgraded.kind], [me.playerId, 'Keeper', 'teal', 'account']);
  assert.equal((await post('/api/link', { key: deviceKey(), code })).status, 404, 'a code made as a guest does not open the account');
  assert.equal((await post('/api/link-code', {}, me.token)).status, 403, 'nor does the guest’s old session make one');

  const visitor = await guest();
  assert.equal((await google(visitor.key, '6001')).data.playerId, me.playerId, 'the device changes to the account’s player');
  const other = (await google(me.key, '6002')).data;
  assert.notEqual(other.playerId, me.playerId, 'another Google account on the same device is another player');
  assert.equal((await google(deviceKey(), '6001')).data.playerId, me.playerId);
});

test('a token Google did not sign for this game signs nobody in', async () => {
  const before = [count('players'), count('devices'), count('identities')];
  const hour = Math.floor(Date.now() / 1000) - 7200;
  for (const credential of [idToken({}, { key: stranger }), idToken({ aud: 'another-site' }), idToken({ iat: hour, exp: hour + 3600 }), 'junk', 7, undefined]) {
    assert.equal((await post('/api/google', { key: deviceKey(), credential })).status, 401);
  }
  assert.deepEqual([count('players'), count('devices'), count('identities')], before);
});

// Intent: save match results to the guest device profile, not matchmaking reservations.
test('a reserved seat does not count as a finished match on a guest profile', async () => {
  const six = await Promise.all(Array.from({ length: 6 }, () => guest()));
  assert.deepEqual(six.map((p) => p.matches), [0, 0, 0, 0, 0, 0]);
  await Promise.all(six.map((p) => joinMatch(server.url, p)));
  const after = await Promise.all(six.map((p) => session(p.key)));
  assert.deepEqual(after.map((p) => p.data.matches), [0, 0, 0, 0, 0, 0]);
});

test('every vest of the game can be worn', async () => {
  const me = await guest();
  for (const vest of VESTS) assert.equal((await change(me.token, { vest })).data.vest, vest);
});
