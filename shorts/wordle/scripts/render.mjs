// Renders past Wrestling Wordle answers (npm run wordle:data) as "guess the wrestler" Shorts:
// 1080x1920 MP4s in wordle/out/, plus wordle/out/posts.md with a title and description for each.
// A video that's already in wordle/out/ is skipped, never overwritten (pass --overwrite to redo it).
//
//   npm run wordle:render                        the 7 best-known answers not rendered yet
//   npm run wordle:render -- --limit 3           just three
//   npm run wordle:render -- --pick latest       newest nights first instead of best-known
//   npm run wordle:render -- --n 50-60           only those puzzle numbers
//   npm run wordle:render -- --name "The Rock"   one wrestler (comma-separate several)
//   npm run wordle:render -- --clue 2            seconds per clue (default 2.4)
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const wordle = join(here, "..");
const shorts = join(wordle, "..");
const SITE = "playthepush.com";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) args[a.slice(2)] = process.argv[i + 1]?.startsWith("--") ? true : process.argv[++i] ?? true;
}
const limit = Number(args.limit ?? 7);
const clueSeconds = Number(args.clue ?? 2.4);

const dataFile = join(wordle, "data", "answers.json");
if (!existsSync(dataFile)) {
  console.error("No wordle/data/answers.json yet: run `npm run wordle:data` first.");
  process.exit(1);
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const fileFor = (a) => `${a.n}-${slug(a.name)}.mp4`;
const outDir = join(wordle, "out");
mkdirSync(outDir, { recursive: true });

let pool = JSON.parse(readFileSync(dataFile, "utf8"));
if (args.n) {
  const [lo, hi] = String(args.n).split("-").map(Number);
  pool = pool.filter((a) => a.n >= lo && a.n <= (hi || lo));
}
if (args.name) {
  const names = String(args.name).toLowerCase().split(",").map((s) => s.trim());
  pool = pool.filter((a) => names.includes(a.name.toLowerCase()));
}
const fresh = args.overwrite ? pool : pool.filter((a) => !existsSync(join(outDir, fileFor(a))));
const skipped = pool.length - fresh.length;
const pick = args.pick ?? "popular";
const chosen = (pick === "latest" ? [...fresh].sort((x, y) => y.n - x.n) : [...fresh].sort((x, y) => y.pop - x.pop)).slice(0, limit);
if (!chosen.length) {
  console.error(skipped ? `Nothing new: ${skipped} already in wordle/out/ (--overwrite redoes them).` : "Nothing matched.");
  process.exit(1);
}
console.log(`Rendering ${chosen.length} Wordle Short${chosen.length === 1 ? "" : "s"} (${pick})${skipped ? `, skipping ${skipped} already rendered` : ""}...`);

const serveUrl = await bundle({ entryPoint: join(shorts, "src", "index.jsx") });
const browserExecutable = process.env.REMOTION_BROWSER || null;
const posts = [];

for (const a of chosen) {
  const inputProps = { a, clueSeconds };
  const composition = await selectComposition({ serveUrl, id: "WordleShort", inputProps, browserExecutable });
  const file = fileFor(a);
  await renderMedia({ composition, serveUrl, codec: "h264", crf: 20, x264Preset: "veryfast", outputLocation: join(outDir, file), inputProps, browserExecutable });
  console.log(`  ${file}`);
  posts.push(
    [
      `## ${file}`,
      "",
      `**Title:** Can you name this wrestler in 5 clues? #shorts`,
      "",
      "**Description:**",
      `Five clues, one wrestler. Which clue did you get it on? From Wrestling Wordle No. ${a.n} on The Push: a new mystery wrestler every night at midnight ET, 8 guesses. Play free: https://${SITE}/wordle?utm_source=youtube&utm_medium=shorts`,
      "",
      "#wrestling #prowrestling #wrestlingtrivia #wwe #aew",
      "",
      `Answer: ${a.name}`,
      "",
    ].join("\n"),
  );
}

// posts.md keeps every batch: new ones are added at the end
const postsFile = join(outDir, "posts.md");
if (!existsSync(postsFile)) writeFileSync(postsFile, "# Wordle Shorts to post\n\n");
appendFileSync(postsFile, posts.join("\n") + "\n");
console.log("Done. Titles and descriptions are in wordle/out/posts.md");
