"use client";
import { useEffect, useRef, useState } from "react";
import { CardMark, CrowdRank, Leaderboard, NextMatch, ShareButton, crowdLine, playerId, track, useSaved } from "@/components/client";
import { ChallengeResults, MakeYourOwn } from "@/components/challenge";
import { Bug, Plate } from "@/components/Chrome";
import { Poll } from "@/components/Poll";
import { RemindMe } from "@/components/RemindMe";
import { YourRecord } from "@/components/record";
import { FinishMoment } from "@/components/FinishMoment";
import { TonightCurve } from "@/components/TonightCurve";
import type { Curve } from "@/lib/tonight";
import { ReplayNav, TonightCard, replayKey, type Replay } from "@/components/Vault";
import { HIT_EMOJI, sharePath, wordleCode, type Hit as ShareHit } from "@/lib/share";
import type { Row } from "@/lib/wordle";
import { ClueHeads, ClueRow, GUESSES, boardLabel, rowHits } from "./Clues";

interface Saved {
  rows: Row[];
  answer: Row | null;
  tapped?: boolean; // gave up before running out of guesses
}
interface Found {
  id: number;
  name: string;
  aka?: string;
}

const START: Saved = { rows: [], answer: null };

/** A player-made challenge: same game, their pick, its own results board. */
export interface ChallengeGame {
  code: string;
  from: string; // the creator's ring name
}

