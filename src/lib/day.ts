// One puzzle per calendar day in US Eastern time, numbered from launch.

const LAUNCH = "2026-10-16";
const ZONE = "America/New_York";

export function todayKey(now = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The grid a live-game request is for: the day the player's page loaded, if that is today or
 *  yesterday (a page left open past midnight Eastern), otherwise today. */
export function liveDay(day: unknown, now = new Date()): string {
  const today = todayKey(now);
  return day === today || day === addDays(today, -1) ? day : today;
}

export function puzzleNumber(day: string): number {
  const ms = Date.parse(`${day}T00:00:00Z`) - Date.parse(`${LAUNCH}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/** Past cards anyone can replay, signed in or not: the last FREE_REPLAYS nights. Older ones are the vault. */
export const FREE_REPLAYS = 2;
export const freeReplay = (n: number, today = todayKey()) => n >= puzzleNumber(today) - FREE_REPLAYS;

export function prettyDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
  });
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
