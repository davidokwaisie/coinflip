import "@fontsource-variable/libre-franklin";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseCsv } from "./csv.ts";
import { SAMPLES } from "./samples.ts";
import { analyze, fairCoin, rng, type Calibration, type Pair, type Report } from "./stats.ts";

const pts = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x * 100).toFixed(1)}`;
const pct = (x: number) => (x < 0.001 ? "under 0.1%" : x < 0.1 ? `${(x * 100).toFixed(1)}%` : `${Math.round(x * 100)}%`);
const whole = (x: number) => x.toLocaleString("en-US");
const TITLES = { ship: "Ship it. This one is real.", revert: "Don’t ship. The new prompt is worse.", unproven: "Not proven. This could be luck." };

function explain(r: Report, tries: number): string {
  const { wins, losses, n } = r.counts, moved = wins + losses;
  if (!moved) return `Both prompts gave the same result on all ${n} examples, so there is nothing to compare.`;
  const many = tries > 1 ? ` after trying ${tries} prompts` : "";
  const odds = `If the two prompts were equally good, a split at least this lopsided would still turn up ${pct(r.pAdjusted)} of the time${many}.`;
  if (r.verdict !== "unproven") return odds;
  if (r.needed === null) return `${odds} Wins and losses cancel out exactly.`;
  return `${odds} ${r.needed > n ? `If the lift you see is the true one, you’d need about ${whole(r.needed)} examples to show it.` : "It’s borderline: run it again on fresh examples before deciding."}`;
}

const summary = (r: Report, tries: number) =>
  `**${TITLES[r.verdict]}** Prompt B ${pts(r.lift)} points on ${r.counts.n} paired examples: ${r.counts.wins} better, ${r.counts.losses} worse. ${explain(r, tries)}`;

export function App() {
  const [pairs, setPairs] = useState<Pair[]>(SAMPLES[0].pairs);
  const [source, setSource] = useState<number | null>(0);
  const [tries, setTries] = useState(1);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [cal, setCal] = useState<Calibration>({ passAgree: 45, passTotal: 50, failAgree: 38, failTotal: 50 });
  const [useCal, setUseCal] = useState(false);
  const [flips, setFlips] = useState<{ heads: Set<number>; runs: number[] } | null>(null);
  const seed = useRef(1);
  const [copied, setCopied] = useState(false);

  const report = useMemo(() => analyze(pairs, tries, useCal ? cal : null), [pairs, tries, cal, useCal]);
  const { counts } = report;
  const moved = useMemo(() => pairs.flatMap((p, i) => (p.a !== p.b ? [i] : [])), [pairs]);

  const load = (p: Pair[], t: number, s: number | null) => { setPairs(p); setTries(t); setSource(s); setFlips(null); setError(""); };
  function read(raw: string) {
    setText(raw);
    if (!raw.trim()) return setError("");
    try { load(parseCsv(raw), tries, null); } catch (e) { setError((e as Error).message); }
  }
  function flip(times: number) {
    const r = rng(seed.current++), runs = [...(flips?.runs ?? [])];
    let heads = new Set<number>();
    for (let i = 0; i < times; i++) {
      heads = new Set(moved.filter(() => r() < 0.5));
      runs.push(heads.size);
    }
    setFlips({ heads, runs });
  }
  async function copy() {
    try { await navigator.clipboard.writeText(summary(report, tries)); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { setError("Your browser blocked the clipboard."); }
  }

  const coin = (p: Pair, i: number) => (p.a === p.b ? (p.a ? "same pass" : "same") : (flips ? flips.heads.has(i) : p.b) ? "win" : "loss");
  const extreme = Math.max(counts.wins, counts.losses);
  const asExtreme = flips ? flips.runs.filter((k) => Math.max(k, moved.length - k) >= extreme).length : 0;

  return (
    <main>
      <section className="band hero">
        <div>
          <p className="brand">Coinflip</p>
          <p className="kicker">Prompt B scored {pts(report.lift)} points against prompt A.</p>
          <h1 className={report.verdict} aria-live="polite">{TITLES[report.verdict]}</h1>
          <p className="lead">{explain(report, tries)}</p>
          <div className="row" role="group" aria-label="Sample results">
            {SAMPLES.map((s, i) => <button key={s.name} aria-pressed={source === i} onClick={() => { setText(""); load(s.pairs, s.tries, i); }}>{s.name}</button>)}
          </div>
          <p className="small">{source === null ? `Your results: ${whole(counts.n)} examples. Nothing leaves this browser.` : "Invented sample results. Paste your own below."}</p>
        </div>
        <div>
          <div className="coins" role="img" aria-label={`${counts.n} examples: ${counts.wins} better, ${counts.losses} worse, ${counts.bothPass} pass both, ${counts.bothFail} fail both`}>
            {pairs.slice(0, 600).map((p, i) => <i key={i} className={coin(p, i)} title={`Example ${p.id}: A ${p.a ? "passed" : "failed"}, B ${p.b ? "passed" : "failed"}`} />)}
          </div>
          {pairs.length > 600 && <p className="small">Showing the first 600 of {whole(pairs.length)}.</p>}
          <ul className="legend">
            <li><i className="win" />B better <b>{counts.wins}</b></li><li><i className="loss" />B worse <b>{counts.losses}</b></li>
            <li><i className="same pass" />Both pass <b>{counts.bothPass}</b></li><li><i className="same" />Both fail <b>{counts.bothFail}</b></li>
          </ul>
        </div>
      </section>

      <section className="band chance">
        <div className="head">
          <h2>What if it were pure luck?</h2>
          <p>Only the {moved.length} colored coins carry evidence. If the prompts were equally good, each one would be a coin toss. Toss them and see how often luck does as well as you did.</p>
          <div className="row"><button className="main" onClick={() => flip(1)} disabled={!moved.length}>Toss the coins</button><button onClick={() => flip(500)} disabled={!moved.length}>Toss 500 times</button>{flips && <button onClick={() => setFlips(null)}>Show the real result</button>}</div>
          <p aria-live="polite">{flips ? <><b>{whole(asExtreme)} of {whole(flips.runs.length)}</b> tosses were at least as lopsided as your {counts.wins} to {counts.losses}.</> : "No tosses yet."}</p>
        </div>
        <Luck n={moved.length} wins={counts.wins} runs={flips?.runs ?? []} />
      </section>

      <section className="band tools">
        <div>
          <h2>Use your own results</h2>
          <label htmlFor="csv">One line per example, with 1 for pass and 0 for fail</label>
          <textarea id="csv" value={text} onChange={(e) => read(e.target.value)} placeholder={"id,a,b\n1,0,1\n2,1,1\n3,1,0"} spellCheck={false} />
          <input id="file" type="file" accept=".csv,.tsv,.txt" aria-label="Or choose a CSV file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) read(await f.text()); }} />
          {error && <p role="alert" className="error">{error}</p>}
          <button onClick={copy}>{copied ? "Copied" : "Copy verdict for a pull request"}</button>
        </div>
        <div>
          <h2>How many prompts did you try?</h2>
          <label htmlFor="tries">Counting the ones you threw away: <b>{tries}</b></label>
          <input id="tries" type="range" min="1" max="30" value={tries} onChange={(e) => setTries(+e.target.value)} />
          <p>Try enough prompts and one will look good by accident. At {tries} {tries === 1 ? "try" : "tries"}, the chance that at least one useless prompt passes an uncorrected test is {pct(1 - 0.95 ** tries)}.</p>
        </div>
        <div>
          <h2>Did a model do the grading?</h2>
          <label className="check"><input id="judge" type="checkbox" checked={useCal} onChange={(e) => setUseCal(e.target.checked)} />Correct for the judge’s mistakes</label>
          <fieldset disabled={!useCal}>
            <p>Out of {cal.passTotal} answers a person passed, the judge passed <b>{cal.passAgree}</b>.</p>
            <input id="sens" aria-label="Good answers the judge passed" type="range" min="25" max="50" value={cal.passAgree} onChange={(e) => setCal({ ...cal, passAgree: +e.target.value })} />
            <p>Out of {cal.failTotal} answers a person failed, the judge failed <b>{cal.failAgree}</b>.</p>
            <input id="spec" aria-label="Bad answers the judge failed" type="range" min="25" max="50" value={cal.failAgree} onChange={(e) => setCal({ ...cal, failAgree: +e.target.value })} />
          </fieldset>
          <p aria-live="polite">{!useCal ? "A judge that makes mistakes hides part of any real lift." : report.trueLift === null ? "This judge is close to guessing. No correction can rescue its scores." : <>This judge shows only {Math.round(report.signal! * 100)}% of a true lift. Corrected, yours is about <b>{pts(report.trueLift)} points</b>.</>}</p>
        </div>
        <div className="range">
          <h2>Plausible size of the lift</h2>
          {report.interval ? <Interval lift={report.trueLift ?? 0} range={report.interval} /> : <p>The judge is too unreliable to put a range on this.</p>}
        </div>
      </section>

      <footer className="band">
        <p><b>Method.</b> Exact McNemar test on the examples that changed, Šidák correction for repeated tries, and a 95% bootstrap interval that also resamples the judge’s calibration set. It assumes examples are independent and that the judge makes the same mistakes on both prompts. Judge correction changes the size of the lift, not the odds of luck.</p>
      </footer>
    </main>
  );
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(600);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(e.contentRect.width));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Expected distribution of "B better" counts under a fair coin, with tossed runs as dots and the real result marked. */
function Luck({ n, wins, runs }: { n: number; wins: number; runs: number[] }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const pmf = useMemo(() => fairCoin(n), [n]);
  const H = 300, base = 256, spread = Math.max(4, Math.ceil(Math.sqrt(n) * 2), Math.abs(wins - n / 2) + 2);
  const lo = Math.max(0, Math.floor(n / 2 - spread)), hi = Math.min(n, Math.ceil(n / 2 + spread));
  const ks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const tally = new Map<number, number>();
  for (const k of runs) tally.set(k, (tally.get(k) ?? 0) + 1);
  const top = Math.max(...ks.map((k) => Math.max(pmf[k], runs.length >= 100 ? (tally.get(k) ?? 0) / runs.length : 0)));
  const slot = w / ks.length, x = (k: number) => (k - lo + 0.5) * slot, h = (p: number) => (p / top) * 190;
  const far = Math.max(wins, n - wins), every = Math.ceil(ks.length / Math.max(4, w / 60));
  const right = x(wins) > w / 2;
  const last = runs.at(-1);
  if (!n) return <div ref={ref} />;
  return (
    <div ref={ref} className="chart">
      <svg width={w} height={H} role="img" aria-label={`How many of ${n} fair coins land on B. Your result is ${wins}.`}>
        {ks.map((k) => (
          <g key={k} onPointerEnter={() => setHover(k)} onPointerLeave={() => setHover(null)}>
            <rect x={x(k) - slot / 2} y="0" width={slot} height={base} fill="transparent" />
            <rect x={x(k) - Math.min(24, slot - 2) / 2} y={base - h(pmf[k])} width={Math.max(1, Math.min(24, slot - 2))} height={h(pmf[k])} rx={Math.min(3, slot / 4)} className={Math.max(k, n - k) >= far ? "tail" : "mid"} />
            {runs.length >= 100 && tally.has(k) && <circle cx={x(k)} cy={base - h(tally.get(k)! / runs.length)} r="4.5" className="dot" />}
            {(k - lo) % every === 0 && <text x={x(k)} y={base + 20} textAnchor="middle">{k}</text>}
          </g>
        ))}
        <line x1="0" x2={w} y1={base} y2={base} className="axis" />
        <line x1={x(wins)} x2={x(wins)} y1="22" y2={base} className="you" />
        <text x={x(wins) + (right ? -8 : 8)} y="30" textAnchor={right ? "end" : "start"} className="strong">Your result: {wins}</text>
        {last !== undefined && last >= lo && last <= hi && <circle cx={x(last)} cy={base} r="7" className="coin" />}
        <text x={w / 2} y={H - 4} textAnchor="middle">Coins landing on “B better”, out of {n}</text>
      </svg>
      <p className="small">{hover === null ? `Red bars are at least as lopsided as your result.${runs.length >= 100 ? " Dots are your tosses." : ""}` : `${hover} of ${n}: expected in ${pct(pmf[hover])} of tosses${runs.length ? `, seen in ${whole(tally.get(hover) ?? 0)} of ${whole(runs.length)}` : ""}.`}</p>
    </div>
  );
}

function Interval({ lift, range: [lo, hi] }: { lift: number; range: [number, number] }) {
  const [ref, w] = useWidth();
  const m = Math.ceil(Math.max(Math.abs(lo), Math.abs(hi), 0.05) * 20 + 0.2) / 20, x = (v: number) => 24 + ((v + m) / (2 * m)) * (w - 48);
  return (
    <div ref={ref}>
      <svg width={w} height="92" role="img" aria-label={`Lift ${pts(lift)} points, 95% interval ${pts(lo)} to ${pts(hi)}`}>
        <line x1="0" x2={w} y1="38" y2="38" className="axis" /><line x1={x(0)} x2={x(0)} y1="12" y2="58" className="you" />
        <line x1={x(lo)} x2={x(hi)} y1="38" y2="38" className="span" /><circle cx={x(lift)} cy="38" r="8" className="dot" />
        <text x={x(-m)} y="82" textAnchor="start" dx="-24">{pts(-m)}</text><text x={x(0)} y="82" textAnchor="middle">No change</text><text x={x(m)} y="82" textAnchor="end" dx="24">{pts(m)}</text>
      </svg>
      <p>Somewhere between <b>{pts(lo)}</b> and <b>{pts(hi)}</b> points, with {pts(lift)} the best guess.</p>
    </div>
  );
}
