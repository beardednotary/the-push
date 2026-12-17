# Walkthrough: render the Daily Five Shorts

This is for Claude Code, run from the repo root (`C:\Users\rayro\the-push`, Windows, PowerShell). Do the steps in order. Stop at each **Ask Ray** and wait for an answer. Ray wants the result, not a lesson: keep updates short and in plain words.

**The goal:** about 14 vertical videos in `shorts\out\`, made from the hardest Daily Five questions with "Only N% of players got this" hooks, plus `shorts\out\posts.md` with a title and description for each.

## Ground rules

- Never print, log, echo or commit a Redis token or URL. To check that a value is set, print its length or `set` / `missing`.
- The Redis keys go in `shorts\.env` only, which git ignores. Never put them in the root `.env.local`: `npm run dev` would then read and write production Redis.
- **Don't push unless Ray says yes.** A push to `main` deploys the live site through Vercel.
- `shorts\` is its own npm project. Don't add Remotion to the root `package.json`, and don't run the root build.

## Step 1: Sync the repo

1. Run `git status`. If anything other than `shorts/` or `fix-garbled-quote.patch` shows as changed, stop and **Ask Ray** what it is. Don't stash or discard it.
2. Run `git pull`.
3. Check whether the garbled-quote fix is already in: run `git log --oneline -20 | Select-String "garbled quote"`.
   - **Found:** delete `fix-garbled-quote.patch` if it's still there, and go to Step 2.
   - **Not found:** run `git am fix-garbled-quote.patch`. If that fails, run `git am --abort`, then `git apply --3way fix-garbled-quote.patch`, then commit with the patch's subject line.
4. Check the fix: `data\generated\trivia.json` must have no characters in the range U+0080 to U+009F. In PowerShell: `Select-String -Encoding utf8 -Path data\generated\trivia.json -Pattern '[\u0080-\u009f]'` must print nothing.
5. **Ask Ray:** "The garbled-quote fix is committed. OK to push it? Pushing deploys the site." Get this answer before midnight Eastern on Friday, December 18, 2026, the night Daily Five No. 65 goes live. No. 65 contains one of the broken questions, and its card is saved permanently the first time someone opens it. If Ray says yes, run `git push`. Then delete `fix-garbled-quote.patch` (it isn't tracked).

## Step 2: Make sure the site's Redis is alive

Ray's Upstash console lists a database named "the-push" (harmless-anemone, AWS us-east-1) as **INACTIVE / DELETED**. The site's Redis was created through Vercel's Upstash integration, so that may just be an old database. Check before anything else:

1. Fetch `https://playthepush.com/api/health`.
   - `{"store":"upstash","ok":true}`: the live database is fine. Go to Step 3.
   - Anything else (`"store":"memory"`, `"ok":false`, an error): **stop and tell Ray right away.** It would mean the live site's leaderboards, streaks, titles and frozen cards aren't being saved, which matters far more than the Shorts. Show him the response (it holds no secrets), and don't try to fix it without his say.

## Step 3: Get the Redis credentials into `shorts\.env`

The export needs the REST URL and a token from the database that Vercel connected to the project. `vercel env pull` won't work here: Vercel marks these keys sensitive and writes them out as the literal text `[SENSITIVE]`.

1. If `.env.production.local` exists in the repo root and only holds `[SENSITIVE]` placeholders, delete it. It came from an earlier `vercel env pull`, and a local `next build` would trip on it.
2. **Ask Ray** to do this part himself, because it involves signing in and copying secrets:
   > In the Vercel dashboard, open the-push project, go to the **Storage** tab and open the Upstash database connected there. That's the live one, whatever the Upstash console's own list says. Copy its REST URL and its **read-only** token (use the regular token if there's no read-only one). Then create `shorts\.env` with exactly these two lines:
   > ```
   > KV_REST_API_URL=https://....upstash.io
   > KV_REST_API_READ_ONLY_TOKEN=....
   > ```
   > Tell me when it's saved. Don't paste the values into this chat.
3. When he says it's done, check without printing anything secret: the file exists, it has both keys, the URL starts with `https://` and ends in `upstash.io`, and neither value is empty or `[SENSITIVE]`. Then run `git status` and confirm `shorts/.env` doesn't show up. If it does, stop: `shorts\.gitignore` should list `.env`.

## Step 4: Export the questions

```
cd shorts
npm install
npm run data
```

- The output should be two lines: "Wrote N questions from Daily Five No. 1-M" and "X of them have player percentages".
- Stats expire after 45 days, so expect percentages only on roughly the last six weeks of nights. That's normal.
- **X is 0, or it says no usable credentials:** recheck Step 3 (the file must be at `shorts\.env`).
- **HTTP 401 or 403:** the token is wrong or belongs to another database. Ask Ray to copy it again from the same database as the URL.
- **ENOTFOUND or fetch failed:** the URL is wrong, or that database is gone. Compare with Step 2.

Still in `shorts`, report how many questions have at least 15 answers, without printing any question text:

```
node -e "const d=require('./data/cards.json');console.log(d.filter(q=>q.total>=15).length)"
```

## Step 5: Render

Still in `shorts`:

```
npm run render -- --pick hardest --limit 14
```

- If fewer than 14 questions have 15+ answers, add `--min-answers 10`. If fewer than 14 have even 10, render what there is. **Ask Ray** whether to fill the rest with `npm run render -- --pick latest --limit 7`. Those use the hook "Can you get it in 15 seconds?" instead of a percentage. Be aware that every render rewrites `out\posts.md`, so copy it to `out\posts-hardest.md` before running a second batch.
- The first render downloads Remotion's own headless Chrome (a couple of minutes). After that, each Short takes about a minute.
- A full batch can take 15+ minutes, which is longer than one Bash call allows. Run it in the background, or in batches: `--limit 5`, then use `--n` ranges for the rest.
- **The Chrome download fails** (proxy or antivirus): install Chrome, then set `$env:REMOTION_BROWSER="C:\Program Files\Google\Chrome\Application\chrome.exe"` and rerun.

## Step 6: Check the output

1. `shorts\out\` should hold one `.mp4` per Short and `posts.md`.
2. Probe one file: `npx remotion ffprobe -v error -show_entries format=duration:stream=width,height -of csv=p=0 out\<file>.mp4`. Expect 1080x1920, about 22 seconds, with an audio stream.
3. Grab one frame from the reveal to look at: `npx remotion ffmpeg -ss 17 -i out\<file>.mp4 -frames:v 1 out\check.png`. Look at the image: the right answer should be green, each option should show a percentage, and the gold line at the top should read "Only N% of players got this" at 0 seconds or "N% of players got it right" at the reveal. Delete `check.png` afterward.
4. Check that `posts.md` has one entry per video, and that no title runs over 100 characters.

## Step 7: Report back to Ray

Keep it to a few lines:

- how many Shorts were rendered, and the hardest one's % correct
- that they're in `shorts\out\`, and that titles and descriptions are in `out\posts.md`
- whether the garbled-quote fix was pushed
- anything that went wrong

Don't commit `shorts\out\` or `shorts\data\cards.json` (both are git-ignored). Committing the `shorts\` source folder is fine if Ray wants it in the repo. Ask him first.
