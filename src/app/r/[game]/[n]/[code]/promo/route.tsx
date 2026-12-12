import { ImageResponse } from "next/og";
import { promoLines } from "@/lib/promo";
import { cleanRef, sharerOf } from "@/lib/promoter";
import { parseResult } from "@/lib/share";
import { GOLD, INK, Plate, RED, cardAssets } from "@/lib/shareCard";
import { store } from "@/lib/store";

// "Cut a promo": the result as a backstage interview graphic (1080x1350, the 4:5 feed size).
// ?l= picks the line, ?s= the streak, ?by= the sharer's code (for their leaderboard name).
// Only fixed lines and numbers reach the image; the name is the one already on the leaderboards.
const W = 1080;
const H = 1350;
const GAMES = { five: "DAILY FIVE", ring: "RING", wordle: "WORDLE" };

export async function GET(req: Request, { params }: { params: Promise<{ game: string; n: string; code: string }> }) {
  const p = await params;
  const r = parseResult(p.game, p.n, p.code);
  if (!r) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const streak = Math.min(9999, Number(/^\d{1,4}$/.test(q.get("s") ?? "") ? q.get("s") : 0));
  const lines = promoLines(r, streak);
  const line = lines[Math.min(lines.length - 1, Math.max(0, Number(q.get("l")) || 0))];
  const ref = cleanRef(q.get("by"));
  const sharer = ref ? await sharerOf(ref) : null;
  const raw = sharer ? (await store.names([sharer]))[sharer] : null;
  const name = (raw ?? "").replace(/[^\p{L}\p{N} ._'-]/gu, "").trim().slice(0, 22) || "The challenger";
  const result = r.game === "ring" ? `${r.squares}/9 · RARITY ${r.rarity}` : r.game === "five" ? `${r.score} PTS` : `${r.solvedIn || "X"}/8`;
  const { bg, fonts } = await cardAssets();
  const len = line.main.length + line.kicker.length;
  const size = len > 110 ? 84 : len > 80 ? 96 : 112; // keeps the quote clear of the nameplate

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#10131b", position: "relative" }}>
        <img src={bg} width={1200 * 1.15} height={630 * 1.15} style={{ position: "absolute", top: 0, left: -(1200 * 1.15 - W) / 2, opacity: 0.35 }} alt="" />
        <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: W, height: H, background: "linear-gradient(180deg, rgba(16,19,27,0.55) 0%, #10131b 55%)" }} />
        <div style={{ display: "flex", position: "absolute", top: 60, left: 64, gap: 8 }}>
          <Plate bg={RED} color="#ffffff" font="Saira" size={34} pad="10px 22px">BACKSTAGE</Plate>
          <Plate bg="#1a1d24" color="#ffffff" font="Saira" size={34} pad="10px 22px">{`${GAMES[r.game]} · NO. ${r.number}`}</Plate>
        </div>
        <div style={{ display: "flex", flexDirection: "column", position: "absolute", top: 190, left: 72, width: W - 144 }}>
          <div style={{ display: "flex", fontFamily: "Teko", fontSize: 220, lineHeight: 0.7, color: GOLD, height: 120 }}>“</div>
          <div style={{ display: "flex", fontFamily: "Teko", fontSize: size, lineHeight: 0.92, color: "#ffffff" }}>{line.main.toUpperCase()}</div>
          <div style={{ display: "flex", fontFamily: "Teko", fontSize: size, lineHeight: 0.92, color: "#9aa6b8", marginTop: 26 }}>{line.kicker.toUpperCase()}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", position: "absolute", bottom: 70, left: -20 }}>
          <div style={{ display: "flex" }}>
            <Plate bg="#ffffff" color={INK} font="Teko" size={96} pad="8px 70px 0 90px">{name.toUpperCase()}</Plate>
          </div>
          <div style={{ display: "flex", marginTop: 4 }}>
            <Plate bg={GOLD} color={INK} font="Saira" size={32} pad="10px 50px 10px 90px">{`${result} · PLAYTHEPUSH.COM`}</Plate>
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
