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
/** Faster than this, metres a second, a soldier carries the blaster across the body instead of at the shoulder: drawn, and hit, so. */
export const CARRY_FROM = 4.5;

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
/** The oldest actively queued player waits this long before empty places go to bots. */
export const QUEUE_BOT_FILL_MS = 20_000;

export const REGION = 'us-east';
export const LOCATION_HINT = 'enam';

// ---------- how the game plays ----------
// Every number a playtest may tune, for the page and the server alike: change it here and nowhere else.
// Metres, seconds and metres a second, unless a comment says otherwise. A number the server does not read yet says so.

/** Moving. `accel` is the hub's and `pace` a match's: how fast you reach the speed you ask for, per second. The server does not read `aim`: the page asks it for a slower walk. */
export const MOVE = {
  walk: 3.9, sprint: 6.1, crouch: 2.1, prone: 1.05, aim: 2.2, accel: 9, pace: 22, air: 0.08, lean: 10,
  jump: 3.1,
  /** A slide starts only from a run faster than `slideFrom`. */
  slide: 0.75, slideFrom: 5, slideSpeed: 7.4, slideDrag: 1.9,
  dive: 2.5, diveTime: 0.45, diveHop: 0.32, recover: 0.35,
  /** With no direction held, a vault needs a run faster than `vaultFrom`. */
  vault: 0.5, vaultFrom: 1.2, vaultMax: 1.1, vaultClear: 0.15,
} as const;
/** How high the eyes are in each stance. */
export const EYES = { stand: 1.6, crouch: 1.04, kneel: 1.14, slide: 0.8, prone: 0.42 } as const;
/** How far a full lean carries the eye aside and down. */
export const LEAN = { side: 0.46, drop: 0.07 } as const;

/** A foam dart: mass in kilograms, radius, drag coefficient, and its fall, 35% of true gravity. */
export const DART = { m: 0.00102, r: 0.0064, cd: 0.67, g: 0.35 * 9.81 };
/** How a dart curves: a `share` of them hook by `least` to `most` and roll slowly; the rest stray by about `stray` and roll fast. */
export const HOOK = { share: 0.2, least: 0.014, most: 0.036, roll: 0.8, stray: 0.0022, fastRoll: 3 } as const;
/** Aim error, in radians. Crouch, kneel and prone scale it; moving and a jump add to it. */
export const SPREAD = { hip: 0.004, scoped: 0.0025, crouch: 0.85, prone: 0.8, moving: 0.0015, air: 0.01 } as const;
/** How much a dart's speed varies, as a share of it. */
export const SPEED_JITTER = 0.025;

/** Darts in a loaded blaster, chamber included. */
export const LOAD = 25;
/** v: muzzle speed. back + fwd: the bolt's cycle. zero: the range the sight is set for. stab scales how a dart curves and `spread` the aim error. */
export const BLASTERS = [
  { v: 65, back: 0.15, fwd: 0.15, zero: 12, stab: 1, spread: 1, reload: 1.75, mags: 5 },
  { v: 55, back: 0.1, fwd: 0.09, zero: 9, stab: 1.15, spread: 1, reload: 1.15, mags: 4 },
  { v: 75, back: 0.26, fwd: 0.24, zero: 18, stab: 0.55, spread: 0.6, reload: 2.05, mags: 4 },
];
/** Seconds a change of blaster takes. The one in hand changes halfway. */
export const SWAP = 0.5;
/** How far into a reload, from 0 to 1, the old magazine is out and the new one is home. */
export const RELOAD = { out: 0.18, home: 0.68 } as const;
/** How long a press waits for the blaster to be ready, and the rest between a shot and its bolt. The server keeps the rest; only the page holds a press. */
export const TRIGGER = { press: 0.15, rest: 0.1 } as const;

