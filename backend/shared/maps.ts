import { ROUND } from './config.ts';

// Every match field, as data. The server reads it here and the game page through browser.ts, so the two cannot differ.
// x: metres east. z: metres south. r: turn. `once` rows stand on the halfway line; each `half` row is the Herons'
// side and is mirrored for the Foxes.

export type Row = [type: string, x: number, z: number, r?: number];

export interface MapData {
  id: string;
  /** As the title screen shows it. */
  name: string;
  /** Half the field, in metres. */
  fx: number;
  fz: number;
  once: Row[];
  half: Row[];
  /** Where the bots open, one per player, as [metres toward the own end, z]. */
  plan: [number, number][];
  /** How far the menu's soldier and camera move from their usual place, so that no cover stands between them. */
  menu: [number, number];
}

export interface Placement { type: string; x: number; z: number; r: number }

const PI = Math.PI, Q = PI / 2;
// A container: a chest (tansu) tent either side of a keep tent. Along lies down the field, across lies over it.
// From a keep's middle to its chest's. The tents are 0.72 and 0.73 to a side, so at this distance their walls overlap:
// a dart passes between two of them only above the walls, between the roofs.
const JOIN = 1.09;
const along = (a: number, z: number): Row[] => [['tansu', a - JOIN, z], ['keep', a, z], ['tansu', a + JOIN, z]];
const across = (a: number, z: number): Row[] => [['tansu', a, z - JOIN, Q], ['keep', a, z], ['tansu', a, z + JOIN, Q]];
// The half sizes the three larger fields share.
const LARGE = { fx: 22.86, fz: 18.29 };

