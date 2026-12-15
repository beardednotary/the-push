"use client";
// Replays of past cards ("the vault"): the entry points on answer pages and /archive, the
// sign-in pitch for signed-out players, and the push back to tonight's card after a replay.
// The last two nights are free for everyone; older cards need an account. Reading answers never does.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Plate } from "./Chrome";
import { CARD, finishedTonight, safeGet, track, untilNextCard } from "./client";
import { useMe } from "./account";
import { signInHref } from "@/lib/redirect";
import { FREE_REPLAYS, freeReplay } from "@/lib/day";

type Game = "wordle" | "ring";
const TITLE: Record<Game, string> = { wordle: "Wrestling Wordle", ring: "Immaculate Ring" };

/** A replay of a past card: tonight's day and number (for the push back), and the first replayable number. */
export interface Replay {
  today: string;
  tonight: number;
  first: number;
}

export const replayPath = (game: Game, n: number) => `/${game}/replay/${n}`;
export const replayKey = (game: Game, n: number) => `push:replay:${game}:${n}`;

/** Signed out while sign-in is set up. */
function useSignedOut(): boolean {
  const me = useMe();
  return Boolean(me?.enabled && !me.user);
}

/** Locked while signed out, unless it's one of the last two nights (free for everyone): the link goes to sign-in first. */
function useLocked(n?: number): boolean {
  const out = useSignedOut();
  return out && !(n !== undefined && freeReplay(n));
}

/** A replay link, or the sign-in page (coming back to the replay) while signed out. */
function ReplayLink({ game, n, className, children }: { game: Game; n: number; className?: string; children: React.ReactNode }) {
  const locked = useLocked(n);
  const path = replayPath(game, n);
  return (
    <Link className={className} href={locked ? signInHref(path) : path} onClick={locked ? () => track("archive:signin_tap") : undefined} rel="nofollow">
      {children}
    </Link>
  );
}

/** Top of a past answer page: play it blind before reading on. */
export function PlayThisOne({ game, n }: { game: Game; n: number }) {
  const locked = useLocked(n);
  const freeNow = useSignedOut() && !locked;
  return (
    <div className="reel">
      {locked && <span className="member">🔒 Members&apos; perk</span>}
      <b>Haven&apos;t played No. {n}?</b>
      <p>
        {locked
          ? "The vault is for signed-in fans. Sign in free and play it blind: answers stay hidden until you finish."
          : freeNow
            ? "Free to play for two nights, then it goes in the vault. Answers stay hidden until you finish. Doesn't touch your streak."
            : "Play it blind before you scroll. Answers stay hidden until you finish. Doesn't touch your streak."}
      </p>
      <ReplayLink game={game} n={n} className="cta gold">
        <span>▶ Play this one</span>
      </ReplayLink>
    </div>
  );
}

/** A replay page opened while signed out. */
export function VaultPitch({ game, n }: { game: Game; n: number }) {
  return (
    <>
      <div className="headline" style={{ marginTop: 40 }}>
        <Plate tone="gold">🔒 The vault</Plate>
        <h1 className="chrome" style={{ fontSize: "clamp(48px, 12vw, 76px)", marginTop: 14 }}>
          The vault is for signed-in fans.
        </h1>
      </div>
      <p className="muted">
        Every past Wordle and Ring, ready to play. Sign in free with Google, Discord or email and {TITLE[game]} No. {n} is
        waiting when you get back.
      </p>
      <ul className="perks">
        <li>Every past card, answers hidden till you finish</li>
        <li>Your scores and ring name on every device</li>
        <li>Start a friend league</li>
      </ul>
      <Link className="cta gold full" href={signInHref(replayPath(game, n))} onClick={() => track("archive:signin_tap")}>
        <span>Sign in to play No. {n}</span>
      </Link>
      <Link className="cta ghost full" style={{ marginTop: 12 }} href={`/${game}/answers/${n}`}>
        <span>See the No. {n} {game === "wordle" ? "answer" : "answers"} instead</span>
      </Link>
    </>
  );
}

