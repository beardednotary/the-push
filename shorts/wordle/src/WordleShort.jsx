// A past Wrestling Wordle answer as a 9:16 "guess the wrestler" Short, in the same Broadcast look as
// the Daily Five Shorts: five clues land one at a time, vague to specific, then the reveal and the end card.
// The first frame is complete (hook plus clue 1), so a scroller sees the game before deciding to stay.
// Everything sits inside the area YouTube, Reels and TikTok leave clear: nothing below ~1460px.
import { AbsoluteFill, Html5Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT } from "../../src/theme.js";
import { Plate, chromeText } from "../../src/FiveShort.jsx";

/** Frame numbers for each beat. */
export function wordleTimeline(fps, clues = 5, clueSeconds = 2.4) {
  const step = Math.round(clueSeconds * fps);
  const reveal = clues * step + Math.round(0.5 * fps); // the last clue gets a full beat, plus a breath
  const end = reveal + 3 * fps;
  return { step, reveal, end, total: end + 2 * fps };
}

const nameSize = (name) => (name.length <= 8 ? 170 : name.length <= 12 ? 140 : name.length <= 16 ? 118 : 100);
// uppercase, but decades keep a small s ('90s, 2010s)
const caps = (s) => s.toUpperCase().replace(/(\d)S\b/g, "$1s");
const clueSize = (text) => (text.length <= 22 ? 54 : text.length <= 30 ? 46 : 40);

export function WordleShort({ a, clueSeconds = 2.4 }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = wordleTimeline(fps, a.clues.length, clueSeconds);
  const shown = Math.min(a.clues.length, Math.floor(frame / T.step) + 1);
  const revealed = frame >= T.reveal;
  const pop = spring({ frame: frame - T.reveal, fps, config: { damping: 14, stiffness: 160 } });

  return (
    <AbsoluteFill style={{ background: C.ink, fontFamily: FONT.saira, color: C.text }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 45% at 50% -5%, rgba(59,74,107,0.75), rgba(7,8,11,0) 70%)" }} />
      <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(-14deg, rgba(255,255,255,0.028) 0 2px, transparent 2px 9px)" }} />

      {/* score bug, with the clue count where the Five has its clock */}
      <div style={{ position: "absolute", top: 170, left: 64, right: 64, display: "flex", alignItems: "stretch", gap: 8 }}>
        <Plate bg="#ffffff" color={C.ink} style={{ fontFamily: FONT.teko, fontWeight: 700, fontSize: 72, lineHeight: 1, padding: "10px 28px 2px" }}>
          THE PUSH
        </Plate>
        <Plate bg={C.gold} color={C.ink} style={{ fontWeight: 800, fontSize: 34, padding: "0 24px", letterSpacing: "0.02em" }}>
          WRESTLING WORDLE
        </Plate>
        <div style={{ flex: 1 }} />
        <Plate
          bg={revealed ? C.green : C.plate}
          color={revealed ? C.ink : C.gold}
          style={{ fontFamily: FONT.teko, fontWeight: 600, fontSize: 64, lineHeight: 1, padding: "12px 24px 0", justifyContent: "center" }}
        >
          {revealed ? "ANSWER" : `CLUE ${shown}/${a.clues.length}`}
        </Plate>
      </div>

      <div style={{ position: "absolute", top: 300, bottom: 470, left: 70, right: 110, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 }}>
        {/* the hook, then the name in its place */}
        <div style={{ display: "flex", alignItems: "center", gap: 26, marginBottom: 14, minHeight: 190 }}>
          {revealed ? (
            <div style={{ transform: `scale(${0.85 + 0.15 * Math.min(1, pop)})`, transformOrigin: "left center", display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontWeight: 800, fontSize: 40, color: C.green, letterSpacing: "0.04em", marginLeft: 12 }}>IT&apos;S</div>
              <Plate bg="#ffffff" color={C.ink} style={{ fontFamily: FONT.teko, fontWeight: 700, fontSize: nameSize(a.name), lineHeight: 1, padding: "18px 36px 0", marginLeft: 10, whiteSpace: "nowrap" }}>
                {a.name.toUpperCase()}
              </Plate>
            </div>
          ) : (
            <>
              <Plate bg={C.gold} color={C.ink} style={{ fontFamily: FONT.teko, fontWeight: 700, fontSize: 150, lineHeight: 1, padding: "16px 34px 0", marginLeft: 10, whiteSpace: "nowrap" }}>
                WHO IS IT?
              </Plate>
              <div style={{ fontWeight: 800, fontSize: 44, lineHeight: 1.02, letterSpacing: "0.03em", whiteSpace: "nowrap" }}>
                5 CLUES.
                <br />
                NAME THEM.
              </div>
            </>
          )}
        </div>

        {/* the five clues: landed ones lit, the newest edged gold, the rest waiting */}
        {a.clues.map((c, i) => {
          const landed = i < shown;
          const newest = !revealed && i === shown - 1;
          // clue 1 is there from frame 0, so the first frame is complete
          const s = i === 0 ? 1 : spring({ frame: frame - i * T.step, fps, config: { damping: 200 }, durationInFrames: 10 });
          return (
            <div
              key={i}
              style={{
                height: 124,
                display: "flex",
                alignItems: "center",
                background: newest ? "rgba(255,212,0,0.12)" : C.plate,
                borderLeft: `12px solid ${newest ? C.gold : revealed ? C.green : C.steel}`,
                transform: `skewX(-10deg) translateX(${landed ? (1 - s) * 60 : 0}px)`,
                opacity: landed ? 0.35 + 0.65 * s : 0.35,
              }}
            >
              <div style={{ transform: "skewX(10deg)", display: "flex", alignItems: "center", width: "100%" }}>
                <div style={{ width: 96, textAlign: "center", fontFamily: FONT.teko, fontWeight: 600, fontSize: 80, lineHeight: 1, paddingTop: 10, color: landed ? C.gold : C.textDim }}>
                  {i + 1}
                </div>
                <div style={{ flex: 1, fontWeight: 700, fontSize: landed ? clueSize(c.text) : 44, letterSpacing: "0.01em", color: landed ? C.text : C.textDim, paddingRight: 24, lineHeight: 1.05 }}>
                  {landed ? caps(c.text) : "?"}
                </div>
              </div>
            </div>
          );
        })}

        <div style={{ marginTop: 14, fontWeight: 800, fontSize: 40, letterSpacing: "0.03em", color: revealed ? C.text : C.textDim, textAlign: "center" }}>
          {revealed ? "WHICH CLUE DID YOU GET IT ON?" : "GOT IT EARLY? SAY WHICH CLUE"}
        </div>
      </div>

      {frame >= T.end && <EndCard frame={frame - T.end} fps={fps} />}

      {/* sound: a tick for each clue (a beep for the last), a sting on the reveal, a hit on the end card */}
      {a.clues.map((_c, i) => (
        <Sequence key={i} from={i * T.step} durationInFrames={fps}>
          <Html5Audio src={staticFile(i === a.clues.length - 1 ? "sfx/beep.wav" : "sfx/tick.wav")} volume={i === a.clues.length - 1 ? 0.7 : 0.5} />
        </Sequence>
      ))}
      <Sequence from={T.reveal} durationInFrames={fps}>
        <Html5Audio src={staticFile("sfx/reveal.wav")} volume={0.8} />
      </Sequence>
      <Sequence from={T.end} durationInFrames={fps}>
        <Html5Audio src={staticFile("sfx/hit.wav")} volume={0.7} />
      </Sequence>
    </AbsoluteFill>
  );
}

