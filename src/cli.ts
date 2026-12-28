/** CI gate: `node src/cli.ts results.csv --tries 3` exits 1 unless prompt B is a proven improvement. */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseCsv } from "./csv.ts";
import { analyze } from "./stats.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { tries: { type: "string", default: "1" } } });
const tries = Number(values.tries);
if (!positionals[0] || !Number.isInteger(tries) || tries < 1) {
  console.error("Usage: node src/cli.ts results.csv [--tries <prompts tried>]");
  process.exit(2);
}
const r = analyze(parseCsv(readFileSync(positionals[0], "utf8")), tries, null);
console.log(`${r.verdict.toUpperCase()}  lift ${(r.lift * 100).toFixed(1)} pts, ${r.counts.wins} better / ${r.counts.losses} worse of ${r.counts.n}, p=${r.pAdjusted.toFixed(4)}`);
process.exit(r.verdict === "ship" ? 0 : 1);
