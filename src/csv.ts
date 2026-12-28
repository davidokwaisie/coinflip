import type { Pair } from "./stats.ts";

const PASS = new Set(["1", "true", "pass", "passed", "yes", "correct"]);
const FAIL = new Set(["0", "false", "fail", "failed", "no", "incorrect"]);

function cells(line: string): string[] {
  const out = [""];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && quoted && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if ((ch === "," || ch === "\t") && !quoted) out.push("");
    else out[out.length - 1] += ch;
  }
  return out.map((c) => c.trim());
}

function verdict(cell: string | undefined, row: number): boolean {
  const v = (cell ?? "").toLowerCase();
  if (PASS.has(v)) return true;
  if (FAIL.has(v)) return false;
  throw new Error(`Row ${row}: "${cell ?? ""}" is not a pass or a fail. Use 1/0, true/false or pass/fail.`);
}

/** One row per example. Uses columns named "a" and "b" when there is a header, otherwise the last two. */
export function parseCsv(text: string): Pair[] {
  const rows = text.split(/\r?\n/).filter((l) => l.trim()).map(cells);
  if (!rows.length) throw new Error("There are no rows yet. Paste one line per example.");
  const head = rows[0].map((c) => c.toLowerCase());
  const named = head.includes("a") && head.includes("b");
  const last = rows[0].length;
  if (last < 2) throw new Error("Each row needs two results: one for prompt A and one for prompt B.");
  const [ia, ib] = named ? [head.indexOf("a"), head.indexOf("b")] : [last - 2, last - 1];
  const known = (c: string) => PASS.has(c) || FAIL.has(c);
  const skip = named || (!known(head[ia]) && !known(head[ib])) ? 1 : 0;
  const id = [0, 1, 2].find((i) => i !== ia && i !== ib && i < last);
  const out = rows.slice(skip).map((r, i) => ({
    id: id === undefined ? String(i + 1) : r[id] || String(i + 1),
    a: verdict(r[ia], i + 1 + skip), b: verdict(r[ib], i + 1 + skip),
  }));
  if (!out.length) throw new Error("There is a header but no results under it.");
  return out;
}
