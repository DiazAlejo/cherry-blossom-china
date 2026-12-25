// Deterministic draws for spread and hook; one sequence per shot so the server stays reproducible.

/** Returns a uniform 0..1 generator seeded by shooter and shot index. */
export function shotRng(slot: number, shotIndex: number): () => number {
  let state = ((slot + 1) * 0x9e3779b9 + shotIndex * 0x85ebca6b) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = 2 * Math.PI;

export function gauss(next: () => number): number {
  let u = 0;
  while (!u) u = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * next());
}
