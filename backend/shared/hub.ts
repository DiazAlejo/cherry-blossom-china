// How the hub is walked, by the game page and by the server alike. Metres, x east, y up, z south.
import { DECKS, SOLIDS } from './hub-shape.ts';
import { MOVE } from './config.ts';

/** A post `r`, or a turned box `hx` by `hz`, standing from `y0` to `y1`. */
export type HubSolid = { x: number; z: number; y0: number; y1: number } & ({ r: number } | { r?: undefined; hx: number; hz: number; c: number; s: number });
/** A raised floor. */
export interface HubDeck { x: number; z: number; hx: number; hz: number; c: number; s: number; top: number }

export const HUB_MOVE = { walk: MOVE.walk, sprint: MOVE.sprint, accel: MOVE.accel, radius: 0.34, step: 0.55, tall: 1.75 } as const;

/** Half extents hold a player whatever the walls do: they reach just past the outermost ones. */
export const HUB_BOUNDS = { x: 36, z: 21, solids: SOLIDS, decks: DECKS };

/** The highest floor here that a player whose feet are at `y` can stand on or step up to. */
export function floorAt(x: number, z: number, y: number, decks: HubDeck[]): number {
  let top = 0;
  for (const d of decks) {
    const a = x - d.x, b = z - d.z;
    if (Math.abs(a * d.c - b * d.s) <= d.hx && Math.abs(a * d.s + b * d.c) <= d.hz && d.top > top && d.top <= y + HUB_MOVE.step) top = d.top;
  }
  return top;
}

/** Moves `p`, whose feet are at `y`, clear of every solid; three times, so corners settle. */
export function clearSolids(p: { x: number; z: number }, y: number, solids: HubSolid[]): void {
  const r = HUB_MOVE.radius;
  for (let n = 0; n < 3; n++) for (const o of solids) {
    if (y >= o.y1 - 0.02 || y + HUB_MOVE.tall <= o.y0) continue;
    const a = p.x - o.x, b = p.z - o.z;
    if (o.r !== undefined) {
      const d = Math.hypot(a, b), q = o.r + r;
      if (d < q && d > 1e-6) { p.x = o.x + a / d * q; p.z = o.z + b / d * q; }
      continue;
    }
    let u = a * o.c - b * o.s, w = a * o.s + b * o.c;
    const X = Math.max(-o.hx, Math.min(o.hx, u)), Z = Math.max(-o.hz, Math.min(o.hz, w)), d = Math.hypot(u - X, w - Z);
    if (d >= r) continue;
    if (d > 1e-6) { u = X + (u - X) / d * r; w = Z + (w - Z) / d * r; }
    else if (o.hx - Math.abs(u) < o.hz - Math.abs(w)) u = (u < 0 ? -1 : 1) * (o.hx + r);
    else w = (w < 0 ? -1 : 1) * (o.hz + r);
    p.x = o.x + u * o.c + w * o.s;
    p.z = o.z - u * o.s + w * o.c;
  }
}

/** Where each of the hub's places arrives: in the temple between its posts, the first one where the page itself starts. */
export function hubSpawn(slot: number): { x: number; z: number; y: number } {
  const x = [0, -1.2, 1.2, -3.6, 3.6][slot % 5], z = [1.1, -1.1, 3.7][Math.floor(slot / 5) % 3];
  return { x, z, y: floorAt(x, z, HUB_MOVE.step, DECKS) };
}
