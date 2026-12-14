// Ray's private nightly numbers, posted to the fact-checkers' channel (#fact-check) by the
// daily cron: yesterday's players, finish rates, shares and the rest, each against the day
// before and the 7-day average, with alerts on top when something looks wrong.
// Reads only (frozen cards, never ringCard, which would freeze a missing one).
import { frozenRing, picksKey } from "./cards";
import { addDays, puzzleNumber, todayKey } from "./day";
import { getWrestler, criterion, type Region } from "./ring";
import { readStats } from "./stats";
import { store } from "./store";

type Stats = Record<string, number>;

const GAMES = [
  { key: "wordle", name: "Wordle" },
  { key: "five", name: "Five" },
  { key: "ring", name: "Ring" },
  { key: "ringjp", name: "Japan Ring" },
] as const;

const MIN_STARTS = 10; // below this a rate is noise, so no alerts on it
const RING_FINISH_FLOOR = 70;
const SQUARE_FLOOR = 25;
const DROP_POINTS = 15;

const n = (s: Stats, k: string) => s[k] ?? 0;
const sum = (s: Stats, keys: string[]) => keys.reduce((t, k) => t + n(s, k), 0);
const starts = (s: Stats, g: string) => (g === "five" ? n(s, "five:start") + n(s, "five:start_untimed") : n(s, `${g}:start`));
const rate = (s: Stats, g: string) => (starts(s, g) ? (100 * n(s, `${g}:finish`)) / starts(s, g) : null);
const avg = (xs: (number | null)[]) => {
  const ok = xs.filter((x): x is number => x !== null);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
};
const clean = (label: string) => label.replace(/­/g, "");
const signed = (x: number) => (x > 0 ? `+${x}` : x < 0 ? `−${-x}` : "±0");

/** "+8% / +12%": a count against the day before and the 7-day average (plain differences when small). */
function vs(now: number, prev: number, week: number | null): string {
  const one = (base: number | null) => {
    if (base === null) return "–";
    if (base < 5) return signed(Math.round(now - base));
    return `${signed(Math.round((100 * (now - base)) / base))}%`;
  };
  return `(${one(prev)} / ${one(week)})`;
}

/** "−4 / −9 pts": a rate against the day before and the 7-day average. */
function vsPts(now: number, prev: number | null, week: number | null): string {
  const one = (base: number | null) => (base === null ? "–" : signed(Math.round(now - base)));
  return `(${one(prev)} / ${one(week)} pts)`;
}

const short = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** Squares of a Ring card filled by under SQUARE_FLOOR% of the day's starters. */
async function hardSquares(day: string, s: Stats, region?: Region): Promise<string[]> {
  const g = region ? `ring${region}` : "ring";
  const started = n(s, `${g}:start`);
  if (started < MIN_STARTS) return [];
  const grid = await frozenRing(day, region);
  if (!grid) return [];
  const counts = await store.counts(picksKey(day, region));
  const out: string[] = [];
  for (let cell = 0; cell < 9; cell++) {
    const filled = counts[`${cell}:total`] ?? 0;
    const pct = Math.round((100 * filled) / started);
    if (pct < SQUARE_FLOOR) {
      const sq = `${clean(grid.rows[Math.floor(cell / 3)].label)} × ${clean(grid.cols[cell % 3].label)}`;
      out.push(`${region ? "Japan " : ""}Ring square ${sq}: ${pct}% filled (${filled}/${started})`);
    }
  }
  return out;
}

/** Wrestler × category pairs disputed 2+ times yesterday (Eastern). */
async function disputeClusters(day: string): Promise<string[]> {
  const [log, done] = await Promise.all([store.list("disputes"), store.hashGet("disputes:done")]);
  const tally = new Map<string, number>();
  for (const raw of log) {
    const d = JSON.parse(raw) as { wrestlerId: number; criterion: string; at: number };
    if (todayKey(new Date(d.at)) !== day) continue;
    const key = `${d.wrestlerId}:${d.criterion}`;
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  return [...tally]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([key, c]) => {
      const [id, crit] = key.split(":");
      const who = getWrestler(Number(id))?.name ?? `#${id}`;
      const what = clean(criterion(crit)?.label ?? crit);
      return `${c} disputes: ${who} for ${what}${done[key] ? ` (${done[key]})` : ""}`;
    });
}

