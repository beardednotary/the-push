import { ImageResponse } from "next/og";
import { creatorName, getChallenge, tauntOf } from "@/lib/challenge";
import { GOLD, INK, Plate, RED, cardAssets } from "@/lib/shareCard";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A Wrestling Wordle challenge on The Push";

// The link preview a group sees: who sent it and their (preset) trash talk. Never the answer.
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const c = await getChallenge((await params).code);
  const from = c ? (await creatorName(c)).toUpperCase() : "THE CHALLENGER";
  const taunt = c ? tauntOf(c) : "Name the mystery wrestler.";
  const { bg, fonts } = await cardAssets();
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: INK, position: "relative" }}>
        <img src={bg} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        <div style={{ display: "flex", flexDirection: "column", padding: "52px 60px 0 60px" }}>
          <div style={{ display: "flex", gap: 10 }}>
            <Plate bg="#ffffff" color={INK} font="Teko" size={58}>THE PUSH</Plate>
            <Plate bg={GOLD} color={INK} font="Saira" size={26} pad="18px 16px">WORDLE CHALLENGE</Plate>
          </div>
          <div style={{ display: "flex", marginTop: 34, color: "#9aa0ab", fontFamily: "Saira", fontSize: 26 }}>FROM</div>
          <div style={{ display: "flex", color: "#ffffff", fontFamily: "Teko", fontSize: 96, lineHeight: 1 }}>{from}</div>
          <div style={{ display: "flex", marginTop: 18, color: GOLD, fontFamily: "Teko", fontSize: 58, lineHeight: 1.05, maxWidth: 620 }}>
            “{taunt}”
          </div>
          <div style={{ display: "flex", marginTop: 30 }}>
            <Plate bg={RED} color="#ffffff" font="Saira" size={32} pad="12px 22px">NAME THE MYSTERY WRESTLER</Plate>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
