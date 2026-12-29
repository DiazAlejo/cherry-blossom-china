import type { MoveState } from '../shared/movement.ts';

/** Where one player was at each recent tick, so a shot can later be judged against what its shooter saw. */
export class History {
  private entries: { tick: number; state: MoveState }[] = [];
  private size: number;

  constructor(ticks: number) {
    // One more than the span, so that the tick exactly that long ago is still held.
    this.size = ticks + 1;
  }

  clear(): void { this.entries = []; }

  record(tick: number, state: MoveState): void {
    this.entries[tick % this.size] = { tick, state };
  }

  /** Between two ticks position and facing are blended. Null for any time not recorded: nothing is guessed. */
  at(tick: number): MoveState | null {
    const before = this.entry(Math.floor(tick));
    const after = this.entry(Math.ceil(tick));
    if (!before || !after) return null;
    const t = tick - Math.floor(tick);
    const turn = Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw));
    return {
      ...(t < 0.5 ? before : after),
      x: before.x + (after.x - before.x) * t,
      z: before.z + (after.z - before.z) * t,
      yaw: before.yaw + turn * t,
      hop: before.hop + (after.hop - before.hop) * t,
      lean: before.lean + (after.lean - before.lean) * t,
      slide: before.slide + (after.slide - before.slide) * t,
      dive: before.dive + (after.dive - before.dive) * t,
      vault: before.vault + (after.vault - before.vault) * t,
      recover: before.recover + (after.recover - before.recover) * t,
    };
  }

  private entry(tick: number): MoveState | null {
    const found = this.entries[tick % this.size];
    return found?.tick === tick ? found.state : null;
  }
}