export default function WordleGame({
  day,
  number,
  replay,
  challenge,
  starters,
  example,
}: {
  day: string;
  number: number;
  replay?: Replay;
  challenge?: ChallengeGame;
  starters?: Found[]; // tonight's one-tap first guesses (live game only)
  example?: Row | null; // a sample row for "how it works"
}) {
  // replays and challenges save apart from the live game and post to their own endpoints
  const key = challenge ? `push:challenge:${challenge.code}` : replay ? replayKey("wordle", number) : `push:wordle:${day}`;
  const [saved, save, loaded] = useSaved<Saved>(key, START);
  const api = challenge ? `/api/challenge/${challenge.code}/guess` : replay ? "/api/wordle/replay" : "/api/wordle/guess";
  const start = challenge ? "challenge:start" : replay ? "wordle:replay_start" : "wordle:start";
  const finish = challenge ? "challenge:finish" : replay ? "wordle:replay_finish" : "wordle:finish";
  const live = !replay && !challenge;
  const fresh = loaded && !saved.rows.length && !saved.answer;
  // a visitor who hasn't guessed yet: counted so /stats can show views against starts
  useEffect(() => {
    if (live && fresh) track("wordle:view");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  if (!loaded) return <Bug live={live} />;
  const over = !!saved.answer;
  const left = GUESSES - saved.rows.length;

  async function guess(hit: Found): Promise<string | null> {
    const guesses = [...saved.rows.map((r) => r.id), hit.id];
    const r = await fetch(api, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guesses, n: replay ? number : undefined, playerId: challenge ? playerId() : undefined }),
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!r?.row) return "That didn't go through. Try again.";
    if (!saved.rows.length) track(start);
    if (r.answer) track(finish);
    save({ rows: [...saved.rows, r.row], answer: r.answer ?? null });
    return null;
  }

  async function tapOut() {
    const r = await fetch(api, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guesses: saved.rows.map((r) => r.id), tapOut: true, n: replay ? number : undefined, playerId: challenge ? playerId() : undefined }),
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!r?.answer) return;
    track(finish);
    save({ ...saved, answer: r.answer, tapped: true });
  }

  return (
    <>
      <Bug live={live}>
        {challenge ? (
          <Plate tone="gold">Challenge</Plate>
        ) : replay ? (
          <Plate tone="tape">◀◀ Replay · No. {number}</Plate>
        ) : (
          <Plate tone="dark">Wordle · No. {number}</Plate>
        )}
      </Bug>
      <main className="wrap">
        <div className="wd-top">
          <div>
            <h1 className="chrome">{challenge ? `${challenge.from}'s Wordle` : "Wrestling Wordle"}</h1>
            {replay && <p className="aired">Aired {aired(day)}</p>}
          </div>
          {!over && (
            <div className="corner">
              <span className="num">{left}</span>
              <span className="caps">guesses</span>
            </div>
          )}
        </div>
        {live && fresh && <p className="wd-lead">Who&apos;s tonight&apos;s mystery wrestler?</p>}
        {!over && <Search used={saved.rows.map((r) => r.id)} onGuess={guess} />}
        {fresh && starters && starters.length > 0 && <Starters starters={starters} onGuess={guess} />}
        <div className="wd-board" aria-live="polite">
          {saved.rows.length > 0 && <ClueHeads />}
          {saved.rows.map((r, i) => (
            <ClueRow key={r.id} row={r} n={i + 1} />
          ))}
        </div>
        {fresh && example && (
          <div className="wd-example">
            <p className="wd-example-lead">Each guess shows how close you are. Example: the answer is Chris Jericho, and you guess John Cena.</p>
            <div className="wd-board">
              <ClueHeads />
              <ClueRow row={example} label="Example" />
            </div>
            <p className="wd-key">
              <b className="g">Green</b> match · <b className="y">Gold</b> close · <b>▲▼</b> answer is later, earlier, more or fewer
            </p>
          </div>
        )}
        {!over && (
          <details className="wd-how">
            <summary>How it works</summary>
          <ul className="rules">
            <li><b>Name the mystery wrestler</b> in eight guesses. {challenge ? `${challenge.from} picked this one.` : "A new one every night."}</li>
            <li><b>Green</b> is a match. <b>Gold</b> is close: some of the same promotions, or some of the same big wins.</li>
            <li><b>▲ Later / ▼ Earlier</b> on Era: the answer started in a later or earlier decade. <b>▲ More / ▼ Fewer</b> on World titles: the answer has more or fewer.</li>
            <li><b>Promotions</b> light up green where the answer worked too. <b>RR</b> won the Royal Rumble, <b>WM</b> main-evented WrestleMania, <b>AEW</b> main-evented an AEW pay-per-view.</li>
            <li><b>World titles</b> counts WWE, World Heavyweight, Universal, WCW, ECW and AEW world titles held. For women: the WWE Women's (either era), Divas, Women's World and AEW Women's World titles.</li>
          </ul>
          </details>
        )}
        {!over && challenge && <p className="replay-note">A fan-made challenge: just for fun. Doesn&apos;t count toward streaks, belts or leaderboards.</p>}
        {!over && replay && <p className="replay-note">Replay: just for fun. Doesn&apos;t count toward streaks, belts or leaderboards.</p>}
        {!over && saved.rows.length > 0 && (
          <button className="cta ghost full" onClick={tapOut}>
            <span>Tap out</span>
          </button>
        )}
        {over && replay && <ReplayResults number={number} rows={saved.rows} answer={saved.answer!} tapped={!!saved.tapped} replay={replay} />}
        {over && challenge && <ChallengeResults challenge={challenge} rows={saved.rows} answer={saved.answer!} tapped={!!saved.tapped} />}
        {over && live && <Results day={day} number={number} rows={saved.rows} answer={saved.answer!} tapped={!!saved.tapped} />}
      </main>
    </>
  );
}

/** One-tap first guesses, for a visitor staring at an empty search box. */
function Starters({ starters, onGuess }: { starters: Found[]; onGuess: (hit: Found) => Promise<string | null> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="wd-starters">
      <p className="caps">Not sure? Start with a star</p>
      <div className="wd-chips">
        {starters.map((s) => (
          <button
            key={s.id}
            className="wd-chip"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              track("wordle:starter");
              const e = await onGuess(s);
              setBusy(false);
              if (e) setErr(e);
            }}
          >
            {s.name}
          </button>
        ))}
      </div>
      {err && <div className="miss">{err}</div>}
    </div>
  );
}

