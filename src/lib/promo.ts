// "Cut a promo": a few lines a player can pick to share with their result, filled in from
// the result alone (and their streak). Fixed templates, never typed text, and never a
// wrestler's name, so a promo can't spoil tonight's answers.
import type { SharedResult } from "./share";

export interface PromoLine {
  main: string;
  kicker: string;
}

const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const word = (n: number) => NUM[n] ?? String(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function promoLines(r: SharedResult, streak = 0): PromoLine[] {
  const lines: PromoLine[] = [];
  if (r.game === "ring") {
    const { squares, rarity } = r;
    if (squares === 9) lines.push({ main: "Nine for nine. Nobody in this business fills a card like I do.", kicker: "Remember the name." });
    if (squares === 9 && rarity <= 150) lines.push({ main: `Rarity ${rarity}. While you all went with the obvious, I went where nobody was looking.`, kicker: "That's what a main eventer does." });
    if (squares > 0 && squares < 9) lines.push({ main: `${cap(word(squares))} out of nine tonight. Tomorrow, the other ${word(9 - squares)} are mine.`, kicker: "Mark my words." });
    if (squares === 0) lines.push({ main: "Zero tonight. You don't get to count me out.", kicker: "I'll be back tomorrow." });
    lines.push({ main: `${cap(word(squares))} squares. Step into my ring and see if you can do better.`, kicker: "I'll be waiting." });
  } else if (r.game === "five") {
    const right = r.marks.filter((m) => m === "G" || m === "Y").length;
    const fast = r.marks.filter((m) => m === "G").length;
    if (right === 5) lines.push({ main: "Five for five. Ask me anything. I've been watching this since before you were born.", kicker: "Class dismissed." });
    if (fast >= 3) lines.push({ main: `${r.score} points. Fifteen seconds is all I ever need.`, kicker: "Blink and you missed it." });
    if (right < 5) lines.push({ main: `${cap(word(right))} out of five tonight. I'll be back tomorrow, and I'll be better.`, kicker: "That's a promise." });
    lines.push({ main: `${r.score} points on the board. Your move.`, kicker: "The clock is ticking." });
  } else {
    const n = r.solvedIn;
    if (n && n <= 3) lines.push({ main: `Got the mystery wrestler in ${word(n)}. I knew who it was before the bell rang.`, kicker: "Too easy." });
    if (n) lines.push({ main: `${cap(word(n))} guesses. Mystery solved.`, kicker: "Who's next?" });
    if (!n) lines.push({ main: "They got me tonight. Nobody stays a mystery forever.", kicker: "Tomorrow, I'm coming for answers." });
    lines.push({ main: n ? `${cap(word(n))} out of eight. Think you can unmask them faster?` : "Think you can unmask them? Be my guest.", kicker: "Prove it." });
  }
  if (streak >= 3) lines.push({ main: `${streak} nights in a row. You can't stop what you can't keep up with.`, kicker: "The streak lives on." });
  return lines.slice(0, 4);
}
