// A shared result lives in its URL: /r/five/<no>/<code> or /r/ring/<no>/<code>.
// Codes are strictly validated, so no free text ever reaches a share image.
//   five: "742-GGRYX"     score 0-1000, then one mark per question; a trailing "u" marks an untimed game (max 500)
//         G right and fast · Y right but slow · R wrong · X time ran out · H right with the 50/50
//   ring: "120-110011101"  rarity 0-900, then nine cells (1 filled, 0 empty), row by row;
//         a filled square that took a hint is t (Tag in) or r (Ref's count only)
//   wordle: "3-YNNNYG.YGGNNN.GGGGGG"  guesses it took (x for a miss), then one row per guess:
//         six clue colors, G green · Y gold · N no

export type Mark = "G" | "Y" | "R" | "X" | "H";
export type RingMark = "1" | "0" | "t" | "r";

export interface FiveResult {
  game: "five";
  number: number;
  score: number;
  marks: Mark[];
  untimed: boolean;
}
export interface RingResult {
  game: "ring";
  number: number;
  rarity: number;
  cells: boolean[];
  marks: RingMark[];
  squares: number;
}
export interface WordleResult {
  game: "wordle";
  number: number;
  solvedIn: number; // 0: missed
  rows: Hit[][];
}
export type Hit = "G" | "Y" | "N";
export type SharedResult = FiveResult | RingResult | WordleResult;

export function fiveCode(score: number, marks: Mark[], untimed = false) {
  return `${score}-${marks.join("")}${untimed ? "u" : ""}`;
}

export function ringCode(rarity: number, marks: RingMark[]) {
  return `${rarity}-${marks.join("")}`;
}

/** A square's share mark: filled or not, and the strongest hint it took (bit 2 Tag in, bit 1 Ref's count). */
export function ringMark(filled: boolean, hints = 0): RingMark {
  if (!filled) return "0";
  return hints & 2 ? "t" : hints & 1 ? "r" : "1";
}

export function wordleCode(solvedIn: number, rows: Hit[][]) {
  return `${solvedIn || "x"}-${rows.map((r) => r.join("")).join(".")}`;
}

export function sharePath(game: "five" | "ring" | "wordle", number: number, code: string) {
  return `/r/${game}/${number}/${code}`;
}

export function parseResult(game: string, n: string, code: string): SharedResult | null {
  const number = Number(n);
  if (!/^\d{1,5}$/.test(n) || number < 1) return null;
  if (game === "five") {
    const m = /^(\d{1,4})-([GYRXH]{5})(u?)$/.exec(code);
    const untimed = m?.[3] === "u";
    if (!m || Number(m[1]) > (untimed ? 500 : 1000)) return null;
    return { game, number, score: Number(m[1]), marks: m[2].split("") as Mark[], untimed };
  }
  if (game === "ring") {
    const m = /^(\d{1,3})-([01tr]{9})$/.exec(code);
    if (!m || Number(m[1]) > 900) return null;
    const marks = m[2].split("") as RingMark[];
    const cells = marks.map((c) => c !== "0");
    return { game, number, rarity: Number(m[1]), cells, marks, squares: cells.filter(Boolean).length };
  }
  if (game === "wordle") {
    const m = /^([1-8]|x)-([GYN]{6}(?:\.[GYN]{6}){0,7})$/.exec(code);
    if (!m) return null;
    const rows = m[2].split(".").map((r) => r.split("") as Hit[]);
    const solvedIn = m[1] === "x" ? 0 : Number(m[1]);
    // a win is the last row, all green; a miss is all eight rows, or fewer if they tapped out
    if (solvedIn && (solvedIn !== rows.length || rows[rows.length - 1].some((h) => h !== "G"))) return null;
    return { game, number, solvedIn, rows };
  }
  return null;
}

export const HIT_COLOR: Record<Hit, string> = { G: "#22d17a", Y: "#ffd400", N: "#2a3040" };
export const HIT_EMOJI: Record<Hit, string> = { G: "🟩", Y: "🟨", N: "⬛" };

export const MARK_COLOR: Record<Mark, string> = { G: "#22d17a", Y: "#ffd400", R: "#e8112d", X: "#2a2f3c", H: "#f4f6fa" };
export const MARK_EMOJI: Record<Mark, string> = { G: "🟩", Y: "🟨", R: "🟥", X: "⬛", H: "✂️" };

// Ring squares: green filled, white for a hinted fill (the Tag rope look), empty dark.
export const RING_COLOR: Record<RingMark, string> = { "1": "#22d17a", t: "#f4f6fa", r: "#f4f6fa", "0": "#10131b" };
export const RING_EMOJI: Record<RingMark, string> = { "1": "🟩", t: "🤝", r: "🦓", "0": "⬜" };

export function headline(r: SharedResult) {
  if (r.game === "wordle") return `${r.solvedIn ? `${r.solvedIn}/8` : "X/8"} on Wrestling Wordle No. ${r.number}`;
  return r.game === "five"
    ? `${r.score} on Daily Five No. ${r.number}${r.untimed ? " (untimed)" : ""}`
    : `${r.squares}/9 on Immaculate Ring No. ${r.number}`;
}

/** utm_source values on our own posts and profile links (lib/social.ts, the Shorts, the IG bio,
 *  the Facebook page's posts). */
export const SOCIAL_SOURCES = ["bluesky", "x", "youtube", "instagram", "threads", "facebook", "reddit", "discord"] as const;

/** Networks where The Push has an account to follow: a new player who arrived from one is offered
 *  a follow there instead of an email or notification (components/RemindMe.tsx). */
export const FOLLOW_SOURCES = ["threads", "bluesky", "instagram", "facebook", "x", "youtube"] as const;
export type FollowSource = (typeof FOLLOW_SOURCES)[number];

/** The network a visitor came from, by the referring site when the link carried no tag. */
export function sourceFromReferrer(host: string): (typeof SOCIAL_SOURCES)[number] | null {
  const h = host.replace(/^www\./, "");
  if (/(^|\.)bsky\.app$/.test(h)) return "bluesky";
  if (/(^|\.)threads\.(net|com)$/.test(h)) return "threads";
  if (/(^|\.)instagram\.com$/.test(h)) return "instagram";
  if (/(^|\.)facebook\.com$/.test(h) || h === "fb.me") return "facebook";
  if (h === "t.co" || /(^|\.)(x|twitter)\.com$/.test(h)) return "x";
  if (/(^|\.)youtube\.com$/.test(h) || h === "youtu.be") return "youtube";
  if (/(^|\.)reddit\.com$/.test(h) || h === "com.reddit.frontpage") return "reddit";
  return null;
}
