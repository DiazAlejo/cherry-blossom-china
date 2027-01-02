import { HISTORY_SECONDS } from '../shared/config.ts';
import { travel } from '../shared/movement.ts';
import { followUpper, type Doing } from '../shared/soldier.ts';
import { blendUpperLag, UpperFollower } from '../shared/upper-pose.ts';
import { blendStride, Walker } from '../shared/walker.ts';

/** Where one player was at each recent tick, so a shot can later be judged against what its shooter saw. */
export class History {
  private entries: { tick: number; state: Doing }[] = [];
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
    const last = this.entry(tick - 1), seen = { ...state };
    if (last) {
      seen.vx = last.vx;
      seen.vz = last.vz;
      travel(seen, state.x - last.x, state.z - last.z, 1 / this.tickHz);
    } else { this.walker = new Walker(); this.upper.reset(); }
    seen.stride = this.walker.walk(seen, 1 / this.tickHz);
    seen.upperLag = followUpper(seen, this.upper, 1 / this.tickHz);
    this.entries[tick % this.size] = { tick, state: this.latest = seen };
  }

  /** Between two ticks a pose is blended, as the page blends the ones it draws. Null for any time not recorded: nothing is guessed. */
  at(tick: number): Doing | null {
    const before = this.entry(Math.floor(tick));
    const after = this.entry(Math.ceil(tick));
    if (!before || !after) return null;
    const t = tick - Math.floor(tick);
    const blend = (from: number, to: number) => from + (to - from) * t;
    const turn = Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw));
    return {
      ...(t < 0.5 ? before : after),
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

  private entry(tick: number): Doing | null {
    const found = this.entries[tick % this.size];
    return found?.tick === tick ? found.state : null;
  }
}
