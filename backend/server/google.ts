// Checks the ID token Google's sign-in button hands the page: signed by Google, for this game, and not expired.
// https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
import { fromBase64 } from './tokens.ts';

export type GoogleKey = JsonWebKey & { kid?: string };

const KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
/** How far this computer's clock and Google's may disagree, in seconds. */
const CLOCK_SLACK = 60;
/** A token naming an unknown key asks Google again no more often than this, so forged ones cannot make the server flood it. */
const REFETCH_MS = 60_000;

const readPart = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64(part))) as Record<string, unknown>;

/** Google's lasting number for the person, or null if the token is not good. Nothing else in it is read, the email included. */
export async function googleSubject(token: string, clientId: string, keyFor: (kid: string) => Promise<GoogleKey | null>, now = Date.now()): Promise<string | null> {
  const [head, body, signature, extra] = token.split('.');
  if (!head || !body || !signature || extra !== undefined) return null;
  let header, claims, signed;
  try {
    header = readPart(head);
    claims = readPart(body);
    signed = fromBase64(signature);
  } catch {
    // Junk that is not base64 or JSON is simply not a token.
    return null;
  }
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const seconds = now / 1000;
  if (claims?.aud !== clientId || !ISSUERS.includes(claims.iss as string)) return null;
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SLACK <= seconds) return null;
  if (typeof claims.iat !== 'number' || claims.iat - CLOCK_SLACK > seconds) return null;
  if (typeof claims.sub !== 'string' || !claims.sub) return null;

  const jwk = await keyFor(header.kid);
  if (!jwk) return null;
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
  const good = await crypto.subtle.verify(algorithm, key, signed, new TextEncoder().encode(`${head}.${body}`));
  return good ? claims.sub : null;
}

let kept: { url: string; keys: GoogleKey[]; until: number; askedAt: number } | null = null;

/** Google's current signing keys, kept for as long as Google says they last. Whoever serves the keys decides who is signed in. */
export const googleKeys = (url = KEYS_URL) => async (kid: string): Promise<GoogleKey | null> => {
  const now = Date.now();
  const find = () => kept!.keys.find((key) => key.kid === kid) ?? null;
  if (kept?.url === url && now < kept.until) {
    const known = find();
    if (known || now - kept.askedAt < REFETCH_MS) return known;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Google's keys answered ${response.status}`);
  const { keys } = (await response.json()) as { keys: GoogleKey[] };
  const seconds = Number(/max-age=(\d+)/.exec(response.headers.get('Cache-Control') ?? '')?.[1] ?? 0);
  kept = { url, keys, until: now + seconds * 1000, askedAt: now };
  return find();
};
