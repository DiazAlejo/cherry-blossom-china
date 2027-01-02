// What stands on a field or in the hub, as Rapier colliders, and the walks and rays through it. The page, the server
// and the tests each load Rapier in their own way and hand it over with `useRapier`, so nothing here imports it.
// Metres, x east, y up, z south.
import type * as RapierModule from '@dimforge/rapier3d';
import { LEAN, MOVE } from './config.ts';
import { KINDS, type Shape } from './cover.ts';
import { placements, type MapData } from './maps.ts';

type Rapier = typeof RapierModule;
export interface Spot { x: number; z: number }
export interface Point extends Spot { y: number }

const { abs, cos, hypot, max, sin } = Math;

let rapier: Rapier | null = null;
/** Call once with a loaded Rapier, before anyone walks or shoots. */
export function useRapier(module: Rapier): void { rapier = module; }
export function loaded(): Rapier {
  if (!rapier) throw new Error('useRapier was not called');
  return rapier;
}

/** Rapier's controller keeps this far from everything, so its body is that much slimmer than the walker it stands for. */
const GAP = 0.02;
/** The walker's body reaches from here to here above their feet: standing, whatever the stance. */
const TALL = 1.75;
/** Clear of the floor by more than GAP, or the floor underfoot would count as something walked into. */
const LIFT = 0.05;
const MIDDLE = (TALL + LIFT) / 2;

// Rapier's collision groups: what a collider is in the upper half, what it may meet in the lower.
const WALLS = 0x0001ffff, FLOORS = 0x0002ffff, WALKER = 0x0004ffff;
const MEETS_WALLS = 0x00040001, MEETS_FLOORS = 0x00040002;

type Turn = { x: number; y: number; z: number; w: number };
export const turned = (r: number): Turn => ({ x: 0, y: sin(r / 2), z: 0, w: cos(r / 2) });

/** Things that stand still, and one walker's body to try moves with. It holds no player: every call names a place. */
export class Ground {
  private build: (ground: Ground) => void;
  private radius: number;
  private world: RapierModule.World | null = null;
  private body!: RapierModule.Collider;
  private controller!: RapierModule.KinematicCharacterController;
  private probe!: RapierModule.Shape;
  private tops = new Map<number, number>();
  private pieces = new Map<number, number>();

  /** `build` adds the colliders. It waits for the first question asked, by when Rapier is loaded. */
  constructor(radius: number, build: (ground: Ground) => void) {
    this.radius = radius;
    this.build = build;
  }

  private ready(): RapierModule.World {
    if (this.world) return this.world;
    const R = loaded();
    this.world = new R.World({ x: 0, y: 0, z: 0 });
    this.build(this);
    const slim = this.radius - GAP;
    const half = (TALL - LIFT) / 2 - slim;
    this.probe = new R.Capsule(half, slim);
    this.body = this.world.createCollider(R.ColliderDesc.capsule(half, slim).setCollisionGroups(WALKER));
    this.controller = this.world.createCharacterController(GAP);
    // Heights are not Rapier's to decide, so nothing is climbed.
    this.controller.setMaxSlopeClimbAngle(0.01);
    // Rapier finds colliders only once a step has sorted them. They never move, so once is enough.
    this.world.step();
    return this.world;
  }

  /** A wall or a piece of cover. `top` is the height of the whole piece it belongs to, for a vault; `piece` is that piece's place in `placements`, for a hit. */
  solid(desc: RapierModule.ColliderDesc, at: Point, turn: Turn, top: number, piece = -1): void {
    const { handle } = this.world!.createCollider(desc.setTranslation(at.x, at.y, at.z).setRotation(turn).setCollisionGroups(WALLS));
    this.tops.set(handle, top);
    this.pieces.set(handle, piece);
  }

  /** A raised floor, thin so that a look down from inside a step does not find its underside. */
  floor(hx: number, hz: number, at: Spot, top: number, turn: Turn): void {
    const desc = loaded().ColliderDesc.cuboid(hx, 0.001, hz).setTranslation(at.x, top - 0.001, at.z);
    this.tops.set(this.world!.createCollider(desc.setRotation(turn).setCollisionGroups(FLOORS)).handle, top);
  }

  /** Walks `at`, whose feet are at `feet`, by `dx` and `dz`, sliding along whatever is in the way. */
  walk(at: Spot, dx: number, dz: number, feet = 0): void {
    this.ready();
    this.body.setTranslation({ x: at.x, y: feet + MIDDLE, z: at.z });
    this.controller.computeColliderMovement(this.body, { x: dx, y: 0, z: dz }, undefined, MEETS_WALLS);
    const moved = this.controller.computedMovement();
    at.x += moved.x;
    at.z += moved.z;
  }

  /** The height of the tallest piece a player standing here would touch, or 0 where there is room. */
  topAt(x: number, z: number): number {
    let top = 0;
    this.ready().intersectionsWithShape({ x, y: MIDDLE, z }, turned(0), this.probe, (hit) => {
      top = max(top, this.tops.get(hit.handle)!);
      return true;
    }, undefined, MEETS_WALLS);
    return top;
  }

