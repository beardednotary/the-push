"use client";
import { useEffect, useRef, useState } from "react";
import { CardMark, CrowdRank, Leaderboard, NextMatch, ShareButton, crowdLine, playerId, track, useSaved } from "@/components/client";
import { Bug, Plate } from "@/components/Chrome";
import { Poll } from "@/components/Poll";
import { RemindMe } from "@/components/RemindMe";
import { YourRecord } from "@/components/record";
import { FinishMoment } from "@/components/FinishMoment";
import { TonightCurve } from "@/components/TonightCurve";
import type { Curve } from "@/lib/tonight";
import { ReplayNav, TonightCard, replayKey, type Replay } from "@/components/Vault";
import { HINT_AFTER_MISSES, REF_HINT, TAG_HINT, hintedRarity, ringBoardLabel } from "@/lib/scoring";
import { RING_EMOJI, ringCode, ringMark, sharePath } from "@/lib/share";
import { REGIONS, type Region } from "@/lib/regions";
import { Feeds } from "./Feeds";

interface Side {
  id: string;
  label: string;
  detail: string;
}
interface Filled {
  id: number;
  name: string;
  rarity: number;
}
interface Clue {
  tag?: string;
  ref?: string;
}
interface Saved {
  cells: (Filled | null)[];
  guesses: number;
  done: boolean;
  misses?: number[]; // wrong guesses per square; hints unlock at HINT_AFTER_MISSES
  hints?: number[]; // per square: REF_HINT | TAG_HINT
  clues?: Record<number, Clue>; // the hint text shown, so it survives a reload
}
interface Hit {
  id: number;
  name: string;
  aka?: string;
}

const START: Saved = { cells: Array(9).fill(null), guesses: 9, done: false };

