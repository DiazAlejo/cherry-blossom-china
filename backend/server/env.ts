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
}
