import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { gameLd } from "@/lib/schema";
import { Bug, Plate } from "@/components/Chrome";
import { CreateChallenge } from "@/components/challenge";
import { TAUNTS } from "@/lib/challenge";
import { pageMeta } from "@/lib/meta";

export const metadata: Metadata = pageMeta(
  "/challenge/new",
  "Make your own Wrestling Wordle · The Push",
  "Pick a mystery wrestler, post the link in your group, and see who can name them in eight guesses.",
);

export default function NewChallengePage() {
  return (
    <>
      <JsonLd data={gameLd("/challenge/new", "Make your own Wrestling Wordle", "Pick a mystery wrestler and send the link: friends get eight guesses to name them.")} />
      <Bug live={false}>
        <Plate tone="red">Book a match</Plate>
      </Bug>
      <main className="wrap">
        <h1 className="chrome">Make your own Wordle</h1>
        <p className="muted">Pick the mystery wrestler. Your friends get eight guesses and the same clues as the nightly Wordle. You see who solved it and how fast.</p>
        <CreateChallenge taunts={TAUNTS} />
      </main>
    </>
  );
}
