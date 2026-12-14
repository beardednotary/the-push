// The daily social post: tonight's Ring as an empty grid image, the nine categories in words,
// and last night's Ring champion. Bluesky gets it automatically (lib/bluesky.ts); X gets a
// one-tap post kit on /stats. Never a spoiler: only the categories, which are on the page anyway.
import { ringCard } from "./cards";
import { addDays, puzzleNumber, todayKey } from "./day";
import { champions } from "./discord";

export const SITE = "https://playthepush.com";
export const TAGS = ["#prowrestling", "#WWE", "#AEW"];
const MAX = 300; // Bluesky's limit, in characters; X allows 280 but counts a link as 23

const clean = (s: string) => s.replace(/­/g, "");

export interface SocialPost {
  day: string;
  number: number;
  text: string; // Bluesky; ends with the link and the hashtags
  xText: string; // the same, fitted to X
  link: string;
  image: string; // absolute URL of the square grid image
  alt: string;
}

export async function socialPost(day = todayKey()): Promise<SocialPost> {
  const number = puzzleNumber(day);
  const grid = await ringCard(day);
  const rows = grid.rows.map((c) => clean(c.label)).join(" · ");
  const cols = grid.cols.map((c) => clean(c.label)).join(" · ");
  const link = `${SITE}/ring`;
  const champ = (await champions(addDays(day, -1)).catch(() => []))
    .map((l) => l.replace(/\*\*/g, ""))
    .find((l) => /ring/i.test(l) && !/vacant/i.test(l));
  const tail = `\n\n${link.replace("https://", "")}\n${TAGS.join(" ")}`;
  const parts = [`🔔 Immaculate Ring No. ${number} is live.`, `Rows: ${rows}`, `Columns: ${cols}`, "Can you fill all nine?"];
  const fit = (max: number) => {
    const tries = [
      parts.join("\n") + (champ ? `\n\n${champ.replace(/^🏆 /, "🏆 Last night: ")}` : "") + tail,
      parts.join("\n") + tail,
      [parts[0], parts[3]].join("\n") + tail,
    ];
    return tries.find((t) => [...t].length <= max) ?? tries[tries.length - 1];
  };
  const text = fit(MAX);
  const xText = fit(270); // X: 280, with a little room for its emoji counting
  return {
    day,
    number,
    text,
    xText,
    link,
    image: `${SITE}/social/ring/${number}`,
    alt: `Immaculate Ring No. ${number}, an empty 3 by 3 wrestling grid. Rows: ${rows}. Columns: ${cols}.`,
  };
}
