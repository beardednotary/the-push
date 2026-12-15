// The Gauntlet: three rounds, sixty seconds each. Name as many wrestlers as you can who fit the
// round's category; one wrong name ends the round. The categories come from the Ring's data, so
// a fix to the Ring (a curation tag, an accepted dispute) fixes the Gauntlet too.
import { puzzleNumber } from "./day";
import { ringOverrides } from "./disputes";
import { criterion, getWrestler, wrestlersWith, type Criterion, type Overrides, type Wrestler } from "./ring";
import { hashString, mulberry32, shuffled } from "./rng";

import { CLEAR_BONUS, type Round } from "./gauntletRules";
export { CLEAR_BONUS, ROUNDS, ROUND_SECONDS, type Round } from "./gauntletRules";

// Each round draws from its own shelf, small to big. Only categories the data is sure about:
// belts, factions and big-match records. Birthplaces, eras and life outside the ring have too
// many gaps for a game where one "wrong" name ends the round.
const TIERS: string[][] = [
  ["ministry", "judgmentDay", "dx", "universal", "aewChamp", "nexus", "elite", "horsemen"],
  ["wcwChamp", "european", "nxtChamp", "cover", "bulletClub", "aewPpvMain", "whc", "ecwChamp", "rumble", "wmMain", "nwo"],
  ["hiac", "wweChamp", "twentyFourSeven", "hardcore", "cruiser", "tv", "womens", "ic", "us"],
];

// The round's question. Titles read "Name every X"; groups and records get their own line.
const PROMPT: Record<string, string> = {
  ministry: "Name members of the Ministry of Darkness",
  judgmentDay: "Name members of The Judgment Day",
  dx: "Name members of D-Generation X",
  nexus: "Name members of the Nexus",
  elite: "Name members of The Elite",
  horsemen: "Name members of the Four Horsemen",
  bulletClub: "Name members of Bullet Club",
  nwo: "Name members of the nWo",
  universal: "Name every WWE Universal Champion",
  aewChamp: "Name every AEW World Champion",
  wcwChamp: "Name every WCW World Heavyweight Champion",
  european: "Name every WWF/WWE European Champion",
  nxtChamp: "Name every NXT Champion",
  whc: "Name every WWE World Heavyweight Champion (the big gold belt or the 2023 title)",
  ecwChamp: "Name every ECW World Heavyweight Champion",
  wweChamp: "Name every WWF/WWE Champion",
  twentyFourSeven: "Name every WWE 24/7 Champion",
  hardcore: "Name every WWF/WWE or WCW Hardcore Champion",
  cruiser: "Name every Cruiserweight or Light Heavyweight Champion (WCW, WWE or NXT)",
  tv: "Name every WCW or ECW Television Champion",
  womens: "Name every WWE or NXT women's singles champion, Divas title included",
  ic: "Name every Intercontinental Champion",
  us: "Name every United States Champion (WCW or WWE)",
  cover: "Name the WWE SmackDown! and WWE 2K cover stars",
  aewPpvMain: "Name wrestlers who main-evented an AEW pay-per-view",
  rumble: "Name every Royal Rumble winner (men's or women's)",
  wmMain: "Name wrestlers who main-evented a WrestleMania night",
  hiac: "Name wrestlers who fought inside Hell in a Cell",
};

/** Tonight's three categories. Each shelf is shuffled once per pass and dealt a night at a time,
 *  so a category doesn't come back until its whole shelf has had a turn. */
export function gauntletCriteria(day: string): Criterion[] {
  const n = puzzleNumber(day);
  return TIERS.map((tier, t) => {
    const pass = Math.floor(n / tier.length);
    const order = shuffled(tier, mulberry32(hashString(`gauntlet:${t}:${pass}`)));
    return criterion(order[n % tier.length])!;
  });
}

export function answersFor(c: Criterion, extra?: Overrides): Wrestler[] {
  return wrestlersWith([c.id], extra);
}

/** What the page shows before a round starts: the question and how many names fit. */
export async function gauntletRounds(day: string): Promise<Round[]> {
  const extra = await ringOverrides();
  return gauntletCriteria(day).map((c) => ({ id: c.id, prompt: PROMPT[c.id] ?? `Name every ${c.label}`, detail: c.detail, count: answersFor(c, extra).length }));
}

/** Does this wrestler fit round r tonight? */
export async function gauntletCheck(day: string, round: number, wrestlerId: number): Promise<{ correct: boolean; wrestler?: Wrestler }> {
  const c = gauntletCriteria(day)[round];
  const w = getWrestler(wrestlerId);
  if (!c || !w) return { correct: false };
  const extra = await ringOverrides();
  return { correct: answersFor(c, extra).some((a) => a.id === w.id), wrestler: w };
}

/** A round as played: names in the order entered, stopping at the first wrong one. */
function playRound(answers: ReadonlySet<number>, ids: unknown[]): { found: number; cleared: boolean } {
  const seen = new Set<number>();
  for (const raw of ids.slice(0, answers.size + 1)) {
    const id = Number(raw);
    if (!answers.has(id)) break; // the wrong name ends the round
    seen.add(id);
  }
  return { found: seen.size, cleared: seen.size === answers.size && answers.size > 0 };
}

/** The server's score: one point a name, plus the bonus for each round cleared. */
export async function gauntletScore(day: string, rounds: unknown[]): Promise<{ score: number; found: number[] }> {
  const extra = await ringOverrides();
  const crits = gauntletCriteria(day);
  let score = 0;
  const found: number[] = [];
  crits.forEach((c, r) => {
    const ids = Array.isArray(rounds[r]) ? (rounds[r] as unknown[]) : [];
    const res = playRound(new Set(answersFor(c, extra).map((w) => w.id)), ids);
    found.push(res.found);
    score += res.found + (res.cleared ? CLEAR_BONUS : 0);
  });
  return { score, found };
}

/** After a finish: every name in each round, best known first. */
export async function gauntletAnswers(day: string): Promise<{ prompt: string; names: { id: number; name: string }[] }[]> {
  const extra = await ringOverrides();
  return gauntletCriteria(day).map((c) => ({ prompt: PROMPT[c.id] ?? `Name every ${c.label}`, names: answersFor(c, extra).map((w) => ({ id: w.id, name: w.name })) }));
}
