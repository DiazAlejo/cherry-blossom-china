import type { Doing } from '../shared/soldier.ts';

/** Where one player was at each recent tick, so a shot can later be judged against what its shooter saw. */
export class History {
  private entries: { tick: number; state: Doing }[] = [];
  private size: number;

  constructor(ticks: number) {
    // One more than the span, so that the tick exactly that long ago is still held.
    this.size = ticks + 1;
  }

  clear(): void { this.entries = []; }

  record(tick: number, state: Doing): void {
    this.entries[tick % this.size] = { tick, state };
  }

  /** Between two ticks a pose is blended, as the page blends the ones it draws. Null for any time not recorded: nothing is guessed. */
  at(tick: number): Doing | null {
    const before = this.entry(Math.floor(tick));
    const after = this.entry(Math.ceil(tick));
    if (!before || !after) return null;
    const t = tick - Math.floor(tick);
    const blend = (from: number, to: number) => from + (to - from) * t;
    // A timer only runs down. One that went up is a move begun between the two, which halfway in was never under way.
    const left = (from: number, to: number) => (to > from ? (t < 0.5 ? from : to) : blend(from, to));
    const turn = Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw));
    return {
      ...(t < 0.5 ? before : after),
      x: blend(before.x, after.x),
      z: blend(before.z, after.z),
      yaw: before.yaw + turn * t,
      pitch: blend(before.pitch, after.pitch),
      hop: blend(before.hop, after.hop),
      lean: blend(before.lean, after.lean),
      slide: left(before.slide, after.slide),
      dive: left(before.dive, after.dive),
      vault: left(before.vault, after.vault),
      recover: left(before.recover, after.recover),
      climb: before.climb !== undefined && after.climb !== undefined ? blend(before.climb, after.climb) : (t < 0.5 ? before : after).climb,
    };
  }

  private entry(tick: number): Doing | null {
    const found = this.entries[tick % this.size];
    return found?.tick === tick ? found.state : null;
  }
}
