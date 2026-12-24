import { LOCATION_HINT, REGION } from '../shared/config.ts';
import type { Env } from './env.ts';

export const lobbyStub = (env: Env) => env.LOBBY.get(env.LOBBY.idFromName(REGION), { locationHint: LOCATION_HINT });
export const hubStub = (env: Env, room: string) => env.HUB.get(env.HUB.idFromName(room), { locationHint: LOCATION_HINT });
export const matchStub = (env: Env, room: string) => env.MATCH.get(env.MATCH.idFromName(room), { locationHint: LOCATION_HINT });
