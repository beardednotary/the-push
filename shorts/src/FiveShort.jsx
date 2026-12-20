// One Daily Five question as a 9:16 Short, in the site's "Broadcast" look (docs/DESIGN.md):
// question up front, a short clock with the big 3-2-1, answer reveal with how players
// answered, then the end card. Everything sits inside the area YouTube, Reels and TikTok
// leave clear: nothing below ~1460px or under the buttons on the right.
import { AbsoluteFill, Html5Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT, timeline } from "./theme.js";

const LETTERS = ["A", "B", "C", "D"];
// same repair as repairText in src/lib/cards.ts, for cards frozen before the fix
const clean = (s) => s.replace(/\s?[\u0080-\u009f]\d\d(?= (?:19|20)\d\d)/g, "").replace(/[\u0080-\u009f]/g, "\u2019");

export function Plate({ bg, color, children, style, skew = -14 }) {
  return (
    <div style={{ display: "inline-flex", background: bg, color, transform: `skewX(${skew}deg)`, ...style }}>
      <div style={{ transform: `skewX(${-skew}deg)`, display: "flex", alignItems: "center", gap: 12 }}>{children}</div>
    </div>
  );
}

export const chromeText = {
  backgroundImage: "linear-gradient(180deg, #ffffff 0%, #ffffff 42%, #b9c2d0 58%, #eef1f5 100%)",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
};

function questionSize(prompt) {
  const n = prompt.length;
  return n <= 45 ? 116 : n <= 65 ? 100 : n <= 85 ? 86 : 78; // a notch under the old sizes, to leave room for the big hook
}

