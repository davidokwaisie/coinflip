import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/csv.ts";
import { adjustForTries, analyze, count, examplesNeeded, fairCoin, judgeSignal, liftInterval, mcnemar, rng, z, type Pair } from "../src/stats.ts";

describe("known values", () => {
  it("fair coin sums to one, even for large n", () => {
    for (const n of [0, 1, 23, 3000]) expect(fairCoin(n).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 8);
  });
  it("matches hand-computed McNemar results", () => {
    expect(mcnemar(6, 1)).toBeCloseTo((2 * (1 + 7)) / 128, 10);
    expect(mcnemar(10, 0)).toBeCloseTo(2 / 1024, 10);
    expect(mcnemar(1, 6)).toBe(mcnemar(6, 1));
    expect(mcnemar(5, 5)).toBe(1);
    expect(mcnemar(0, 0)).toBe(1);
  });
  it("normal quantiles", () => {
    expect(z(0.975)).toBeCloseTo(1.959964, 5);
    expect(z(0.01)).toBeCloseTo(-2.326348, 5);
  });
  it("ten tries at p=0.05 is a 40% chance of a fluke", () => expect(adjustForTries(0.05, 10)).toBeCloseTo(0.4013, 4));
});

describe("behaviour checked by simulation", () => {
  const draw = (n: number, pw: number, pl: number, r: () => number): Pair[] =>
    Array.from({ length: n }, (_, i) => {
      const u = r();
      return { id: String(i), a: u >= pw && u < pw + pl, b: u < pw };
    });

  it("identical prompts: 'B scored higher' misfires often, the test at most 5% of the time", () => {
    const r = rng(42);
    let naive = 0, tested = 0;
    for (let i = 0; i < 4000; i++) {
      const c = count(draw(200, 0.1, 0.1, r));
      if (c.wins > c.losses) naive++;
      if (mcnemar(c.wins, c.losses) < 0.05) tested++;
    }
    expect(naive / 4000).toBeGreaterThan(0.4);
    expect(tested / 4000).toBeLessThan(0.05);
  });
  it("the suggested sample size delivers roughly 80% power", () => {
    const n = examplesNeeded(0.15, 0.08)!, r = rng(5);
    let hits = 0;
    for (let i = 0; i < 1500; i++) {
      const c = count(draw(n, 0.15, 0.08, r));
      if (mcnemar(c.wins, c.losses) < 0.05) hits++;
    }
    expect(hits / 1500).toBeGreaterThan(0.74);
    expect(hits / 1500).toBeLessThan(0.86);
  });
  it("judge correction recovers the true lift", () => {
    const r = rng(9), sens = 0.9, spec = 0.75;
    const judge = (truth: boolean) => (truth ? r() < sens : r() > spec);
    const pairs = Array.from({ length: 60000 }, (_, i) => ({ id: String(i), a: judge(r() < 0.6), b: judge(r() < 0.7) }));
    const cal = { passAgree: 90, passTotal: 100, failAgree: 75, failTotal: 100 };
    expect(judgeSignal(cal)).toBeCloseTo(0.65);
    const c = count(pairs);
    const seen = (c.wins - c.losses) / c.n;
    expect(seen).toBeLessThan(0.075);
    expect(seen / judgeSignal(cal)).toBeCloseTo(0.1, 1);
  });
  it("doubt about the judge widens the interval", () => {
    const c = { n: 400, wins: 60, losses: 20, bothPass: 250, bothFail: 70 };
    const big = liftInterval(c, { passAgree: 900, passTotal: 1000, failAgree: 800, failTotal: 1000 })!;
    const small = liftInterval(c, { passAgree: 18, passTotal: 20, failAgree: 16, failTotal: 20 })!;
    expect(small[1] - small[0]).toBeGreaterThan(big[1] - big[0]);
  });
  it("refuses to correct for a judge that is no better than chance", () => {
    const r = analyze(parseCsv("1,0\n0,1\n0,1"), 1, { passAgree: 5, passTotal: 10, failAgree: 5, failTotal: 10 });
    expect(r.trueLift).toBeNull();
    expect(r.interval).toBeNull();
  });
});

describe("csv", () => {
  it("reads named columns in any order", () => expect(parseCsv('b,id,a\npass,"x, 1",fail')).toEqual([{ id: "x, 1", a: false, b: true }]));
  it("reads bare rows", () => expect(parseCsv("1,0\n0,1")).toHaveLength(2));
  it("skips an unnamed header", () => expect(parseCsv("id,old,new\n7,1,0")).toEqual([{ id: "7", a: true, b: false }]));
  it("names the bad row", () => expect(() => parseCsv("id,a,b\n1,1,maybe")).toThrow(/Row 2.*maybe/));
  it("rejects empty input", () => expect(() => parseCsv("  ")).toThrow());
});
