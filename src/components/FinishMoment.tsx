"use client";
// The ring announcer moment: once per game per night, the final score gets its own
// spotlight before the results page. For tonight's card (Wordle, Daily Five, Ring) it shows
// the card as a list: results so far, the next game to play, what's left. Share is a quiet
// link until the card is done; then the whole-card share and the reminder.
import Link from "next/link";
import { useEffect, useState } from "react";
import { CARD, CrowdRank, ShareButton, cardScore, finishedTonight, track, useCardShare } from "./client";
import { RemindMe } from "./RemindMe";

interface Props {
  storageKey: string; // one announcement per game per night
  label: string; // "Daily Five · No. 3"
  score: number;
  of?: number; // shown as "/9" after the score
  sub: string;
  share: Parameters<typeof ShareButton>[0];
  crowd?: { of: number; better: number | null } | null; // tonight's curve, once it's in
  card?: { game: (typeof CARD)[number]["id"]; day: string }; // a game on tonight's card (not the Japan grid)
}

export function FinishMoment({ storageKey, label, score, of, sub, share, crowd = null, card }: Props) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey)) return;
      localStorage.setItem(storageKey, "1");
    } catch {
      return;
    }
    setOpen(true);
  }, [storageKey]);

  // count the score up like a scoreboard, unless the player asked for less motion
  useEffect(() => {
    if (!open) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(score);
    const start = performance.now();
    const ms = Math.min(1400, 300 + score * 2);
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setShown(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, score]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  if (!open) return null;
  return (
    <div className="moment" role="dialog" aria-modal aria-label={`Final score: ${score}`} onClick={() => setOpen(false)}>
      <div className="moment-card" onClick={(e) => e.stopPropagation()}>
        <button className="moment-x" aria-label="Close" onClick={() => setOpen(false)}>
          ×
        </button>
        <div className="moment-intro">Ladies and gentlemen</div>
        <div className="moment-label">{label}</div>
        <div className="num moment-score">
          {shown}
          {of !== undefined && <small>/{of}</small>}
        </div>
        <div className="moment-sub">{sub}</div>
        <CrowdRank curve={crowd} />
        {card ? (
          <TonightCard {...card} share={share} close={() => setOpen(false)} />
        ) : (
          <>
            <ShareButton {...share} extras={false} />
            <RemindMe compact />
            <button className="moment-skip" onClick={() => setOpen(false)}>
              See full results
            </button>
          </>
        )}
      </div>
    </div>
  );
}

type Row = { id: string; slot: string; name: string; score: string | null; done: boolean };

/** Tonight's card as a list. The next unplayed game (in card order after this one) is the link. */
function TonightCard({ game, day, share, close }: { game: (typeof CARD)[number]["id"]; day: string; share: Props["share"]; close: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const whole = useCardShare(day);
  useEffect(() => {
    // this game's mark is set by now (FinishMoment opens only after setting it)
    setRows(CARD.map((g) => ({ id: g.id, slot: g.slot.replace("Opening contest", "Opener"), name: g.id === "ring" ? "The Ring" : g.title.replace("Wrestling ", ""), score: cardScore(g.id, day), done: g.id === game || finishedTonight(g.id, day) })));
  }, [game, day]);
  if (!rows) return null;

  const at = CARD.findIndex((g) => g.id === game);
  const next = [...rows.slice(at + 1), ...rows.slice(0, at)].find((r) => !r.done) ?? null;
  return (
    <>
      {!next && <div className="moment-plate">That&apos;s the whole card</div>}
      <ol className="tonight">
        {rows.map((r) =>
          r === next ? (
            <li key={r.id} className="next">
              <Link href={`/${r.id}`} onClick={() => track("next:popup")}>
                <span className="slot">{r.slot}</span>
                <span className="name">{r.name}</span>
                <span className="res">Next ▶</span>
              </Link>
            </li>
          ) : (
            <li key={r.id} className={r.done ? "done" : undefined}>
              <span className="slot">{r.slot}</span>
              <span className="name">{r.name}</span>
              <span className="res">{r.done ? (r.score ?? "✓") : "—"}</span>
            </li>
          ),
        )}
      </ol>
      <div className="moment-links">
        {next ? (
          <ShareButton {...share} extras={false} quiet />
        ) : whole.lines ? (
          <button className="linkish" onClick={whole.share}>
            Share the card
          </button>
        ) : (
          <ShareButton {...share} extras={false} quiet />
        )}
        <button className="linkish" onClick={close}>
          Full results
        </button>
      </div>
      {whole.note && <p className="share-note">Copied. Paste it anywhere</p>}
      {!next && <RemindMe compact />}
    </>
  );
}
