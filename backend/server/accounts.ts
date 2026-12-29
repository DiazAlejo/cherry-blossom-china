// Players, the browsers that belong to them, their sign-ins and link codes, all in D1.
// A browser proves who it is with a random key it made and keeps. The server stores the key's hash, and never an address.
import { featuresOf, type AccountKind, type Feature } from '../shared/access.ts';
import { VESTS } from '../shared/config.ts';
import { nameKey, startingName, tagOf } from './names.ts';
import { toBase64 } from './tokens.ts';

export type Provider = 'google' | 'dev';
export interface Profile {
  playerId: string; name: string; tag: string; kind: AccountKind; features: readonly Feature[];
  /** Null until the player has chosen one. */
  vest: string | null;
  /** Saved matches this player finished. */
  matches: number;
  wins: number;
}

export const LINK_CODE_MS = 10 * 60_000;
// Without 0, O, 1, I and L, which are misread when copied from one screen to another.
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
// A name has 9,999 numbers. This many picks miss a free one only when nearly all are taken.
const NUMBER_TRIES = 20;

async function hash(text: string): Promise<string> {
  return toBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

/** 32 random bytes in URL-safe base64, as the page makes them. */
export const isDeviceKey = (key: unknown): key is string => typeof key === 'string' && /^[\w-]{43}$/.test(key);

const anyNumber = () => 1 + Math.floor(Math.random() * 9999);

/** Gives a player this name, with their number if it is free under it and another if not. False when no number was found. */
export async function rename(db: D1Database, playerId: string, name: string): Promise<boolean> {
  const own = await db.prepare('SELECT number FROM players WHERE id = ?').bind(playerId).first<number>('number');
  for (let i = 0; i < NUMBER_TRIES; i++) {
    const number = (i === 0 && own) || anyNumber();
    const { meta } = await db.prepare('UPDATE OR IGNORE players SET name = ?, name_key = ?, number = ? WHERE id = ?').bind(name, nameKey(name), number, playerId).run();
    if (meta.changes) return true;
  }
  return false;
}

async function createPlayer(db: D1Database, wanted?: string): Promise<string> {
  const id = `player-${crypto.randomUUID()}`;
  for (let i = 0; i < NUMBER_TRIES; i++) {
    const name = wanted ?? startingName();
    const { meta } = await db.prepare('INSERT OR IGNORE INTO players (id, name, name_key, number, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, name, nameKey(name), anyNumber(), Date.now()).run();
    if (meta.changes) return id;
  }
  throw new Error('no free number for a new player');
}

export async function playerOfDevice(db: D1Database, key: string): Promise<string | null> {
  return db.prepare('SELECT player_id FROM devices WHERE key_hash = ?').bind(await hash(key)).first<string>('player_id');
}

async function giveDevice(db: D1Database, key: string, playerId: string): Promise<void> {
  await db.prepare('INSERT INTO devices (key_hash, player_id, created_at) VALUES (?, ?, ?) ON CONFLICT (key_hash) DO UPDATE SET player_id = excluded.player_id')
    .bind(await hash(key), playerId, Date.now()).run();
}

export async function forgetDevice(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM devices WHERE key_hash = ?').bind(await hash(key)).run();
}

/** The player this browser already is, or a new guest. Asking twice with one key gives one player. */
export async function guestOf(db: D1Database, key: string): Promise<string> {
  const known = await playerOfDevice(db, key);
  if (known) return known;
  const id = await createPlayer(db);
  await db.prepare('INSERT OR IGNORE INTO devices (key_hash, player_id, created_at) VALUES (?, ?, ?)').bind(await hash(key), id, Date.now()).run();
  // Another request with this key may have come first; theirs is the player.
  return (await playerOfDevice(db, key))!;
}

/** The player with this sign-in. One seen for the first time goes to `guest`, or to a new player when there is none or they already have an account. */
export async function playerOfIdentity(db: D1Database, provider: Provider, subject: string, guest: string | null, name?: string): Promise<string> {
  const find = () => db.prepare('SELECT player_id FROM identities WHERE provider = ? AND subject = ?').bind(provider, subject).first<string>('player_id');
  const claim = (id: string) => db.prepare('INSERT OR IGNORE INTO identities (provider, subject, player_id) VALUES (?, ?, ?)').bind(provider, subject, id).run();
  let found = await find();
  if (!found && guest) {
    await claim(guest);
    found = await find();
  }
  if (!found) {
    await claim(await createPlayer(db, name));
    found = await find();
  }
  return found!;
}

/** Signs a browser in with Google. A guest keeps their player, unless this Google account already has one: then the browser changes to that. */
export async function signInWithGoogle(db: D1Database, subject: string, key: string): Promise<string> {
  const playerId = await playerOfIdentity(db, 'google', subject, await playerOfDevice(db, key));
  await giveDevice(db, key, playerId);
  // Codes are for guests: an account adds a device by signing in there.
  await db.prepare('DELETE FROM link_codes WHERE player_id = ?').bind(playerId).run();
  return playerId;
}

/** A new code for a guest, which ends the one before. */
export async function makeLinkCode(db: D1Database, playerId: string, now = Date.now()): Promise<{ code: string; expiresAt: number }> {
  // Bytes past the last whole run of letters are dropped, or the first letters would come up more often.
  const fair = 256 - (256 % CODE_LETTERS.length);
  let code = '';
  while (code.length < CODE_LENGTH) for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) if (byte < fair && code.length < CODE_LENGTH) code += CODE_LETTERS[byte % CODE_LETTERS.length];
  const expiresAt = now + LINK_CODE_MS;
  await db.prepare('INSERT INTO link_codes (code_hash, player_id, expires_at) VALUES (?, ?, ?) ON CONFLICT (player_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at')
    .bind(await hash(code), playerId, expiresAt).run();
  return { code, expiresAt };
}

/** Gives a browser the player a code was made for. Null when the code is wrong, used or too old. */
export async function useLinkCode(db: D1Database, code: string, key: string, now = Date.now()): Promise<string | null> {
  // Deleting and reading in one statement is what makes a code work once, however many ask at the same moment.
  const row = await db.prepare('DELETE FROM link_codes WHERE code_hash = ? RETURNING player_id, expires_at')
    .bind(await hash(code.toUpperCase().replace(/[^A-Z0-9]/g, ''))).first<{ player_id: string; expires_at: number }>();
  if (!row || row.expires_at <= now) return null;
  await giveDevice(db, key, row.player_id);
  return row.player_id;
}

export async function wearVest(db: D1Database, playerId: string, vest: (typeof VESTS)[number]): Promise<void> {
  await db.prepare("INSERT INTO loadouts (player_id, slot, item_id) VALUES (?, 'vest', ?) ON CONFLICT (player_id, slot) DO UPDATE SET item_id = excluded.item_id")
    .bind(playerId, `vest-${vest}`).run();
}

const PROFILE = `SELECT p.id, p.name, p.number,
  EXISTS (SELECT 1 FROM identities i WHERE i.player_id = p.id) AS account,
  (SELECT l.item_id FROM loadouts l WHERE l.player_id = p.id AND l.slot = 'vest') AS vest,
  (SELECT COUNT(*) FROM match_players m WHERE m.player_id = p.id AND m.finished = 1) AS matches,
  (SELECT COUNT(*) FROM match_players m JOIN matches g ON g.id = m.match_id
    WHERE m.player_id = p.id AND m.finished = 1
      AND m.team = CASE WHEN g.score_foxes > g.score_herons THEN 0 ELSE 1 END) AS wins
  FROM players p`;
interface Row { id: string; name: string; number: number; account: number; vest: string | null; matches: number; wins: number }

function toProfile(row: Row | null): Profile | null {
  if (!row) return null;
  const kind = row.account ? 'account' : 'guest';
  return { playerId: row.id, name: row.name, tag: tagOf(row.name, row.number), kind, features: featuresOf(kind), vest: row.vest?.replace(/^vest-/, '') ?? null, matches: row.matches, wins: row.wins };
}

export const profileOf = async (db: D1Database, playerId: string) => toProfile(await db.prepare(`${PROFILE} WHERE p.id = ?`).bind(playerId).first<Row>());

export const findPlayer = async (db: D1Database, key: string, number: number) => toProfile(await db.prepare(`${PROFILE} WHERE p.name_key = ? AND p.number = ?`).bind(key, number).first<Row>());
