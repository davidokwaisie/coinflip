/** Paired-eval statistics. Every function is pure; randomness always comes from a seeded generator. */

export type Pair = { id: string; a: boolean; b: boolean };
export type Counts = { n: number; wins: number; losses: number; bothPass: number; bothFail: number };
export type Calibration = { passAgree: number; passTotal: number; failAgree: number; failTotal: number };

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function count(pairs: Pair[]): Counts {
  const c = { n: pairs.length, wins: 0, losses: 0, bothPass: 0, bothFail: 0 };
  for (const { a, b } of pairs) {
    if (a && b) c.bothPass++;
    else if (b) c.wins++;
    else if (a) c.losses++;
    else c.bothFail++;
  }
  return c;
}

/** Chance of k heads in n fair flips, for every k. Built in log space so large n does not underflow. */
export function fairCoin(n: number): number[] {
  const out: number[] = [];
  let log = -n * Math.LN2;
  for (let k = 0; k <= n; k++) {
    out.push(Math.exp(log));
    log += Math.log(n - k) - Math.log(k + 1);
  }
  return out;
}

/** Exact two-sided McNemar test: were the examples that changed split more unevenly than a fair coin would? */
export function mcnemar(wins: number, losses: number): number {
  const n = wins + losses;
  if (n === 0) return 1;
  const tail = fairCoin(n).slice(0, Math.min(wins, losses) + 1).reduce((s, x) => s + x, 0);
  return Math.min(1, 2 * tail);
}

/** Probability of at least one result this extreme across `tries` independent attempts (Šidák). */
export const adjustForTries = (p: number, tries: number) => 1 - (1 - p) ** tries;

/** Inverse normal CDF (Acklam's approximation, relative error below 1.2e-9). */
export function z(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p > 0.5) return -z(1 - p);
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p));
    return ((((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1));
  }
  const q = p - 0.5, r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Paired examples needed to detect this win/loss split (Connor 1987). Null when there is no lift to detect. */
export function examplesNeeded(winRate: number, lossRate: number, tries = 1, power = 0.8): number | null {
  const lift = winRate - lossRate, moved = winRate + lossRate;
  if (Math.abs(lift) < 1e-9) return null;
  const alpha = 1 - 0.95 ** (1 / tries);
  return Math.ceil((z(1 - alpha / 2) * Math.sqrt(moved) + z(power) * Math.sqrt(moved - lift ** 2)) ** 2 / lift ** 2);
}

/** How much of a true lift survives this judge: 1 is a perfect judge, 0 is a random one. */
export const judgeSignal = (c: Calibration) => c.passAgree / c.passTotal + c.failAgree / c.failTotal - 1;

const binomial = (n: number, p: number, r: () => number) => {
  let k = 0;
  for (let i = 0; i < n; i++) if (r() < p) k++;
  return k;
};

/**
 * 95% percentile bootstrap for the lift. With a calibration set, each replicate also redraws the judge's
 * accuracy, so doubt about the judge widens the interval instead of being ignored.
 * Assumes the judge makes the same mistakes on both prompts.
 */
export function liftInterval(c: Counts, cal: Calibration | null, reps = 2000, seed = 1): [number, number] | null {
  if (c.n === 0) return null;
  const r = rng(seed), out: number[] = [], pw = c.wins / c.n, pl = c.losses / c.n;
  for (let i = 0; i < reps; i++) {
    let net = 0;
    for (let j = 0; j < c.n; j++) {
      const u = r();
      if (u < pw) net++;
      else if (u < pw + pl) net--;
    }
    let lift = net / c.n;
    if (cal) {
      const signal = binomial(cal.passTotal, cal.passAgree / cal.passTotal, r) / cal.passTotal
        + binomial(cal.failTotal, cal.failAgree / cal.failTotal, r) / cal.failTotal - 1;
      if (signal <= 0.05) return null;
      lift = Math.max(-1, Math.min(1, lift / signal));
    }
    out.push(lift);
  }
  out.sort((x, y) => x - y);
  return [out[Math.floor(reps * 0.025)], out[Math.ceil(reps * 0.975) - 1]];
}

export type Verdict = "ship" | "revert" | "unproven";
export type Report = {
  counts: Counts; lift: number; p: number; pAdjusted: number; verdict: Verdict;
  needed: number | null; trueLift: number | null; interval: [number, number] | null; signal: number | null;
};

export function analyze(pairs: Pair[], tries: number, cal: Calibration | null): Report {
  const counts = count(pairs);
  const { n, wins, losses } = counts;
  const lift = n ? (wins - losses) / n : 0;
  const p = mcnemar(wins, losses);
  const pAdjusted = adjustForTries(p, tries);
  const signal = cal ? judgeSignal(cal) : null;
  return {
    counts, lift, p, pAdjusted, signal,
    verdict: pAdjusted >= 0.05 ? "unproven" : lift > 0 ? "ship" : "revert",
    needed: n ? examplesNeeded(wins / n, losses / n, tries) : null,
    trueLift: signal === null ? lift : signal > 0.05 ? Math.max(-1, Math.min(1, lift / signal)) : null,
    interval: liftInterval(counts, cal),
  };
}
