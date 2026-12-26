// Hub section 01: map. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
/* ============================================================================
   1. MAP   metres; x east, y up, z south, the spawn at the origin
   Follows the sketch: store strip on the left, spawn in the middle, range strip
   on the right with its targets up the lane, the 3v3 arena's door at the top.
   ========================================================================== */
const MAP = {
  west: -34.1, east: 36, north: -17.6, south: 20.6,
  store: { x0: -33.3, x1: -22.6, z0: -15, z1: 15 },
  range: { x0: 22.6, x1: 35.2, line: 9, back: 19.8, end: -17.2 },
  door: { half: 3.65, z: -18.1 }, // of the 3v3 arena, in the north gate
  lane: { half: 3.9, z0: -17.6, z1: -27.4 },
  field: { x0: -20, x1: 20, z0: -48, z1: -27.4 },
};
const LANES = 6, LANE_W = (MAP.range.x1 - MAP.range.x0 - 0.4) / LANES, laneX = (i) => MAP.range.x0 + 0.2 + LANE_W * (i + 0.5);
// Named areas for the logic that comes later, first match wins.
const ZONES = [
  { id: 'spawn', name: 'Spawn temple', x0: -7.1, x1: 7.1, z0: -7.1, z1: 7.1 },
  { id: 'shooting', name: 'Firing range: shooting area', x0: 22.9, x1: 35.2, z0: 9.6, z1: 19.6 },
  { id: 'store', name: 'Blossom Mart', x0: -33.3, x1: -22.6, z0: -15, z1: 15 },
];
const SPAWN = { x: 0, z: 1.1, yaw: 0 };
// Same speeds as the game's player, so distances feel the same here.
const MOVE = { walk: 3.9, sprint: 6.1, aim: 2.2, accel: 9, eye: 1.66, radius: 0.34, step: 0.55 };

const RED = 0xdf4a1e, DEEP = 0xa82a14, WHITE = 0xf3eee2, CREAM = 0xf0dcae, GREEN = 0x2c6a52, GOLD = 0xdca540, BRONZE = 0x4b4a3f,
  TILE = 0x74849c, STONE = 0xbdb5a8, STONE2 = 0x9d968b, WOOD = 0xa06f45, DWOOD = 0x54331f, INK = 0x24262b,
  TEAL = 0x178a80, PINK = 0xe85a86, ORANGE = 0xff6a2b;

Object.assign(hub, { TILE, DWOOD, WHITE, STONE2, INK, BRONZE, DEEP, STONE, RED, CREAM, GOLD, GREEN, SPAWN, MOVE, ORANGE, WOOD, MAP, LANES, laneX, LANE_W, TEAL, PINK, ZONES });
})();
