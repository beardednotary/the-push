// Renders Daily Five questions from data/cards.json (npm run data) into 1080x1920 MP4s in out/,
// plus out/posts.md with a title and description for each one, ready to paste into YouTube.
//
//   npm run render                       hardest questions players saw (or the latest nights without stats)
//   npm run render -- --limit 3          just three
//   npm run render -- --n 50-62          only those puzzle numbers
//   npm run render -- --pick all --n 62  every question from No. 62
//   npm run render -- --id rumble:1988m  one question by its id (comma-separate several)
//   npm run render -- --clock 10         a 10-second clock instead of 7
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shorts = join(here, "..");
const SITE = "playthepush.com";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) args[a.slice(2)] = process.argv[i + 1]?.startsWith("--") ? true : process.argv[++i] ?? true;
}
const limit = Number(args.limit ?? 14);
const clockSeconds = Number(args.clock ?? 7); // the game gives 15; a Short has to move faster
const minAnswers = Number(args["min-answers"] ?? 15);

const dataFile = join(shorts, "data", "cards.json");
if (!existsSync(dataFile)) {
  console.error("No data/cards.json yet: run `npm run data` first.");
  process.exit(1);
}
let pool = JSON.parse(readFileSync(dataFile, "utf8"));

if (args.n) {
  const [a, b] = String(args.n).split("-").map(Number);
  pool = pool.filter((q) => q.n >= a && q.n <= (b || a));
}
if (args.id) {
  const ids = String(args.id).split(",");
  pool = pool.filter((q) => ids.includes(q.id));
}

const withStats = pool.filter((q) => q.total >= minAnswers);
const pick = args.pick ?? (args.id ? "all" : withStats.length >= limit ? "hardest" : "latest");
let chosen;
if (pick === "hardest") {
  chosen = [...withStats].sort((x, y) => x.pctCorrect - y.pctCorrect || y.total - x.total).slice(0, limit);
} else if (pick === "latest") {
  // one question a night, newest first; not the one the social accounts already teased
  const nights = [...new Set(pool.map((q) => q.n))].sort((x, y) => y - x).slice(0, limit);
  chosen = nights.map((n) => pool.find((q) => q.n === n && q.index === n % 5) ?? pool.find((q) => q.n === n));
} else {
  chosen = pool.slice(0, args.limit ? limit : pool.length);
}
if (!chosen.length) {
  console.error("Nothing matched.");
  process.exit(1);
}
console.log(`Rendering ${chosen.length} Short${chosen.length === 1 ? "" : "s"} (${pick})...`);

const outDir = join(shorts, "out");
mkdirSync(outDir, { recursive: true });
const serveUrl = await bundle({ entryPoint: join(shorts, "src", "index.jsx") });
// REMOTION_BROWSER points at a Chrome to use; otherwise Remotion downloads its own the first time
const browserExecutable = process.env.REMOTION_BROWSER || null;

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
// same repair as repairText in src/lib/cards.ts, for cards frozen before the fix
const clean = (s) => s.replace(/\s?[\u0080-\u009f]\d\d(?= (?:19|20)\d\d)/g, "").replace(/[\u0080-\u009f]/g, "\u2019");
const posts = [];

for (const q of chosen) {
  // a percentage from a handful of players isn't worth claiming on screen
  const inputProps = { q: q.total >= minAnswers ? q : { ...q, pctCorrect: null }, clockSeconds };
  const composition = await selectComposition({ serveUrl, id: "FiveShort", inputProps, browserExecutable });
  const file = `${q.n}-q${q.index + 1}-${slug(clean(q.prompt))}.mp4`;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    crf: 20,
    x264Preset: "veryfast",
    outputLocation: join(outDir, file),
    inputProps,
    browserExecutable,
  });
  console.log(`  ${file}`);

  const prompt = clean(q.prompt);
  const hook = q.total < minAnswers ? "" : q.pctCorrect <= 25 ? `Only ${q.pctCorrect}% of players got this one. ` : q.pctCorrect <= 50 ? `${100 - q.pctCorrect}% of players got this one wrong. ` : "";
  posts.push(
    [
      `## ${file}`,
      "",
      `**Title:** ${prompt.length > 91 ? `${prompt.slice(0, 90).trimEnd()}…` : prompt} #shorts`,
      "",
      "**Description:**",
      `${hook}From Daily Five No. ${q.n} on The Push: five wrestling trivia questions, 15 seconds each, new every night at midnight ET. Play free: https://${SITE}/five?utm_source=youtube&utm_medium=shorts`,
      "",
      "#wrestling #prowrestling #wrestlingtrivia #wwe #aew",
      "",
      `Answer: ${clean(q.options[q.answer])} (pin this as a comment after a day, or leave it for the replies)`,
      "",
    ].join("\n"),
  );
}

writeFileSync(join(outDir, "posts.md"), `# Shorts to post\n\n${posts.join("\n")}`);
console.log(`Done. Titles and descriptions are in out/posts.md`);
