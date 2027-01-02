import { CARRY_FROM, HISTORY_SECONDS } from '../shared/config.ts';
import { damp } from '../shared/gait.ts';
import { travel } from '../shared/movement.ts';
import { followUpper, type Doing } from '../shared/soldier.ts';
import { blendUpperLag, UpperFollower } from '../shared/upper-pose.ts';
import { blendStride, EASE_READY, Walker } from '../shared/walker.ts';

interface CarryEdge { tick: number; ready: number; target: 0 | 1 }
interface Entry { tick: number; state: Doing; carry?: CarryEdge }

function steadyCarry(state: Doing): boolean {
  return state.climb === undefined && state.slide === 0 && state.hop === 0 && state.dive === 0 && state.recover === 0 && state.vault === 0;
}

/** Where one player was at each recent tick, so a shot can later be judged against what its shooter saw. */
export class History {
  private entries: Entry[] = [];
  private size: number;
  private tickHz: number;
  private walker = new Walker();
  private upper = new UpperFollower();
  /** The newest record. */
  latest: Doing | null = null;

  constructor(tickHz: number) {
    this.tickHz = tickHz;
    // One more than the span, so that the tick exactly that long ago is still held.
    this.size = tickHz * HISTORY_SECONDS + 1;
  }

  clear(): void { this.entries = []; this.latest = null; }

  /** Keeps a copy of `state`, with the speed the page sees the player go at since the tick before, and how their walk has come on. */
  record(tick: number, state: Doing): void {
    const previous = this.entry(tick - 1), last = previous?.state, seen = { ...state };
    if (last) {
      seen.vx = last.vx;
      seen.vz = last.vz;
      travel(seen, state.x - last.x, state.z - last.z, 1 / this.tickHz);
    } else { this.walker = new Walker(); this.upper.reset(); }
    seen.stride = this.walker.walk(seen, 1 / this.tickHz);
    seen.upperLag = followUpper(seen, this.upper, 1 / this.tickHz);
    let carry: CarryEdge | undefined;
    if (last?.stride && steadyCarry(last) && steadyCarry(seen)) {
      const from = Math.hypot(last.vx, last.vz), to = Math.hypot(seen.vx, seen.vz);
      const target = to > CARRY_FROM ? 0 : 1;
      carry = previous?.carry;
      if ((from > CARRY_FROM ? 0 : 1) !== target) {
        carry = { tick: tick - 1 + (CARRY_FROM - from) / (to - from), ready: last.stride.ready, target };
      }
    }
    this.entries[tick % this.size] = { tick, state: this.latest = seen, carry };
  }

  /** Between two ticks a pose is blended, as the page blends the ones it draws. Null for any time not recorded: nothing is guessed. */
  at(tick: number): Doing | null {
    const from = this.entry(Math.floor(tick)), to = this.entry(Math.ceil(tick));
    if (!from || !to) return null;
    const before = from.state, after = to.state;
    if (from === to) return before;
    const t = tick - Math.floor(tick);
    const blend = (from: number, to: number) => from + (to - from) * t;
    const turn = Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw));
    // At a fractional viewing phase the page can see the carry threshold a frame later than the server. Replaying
    // the readiness clock from the crossing keeps that phase; blending two eased values would start lowering the gun early.
    const edge = to.carry;
    const crossed = edge && (tick > edge.tick || (edge.target === 1 && tick === edge.tick));
    const carry = crossed ? edge : from.carry;
    const upperReady = !steadyCarry(before) || !steadyCarry(after) ? undefined : carry
      ? damp(carry.ready, carry.target, EASE_READY, (Math.floor(tick - carry.tick) + 1) / this.tickHz)
      : edge ? before.stride?.ready : undefined;
    return {
      ...(t < 0.5 ? before : after),
      upperReady,
      x: blend(before.x, after.x),
      z: blend(before.z, after.z),
      yaw: before.yaw + turn * t,
      pitch: blend(before.pitch, after.pitch),
      hop: blend(before.hop, after.hop),
      lean: blend(before.lean, after.lean),
      slide: blend(before.slide, after.slide),
      dive: blend(before.dive, after.dive),
      vault: blend(before.vault, after.vault),
      recover: blend(before.recover, after.recover),
      climb: before.climb !== undefined && after.climb !== undefined ? blend(before.climb, after.climb) : (t < 0.5 ? before : after).climb,
      upperLag: blendUpperLag(before.upperLag, after.upperLag, t),
      stride: before.stride && after.stride ? blendStride(before.stride, after.stride, t) : (t < 0.5 ? before : after).stride,
    };
  }

  private entry(tick: number): Entry | null {
    const found = this.entries[tick % this.size];
    return found?.tick === tick ? found : null;
  }
}
