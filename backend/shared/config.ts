export type RoomKind = 'hub' | 'match';

export const RATES = {
  match: { tickHz: 30, snapshotHz: 30, inputHz: 30 },
  hub: { tickHz: 15, snapshotHz: 15, inputHz: 10 },
} as const;

export const HUB_CAPACITY = 20;
export const TEAM_SIZE = 3;
export const TEAMS = 2;
export const NO_TEAM = 255;

export const TICKET_TTL_MS = 30_000;
export const SESSION_TTL_MS = 12 * 60 * 60_000;
export const RECONNECT_MS = 20_000;
/** How long a new match waits for players who have a place in it but never connect. */
export const JOIN_DEADLINE_MS = 30_000;
export const COUNTDOWN_MS = 7_000;
/** How long a room waits to tell the lobby again after a call to it failed. */
export const LOBBY_RETRY_MS = 5_000;
/** A connection may deliver this much held-up input at once, so a network freeze is not taken for a flood. */
export const BURST_SECONDS = 5;
/** A queued player who stops asking for this long is dropped from the queue. */
export const QUEUE_STALE_MS = 10_000;

export const REGION = 'us-east';
export const LOCATION_HINT = 'enam';

// Metres and seconds, copied from the game's own player movement so prediction feels the same once connected.
export const MOVE = { walk: 3.9, sprint: 6.1, crouch: 2.1, prone: 1.05, accel: 9 } as const;

/** Half extents of each walkable area. The match one is the game's 150 x 120 ft field; the hub one is a placeholder. */
export const BOUNDS = {
  match: { x: 22.36, z: 17.79 },
  hub: { x: 40, z: 40 },
} as const;