/** A match: `points` win it. The online countdown uses COUNTDOWN_MS. */
export const ROUND = {
  points: 4, seconds: 180,
  /** The most darts a player fires in one point, all blasters together. Darts left in a magazine changed out do not count. */
  darts: 60,
  /** The countdown runs from `count` to 1. `won` and `over` are the pauses after a point and after the match. */
  count: 5.99, won: 4.2, over: 1.8,
  /** The bell: three steps of `step` seconds and a reach make `climb`; within `reach` of the ladder a climb can start. */
  climb: 4, step: 1.05, reach: 0.85, rung: 0.7 / 3, bellInset: 1.9,
  /** A side that cleared the field has `ring` seconds to ring, or `scene` seconds of film show it done. */
  ring: 20, scene: 5,
} as const;

/** Match bots. A pair [a, b] is a wait of `a` plus up to `b` more, at random, except in `advance`. */
export const BOTS = {
  /** Rookie, Club and Pro: aim error in radians, seconds to react, chance to dodge, and boldness. Bots on your side are always `mates`. */
  levels: [{ err: 0.05, react: 0.75, dodge: 0.12, agg: 0.55 }, { err: 0.03, react: 0.45, dodge: 0.34, agg: 1 }, { err: 0.017, react: 0.25, dodge: 0.62, agg: 1.35 }],
  mates: 1,
  /**
   * Recent points remembered, maximum extra draw weight, and opening cover targets (fractions of field dimensions). An opening route lasts
   * `routeSeconds`. The Bell runner breaks once its side is ahead, or `runnerWait` seconds after Go, by when bots have begun to move up
   * (`advance.first`). The Middle numbers, and the fields' own Middle, Bell cover and Flank, are the ones that keep all four openings closest to even in the opening study.
   */
  opening: { memory: 4, reward: 0.7, routeSeconds: 2.5, runnerWait: 18, flankDepth: 0.30, flankWidth: 0.85, northFlank: { width: 0.55, fields: ['tournament', 'shoothouse', 'shipment'] }, middleDepth: 0.30, middleWidth: 0.40, fieldMiddle: { dallas: { depth: 0.26, width: 0.30 } }, fieldBell: { shoothouse: { depth: 0.20, spread: 1 } }, fieldFlank: { dallas: { depth: 0.26, width: 0.65 } } },
  /** The speeds of a run, a run while shooting, a drop into prone cover, and a step out of cover and back. */
  run: 5.3, shootRun: 3.6, toProne: 3.2, sidestep: 2.6, accel: 9,
  /** Reaction time is the level's times this pair. It looks around every `think`. */
  react: [0.7, 0.7], think: [0.13, 0.08], firstThink: 0.2,
  /** It sees `side` radians either way, and all round within `near`. A climber counts as `climber` of the distance away. */
  see: { side: 1.25, near: 5, climber: 0.25 },
  /** Shots: how far it leads a target, as a share of the true lead; how its error grows with its own speed; the pause between shots; how squarely it must face the target. */
  shot: { lead: 0.75, moving: 0.35, tilt: 0.7, jitter: 0.03, pause: [0.62, 0.25], facing: 0.22 },
  reload: 2,
  /** A dart due within `miss` metres in `soonest` to `latest` seconds may be dodged for `time`; the level's chance is scaled by `early` past `late` seconds, and by `short` before. */
  dodge: { miss: 0.75, soonest: 0.16, latest: 1, late: 0.32, early: 1.35, short: 0.6, time: 0.75, sidestep: 0.9 },
  /** In cover: waits before the first look and later ones, shots a look (1 to 1 + `shots`), how long a look lasts, and how often it looks out on the side its target was. */
  cover: { firstWait: [0.3, 1.1], wait: [0.5, 1.5], shots: 3.4, settle: 0.18, look: 2.6, sameSide: 0.82 },
  /** Moving up: seconds between tries, from the first of the pair to the second, sooner by `ahead` for each player up; the chance to go, and how much each player up adds. */
  advance: { first: [9, 18], again: [7, 15], ahead: 0.8, chance: 0.45, more: 0.3 },
  /** Running for the bell with the field not clear: only a player up or with less than `clock` seconds left, past `depth` of the field, at `chance`. A cleared field is left to a standing player for `yours` seconds. */
  bell: { clock: 120, depth: 0.25, chance: 0.5, yours: 6 },
  /** Chances a second on the run, and seconds before the next one. */
  dive: { rate: 0.05, rest: 8 }, vault: { rate: 0.25, rest: 6 },
} as const;
