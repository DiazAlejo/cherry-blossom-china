// The netcode the game pages use, under the names game/ reads. Vite bundles it into each page, so the page and the server run the same code.
export { Interpolator, RoomClient } from './netcode.ts';
export { webSocketTransport, faultyTransport } from './transport.ts';
export { MAPS, mapOf, placements, ticketMap } from './maps.ts';
export { BUTTON, dartEye, emptyMove, giveWay, matchBounds, runDown, step, travel, walkAlong } from './movement.ts';
export { leanEye, useRapier, vaultAhead } from './physics.ts';
export { CHEST_HOLD, joint, leg, trunk } from './figure.ts';
export { BALL, FOOT, HEEL, HIP, LEG, newGait, restGait, stepGait } from './gait.ts';
export { followed, paced } from './walker.ts';
export { atHubArena, floorAt, HUB_ARENA, HUB_BOUNDS, HUB_MOVE, HUB_SPOTS, hubGround, hubSpotAt } from './hub.ts';
export { aimSpread, DRAG, launch, rollDart, solveDartAim as solve } from './darts.ts';
export {
  BLASTERS, BOTS, CARRY_FROM, CHAT_LINES, DART, EMOTES, EYES, HOOK, HUB_CAPACITY, KNEE_DOWN, LEAN, LOAD, matchVest, MOVE, NO_TEAM,
  RELOAD, ROUND, RATES, SIGNAL_GAP_MS, SIGNALS, SPEED_JITTER, SPREAD, SWAP, TEAM_SIZE, TEAMS, TRIGGER, VESTS,
} from './config.ts';
export { atLadder, climbRise, ladderFoot } from './bell.ts';
export { attackDir } from './ends.ts';
export { PHASE, POINT_REASON } from './protocol.ts';
export { botBrain, offlineBotPaths, botTrick, pickOpening, OPENINGS } from './bots.ts';
export { dragonZ, FLAT_HALF, KINDS as COVER_KINDS } from './cover.ts';
