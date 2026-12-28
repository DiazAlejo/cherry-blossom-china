// Hub section 01: map. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
/* ============================================================================
   1. MAP   metres; x east, y up, z south, the spawn at the origin
   Follows the sketch: store strip on the left, spawn in the middle, range strip
   on the right with its targets up the lane. The red gate at the top opens onto a
   walkway all round the netted field, with the spots a match starts from on it.
   ========================================================================== */
const MAP = {
  west: -34.1, east: 36, north: -17.6, south: 20.6,
  store: { x0: -33.3, x1: -22.6, z0: -15, z1: 15 },
  range: { x0: 22.6, x1: 35.2, line: 9, back: 19.8, end: -17.2 },
  gate: { half: 3.9 }, // the gap in the north wall
  arena: { x0: -25, x1: 25, z0: -53, apron: 3 }, // walled ground round the field, from the north wall up; apron: how far the dark strip reaches from the net
  field: { x0: -20, x1: 20, z0: -48, z1: -27.4, mouth: 2.5 }, // netted on every side; mouth: half the framed opening at mid-court, which a net gate closes
  spots: { r: 0.85, z: -25.9, xs: [-7.7, -5.7, -3.7, 3.7, 5.7, 7.7] }, // where matches start: outside the near sideline, three right beside each side of the opening
};
const LANES = 6, LANE_W = (MAP.range.x1 - MAP.range.x0 - 0.4) / LANES, laneX = (i) => MAP.range.x0 + 0.2 + LANE_W * (i + 0.5);
// Named areas for the logic that comes later, first match wins.
const ZONES = [
  { id: 'spawn', name: 'Spawn temple', x0: -7.1, x1: 7.1, z0: -7.1, z1: 7.1 },
  { id: 'shooting', name: 'Firing range: shooting area', x0: 22.9, x1: 35.2, z0: 9.6, z1: 19.6 },
  { id: 'store', name: 'Blossom Mart', x0: -33.3, x1: -22.6, z0: -15, z1: 15 },
  { id: 'arena', name: 'Playing field', x0: MAP.arena.x0, x1: MAP.arena.x1, z0: MAP.arena.z0, z1: MAP.north - 1 },
];
const SPAWN = { x: 0, z: 1.1, yaw: 0 };
// The walk itself is shared with the server, in backend/shared/hub.ts.
const MOVE = { ...NetShared.HUB_MOVE, aim: NetShared.MOVE.aim, eye: 1.66 };

const RED = 0xdf4a1e, DEEP = 0xa82a14, WHITE = 0xf3eee2, CREAM = 0xf0dcae, GREEN = 0x2c6a52, GOLD = 0xdca540, BRONZE = 0x4b4a3f,
  TILE = 0x74849c, STONE = 0xbdb5a8, STONE2 = 0x9d968b, WOOD = 0xa06f45, DWOOD = 0x54331f, INK = 0x24262b,
  TEAL = 0x178a80, PINK = 0xe85a86, ORANGE = 0xff6a2b;

Object.assign(hub, { TILE, DWOOD, WHITE, STONE2, INK, BRONZE, DEEP, STONE, RED, CREAM, GOLD, GREEN, SPAWN, MOVE, ORANGE, WOOD, MAP, LANES, laneX, LANE_W, TEAL, PINK, ZONES });
})();
