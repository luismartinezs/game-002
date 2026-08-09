// Seeded pseudo-random number generation (mulberry32).
//
// The generator needs to advance, so it carries one mutable number in a small
// box object. Nothing else in the game holds hidden random state: every roll
// goes through a Rng that was created from an explicit seed, which is what
// makes a run reproducible from its seed alone.

export type Rng = { s: number };

export const makeRng = (seed: number): Rng => ({ s: seed >>> 0 });

/** Uniform float in [0, 1). */
export const rand = (r: Rng): number => {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Uniform float in [lo, hi). */
export const randRange = (r: Rng, lo: number, hi: number): number =>
  lo + rand(r) * (hi - lo);

/** Uniform integer in [lo, hi] inclusive. */
export const randInt = (r: Rng, lo: number, hi: number): number =>
  Math.floor(lo + rand(r) * (hi - lo + 1));

export const randChance = (r: Rng, p: number): boolean => rand(r) < p;

export const pick = <T>(r: Rng, arr: readonly T[]): T => {
  if (arr.length === 0) throw new Error("pick from empty array");
  return arr[Math.floor(rand(r) * arr.length)]!;
};

/** Fisher-Yates on a copy. Never mutates the input. */
export const shuffled = <T>(r: Rng, arr: readonly T[]): T[] => {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(r) * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
};

/** Pick up to `n` distinct entries, weighted by `weightOf`. Zero weight is never picked. */
export const pickWeighted = <T>(
  r: Rng,
  arr: readonly T[],
  n: number,
  weightOf: (item: T) => number,
): T[] => {
  const pool = arr.map((item) => ({ item, w: Math.max(0, weightOf(item)) })).filter((e) => e.w > 0);
  const out: T[] = [];
  while (out.length < n && pool.length > 0) {
    let total = 0;
    for (const e of pool) total += e.w;
    let roll = rand(r) * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i]!.w;
      if (roll <= 0) {
        idx = i;
        break;
      }
    }
    out.push(pool[idx]!.item);
    pool.splice(idx, 1);
  }
  return out;
};
