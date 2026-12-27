export type RoomKind = 'hub' | 'match';

// inputHz is movement steps a second and sendHz the messages that carry them. Cloudflare bills incoming
// messages, so a 60 Hz match packs two steps into each.
export const RATES = {
  match: { tickHz: 60, snapshotHz: 60, inputHz: 60, sendHz: 30 },
  hub: { tickHz: 15, snapshotHz: 15, inputHz: 10, sendHz: 10 },
} as const;

export const MAX_INPUTS_PER_MESSAGE = 2;
/** The least time others are drawn in the past, in seconds: four updates of a match. */
export const MIN_VIEW_DELAY = 4 / 60;
/** How far back a match room remembers where each player was, for lag compensation. */
export const HISTORY_SECONDS = 1;
/** The most a shot's targets are rewound to what its shooter saw: beyond this, cover would protect too late. */
export const REWIND_MS = 150;

/** Faster than this, metres a second, a kneeling player is up off the knee: drawn, and hit, crouched. */
export const KNEE_DOWN = 0.5;

export const HUB_CAPACITY = 15;
/** The game's vests, in the order messages number them. */
export const VESTS = ['blue', 'orange', 'teal', 'yellow', 'arctic', 'sakura', 'midnight', 'volt'] as const;
/** What a player wears until their page says otherwise. */
export const FIRST_VEST = VESTS.indexOf('orange');
/** Kept out of matches: the helmet takes the vest's colour, and above cover these two look like a side's plastic. */
const SIDE_VESTS = ['yellow', 'blue'];
/** The vest a match shows for the one a player picked, by name. The hub shows every vest as picked. */
export const matchVest = (vest: string): string => SIDE_VESTS.includes(vest) ? VESTS[FIRST_VEST] : vest;
/** All a hub player can say, and every emote. A message carries the number of one: the lines first, then the emotes. */
export const CHAT_LINES = ['Hello!', 'Who wants a match?', 'Follow me!', 'Yes', 'No', 'Nice vest!', 'Good game!', 'Thanks!', 'See you!'] as const;
export const EMOTES = ['Wave', 'Salute', 'Point', 'Cheer', 'Dance', 'Bow'] as const;
export const SIGNALS: readonly string[] = [...CHAT_LINES, ...EMOTES];
/** The least time between two of them from one player. */
export const SIGNAL_GAP_MS = 1_000;
/** One that comes up to this much early still counts, because the network can bring two closer together than they were sent. */
export const SIGNAL_EARLY_MS = 200;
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

// Metres and seconds copied from the game's player movement, except accel, which is the hub's.
export const MOVE = { walk: 3.9, sprint: 6.1, crouch: 2.1, prone: 1.05, accel: 9, pace: 22, jump: 3.1, slide: 0.75, slideSpeed: 7.4, slideDrag: 1.9, air: 0.08, lean: 10, dive: 2.5, diveTime: 0.45, diveHop: 0.32, vault: 0.5, vaultMax: 1.1, vaultClear: 0.15, recover: 0.35 } as const;
