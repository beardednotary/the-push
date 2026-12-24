// The daily social posts, one per match, spaced through the day (vercel.json):
//   Wordle (morning): tonight's mystery wrestler is live, and who last night's was.
//   Daily Five (afternoon): a question from last night's Five for replies, and tonight's is live.
//   Ring (evening): tonight's empty grid with the nine categories, and last night's champion.
// Bluesky, Instagram and Threads get them automatically (lib/bluesky.ts, instagram.ts, threads.ts); X gets one-tap post kits on /stats.
// Never a spoiler for tonight: only last night's answers and what's already on the page.
import { fiveCard, ringCard } from "./cards";
import { addDays, puzzleNumber, todayKey } from "./day";
import { champions } from "./discord";
import { pastWordle } from "./wordle";

export const SITE = "https://playthepush.com";
export const TAGS = ["#prowrestling", "#WWE", "#AEW"];
const MAX = 300; // Bluesky's limit, in characters; X allows 280 but counts a link as 23

/** A link tagged with where the visitor came from, so analytics and /stats can tell the networks apart. */
export const tagged = (link: string, source: string, medium = "social") => `${link}?utm_source=${source}&utm_medium=${medium}`;

export const SOCIAL_GAMES = ["wordle", "five", "ring"] as const;
export type SocialGame = (typeof SOCIAL_GAMES)[number];
export const SOCIAL_LABEL: Record<SocialGame, string> = { wordle: "Wrestling Wordle", five: "Daily Five", ring: "Immaculate Ring" };

const clean = (s: string) => s.replace(/­/g, "");

export interface SocialPost {
  game: SocialGame;
  day: string;
  number: number;
  text: string; // Bluesky; ends with the link and the hashtags
  xText: string; // the same, fitted to X
  link: string;
  image: string; // absolute URL of the square image
  alt: string;
}

/** The longest of the drafts (most detail first) that fits each network. Bluesky shows the plain
 *  link (its facet carries the tagged one, lib/bluesky.ts); X shows the tagged link but counts any
 *  link as 23 characters. */
function fitted(drafts: string[], link: string) {
  const fit = (max: number, shown: string, counted: number) => {
    const tail = `\n\n${shown}\n${TAGS.join(" ")}`;
    const len = (t: string) => [...t].length - [...shown].length + counted;
    return drafts.map((d) => d + tail).find((t) => len(t) <= max) ?? drafts[drafts.length - 1] + tail;
  };
  const plain = link.replace("https://", "");
  return { text: fit(MAX, plain, plain.length), xText: fit(270, tagged(link, "x"), 23) }; // X: 280, with a little room for its emoji counting
}

/** Last night's champion line for a game, from the Discord recap ("🏆 Ring: Name ..."). */
async function lastChamp(day: string, game: RegExp) {
  return (await champions(addDays(day, -1)).catch(() => []))
    .map((l) => l.replace(/\*\*/g, ""))
    .find((l) => game.test(l) && !/vacant/i.test(l));
}

async function ringPost(day: string): Promise<SocialPost> {
  const number = puzzleNumber(day);
  const grid = await ringCard(day);
  const rows = grid.rows.map((c) => clean(c.label)).join(" · ");
  const cols = grid.cols.map((c) => clean(c.label)).join(" · ");
  const link = `${SITE}/ring`;
  const champ = await lastChamp(day, /ring/i);
  const parts = [`🔔 Immaculate Ring No. ${number} is live.`, `Rows: ${rows}`, `Columns: ${cols}`, "Can you fill all nine?"];
  return {
    game: "ring",
    day,
    number,
    link,
    ...fitted(
      [
        parts.join("\n") + (champ ? `\n\n${champ.replace(/^🏆 /, "🏆 Last night: ")}` : ""),
        parts.join("\n"),
        [parts[0], parts[3]].join("\n"),
      ],
      link,
    ),
    image: `${SITE}/social/ring/${number}`,
    alt: `Immaculate Ring No. ${number}, an empty 3 by 3 wrestling grid. Rows: ${rows}. Columns: ${cols}.`,
  };
}

async function wordlePost(day: string): Promise<SocialPost> {
  const number = puzzleNumber(day);
  const link = `${SITE}/wordle`;
  const last = (await pastWordle(addDays(day, -1)).catch(() => null))?.name;
  const head = `🕵️ Wrestling Wordle No. ${number} is live.`;
  const body = "One mystery wrestler. Eight guesses. Every guess shows promotions, era, world titles and more.";
  return {
    game: "wordle",
    day,
    number,
    link,
    ...fitted(
      [
        [head, body, last ? `\nLast night's was ${last}. Did you get it?` : ""].join("\n").trim(),
        [head, body].join("\n"),
        [head, "Eight guesses. Can you name them?"].join("\n"),
      ],
      link,
    ),
    image: `${SITE}/social/wordle/${number}`,
    alt: `Wrestling Wordle No. ${number}: who's tonight's mystery wrestler? Eight guesses.${last ? ` Last night's was ${last}.` : ""}`,
  };
}

/** Which of last night's five questions goes out: rotates, so the post isn't always the Rumble one. */
export const fiveTeaserIndex = (day: string) => puzzleNumber(day) % 5;

async function fivePost(day: string): Promise<SocialPost> {
  const number = puzzleNumber(day);
  const link = `${SITE}/five`;
  const q = (await fiveCard(addDays(day, -1)))[fiveTeaserIndex(day)];
  const letters = ["A", "B", "C", "D"];
  const options = q.options.map((o, i) => `${letters[i]}) ${o}`).join("\n");
  const head = `⏱️ Daily Five No. ${number} is live: five wrestling questions, 15 seconds each.`;
  const quiz = `From last night's Five:\n${q.prompt}\n${options}\nReply with your answer, no googling.`;
  return {
    game: "five",
    day,
    number,
    link,
    ...fitted([`${head}\n\n${quiz}`, `${quiz}\n\n⏱️ Tonight's Daily Five is live.`, head], link),
    image: `${SITE}/social/five/${number}`,
    alt: `A Daily Five question: ${q.prompt} ${q.options.map((o, i) => `${letters[i]}: ${o}.`).join(" ")}`,
  };
}

export function socialPost(game: SocialGame, day = todayKey()): Promise<SocialPost> {
  return game === "wordle" ? wordlePost(day) : game === "five" ? fivePost(day) : ringPost(day);
}

export const socialPosts = (day = todayKey()) => Promise.all(SOCIAL_GAMES.map((g) => socialPost(g, day)));
