"use client";
// Custom Wordle challenges: the "Make your own" link, the creator's screen and a finished game's results.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Plate } from "./Chrome";
import { playerId, safeGet, safeSet, shareUrl, track } from "./client";
import { HIT_EMOJI, type Hit as ShareHit } from "@/lib/share";
import type { Row } from "@/lib/wordle";
import { ClueHeads, ClueRow, GUESSES, rowHits } from "@/app/wordle/Clues";

export function MakeYourOwn({ label = "Make your own Wordle" }: { label?: string }) {
  return (
    <Link className="cta ghost full" style={{ marginTop: 10 }} href="/challenge/new" onClick={() => track("challenge:make_tap")}>
      <span>{label}</span>
    </Link>
  );
}

interface Standing {
  name: string;
  solvedIn: number;
  you: boolean;
}
export interface ResultsData {
  played: number;
  solved: number;
  avg: number | null;
  board: Standing[];
  you: Standing | null;
  mine: boolean;
  answer?: string;
}

const scoreLabel = (n: number) => (n ? `${n}/${GUESSES}` : `X/${GUESSES}`);

/** Played, solved, average and the top ten. */
export function ResultsBoard({ data }: { data: ResultsData }) {
  return (
    <section className="ch-results">
      <div className="ch-stats">
        <div>
          <b>{data.played}</b>played
        </div>
        <div>
          <b>{data.played ? `${Math.round((data.solved / data.played) * 100)}%` : "—"}</b>solved
        </div>
        <div>
          <b>{data.avg ?? "—"}</b>avg guesses
        </div>
      </div>
      {data.board.length === 0 ? (
        <p className="muted">Nobody has played it yet.</p>
      ) : (
        <ol className="standings">
          {data.board.map((r, i) => (
            <li key={i} className={r.you ? "me" : ""}>
              <span className="rk">{i + 1}</span>
              <span className="nm">{r.you ? `${r.name} (you)` : r.name}</span>
              <span className="sc">{scoreLabel(r.solvedIn)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function useResults(code: string, ready = true): [ResultsData | null, () => void] {
  const [data, setData] = useState<ResultsData | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!ready) return;
    fetch(`/api/challenge/${code}?me=${playerId()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => {});
  }, [code, ready, tick]);
  return [data, () => setTick((t) => t + 1)];
}

async function shareOrCopy(text: string, url: string): Promise<"shared" | "copied" | null> {
  if (navigator.share) {
    try {
      await navigator.share({ text, url });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return null;
    }
  }
  await navigator.clipboard.writeText(`${text}\n${url}`);
  return "copied";
}

/** A finished challenge: the score, the answer, a share back to the group and the board. */
export function ChallengeResults({ challenge, rows, answer, tapped }: { challenge: { code: string; from: string }; rows: Row[]; answer: Row; tapped: boolean }) {
  const solvedIn = rows[rows.length - 1]?.id === answer.id ? rows.length : 0;
  const [data, refresh] = useResults(challenge.code);
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState("");
  const [named, setNamed] = useState(true);
  useEffect(() => {
    const n = safeGet("push:name") ?? "";
    setName(n);
  }, []);
  // a "Challenger #N" on the board can put their ring name on it
  useEffect(() => {
    if (data?.you) setNamed(!data.you.name.startsWith("Challenger #"));
  }, [data]);

  async function share() {
    track("challenge:share_tap");
    const grid = rows.map((r) => rowHits(r).map((h) => HIT_EMOJI[h.toUpperCase() as ShareHit]).join("")).join("\n");
    const text = `THE PUSH · ${challenge.from}'s Wordle challenge\n${grid}\n${scoreLabel(solvedIn)}\n${solvedIn ? "Can you beat it?" : "Can you name them?"}`;
    const done = await shareOrCopy(text, shareUrl(`/challenge/${challenge.code}`, "challenge"));
    if (!done) return;
    track("challenge:share");
    if (done === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  }

  async function postName(e: React.FormEvent) {
    e.preventDefault();
    safeSet("push:name", name);
    await fetch(`/api/challenge/${challenge.code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId: playerId(), name }),
    }).catch(() => {});
    refresh();
  }

  return (
    <section>
      <div className="final">
        <Plate tone="gold">Challenge · Final</Plate>
        <div className="num score">{scoreLabel(solvedIn)}</div>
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
      <div className="challenge">
        <button className="cta gold full" onClick={share}>
          <span>{copied ? "Copied. Paste it anywhere" : "Share my result"}</span>
        </button>
        <p className="muted small">Sends your clue grid (no names, no spoilers) and the challenge link.</p>
      </div>
      <div className="section-head">
        <Plate tone="gold">Results</Plate>
        <Plate tone="dark">{challenge.from}&apos;s challenge</Plate>
      </div>
      {data && !named && data.you && (
        <form onSubmit={postName} className="post">
          <input className="field" placeholder="Your ring name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} required />
          <button className="cta ghost">
            <span>Add my name</span>
          </button>
        </form>
      )}
      {data && <ResultsBoard data={data} />}
      <MakeYourOwn label="Make your own" />
      <Link className="cta ghost full" style={{ marginTop: 10 }} href="/wordle">
        <span>Play tonight&apos;s Wordle</span>
      </Link>
    </section>
  );
}

interface Found {
  id: number;
  name: string;
  aka?: string;
}
interface Mine {
  code: string;
  name: string;
  day: string;
  played: number;
  solved: number;
}

/** Pick the wrestler, pick the trash talk, get the link. */
export function CreateChallenge({ taunts }: { taunts: readonly string[] }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Found[]>([]);
  const [pick, setPick] = useState<Found | null>(null);
  const [taunt, setTaunt] = useState(0);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ code: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [mine, setMine] = useState<Mine[] | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(safeGet("push:name") ?? "");
    fetch(`/api/challenge?id=${playerId()}`)
      .then((r) => r.json())
      .then(setMine)
      .catch(() => {});
  }, [made]);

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

  async function create() {
    if (!pick) return setErr("Pick a wrestler first.");
    setBusy(true);
    setErr("");
    if (name.trim()) safeSet("push:name", name.trim());
    const r = await fetch("/api/challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: playerId(), w: pick.id, taunt, name }),
    })
      .then((r) => r.json())
      .catch(() => ({ error: "That didn't go through. Try again." }));
    setBusy(false);
    if (r.error || !r.code) return setErr(r.error ?? "That didn't go through. Try again.");
    setMade({ code: r.code, name: pick.name });
  }

  async function share() {
    if (!made) return;
    track("challenge:post_tap");
    const done = await shareOrCopy(`${taunts[taunt]} 🕵️ Guess my mystery wrestler on The Push.`, `${location.origin}/challenge/${made.code}`);
    if (done) track("challenge:post");
    if (done === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  }

  if (made) {
    return (
      <section>
        <div className="final">
          <Plate tone="gold">Match booked</Plate>
          <div className="sub">Your mystery wrestler: {made.name}</div>
        </div>
        <p className="ch-taunt">&ldquo;{taunts[taunt]}&rdquo;</p>
        <div className="challenge">
          <button className="cta gold full" onClick={share}>
            <span>{copied ? "Copied. Paste it anywhere" : "Post the challenge"}</span>
          </button>
          <p className="muted small">Post it in a group or send it to a friend. No sign-in needed to play.</p>
        </div>
        <Link className="cta ghost full" style={{ marginTop: 10 }} href={`/challenge/${made.code}`}>
          <span>See the results page</span>
        </Link>
        <button
          className="cta ghost full"
          style={{ marginTop: 10 }}
          onClick={() => {
            setMade(null);
            setPick(null);
            setQ("");
          }}
        >
          <span>Make another</span>
        </button>
        <YourChallenges mine={mine} />
      </section>
    );
  }

  return (
    <section>
      <h2 className="ch-step">1. Pick the mystery wrestler</h2>
      {pick ? (
        <div className="ch-pick">
          <b>{pick.name}</b>
          <button className="linkish" onClick={() => setPick(null)}>
            Change
          </button>
        </div>
      ) : (
        <div className="wd-search">
          <input
            ref={input}
            className="search"
            placeholder="Search wrestlers"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setErr("");
            }}
          />
          {hits.length > 0 && (
            <ul className="results">
              {hits.map((h) => (
                <li key={h.id}>
                  <button
                    onClick={() => {
                      setPick(h);
                      setHits([]);
                      setErr("");
                    }}
                  >
                    {h.name}
                    {h.aka && <small>aka {h.aka}</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <h2 className="ch-step">2. Talk some trash</h2>
      <div className="ch-taunts" role="radiogroup">
        {taunts.map((t, i) => (
          <button key={i} role="radio" aria-checked={taunt === i} className={taunt === i ? "on" : ""} onClick={() => setTaunt(i)}>
            {t}
          </button>
        ))}
      </div>
      <h2 className="ch-step">3. Your ring name</h2>
      <input className="field full" placeholder="Your ring name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
      <p className="muted small">Shown on your challenge. Leave it blank to be &ldquo;The challenger&rdquo;.</p>
      {err && <div className="miss">{err}</div>}
      <button className="cta gold full" style={{ marginTop: 14 }} onClick={create} disabled={busy}>
        <span>{busy ? "Booking…" : "Make my link"}</span>
      </button>
      <YourChallenges mine={mine} />
    </section>
  );
}

function YourChallenges({ mine }: { mine: Mine[] | null }) {
  if (!mine?.length) return null;
  return (
    <section>
      <div className="section-head">
        <Plate tone="gold">Your challenges</Plate>
      </div>
      <ol className="standings">
        {mine.map((m, i) => (
          <li key={m.code}>
            <span className="rk">{i + 1}</span>
            <span className="nm">
              <Link href={`/challenge/${m.code}`}>{m.name}</Link>
            </span>
            <span className="sc">
              {m.played ? `${m.solved} of ${m.played} solved` : "No plays yet"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