export function FiveShort({ q, clockSeconds = 15 }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = timeline(clockSeconds, fps);
  const prompt = clean(q.prompt);
  const options = q.options.map(clean);
  const revealed = frame >= T.reveal;
  const hasStats = q.pctCorrect !== null && q.pctCorrect !== undefined;

  const elapsed = Math.max(0, frame - T.clockStart) / fps;
  const left = Math.max(0, clockSeconds - elapsed);
  const secs = revealed ? 0 : Math.ceil(left);
  const final3 = !revealed && frame >= T.clockStart && left <= 3;

  const pct = (o) => (hasStats && q.total ? Math.round((100 * q.picks[o]) / q.total) : null);
  // The hook is the first thing a scroller sees, so it's big and on screen from frame 0:
  // a plate with the number, and the rest of the line stacked beside it. "Only 40%" undersells it,
  // so "only" is kept for a quarter or less; up to half, it's how many got it wrong.
  const hard = hasStats && q.pctCorrect <= 50;
  const brutal = hasStats && q.pctCorrect <= 25;
  const hook = revealed
    ? hasStats
      ? { big: `${q.pctCorrect}%`, small: ["GOT IT", "RIGHT"], bg: hard ? C.red : C.green, fg: hard ? "#ffffff" : C.ink }
      : { big: "ANSWER", small: ["DID YOU", "GET IT?"], bg: C.green, fg: C.ink }
    : brutal
      ? { big: `ONLY ${q.pctCorrect}%`, small: ["OF PLAYERS", "GOT THIS"], bg: C.gold, fg: C.ink }
      : hard
      ? { big: `${100 - q.pctCorrect}%`, small: ["OF PLAYERS", "GOT IT WRONG"], bg: C.red, fg: "#ffffff" }
      : { big: `${clockSeconds} SECONDS`, small: ["CAN YOU", "GET IT?"], bg: C.gold, fg: C.ink };
  const revealPop = spring({ frame: frame - T.reveal, fps, config: { damping: 14, stiffness: 160 } });

  return (
    <AbsoluteFill style={{ background: C.ink, fontFamily: FONT.saira, color: C.text }}>
      {/* studio: navy key light from above and faint diagonal scan rules */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 45% at 50% -5%, rgba(59,74,107,0.75), rgba(7,8,11,0) 70%)" }} />
      <AbsoluteFill
        style={{ backgroundImage: "repeating-linear-gradient(-14deg, rgba(255,255,255,0.028) 0 2px, transparent 2px 9px)" }}
      />

      {/* score bug */}
      <div style={{ position: "absolute", top: 170, left: 64, right: 64, display: "flex", alignItems: "stretch", gap: 8 }}>
        <Plate bg="#ffffff" color={C.ink} style={{ fontFamily: FONT.teko, fontWeight: 700, fontSize: 72, lineHeight: 1, padding: "10px 28px 2px" }}>
          THE PUSH
        </Plate>
        <Plate bg={C.gold} color={C.ink} style={{ fontWeight: 800, fontSize: 34, padding: "0 24px", letterSpacing: "0.02em" }}>
          DAILY FIVE · NO. {q.n}
        </Plate>
        <div style={{ flex: 1 }} />
        <Plate
          bg={final3 ? C.red : C.plate}
          color={final3 ? "#ffffff" : C.gold}
          style={{
            fontFamily: FONT.teko,
            fontWeight: 600,
            fontSize: 84,
            lineHeight: 1,
            padding: "8px 26px 0",
            minWidth: 150,
            justifyContent: "center",
            transform: `skewX(-14deg) scale(${final3 ? 1 + 0.08 * Math.max(0, 1 - ((frame - T.clockStart) % fps) / 6) : 1})`,
          }}
        >
          <span style={{ minWidth: 98, textAlign: "center" }}>0:{String(secs).padStart(2, "0")}</span>
        </Plate>
      </div>

      {/* the question and its four lower-thirds */}
      <div
        style={{
          position: "absolute",
          top: 300,
          bottom: 470,
          left: 70,
          right: 130,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 26,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 26,
            marginBottom: 10,
            transform: revealed ? `scale(${0.92 + 0.08 * Math.min(1, revealPop)})` : undefined,
            transformOrigin: "left center",
          }}
        >
          <Plate bg={hook.bg} color={hook.fg} style={{ fontFamily: FONT.teko, fontWeight: 700, fontSize: hook.big.length > 8 ? 118 : 150, lineHeight: 1, padding: "16px 34px 0", marginLeft: 10, whiteSpace: "nowrap" }}>
            {hook.big}
          </Plate>
          <div style={{ fontWeight: 800, fontSize: 46, lineHeight: 1.02, letterSpacing: "0.03em", color: C.text, whiteSpace: "nowrap" }}>
            {hook.small[0]}
            <br />
            {hook.small[1]}
          </div>
        </div>
        <div
          style={{
            fontFamily: FONT.teko,
            fontWeight: 600,
            fontSize: questionSize(prompt),
            lineHeight: 0.95,
            textTransform: "uppercase",
            ...chromeText,
            paddingBottom: 6,
          }}
        >
          {prompt}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 14 }}>
          {options.map((o, i) => {
            const right = i === q.answer;
            const p = pct(i);
            const fill = revealed && p !== null ? interpolate(frame, [T.reveal + 6, T.reveal + 26], [0, p], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
            const edge = revealed ? (right ? C.green : C.steel) : C.steel;
            return (
              <div key={i} style={{ opacity: revealed && !right ? 0.45 : 1 }}>
                <div
                  style={{
                    position: "relative",
                    height: 112,
                    display: "flex",
                    alignItems: "center",
                    background: revealed && right ? "rgba(34,209,122,0.16)" : C.plate,
                    borderLeft: `12px solid ${edge}`,
                    transform: "skewX(-10deg)",
                    overflow: "hidden",
                  }}
                >
                  {fill > 0 && (
                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${fill}%`, background: right ? "rgba(34,209,122,0.32)" : "rgba(59,74,107,0.55)" }} />
                  )}
                  <div style={{ position: "relative", transform: "skewX(10deg)", display: "flex", alignItems: "center", width: "100%" }}>
                    <div style={{ width: 96, textAlign: "center", fontFamily: FONT.teko, fontWeight: 600, fontSize: 80, lineHeight: 1, paddingTop: 10, color: revealed && right ? C.green : C.gold }}>
                      {LETTERS[i]}
                    </div>
                    <div style={{ flex: 1, fontWeight: 700, fontSize: o.length > 20 ? 44 : 52, textTransform: "uppercase", letterSpacing: "0.01em" }}>{o}</div>
                    {revealed && p !== null && (
                      <div style={{ fontFamily: FONT.teko, fontWeight: 600, fontSize: 64, lineHeight: 1, paddingTop: 8, marginRight: 30, color: right ? C.green : C.textDim }}>{p}%</div>
                    )}
                    {revealed && right && p === null && (
                      <div style={{ fontWeight: 800, fontSize: 34, marginRight: 30, color: C.green, transform: `scale(${Math.min(1, revealPop)})` }}>ANSWER</div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {/* the clock draining under the options */}
        <div style={{ height: 18, background: C.plate, transform: "skewX(-14deg)", marginTop: 10, opacity: revealed ? 0 : 1 }}>
          <div style={{ height: "100%", width: `${(100 * left) / clockSeconds}%`, background: final3 ? C.red : C.gold }} />
        </div>
      </div>

      {/* the big chrome 3, 2, 1: pops in at each second and fades before the next */}
      {final3 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <div
            style={{
              fontFamily: FONT.teko,
              fontWeight: 700,
              fontSize: 640,
              lineHeight: 1,
              ...chromeText,
              filter: "drop-shadow(0 12px 40px rgba(0,0,0,0.85))",
              opacity: interpolate(left % 1, [0.25, 0.6, 1], [0, 1, 1]),
              transform: `scale(${1 + 0.25 * Math.max(0, (left % 1) - 0.7) / 0.3})`,
            }}
          >
            {secs}
          </div>
        </AbsoluteFill>
      )}

      {/* end card */}
      {frame >= T.end && <EndCard frame={frame - T.end} fps={fps} />}

      {/* sound: a tick a second, beeps for 3-2-1, a sting on the reveal, a hit on the end card */}
      {Array.from({ length: clockSeconds }, (_, s) => (
        <Sequence key={s} from={T.clockStart + s * fps} durationInFrames={fps}>
          <Html5Audio src={staticFile(clockSeconds - s <= 3 ? "sfx/beep.wav" : "sfx/tick.wav")} volume={clockSeconds - s <= 3 ? 0.7 : 0.45} />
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
        <div style={{ ...up(3), fontWeight: 800, fontSize: 40, color: C.gold, letterSpacing: "0.04em" }}>NEW CARD EVERY NIGHT AT MIDNIGHT ET</div>
        <div style={{ ...up(6), fontFamily: FONT.teko, fontWeight: 700, fontSize: 210, lineHeight: 0.86, ...chromeText, paddingTop: 20 }}>
          PLAY THE
          <br />
          DAILY FIVE
        </div>
        <div style={{ ...up(10), fontWeight: 700, fontSize: 40, color: C.text }}>5 QUESTIONS · 15 SECONDS EACH · FREE</div>
        <div style={{ ...up(14), marginTop: 30 }}>
          <Plate bg="#ffffff" color={C.ink} style={{ fontFamily: FONT.teko, fontWeight: 700, fontSize: 116, lineHeight: 1, padding: "16px 44px 4px" }}>
            PLAYTHEPUSH.COM
          </Plate>
        </div>
        <div style={{ ...up(18), marginTop: 24, fontWeight: 700, fontSize: 34, color: C.textDim, letterSpacing: "0.03em" }}>
          PLUS WRESTLING WORDLE AND THE IMMACULATE RING
        </div>
      </div>
    </AbsoluteFill>
  );
}
