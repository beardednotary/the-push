// Replays of past cards: the last two nights are free for everyone; older cards are the vault,
// a members' perk for signed-in players (Ray's call).
// Replays never touch tonight's boards, streaks, belts, leagues, pick counts or player stats.
import { auth, signInEnabled } from "@/auth";
import { parseNumber, pastDay, type PastDay } from "./archive";
import { freeReplay } from "./day";

/** One of the last two nights (free for everyone), signed in, or sign-in isn't set up on this
 *  server (local dev without auth keys). */
export async function canReplay(n?: number): Promise<boolean> {
  if (n !== undefined && Number.isInteger(n) && freeReplay(n)) return true;
  return !signInEnabled || Boolean((await auth())?.user);
}

/** The past day behind a replay request's puzzle number, or null. */
export function replayDay(raw: unknown): PastDay | null {
  return pastDay(parseNumber(String(raw ?? "")));
}

