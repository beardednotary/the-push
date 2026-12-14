import { ImageResponse } from "next/og";
import { ringCard } from "@/lib/cards";
import { addDays, puzzleNumber, todayKey } from "@/lib/day";
import { GOLD, INK, Plate, RED, cardAssets } from "@/lib/shareCard";

// Tonight's (or a past) Immaculate Ring as an empty grid, for social posts: square 1200x1200,
// so the same picture works on Bluesky, X and Instagram. Never a future card.
const S = 1200;
const LAUNCH = "2026-10-16";

const clean = (s: string) => s.replace(/­/g, "").toUpperCase();

export async function GET(_req: Request, { params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const num = Number(n);
  if (!/^\d{1,5}$/.test(n) || num < 1 || num > puzzleNumber(todayKey())) return new Response("Not found", { status: 404 });
  const day = addDays(LAUNCH, num - 1);
  const grid = await ringCard(day);
  const { fonts } = await cardAssets();
  const head = 250; // the row-label column and the column-label row
  const cell = 236;
  const gap = 10;
  const label = (text: string, w: number, h: number, align: "center" | "flex-end") => (
    <div style={{ display: "flex", width: w, height: h, alignItems: "center", justifyContent: align, textAlign: align === "center" ? "center" : "right", fontFamily: "Saira", fontSize: text.length > 18 ? 30 : 36, lineHeight: 1.05, color: "#ffffff", padding: "0 10px" }}>
      {clean(text)}
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: S, height: S, background: INK, padding: "56px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Plate bg="#ffffff" color={INK} font="Teko" size={64} pad="4px 26px">THE PUSH</Plate>
          <Plate bg={GOLD} color={INK} font="Saira" size={30} pad="12px 22px">{`IMMACULATE RING · NO. ${num}`}</Plate>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, gap }}>
          <div style={{ display: "flex", gap }}>
            <div style={{ display: "flex", width: head, height: 120 }} />
            {grid.cols.map((c) => (
              <div key={c.id} style={{ display: "flex", background: "#1a1d24", borderBottom: `6px solid ${GOLD}` }}>
                {label(c.label, cell, 114, "center")}
              </div>
            ))}
          </div>
          {grid.rows.map((r) => (
            <div key={r.id} style={{ display: "flex", gap }}>
              <div style={{ display: "flex", background: "#1a1d24", borderRight: `6px solid ${GOLD}` }}>{label(r.label, head - 6, cell, "flex-end")}</div>
              {grid.cols.map((c) => (
                <div key={c.id} style={{ display: "flex", width: cell, height: cell, background: "#10131b", border: "3px solid #2f3646", alignItems: "center", justifyContent: "center", fontFamily: "Teko", fontSize: 120, color: "#2f3646" }}>
                  ?
                </div>
              ))}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 34 }}>
          <Plate bg={RED} color="#ffffff" font="Saira" size={34} pad="12px 26px">CAN YOU FILL IT?</Plate>
          <div style={{ display: "flex", fontFamily: "Teko", fontSize: 64, color: "#ffffff" }}>PLAYTHEPUSH.COM</div>
        </div>
      </div>
    ),
    { width: S, height: S, fonts, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