/** The digest for the night before `today`. */
export async function digestText(today = todayKey()): Promise<string> {
  const day = addDays(today, -1);
  const prevDay = addDays(day, -1);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(day, -2 - i)).filter((d) => puzzleNumber(d) >= 1);
  const [s, prev, ...week] = await Promise.all([day, prevDay, ...weekDays].map(readStats));
  const played = week.filter((w) => n(w, "players") > 0); // days before a counter existed would drag the average down
  const weekAvg = (f: (w: Stats) => number) => avg(played.map(f));

  // alerts
  const alerts: string[] = [];
  const ringRate = rate(s, "ring");
  if (ringRate !== null && starts(s, "ring") >= MIN_STARTS && ringRate < RING_FINISH_FLOOR)
    alerts.push(`Ring finish rate ${Math.round(ringRate)}% (under ${RING_FINISH_FLOOR}%)`);
  for (const { key, name } of GAMES) {
    const r = rate(s, key);
    const w = avg(played.map((x) => rate(x, key))); // the same average the game's line shows
    if (r !== null && w !== null && starts(s, key) >= MIN_STARTS && w - r >= DROP_POINTS)
      alerts.push(`${name} finish rate ${Math.round(r)}%, down ${Math.round(w - r)} pts from its 7-day avg`);
  }
  alerts.push(...(await hardSquares(day, s)), ...(await hardSquares(day, s, "jp")));
  alerts.push(...(await disputeClusters(day)));

  const players = n(s, "players");
  const lines = [`📊 **No. ${puzzleNumber(day)} · ${short(day)}**`];
  lines.push(alerts.length ? ["", "🚨 **Alerts**", ...alerts.map((a) => `• ${a}`)].join("\n") : "✅ No alerts");
  lines.push(
    "",
    `_(vs ${short(prevDay).split(",")[0]} / vs 7-day avg)_`,
    `**Players** ${players} ${vs(players, n(prev, "players"), weekAvg((w) => n(w, "players")))} · returning ${players ? Math.round((100 * n(s, "returning")) / players) : 0}%`,
    "",
  );
  for (const { key, name } of GAMES) {
    const st = starts(s, key);
    const r = rate(s, key);
    const fin = `${n(s, `${key}:finish`)} done${r === null ? "" : ` ${Math.round(r)}% ${vsPts(r, rate(prev, key), avg(played.map((w) => rate(w, key))))}`}`;
    lines.push(`**${name}** ${st} starts ${vs(st, starts(prev, key), weekAvg((w) => starts(w, key)))} · ${fin}`);
  }

  const gs = GAMES.map((g) => g.key);
  const of = (sfx: string) => (x: Stats) => sum(x, gs.map((g) => `${g}:${sfx}`));
  const arrive = (x: Stats) => sum(x, [...gs, "poll"].map((g) => `${g}:arrive`));
  const hints = (x: Stats) => sum(x, ["ring:hint_tag", "ring:hint_ref", "ringjp:hint_tag", "ringjp:hint_ref", "five:fifty"]);
  const count = (label: string, f: (x: Stats) => number) => `${label} ${f(s)} ${vs(f(s), f(prev), weekAvg(f))}`;
  const show = n(s, "backstage:show");
  lines.push(
    "",
    `${count("**Shares**", of("share"))} of ${of("share_tap")(s)} taps`,
    count("Share arrivals", arrive),
    `${count("Promos", of("promo"))} of ${of("promo_tap")(s)} taps`,
    `Backstage pitch ${show} shown · ${n(s, "backstage:signin")} sign-in taps${show ? ` (${Math.round((100 * n(s, "backstage:signin")) / show)}%)` : ""}`,
    `${count("Hints", hints)} · ${count("disputes", (x) => n(x, "ring:dispute"))} · ${count("new leagues", (x) => n(x, "league:create"))}`,
  );
  return lines.join("\n").slice(0, 2000); // Discord's message limit
}

/** Post once per day to #fact-check; force re-sends (manual tests). */
export async function postDigest({ force = false } = {}): Promise<{ posted: boolean; reason?: string }> {
  const url = process.env.DISCORD_FACTCHECK_WEBHOOK_URL;
  if (!url) return { posted: false, reason: "DISCORD_FACTCHECK_WEBHOOK_URL not set" };
  const today = todayKey();
  const content = await digestText(today); // build first, so a read error doesn't burn the day's slot
  if (!force && !(await store.setOnce(`discord:digest:${today}`, "1"))) return { posted: false, reason: "already posted today" };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, username: "The Push numbers", allowed_mentions: { parse: [] }, flags: 4 }),
  });
  return res.ok ? { posted: true } : { posted: false, reason: `Discord said ${res.status}` };
}
