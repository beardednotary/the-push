// Schedules rendered Shorts as Facebook Reels on The Push's Page, one a day, in one run.
//
//   node scripts/facebook.mjs out/batch-3 wordle/out --start 2026-12-31 --at 12:00 --dry
//
// Folders are read in the order given, and each folder's posts.md (written by the render scripts)
// in its own order, for the titles and descriptions. Without --dry, every Short is uploaded and
// scheduled; Facebook publishes it at that time (Eastern), so the PC can be off by then.
//   --start YYYY-MM-DD   the first day (default: tomorrow)
//   --at HH:MM           the time of day, Eastern (default 12:00); --at 14:30,18:00 for two a day
//   --every N            days between posts (default 1)
//   --skip a.mp4,b.mp4   leave these out (already posted by hand); --only a.mp4,b.mp4 for just these
//   --dry                print the schedule and the text, upload nothing
// Each folder keeps facebook.json, a list of what's already scheduled, so a second run never
// posts a Short twice. Needs FACEBOOK_PAGE_ID and FACEBOOK_PAGE_TOKEN in shorts/.env (git-ignored),
// the same values as in Vercel.
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const API = "https://graph.facebook.com/v22.0";
const TZ = "America/New_York";

// ---------- arguments and env
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const dry = args.includes("--dry");
const folders = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--") && args[i - 1] !== "--dry"));
const list = (v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : null);
const skip = new Set(list(flag("skip")) ?? []);
const only = list(flag("only"));
const every = Number(flag("every", "1"));
const times = flag("at", "12:00").split(",").map((t) => t.trim()).sort();

function readEnv() {
  const file = new URL("../.env", import.meta.url);
  const out = {};
  if (existsSync(file))
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
    }
  return { ...out, ...process.env };
}
const env = readEnv();
const PAGE = env.FACEBOOK_PAGE_ID;
const TOKEN = env.FACEBOOK_PAGE_TOKEN;

if (!folders.length) {
  console.error("Name at least one folder of Shorts, e.g. node scripts/facebook.mjs out/batch-3 --dry");
  process.exit(1);
}
if (!dry && (!PAGE || !TOKEN)) {
  console.error("FACEBOOK_PAGE_ID and FACEBOOK_PAGE_TOKEN go in shorts/.env (see the top of this file).");
  process.exit(1);
}

// ---------- dates, in Eastern time
/** The UTC instant of a wall-clock time in New York. */
function eastern(day, hhmm) {
  const guess = new Date(`${day}T${hhmm}:00Z`);
  const shown = new Date(guess.toLocaleString("en-US", { timeZone: TZ }));
  const utcShown = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() + (utcShown - shown));
}
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const todayET = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const start = flag("start", addDays(todayET, 1));

// ---------- the Shorts and their text
/** posts.md: "## file.mp4", then **Title:**, **Description:** (up to the hashtags), the hashtags, Answer. */
function readPosts(folder) {
  const md = readFileSync(join(folder, "posts.md"), "utf8");
  return md
    .split(/^## /m)
    .slice(1)
    .map((block) => {
      const file = block.split(/\r?\n/)[0].trim();
      const title = /\*\*Title:\*\*\s*(.+)/.exec(block)?.[1].replace(/\s*#shorts\b/i, "").trim() ?? "";
      const desc = /\*\*Description:\*\*\s*\r?\n([\s\S]*?)\r?\n\s*\r?\n(#[^\n]+)/.exec(block);
      return { folder, file, title, description: desc?.[1].trim() ?? "", tags: desc?.[2].trim() ?? "" };
    })
    .filter((p) => p.file.endsWith(".mp4"));
}

/** The YouTube description for Facebook: the question up top, the link tagged for Facebook. */
function facebookText(p) {
  const link = "https://playthepush.com/" + (/Wordle/.test(p.description) ? "wordle" : "five") + "?utm_source=facebook&utm_medium=reels";
  const body = p.description
    .replace(/Play free(?: at|:)\s*\S+$/, `Play free: ${link}`)
    .replace(/utm_source=youtube&utm_medium=shorts/, "utm_source=facebook&utm_medium=reels");
  return [p.title, body, p.tags].filter(Boolean).join("\n\n");
}

const ledgerFile = (folder) => join(folder, "facebook.json");
const ledger = (folder) => (existsSync(ledgerFile(folder)) ? JSON.parse(readFileSync(ledgerFile(folder), "utf8")) : {});

const queue = folders.flatMap((f) => {
  const folder = resolve(f);
  const done = ledger(folder);
  return readPosts(folder).filter((p) => !done[p.file] && !skip.has(p.file) && (!only || only.includes(p.file)) && existsSync(join(folder, p.file)));
});
if (!queue.length) {
  console.log("Nothing to schedule: every Short in those folders is already scheduled, skipped or missing.");
  process.exit(0);
}

// ---------- Facebook's Reels upload: start, send the bytes, finish as scheduled
async function graph(path, params) {
  const res = await fetch(`${API}/${path}`, { method: "POST", body: new URLSearchParams({ ...params, access_token: TOKEN }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(`${path}: ${res.status} ${j.error?.message ?? JSON.stringify(j)}`);
  return j;
}

async function scheduleReel(p, when) {
  const { video_id, upload_url } = await graph(`${PAGE}/video_reels`, { upload_phase: "start" });
  const bytes = readFileSync(join(p.folder, p.file));
  const up = await fetch(upload_url ?? `https://rupload.facebook.com/video-upload/v22.0/${video_id}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${TOKEN}`, offset: "0", file_size: String(bytes.length) },
    body: bytes,
  });
  const uj = await up.json().catch(() => ({}));
  if (!up.ok || !uj.success) throw new Error(`upload: ${up.status} ${uj.error?.message ?? uj.debug_info?.message ?? JSON.stringify(uj)}`);
  await graph(`${PAGE}/video_reels`, {
    upload_phase: "finish",
    video_id,
    video_state: "SCHEDULED",
    scheduled_publish_time: String(Math.floor(when.getTime() / 1000)),
    description: facebookText(p),
  });
  return video_id;
}

// ---------- run
console.log(`${dry ? "Plan (nothing uploaded)" : "Scheduling"}: ${queue.length} Reels, every ${every} day${every === 1 ? "" : "s"} at ${times.join(" and ")} ET from ${start}\n`);
for (const [i, p] of queue.entries()) {
  const day = addDays(start, Math.floor(i / times.length) * every);
  const at = times[i % times.length];
  const when = eastern(day, at);
  if (when.getTime() - Date.now() < 15 * 60 * 1000) {
    console.error(`${day} ${at} is too soon: Facebook needs at least 10 minutes. Pick a later --start.`);
    process.exit(1);
  }
  if (when.getTime() - Date.now() > 29 * 864e5) console.warn(`  (${day} is more than four weeks out; Facebook may refuse it)`);
  console.log(`${day} ${at} ET  ${basename(p.folder)}/${p.file}`);
  if (dry) {
    console.log(facebookText(p).replace(/^/gm, "    ") + "\n");
    continue;
  }
  try {
    const id = await scheduleReel(p, when);
    const done = ledger(p.folder);
    done[p.file] = { id, at: when.toISOString() };
    writeFileSync(ledgerFile(p.folder), JSON.stringify(done, null, 2) + "\n");
    console.log(`    scheduled (video ${id})`);
  } catch (e) {
    console.error(`    failed: ${e.message}\nStopped here. Run the same command with --start ${day} to carry on (scheduled ones are skipped).`);
    process.exit(1);
  }
}
if (!dry) console.log("\nDone. They're in Meta Business Suite > Content > Scheduled, where you can move or delete any.");