export default function RingGame({ day, number, rows, cols, region, replay }: { day: string; number: number; rows: Side[]; cols: Side[]; region?: Region; replay?: Replay }) {
  // replays (main Ring only) save apart from the live game, one key per puzzle, and post to their own endpoint
  const [saved, save, loaded] = useSaved<Saved>(replay ? replayKey("ring", number) : region ? `push:ring:${region}:${day}` : `push:ring:${day}`, START);
  const stat = replay ? "ring:replay" : region ? `ring${region}` : "ring";
  const start = replay ? "ring:replay_start" : `${stat}:start`;
  const finish = replay ? "ring:replay_finish" : `${stat}:finish`;
  const [open, setOpen] = useState<number | null>(null);
  const [focus, setFocus] = useState<Side | null>(null);
  // the pick that used the last guess, if it missed: the sheet closes with the game, so the results offer its dispute
  const [lastMiss, setLastMiss] = useState<{ cell: number; hit: Hit } | null>(null);

  if (!loaded) return <Bug live={!replay} />;
  const filled = saved.cells.filter(Boolean).length;
  const over = saved.done || saved.guesses <= 0 || filled === 9;

  const hints = saved.hints ?? Array(9).fill(0);
  const used = saved.cells.filter((c): c is Filled => !!c).map((c) => c.id);

  const dispute = (cell: number, hit: Hit) =>
    fetch("/api/ring/dispute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ day, cell, wrestlerId: hit.id, region, playerId: playerId() }),
    }).catch(() => {});

  function record(cell: number, hit: Filled | null) {
    const cells = saved.cells.slice();
    if (hit) cells[cell] = hit;
    const misses = (saved.misses ?? Array(9).fill(0)).slice();
    if (!hit) misses[cell] += 1;
    const guesses = saved.guesses - 1;
    const next = { ...saved, cells, misses, guesses, done: guesses <= 0 || cells.every(Boolean) };
    if (saved.guesses === 9) track(start);
    if (next.done) track(finish);
    save(next);
    if (hit || next.done) setOpen(null);
  }

  async function takeHint(cell: number, kind: "tag" | "ref") {
    const r = await fetch(replay ? "/api/ring/replay" : "/api/ring/hint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(replay ? { n: number, cell, hint: kind, used } : { cell, kind, used, region, day }),
    })
      .then((r) => r.json())
      .catch(() => ({}));
    if (!r.text) return;
    if (!replay) track(`${stat}:hint_${kind}`);
    const h = hints.slice();
    h[cell] |= kind === "tag" ? TAG_HINT : REF_HINT;
    save({ ...saved, hints: h, clues: { ...saved.clues, [cell]: { ...saved.clues?.[cell], [kind]: r.text } } });
  }

  return (
    <>
    <Bug live={!replay}>
      {replay ? (
        <Plate tone="tape">◀◀ Replay · No. {number}</Plate>
      ) : (
        <Plate tone="dark">Ring{region ? ` · ${REGIONS[region].name}` : ""} · No. {number}</Plate>
      )}
    </Bug>
    <main className="wrap">
      {replay ? <p className="aired">Immaculate Ring · aired {aired(day)}</p> : <Feeds region={region} />}
      <div className="ring">
        <div className="corner">
          <span className="num">{saved.guesses}</span>
          <span className="caps">guesses</span>
        </div>
        {cols.map((c) => (
          <button key={c.id} className="pad col" aria-pressed={focus?.id === c.id} onClick={() => setFocus(focus?.id === c.id ? null : c)}>
            {c.label}
          </button>
        ))}
        {rows.map((r, ri) => (
          <Row key={r.id}>
            <button className="pad row" aria-pressed={focus?.id === r.id} onClick={() => setFocus(focus?.id === r.id ? null : r)}>
              {r.label}
            </button>
            {cols.map((_c, ci) => {
              const i = ri * 3 + ci;
              const f = saved.cells[i];
              return (
                <button
                  key={i}
                  className={`cell${f ? " filled" : ""}${f && hints[i] ? " hinted" : ""}`}
                  disabled={!!f || over}
                  onClick={() => setOpen(i)}
                  aria-label={f ? f.name : `${r.label} and ${cols[ci].label}`}
                >
                  {f ? (
                    <span>
                      {f && hints[i] ? <span className="hint-chip">{hints[i] & TAG_HINT ? "Tag" : "Ref"}</span> : null}
                      {f.name}
                      <span className="rar">{hintedRarity(f.rarity, hints[i])}%</span>
                    </span>
                  ) : (
                    ""
                  )}
                </button>
              );
            })}
          </Row>
        ))}
      </div>
      {!over && (
        <>
          <p className="detail">Tap a square and name a wrestler who fits both its row and its column.</p>
          <ul className="rulebook" aria-label="Today's rules">
            {[...rows.map((r) => ({ ...r, kind: "row" })), ...cols.map((c) => ({ ...c, kind: "col" }))].map((c) => (
              <li key={c.id} className={`${c.kind}${focus?.id === c.id ? " on" : ""}`}>
                <b>{c.label}:</b> {c.detail}
              </li>
            ))}
          </ul>
        </>
      )}

      {!over && replay && <p className="replay-note">Replay: just for fun. Doesn&apos;t count toward streaks, belts or leaderboards.</p>}
      {!over && (
        <button className="cta ghost full" onClick={() => { track(finish); save({ ...saved, done: true }); }}>
          <span>Tap out</span>
        </button>
      )}

      {over && replay && <ReplayResults number={number} cells={saved.cells} hints={hints} replay={replay} />}
      {over && !replay && lastMiss && (
        <LastMiss hit={lastMiss.hit} sides={[rows[Math.floor(lastMiss.cell / 3)], cols[lastMiss.cell % 3]]} onDispute={() => dispute(lastMiss.cell, lastMiss.hit)} />
      )}
      {over && !replay && <Results day={day} number={number} cells={saved.cells} hints={hints} rows={rows} cols={cols} region={region} />}

      {open !== null && !over && (
        <Picker
          sides={[rows[Math.floor(open / 3)], cols[open % 3]]}
          used={used}
          guesses={saved.guesses}
          misses={saved.misses?.[open] ?? 0}
          hints={hints[open]}
          clue={saved.clues?.[open] ?? {}}
          onHint={(kind) => takeHint(open, kind)}
          onClose={() => setOpen(null)}
          onGuess={async (hit) => {
            const r = await fetch(replay ? "/api/ring/replay" : "/api/ring/guess", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(replay ? { n: number, cell: open, wrestlerId: hit.id } : { cell: open, wrestlerId: hit.id, region, day }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);
            if (typeof r?.correct !== "boolean") return null; // the check failed, not the guess: it costs nothing
            if (!r.correct && saved.guesses <= 1 && !replay) setLastMiss({ cell: open, hit });
            record(open, r.correct ? { id: hit.id, name: r.name, rarity: r.rarity } : null);
            return r.correct;
          }}
          onDispute={replay ? undefined : (hit) => dispute(open, hit)}
        />
      )}
    </main>
    </>
  );
}

