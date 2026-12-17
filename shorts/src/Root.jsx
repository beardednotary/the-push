import { Composition } from "remotion";
import { FiveShort } from "./FiveShort.jsx";
import { timeline } from "./theme.js";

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

export function Root() {
  return (
    <Composition
      id="FiveShort"
      component={FiveShort}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={timeline(15, FPS).total}
      defaultProps={{ q: sample, clockSeconds: 15 }}
      calculateMetadata={({ props }) => ({ durationInFrames: timeline(props.clockSeconds ?? 15, FPS).total })}
    />
  );
}
