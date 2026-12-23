// Writes shorts/wordle/data/answers.json: every past Wrestling Wordle answer with five clues for a
// "guess the wrestler" Short, from vague to specific:
//   1. the decade they first wrestled in
//   2. the promotions they worked for
//   3-5. three more facts from the same tags the Ring uses, each rarer than the last (the rarest goes last)
//
// The answer is the frozen one players saw when Redis has it (read-only, same credentials as
// ../../scripts/export.cts, from shorts/.env), otherwise the night's planned pick.
//
// Run: npm run wordle:data
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import data from "../../../data/generated/ring.json";
import { addDays, puzzleNumber, todayKey } from "../../../src/lib/day";
import { getWrestler, type Wrestler } from "../../../src/lib/ring";
import { plannedAnswer, WORDLE_LAUNCH } from "../../../src/lib/wordle";

const here = __dirname;
const shorts = join(here, "..", "..");
const root = join(shorts, "..");

const usable = (v: string | undefined) => !!v && !/^\[?sensitive\]?$/i.test(v.trim());
for (const file of [join(shorts, ".env"), ...[".env.local", ".env.production.local", ".env"].map((n) => join(root, n))]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    const value = m?.[2].replace(/^["']|["']$/g, "");
    if (m && !usable(process.env[m[1]]) && usable(value)) process.env[m[1]] = value;
  }
}
const pick = (...names: string[]) => names.map((n) => process.env[n]).find(usable);
const url = pick("UPSTASH_REDIS_REST_URL", "KV_REST_API_URL");
const token = pick("KV_REST_API_READ_ONLY_TOKEN", "UPSTASH_REDIS_REST_READONLY_TOKEN", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN");

async function frozen(day: string): Promise<number | null> {
  if (!url?.startsWith("https://") || !token) return null;
  const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(["GET", `card:wordle:${day}`]) });
  if (!res.ok) throw new Error(`Redis GET card:wordle:${day}: HTTP ${res.status}`);
  const id = Number(((await res.json()) as { result: string | null }).result);
  return id && getWrestler(id) ? id : null;
}

interface Criterion { id: string; group: string; family: string; label: string; count: number }
const CRITERIA = new Map((data.criteria as Criterion[]).map((c) => [c.id, c]));
const clean = (s: string) => s.replace(/\u00ad/g, "");
const ERA = ["d1950s", "d1960s", "d1970s", "d1980s", "d1990s", "d2000s", "d2010s", "d2020s"];
const DECADE = ["the '50s", "the '60s", "the '70s", "the '80s", "the '90s", "the 2000s", "the 2010s", "the 2020s"];
const PROMOS: [string, string][] = [["wwe", "WWE"], ["nxt", "NXT"], ["wcw", "WCW"], ["ecw", "ECW"], ["tna", "TNA"], ["aew", "AEW"]];
// how a fact reads on its own, as a clue
const phrase = (c: Criterion) => {
  const label = clean(c.label);
  if (c.group === "faction") return `${label} member`;
  if (c.group === "match") return `Wrestled a ${label.replace(" / ", "/")} match`;
  return label;
};

export interface Clue { kind: string; text: string }

function clues(w: Wrestler): Clue[] {
  const tags = new Set(w.tags);
  // the Wikipedia debut year when it's earlier than the archive's first decade (same rule as the game)
  const archive = ERA.findIndex((e) => tags.has(e));
  const debut = w.y ? Math.max(0, Math.min(ERA.length - 1, Math.floor((w.y - 1950) / 10))) : -1;
  const era = archive < 0 ? debut : debut < 0 ? archive : Math.min(archive, debut);
  const promos = PROMOS.filter(([id]) => tags.has(id)).map(([, label]) => label);
  // everything else they have, most common first, so the rarest (most telling) fact comes last
  const rest = w.tags
    .map((t) => CRITERIA.get(t))
    .filter((c): c is Criterion => !!c && c.group !== "promotion" && c.group !== "era")
    .sort((a, b) => b.count - a.count);
  const out: Clue[] = [];
  out.push({ kind: "era", text: era >= 0 ? `Debuted in ${DECADE[era]}` : "Era unknown" });
  out.push({ kind: "promotion", text: promos.length ? promos.join(" · ") : "Never in WWE, WCW, ECW, TNA or AEW" });
  // three spread from common to rare, rarest last
  const at = (f: number) => rest[Math.min(rest.length - 1, Math.floor(f * (rest.length - 1)))];
  const chosen = rest.length <= 3 ? rest : [at(0.3), at(0.7), rest[rest.length - 1]];
  for (const c of [...new Set(chosen)]) out.push({ kind: c.group, text: phrase(c) });
  return out;
}

async function main() {
  const today = todayKey();
  const entries: object[] = [];
  let fromRedis = 0;
  for (let day = WORDLE_LAUNCH; day < today; day = addDays(day, 1)) {
    const f = await frozen(day);
    if (f) fromRedis++;
    const w = getWrestler(f ?? plannedAnswer(day))!;
    entries.push({ n: puzzleNumber(day), day, id: w.id, name: w.name, pop: w.pop, female: w.g === "f", clues: clues(w) });
  }
  mkdirSync(join(here, "..", "data"), { recursive: true });
  writeFileSync(join(here, "..", "data", "answers.json"), JSON.stringify(entries, null, 1));
  console.log(`Wrote ${entries.length} past Wordle answers to wordle/data/answers.json (${fromRedis} confirmed from Redis, the rest from the plan).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
