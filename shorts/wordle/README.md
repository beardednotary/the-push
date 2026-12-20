# Wrestling Wordle Shorts

"Guess the wrestler" Shorts from past Wrestling Wordle answers: five clues land one at a time, vague to specific (the decade they started, the promotions they worked for, then three facts from the Ring's tags with the rarest last), then the reveal and the end card. About 17 seconds. Same look and sounds as the Daily Five Shorts in `../`.

## Folders

- `src/`: the template (`WordleShort.jsx`), registered in `../src/Root.jsx`
- `scripts/`: `export.cts` (the data) and `render.mjs` (the videos)
- `data/`: `answers.json`, every past answer with its five clues (git ignores it)
- `out/`: the MP4s and `posts.md` (git ignores it)

## Use

From `shorts/`:

```
npm run wordle:data      # wordle/data/answers.json, through last night
npm run wordle:render    # the 7 best-known answers not rendered yet, into wordle/out/
```

A video already in `wordle/out/` is skipped, never overwritten, so running it again makes the next batch. `posts.md` gets each batch added at the end, with a title, description and the answer.

`npm run wordle:render` options:

- `--limit 3`: how many (default 7)
- `--pick latest`: newest nights first, instead of best-known wrestlers first
- `--n 50-60`: only those puzzle numbers
- `--name "The Rock,Edge"`: specific wrestlers
- `--clue 2`: seconds per clue (default 2.4)
- `--overwrite`: re-render videos that already exist

`npm run wordle:data` uses the same Redis credentials as the Daily Five export (`shorts/.env`) to read the answer players actually saw each night. Without them, it uses each night's planned pick, which is almost always the same.

To preview the template in the browser: `npm run studio` and pick WordleShort.
