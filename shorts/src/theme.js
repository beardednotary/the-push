import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Colors from docs/DESIGN.md, one job each.
export const C = {
  ink: "#07080b",
  plate: "#1a1d24",
  steel: "#3b4a6b",
  text: "#f4f6fa",
  textDim: "#9aa6b8",
  gold: "#ffd400",
  red: "#e8112d",
  green: "#22d17a",
};

export const FONT = { teko: "Teko", saira: "Saira Condensed" };

loadFont({ family: "Teko", url: staticFile("fonts/Teko.ttf"), weight: "300 700" });
loadFont({ family: "Saira Condensed", url: staticFile("fonts/SairaCondensed-Bold.ttf"), weight: "700" });
loadFont({ family: "Saira Condensed", url: staticFile("fonts/SairaCondensed-ExtraBold.ttf"), weight: "800" });

/** Frame numbers for each beat of a Short. */
export function timeline(clockSeconds, fps) {
  const clockStart = 18; // a beat to read the question before the clock runs
  const reveal = clockStart + clockSeconds * fps;
  const end = reveal + 3 * fps; // the answer and how players split
  return { clockStart, reveal, end, total: end + 2 * fps }; // short enough to loop: about 12 seconds with a 7-second clock
}
