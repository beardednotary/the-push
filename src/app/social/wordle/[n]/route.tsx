import { ImageResponse } from "next/og";
import { addDays, puzzleNumber, todayKey } from "@/lib/day";
import { GOLD, INK, Plate, RED, cardAssets } from "@/lib/shareCard";
import { pastWordle, hadWordle } from "@/lib/wordle";

// Tonight's (or a past) Wrestling Wordle for social posts: square 1200x1200, a blank clue row
// and last night's answer. Never tonight's answer, never a future card.
const S = 1200;
const LAUNCH = "2026-10-16";
const HEADS = ["PROMOTIONS", "ERA", "M/F", "WORLD TITLES", "RUMBLE / MAIN EVENT", "FACTION"];

export async function GET(_req: Request, { params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const num = Number(n);
  if (!/^\d{1,5}$/.test(n) || num < 1 || num > puzzleNumber(todayKey())) return new Response("Not found", { status: 404 });
  const day = addDays(LAUNCH, num - 1);
  if (!hadWordle(day)) return new Response("Not found", { status: 404 });
  const yesterday = addDays(day, -1);
  const last = hadWordle(yesterday) ? (await pastWordle(yesterday)).name : null;
  const { fonts } = await cardAssets();
  const tile = 164;
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: S, height: S, background: INK, padding: "56px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Plate bg="#ffffff" color={INK} font="Teko" size={64} pad="4px 26px">THE PUSH</Plate>
          <Plate bg={GOLD} color={INK} font="Saira" size={30} pad="12px 22px">{`WRESTLING WORDLE · NO. ${num}`}</Plate>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 70, fontFamily: "Teko", fontSize: 150, lineHeight: 0.9, color: "#ffffff" }}>
          <div style={{ display: "flex" }}>WHO&apos;S TONIGHT&apos;S</div>
          <div style={{ display: "flex", color: GOLD }}>MYSTERY WRESTLER?</div>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 60 }}>
          {HEADS.map((h) => (
            <div key={h} style={{ display: "flex", flexDirection: "column", width: tile, gap: 8 }}>
              <div style={{ display: "flex", height: 48, alignItems: "flex-end", justifyContent: "center", textAlign: "center", fontFamily: "Saira", fontSize: 17, color: "#9aa0ab" }}>{h}</div>
              <div style={{ display: "flex", height: tile, background: "#10131b", border: "3px solid #2f3646", alignItems: "center", justifyContent: "center", fontFamily: "Teko", fontSize: 110, color: "#2f3646" }}>?</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 44, fontFamily: "Saira", fontSize: 44, color: "#ffffff" }}>
          {last ? `LAST NIGHT: ${last.toUpperCase()}` : "ONE NEW WRESTLER EVERY NIGHT"}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto" }}>
          <Plate bg={RED} color="#ffffff" font="Saira" size={34} pad="12px 26px">8 GUESSES. NAME THEM.</Plate>
          <div style={{ display: "flex", fontFamily: "Teko", fontSize: 64, color: "#ffffff" }}>PLAYTHEPUSH.COM</div>
        </div>
      </div>
    ),
    { width: S, height: S, fonts, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