function EndCard({ frame, fps }) {
  const p = interpolate(frame, [0, 9], [100, 0], { extrapolateRight: "clamp" });
  const up = (d) => {
    const s = spring({ frame: frame - d, fps, config: { damping: 200 }, durationInFrames: 12 });
    return { opacity: s, transform: `translateY(${(1 - s) * 30}px)` };
  };
  return (
    <AbsoluteFill style={{ clipPath: `inset(0 ${p}% 0 0)`, background: C.ink }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 45% at 50% 30%, rgba(59,74,107,0.7), rgba(7,8,11,0) 70%)" }} />
      <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(-14deg, rgba(255,255,255,0.028) 0 2px, transparent 2px 9px)" }} />
      <div style={{ position: "absolute", top: 380, left: 70, right: 70, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 26 }}>
        <div style={{ ...up(3), fontWeight: 800, fontSize: 40, color: C.gold, letterSpacing: "0.04em" }}>A NEW MYSTERY WRESTLER EVERY NIGHT</div>
        <div style={{ ...up(6), fontFamily: FONT.teko, fontWeight: 700, fontSize: 200, lineHeight: 0.86, ...chromeText, paddingTop: 20 }}>
          PLAY WRESTLING
          <br />
          WORDLE
        </div>
        <div style={{ ...up(10), fontWeight: 700, fontSize: 40, color: C.text }}>8 GUESSES · NEW AT MIDNIGHT ET · FREE</div>
        <div style={{ ...up(14), marginTop: 30 }}>
          <Plate bg="#ffffff" color={C.ink} style={{ fontFamily: FONT.teko, fontWeight: 700, fontSize: 116, lineHeight: 1, padding: "16px 44px 4px" }}>
            PLAYTHEPUSH.COM
          </Plate>
        </div>
        <div style={{ ...up(18), marginTop: 24, fontWeight: 700, fontSize: 34, color: C.textDim, letterSpacing: "0.03em" }}>
          PLUS THE DAILY FIVE AND THE IMMACULATE RING
        </div>
      </div>
    </AbsoluteFill>
  );
}
