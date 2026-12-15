import Link from "next/link";

type Tone = "white" | "red" | "gold" | "dark" | "clock" | "tape";

export function Plate({ tone, children, className = "" }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={`plate ${tone} ${className}`}>
      <span>{children}</span>
    </span>
  );
}

/** Top-left score bug: logo, LIVE, and a context plate (issue number or clock). Replays of past cards drop LIVE. */
export function Bug({ children, live = true }: { children?: React.ReactNode; live?: boolean }) {
  return (
    <header className="wrap bug">
      <Link href="/" aria-label="The Push home">
        <Plate tone="white">THE PUSH</Plate>
      </Link>
      {live && (
        <Plate tone="red">
          <i className="dot" aria-hidden /> Live
        </Plate>
      )}
      {children}
    </header>
  );
}

export function Ticker() {
  const items = (
    <>
      <Link href="/wordle">Opening contest · Wrestling Wordle · Guess the wrestler in 8</Link>
      <Link href="/five">Mid-card · Daily Five · 5 questions, 15 seconds each</Link>
      <Link href="/ring">Main event · Immaculate Ring · 9 squares, 9 guesses</Link>
      <Link href="/gauntlet">Bonus match · The Gauntlet · Name them all in 60 seconds</Link>
      <Link href="/titles">Championships · Daily and weekly belts for both games</Link>
      <Link href="/yesterday">Post-show · Yesterday&apos;s answers and the Ring answer key</Link>
      <span>New card every night at midnight Eastern</span>
    </>
  );
  return (
    <div className="ticker" role="marquee" aria-label="Tonight on The Push">
      <span className="tag">Tonight</span>
      <span className="crawl">
        {items}
        {items}
      </span>
    </div>
  );
}
