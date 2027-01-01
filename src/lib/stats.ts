// Anonymous daily tallies: how many games started, finished and got shared.
// One counter hash per day ("stats:YYYY-MM-DD"); no player IDs, nothing per person.
import { addDays } from "./day";
import { store } from "./store";

export const STAT_EVENTS = [
  "five:start",
  "five:start_untimed",
  "five:finish",
  "five:share",
  "five:share_tap", // tapped Share, whether or not they went through with it
  "ring:start",
  "ring:finish",
  "ring:share",
  "ring:share_tap",
  "ringjp:start",
  "ringjp:finish",
  "ringjp:share",
  "ringjp:share_tap",
  "wordle:view", // opened tonight's Wordle without having guessed yet
  "wordle:starter", // made the first guess with a one-tap starter instead of searching
  "wordle:start",
  "wordle:finish",
  "wordle:share",
  "wordle:share_tap",
  "five:story", // shared the 9:16 story image
  "five:story_tap",
  "ring:story",
  "ring:story_tap",
  "wordle:story",
  "wordle:story_tap",
  "five:promo", // shared or saved a "Cut a promo" image
  "five:promo_tap",
  "ring:promo",
  "ring:promo_tap",
  "ringjp:promo",
  "ringjp:promo_tap",
  "wordle:promo",
  "wordle:promo_tap",
  "five:promo_open", // opened "Cut a promo" (saw the graphic), whether or not they shared it
  "ring:promo_open",
  "ringjp:promo_open",
  "wordle:promo_open",
  "backstage:show", // the sign-in segment after a game (badge waiting or streak at stake)
  "backstage:signin",
  // someone opened a shared link (utm_source=share), by the game or poll that sent it
  "five:arrive",
  "ring:arrive",
  "ringjp:arrive",
  "wordle:arrive",
  "poll:arrive",
  "poll:vote",
  "remind:on",
  "remind:email_signup", // asked for the email reminder (confirmations are counted on the server as "remind:email")
  "league:create", // counted on the server when a friend league starts
  "league:join", // a player joined someone else's league (the owner's own join isn't counted)
  // hints: Ring's Tag in (initials) and Ref's count, the Five's 50/50
  "ring:hint_tag",
  "ring:hint_ref",
  "ringjp:hint_tag",
  "ringjp:hint_ref",
  "five:fifty",
  // replays of past cards (the last two nights for everyone, older ones signed-in only); they count here and nowhere else: no streaks, boards, belts or players
  "wordle:replay_start",
  "wordle:replay_finish",
  "ring:replay_start",
  "ring:replay_finish",
  "archive:signin_tap", // a signed-out player tapped a locked replay and went to sign in
  // custom Wordle challenges (creating one is counted on the server as "challenge:create")
  "challenge:make_tap", // tapped Make your own
  "challenge:post_tap", // the creator tapped Post the challenge
  "challenge:post",
  "challenge:view", // opened a challenge link
  "challenge:start",
  "challenge:finish",
  "challenge:share_tap", // a player shared their result back
  "challenge:share",
  "challenge:arrive",
  // the whole-card share, once all three games are done
  "card:share_tap",
  "card:share",
  "card:arrive",
  "support:tap", // tapped Buy me a coffee after finishing the card
  // tapped the next game on tonight's card: in the finish moment, or on the results page
  "next:popup",
  "next:results",
  // visits from our own posts and profiles (utm_source on the link), once per tab session
  "from:bluesky",
  "from:x",
  "from:youtube",
  "from:instagram",
  "from:threads",
  "from:facebook",
  // a new player tapped Follow on the network they came from (instead of a reminder)
  "follow:threads",
  "follow:bluesky",
  "follow:instagram",
  "follow:facebook",
  "follow:x",
  "follow:youtube",
  "from:reddit",
  "from:discord",
] as const;
// Also counted, but only by the server (not postable here): "ring:dispute", a player disputing a rejected Ring guess.
export type StatEvent = (typeof STAT_EVENTS)[number];

export const statsKey = (day: string) => `stats:${day}`;

export function countStat(day: string, field: string) {
  return store.incr(statsKey(day), field);
}

/**
 * Count a finishing player once per day, and note whether they first played on an earlier day.
 * A player whose first day was yesterday also counts as "came_back" on yesterday's row: of that
 * night's new players, how many returned the next day.
 */
export async function countPlayer(day: string, playerId: string) {
  const first = await store.firstSeen(playerId, day);
  if (await store.addOnce(`players:${day}`, playerId)) {
    await countStat(day, "players");
    if (first < day) await countStat(day, "returning");
    const yesterday = addDays(day, -1);
    if (first === yesterday) await countStat(yesterday, "came_back");
  }
}

export function readStats(day: string) {
  return store.counts(statsKey(day));
}
