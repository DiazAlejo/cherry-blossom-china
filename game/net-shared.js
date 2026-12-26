'use strict';
// Generated from backend/shared by `npm run build:game` in backend/. Do not edit.
var NetShared = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // shared/game-entry.ts
  var game_entry_exports = {};
  __export(game_entry_exports, {
    MAPS: () => MAPS,
    RoomClient: () => RoomClient,
    faultyTransport: () => faultyTransport,
    mapOf: () => mapOf,
    placements: () => placements,
    ticketMap: () => ticketMap,
    webSocketTransport: () => webSocketTransport
  });

  // shared/config.ts
  var MIN_VIEW_DELAY = 4 / 60;
  var SESSION_TTL_MS = 12 * 60 * 6e4;
  var MOVE = { walk: 3.9, sprint: 6.1, crouch: 2.1, prone: 1.05, accel: 9, pace: 22, jump: 3.1, slide: 0.75, slideSpeed: 7.4, slideDrag: 1.9, air: 0.08, lean: 10, dive: 2.5, diveTime: 0.45, diveHop: 0.32, vault: 0.5, vaultMax: 1.1, recover: 0.35 };
  var HUB_BOUNDS = { x: 40, z: 40 };

  // shared/maps.ts
  var PI = Math.PI;
  var Q = PI / 2;
  var JOIN = 1.09;
  var along = (a, z) => [["tansu", a - JOIN, z], ["keep", a, z], ["tansu", a + JOIN, z]];
  var across = (a, z) => [["tansu", a, z - JOIN, Q], ["keep", a, z], ["tansu", a, z + JOIN, Q]];
  var LARGE = { fx: 22.86, fz: 18.29 };
  var MAPS = [
    // The NXL 2026 World Cup layout scaled by 0.8. Where the copied spots left a gap a player could not fit through,
    // or ran a piece into the dragon, that piece stands a little aside.
    {
      id: "tournament",
      name: "Tournament",
      fx: 18.29,
      fz: 14.63,
      menu: [0, 0],
      once: [["barrel", 0, 7.73], ["cart", 0, 4.85, Q], ["cart", 0, -1.19, Q], ["barrel", 0, -6.9], ["dragon", 0, -9.56]],
      half: [
        ["fuji", 12.69, 8.97, -Q],
        ["fujiS", 9.16, 10.34],
        ["fuji", 6.11, 11.46],
        ["fuji", 2.01, 11.46],
        ["keep", 5.56, 7.82],
        ["keep", 10.42, 2.4],
        ["keep", 15.34, -5.4],
        ["keep", 12.84, -7.1],
        ["casks", 15.37, 6.06],
        ["casks", 3.68, 2.88],
        ["barrel", 0.8, 2.2],
        ["tansu", 14.6, 0, Q],
        ["tansu", 8.94, -11.55, Q],
        ["shrine", 4.32, -3.47, Q],
        ["byobu", 8.31, -2.44, Q],
        ["byobu", 1.49, -11.55, Q],
        ["log", 7.34, -4.22, 2.17],
        ["log", 5.94, -6.25, 2.167],
        ["log", 2.6, -8.53, 2.518],
        ["taiko", 4.56, -7.3],
        ["planter", 5.12, -12.2, PI / 4]
      ],
      plan: [[11.4, 2.4], [7.5, -10.6], [6.5, 7.8]]
    },
    {
      id: "shoothouse",
      name: "Shoot House",
      ...LARGE,
      menu: [0, 0],
      once: [
        ["dragon", 0, -14.6],
        ["keep", 0, -6.2 - JOIN],
        ["tansu", 0, -6.2, Q],
        ["keep", 0, -6.2 + JOIN],
        // centre block, north of the long lane
        ["keep", 0, 5.6 - JOIN],
        ["tansu", 0, 5.6, Q],
        ["keep", 0, 5.6 + JOIN],
        // centre block, south of it
        ["tansu", 0, 11.6, Q],
        ["tansu", 0, 12.84, Q]
      ],
      // the wall that splits the junkyard
      half: [
        ...across(18.2, 0),
        // the wall in front of each gate
        ["keep", 8.4, -8.32 - JOIN],
        ["tansu", 8.4, -8.32, Q],
        ["tansu", 8.4, -4.88, Q],
        ["keep", 8.4, -4.88 + JOIN],
        // office wall with a door
        ...along(9.6, 3.9),
        // shooting range, lane side
        ...along(9.6, 7.5),
        // shooting range, junkyard side
        ["fujiS", 14, -9],
        ["casks", 15.8, -4.8],
        // forklift and archway
        ["fujiS", 4.4, 10, 0.6],
        ["fujiS", 5.6, 14, -0.5],
        ["casks", 2.9, 16.3],
        // parked cars
        ["fujiS", 13.4, 13, 1.1],
        ["casks", 17, 12.6],
        ["casks", 16, 6.6]
      ],
      plan: [[9.6, -3.6], [7.5, -15.6], [12, 7.5]]
    },
    {
      id: "shipment",
      name: "Shipment",
      ...LARGE,
      menu: [-0.5, -0.25],
      once: [["dragon", 0, -16.2], ...along(0, -12.2), ...along(0, 15.4)],
      half: [
        // North blocks, closed: two rows, checkered. Two chests are 1.07 deep together, so rows further apart than that
        // let a dart fly the length of the block between them.
        ...along(6.1, -6.2),
        ["keep", 6.1 - JOIN, -5.15],
        ["tansu", 6.1, -5.15],
        ["keep", 6.1 + JOIN, -5.15],
        ...along(6.1, 3.6),
        ...along(6.1, 7),
        // south blocks, open: run through the middle
        ...across(16.2, 0),
        // the container each team starts behind
        ["fujiS", 13.6, -12.2],
        ["casks", 11.4, -7.6],
        // forklift, barrels
        ["fujiS", 15.6, 12.4, Q],
        ["casks", 17.6, 7.4],
        ["casks", 11, 10.4],
        ["fujiS", 7.4, 14.6]
        // van, boxes, barrels, dumpsters
      ],
      plan: [[17.4, 0], [14.7, -12.2], [8.7, 7]]
    },
    {
      id: "dallas",
      name: "PSP Dallas",
      ...LARGE,
      menu: [0, 0],
      once: [
        ["keep", 0, -0.7 - JOIN],
        ["tansu", 0, -0.7, Q],
        ["tansu", 0, 0.7, Q],
        ["keep", 0, 0.7 + JOIN],
        // the wide beam on the halfway line
        ["dragon", 0, -13.2],
        ["fujiS", 0, 14.3]
      ],
      half: [
        ["casks", 19.2, -15.7],
        ["casks", 19.2, 5.5],
        // C, cans
        ["keep", 17.4, -5.4],
        ["keep", 14.4, -9.1],
        // T, temples
        ["keep", 9.9, 6.75],
        ["keep", 2.6, 4.6],
        // MT
        ["tansu", 10.9, -10.6],
        ["tansu", 7.4, -5.2],
        ["tansu", 5.8, -16.4],
        // MR, mini races
        ["tansu", 11, 0],
        // TCK
        ["casks", 2.4, -6.1],
        ["casks", 5, 8.7],
        // P, pins
        ["fujiS", 5.4, 14.4],
        ["fujiS", 10.7, 13.2],
        ["fujiS", 16.7, 12.5]
        // SD and MD, doritos
      ],
      plan: [[12, 0], [7.5, -14.2], [11.8, 13.2]]
    }
  ];
  var mapOf = (id) => MAPS.find((map) => map.id === id) ?? MAPS[0];
  function placements(map) {
    const at = ([type, x, z, r = 0], s = 1) => ({ type, x: s * x, z, r: s * r });
    return [
      ...map.once.map((row) => at(row)),
      ...[1, -1].flatMap((s) => [
        ...map.half.map((row) => at(row, s)),
        // Two bamboo walls end to end behind each start.
        ...[-1.04, 1.04].map((z) => at(["bamboo", s * (map.fx - 0.35), z])),
        // The bell to ring, over its ladder, in front of them.
        at(["bell", s * (map.fx - 1.9), 0, -s * Q])
      ])
    ];
  }
  function ticketMap(address) {
    const body = /[?&]ticket=([\w-]+)\./.exec(address)?.[1];
    if (!body) return void 0;
    try {
      const { map } = JSON.parse(atob(body.replaceAll("-", "+").replaceAll("_", "/")));
      return MAPS.find((known) => known.id === map)?.id;
    } catch {
      return void 0;
    }
  }

  // shared/cover.ts
  var { PI: PI2, abs, atan2, cos, hypot, sin } = Math;
  var mix = (a, b, t) => a + (b - a) * t;
  var DL = 11.5;
  var dragonZ = (x) => 0.45 * cos(x * PI2 / 5.75);
  var dragonFat = (x) => x < -9.5 ? mix(0.5, 1, (x + DL) / (DL - 9.5)) : 1;
  var dragonRun = Array.from({ length: 23 }, (_, i) => {
    const x0 = -DL + i, x1 = x0 + 1, z0 = dragonZ(x0), z1 = dragonZ(x1), x = x0 + 0.5;
    return { x, z: (z0 + z1) / 2, half: hypot(1, z1 - z0) / 2, turn: atan2(z0 - z1, 1), k: dragonFat(x) };
  });
  var box4 = (hx, hz) => [-hx, -hz, hx, -hz, hx, hz, -hx, hz];
  var FUJI = [-1.045, -0.915, 1.045, -0.915, 0, 0.915];
  var FUJI_S = [-0.84, -0.73, 0.84, -0.73, 0, 0.73];
  var RUNG = 0.7 / 3;
  var screenLeaf = [0, 1, 2, 3].map((i) => [(i - 1.5) * 0.512, i & 1 ? -0.6 : 0.6]);
  var KINDS = {
    dragon: {
      h: 1.85,
      rad: 13.6,
      span: [13.3, 1],
      hit: [
        ...dragonRun.flatMap(({ x, z, half, turn, k }) => [{ b: [x, 0.34 * k, z, half + 0.02, 0.34 * k, 0.47 * k, turn] }, { b: [x, 0.79 * k, z, half + 0.02, 0.16 * k, 0.34 * k, turn] }]),
        { b: [-DL - 0.15, 0.25, dragonZ(DL), 0.22, 0.25, 0.2] },
        { b: [-0.45 + DL, 1.12, dragonZ(DL), 0.4, 0.44, 0.38] },
        { b: [DL + 0.2, 0.82, dragonZ(DL), 0.65, 0.8, 0.48] },
        { b: [DL + 1.3, 0.83, dragonZ(DL), 0.45, 0.37, 0.28] }
      ]
    },
    tansu: { h: 1.8, rad: 0.92, hit: [{ b: [0, 0.9, 0, 0.73, 0.9, 0.535] }] },
    cart: { h: 1.5, rad: 1.72, hit: [{ b: [0, 0.875, 0, 1.52, 0.625, 0.67] }, { b: [0, 0.13, 0, 1.4, 0.13, 0.6] }, ...[-1, 1].flatMap((x) => [-1, 1].map((s) => ({ b: [x, 0.29, s * 0.71, 0.29, 0.29, 0.05] })))] },
    keep: { h: 1.85, rad: 1.1, hit: [{ p: [0, 0.5, 0.88, ...box4(0.72, 0.72)] }, { b: [0, 0.8, 0, 0.56, 0.3, 0.56] }, { p: [1.05, 1.33, 0.55, ...box4(0.76, 0.76)] }, { b: [0, 1.44, 0, 0.39, 0.17, 0.39] }, { p: [1.56, 1.85, 0.2, ...box4(0.6, 0.6)] }] },
    casks: { h: 1.8, rad: 0.66, hit: [{ l: [[0, 0.54], [0.2, 0.6], [0.68, 0.6], [0.9, 0.54]] }, { l: [[0.9, 0.5], [1.1, 0.56], [1.58, 0.56], [1.8, 0.5]] }] },
    barrel: { h: 1.2, rad: 0.5, hit: [{ l: [[0, 0.414], [0.264, 0.46], [0.912, 0.46], [1.2, 0.414]] }] },
    fuji: { h: 1.8, rad: 1.4, hit: [{ p: [0, 1.8, 0.1, ...FUJI] }] },
    fujiS: { h: 1.2, rad: 1.12, hit: [{ p: [0, 1.2, 0.1, ...FUJI_S] }] },
    shrine: { h: 1.9, rad: 1.65, hit: [{ b: [0, 0.15, 0, 0.85, 0.15, 0.45] }, { b: [0, 0.42, 0, 1.05, 0.12, 0.65] }, ...[-0.72, 0.72].map((z) => ({ b: [0, 0.36, z, 1.385, 0.07, 0.07] })), { b: [0, 0.94, 0, 1, 0.4, 0.62] }, { b: [0, 1.39, 0, 1.15, 0.05, 0.825] }, { p: [1.44, 1.82, 0.25, ...box4(1.15, 0.85)] }, { l: [[1.82, 0.09], [1.9, 0.02]] }] },
    taiko: { h: 1.2, rad: 1.25, hit: [{ d: [0.48, 0.55, 0.72] }, { d: [0.43, 1.07, 0.72] }, { b: [0, 0.17, 0, 1.13, 0.17, 0.48] }] },
    byobu: { h: 1.1, rad: 1.1, hit: screenLeaf.map(([x, r]) => ({ b: [x, 0.55, 0, 0.32, 0.55, 0.03, r] })) },
    log: { h: 0.75, rad: 1.6, hit: [{ d: [0.275, 1.56, 0.48] }, { b: [0, 0.12, 0, 1.4, 0.12, 0.15] }] },
    bamboo: { h: 2.3, rad: 1.15, hit: [{ b: [0, 0.18, 0, 0.29, 0.18, 1.04] }, { b: [0, 1.27, 0, 0.155, 0.91, 1.04] }] },
    planter: { h: 1.1, rad: 1.95, hit: [0, PI2 / 2].flatMap((r) => [{ b: [0, 0.38, 0, 1.83, 0.38, 0.6, r] }, { b: [0, 0.91, 0, 1.71, 0.19, 0.39, r] }]) },
    bell: {
      h: 3.9,
      rad: 1.4,
      hit: [
        ...[1, 2, 3].map((k) => ({ b: [0, RUNG * k - 0.03, -0.2 - 0.32 * RUNG * k, 0.34 - 0.025 * k, 0.03, 0.085] })),
        { b: [0, 1.5, -0.68, 0.27, 0.035, 0.08] },
        ...[-1, 1].flatMap((s) => [0, 1, 2].flatMap((i) => [{ b: [s * (0.34 - 0.04 * i), 0.25 + 0.5 * i, -0.26 - 0.16 * i, 0.04, 0.25, 0.085] }, { b: [s * (0.34 - 0.04 * i), 0.25 + 0.5 * i, -1.07 + 0.15 * i, 0.035, 0.25, 0.08] }])),
        ...[-1, 1].map((s) => ({ b: [s * 1.05, 1.875, -0.62, 0.08, 1.875, 0.08] })),
        { b: [0, 3.62, -0.62, 1.35, 0.075, 0.075] },
        { b: [0, 3.34, -0.62, 1.15, 0.04, 0.04] },
        { b: [0, 3.12, -0.62, 0.22, 0.25, 0.22] }
      ]
    }
  };

  // shared/solids.ts
  var { PI: PI3, abs: abs2, cos: cos2, hypot: hypot2, sin: sin2 } = Math;
  var box = (x, z, hx, hz, turn = 0, h = 0) => ({ x, z, h, hx, hz, c: cos2(turn), s: sin2(turn) });
  var circ = (x, z, r, h = 0) => ({ x, z, h, r });
  var local = (place, lx, lz, hx, hz, turn = 0) => {
    const c = cos2(place.r), s = sin2(place.r);
    return box(place.x + lx * c + lz * s, place.z - lx * s + lz * c, hx, hz, place.r + turn, KINDS[place.type].h);
  };
  var pieceSolids = (place) => {
    const { type, x, z, r } = place;
    if (type === "dragon") {
      return [
        ...dragonRun.map((q) => local(place, q.x, q.z, q.half, 0.47 * q.k, q.turn)),
        local(place, DL + 0.7, dragonZ(DL), 1.05, 0.52)
      ];
    }
    const one = (hx, hz) => [local(place, 0, 0, hx, hz)];
    const mountain = (hx, hz) => [-1, 0, 1].map((k) => local(place, 0, k * hz * 2 / 3, hx * (2 - k) / 3, hz / 3));
    if (type === "tansu") return one(0.73, 0.535);
    if (type === "cart") return one(1.52, 0.76);
    if (type === "keep") return one(0.72, 0.72);
    if (type === "casks") return [circ(x, z, 0.6, KINDS.casks.h)];
    if (type === "barrel") return [circ(x, z, 0.46, KINDS.barrel.h)];
    if (type === "fuji") return mountain(1.045, 0.915);
    if (type === "fujiS") return mountain(0.84, 0.73);
    if (type === "shrine") return [...one(1.15, 0.82), ...one(1.385, 0.79)];
    if (type === "taiko") return one(1.13, 0.48);
    if (type === "byobu") return one(1.03, 0.2);
    if (type === "log") return one(1.56, 0.27);
    if (type === "bamboo") return one(0.29, 1.04);
    if (type === "planter") return [local(place, 0, 0, 1.83, 0.6), local(place, 0, 0, 1.83, 0.6, PI3 / 2)];
    if (type === "bell") {
      const post = (side) => {
        const { x: px, z: pz } = local(place, side * 1.05, -0.62, 0, 0);
        return circ(px, pz, 0.12, KINDS.bell.h);
      };
      return [local(place, 0, -0.75, 0.38, 0.4), post(-1), post(1)];
    }
    return [];
  };
  var walks = /* @__PURE__ */ new Map();
  function walkOf(map) {
    let walk = walks.get(map);
    if (!walk) walks.set(map, walk = placements(map).flatMap(pieceSolids));
    return walk;
  }
  var cm = (v) => Math.round(v * 100) / 100;
  var matchBounds = (map) => ({ x: cm(map.fx + 1.7), z: cm(map.fz + 1.7), walk: walkOf(map) });
  var RADIUS = 0.32;
  function overlaps(p, rad, o) {
    const dx = p.x - o.x, dz = p.z - o.z;
    if ("r" in o) return hypot2(dx, dz) < o.r + rad;
    const u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c;
    const eu = u - Math.max(-o.hx, Math.min(o.hx, u)), ev = v - Math.max(-o.hz, Math.min(o.hz, v));
    return hypot2(eu, ev) < rad;
  }
  function firstAlong(walk, x, z, dx, dz, reach) {
    let best = null, bestAt = Infinity;
    for (const o of walk) {
      for (let s = 0; s <= reach; s += 0.05) {
        if (!overlaps({ x: x + dx * s, z: z + dz * s }, RADIUS, o)) continue;
        if (s < bestAt) {
          bestAt = s;
          best = o;
        }
        break;
      }
    }
    return best;
  }
  function vaultAhead(walk, x, z, dx, dz) {
    const length = hypot2(dx, dz);
    if (length < 0.1) return null;
    dx /= length;
    dz /= length;
    const low = firstAlong(walk, x, z, dx, dz, 2.2);
    if (!low || low.h < 0.4 || low.h > MOVE.vaultMax) return null;
    let lastHit = 0, hit = false;
    for (let s = 0.05; s <= 3.4; s += 0.05) {
      let any = false;
      for (const o of walk) {
        if (!overlaps({ x: x + dx * s, z: z + dz * s }, RADIUS, o)) continue;
        if (o.h > MOVE.vaultMax) return null;
        any = true;
      }
      if (any) {
        hit = true;
        lastHit = s;
      } else if (hit) break;
    }
    const dist = lastHit + RADIUS + 0.18;
    if (!hit || dist < 0.55 || dist > 4.2) return null;
    const land = { x: x + dx * dist, z: z + dz * dist };
    if (walk.some((o) => overlaps(land, RADIUS, o))) return null;
    return { h: low.h, dist };
  }
  function pushOut(p, rad, walk) {
    let hit = false;
    for (let it = 0; it < 2; it++) {
      for (const o of walk) {
        const dx = p.x - o.x, dz = p.z - o.z;
        if ("r" in o) {
          const d = hypot2(dx, dz), R1 = o.r + rad;
          if (d < R1) {
            const k = d > 1e-4 ? R1 / d : 1;
            p.x = o.x + dx * k;
            p.z = o.z + dz * k;
            hit = true;
          }
        } else {
          const u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c;
          const cu = Math.max(-o.hx, Math.min(o.hx, u)), cw = Math.max(-o.hz, Math.min(o.hz, v));
          const eu = u - cu, ev = v - cw, d = hypot2(eu, ev);
          if (d >= rad) continue;
          let nu = u, nv = v;
          if (d > 1e-5) {
            nu = cu + eu / d * rad;
            nv = cw + ev / d * rad;
          } else {
            const a = o.hx - abs2(u), b = o.hz - abs2(v);
            if (a < b) nu = (u < 0 ? -1 : 1) * (o.hx + rad);
            else nv = (v < 0 ? -1 : 1) * (o.hz + rad);
          }
          p.x = o.x + nu * o.c + nv * o.s;
          p.z = o.z - nu * o.s + nv * o.c;
          hit = true;
        }
      }
    }
    return hit;
  }

  // shared/movement.ts
  var BUTTON = { sprint: 1, crouch: 2, prone: 4, kneel: 8, jump: 16, leanLeft: 32, leanRight: 64 };
  var emptyMove = () => ({
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    stance: 0,
    hop: 0,
    vy: 0,
    slide: 0,
    lean: 0,
    held: 0,
    dive: 0,
    vault: 0,
    recover: 0
  });
  var SUBSTEP = 1 / 60;
  var GRAVITY = 9.81;
  var RADIUS2 = 0.32;
  var clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  var pressed = (buttons, bit) => (buttons & bit) !== 0;
  var rose = (buttons, held, bit) => pressed(buttons, bit) && !pressed(held, bit);
  var fill = (out, state) => {
    out.x = state.x;
    out.z = state.z;
    out.vx = state.vx;
    out.vz = state.vz;
    out.yaw = state.yaw;
    out.pitch = state.pitch;
    out.stance = state.stance;
    out.hop = state.hop;
    out.vy = state.vy;
    out.slide = state.slide;
    out.lean = state.lean;
    out.held = state.held;
    out.dive = state.dive;
    out.vault = state.vault;
    out.recover = state.recover;
    return out;
  };
  function wish(input) {
    let f = input.forward / 127;
    let r = input.right / 127;
    const length = Math.hypot(f, r);
    if (length > 1) {
      f /= length;
      r /= length;
    }
    const sin4 = Math.sin(input.yaw), cos4 = Math.cos(input.yaw);
    return { f, r, x: -sin4 * f + cos4 * r, z: -cos4 * f - sin4 * r };
  }
  function hubStep(state, input, dt, bounds, out) {
    const { f, x: wx, z: wz } = wish(input);
    const prone = pressed(input.buttons, BUTTON.prone);
    const sprinting = pressed(input.buttons, BUTTON.sprint) && f > 0.3 && !prone;
    const stance = prone ? 2 : pressed(input.buttons, BUTTON.crouch) && !sprinting ? 1 : 0;
    const speed = stance === 2 ? MOVE.prone : sprinting ? MOVE.sprint : stance === 1 ? MOVE.crouch : MOVE.walk;
    let { x, z, vx, vz } = state;
    const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
    const h = dt / parts;
    const blend = 1 - Math.exp(-MOVE.accel * h);
    for (let i = 0; i < parts; i++) {
      vx += (wx * speed - vx) * blend;
      vz += (wz * speed - vz) * blend;
      x = clamp(x + vx * h, -bounds.x, bounds.x);
      z = clamp(z + vz * h, -bounds.z, bounds.z);
    }
    return fill(out, { x, z, vx, vz, yaw: input.yaw, pitch: input.pitch, stance, hop: 0, vy: 0, slide: 0, lean: 0, held: input.buttons, dive: 0, vault: 0, recover: 0 });
  }
  function matchStep(state, input, dt, bounds, out) {
    let { x, z, vx, vz, hop, vy, slide, lean, stance, dive, vault, recover } = state;
    const held = state.held;
    const walk = bounds.walk ?? [];
    const { f, x: wx, z: wz } = wish(input);
    const asked = Math.hypot(wx, wz) > 0.1;
    const busy = dive > 0 || vault > 0;
    if (!busy && rose(input.buttons, held, BUTTON.jump)) {
      if (stance === 2) stance = 1;
      else if (hop <= 0 && vy <= 0 && recover <= 0) {
        const dirX = asked ? wx : Math.hypot(vx, vz) > 0.4 ? vx : -Math.sin(input.yaw);
        const dirZ = asked ? wz : Math.hypot(vx, vz) > 0.4 ? vz : -Math.cos(input.yaw);
        const over = asked || Math.hypot(vx, vz) > 1.2 ? vaultAhead(walk, x, z, dirX, dirZ) : null;
        if (over) {
          vault = MOVE.vault;
          stance = 0;
          slide = 0;
          hop = 0;
          vy = 0;
          const speed = over.dist / MOVE.vault;
          const len = Math.hypot(dirX, dirZ) || 1;
          vx = dirX / len * speed;
          vz = dirZ / len * speed;
        } else {
          stance = 0;
          slide = 0;
          vy = MOVE.jump;
        }
      }
    }
    const prone = pressed(input.buttons, BUTTON.prone);
    const sprintHeld = pressed(input.buttons, BUTTON.sprint) && f > 0.3;
    if (!busy && rose(input.buttons, held, BUTTON.prone) && sprintHeld && hop <= 0 && vy <= 0 && recover <= 0 && stance !== 2) {
      dive = MOVE.diveTime;
      vault = 0;
      slide = 0;
      stance = 2;
      hop = 0;
      vy = 0;
      recover = 0;
      const dirX = asked ? wx : Math.hypot(vx, vz) > 0.4 ? vx : -Math.sin(input.yaw);
      const dirZ = asked ? wz : Math.hypot(vx, vz) > 0.4 ? vz : -Math.cos(input.yaw);
      const len = Math.hypot(dirX, dirZ) || 1;
      const speed = MOVE.dive / MOVE.diveTime;
      vx = dirX / len * speed;
      vz = dirZ / len * speed;
    }
    if (dive > 0) {
      dive = Math.max(0, dive - dt);
      const t = 1 - dive / MOVE.diveTime;
      hop = 4 * MOVE.diveHop * t * (1 - t);
      stance = 2;
      slide = 0;
      vy = 0;
      const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
      const h = dt / parts;
      for (let i = 0; i < parts; i++) {
        const n = Math.max(1, Math.ceil(Math.hypot(vx, vz) * h / 0.12));
        for (let s = 0; s < n; s++) {
          const p = { x: x + vx * h / n, z: z + vz * h / n };
          pushOut(p, RADIUS2, walk);
          x = p.x;
          z = p.z;
        }
        x = clamp(x, -bounds.x, bounds.x);
        z = clamp(z, -bounds.z, bounds.z);
      }
      if (dive <= 0) {
        hop = 0;
        stance = 2;
        recover = MOVE.recover;
        const p = { x, z };
        pushOut(p, RADIUS2, walk);
        x = p.x;
        z = p.z;
      }
    } else if (vault > 0) {
      vault = Math.max(0, vault - dt);
      const t = 1 - vault / MOVE.vault;
      hop = Math.sin(Math.PI * t) * (MOVE.vaultMax + 0.15);
      stance = 0;
      slide = 0;
      vy = 0;
      x = clamp(x + vx * dt, -bounds.x, bounds.x);
      z = clamp(z + vz * dt, -bounds.z, bounds.z);
      if (vault <= 0) {
        hop = 0;
        const p = { x, z };
        pushOut(p, RADIUS2, walk);
        x = clamp(p.x, -bounds.x, bounds.x);
        z = clamp(p.z, -bounds.z, bounds.z);
      }
    } else {
      const air = hop > 0 || vy > 0;
      if (air) {
        hop += vy * dt - GRAVITY * dt * dt / 2;
        vy -= GRAVITY * dt;
        if (hop <= 0) {
          hop = 0;
          vy = 0;
        }
      }
      const sprinting2 = sprintHeld && !prone;
      if (rose(input.buttons, held, BUTTON.crouch) && hop <= 0 && vy <= 0 && stance === 0 && recover <= 0) {
        const run = Math.hypot(vx, vz);
        if (run > 5) {
          slide = MOVE.slide;
          const k = MOVE.slideSpeed / run;
          vx *= k;
          vz *= k;
        }
      }
      if (prone) stance = 2;
      else if (pressed(input.buttons, BUTTON.kneel) && hop <= 0 && slide <= 0) stance = 3;
      else if (slide > 0 || pressed(input.buttons, BUTTON.crouch)) stance = 1;
      else stance = 0;
      const low = stance === 1 || stance === 3;
      if (sprinting2 && low && slide <= 0 && asked) stance = 0;
      if (recover > 0) {
        recover = Math.max(0, recover - dt);
        stance = 2;
      }
      const speed = stance === 0 ? sprinting2 ? MOVE.sprint : MOVE.walk : stance === 2 ? MOVE.prone : MOVE.crouch;
      const parts = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
      const h = dt / parts;
      for (let i = 0; i < parts; i++) {
        if (slide > 0) {
          slide -= h;
          const k = Math.exp(-MOVE.slideDrag * h);
          vx *= k;
          vz *= k;
        } else {
          const pace = hop > 0 || vy > 0 ? MOVE.pace * MOVE.air : MOVE.pace;
          const blend = 1 - Math.exp(-pace * h);
          vx += (wx * speed - vx) * blend;
          vz += (wz * speed - vz) * blend;
        }
        const n = Math.max(1, Math.ceil(Math.hypot(vx, vz) * h / 0.12));
        for (let s = 0; s < n; s++) {
          const p = { x: x + vx * h / n, z: z + vz * h / n };
          pushOut(p, RADIUS2, walk);
          x = p.x;
          z = p.z;
        }
        x = clamp(x, -bounds.x, bounds.x);
        z = clamp(z, -bounds.z, bounds.z);
      }
    }
    const sprinting = sprintHeld && !prone && dive <= 0;
    const leanWanted = ((pressed(input.buttons, BUTTON.leanRight) ? 1 : 0) - (pressed(input.buttons, BUTTON.leanLeft) ? 1 : 0)) * (sprinting ? 0 : 1);
    lean += (leanWanted - lean) * (1 - Math.exp(-MOVE.lean * dt));
    return fill(out, { x, z, vx, vz, yaw: input.yaw, pitch: input.pitch, stance, hop, vy, slide: Math.max(0, slide), lean, held: input.buttons, dive: Math.max(0, dive), vault: Math.max(0, vault), recover: Math.max(0, recover) });
  }
  function step(state, input, dt, bounds, out = emptyMove(), kind = "match") {
    return kind === "hub" ? hubStep(state, input, dt, bounds, out) : matchStep(state, input, dt, bounds, out);
  }

  // shared/rng.ts
  var TAU = 2 * Math.PI;

  // shared/darts.ts
  var { PI: PI4, atan2: atan22, cos: cos3, hypot: hypot3, sin: sin3, tan } = Math;
  var TAU2 = 2 * PI4;
  var DART = { m: 102e-5, r: 64e-4, cd: 0.67, g: 0.35 * 9.81 };
  var DRAG = 0.5 * 1.225 * DART.cd * PI4 * DART.r ** 2 / DART.m;
  var BLASTERS = [
    { v: 65, back: 0.15, fwd: 0.15, zero: 12, stab: 1, reload: 1.75, mags: 5 },
    { v: 55, back: 0.1, fwd: 0.09, zero: 9, stab: 1.15, reload: 1.15, mags: 4 },
    { v: 75, back: 0.26, fwd: 0.24, zero: 18, stab: 0.55, reload: 2.05, mags: 4 }
  ];
  function solve(r, v0) {
    let a = 0;
    for (let it = 0; it < 7; it++) {
      let x = 0, y = 0, t = 0, vx = v0 * cos3(a), vy = v0 * sin3(a);
      const h = 0.012;
      while (x < r && t < 2.6) {
        const s = hypot3(vx, vy);
        vx -= DRAG * s * vx * h;
        vy -= (DRAG * s * vy + DART.g) * h;
        x += vx * h;
        y += vy * h;
        t += h;
      }
      if (Math.abs(y) < 0.02) break;
      a = Math.max(-1.3, Math.min(0.8, a - y / Math.max(r, 1) * 0.85));
    }
    return atan22(sin3(a), cos3(a));
  }
  var LIFT = BLASTERS.map((b) => tan(solve(b.zero, b.v)));

  // shared/protocol.ts
  var PROTOCOL_VERSION = 6;
  var TYPE = { input: 1, ping: 2, shot: 3, reload: 4, welcome: 10, snapshot: 11, joined: 12, left: 13, phase: 14, pong: 15, fired: 16, hit: 17 };
  var HEADER = 2;
  var PLAYER_BYTES = 51;
  var INPUT_BYTES = 7;
  var ANGLE = 32767 / Math.PI;
  var packAngle = (radians) => Math.round(Math.atan2(Math.sin(radians), Math.cos(radians)) * ANGLE);
  var axis = (v) => Math.max(-127, Math.min(127, Math.round(v)));
  function quantizeInput(input, out = {}) {
    out.seq = input.seq;
    out.forward = axis(input.forward);
    out.right = axis(input.right);
    out.yaw = packAngle(input.yaw) / ANGLE;
    out.pitch = packAngle(input.pitch) / ANGLE;
    out.buttons = input.buttons & 255;
    return out;
  }
  function frame(type, bodyBytes) {
    const bytes = new Uint8Array(HEADER + bodyBytes);
    const view = new DataView(bytes.buffer);
    view.setUint8(0, PROTOCOL_VERSION);
    view.setUint8(1, type);
    return [bytes, view];
  }
  function encodeClient(message) {
    if (message.type === "ping") {
      const [bytes2, view2] = frame(TYPE.ping, 4);
      view2.setUint32(2, message.time >>> 0);
      return bytes2;
    }
    if (message.type === "reload") return frame(TYPE.reload, 0)[0];
    if (message.type === "shot") {
      const [bytes2, view2] = frame(TYPE.shot, 14);
      view2.setUint8(2, message.blaster);
      view2.setInt16(3, packAngle(message.yaw));
      view2.setInt16(5, packAngle(message.pitch));
      view2.setFloat64(7, message.viewTick);
      view2.setUint8(15, Math.round(Math.min(1, Math.max(0, message.ads ?? 0)) * 255));
      return bytes2;
    }
    const { inputs } = message;
    const [bytes, view] = frame(TYPE.input, 5 + inputs.length * INPUT_BYTES);
    view.setUint32(2, inputs[0].seq);
    view.setUint8(6, inputs.length);
    inputs.forEach((input, i) => {
      const at = 7 + i * INPUT_BYTES;
      view.setInt8(at, axis(input.forward));
      view.setInt8(at + 1, axis(input.right));
      view.setInt16(at + 2, packAngle(input.yaw));
      view.setInt16(at + 4, packAngle(input.pitch));
      view.setUint8(at + 6, input.buttons);
    });
    return bytes;
  }
  function open(bytes) {
    if (bytes.length < HEADER) throw new Error("message too short");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint8(0) !== PROTOCOL_VERSION) throw new Error("protocol version mismatch");
    return [view.getUint8(1), view];
  }
  var exact = (view, bodyBytes) => {
    if (view.byteLength !== HEADER + bodyBytes) throw new Error("wrong message length");
  };
  function decodeServer(bytes) {
    const [type, view] = open(bytes);
    switch (type) {
      case TYPE.welcome:
        exact(view, 7);
        return {
          type: "welcome",
          slot: view.getUint8(2),
          team: view.getUint8(3),
          tickHz: view.getUint8(4),
          snapshotHz: view.getUint8(5),
          inputHz: view.getUint8(6),
          sendHz: view.getUint8(7),
          map: view.getUint8(8)
        };
      case TYPE.snapshot: {
        const count = view.getUint8(10);
        exact(view, 9 + count * PLAYER_BYTES);
        const players = [];
        for (let i = 0, at = 11; i < count; i++, at += PLAYER_BYTES) {
          players.push({
            slot: view.getUint8(at),
            x: view.getFloat32(at + 1),
            z: view.getFloat32(at + 5),
            vx: view.getFloat32(at + 9),
            vz: view.getFloat32(at + 13),
            yaw: view.getInt16(at + 17) / ANGLE,
            pitch: view.getInt16(at + 19) / ANGLE,
            stance: view.getUint8(at + 21),
            hop: view.getFloat32(at + 22),
            vy: view.getFloat32(at + 26),
            slide: view.getFloat32(at + 30),
            lean: view.getFloat32(at + 34),
            held: view.getUint8(at + 38),
            dive: view.getFloat32(at + 39),
            vault: view.getFloat32(at + 43),
            recover: view.getFloat32(at + 47)
          });
        }
        return { type: "snapshot", tick: view.getUint32(2), ackSeq: view.getUint32(6), players };
      }
      case TYPE.joined:
        return {
          type: "joined",
          slot: view.getUint8(2),
          team: view.getUint8(3),
          name: new TextDecoder().decode(bytes.subarray(5, 5 + view.getUint8(4)))
        };
      case TYPE.left:
        exact(view, 1);
        return { type: "left", slot: view.getUint8(2) };
      case TYPE.phase:
        exact(view, 5);
        return { type: "phase", phase: view.getUint8(2), remainingMs: view.getUint32(3) };
      case TYPE.pong:
        exact(view, 4);
        return { type: "pong", time: view.getUint32(2) };
      case TYPE.fired:
        exact(view, 18);
        return {
          type: "fired",
          slot: view.getUint8(2),
          blaster: view.getUint8(3),
          x: view.getFloat32(4),
          y: view.getFloat32(8),
          z: view.getFloat32(12),
          yaw: view.getInt16(16) / ANGLE,
          pitch: view.getInt16(18) / ANGLE
        };
      case TYPE.hit:
        exact(view, 14);
        return { type: "hit", by: view.getUint8(2), slot: view.getUint8(3), x: view.getFloat32(4), y: view.getFloat32(8), z: view.getFloat32(12) };
      default:
        throw new Error("unknown message type");
    }
  }

  // shared/netcode.ts
  var RING = 64;
  var MAX_UNSEEN = 48;
  var SNAP = 1;
  var Predictor = class {
    state = null;
    lastCorrection = 0;
    largestCorrection = 0;
    seq = 0;
    acked = 0;
    ring = Array.from({ length: RING }, () => ({ seq: 0, forward: 0, right: 0, yaw: 0, pitch: 0, buttons: 0 }));
    /** Where the player was before the newest input, and what is left of past corrections: only for drawing. */
    before = { x: 0, z: 0, hop: 0 };
    offset = { x: 0, z: 0, hop: 0 };
    dt;
    kind;
    bounds;
    constructor(kind, inputHz, bounds) {
      this.kind = kind;
      this.bounds = bounds;
      this.dt = 1 / inputHz;
    }
    /**
     * Null when there is nothing to tell the server: no answer yet, too many inputs unanswered, or a player at rest
     * asking for the same as last time. The server moves a player only when an input arrives, so both sides can stop.
     */
    predict(control) {
      const state = this.state;
      if (!state || this.seq - this.acked >= MAX_UNSEEN) return null;
      const last = this.ring[this.seq % RING];
      const input = this.ring[(this.seq + 1) % RING];
      quantizeInput({ ...control, seq: this.seq + 1 }, input);
      this.before.x = state.x;
      this.before.z = state.z;
      this.before.hop = state.hop;
      if (this.seq && !input.forward && !input.right && input.yaw === last.yaw && input.pitch === last.pitch && input.buttons === last.buttons && state.vx * state.vx + state.vz * state.vz < 1e-4 && state.hop === 0 && state.vy === 0 && state.slide === 0 && Math.abs(state.lean) < 1e-3 && state.dive === 0 && state.vault === 0 && state.recover === 0) return null;
      this.seq++;
      step(state, input, this.dt, this.bounds, state, this.kind);
      return input;
    }
    reconcile(authoritative, ackSeq) {
      this.acked = Math.max(this.acked, ackSeq);
      const first = !this.state;
      const state = this.state ??= emptyMove();
      const wasX = state.x, wasZ = state.z, wasHop = state.hop;
      state.x = authoritative.x;
      state.z = authoritative.z;
      state.vx = authoritative.vx;
      state.vz = authoritative.vz;
      state.yaw = authoritative.yaw;
      state.pitch = authoritative.pitch;
      state.stance = authoritative.stance;
      state.hop = authoritative.hop;
      state.vy = authoritative.vy;
      state.slide = authoritative.slide;
      state.lean = authoritative.lean;
      state.held = authoritative.held;
      state.dive = authoritative.dive;
      state.vault = authoritative.vault;
      state.recover = authoritative.recover;
      for (let s = this.acked + 1; s <= this.seq; s++) step(state, this.ring[s % RING], this.dt, this.bounds, state, this.kind);
      const dx = wasX - state.x, dz = wasZ - state.z, dh = wasHop - state.hop;
      this.lastCorrection = first ? 0 : Math.hypot(dx, dz);
      this.largestCorrection = Math.max(this.largestCorrection, this.lastCorrection);
      if (first || this.lastCorrection > SNAP) {
        this.before.x = state.x;
        this.before.z = state.z;
        this.before.hop = state.hop;
        this.offset.x = this.offset.z = this.offset.hop = 0;
      } else {
        this.before.x -= dx;
        this.before.z -= dz;
        this.before.hop -= dh;
        this.offset.x += dx;
        this.offset.z += dz;
        this.offset.hop += dh;
      }
    }
    /**
     * Where to draw the player: `part` of the way from the step before to the newest one, with what is left of
     * any correction fading over `dt` seconds.
     */
    drawn(part, dt, out) {
      if (!this.state) return;
      const fade = Math.exp(-30 * dt);
      this.offset.x *= fade;
      this.offset.z *= fade;
      this.offset.hop *= fade;
      out.x = this.before.x + (this.state.x - this.before.x) * part + this.offset.x;
      out.z = this.before.z + (this.state.z - this.before.z) * part + this.offset.z;
      out.hop = this.before.hop + (this.state.hop - this.before.hop) * part + this.offset.hop;
    }
  };
  var HELD = 32;
  var JUMPED = 3;
  var emptyPose = () => ({ x: 0, z: 0, yaw: 0, pitch: 0, stance: 0, hop: 0, slide: 0, lean: 0, dive: 0, vault: 0, recover: 0 });
  var Interpolator = class {
    players = /* @__PURE__ */ new Map();
    push(slot, sample) {
      let player = this.players.get(slot);
      if (!player) {
        player = { ring: Array.from({ length: HELD }, () => ({ time: 0, ...emptyPose() })), count: 0 };
        this.players.set(slot, player);
      }
      const kept = player.ring[player.count++ % HELD];
      kept.time = sample.time;
      kept.x = sample.x;
      kept.z = sample.z;
      kept.yaw = sample.yaw;
      kept.pitch = sample.pitch;
      kept.stance = sample.stance;
      kept.hop = sample.hop;
      kept.slide = sample.slide;
      kept.lean = sample.lean;
      kept.dive = sample.dive;
      kept.vault = sample.vault;
      kept.recover = sample.recover;
    }
    remove(slot) {
      this.players.delete(slot);
    }
    /** Fills and returns `out`, or null when nothing has arrived for this player. */
    sample(slot, time, out = emptyPose()) {
      const player = this.players.get(slot);
      if (!player) return null;
      const { ring, count } = player;
      let a = count - 1, b = a;
      while (a > 0 && a > count - HELD && ring[a % HELD].time > time) b = a--;
      const from = ring[a % HELD], to = ring[b % HELD];
      const span = to.time - from.time;
      const dx = to.x - from.x, dz = to.z - from.z;
      const t = span > 0 && dx * dx + dz * dz < JUMPED * JUMPED ? Math.min(1, Math.max(0, (time - from.time) / span)) : 1;
      const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
      out.x = from.x + dx * t;
      out.z = from.z + dz * t;
      out.yaw = from.yaw + turn * t;
      out.pitch = from.pitch + (to.pitch - from.pitch) * t;
      out.stance = (t < 0.5 ? from : to).stance;
      out.hop = from.hop + (to.hop - from.hop) * t;
      out.slide = from.slide + (to.slide - from.slide) * t;
      out.lean = from.lean + (to.lean - from.lean) * t;
      out.dive = from.dive + (to.dive - from.dive) * t;
      out.vault = from.vault + (to.vault - from.vault) * t;
      out.recover = from.recover + (to.recover - from.recover) * t;
      return out;
    }
  };
  var RoomClient = class {
    slot = -1;
    team = -1;
    phase = -1;
    inputHz = 0;
    sendHz = 0;
    snapshotHz = 0;
    tickHz = 0;
    /** The match's field, its index in maps.ts. */
    map = 0;
    rttMs = 0;
    /** Milliseconds of `frame` for which others had nothing newer to be drawn towards. */
    staleMs = 0;
    closed = false;
    predictor = null;
    /** Where `frame` says to draw the local player. */
    draw = { x: 0, z: 0, hop: 0 };
    latest = /* @__PURE__ */ new Map();
    roster = /* @__PURE__ */ new Map();
    /** Slots the server has tagged out. */
    out = /* @__PURE__ */ new Set();
    onFired = () => {
    };
    onHit = () => {
    };
    interpolator = new Interpolator();
    onReady = () => {
    };
    onRoster = () => {
    };
    onPhase = () => {
    };
    onSnapshot = () => {
    };
    /** Called once, however the connection ended. */
    onClose = () => {
    };
    /** Predicted already, waiting to share a message. */
    unsent = [];
    lastTick = 0;
    waiting = 0;
    pingAt = -Infinity;
    clockOffset = null;
    transport;
    kind;
    now;
    constructor(transport, kind, now = () => performance.now()) {
      this.transport = transport;
      this.kind = kind;
      this.now = now;
      transport.onMessage = (bytes) => this.receive(bytes);
      transport.onClose = (code) => this.ended(code);
    }
    /** Predicts one input and sends it once its message is full. False when there was nothing to predict. */
    tick(control) {
      if (this.closed) return false;
      const input = this.predictor?.predict(control);
      if (input) this.unsent.push(input);
      if (this.unsent.length && (!input || this.unsent.length >= Math.round(this.inputHz / this.sendHz))) {
        this.transport.send(encodeClient({ type: "input", inputs: this.unsent }));
        this.unsent.length = 0;
      }
      return !!input;
    }
    /** `dt` seconds of play: sends the inputs due, pings, and moves `draw`. */
    frame(dt, control) {
      if (this.closed || this.slot < 0) return;
      const now = this.now();
      if (now - this.pingAt >= 2e3) {
        this.pingAt = now;
        this.ping();
      }
      const predictor = this.predictor;
      if (!predictor?.state) return;
      if (!(dt > 0)) dt = 0;
      const view = this.viewTime();
      if (view !== null && view > this.lastTick / this.tickHz) this.staleMs += dt * 1e3;
      const length = 1 / this.inputHz;
      this.waiting = Math.min(this.waiting + dt, 0.25);
      while (this.waiting > length - 1e-9) {
        if (!this.tick(control)) {
          this.waiting = length;
          break;
        }
        this.waiting -= length;
      }
      predictor.drawn(this.waiting / length, dt, this.draw);
    }
    ping() {
      this.transport.send(encodeClient({ type: "ping", time: Math.floor(this.now()) }));
    }
    close() {
      if (this.closed) return;
      this.transport.close();
      this.ended(1e3);
    }
    /** Asks for one dart, naming the step at which the others are being drawn so the server can judge it from there. */
    fire(blaster, yaw, pitch, ads = 0) {
      const time = this.viewTime();
      if (time === null) return;
      this.transport.send(encodeClient({ type: "shot", blaster, yaw, pitch, viewTick: time * this.tickHz, ads }));
    }
    reload() {
      this.transport.send(encodeClient({ type: "reload" }));
    }
    remote(slot, out) {
      const time = this.viewTime();
      return time === null || slot === this.slot ? null : this.interpolator.sample(slot, time, out);
    }
    viewTime() {
      if (this.clockOffset === null) return null;
      const delay = Math.max(MIN_VIEW_DELAY, 2 / this.snapshotHz);
      return this.now() / 1e3 + this.clockOffset - delay;
    }
    ended(code) {
      if (this.closed) return;
      this.closed = true;
      this.onClose(code);
    }
    /** A server that says something this cannot read is left, not guessed at. */
    refuse() {
      this.transport.close();
      this.ended(4002);
    }
    receive(bytes) {
      if (this.closed) return;
      let message;
      try {
        message = decodeServer(bytes);
      } catch {
        return this.refuse();
      }
      if (this.slot < 0 !== (message.type === "welcome")) return this.refuse();
      switch (message.type) {
        case "welcome":
          if (!message.tickHz || !message.snapshotHz || !message.inputHz || !message.sendHz) return this.refuse();
          if (!MAPS[message.map]) return this.refuse();
          ({ slot: this.slot, team: this.team, map: this.map, tickHz: this.tickHz, snapshotHz: this.snapshotHz, inputHz: this.inputHz, sendHz: this.sendHz } = message);
          this.roster.set(message.slot, { team: message.team, name: "" });
          this.predictor = new Predictor(this.kind, message.inputHz, this.kind === "hub" ? HUB_BOUNDS : matchBounds(MAPS[message.map]));
          this.onReady();
          if (!this.closed) this.onRoster();
          break;
        case "joined":
          this.roster.set(message.slot, { team: message.team, name: message.name });
          this.onRoster();
          break;
        case "left":
          if (message.slot === this.slot) break;
          this.roster.delete(message.slot);
          this.latest.delete(message.slot);
          this.out.delete(message.slot);
          this.interpolator.remove(message.slot);
          this.onRoster();
          break;
        case "phase":
          this.phase = message.phase;
          this.onPhase(message.phase, message.remainingMs);
          break;
        case "fired":
          this.onFired(message);
          break;
        case "hit":
          this.out.add(message.slot);
          this.onHit(message);
          break;
        case "pong":
          this.rttMs = Math.floor(this.now()) - message.time;
          break;
        case "snapshot": {
          if (message.ackSeq > this.predictor.seq || !message.players.every((p) => Number.isFinite(p.x + p.z + p.vx + p.vz + p.hop + p.vy + p.slide + p.lean + p.dive + p.vault + p.recover))) return this.refuse();
          if (message.tick <= this.lastTick) break;
          this.lastTick = message.tick;
          const time = message.tick / this.tickHz;
          const offset = time - this.now() / 1e3;
          this.clockOffset = this.clockOffset === null || Math.abs(offset - this.clockOffset) > 0.5 ? offset : this.clockOffset + (offset - this.clockOffset) * 0.1;
          for (const player of message.players) {
            this.latest.set(player.slot, player);
            if (player.slot === this.slot) this.predictor.reconcile(player, message.ackSeq);
            else this.interpolator.push(player.slot, { time, x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, stance: player.stance, hop: player.hop, slide: player.slide, lean: player.lean, dive: player.dive, vault: player.vault, recover: player.recover });
          }
          this.onSnapshot(message);
          break;
        }
      }
    }
  };

  // shared/transport.ts
  function webSocketTransport(url, onOpen = () => {
  }) {
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    const transport = {
      send: (bytes) => {
        if (socket.readyState === 1) socket.send(bytes);
      },
      close: () => socket.close(1e3),
      onMessage: () => {
      },
      onClose: () => {
      }
    };
    socket.addEventListener("open", onOpen);
    socket.addEventListener("message", (event) => transport.onMessage(typeof event.data === "string" ? new Uint8Array() : new Uint8Array(event.data)));
    socket.addEventListener("close", (event) => transport.onClose(event.code));
    return transport;
  }
  function faultyTransport(inner, { lagMs = 0, jitterMs = 0, holdMs = 0, holdEveryMs = 5e3 }) {
    const started = performance.now();
    let closed = false;
    function line() {
      const queue = [];
      let last = 0;
      return (deliver) => {
        const now = performance.now();
        let at = Math.max(last, now + lagMs / 2 + Math.random() * jitterMs);
        const into = (at - started) % holdEveryMs;
        if (at - started >= holdEveryMs && into < holdMs) at += holdMs - into;
        last = at;
        queue.push(deliver);
        setTimeout(() => {
          const next = queue.shift();
          if (!closed) next();
        }, at - now);
      };
    }
    const up = line(), down = line();
    const transport = {
      send: (bytes) => up(() => inner.send(bytes)),
      close: () => {
        closed = true;
        inner.close();
      },
      onMessage: () => {
      },
      onClose: () => {
      }
    };
    inner.onMessage = (bytes) => down(() => transport.onMessage(bytes));
    inner.onClose = (code) => {
      closed = true;
      transport.onClose(code);
    };
    return transport;
  }
  return __toCommonJS(game_entry_exports);
})();
