"use client";
// Shared client bits: who's playing, today's saved progress, sharing, leaderboard, cross-promo.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Plate } from "./Chrome";
import type { Region } from "@/lib/regions";
import { promoLines } from "@/lib/promo";
import { parseResult } from "@/lib/share";
import { signInHref } from "@/lib/redirect";

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

export function playerId(): string {
  let id = safeGet("push:player");
  if (!id) {
    id = crypto.randomUUID();
    safeSet("push:player", id);
  }
  return id;
}

export function useSaved<T>(key: string, initial: T): [T, (v: T) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const raw = safeGet(key);
    if (raw) {
      try {
        setValue(JSON.parse(raw));
      } catch {}
    }
    setLoaded(true);
  }, [key]);
  const save = (v: T) => {
    setValue(v);
    safeSet(key, JSON.stringify(v));
  };
  return [value, save, loaded];
}

/** Your own devices: visit any page with ?notrack once and they stop counting (?track undoes it). */
export function notTracked(): boolean {
  return safeGet("push:notrack") === "1";
}

/** Bump an anonymous daily counter (games started, finished, shared). Finishes also
 *  count toward the player's streak and rank, even on ?notrack devices. */
export function track(event: string) {
  if (event.endsWith(":finish")) {
    fetch("/api/player", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: playerId(), ref: safeGet("push:ref") }), keepalive: true })
      .then(() => window.dispatchEvent(new Event("push:career")))
      .catch(() => {});
  }
  if (notTracked()) return;
  window.gtag?.("event", event.replace(":", "_")); // ring:finish -> ring_finish, when Google Analytics is on
  const body = event.endsWith(":finish") ? { event, playerId: playerId() } : { event };
  fetch("/api/stat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
}

/** A shared link, tagged so /stats can count who arrives through shares, per game. */
export function shareUrl(path: string, medium: string, by?: string | null) {
  const q = new URLSearchParams({ ...(by ? { by } : {}), utm_source: "share", utm_medium: medium });
  return `${location.origin}${path}?${q}`;
}

/** Where share arrivals are counted: the game (or poll) that sent the link. */
export const SHARE_MEDIUMS = ["five", "ring", "ringjp", "wordle", "poll", "challenge"] as const;

/** The post-game challenge: sends the result plus a link whose preview is the player's score card,
 *  and on phones that can share images, the result as a 9:16 story image with the address on it. */
export function ShareButton({ text, path, game, teaser, dare, promo = true }: { text: string; path: string; game: "five" | "ring" | "wordle" | `ring${Region}`; teaser: string; dare: string; promo?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [by, setBy] = useState<string | null>(null);
  const [story, setStory] = useState<File | null>(null);
  useEffect(() => {
    // fetched ahead: iOS only lets a page open the share sheet straight from a tap, not after a download
    if (!path.startsWith("/r/") || typeof navigator.canShare !== "function") return;
    fetch(`${path}/story`)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => {
        const f = new File([b], "the-push.png", { type: "image/png" });
        if (navigator.canShare({ files: [f] })) setStory(f);
      })
      .catch(() => {});
  }, [path]);
  async function shareStory() {
    if (!story) return;
    track(`${game}:story_tap`);
    try {
      await navigator.share({ files: [story] });
      track(`${game}:story`);
    } catch {} // closed the share sheet
  }
  useEffect(() => {
    // the sharer's code rides on the link, so a friend who plays makes them a Promoter
    fetch("/api/ref", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: playerId() }) })
      .then((r) => r.json())
      .then((d) => setBy(d.code ?? null))
      .catch(() => {});
  }, []);
  async function share() {
    track(`${game}:share_tap`); // intent, even if they close the share sheet
    const streak = Number(safeGet("push:streak") ?? 0);
    // result, then the streak, then the dare
    const body = `${text}${streak >= 2 ? `\n🔥 ${streak}-day streak` : ""}\n${dare}`;
    const url = shareUrl(path, game, by);
    if (navigator.share) {
      try {
        // url as its own field so messaging apps build the score-card preview
        await navigator.share({ text: body, url });
        track(`${game}:share`);
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // closed the share sheet
      }
    }
    await navigator.clipboard.writeText(`${body}\n${url}`);
    track(`${game}:share`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }
  return (
    <div className="challenge">
      <button className="cta gold full" onClick={share}>
        <span>{copied ? "Copied. Paste it anywhere" : "Challenge a friend"}</span>
      </button>
      {story && (
        <button className="cta ghost full" style={{ marginTop: 10 }} onClick={shareStory}>
          <span>Share to your story</span>
        </button>
      )}
      {promo && <Promo path={path} game={game} by={by} />}
      <p className="muted small">{teaser}</p>
    </div>
  );
}