  /** The highest floor here that is no higher than `reach`; the ground is at 0. */
  floorBelow(x: number, z: number, reach: number): number {
    // Started a hair higher, so a floor exactly at `reach` counts.
    const hit = this.ready().castRay(new (loaded().Ray)({ x, y: reach + 1e-4, z }, { x: 0, y: -1, z: 0 }), reach, true, undefined, MEETS_FLOORS);
    return hit ? this.tops.get(hit.collider.handle)! : 0;
  }

  /** How far along the line from `from` to `to` something solid is met, from 0 to 1; Infinity when nothing is. */
  meets(from: Point, to: Point): number {
    const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    if (!way.x && !way.y && !way.z) return Infinity;
    return this.ready().castRay(new (loaded().Ray)(from, way), 1, true, undefined, MEETS_WALLS)?.timeOfImpact ?? Infinity;
  }

  /** What `meets` finds, with the piece and the way its face looks, all from one ray: a second look past the contact misses a graze. */
  hit(from: Point, to: Point): { t: number; piece: number; normal: Point } | null {
    const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    if (!way.x && !way.y && !way.z) return null;
    const met = this.ready().castRayAndGetNormal(new (loaded().Ray)(from, way), 1, true, undefined, MEETS_WALLS);
    return met && { t: met.timeOfImpact, piece: this.pieces.get(met.collider.handle)!, normal: met.normal };
  }

  /** Metres from `at` to the nearest solid, 0 inside one; Infinity where nothing stands. */
  clearance(at: Point): number {
    const near = this.ready().projectPoint(at, true, undefined, MEETS_WALLS);
    return near ? hypot(near.point.x - at.x, near.point.y - at.y, near.point.z - at.z) : Infinity;
  }
}

/**
 * The eye of a lean: carried aside and down from `body`, drawn back toward it by steps where cover is in the way, and
 * all the way when no step is clear. The page's view, its eye of a stance and the server's darts lean by this one
 * rule, each from its own `body`: where their heights differ, low cover can draw back one lean and not another.
 */
export function leanEye(ground: Ground, body: Point, yaw: number, lean: number): Point {
  let side = lean * LEAN.side;
  for (let k = 0; k <= 6; k++, side *= 0.7) {
    const eye = { x: body.x + cos(yaw) * side, y: body.y - abs(lean) * LEAN.drop, z: body.z - sin(yaw) * side };
    if (ground.meets(body, eye) > 1) return eye;
  }
  return body;
}

/** The collider for one shape of a piece, where it stands on that piece, and how it is turned there. */
function colliderOf(shape: Shape, r: number): { desc: RapierModule.ColliderDesc; x: number; y: number; z: number; turn: Turn } {
  const { ColliderDesc } = loaded();
  if ('b' in shape) {
    const [x, y, z, hx, hy, hz, turn = 0] = shape.b;
    return { desc: ColliderDesc.cuboid(hx, hy, hz), x, y, z, turn: turned(r + turn) };
  }
  const points: number[] = [];
  const [y0, y1, top, ...ring] = shape.p;
  for (let i = 0; i < ring.length; i += 2) points.push(ring[i], y0, ring[i + 1], ring[i] * top, y1, ring[i + 1] * top);
  return { desc: ColliderDesc.convexHull(new Float32Array(points))!, x: 0, y: 0, z: 0, turn: turned(r) };
}

export const RADIUS = 0.32;
const grounds = new Map<MapData, Ground>();

/** A match field's cover, built once. */
export function groundOf(map: MapData): Ground {
  let ground = grounds.get(map);
  if (!ground) grounds.set(map, (ground = new Ground(RADIUS, (g) => {
    for (const [i, piece] of placements(map).entries()) {
      const c = cos(piece.r), s = sin(piece.r), { h, hit } = KINDS[piece.type];
      for (const shape of hit) {
        const { desc, x, y, z, turn } = colliderOf(shape, piece.r);
        g.solid(desc, { x: piece.x + x * c + z * s, y, z: piece.z - x * s + z * c }, turn, h, i);
      }
    }
  })));
  return ground;
}

/** Low cover this way that a vault carries the player over, landing inside `bounds` with room to stand, or null. */
export function vaultAhead(ground: Ground, bounds: Spot, x: number, z: number, dx: number, dz: number): { dist: number } | null {
  const length = hypot(dx, dz);
  if (length < 0.1) return null;
  dx /= length;
  dz /= length;
  let first = -1, last = 0;
  for (let i = 0; i <= 68; i++) {
    const s = i * 0.05, top = ground.topAt(x + dx * s, z + dz * s);
    if (first < 0 && (s > 2.2 || (top > 0 && top < 0.4))) return null;
    // Heights are typed to the centimetre, and a screen of 1.1 m is meant to be the highest that can be vaulted.
    if (top > MOVE.vaultMax + 1e-6) return null;
    if (top > 0) { if (first < 0) first = s; last = s; }
    else if (first >= 0) break;
  }
  const dist = last + RADIUS + 0.18;
  if (first < 0 || dist < 0.55 || dist > 4.2) return null;
  const landX = x + dx * dist, landZ = z + dz * dist;
  if (abs(landX) > bounds.x || abs(landZ) > bounds.z || ground.topAt(landX, landZ)) return null;
  return { dist };
}