/** The last guess's miss, with its "tell us" (the picker that normally offers it closed with the game). */
function LastMiss({ hit, sides, onDispute }: { hit: Hit; sides: [Side, Side]; onDispute: () => void }) {
  const [told, setTold] = useState(false);
  return (
    <p className="dispute last-miss">
      {hit.name} didn&apos;t fit {sides[0].label.replace(/\u00ad/g, "")} × {sides[1].label.replace(/\u00ad/g, "")}.{" "}
      {told ? (
        "Thanks. We'll check it."
      ) : (
        <button
          onClick={() => {
            onDispute();
            setTold(true);
          }}
        >
          Think that&apos;s wrong? Tell us.
        </button>
      )}
    </p>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function Picker({
  sides,
  used,
  guesses,
  misses,
  hints,
  clue,
  onHint,
  onClose,
  onGuess,
  onDispute,
}: {
  sides: [Side, Side];
  used: number[];
  guesses: number;
  misses: number;
  hints: number;
  clue: Clue;
  onHint: (kind: "tag" | "ref") => Promise<void>;
  onClose: () => void;
  onGuess: (hit: Hit) => Promise<boolean | null>; // null: couldn't check it, no guess used
  onDispute?: (hit: Hit) => void; // not on replays: disputes are for tonight's grid
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [miss, setMiss] = useState("");
  const [missed, setMissed] = useState<Hit | null>(null); // the rejected pick, for "tell us"
  const [told, setTold] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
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
        .then(setHits);
    }, 140);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>
          {sides[0].label} <em>×</em> {sides[1].label}
        </h3>
        <ul className="rulebook tight">
          <li className="row">
            <b>{sides[0].label}:</b> {sides[0].detail}
          </li>
          <li className="col">
            <b>{sides[1].label}:</b> {sides[1].detail}
          </li>
        </ul>
        <input
          ref={input}
          className="search"
          placeholder="Search wrestlers"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setMiss("");
            setMissed(null);
          }}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
        />
        <div className="miss" aria-live="polite">
          {miss}
        </div>
        {missed && onDispute && (
          <p className="dispute">
            {told ? (
              "Thanks. We'll check it."
            ) : (
              <button
                onClick={() => {
                  onDispute(missed);
                  setTold(true);
                }}
              >
                Think that&apos;s wrong? Tell us.
              </button>
            )}
          </p>
        )}
        {(clue.tag || clue.ref) && (
          <div className="clues" aria-live="polite">
            {clue.tag && (
              <div className="clue">
                <span className="k">
                  <span>Tag in</span>
                </span>
                <span className="v">
                  <span>{clue.tag}</span>
                </span>
              </div>
            )}
            {clue.ref && (
              <div className="clue ref">
                <span className="k">
                  <span>Ref</span>
                </span>
                <span className="v">
                  <span>{clue.ref}</span>
                </span>
              </div>
            )}
          </div>
        )}
        {misses >= HINT_AFTER_MISSES && guesses > 0 && (hints & 3) !== 3 && (
          <div className="tag-offer">
            <div className="lbl">Stuck? Call for a tag</div>
            <div className="tag-btns">
              {!(hints & TAG_HINT) && (
                <button
                  className="tag-btn tag"
                  disabled={asking}
                  onClick={async () => {
                    setAsking(true);
                    await onHint("tag");
                    setAsking(false);
                  }}
                >
                  <span>
                    <span className="t">Tag in</span>
                    <span className="c">Initials · +50 rarity</span>
                  </span>
                </button>
              )}
              {!(hints & REF_HINT) && (
                <button
                  className="tag-btn ref"
                  disabled={asking}
                  onClick={async () => {
                    setAsking(true);
                    await onHint("ref");
                    setAsking(false);
                  }}
                >
                  <span>
                    <span className="t">Ref&apos;s count</span>
                    <span className="c">How many · +20 rarity</span>
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
        <ul className="results">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                disabled={busy || used.includes(h.id)}
                onClick={async () => {
                  setBusy(true);
                  const ok = await onGuess(h);
                  setBusy(false);
                  if (ok === null) {
                    setMiss("Couldn't check that one. Try again: no guess used.");
                    setMissed(null);
                  } else if (!ok) {
                    setMiss(`${h.name} doesn't fit. ${guesses - 1} guesses left.`);
                    setMissed(h);
                    setTold(false);
                  }
                }}
              >
                {h.name}
                {h.aka && <small>aka {h.aka}</small>}
                {used.includes(h.id) && <small>already used</small>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Results({ day, number, cells, hints, rows, cols, region }: { day: string; number: number; cells: (Filled | null)[]; hints: number[]; rows: Side[]; cols: Side[]; region?: Region }) {
  const [curve, setCurve] = useState<Curve | null>(null);
  const squares = cells.filter(Boolean).length;
  const scored = cells.map((c, i) => (c ? hintedRarity(c.rarity, hints[i]) : 100));
  const rarity = scored.reduce((a, b) => a + b, 0);
  const marks = cells.map((c, i) => ringMark(!!c, hints[i]));
  const grid = [0, 1, 2].map((r) => marks.slice(r * 3, r * 3 + 3).map((m) => RING_EMOJI[m]).join("")).join("\n");
  // brag about the rarest pick without naming it (a name would give away an answer)
  const rarest = Math.min(...scored.filter((_s, i) => cells[i]));
  const brag = squares > 0 && rarest <= 20 ? `\nRarest pick: ${rarest}% 👀` : "";
  const title = region ? `Immaculate Ring ${REGIONS[region].name}` : "Immaculate Ring";
  const share = `THE PUSH · ${title} No. ${number}\n${grid}\n${squares}/9 · Rarity ${rarity}${brag}${crowdLine(curve)}`;
  const shareProps = {
    game: region ? (`ring${region}` as const) : ("ring" as const),
    text: share,
    // the score-card preview only knows the main Ring, so region results link to the grid itself
    path: region ? `/ring/${REGIONS[region].slug}` : sharePath("ring", number, ringCode(rarity, marks)),
    teaser: `Sends your grid (no names, no spoilers) and a link to tonight's ${title}.`,
    dare: "Can you fill the grid?",
  };
  return (
    <section>
      <div className="final">
        <Plate tone="gold">{title} · Final</Plate>
        <div className="num score">{squares}/9</div>
        <div className="sub">Rarity {rarity} · lower is rarer</div>
        <CrowdRank curve={curve} />
      </div>
      {!region && <CardMark game="ring" day={day} line={`Immaculate Ring: ${squares}/9`} />}
      <NextMatch day={day} from={region ? "ringjp" : "ring"} />
      <ShareButton {...shareProps} />
      <RemindMe />
      <FinishMoment
        storageKey={`push:moment:ring${region ?? ""}:${day}`}
        label={`${title} · No. ${number}`}
        score={squares}
        of={9}
        sub={squares === 9 ? `Immaculate · Rarity ${rarity}` : `Rarity ${rarity} · lower is rarer`}
        share={shareProps}
        crowd={curve}
        card={region ? undefined : { game: "ring", day }}
      />
      <TonightCurve game="ring" region={region} payload={{ cells: cells.map((c) => c?.id ?? null), hints }} onCurve={setCurve} />
      <div className="stack">
        <Leaderboard game="ring" region={region} day={day} payload={{ cells: cells.map((c) => c?.id ?? null), hints, region }} format={ringBoardLabel} />
      </div>
      <MostPicked rows={rows} cols={cols} mine={cells} region={region} />
      <YourRecord />
      <Poll />
    </section>
  );
}

interface Picks {
  total: number;
  top: { name: string; pct: number }[];
  possible: number;
}

/** What everyone else put in each square, with your own picks marked. */
function MostPicked({ rows, cols, mine, region }: { rows: Side[]; cols: Side[]; mine: (Filled | null)[]; region?: Region }) {
  const [picks, setPicks] = useState<Picks[] | null>(null);
  useEffect(() => {
    fetch(region ? `/api/ring/picks?region=${region}` : "/api/ring/picks")
      .then((r) => r.json())
      .then(setPicks)
      .catch(() => {});
  }, [region]);
  if (!picks) return null;
  return (
    <section>
      <div className="section-head">
        <Plate tone="gold">Most picked</Plate>
        <Plate tone="dark">Tonight</Plate>
      </div>
      <div className="ring picked">
        <div className="corner" />
        {cols.map((c) => (
          <div key={c.id} className="pad col">
            {c.label}
          </div>
        ))}
        {rows.map((r, ri) => (
          <Row key={r.id}>
            <div className="pad row">{r.label}</div>
            {cols.map((_c, ci) => {
              const i = ri * 3 + ci;
              const p = picks[i];
              const best = p?.top[0];
              return (
                <div key={i} className="cell picked-cell">
                  {best ? (
                    <span>
                      {best.name}
                      <span className="rar">{best.pct}%</span>
                    </span>
                  ) : (
                    <span className="muted">No picks yet</span>
                  )}
                  {mine[i] && mine[i]!.name !== best?.name && <small className="mine">You: {mine[i]!.name}</small>}
                  <small className="possible">{p?.possible ?? 0} possible</small>
                </div>
              );
            })}
          </Row>
        ))}
      </div>
      {!region && (
        <p className="muted" style={{ fontSize: 15 }}>
          Full answer key for every square posts tomorrow on <a href="/yesterday" style={{ color: "var(--gold)" }}>Yesterday&apos;s card</a>.
        </p>
      )}
    </section>
  );
}

const aired = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** A finished replay: squares and rarity against that night's picks, then back to tonight's card. */
function ReplayResults({ number, cells, hints, replay }: { number: number; cells: (Filled | null)[]; hints: number[]; replay: Replay }) {
  const squares = cells.filter(Boolean).length;
  const rarity = cells.map((c, i) => (c ? hintedRarity(c.rarity, hints[i]) : 100)).reduce((a, b) => a + b, 0);
  return (
    <section>
      <div className="final">
        <Plate tone="gold">Replay · Final</Plate>
        <div className="num score">{squares}/9</div>
        <div className="sub">Rarity {rarity} · against that night&apos;s picks</div>
      </div>
      <TonightCard game="ring" day={replay.today} number={replay.tonight} />
      <ReplayNav game="ring" n={number} first={replay.first} last={replay.tonight - 1} />
    </section>
  );
}
