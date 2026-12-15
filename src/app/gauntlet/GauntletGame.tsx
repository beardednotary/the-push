"use client";
import { useEffect, useRef, useState } from "react";
import { Leaderboard, NextMatch, ShareButton, playerId, track, useSaved } from "@/components/client";
import { Bug, Plate } from "@/components/Chrome";
import { FinishMoment } from "@/components/FinishMoment";
import { TonightCurve } from "@/components/TonightCurve";
import { CLEAR_BONUS, ROUNDS, ROUND_SECONDS, type Round } from "@/lib/gauntletRules";

interface Pick {
  id: number;
  name: string;
  correct: boolean;
}
type End = "clear" | "wrong" | "time";
interface Saved {
  round: number; // the round being played, or ROUNDS when the night is over
  deadline: number | null; // when the current round's clock runs out (ms), null between rounds
  picks: Pick[][];
  ends: End[];
}
interface Found {
  id: number;
  name: string;
  aka?: string;
}

const START: Saved = { round: 0, deadline: null, picks: [], ends: [] };
const found = (picks: Pick[] = []) => picks.filter((p) => p.correct).length;

export default function GauntletGame({ day, number, rounds }: { day: string; number: number; rounds: Round[] }) {
  const [saved, save, loaded] = useSaved<Saved>(`push:gauntlet:${day}`, START);
  const [now, setNow] = useState(() => Date.now());
  const playing = saved.deadline !== null;
  const left = playing ? Math.max(0, Math.ceil((saved.deadline! - now) / 1000)) : ROUND_SECONDS;

  // the clock: tick while a round runs, and end it when time is up (a reload mid-round keeps the same deadline)
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [playing]);
  useEffect(() => {
    if (playing && left === 0) endRound("time", saved);
  });

  if (!loaded) return <Bug />;
  const over = saved.round >= ROUNDS;
  const r = rounds[saved.round];
  const mine = saved.picks[saved.round] ?? [];

  function endRound(end: End, s: Saved) {
    const ends = [...s.ends];
    ends[s.round] = end;
    const next = { ...s, deadline: null, ends, round: s.round + 1 };
    if (next.round >= ROUNDS) track("gauntlet:finish");
    save(next);
  }

  function startRound() {
    if (saved.round === 0) track("gauntlet:start");
    setNow(Date.now());
    const picks = [...saved.picks];
    picks[saved.round] = [];
    save({ ...saved, picks, deadline: Date.now() + ROUND_SECONDS * 1000 });
  }

  async function guess(hit: Found): Promise<string | null> {
    if (!playing || Date.now() > saved.deadline!) return "Time's up.";
    if (mine.some((p) => p.id === hit.id)) return null; // already named: no harm done
    const res = await fetch("/api/gauntlet/guess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ round: saved.round, wrestlerId: hit.id }),
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!res) return "That didn't go through. Try again.";
    const picks = [...saved.picks];
    picks[saved.round] = [...mine, { id: res.id, name: res.name, correct: res.correct }];
    const next = { ...saved, picks };
    if (!res.correct) endRound("wrong", next);
    else if (found(picks[saved.round]) === r.count) endRound("clear", next);
    else save(next);
    return null;
  }

  return (
    <>
      <Bug>
        <Plate tone="dark">Gauntlet · No. {number}</Plate>
        {playing && <Plate tone="clock">{`0:${String(left).padStart(2, "0")}`}</Plate>}
      </Bug>
      <main className="wrap">
        {!over && (
          <div className="wd-top">
            <div>
              <h1 className="chrome">The Gauntlet</h1>
              <p className="aired">Round {saved.round + 1} of {ROUNDS}</p>
            </div>
            {playing && (
              <div className="corner">
                <span className="num">
                  {found(mine)}/{r.count}
                </span>
                <span className="caps">named</span>
              </div>
            )}
          </div>
        )}
        {!over && !playing && (
          <>
            {saved.round > 0 && <RoundRecap rounds={rounds} saved={saved} />}
            <button className="cta gold full" onClick={startRound}>
              <span>{saved.round === 0 ? "Ring the bell" : `Start round ${saved.round + 1}`}</span>
            </button>
            {saved.round === 0 && (
              <ul className="rules">
                <li><b>Three rounds, sixty seconds each.</b> Each round is a category, like a belt or a faction.</li>
                <li><b>Name as many wrestlers as you can</b> who fit it. The clock starts when you tap.</li>
                <li><b>One wrong name ends the round.</b> Name them all to clear it for {CLEAR_BONUS} bonus points.</li>
                <li>One point a name. New categories every night.</li>
              </ul>
            )}
          </>
        )}
        {!over && playing && (
          <>
            <p className="gt-prompt">{r.prompt}</p>
            <Search used={mine.map((p) => p.id)} onGuess={guess} />
            {mine.length > 0 && (
              <ul className="gt-names" aria-live="polite">
                {mine.map((p) => (
                  <li key={p.id} className={p.correct ? "ok" : "no"}>
                    {p.name}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {over && <Results day={day} number={number} rounds={rounds} saved={saved} />}
      </main>
    </>
  );
}

/** Between rounds: how the last one went. */
function RoundRecap({ rounds, saved }: { rounds: Round[]; saved: Saved }) {
  const i = saved.round - 1;
  const picks = saved.picks[i] ?? [];
  const wrong = picks.find((p) => !p.correct);
  const end = saved.ends[i];
  return (
    <div className="gt-recap">
      <Plate tone={end === "clear" ? "gold" : "dark"}>
        Round {i + 1} · {found(picks)} of {rounds[i].count}
      </Plate>
      <p className="muted">{end === "clear" ? `Cleared it: +${CLEAR_BONUS} bonus.` : end === "wrong" ? `${wrong?.name ?? "That one"} didn't fit, so the round ended.` : "Time ran out."}</p>
    </div>
  );
}

function Search({ used, onGuess }: { used: number[]; onGuess: (hit: Found) => Promise<string | null> }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Found[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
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
        placeholder="Name a wrestler"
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
                {used.includes(h.id) && <small>already named</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Results({ day, number, rounds, saved }: { day: string; number: number; rounds: Round[]; saved: Saved }) {
  const [answers, setAnswers] = useState<{ prompt: string; names: { id: number; name: string }[] }[] | null>(null);
  const [recorded, setRecorded] = useState(false);
  const ids = rounds.map((_, i) => (saved.picks[i] ?? []).map((p) => p.id));
  const names = saved.picks.reduce((n, p) => n + found(p), 0);
  const cleared = saved.ends.filter((e) => e === "clear").length;
  const score = names + cleared * CLEAR_BONUS;
  const mark: Record<End, string> = { clear: "🏆", wrong: "❌", time: "⏱️" };
  const share = `THE PUSH · The Gauntlet No. ${number}\n${rounds.map((r, i) => `${mark[saved.ends[i] ?? "time"]} ${found(saved.picks[i])}/${r.count}`).join("\n")}\n${score} points`;
  const shareProps = {
    game: "gauntlet" as const,
    text: share,
    path: "/gauntlet",
    teaser: "Sends how many you named in each round (no names, no spoilers) and a link to tonight's Gauntlet.",
    dare: "How many can you name?",
    promo: false,
  };

  // the full answer lists open once tonight's score is locked in (the curve records it first)
  useEffect(() => {
    if (!recorded) return;
    fetch(`/api/gauntlet/answers?me=${playerId()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAnswers(d?.rounds ?? null))
      .catch(() => {});
  }, [recorded]);

  return (
    <section>
      <div className="final">
        <Plate tone="gold">The Gauntlet · No. {number} · Final</Plate>
        <div className="num score">{score}</div>
        <div className="sub">
          {names} named · {cleared} of {ROUNDS} rounds cleared
        </div>
      </div>
      <TonightCurve game="gauntlet" payload={{ rounds: ids }} onCurve={() => setRecorded(true)} />
      <ShareButton {...shareProps} />
      <FinishMoment storageKey={`push:moment:gauntlet:${day}`} label={`The Gauntlet · No. ${number}`} score={score} sub={`${names} named · ${cleared} of ${ROUNDS} cleared`} share={shareProps} />
      {rounds.map((r, i) => {
        const picks = saved.picks[i] ?? [];
        const got = new Set(picks.filter((p) => p.correct).map((p) => p.id));
        const wrong = picks.find((p) => !p.correct);
        const missed = answers?.[i]?.names.filter((n) => !got.has(n.id)) ?? [];
        return (
          <section key={r.id} className="gt-round">
            <div className="section-head">
              <Plate tone={saved.ends[i] === "clear" ? "gold" : "dark"}>Round {i + 1}</Plate>
              <Plate tone="dark">
                {got.size} of {r.count}
              </Plate>
            </div>
            <p className="gt-prompt small-prompt">{r.prompt}</p>
            <ul className="gt-names">
              {picks
                .filter((p) => p.correct)
                .map((p) => (
                  <li key={p.id} className="ok">
                    {p.name}
                  </li>
                ))}
              {wrong && <li className="no">{wrong.name}</li>}
              {missed.map((n) => (
                <li key={n.id} className="missed">
                  {n.name}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {answers && <p className="muted small">Green you named, red ended the round, grey you missed.</p>}
      <div className="stack">
        <Leaderboard game="gauntlet" day={day} payload={{ rounds: ids }} format={(s) => String(s)} />
      </div>
      <NextMatch day={day} from="gauntlet" />
    </section>
  );
}
