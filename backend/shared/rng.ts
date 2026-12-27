// The draws behind each dart's spread and hook. They come from ChaCha20 (RFC 8439), because a simpler generator could be
// worked back from a few darts seen in flight, and then every later one known in advance.

const rotl = (v: number, by: number) => (v << by) | (v >>> (32 - by));

function quarter(s: Uint32Array, a: number, b: number, c: number, d: number): void {
  s[a] += s[b]; s[d] = rotl(s[d] ^ s[a], 16);
  s[c] += s[d]; s[b] = rotl(s[b] ^ s[c], 12);
  s[a] += s[b]; s[d] = rotl(s[d] ^ s[a], 8);
  s[c] += s[d]; s[b] = rotl(s[b] ^ s[c], 7);
}

/** A match's secret: eight random words. It must never be sent, logged or saved where a player could read it. */
export const newSecret = (): Uint32Array => crypto.getRandomValues(new Uint32Array(8));

/** A uniform 0..1 generator for one shot, the same for the same secret, shooter and shot number. */
export function shotRng(secret: Uint32Array, slot: number, shotIndex: number): () => number {
  const input = Uint32Array.of(0x61707865, 0x3320646e, 0x79622d32, 0x6b206574, ...secret, 0, slot, shotIndex, 0);
  const block = new Uint32Array(16);
  let used = 16;
  return () => {
    if (used === 16) {
      block.set(input);
      for (let round = 0; round < 10; round++) {
        for (let i = 0; i < 4; i++) quarter(block, i, 4 + i, 8 + i, 12 + i);
        for (let i = 0; i < 4; i++) quarter(block, i, 4 + ((i + 1) & 3), 8 + ((i + 2) & 3), 12 + ((i + 3) & 3));
      }
      for (let i = 0; i < 16; i++) block[i] += input[i];
      input[12]++;
      used = 0;
    }
    return block[used++] / 4294967296;
  };
}

const TAU = 2 * Math.PI;

export function gauss(next: () => number): number {
  let u = 0;
  while (!u) u = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * next());
}