function Search({ used, onGuess }: { used: number[]; onGuess: (hit: Found) => Promise<string | null> }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Found[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => {
      fetch(`/api/ring/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then(setHits)
        .catch(() => {});
    }, 140);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="wd-search">
      <input
        ref={input}
        className="search"
        placeholder="Search any wrestler"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setErr("");
        }}
      />
      {err && <div className="miss">{err}</div>}
      {hits.length > 0 && (
        <ul className="results">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                disabled={busy || used.includes(h.id)}
                onClick={async () => {
                  setBusy(true);
                  const e = await onGuess(h);
                  setBusy(false);
                  if (e) return setErr(e);
                  setQ("");
                  setHits([]);
                  input.current?.focus();
                }}
              >
                {h.name}
                {h.aka && <small>aka {h.aka}</small>}
                {used.includes(h.id) && <small>already guessed</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Results({ day, number, rows, answer, tapped }: { day: string; number: number; rows: Row[]; answer: Row; tapped: boolean }) {
  const [curve, setCurve] = useState<Curve | null>(null);
  const solvedIn = rows[rows.length - 1]?.id === answer.id ? rows.length : 0;
  const hits = rows.map((r) => rowHits(r).map((h) => h.toUpperCase() as ShareHit));
  const score = solvedIn ? `${solvedIn}/${GUESSES}` : `X/${GUESSES}`;
  const missed = tapped ? "Tapped out" : "Out of guesses";
  const share = `THE PUSH · Wrestling Wordle No. ${number}\n${hits.map((r) => r.map((h) => HIT_EMOJI[h]).join("")).join("\n")}\n${score}${crowdLine(curve)}`;
  const shareProps = {
    game: "wordle" as const,
    text: share,
    path: sharePath("wordle", number, wordleCode(solvedIn, hits)),
    teaser: "Sends your clue grid (no names, no spoilers) and a link to tonight's Wrestling Wordle.",
    dare: solvedIn ? "Can you get it in fewer?" : "Can you name them?",
  };
  return (
    <section>
      <div className="final">
        <Plate tone="gold">Wrestling Wordle · Final</Plate>
        <div className="num score">{score}</div>
        <div className="sub">{solvedIn ? `Got it in ${solvedIn}` : missed} · It was {answer.name}</div>
        <CrowdRank curve={curve} />
      </div>
      {!solvedIn && (
        <div className="wd-board wd-answer">
          <ClueHeads />
          <ClueRow row={answer} label="The answer" />
        </div>
      )}
      <CardMark game="wordle" day={day} line={`Wrestling Wordle: ${score}`} />
      <NextMatch day={day} from="wordle" />
      <ShareButton {...shareProps} />
      <RemindMe />
      <FinishMoment
        storageKey={`push:moment:wordle:${day}`}
        card={{ game: "wordle", day }}
        label={`Wrestling Wordle · No. ${number}`}
        score={solvedIn}
        of={GUESSES}
        sub={solvedIn ? `It was ${answer.name}` : `${missed} · It was ${answer.name}`}
        share={shareProps}
        crowd={curve}
      />
      <TonightCurve game="wordle" payload={{ guesses: rows.map((r) => r.id), tapOut: tapped }} onCurve={setCurve} />
      <MakeYourOwn label="Pick a wrestler for your friends" />
      <p className="muted small" style={{ textAlign: "center", margin: "8px 0 0" }}>
        Choose any mystery wrestler and send the link. You see who gets it, and in how many.
      </p>
      <div className="stack">
        <Leaderboard game="wordle" day={day} payload={{ guesses: rows.map((r) => r.id), tapOut: tapped }} format={boardLabel} />
      </div>
      <YourRecord />
      <Poll />
    </section>
  );
}

const aired = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** A finished replay: the score, the answer, and straight back to tonight's card. No boards, no belts, no share. */
function ReplayResults({ number, rows, answer, tapped, replay }: { number: number; rows: Row[]; answer: Row; tapped: boolean; replay: Replay }) {
  const solvedIn = rows[rows.length - 1]?.id === answer.id ? rows.length : 0;
  return (
    <section>
      <div className="final">
        <Plate tone="gold">Replay · Final</Plate>
        <div className="num score">{solvedIn ? `${solvedIn}/${GUESSES}` : `X/${GUESSES}`}</div>
        <div className="sub">
          {solvedIn ? `Got it in ${solvedIn}` : tapped ? "Tapped out" : "Out of guesses"} · It was {answer.name}
        </div>
      </div>
      {!solvedIn && (
        <div className="wd-board wd-answer">
          <ClueHeads />
          <ClueRow row={answer} label="The answer" />
        </div>
      )}
      <TonightCard game="wordle" day={replay.today} number={replay.tonight} />
      <ReplayNav game="wordle" n={number} first={replay.first} last={replay.tonight - 1} />
    </section>
  );
}
