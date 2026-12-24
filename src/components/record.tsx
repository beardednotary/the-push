"use client";
// "Your record" on the results screens: Iron Man streak, rank, and belts.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Plate } from "./Chrome";
import { playerId } from "./client";
import { YourLeagues } from "./league";
import { addDays, todayKey } from "@/lib/day";
import { signInHref } from "@/lib/redirect";

interface Record {
  career: { games: number; streak: number; best: number; rank: string; saverReady?: boolean; saved?: string };
  signedIn: boolean;
  recruits: number;
  promoter: string | null;
  belts: { id: string; name: string; reigns: number; holding: boolean }[];
}

const NEXT: [number, string][] = [
  [5, "Enhancement Talent"],
  [15, "Mid-Carder"],
  [35, "Upper Mid-Card"],
  [75, "Main Eventer"],
  [150, "Hall of Famer"],
];

export function YourRecord() {
  const [rec, setRec] = useState<Record | null>(null);
  const [newFans, setNewFans] = useState(0);
  const here = usePathname();

  useEffect(() => {
    const load = () =>
      fetch(`/api/player?id=${playerId()}`)
        .then((r) => r.json())
        .then((d: Record) => {
          setRec(d);
          try {
            localStorage.setItem("push:streak", String(d.career?.streak ?? 0));
            // announce fans brought in since this device last looked
            const seen = Number(localStorage.getItem("push:recruits") ?? 0);
            if ((d.recruits ?? 0) > seen) setNewFans(d.recruits - seen);
            localStorage.setItem("push:recruits", String(d.recruits ?? 0));
          } catch {}
        })
        .catch(() => {});
    load();
    window.addEventListener("push:career", load); // a finish was just recorded
    return () => window.removeEventListener("push:career", load);
  }, []);

  if (!rec?.career) return null;
  const { games, streak, best, rank, saverReady, saved } = rec.career;
  // the weekly streak saver: one missed night in any 7 days keeps the streak going
  const today = todayKey();
  const back = saved ? addDays(saved, 7) : "";
  const saver =
    saverReady !== false
      ? "1 missed night a week is covered"
      : saved === addDays(today, -1)
        ? "Your saver covered last night"
        : `saver back ${new Date(`${back}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}`;
  const next = NEXT.find(([at]) => games < at);
  const titles = rec.belts.filter((b) => b.reigns > 0);
  return (
    <section className="record">
      <div className="section-head">
        <Plate tone="gold">Your record</Plate>
      </div>
      <div className="record-grid">
        <div>
          <span className="num big">{streak}</span>
          <span className="caps">Iron Man streak</span>
          <small>
            {streak === 1 ? "day" : "days"} in a row · best {best}
            <br />
            {saver}
          </small>
        </div>
        <div>
          <span className="rankname">{rank}</span>
          <span className="caps">Rank</span>
          <small>
            {games} {games === 1 ? "match" : "matches"} · {next ? `${next[0] - games} more to ${next[1]}` : "top of the card"}
          </small>
        </div>
      </div>
      {newFans > 0 && (
        <p className="fans">
          <Plate tone="gold">{rec.promoter}</Plate> Your challenge brought in {newFans === 1 ? "a new fan" : `${newFans} new fans`}.
        </p>
      )}
      {rec.recruits > 0 && newFans === 0 && (
        <p className="muted small">
          <b>{rec.promoter}</b> · {rec.recruits} {rec.recruits === 1 ? "fan" : "fans"} brought in by your challenges
        </p>
      )}
      {rec.recruits === 0 && <p className="muted small">Share your score: when a friend plays their first card from your link, you become a Promoter.</p>}
      {titles.length > 0 && (
        <ul className="honors">
          {titles.map((b) => (
            <li key={b.id} className={b.holding ? "holding" : ""}>
              {b.holding && <Plate tone="gold">Champion</Plate>} {b.reigns > 1 ? `${b.reigns}x ` : ""}
              {b.name}
            </li>
          ))}
        </ul>
      )}
      <YourLeagues />
      {!rec.signedIn && (
        <p className="muted small">
          Titles go to signed-in players. <Link href={signInHref(here)} style={{ color: "var(--gold)" }}>Sign in</Link> to fight for the
          belts. <Link href="/titles" style={{ color: "var(--gold)" }}>See the champions</Link>
        </p>
      )}
      {rec.signedIn && (
        <p className="muted small">
          You&apos;re eligible for tonight&apos;s belts. <Link href="/titles" style={{ color: "var(--gold)" }}>See the champions</Link>
        </p>
      )}
    </section>
  );
}
