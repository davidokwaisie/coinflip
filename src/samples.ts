import { rng, type Pair } from "./stats.ts";

export type Sample = { name: string; tries: number; pairs: Pair[] };

function make(name: string, tries: number, bothPass: number, wins: number, losses: number, bothFail: number, seed: number): Sample {
  const cells: [boolean, boolean][] = [
    ...Array(bothPass).fill([true, true]), ...Array(wins).fill([false, true]),
    ...Array(losses).fill([true, false]), ...Array(bothFail).fill([false, false]),
  ];
  const r = rng(seed);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return { name, tries, pairs: cells.map(([a, b], i) => ({ id: String(i + 1), a, b })) };
}

/** Invented results, shaped like three situations people get wrong. */
export const SAMPLES: Sample[] = [
  make("Five points up", 1, 85, 25, 18, 12, 3),
  make("Best of ten prompts", 10, 118, 24, 10, 48, 4),
  make("A real improvement", 1, 190, 52, 21, 57, 5),
];
