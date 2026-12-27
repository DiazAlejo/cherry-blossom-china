// Intent: "Sign in with Google" decides who a player is, so only a token Google signed for this game counts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { googleSubject } from '../server/google.ts';
import { CLIENT_ID, idToken, publicKey, stranger } from './google-stand-in.ts';

const keyFor = async (kid: string) => (kid === 'google-1' ? publicKey : null);
const read = (token: string, now?: number) => googleSubject(token, CLIENT_ID, keyFor, now);

test('a token Google signed for this game names its subject', async () => {
  assert.equal(await read(idToken()), '110169484474386276334');
});

test('a token signed by anyone else, altered, or under a key Google does not have is refused', async () => {
  assert.equal(await read(idToken({}, { key: stranger })), null);
  const [head, , signature] = idToken().split('.');
  const [, otherBody] = idToken({ sub: '1' }).split('.');
  assert.equal(await read(`${head}.${otherBody}.${signature}`), null);
  assert.equal(await read(idToken({}, { header: { kid: 'google-2' } })), null);
  const unsigned = idToken({}, { header: { alg: 'none' } });
  assert.equal(await read(unsigned), null);
  assert.equal(await read(`${unsigned.split('.').slice(0, 2).join('.')}.`), null);
  assert.equal(await read(idToken({}, { header: { alg: 'HS256' } })), null);
});

test('a genuine token for another site, from another issuer, or without a subject is refused', async () => {
  assert.equal(await read(idToken({ aud: 'another-site.apps.googleusercontent.com' })), null);
  assert.equal(await read(idToken({ aud: [CLIENT_ID] })), null);
  assert.equal(await read(idToken({ iss: 'https://accounts.example.com' })), null);
  assert.equal(await read(idToken({ sub: undefined })), null);
});

test('a token is good for the hour Google gives it, with a minute for clocks that disagree', async () => {
  const from = Math.floor(Date.now() / 1000);
  const token = idToken({ iat: from, exp: from + 3600 });
  assert.ok(await read(token, (from + 3659) * 1000));
  assert.equal(await read(token, (from + 3660) * 1000), null);
  assert.ok(await read(token, (from - 60) * 1000));
  assert.equal(await read(token, (from - 61) * 1000), null);
  assert.equal(await read(idToken({ exp: undefined })), null);
});

test('junk is refused without an error', async () => {
  for (const junk of ['', 'a.b.c', '%%%.%%%.%%%', 'bnVsbA.bnVsbA.AAAA', `${idToken()}.more`]) assert.equal(await read(junk), null, junk);
});
