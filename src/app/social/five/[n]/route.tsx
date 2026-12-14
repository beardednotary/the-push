import { ImageResponse } from "next/og";
import { fiveCard } from "@/lib/cards";
import { addDays, puzzleNumber, todayKey } from "@/lib/day";
import { GOLD, INK, Plate, RED, cardAssets } from "@/lib/shareCard";
import { fiveTeaserIndex } from "@/lib/social";

// The Daily Five's social post image: one question from the night before (never tonight's),
// with its four options and no answer, square 1200x1200. Players answer in the replies.
const S = 1200;
const LAUNCH = "2026-10-16";
const LETTERS = ["A", "B", "C", "D"];

export async function GET(_req: Request, { params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const num = Number(n);
  if (!/^\d{1,5}$/.test(n) || num < 2 || num > puzzleNumber(todayKey())) return new Response("Not found", { status: 404 });
  const day = addDays(LAUNCH, num - 1);
  const q = (await fiveCard(addDays(day, -1)))[fiveTeaserIndex(day)];
  const { fonts } = await cardAssets();
  const size = q.prompt.length > 90 ? 70 : q.prompt.length > 60 ? 84 : 96;
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: S, height: S, background: INK, padding: "56px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Plate bg="#ffffff" color={INK} font="Teko" size={64} pad="4px 26px">THE PUSH</Plate>
          <Plate bg={GOLD} color={INK} font="Saira" size={30} pad="12px 22px">{`DAILY FIVE · NO. ${num - 1}`}</Plate>
        </div>
        <div style={{ display: "flex", marginTop: 50, fontFamily: "Saira", fontSize: 30, color: "#9aa0ab" }}>FROM LAST NIGHT&apos;S FIVE · 15 SECONDS</div>
        <div style={{ display: "flex", marginTop: 14, fontFamily: "Teko", fontSize: size, lineHeight: 0.95, color: "#ffffff" }}>{q.prompt.toUpperCase()}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 40 }}>
          {q.options.map((o, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", background: "#1a1d24", borderLeft: `8px solid ${GOLD}`, height: 92 }}>
              <div style={{ display: "flex", width: 80, justifyContent: "center", fontFamily: "Teko", fontSize: 64, color: GOLD }}>{LETTERS[i]}</div>
              <div style={{ display: "flex", fontFamily: "Saira", fontSize: o.length > 28 ? 32 : 40, color: "#ffffff" }}>{o.toUpperCase()}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto" }}>
          <Plate bg={RED} color="#ffffff" font="Saira" size={34} pad="12px 26px">REPLY WITH YOUR ANSWER</Plate>
          <div style={{ display: "flex", fontFamily: "Teko", fontSize: 64, color: "#ffffff" }}>PLAYTHEPUSH.COM</div>
        </div>
      </div>
    ),
    { width: S, height: S, fonts, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
