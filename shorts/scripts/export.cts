// Writes shorts/data/cards.json: every past Daily Five question, one entry per question.
// Cards come from the frozen copy players saw when Redis still has it, otherwise from the same
// generator the archive falls back to. Where a night's tallies still exist (they expire after
// 45 days), each question carries how players answered it, for the "only 14% got this" hook.
//
// Redis credentials are optional: without them you still get every question, just no percentages.
// Put the REST URL and the read-only token in shorts/.env (Upstash console > your database > REST API):
//   KV_REST_API_URL=https://...upstash.io
//   KV_REST_API_READ_ONLY_TOKEN=...
// The environment and ../.env.local / ../.env.production.local are read too, but `vercel env pull`
// writes sensitive variables as "[SENSITIVE]", so those copies are skipped. Only reads are made.
//
// Run: npm run data
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addDays, puzzleNumber, todayKey } from "../../src/lib/day";
import { questionsFor, type Question } from "../../src/lib/five";

const here = __dirname;
const root = join(here, "..", "..");

// a value Vercel wouldn't hand over, or nothing at all
const usable = (v: string | undefined) => !!v && !/^\[?sensitive\]?$/i.test(v.trim());

function loadEnv() {
  for (const file of [join(here, "..", ".env"), ...[".env.local", ".env.production.local", ".env"].map((n) => join(root, n))]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      const value = m?.[2].replace(/^["']|["']$/g, "");
      if (m && !usable(process.env[m[1]]) && usable(value)) process.env[m[1]] = value;
    }
  }
}
loadEnv();

const pick = (...names: string[]) => names.map((n) => process.env[n]).find(usable);
const rawUrl = pick("UPSTASH_REDIS_REST_URL", "KV_REST_API_URL");
const url = rawUrl && /^https:\/\//.test(rawUrl) ? rawUrl : undefined;
if (rawUrl && !url) console.warn("The Redis URL found doesn't start with https://, so it's ignored.");
// read-only first: this script never writes
const token = pick("KV_REST_API_READ_ONLY_TOKEN", "UPSTASH_REDIS_REST_READONLY_TOKEN", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN");

async function redis<T>(...cmd: string[]): Promise<T | null> {
  if (!url || !token) return null;
  const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  if (!res.ok) throw new Error(`Redis ${cmd[0]} ${cmd[1]}: HTTP ${res.status}`);
  return ((await res.json()) as { result: T }).result;
}

async function stats(day: string): Promise<Record<string, number>> {
  const flat = await redis<string[]>("HGETALL", `stats:${day}`);
  const out: Record<string, number> = {};
  for (let i = 0; flat && i < flat.length; i += 2) out[flat[i]] = Number(flat[i + 1]);
  return out;
}

async function card(day: string): Promise<{ questions: Question[]; frozen: boolean }> {
  const raw = await redis<string>("GET", `card:five:${day}`);
  return raw ? { questions: JSON.parse(raw) as Question[], frozen: true } : { questions: questionsFor(day), frozen: false };
}

async function main() {
  const today = todayKey();
  const last = puzzleNumber(today) - 1; // tonight's card is never spoiled
  const entries: object[] = [];
  let withStats = 0;
  for (let n = 1; n <= last; n++) {
    const day = addDays(today, n - puzzleNumber(today));
    const [{ questions, frozen }, tally] = await Promise.all([card(day), stats(day)]);
    questions.forEach((q, i) => {
      const picks = q.options.map((_o, o) => tally[`five:q${i}:o${o}`] ?? 0);
      const timeouts = tally[`five:q${i}:timeout`] ?? 0;
      const total = picks.reduce((a, b) => a + b, 0) + timeouts;
      if (total) withStats++;
      entries.push({
        n,
        day,
        index: i,
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        answer: q.answer,
        frozen,
        total,
        picks: total ? picks : null,
        timeouts: total ? timeouts : null,
        pctCorrect: total ? Math.round((100 * picks[q.answer]) / total) : null,
      });
    });
  }
  
  mkdirSync(join(here, "..", "data"), { recursive: true });
  writeFileSync(join(here, "..", "data", "cards.json"), JSON.stringify(entries, null, 1));
  console.log(`Wrote ${entries.length} questions from Daily Five No. 1-${last} to data/cards.json`);
  console.log(url ? `${withStats} of them have player percentages.` : "No usable Redis credentials found, so no player percentages. Put them in shorts/.env (see the top of scripts/export.cts).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
