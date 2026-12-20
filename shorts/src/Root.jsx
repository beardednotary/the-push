import { Composition } from "remotion";
import { FiveShort } from "./FiveShort.jsx";
import { timeline } from "./theme.js";
import { WordleShort, wordleTimeline } from "../wordle/src/WordleShort.jsx";

const FPS = 30;

// A sample for the Studio; the render script passes real questions from data/cards.json.
const sample = {
  n: 41,
  index: 0,
  prompt: "Who won the 1988 Royal Rumble?",
  options: ["Jake Roberts", "Jim Duggan", "Dino Bravo", "Junkyard Dog"],
  answer: 1,
  total: 212,
  picks: [61, 29, 18, 77],
  pctCorrect: 14,
};

// A Wordle sample for the Studio; wordle/scripts/render.mjs passes real answers from wordle/data/answers.json.
const wordleSample = {
  n: 36,
  name: "The Rock",
  clues: [
    { kind: "era", text: "First wrestled in the '90s" },
    { kind: "promotion", text: "WWE" },
    { kind: "life", text: "Wrestling Family" },
    { kind: "match", text: "Wrestled a Hell in a Cell match" },
    { kind: "title", text: "WCW World Champion" },
  ],
};

export function Root() {
  return (
    <>
    <Composition
      id="WordleShort"
      component={WordleShort}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={wordleTimeline(FPS).total}
      defaultProps={{ a: wordleSample, clueSeconds: 2.4 }}
      calculateMetadata={({ props }) => ({ durationInFrames: wordleTimeline(FPS, props.a.clues.length, props.clueSeconds ?? 2.4).total })}
    />
    <Composition
      id="FiveShort"
      component={FiveShort}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={timeline(7, FPS).total}
      defaultProps={{ q: sample, clockSeconds: 7 }}
      calculateMetadata={({ props }) => ({ durationInFrames: timeline(props.clockSeconds ?? 7, FPS).total })}
    />
    </>
  );
}
