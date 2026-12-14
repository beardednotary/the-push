// Custom Wordle challenges: a player picks the mystery wrestler, posts the link, and anyone
// who opens it plays the same eight-guess Wordle against that pick. Separate from the nightly
// card: no streaks, boards, belts or leagues. The pick stays on the server under a random code.
// Every word a player sees is ours: preset trash talk, and names already cleaned by cleanName.
import { randomBytes } from "node:crypto";
import { todayKey } from "./day";
import { getWrestler, type Wrestler } from "./ring";
import { store } from "./store";
import { twins } from "./wordle";

export const TAUNTS = [
  "I'll be impressed if anyone gets this in under five.",
  "Real fans get this in three.",
  "Nobody's solving this one.",
  "If you miss this one, hand in your fan card.",
  "This one's for the Monday Night Wars crowd.",
  "Easy one. Don't embarrass yourself.",
] as const;

const KNOWN = 150; // the Ring's bar for a name most players know
const MAX_TWINS = 3; // the daily Wordle's fairness bar
const MAX_PER_DAY = 20;
const BOARD_SIZE = 10;

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o, 1/l/i
const k = {
  challenge: (code: string) => `ch:${code}`,
  results: (code: string) => `ch:${code}:res`, // playerId -> "solvedIn:seq" (solvedIn 0 = missed)
  mine: (playerId: string) => `player:${playerId}:challenges`,
};

export interface Challenge {
  code: string;
  wrestler: Wrestler;
  by: string; // creator's playerId
  taunt: number;
  day: string; // the clues are the ones shown on this day
}

export const cleanChallengeCode = (raw: unknown) => (new RegExp(`^[${ALPHABET}]{6}$`).test(String(raw ?? "")) ? String(raw) : null);

/** Why a wrestler can't be a challenge, or null if they can. */
export function unfair(w: Wrestler | undefined, day = todayKey()): string | null {
  if (!w) return "Pick a wrestler from the list.";
  if (w.pop < KNOWN) return "Too obscure: pick someone more fans would know.";
  if (twins(w, day) > MAX_TWINS) return "Too many stars share these exact clues, so nobody could work it out. Pick someone else.";
  return null;
}

export async function getChallenge(raw: unknown): Promise<Challenge | null> {
  const code = cleanChallengeCode(raw);
  if (!code) return null;
  const h = await store.hashGet(k.challenge(code));
  const wrestler = getWrestler(Number(h.w));
  if (!wrestler) return null;
  return { code, wrestler, by: h.by, taunt: Number(h.taunt) || 0, day: h.day };
}

export const tauntOf = (c: Challenge) => TAUNTS[c.taunt] ?? TAUNTS[0];

export type CreateResult = { code: string } | { error: string };

export async function createChallenge(by: string, wrestlerId: number, taunt: number): Promise<CreateResult> {
  const day = todayKey();
  const w = getWrestler(wrestlerId);
  const why = unfair(w, day);
  if (why) return { error: why };
  if ((await store.incr(`ch:made:${day}`, by)) > MAX_PER_DAY) return { error: "That's plenty for one day. Make more tomorrow." };
  for (let tries = 0; tries < 5; tries++) {
    const code = [...randomBytes(6)].map((b) => ALPHABET[b % ALPHABET.length]).join("");
    if (!(await store.setOnce(`${k.challenge(code)}:claim`, by))) continue;
    await store.hashSet(k.challenge(code), { w: w!.id, by, taunt: TAUNTS[taunt] ? taunt : 0, day });
    await store.setAdd(k.mine(by), code);
    return { code };
  }
  return { error: "That didn't go through. Try again." };
}

/** Records a finished game once per player; the creator's own plays don't count. */
export async function recordResult(c: Challenge, playerId: string, solvedIn: number) {
  if (playerId === c.by) return;
  const res = await store.hashGet(k.results(c.code));
  if (res[playerId]) return;
  const seq = await store.hashBump(k.challenge(c.code), "seq");
  await store.hashSet(k.results(c.code), { [playerId]: `${solvedIn}:${seq}` });
}

export interface Standing {
  name: string;
  solvedIn: number;
  you: boolean;
}
export interface Results {
  played: number;
  solved: number;
  avg: number | null; // average guesses among solvers
  board: Standing[];
  you: Standing | null;
}

/** Played, solved and the top of the board. Players without a ring name are "Challenger #N". */
export async function challengeResults(c: Challenge, me: string | null): Promise<Results> {
  const res = await store.hashGet(k.results(c.code));
  const rows = Object.entries(res).map(([id, v]) => {
    const [solvedIn, seq] = v.split(":").map(Number);
    return { id, solvedIn: solvedIn || 0, seq: seq || 0 };
  });
  const solvers = rows.filter((r) => r.solvedIn);
  // solvers by fewest guesses, then whoever got there first; misses last
  rows.sort((a, b) => (a.solvedIn || 99) - (b.solvedIn || 99) || a.seq - b.seq);
  const shown = rows.slice(0, BOARD_SIZE);
  const mine = me ? rows.find((r) => r.id === me) : undefined;
  if (mine && !shown.includes(mine)) shown.push(mine);
  const names = await store.names(shown.map((r) => r.id));
  const standing = (r: (typeof rows)[number]): Standing => ({ name: names[r.id] || `Challenger #${r.seq}`, solvedIn: r.solvedIn, you: r.id === me });
  return {
    played: rows.length,
    solved: solvers.length,
    avg: solvers.length ? Math.round((solvers.reduce((s, r) => s + r.solvedIn, 0) / solvers.length) * 10) / 10 : null,
    board: shown.map(standing),
    you: mine ? standing(mine) : null,
  };
}

export const hasPlayed = async (c: Challenge, playerId: string) => Boolean((await store.hashGet(k.results(c.code)))[playerId]);

/** The creator's ring name, or a stand-in. */
export async function creatorName(c: Challenge): Promise<string> {
  return (await store.names([c.by]))[c.by] || "The challenger";
}

/** A player's own challenges, newest first, with how many have played each. */
export async function challengesOf(playerId: string) {
  const codes = await store.setMembers(k.mine(playerId));
  const all = await Promise.all(
    codes.map(async (code) => {
      const c = await getChallenge(code);
      if (!c) return null;
      const res = await store.hashGet(k.results(code));
      const vals = Object.values(res);
      return { code, name: c.wrestler.name, day: c.day, played: vals.length, solved: vals.filter((v) => !v.startsWith("0:")).length };
    }),
  );
  return all.filter((x) => x !== null).sort((a, b) => b.day.localeCompare(a.day) || a.code.localeCompare(b.code));
}
