"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Plate } from "./Chrome";
import { CardShare, finishedTonight, playerId, untilNextCard } from "./client";

// Tonight's card on the homepage as a checklist: one row a game, a tick for what this device has
// finished, and one gold button for the next game still open. Before the browser has checked
// (first paint), every game shows as open and the first one is next.
const GAMES = [
  { id: "wordle", slot: "Opening contest", title: "Wrestling Wordle", body: "Guess the wrestler in eight", time: null },
  { id: "five", slot: "Mid-card", title: "Daily Five", body: "Five questions, fifteen seconds each", time: "2:00" },
  { id: "ring", slot: "Main event", title: "Immaculate Ring", body: "Nine squares, nine guesses", time: "5:00" },
] as const;

export function TonightList({ day }: { day: string }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    // the live streak (0 once a night is missed), for returning players
    fetch(`/api/player?id=${playerId()}`)
      .then((r) => r.json())
      .then((d) => {
        setStreak(Number(d.career?.streak ?? 0));
        setSaving(!!d.career?.saving);
      })
      .catch(() => {});
  }, []);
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
        {streak >= 2 && <Plate tone="red">{streak}-night streak</Plate>}
      </div>
      {streak >= 2 && count === 0 && (
        <p className="tonight-streak">
          {saving
            ? "You missed last night, and your streak saver is holding it. Play any game tonight to keep it."
            : "Play any game tonight to keep your streak alive."}
        </p>
      )}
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
        <>
          <p className="tonight-done">That&apos;s the whole card. The next one drops in {left ?? "…"}.</p>
          <CardShare day={day} />
        </>
      )}
    </section>
  );
}
