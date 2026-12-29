// The netcode the game pages use, under the names game/ reads. Vite bundles it into each page, so the page and the server run the same code.
export { RoomClient } from './netcode.ts';
export { webSocketTransport, faultyTransport } from './transport.ts';
export { MAPS, mapOf, placements, ticketMap } from './maps.ts';
export { BUTTON, emptyMove, giveWay, matchBounds, runDown, step, walkAlong } from './movement.ts';
export { useRapier, vaultAhead } from './physics.ts';
export { floorAt, HUB_BOUNDS, HUB_MOVE, HUB_SPOTS, hubGround, hubSpotAt } from './hub.ts';
export { aimSpread, DRAG, launch, rollDart, solveDartAim as solve } from './darts.ts';
export {
  BLASTERS, BOTS, CHAT_LINES, DART, EMOTES, EYES, HOOK, HUB_CAPACITY, KNEE_DOWN, LEAN, LOAD, matchVest, MOVE, NO_TEAM,
  RELOAD, ROUND, SIGNAL_GAP_MS, SIGNALS, SPEED_JITTER, SPREAD, SWAP, TEAM_SIZE, TRIGGER, VESTS,
} from './config.ts';
export { atLadder, climbRise, ladderFoot } from './bell.ts';
export { PHASE, POINT_REASON } from './protocol.ts';
export { botBrain, offlineBotPaths, botTrick } from './bots.ts';
