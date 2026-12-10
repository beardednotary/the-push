// A short, server-rendered "what is this" block under each game. The games themselves render
// only after they read the player's saved progress, so without this the page Google fetches
// has no heading and no text about the game. It also tells a first-time visitor what they're
// playing and where the answers live.
import Link from "next/link";

const ABOUT = {
  five: {
    title: "Daily Five: daily wrestling trivia",
    body: "Five multiple-choice wrestling trivia questions, fifteen seconds each. Right answers score, and fast right answers score more. A new quiz drops every night at midnight Eastern, with a leaderboard and a daily belt.",
    links: [
      { href: "/yesterday", label: "Yesterday's answers" },
      { href: "/archive", label: "Every past quiz" },
      { href: "/ring", label: "Tonight's wrestling grid" },
    ],
  },
  ring: {
    title: "Immaculate Ring: the daily wrestling grid",
    body: "Nine squares, nine guesses. Name a wrestler who fits each square's row and column: a promotion, a title, a faction, a match type. Rarer picks rank higher. A new grid drops every night at midnight Eastern.",
    links: [
      { href: "/grid", label: "Grid guide: every category and who fits" },
      { href: "/archive", label: "Past grids and answers" },
      { href: "/ring/japan", label: "The puroresu grid" },
    ],
  },
  ringjp: {
    title: "Immaculate Ring Japan: the daily puroresu grid",
    body: "The wrestling grid for puroresu fans: New Japan, All Japan, NOAH, IWGP, Triple Crown, GHC, G1 Climax and more. Nine squares, nine guesses, rarer picks rank higher. A new grid every night.",
    links: [
      { href: "/ring", label: "The main wrestling grid" },
      { href: "/grid", label: "Grid guide" },
      { href: "/archive", label: "Past grids and answers" },
    ],
  },
  wordle: {
    title: "Wrestling Wordle: guess the wrestler",
    body: "One mystery wrestler, eight guesses. Every guess shows how close you are: promotions, era, world titles, Royal Rumble and main event history, faction. A new wrestler every night at midnight Eastern.",
    links: [
      { href: "/archive", label: "Past Wrestling Wordle answers" },
      { href: "/five", label: "Tonight's trivia quiz" },
      { href: "/ring", label: "Tonight's wrestling grid" },
    ],
  },
} as const;

export function GameAbout({ game }: { game: keyof typeof ABOUT }) {
  const a = ABOUT[game];
  return (
    <section className="wrap game-about">
      <h1>{a.title}</h1>
      <p>{a.body}</p>
      <ul>
        {a.links.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>{l.label}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