/** "Cut a promo": pick a line, get the result as a backstage interview graphic to share. */
function Promo({ path, game, by }: { path: string; game: string; by: string | null }) {
  const [open, setOpen] = useState(false);
  const [l, setL] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const m = /^\/r\/(five|ring|wordle)\/(\d+)\/([^/?]+)$/.exec(path);
  const r = m ? parseResult(m[1], m[2], m[3]) : null;
  const streak = Number(safeGet("push:streak") ?? 0);
  const lines = r ? promoLines(r, streak) : [];
  const src = `${path}/promo?${new URLSearchParams({ l: String(l), s: String(streak), ...(by ? { by } : {}) })}`;
  useEffect(() => {
    // fetched ahead, like the story image: iOS only opens the share sheet straight from a tap
    if (!open || typeof navigator.canShare !== "function") return;
    setFile(null);
    fetch(src)
      .then((res) => (res.ok ? res.blob() : Promise.reject()))
      .then((b) => {
        const f = new File([b], "the-push-promo.png", { type: "image/png" });
        if (navigator.canShare({ files: [f] })) setFile(f);
      })
      .catch(() => {});
  }, [open, src]);
  if (!r || !lines.length) return null;
  async function share() {
    if (!file) return;
    track(`${game}:promo_tap`);
    try {
      await navigator.share({ files: [file], text: `${location.origin}/?utm_source=share&utm_medium=${game}` });
      track(`${game}:promo`);
    } catch {} // closed the share sheet
  }
  if (!open) {
    return (
      <div className="promo-offer">
        <button
          className="cta ghost full"
          onClick={() => {
            track(`${game}:promo_open`);
            setOpen(true);
          }}
        >
          <span>Cut a promo</span>
        </button>
        <p className="muted small">Turn tonight&apos;s score into a backstage interview graphic, with a trash-talk line you pick. Post it or send it to a friend.</p>
      </div>
    );
  }
  return (
    <div className="promo">
      <p className="muted small">Your promo{lines.length > 1 ? ". Tap Next line to change what you say" : ""}, then share it.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`${lines[l].main} ${lines[l].kicker}`} width={1080} height={1350} />
      <div className="promo-actions">
        {lines.length > 1 && (
          <button className="cta ghost" onClick={() => setL((l + 1) % lines.length)}>
            <span>Next line</span>
          </button>
        )}
        {file ? (
          <button className="cta gold" onClick={share}>
            <span>Share promo</span>
          </button>
        ) : (
          <a className="cta gold" href={src} download="the-push-promo.png" onClick={() => track(`${game}:promo`)}>
            <span>Save image</span>
          </a>
        )}
      </div>
    </div>
  );
}

interface Row {
  rank: number;
  name: string;
  score: number;
  me: boolean;
  champ?: string | null; // belt id currently held in this game
  reigns?: number;
  tier?: string;
  flair?: string | null; // hand-given, e.g. Road Agent
  promoter?: string | null; // earned by bringing in new players
}

