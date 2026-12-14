// Replays of past cards: signed-in players only (Ray's call: the vault is a members' perk).
// Replays never touch tonight's boards, streaks, belts, leagues, pick counts or player stats.
import { auth, signInEnabled } from "@/auth";
import { parseNumber, pastDay, type PastDay } from "./archive";

/** Signed in, or sign-in isn't set up on this server (local dev without auth keys). */
export async function canReplay(): Promise<boolean> {
  return !signInEnabled || Boolean((await auth())?.user);
}

/** The past day behind a replay request's puzzle number, or null. */
export function replayDay(raw: unknown): PastDay | null {
  return pastDay(parseNumber(String(raw ?? "")));
}

