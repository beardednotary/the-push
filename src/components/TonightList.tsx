"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Plate } from "./Chrome";
import { finishedTonight, untilNextCard } from "./client";

// Tonight's card on the homepage as a checklist: one row a game, a tick for what this device has
// finished, and one gold button for the next game still open. Before the browser has checked
// (first paint), every game shows as open and the first one is next.
const GAMES = [
  { id: "wordle", slot: "Opening contest", title: "Wrestling Wordle", body: "Guess the wrestler in eight", time: null },
  { id: "five", slot: "Mid-card", title: "Daily Five", body: "Five questions, fifteen seconds each", time: "2:00" },
  { id: "ring", slot: "Main event", title: "Immaculate Ring", body: "Nine squares, nine guesses", time: "5:00" },
  { id: "gauntlet", slot: "Bonus match", title: "The Gauntlet", body: "Name them all, one wrong name ends it", time: "3:00" },
] as const;

export function TonightList({ day }: { day: string }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    setDone(Object.fromEntries(GAMES.map((g) => [g.id, finishedTonight(g.id, day)])));
    setLeft(untilNextCard());
  }, [day]);
  const next = GAMES.find((g) => !done[g.id]);
  const count = GAMES.filter((g) => done[g.id]).length;
  return (
    <section className="tonight">
      <div className="section-head">
        <Plate tone="gold">Tonight&apos;s card</Plate>
        <Plate tone="dark">
          {count} of {GAMES.length} played
        </Plate>
      </div>
      <ol className="tonight-list">
        {GAMES.map((g) => (
          <li key={g.id} className={done[g.id] ? "done" : next?.id === g.id ? "next" : ""}>
            <Link href={`/${g.id}`}>
              <span className="tick" aria-label={done[g.id] ? "Played" : "Not played yet"}>
                {done[g.id] ? "✓" : ""}
              </span>
              <span className="what">
                <small>{g.slot}</small>
                <b>{g.title}</b>
                <span>{g.body}</span>
              </span>
              <span className="time">{done[g.id] ? "Done" : g.time ?? ""}</span>
            </Link>
          </li>
        ))}
      </ol>
      {next ? (
        <Link className="cta gold full" href={`/${next.id}`}>
          <span>{count === 0 ? `Ring the bell: ${next.title}` : `Next up: ${next.title}`}</span>
        </Link>
      ) : (
        <p className="tonight-done">That&apos;s the whole card. The next one drops in {left ?? "…"}.</p>
      )}
    </section>
  );
}