export const MAPS: MapData[] = [
  // The NXL 2026 World Cup layout scaled by 0.8. Where the copied spots left a gap a player could not fit through,
  // or ran a piece into the dragon, that piece stands a little aside.
  {
    id: 'tournament', name: 'Tournament', fx: 18.29, fz: 14.63, menu: [0, 0],
    once: [['barrel', 0, 7.73], ['cart', 0, 4.85, Q], ['cart', 0, -1.19, Q], ['barrel', 0, -6.9], ['dragon', 0, -9.56]],
    half: [
      ['fuji', 12.69, 8.97, -Q], ['fujiS', 9.16, 10.34], ['fuji', 6.11, 11.46], ['fuji', 2.01, 11.46],
      ['keep', 5.56, 7.82], ['keep', 10.42, 2.4], ['keep', 15.34, -5.4], ['keep', 12.84, -7.1],
      ['casks', 15.37, 6.06], ['casks', 3.68, 2.88], ['barrel', 0.8, 2.2],
      ['tansu', 14.6, 0, Q], ['tansu', 8.94, -11.55, Q], ['shrine', 4.32, -3.47, Q], ['byobu', 8.31, -2.44, Q], ['byobu', 1.49, -11.55, Q],
      ['log', 7.34, -4.22, 2.17], ['log', 5.94, -6.25, 2.167], ['log', 2.6, -8.53, 2.518], ['taiko', 4.56, -7.3], ['planter', 5.12, -12.2, PI / 4],
    ],
    plan: [[11.4, 2.4], [7.5, -10.6], [6.5, 7.8]],
  },
  {
    id: 'shoothouse', name: 'Shoot House', ...LARGE, menu: [0, 0],
    once: [['dragon', 0, -14.6],
      ['keep', 0, -6.2 - JOIN], ['tansu', 0, -6.2, Q], ['keep', 0, -6.2 + JOIN], // centre block, north of the long lane
      ['keep', 0, 5.6 - JOIN], ['tansu', 0, 5.6, Q], ['keep', 0, 5.6 + JOIN], // centre block, south of it
      ['tansu', 0, 11.6, Q], ['tansu', 0, 12.84, Q]], // the wall that splits the junkyard
    half: [
      ...across(18.2, 0), // the wall in front of each gate
      ['keep', 8.4, -8.32 - JOIN], ['tansu', 8.4, -8.32, Q], ['tansu', 8.4, -4.88, Q], ['keep', 8.4, -4.88 + JOIN], // office wall with a door
      ...along(9.6, 3.9), // shooting range, lane side
      ...along(9.6, 7.5), // shooting range, junkyard side
      ['fujiS', 14, -9], ['casks', 15.8, -4.8], // forklift and archway
      ['fujiS', 4.4, 10, 0.6], ['fujiS', 5.6, 14, -0.5], ['casks', 2.9, 16.3], // parked cars
      ['fujiS', 13.4, 13, 1.1], ['casks', 17, 12.6], ['casks', 16, 6.6],
    ],
    plan: [[9.6, -3.6], [7.5, -15.6], [12, 7.5]],
  },
  {
    id: 'shipment', name: 'Shipment', ...LARGE, menu: [-0.5, -0.25],
    once: [['dragon', 0, -16.2], ...along(0, -12.2), ...along(0, 15.4)],
    half: [
      // North blocks, closed: two rows, checkered. Two chests are 1.07 deep together, so rows further apart than that
      // let a dart fly the length of the block between them.
      ...along(6.1, -6.2), ['keep', 6.1 - JOIN, -5.15], ['tansu', 6.1, -5.15], ['keep', 6.1 + JOIN, -5.15],
      ...along(6.1, 3.6), ...along(6.1, 7), // south blocks, open: run through the middle
      ...across(16.2, 0), // the container each team starts behind
      ['fujiS', 13.6, -12.2], ['casks', 11.4, -7.6], // forklift, barrels
      ['fujiS', 15.6, 12.4, Q], ['casks', 17.6, 7.4], ['casks', 11, 10.4], ['fujiS', 7.4, 14.6], // van, boxes, barrels, dumpsters
    ],
    plan: [[17.4, 0], [14.7, -12.2], [8.7, 7]],
  },
  {
    id: 'dallas', name: 'PSP Dallas', ...LARGE, menu: [0, 0],
    once: [['keep', 0, -0.7 - JOIN], ['tansu', 0, -0.7, Q], ['tansu', 0, 0.7, Q], ['keep', 0, 0.7 + JOIN], // the wide beam on the halfway line
      ['dragon', 0, -13.2], ['fujiS', 0, 14.3]],
    half: [
      ['casks', 19.2, -15.7], ['casks', 19.2, 5.5], // C, cans
      ['keep', 17.4, -5.4], ['keep', 14.4, -9.1], // T, temples
      ['keep', 9.9, 6.75], ['keep', 2.6, 4.6], // MT
      ['tansu', 10.9, -10.6], ['tansu', 7.4, -5.2], ['tansu', 5.8, -16.4], // MR, mini races
      ['tansu', 11, 0], // TCK
      ['casks', 2.4, -6.1], ['casks', 5, 8.7], // P, pins
      ['fujiS', 5.4, 14.4], ['fujiS', 10.7, 13.2], ['fujiS', 16.7, 12.5], // SD and MD, doritos
    ],
    plan: [[12, 0], [7.5, -14.2], [11.8, 13.2]],
  },
];

/** The named field, or the tournament one for a name this version does not know. */
export const mapOf = (id: unknown): MapData => MAPS.find((map) => map.id === id) ?? MAPS[0];

/** Every piece where it stands. The order is kept: the walk solids are pushed out of in this order. */
export function placements(map: MapData): Placement[] {
  const at = ([type, x, z, r = 0]: Row, s = 1): Placement => ({ type, x: s * x, z, r: s * r });
  return [
    ...map.once.map((row) => at(row)),
    ...[1, -1].flatMap((s) => [
      ...map.half.map((row) => at(row, s)),
      // Two flats end to end behind each start, in the spot the layout calls bamboo.
      ...[-1.04, 1.04].map((z) => at(['bamboo', s * (map.fx - 0.35), z])),
      // The bell to ring, over its ladder, in front of them.
      at(['bell', s * (map.fx - ROUND.bellInset), 0, -s * Q]),
    ]),
  ];
}

/** A match room's ticket carries its field, so the page can build it before it connects. */
export function ticketMap(address: string): string | undefined {
  const body = /[?&]ticket=([\w-]+)\./.exec(address)?.[1];
  if (!body) return undefined;
  try {
    const { map } = JSON.parse(atob(body.replaceAll('-', '+').replaceAll('_', '/')));
    return MAPS.find((known) => known.id === map)?.id;
  } catch {
    return undefined;
  }
}
