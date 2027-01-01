// How the hub is walked, by the game page and by the server alike. Metres, x east, y up, z south.
import { DECKS, SOLIDS } from './hub-shape.ts';
import { MOVE } from './config.ts';
import { Ground, loaded, turned } from './physics.ts';

export const HUB_ARENA = { x0: -25, x1: 25, z0: -53, z1: -18.6 } as const;
export const atHubArena = (x: number, z: number) => x >= HUB_ARENA.x0 && x <= HUB_ARENA.x1 && z >= HUB_ARENA.z0 && z <= HUB_ARENA.z1;

export const HUB_SPOTS = { r: 0.85, z: -25.9, xs: [-7.7, -5.7, -3.7, 3.7, 5.7, 7.7] } as const;
export const hubSpotAt = (x: number, z: number): number => HUB_SPOTS.xs.findIndex(s => Math.hypot(x - s, z - HUB_SPOTS.z) < HUB_SPOTS.r);

/** A post `r`, or a turned box `hx` by `hz`, standing from `y0` to `y1`. */
export type HubSolid = { x: number; z: number; y0: number; y1: number } & ({ r: number } | { r?: undefined; hx: number; hz: number; c: number; s: number });
/** A raised floor. */
export interface HubDeck { x: number; z: number; hx: number; hz: number; c: number; s: number; top: number }

export const HUB_MOVE = { walk: MOVE.walk, sprint: MOVE.sprint, accel: MOVE.accel, radius: 0.34, step: 0.55 } as const;

/** The hub's walls and floors as something to walk on. */
export const hubGround = (solids: HubSolid[], decks: HubDeck[]): Ground => new Ground(HUB_MOVE.radius, (ground) => {
  const { ColliderDesc } = loaded();
  for (const o of solids) {
    const half = (o.y1 - o.y0) / 2, post = o.r !== undefined;
    ground.solid(post ? ColliderDesc.cylinder(half, o.r) : ColliderDesc.cuboid(o.hx, half, o.hz), { x: o.x, y: o.y0 + half, z: o.z }, turned(post ? 0 : Math.atan2(o.s, o.c)), o.y1);
  }
  for (const d of decks) ground.floor(d.hx, d.hz, d, d.top, turned(Math.atan2(d.s, d.c)));
});

/** Half extents hold a player whatever the walls do: they reach just past the outermost ones. */
export const HUB_BOUNDS = { x: 36, z: 54, solids: SOLIDS, decks: DECKS, ground: hubGround(SOLIDS, DECKS) };

/** The highest floor here that a player whose feet are at `y` can stand on or step up to. */
export const floorAt = (x: number, z: number, y: number, ground: Ground): number => ground.floorBelow(x, z, y + HUB_MOVE.step);

/** Where each of the hub's places arrives: in the temple between its posts, the first one where the page itself starts. */
export function hubSpawn(slot: number): { x: number; z: number; y: number } {
  const x = [0, -1.2, 1.2, -3.6, 3.6][slot % 5], z = [1.1, -1.1, 3.7][Math.floor(slot / 5) % 3];
  return { x, z, y: floorAt(x, z, HUB_MOVE.step, HUB_BOUNDS.ground) };
}
