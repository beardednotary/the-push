// A player's career: games finished, the Iron Man streak (consecutive days played)
// and a rank earned by showing up. Keyed by the anonymous player ID, which follows
// a signed-in account across devices.
import { addDays, todayKey } from "./day";
import { store } from "./store";

export const RANKS: [number, string][] = [
  [150, "Hall of Famer"],
  [75, "Main Eventer"],
  [35, "Upper Mid-Card"],
  [15, "Mid-Carder"],
  [5, "Enhancement Talent"],
  [0, "Jobber"],
];

export function rankFor(games: number) {
  return RANKS.find(([min]) => games >= min)![1];
}

export function nextRank(games: number): { name: string; at: number } | null {
  const next = [...RANKS].reverse().find(([min]) => games < min);
  return next ? { name: next[1], at: next[0] } : null;
}

export interface Career {
  games: number;
  streak: number; // current Iron Man streak, 0 once a day is missed (one miss a week is saved)
  best: number;
  last: string; // last day a game was finished
  rank: string;
  saverReady: boolean; // the weekly streak saver is unused
  saving: boolean; // last night was missed and the saver holds the streak until tonight's card is played
  saved: string; // last day the saver covered
}

// The streak saver: one missed night in any 7 days doesn't break the streak.
export const SAVER_DAYS = 7;
const saverReadyFor = (saved: string | undefined, missed: string) => !saved || saved <= addDays(missed, -SAVER_DAYS);

const key = (playerId: string) => `player:${playerId}`;

function read(rec: Record<string, string>, today = todayKey()): Career {
  const games = Number(rec.games ?? 0);
  const last = rec.last ?? "";
  const yesterday = addDays(today, -1);
  const saving = last !== "" && last === addDays(today, -2) && saverReadyFor(rec.saved, yesterday);
  const alive = last === today || last === yesterday || saving;
  return {
    games,
    streak: alive ? Number(rec.streak ?? 0) : 0,
    best: Number(rec.best ?? 0),
    last,
    rank: rankFor(games),
    saverReady: saverReadyFor(rec.saved, saving ? yesterday : today),
    saving,
    saved: rec.saved ?? "",
  };
}

export async function career(playerId: string): Promise<Career> {
  return read(await store.hashGet(key(playerId)));
}

export async function careers(playerIds: string[]): Promise<Record<string, Career>> {
  const recs = await Promise.all(playerIds.map((id) => store.hashGet(key(id))));
  return Object.fromEntries(playerIds.map((id, i) => [id, read(recs[i])]));
}

/** Count a finished game; the streak grows once per new day in a row, and the weekly saver covers one missed night. */
export async function recordFinish(playerId: string, day = todayKey()): Promise<Career> {
  const rec = await store.hashGet(key(playerId));
  await store.hashBump(key(playerId), "games");
  if (rec.last !== day) {
    const missed = addDays(day, -1);
    const inARow = rec.last === missed;
    const save = !inARow && !!rec.last && rec.last === addDays(day, -2) && saverReadyFor(rec.saved, missed);
    const streak = inARow || save ? Number(rec.streak ?? 0) + 1 : 1;
    await store.hashSet(key(playerId), { last: day, streak, best: Math.max(streak, Number(rec.best ?? 0)), ...(save ? { saved: missed } : {}) });
  }
  return career(playerId);
}