interface WordleSave {
  rows: { id: number }[];
  answer: { id: number } | null;
}
interface RingSave {
  cells: unknown[];
  guesses: number;
  done: boolean;
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(safeGet(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/** This device's finished score for a card, replayed or played live that night ("4/8", "X/8", "7/9"), or null. */
export function deviceResult(game: Game, n: number, day: string): string | null {
  for (const key of [replayKey(game, n), `push:${game}:${day}`]) {
    if (game === "wordle") {
      const s = read<WordleSave>(key);
      if (!s?.answer) continue;
      return s.rows[s.rows.length - 1]?.id === s.answer.id ? `${s.rows.length}/8` : "X/8";
    }
    const s = read<RingSave>(key);
    if (!s?.cells) continue;
    const filled = s.cells.filter(Boolean).length;
    if (s.done || s.guesses <= 0 || filled === 9) return `${filled}/9`;
  }
  return null;
}

/** One archive row's play chip: ▶ Play, 🔒 Play while signed out, or this device's ✓ score. */
export function PlayChip({ game, n, day }: { game: Game; n: number; day: string }) {
  const locked = useLocked(n);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => setDone(deviceResult(game, n, day)), [game, n, day]);
  if (done) {
    return (
      <Link className="chip done" href={replayPath(game, n)} rel="nofollow" aria-label={`${TITLE[game]} No. ${n}: ${done}`}>
        <span>✓ {done}</span>
      </Link>
    );
  }
  return (
    <ReplayLink game={game} n={n} className={`chip${locked ? " lock" : ""}`}>
      <span aria-label={`Play ${TITLE[game]} No. ${n}`}>{locked ? "🔒 Play" : "▶ Play"}</span>
    </ReplayLink>
  );
}

/** /archive: roll the tape on a random past card this device hasn't finished. */
export function PlayTheArchive({ cards }: { cards: { n: number; day: string; wordle: boolean }[] }) {
  const locked = useLocked();
  const [pick, setPick] = useState<Record<Game, number | null>>({ wordle: null, ring: null });
  useEffect(() => {
    const choose = (game: Game) => {
      // signed out: only the free nights roll
      const playable = cards.filter((c) => (game === "ring" || c.wordle) && (!locked || freeReplay(c.n)));
      const open = playable.filter((c) => !deviceResult(game, c.n, c.day));
      const pool = open.length ? open : playable;
      return pool.length ? pool[Math.floor(Math.random() * pool.length)].n : null;
    };
    setPick({ wordle: choose("wordle"), ring: choose("ring") });
  }, [cards, locked]);
  const rings = cards.length;
  const wordles = cards.filter((c) => c.wordle).length;
  if (!rings) return null;
  return (
    <div className="reel">
      <b>Play the archive</b>
      <p>
        {rings} past Rings and {wordles} Wordles. Pick a night or roll the tape. Just for fun: no belts, no streaks.
      </p>
      {locked && (
        <p className="locked">
          The last {FREE_REPLAYS} nights are free. 🔒 Older cards are for signed-in fans ·{" "}
          <Link href={signInHref("/archive")} onClick={() => track("archive:signin_tap")}>
            Sign in free
          </Link>
        </p>
      )}
      <div className="reel-btns">
        {pick.wordle !== null && (
          <ReplayLink game="wordle" n={pick.wordle} className="cta gold">
            <span>▶ Random Wordle</span>
          </ReplayLink>
        )}
        {pick.ring !== null && (
          <ReplayLink game="ring" n={pick.ring} className="cta ghost">
            <span>▶ Random Ring</span>
          </ReplayLink>
        )}
      </div>
    </div>
  );
}

/** After a replay: tonight's card is the one that counts. The same game first, then whatever's left. */
export function TonightCard({ game, day, number }: { game: Game; day: string; number: number }) {
  const order = [CARD.find((g) => g.id === game)!, ...CARD.filter((g) => g.id !== game)];
  const [next, setNext] = useState<(typeof CARD)[number] | null | undefined>(undefined);
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    const open = order.find((g) => !finishedTonight(g.id, day)) ?? null;
    setNext(open);
    if (open) return;
    setLeft(untilNextCard());
    const t = setInterval(() => setLeft(untilNextCard()), 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, day]);

  if (next === null) {
    return (
      <div className="upnext">
        <Plate tone="gold">Tonight&apos;s card is done</Plate>
        <h2 className="chrome">Next card in {left ?? "…"}</h2>
        <p>That one&apos;s in the books, and so is tonight. A new Wordle, Daily Five and Ring drop at midnight Eastern.</p>
        <Link className="cta ghost" href="/archive">
          <span>Back to the vault</span>
        </Link>
      </div>
    );
  }
  const g = next ?? order[0];
  return (
    <div className="upnext">
      <Plate tone="red">
        <i className="dot" aria-hidden /> Live now · No. {number}
      </Plate>
      <h2 className="chrome">Tonight&apos;s {g.id === "wordle" ? "Wordle" : g.id === "ring" ? "Ring" : "Daily Five"}</h2>
      <p>That one&apos;s in the books. Tonight&apos;s {g.title} counts for your streak and the belts.</p>
      <Link className="cta full" href={`/${g.id}`}>
        <span>Ring the bell</span>
      </Link>
    </div>
  );
}

/** Under a finished replay: neighbours and the answer page. */
export function ReplayNav({ game, n, first, last }: { game: Game; n: number; first: number; last: number }) {
  return (
    <nav className="daynav" aria-label="Other past cards">
      {n > first ? <Link href={replayPath(game, n - 1)} rel="nofollow">◀ No. {n - 1}</Link> : <span />}
      <Link href={`/${game}/answers/${n}`}>No. {n} {game === "wordle" ? "answer" : "answers"}</Link>
      {n < last ? <Link href={replayPath(game, n + 1)} rel="nofollow">No. {n + 1} ▶</Link> : <span />}
    </nav>
  );
}