export function Leaderboard({ game, region, day, payload, format }: { game: "five" | "ring" | "wordle"; region?: string; day: string; payload: object; format: (score: number) => string }) {
  const board = region ? `${game}:${region}` : game;
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [standing, setStanding] = useState<{ rank: number; of: number } | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setName(safeGet("push:name") ?? "");
    setSubmitted(safeGet(`push:${board}:submitted`) === day);
    fetch(`/api/leaderboard/${game}?me=${playerId()}${region ? `&region=${region}` : ""}`)
      .then((r) => r.json())
      .then((d) => setRows(d.top));
  }, [game, region, board, day]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    safeSet("push:name", name);
    const r = await fetch(`/api/leaderboard/${game}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId: playerId(), name, ...payload }),
    }).then((r) => r.json());
    setRows(r.top);
    setStanding(r.standing);
    setSubmitted(true);
    safeSet(`push:${board}:submitted`, day);
  }

  return (
    <section>
      <div className="section-head">
        <Plate tone="gold">Standings</Plate>
        <Plate tone="dark">Tonight</Plate>
      </div>
      {!submitted && (
        <form onSubmit={submit} className="post">
          <input className="field" placeholder="Your ring name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} required />
          <button className="cta ghost">
            <span>Post score</span>
          </button>
        </form>
      )}
      {standing && (
        <p className="muted">
          You&apos;re #{standing.rank} of {standing.of} today.
        </p>
      )}
      {rows && rows.length === 0 && <p className="muted">Nobody on the board yet. Be first.</p>}
      <p className="muted small">
        {region || game === "wordle" ? (
          <>This board is just for bragging rights: no belt is on the line.</>
        ) : (
          <>
            Tonight&apos;s #1 signed-in player takes the belt at midnight Eastern. <Link href="/titles" style={{ color: "var(--gold)" }}>Title history</Link>
          </>
        )}
      </p>
      {rows && rows.length > 0 && (
        <ol className="standings">
          {rows.map((r) => (
            <li key={r.rank} className={r.me ? "me" : ""}>
              <span className="rk">{r.rank}</span>
              <span className="nm">
                {r.champ && <Plate tone="gold">{r.champ.endsWith("weekly") ? "World Champ" : "Champ"}</Plate>}
                {r.flair && <Plate tone="red">{r.flair}</Plate>}
                {r.promoter && <Plate tone="dark">{r.promoter}</Plate>} {r.name}
                {(r.reigns ?? 0) > 1 && <span className="reigns"> {r.reigns}x</span>}
                {r.tier && <small className="tier">{r.tier}</small>}
              </span>
              <span className="sc">{format(r.score)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export const CARD: { id: "five" | "ring" | "wordle"; slot: string; title: string; body: string }[] = [
  { id: "wordle", slot: "Opening contest", title: "Wrestling Wordle", body: "One mystery wrestler, eight guesses. Every guess shows how close you are." },
  { id: "five", slot: "Mid-card", title: "Daily Five", body: "Five questions, fifteen seconds each. Fast and right scores big." },
  { id: "ring", slot: "Main event", title: "Immaculate Ring", body: "Nine squares, nine guesses. Name a wrestler who fits both sides." },
];

/** Finished tonight, on this device: the finish moment leaves its mark (FinishMoment storageKey). */
export const finishedTonight = (game: string, day: string) => Boolean(safeGet(`push:moment:${game}:${day}`));

/** Time until the next card, midnight Eastern: "7h 12m". */
export function untilNextCard(): string {
  const now = new Date();
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const next = new Date(et);
  next.setHours(24, 0, 0, 0);
  const mins = Math.max(1, Math.round((next.getTime() - et.getTime()) / 60_000));
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}

/** After a game: the next one on tonight's card this player hasn't finished, in card order
 *  (Wordle, Daily Five, Ring). Once all three are done, the countdown to the next card. */
export function NextMatch({ day, from }: { day: string; from: "five" | "ring" | "wordle" | "ringjp" }) {
  const at = CARD.findIndex((g) => g.id === from); // -1 for the Japan grid: start from the top
  const order = [...CARD.slice(at + 1), ...CARD.slice(0, at + 1)].filter((g) => g.id !== from);
  const [next, setNext] = useState<(typeof CARD)[number] | null | undefined>(order[0]);
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    const open = order.find((g) => !finishedTonight(g.id, day)) ?? null;
    setNext(open);
    if (open) return;
    setLeft(untilNextCard());
    const t = setInterval(() => setLeft(untilNextCard()), 30_000);
    return () => clearInterval(t);
    // order is derived from `from`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, from]);

  if (next === null) {
    return (
      <>
      <div className="upnext">
        <Plate tone="gold">That&apos;s the whole card</Plate>
        <h2 className="chrome">Next card in {left ?? "…"}</h2>
        <p>A new Wordle, Daily Five and Ring drop at midnight Eastern.</p>
        <Link className="cta ghost" href="/yesterday">
          <span>See how everyone did</span>
        </Link>
      </div>
      </>
    );
  }
  const copy = next ?? order[0];
  return (
    <>
    <div className="upnext">
      <Plate tone="gold">Up next · {copy.slot}</Plate>
      <h2 className="chrome">{copy.title}</h2>
      <p>{copy.body}</p>
      <Link className="cta" href={`/${copy.id}`}>
        <span>Ring the bell</span>
      </Link>
    </div>
    </>
  );
}

/** The one sign-in pitch after a game. With something riding on it (a badge earned from an
 *  accepted dispute waits to be claimed, or a streak of 3+ lives on this phone only) it gets the
 *  full Backstage segment; otherwise the plain `fallback` line. "Later" hides it for the night. */
export function Backstage({ day, fallback = null }: { day: string; fallback?: React.ReactNode }) {
  const [pitch, setPitch] = useState<{ kind: "badge"; flair: string } | { kind: "streak"; streak: number; rank: string } | "none" | null>(null);
  const key = `push:backstage:${day}`;
  useEffect(() => {
    if (safeGet(key)) return;
    fetch(`/api/player?id=${playerId()}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.signedIn) return;
        const p = d.flair ? { kind: "badge" as const, flair: d.flair } : d.career?.streak >= 3 ? { kind: "streak" as const, streak: d.career.streak, rank: d.career.rank } : null;
        if (!p) return setPitch("none");
        setPitch(p);
        if (!safeGet(`${key}:seen`)) {
          safeSet(`${key}:seen`, "1");
          track("backstage:show");
        }
      })
      .catch(() => {});
  }, [key]);
  if (pitch === "none") return <>{fallback}</>;
  if (!pitch) return null;
  const later = () => {
    safeSet(key, "1");
    setPitch(null);
  };
  const href = signInHref(typeof location === "undefined" ? null : location.pathname);
  return (
    <div className="backstage">
      <Plate tone="dark">Backstage · Between matches</Plate>
      {pitch.kind === "badge" ? (
        <>
          <h2 className="chrome">Your call was right.</h2>
          <div className="tags">
            <Plate tone="gold">{pitch.flair}</Plate>
            <span className="muted" style={{ alignSelf: "center", marginLeft: 8 }}>Unclaimed</span>
          </div>
          <p>You flagged a wrong answer and we fixed the grid. Sign in and the badge goes next to your name on every leaderboard.</p>
        </>
      ) : (
        <>
          <h2 className="chrome">Day {pitch.streak}. Don&apos;t lose it.</h2>
          <div className="tags">
            <Plate tone="red">{pitch.streak}-day streak</Plate>
            <Plate tone="dark">{pitch.rank}</Plate>
          </div>
          <p>Your streak lives on this phone only. Sign in to keep it on any device and to compete for the belts.</p>
        </>
      )}
      <Link className="cta gold" href={href} onClick={() => track("backstage:signin")}>
        <span>{pitch.kind === "badge" ? "Claim it" : "Save my streak"}</span>
      </Link>
      <button className="later" onClick={later}>
        Later
      </button>
    </div>
  );
}

/** On a shared result page: remember who sent the link, so this device's first game credits them. */
export function RememberRef({ by }: { by?: string }) {
  useEffect(() => {
    if (by && /^[0-9a-f]{8}$/.test(by) && !safeGet("push:ref")) safeSet("push:ref", by);
  }, [by]);
  return null;
}
