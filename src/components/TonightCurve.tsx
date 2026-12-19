"use client";
import { useEffect, useRef, useState } from "react";
import { Plate } from "@/components/Chrome";
import { playerId } from "@/components/client";
import type { BoardGame } from "@/lib/boardScore";
import type { Curve } from "@/lib/tonight";

/**
 * "Better than 62% of tonight's players", with a bar for every score band and yours in gold.
 * Every finisher counts, named or not: the first finish on this device is recorded once
 * (the server scores the raw answers, as the board does), then the curve is read back.
 */
export function TonightCurve({ game, region, payload, onCurve }: { game: BoardGame; region?: string; payload: object; onCurve?: (curve: Curve) => void }) {
  const [curve, setCurve] = useState<Curve | null>(null);
  const answers = JSON.stringify(payload);
  const onCurveRef = useRef(onCurve);
  onCurveRef.current = onCurve;
  useEffect(() => {
    let live = true;
    const body = JSON.stringify({ playerId: playerId(), region, ...JSON.parse(answers) });
    fetch(`/api/tonight/${game}`, { method: "POST", headers: { "Content-Type": "application/json" }, body })
      .then((r) => r.json())
      .then((d) => {
        if (!live) return;
        setCurve(d.curve ?? null);
        if (d.curve) onCurveRef.current?.(d.curve);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [game, region, answers]);
  if (!curve) return null;
  const tallest = Math.max(1, ...curve.bars.map((b) => b.n));
  return (
    <section className="curve">
      <div className="section-head">
        <Plate tone="gold">Tonight&apos;s crowd</Plate>
        <Plate tone="dark">{curve.of === 1 ? "1 finisher" : `${curve.of} finishers`}</Plate>
      </div>
      <p className="curve-line">
        {curve.better === null ? (
          <>First to finish tonight. Check back later to see how the crowd does.</>
        ) : (
          <>
            Better than <b>{curve.better}%</b> of tonight&apos;s players
          </>
        )}
      </p>
      <div className="curve-bars" role="img" aria-label={curve.bars.map((b) => `${b.label}: ${b.n}`).join(", ")}>
        {curve.bars.map((b) => (
          <div key={b.label} className={b.mine ? "cv-bar mine" : "cv-bar"}>
            <span className="cv-n">{b.n || ""}</span>
            <span className="cv-fill" style={{ height: `${Math.round((100 * b.n) / tallest)}%` }} />
            <span className="cv-lb">{b.label}</span>
          </div>
        ))}
      </div>
      <p className="muted small">By {curve.unit}. Your first finish tonight counts; gold is you.</p>
    </section>
  );
}
