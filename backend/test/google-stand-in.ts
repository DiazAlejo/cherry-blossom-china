// Stands in for Google in tests: signs ID tokens with keys made here, and serves the public ones as Google does.
import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { GoogleKey } from '../server/google.ts';

export const CLIENT_ID = '1234567890-game.apps.googleusercontent.com';

const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const google = pair();
export const stranger = pair().privateKey;
export const publicKey = { ...google.publicKey.export({ format: 'jwk' }), kid: 'google-1', alg: 'RS256', use: 'sig' } as GoogleKey;

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** An ID token with the claims Google sends, email and name included, signed as Google unless told otherwise. */
export function idToken(claims: Record<string, unknown> = {}, { key = google.privateKey, header = {} }: { key?: KeyObject; header?: object } = {}): string {
  const now = Math.floor(Date.now() / 1000);
  const signed = `${part({ alg: 'RS256', kid: 'google-1', typ: 'JWT', ...header })}.${part({
    iss: 'https://accounts.google.com', azp: CLIENT_ID, aud: CLIENT_ID, sub: '110169484474386276334', email: 'ines.rivera@gmail.com', email_verified: true,
    name: 'Ines Rivera', iat: now, exp: now + 3600, ...claims,
  })}`;
  return `${signed}.${sign('sha256', Buffer.from(signed), key).toString('base64url')}`;
}

/** Google's address for its public keys, on this computer. */
export async function serveKeys() {
  const server = createServer((_request, response) => {
    response.setHeader('Cache-Control', 'public, max-age=3600');
    response.end(JSON.stringify({ keys: [publicKey] }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/certs`, stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}
