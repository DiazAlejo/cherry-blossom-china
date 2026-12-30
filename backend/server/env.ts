import type { LobbyRoom } from './lobby.ts';
import type { HubRoom } from './hub.ts';
import type { MatchRoom } from './match.ts';

export interface Env {
  LOBBY: DurableObjectNamespace<LobbyRoom>;
  HUB: DurableObjectNamespace<HubRoom>;
  MATCH: DurableObjectNamespace<MatchRoom>;
  DB: D1Database;
  SIGNING_SECRET: string;
  /** Turns on the stand-in sign-in. Unset, nobody can use it. */
  DEV_SIGN_IN_KEY?: string;
  /** The game's registration with Google, a public value. Unset, there is no Google sign-in. */
  GOOGLE_CLIENT_ID?: string;
  /** Stands in for Google's signing keys in tests. Ignored unless DEV_SIGN_IN_KEY is set. */
  GOOGLE_KEYS_URL?: string;
  SIGN_IN_LIMIT: RateLimit;
  /** Profile changes, searches and link codes, counted by player. */
  PROFILE_LIMIT: RateLimit;
  /** Comma-separated origins, besides the Worker's own, whose pages may call it. */
  ALLOWED_ORIGINS?: string;
  ASSETS: Fetcher;
}
