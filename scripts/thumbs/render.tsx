import React from "react";
// Directory thumbnails (600x400) for alldle, dles.gg etc. Run: npx tsx --tsconfig scripts/thumbs/tsconfig.json scripts/thumbs/render.tsx
import { ImageResponse } from "next/og";
import { writeFile } from "node:fs/promises";
import { GOLD, INK, Plate, RED, cardAssets } from "../../src/lib/shareCard";

const W = 600, H = 400, GREEN = "#22d17a", STEEL = "#2f3646";

const tile = (t: string, c: string, arrow = "") => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: 100, height: 88, background: "#151a26", border: `2px solid ${c === "n" ? "#262b38" : c === "g" ? GREEN : GOLD}`, boxShadow: `inset 0 -7px 0 ${c === "g" ? GREEN : c === "y" ? GOLD : "#2a3040"}`, fontFamily: "Teko", fontSize: 40, color: c === "n" ? "#7d8799" : "#fff", lineHeight: 1 }}>
    {t}{arrow ? <div style={{ display: "flex", width: 0, height: 0, marginTop: 2, borderLeft: "9px solid transparent", borderRight: "9px solid transparent", borderBottom: `12px solid ${GOLD}` }} /> : null}
  </div>
);

const grid = (accent: string, filled: number[]) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
    {[0, 1, 2].map((r) => (
      <div key={r} style={{ display: "flex", gap: 6 }}>
        {[0, 1, 2].map((c) => {
          const on = filled.includes(r * 3 + c);
          return <div key={c} style={{ display: "flex", width: 54, height: 54, alignItems: "center", justifyContent: "center", background: on ? accent : "#10131b", border: `2px solid ${on ? accent : STEEL}`, fontFamily: "Teko", fontSize: 44, color: on ? INK : STEEL }}>{on ? "" : "?"}</div>;
        })}
      </div>
    ))}
  </div>
);

const GAMES: Record<string, { title: string[]; tag: string; accent: string; line: string; art: React.ReactElement }> = {
  wordle: { title: ["WRESTLING", "WORDLE"], tag: "GUESS THE WRESTLER", accent: GOLD, line: "WHO IS IT?",
    art: <div style={{ display: "flex", gap: 6 }}>{tile("WWE", "g")}{tile("'90S", "y")}{tile("USA", "g")}{tile("HEEL", "n")}{tile("6×", "y")}</div> },
  ring: { title: ["IMMACULATE", "RING"], tag: "THE DAILY GRID", accent: GOLD, line: "CAN YOU FILL IT?", art: grid(GOLD, [0, 4, 5]) },
  japan: { title: ["RING", "JAPAN"], tag: "THE PURORESU GRID", accent: RED, line: "CAN YOU FILL IT?", art: grid(RED, [1, 3, 8]) },
  five: { title: ["DAILY", "FIVE"], tag: "WRESTLING TRIVIA", accent: GOLD, line: "5 QUESTIONS · 15 SEC",
    art: (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: 230 }}>
        <div style={{ display: "flex", gap: 6 }}>{[GREEN, GREEN, RED, STEEL, STEEL].map((c, i) => <div key={i} style={{ display: "flex", flex: 1, height: 14, background: c }} />)}</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 120, background: "#151a26", borderLeft: `6px solid ${GOLD}`, fontFamily: "Teko", fontSize: 110, color: GOLD, lineHeight: 1 }}>0:15</div>
      </div>
    ) },
};

(async () => {
  const { fonts } = await cardAssets();
  for (const [key, g] of Object.entries(GAMES)) {
    const img = new ImageResponse(
      <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: INK, padding: "26px 30px", borderBottom: `8px solid ${g.accent}` }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Plate bg="#ffffff" color={INK} font="Teko" size={34} pad="2px 16px">THE PUSH</Plate>
          <Plate bg={g.accent} color={g.accent === RED ? "#fff" : INK} font="Saira" size={16} pad="8px 14px">{g.tag}</Plate>
        </div>
        {key === "wordle" ? (
          <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center", gap: 14 }}>
            <div style={{ display: "flex", fontFamily: "Teko", fontSize: 78, color: "#fff", lineHeight: 0.85 }}>{g.title.join(" ")}</div>
            {g.art}
          </div>
        ) : (
          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {g.title.map((t) => <div key={t} style={{ display: "flex", fontFamily: "Teko", fontSize: g.title[0].length > 9 ? 66 : 92, color: "#fff", lineHeight: 0.85 }}>{t}</div>)}
            </div>
            {g.art}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Plate bg={RED} color="#fff" font="Saira" size={18} pad="8px 16px">{g.line}</Plate>
          <div style={{ display: "flex", fontFamily: "Teko", fontSize: 34, color: "#fff" }}>PLAYTHEPUSH.COM</div>
        </div>
      </div>,
      { width: W, height: H, fonts },
    );
    await writeFile(`art/thumbs/${key}.png`, Buffer.from(await img.arrayBuffer()));
    console.log("wrote", key);
  }
})();
