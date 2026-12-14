"use client";
import { useEffect, useState } from "react";
import { Bug, Plate } from "@/components/Chrome";
import { ResultsBoard, useResults } from "@/components/challenge";
import { safeGet, track } from "@/components/client";
import WordleGame from "@/app/wordle/WordleGame";

/** The challenge's front door: who sent it and their trash talk, then the game. The creator gets their board. */
export default function ChallengeRoom(p: { code: string; day: string; number: number; from: string; taunt: string; played: number; solved: number; best: number }) {
  const [state, setState] = useState<"loading" | "intro" | "play">("loading");
  const [data] = useResults(p.code, state === "intro");
  useEffect(() => {
    // anyone who already started (or finished) goes straight to the game
    setState(safeGet(`push:challenge:${p.code}`) ? "play" : "intro");
    track("challenge:view");
  }, [p.code]);

  if (state === "loading") return <Bug live={false} />;
  if (state === "play") return <WordleGame day={p.day} number={p.number} challenge={{ code: p.code, from: p.from }} />;
  const mine = data?.mine;
  return (
    <>
      <Bug live={false}>
        <Plate tone="gold">Challenge</Plate>
      </Bug>
      <main className="wrap">
        <p className="muted caps">A Wrestling Wordle challenge from</p>
        <h1 className="chrome">{p.from}</h1>
        <p className="ch-taunt">&ldquo;{p.taunt}&rdquo;</p>
        <p className="muted">
          {p.played ? `${p.played} played · ${p.solved} solved${p.best ? ` · best ${p.best}/8` : ""}` : "Be the first to take it on."}
        </p>
        {mine ? (
          <>
            <p className="muted">This is your challenge. The answer: <b>{data?.answer}</b>.</p>
            {data && <ResultsBoard data={data} />}
          </>
        ) : (
          <>
            <button className="cta gold full" onClick={() => setState("play")}>
              <span>Accept the challenge</span>
            </button>
            <p className="muted small">Same clues as the nightly Wordle. Eight guesses. No sign-in.</p>
          </>
        )}
      </main>
    </>
  );
}
