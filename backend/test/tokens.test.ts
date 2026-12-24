// Intent: "a bad or expired ticket is refused", with tickets that are signed and short-lived (30 seconds).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { issueSession, issueTicket, readTicket } from '../server/tokens.ts';

const secret = 'a-test-secret-that-is-long-enough-000';
const place = { playerId: 'p1', name: 'One', kind: 'match' as const, room: 'match-1', team: 0 };

test('a ticket is good for 30 seconds and no longer', async () => {
  const token = await issueTicket(place, secret, 1_000_000);
  assert.equal((await readTicket(token, secret, 1_029_999))?.room, 'match-1');
  assert.equal(await readTicket(token, secret, 1_030_000), null);
});

test('altered, foreign, junk and session tokens are not tickets', async () => {
  const token = await issueTicket(place, secret);
  const [body, mac] = token.split('.');
  const moved = Buffer.from(Buffer.from(body, 'base64url').toString().replace('match-1', 'match-2')).toString('base64url');
  assert.equal(await readTicket(`${moved}.${mac}`, secret), null);
  assert.equal(await readTicket(token, 'another-secret-that-is-long-enough-00'), null);
  assert.equal(await readTicket('not.a.ticket', secret), null);
  assert.equal(await readTicket('%%%.%%%', secret), null);
  assert.equal(await readTicket(await issueSession({ playerId: 'p1', name: 'One', kind: 'account' }, secret), secret), null);
});

test('a missing secret stops the server instead of signing', async () => {
  await assert.rejects(issueTicket(place, ''), /SIGNING_SECRET/);
});
