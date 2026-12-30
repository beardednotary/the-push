# The Push: Shorts

Daily Five questions from the archive as 1080x1920 Shorts (about 12 seconds, short enough to loop): the question, a 7-second clock with the big 3-2-1, the reveal with how players answered, then the end card. Same look as the site (docs/DESIGN.md), with a tick, a 3-2-1 beep, a reveal sting and an end hit for sound.

It has its own package.json so Remotion never touches the Next.js build. Every file is .jsx, .mjs or .cts, which the root tsconfig's `**/*.ts(x)` pattern skips.

## Use

```
cd shorts
npm install
npm run data       # data/cards.json: every past question (No. 1 through last night)
npm run render     # 14 Shorts into out/, plus out/posts.md with titles and descriptions
npm run studio     # preview and tweak the template in the browser
```

The first render downloads Remotion's headless Chrome. Rendering takes about a minute per Short on a laptop.

`npm run render` options:

- `--limit 3`: how many (default 14)
- `--n 50-62`: only these puzzle numbers
- `--pick hardest | latest | all`: hardest needs player stats; latest takes one question a night, newest first
- `--id rumble:1988m,classic:118709`: specific questions
- `--clock 10`: a longer clock than the default 7 seconds (the game itself gives 15)

## Scheduling them on Facebook

`npm run facebook -- out/batch-3 wordle/out --start 2026-12-31 --at 12:00 --dry` prints the plan: one Reel a day at noon Eastern, in posts.md order, with the Facebook text (the YouTube description with the link tagged `utm_source=facebook`). Drop `--dry` to upload them all; Facebook publishes each at its time, so the PC can be off. `--skip a.mp4,b.mp4` leaves out ones already posted by hand, `--only` picks a few, `--every 2` spaces them out. Each folder's `facebook.json` lists what's scheduled, so a second run never posts one twice. Scheduled Reels show in Meta Business Suite under Content > Scheduled, where you can move or delete them.

It needs the Page's ID and token in `shorts/.env`, the same values as Vercel's `FACEBOOK_PAGE_ID` and `FACEBOOK_PAGE_TOKEN`.

## The "Only 14% of players got this" hook

The opening plate says "Only N%" when a quarter or fewer got it, "N% got it wrong" when up to half did, and "7 seconds: can you get it?" otherwise.

`npm run data` reads each night's frozen card and answer tallies from Upstash. Copy the REST URL and the read-only token from the Upstash console (your database > REST API) into `shorts/.env`, which git ignores:

```
KV_REST_API_URL=https://...upstash.io
KV_REST_API_READ_ONLY_TOKEN=...
```

`vercel env pull` doesn't work for this: Vercel marks these keys sensitive and writes them as `[SENSITIVE]`, which the script skips. Don't put them in the root `.env.local` either, or `npm run dev` will use your production Redis.

Without them, you still get every question, the hook reads "Can you get it in 15 seconds?", and the reveal just marks the answer. Tallies expire after 45 days, so only the last six weeks or so of nights have percentages. With stats, `--pick hardest` picks the questions players missed most.

The Studio sample (Root.jsx) uses made-up percentages, just to show the stats layout.

## Licensing

Remotion is free for individuals and companies of up to 3 people, commercial use included (remotion.dev/docs/license). The fonts are OFL (public/fonts/OFL.txt).
