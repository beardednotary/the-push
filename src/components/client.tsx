"use client";
// Shared client bits: who's playing, today's saved progress, sharing, leaderboard, cross-promo.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Plate } from "./Chrome";
import type { Region } from "@/lib/regions";
import { promoLines } from "@/lib/promo";
import { parseResult } from "@/lib/share";
import { signInHref } from "@/lib/redirect";
import { puzzleNumber } from "@/lib/day";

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

/** The post-game share: two routes, Challenge a friend (the result text plus a link whose preview is
 *  the player's score card) and, on phones that can share images, Share to your story. Where the
 *  result has promo lines, either route first offers to "cut a promo": a backstage interview graphic
 *  with a trash-talk line the player picks, which then goes out with that route. For a story, the
 *  suggested caption (result, dare and link) is copied as the share sheet opens, since apps like
 *  Instagram drop shared text from a story. */
export function ShareButton({ text, path, game, teaser, dare, promo = true }: { text: string; path: string; game: "five" | "ring" | "wordle" | `ring${Region}`; teaser: string; dare: string; promo?: boolean }) {
  const [note, setNote] = useState<string | null>(null);
  const [by, setBy] = useState<string | null>(null);
  const [story, setStory] = useState<File | null>(null);
  const [route, setRoute] = useState<"friend" | "story" | null>(null); // the promo step, once a route is tapped
  const [l, setL] = useState(0);
  const [promoFile, setPromoFile] = useState<File | null>(null);
  const m = /^\/r\/(five|ring|wordle)\/(\d+)\/([^/?]+)$/.exec(path);
  const r = promo && m ? parseResult(m[1], m[2], m[3]) : null;
  const streak = Number(safeGet("push:streak") ?? 0);
  const lines = r ? promoLines(r, streak) : [];
  const promoSrc = `${path}/promo?${new URLSearchParams({ l: String(l), s: String(streak), ...(by ? { by } : {}) })}`;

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
  useEffect(() => {
    // the sharer's code rides on the link, so a friend who plays makes them a Promoter
    fetch("/api/ref", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: playerId() }) })
      .then((r) => r.json())
      .then((d) => setBy(d.code ?? null))
      .catch(() => {});
  }, []);
  useEffect(() => {
    // the promo graphic for the line showing, fetched ahead for the same iOS reason
    if (!route || typeof navigator.canShare !== "function") return;
    setPromoFile(null);
    fetch(promoSrc)
      .then((res) => (res.ok ? res.blob() : Promise.reject()))
      .then((b) => {
        const f = new File([b], "the-push-promo.png", { type: "image/png" });
        if (navigator.canShare({ files: [f] })) setPromoFile(f);
      })
      .catch(() => {});
  }, [route, promoSrc]);

  const streakLine = streak >= 2 ? `\n🔥 ${streak}-day streak` : "";
  const flash = (msg: string) => {
    setNote(msg);
    setTimeout(() => setNote(null), 3200);
  };

  async function shareFriend(withPromo: boolean) {
    track(`${game}:share_tap`); // intent, even if they close the share sheet
    // result, then the streak, then the dare
    const body = `${text}${streakLine}\n${dare}`;
    const url = shareUrl(path, game, by);
    const file = withPromo ? promoFile : null;
    if (file) track(`${game}:promo_tap`);
    if (navigator.share) {
      try {
        // url as its own field so messaging apps build the score-card preview
        await navigator.share(file ? { files: [file], text: `${body}\n${url}` } : { text: body, url });
        track(`${game}:share`);
        if (file) track(`${game}:promo`);
        setRoute(null);
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // closed the share sheet
      }
    }
    await navigator.clipboard.writeText(`${body}\n${url}`);
    track(`${game}:share`);
    setRoute(null);
    flash("Copied. Paste it anywhere");
  }

  async function shareStory(withPromo: boolean) {
    const file = withPromo ? promoFile : story;
    if (!file) return;
    track(`${game}:story_tap`);
    if (withPromo) track(`${game}:promo_tap`);
    // the caption goes on the clipboard in the same tap (not awaited, so the share sheet still opens)
    const caption = `${text}${streakLine}\n${dare} ${shareUrl(path, `${game}`, by)}`;
    navigator.clipboard
      ?.writeText(caption)
      .then(() => flash("Caption copied. Paste it on your story as text."))
      .catch(() => {});
    try {
      await navigator.share({ files: [file] });
      track(`${game}:story`);
      if (withPromo) track(`${game}:promo`);
      setRoute(null);
    } catch {} // closed the share sheet
  }

  function tap(next: "friend" | "story") {
    // with promo lines, a route opens the promo step first; without, it shares straight away
    if (!lines.length) return next === "friend" ? shareFriend(false) : shareStory(false);
    if (route !== next) track(`${game}:promo_open`);
    setRoute(next);
  }

  return (
    <div className="challenge">
      <button className={`cta full ${route === "friend" ? "ghost" : "gold"}`} onClick={() => tap("friend")}>
        <span>Challenge a friend</span>
      </button>
      {story && (
        <button className="cta ghost full" style={{ marginTop: 10 }} onClick={() => tap("story")}>
          <span>Share to your story</span>
        </button>
      )}
      {note && <p className="share-note">{note}</p>}
      {route && lines.length > 0 && (
        <div className="promo">
          <Plate tone="gold">Cut a promo?</Plate>
          <p className="muted small">
            Send your score as a backstage interview with a trash-talk line.{lines.length > 1 ? " Tap Next line to change what you say." : ""}
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={promoSrc} alt={`${lines[l % lines.length].main} ${lines[l % lines.length].kicker}`} width={1080} height={1350} />
          <div className="promo-actions">
            {lines.length > 1 && (
              <button className="cta ghost" onClick={() => setL((l + 1) % lines.length)}>
                <span>Next line</span>
              </button>
            )}
            {promoFile ? (
              <button className="cta gold" onClick={() => (route === "friend" ? shareFriend(true) : shareStory(true))}>
                <span>{route === "friend" ? "Send with promo" : "Post with promo"}</span>
              </button>
            ) : (
              <a className="cta gold" href={promoSrc} download="the-push-promo.png" onClick={() => track(`${game}:promo`)}>
                <span>Save image</span>
              </a>
            )}
          </div>
          <button className="linkish promo-skip" onClick={() => (route === "friend" ? shareFriend(false) : shareStory(false))}>
            {route === "friend" ? "Send without a promo" : "Post the plain score card"}
          </button>
        </div>
      )}
      <p className="muted small">{teaser}</p>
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
        <p>A new Wordle, Daily Five and Ring drop at midnight Eastern. Can&apos;t wait? Last night&apos;s card is free to replay.</p>
        <Link className="cta" href={`/wordle/replay/${puzzleNumber(day) - 1}`}>
          <span>Play last night&apos;s Wordle</span>
        </Link>
        <p className="small">
          <Link className="gold" href="/yesterday">
            Last night&apos;s answers and winners
          </Link>
        </p>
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
