import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";
import { FLAIR, flairs, setFlair } from "@/lib/flair";
import { auth } from "@/auth";
import { isAdmin } from "@/lib/admin";
import { postInstagram } from "@/lib/instagram";
import { postThreads } from "@/lib/threads";
import { Bug, Plate } from "@/components/Chrome";
import { addDays, puzzleNumber, todayKey } from "@/lib/day";
import { disputeGroups, settleDispute, undoAccept } from "@/lib/disputes";
import { acceptFix, dismissFix, reviewFixes, syncRepoTags } from "@/lib/fixes";
import { sheetHookOn } from "@/lib/sheet";
import { pollFor, pollsLeft, writeIns } from "@/lib/polls";
import { signInHref } from "@/lib/redirect";
import { readStats } from "@/lib/stats";
import { FOLLOW_SOURCES, SOCIAL_SOURCES } from "@/lib/share";
import { SOCIAL_LABEL, socialPosts, type SocialGame } from "@/lib/social";
import { store } from "@/lib/store";

const SOCIAL_TIME: Record<SocialGame, string> = { wordle: "9am", five: "1pm", ring: "7pm" };

export const dynamic = "force-dynamic";
export const maxDuration = 60; // the Instagram button waits for Instagram to fetch the image
export const metadata: Metadata = pageMeta("/stats", "Stats · The Push", undefined, { robots: { index: false, follow: false } });

// Only for emails listed in ADMIN_EMAILS. Signed-out visitors sign in first.
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ flair?: string; fix?: string; ig?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect(signInHref("/stats"));
  if (!isAdmin(session.user.email)) {
    // signed in but not on the list: say which address to add (only ever shows the viewer their own email)
    return (
      <>
        <Bug>
          <Plate tone="dark">Stats</Plate>
        </Bug>
        <main className="wrap">
          <p className="muted" style={{ marginTop: 40 }}>
            You&apos;re signed in as <b>{session.user.email ?? "an account with no email"}</b>, which isn&apos;t on this site&apos;s
            admin list.
          </p>
        </main>
      </>
    );
  }

  const today = todayKey();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, -i)).filter((d) => puzzleNumber(d) >= 1);
  const [rows, subs, given, disputes, fixes, { flair: flairResult, fix: fixResult, ig: igResult }] = await Promise.all([
    Promise.all(days.map(async (d) => ({ d, s: await readStats(d) }))),
    store.allSubs(),
    flairs(),
    disputeGroups(),
    reviewFixes(),
    searchParams,
  ]);
  const flairNames = await store.names(Object.keys(given));
  const social = await socialPosts(today);
  // the last week's write-in answers, for this page only (players see one Write-ins bar)
  const written = (await Promise.all(days.slice(0, 7).map(async (d) => ({ d, poll: await pollFor(d), answers: await writeIns(d) })))).filter((x) => x.poll && x.answers.length);

  async function grant(form: FormData) {
    "use server";
    const s = await auth();
    if (!isAdmin(s?.user?.email)) notFound();
    const id = await setFlair(String(form.get("code") ?? ""), "road-agent");
    redirect(`/stats?flair=${id ? "given" : "nocode"}#flair`);
  }

  async function reviewFix(form: FormData) {
    "use server";
    const s = await auth();
    if (!isAdmin(s?.user?.email)) notFound();
    const key = String(form.get("key") ?? "");
    const msg = form.get("verdict") === "accept" ? await acceptFix(key) : (await dismissFix(key), "Dismissed");
    redirect(`/stats?fix=${encodeURIComponent(msg)}#fixes`);
  }

  // a manual Instagram or Threads post, to test the token or send one the cron missed (posts even if today's went out)
  async function postIG(form: FormData) {
    "use server";
    const s = await auth();
    if (!isAdmin(s?.user?.email)) notFound();
    const game = String(form.get("game") ?? "") as SocialGame;
    const threads = form.get("to") === "threads";
    const r = await (threads ? postThreads : postInstagram)(game, { force: true }).catch((e) => ({ posted: false, reason: String(e) }) as { posted: boolean; reason?: string });
    const where = threads ? "Threads" : "Instagram";
    const msg = r.posted ? `${SOCIAL_LABEL[game]}: posted to ${where}` : `${SOCIAL_LABEL[game]}: not posted to ${where}. ${r.reason ?? ""}`;
    redirect(`/stats?ig=${encodeURIComponent(msg)}#social`);
  }

  async function syncSheet() {
    "use server";
    const s = await auth();
    if (!isAdmin(s?.user?.email)) notFound();
    redirect(`/stats?fix=${encodeURIComponent(await syncRepoTags())}#fixes`);
  }

  async function settle(form: FormData) {
    "use server";
    const s = await auth();
    if (!isAdmin(s?.user?.email)) notFound();
    const key = String(form.get("key") ?? "");
    const verdict = form.get("verdict");
    if (verdict === "undo") await undoAccept(key);
    else await settleDispute(key, verdict === "accepted" ? "accepted" : "rejected");
    redirect("/stats#disputes");
  }

  return (
    <>
      <Bug>
        <Plate tone="dark">Stats</Plate>
      </Bug>
      <main className="wrap stats">
        <div className="headline" style={{ marginTop: 34 }}>
          <Plate tone="gold">Private · last 14 days</Plate>
          <h1 className="chrome" style={{ fontSize: "clamp(48px, 12vw, 76px)", marginTop: 14 }}>
            The numbers.
          </h1>
        </div>
        <p className="muted">
          Counted on the server, so ad blockers don&apos;t hide anyone. Devices that visited with ?notrack are excluded. Reminder
          subscribers right now: <b>{Object.keys(subs).length}</b>.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No.</th>
                <th>Players</th>
                <th>returning</th>
                <th>New</th>
                <th>came back</th>
                <th>Five started</th>
                <th>untimed</th>
                <th>finished</th>
                <th>shared</th>
                <th>Ring started</th>
                <th>finished</th>
                <th>shared</th>
                <th>Wordle started</th>
                <th>finished</th>
                <th>shared</th>
                <th>Whole card</th>
                <th>Story images</th>
                <th>Promos</th>
                <th>Backstage pitch</th>
                <th>Share arrivals</th>
                <th>From our posts</th>
                <th>Follow taps</th>
                <th>Reminders on</th>
                <th>Leagues started</th>
                <th>joins</th>
                <th>Disputes</th>
                <th>Hints</th>
                <th>Replays</th>
                <th>Challenges made</th>
                <th>played</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ d, s }) => {
                const five = (s["five:start"] ?? 0) + (s["five:start_untimed"] ?? 0);
                const ring = s["ring:start"] ?? 0;
                const wordle = s["wordle:start"] ?? 0;
                const stories = ["five", "ring", "wordle"].reduce((n, g) => n + (s[`${g}:story`] ?? 0), 0);
                const storyTaps = ["five", "ring", "wordle"].reduce((n, g) => n + (s[`${g}:story_tap`] ?? 0), 0);
                const promoGames = ["five", "ring", "ringjp", "wordle"];
                const promos = promoGames.map((g) => [g, s[`${g}:promo`] ?? 0] as const).filter(([, n]) => n);
                const promoTaps = promoGames.reduce((n, g) => n + (s[`${g}:promo_tap`] ?? 0), 0);
                const promoOpens = promoGames.reduce((n, g) => n + (s[`${g}:promo_open`] ?? 0), 0);
                const arrivals = ["five", "ring", "ringjp", "wordle", "poll", "challenge", "card"].map((g) => [g, s[`${g}:arrive`] ?? 0] as const).filter(([, n]) => n);
                const social = SOCIAL_SOURCES.map((g) => [g, s[`from:${g}`] ?? 0] as const).filter(([, n]) => n);
                const follows = FOLLOW_SOURCES.map((g) => [g, s[`follow:${g}`] ?? 0] as const).filter(([, n]) => n);
                return (
                  <tr key={d}>
                    <td>
                      <b>{puzzleNumber(d)}</b> <span className="muted">{d.slice(5)}</span>
                    </td>
                    <td>{s["players"] ?? 0}</td>
                    <td>
                      {s["returning"] ?? 0} <span className="muted">{pct(s["returning"] ?? 0, s["players"] ?? 0)}</span>
                    </td>
                    <td>{Math.max(0, (s["players"] ?? 0) - (s["returning"] ?? 0))}</td>
                    <td>
                      {d === today ? (
                        <span className="muted">tomorrow</span>
                      ) : (
                        <>
                          {s["came_back"] ?? 0}{" "}
                          <span className="muted">{pct(s["came_back"] ?? 0, Math.max(0, (s["players"] ?? 0) - (s["returning"] ?? 0)))}</span>
                        </>
                      )}
                    </td>
                    <td>{five}</td>
                    <td>{s["five:start_untimed"] ?? 0}</td>
                    <td>
                      {s["five:finish"] ?? 0} <span className="muted">{pct(s["five:finish"] ?? 0, five)}</span>
                    </td>
                    <td>
                      {s["five:share"] ?? 0} <span className="muted">of {s["five:share_tap"] ?? 0} taps</span>
                    </td>
                    <td>{ring}</td>
                    <td>
                      {s["ring:finish"] ?? 0} <span className="muted">{pct(s["ring:finish"] ?? 0, ring)}</span>
                    </td>
                    <td>
                      {s["ring:share"] ?? 0} <span className="muted">of {s["ring:share_tap"] ?? 0} taps</span>
                    </td>
                    <td>
                      {wordle}
                      {(s["wordle:view"] ?? 0) > 0 && (
                        <span className="muted">
                          {" "}of {s["wordle:view"]} views {pct(wordle, s["wordle:view"] ?? 0)} · starter {s["wordle:starter"] ?? 0}
                        </span>
                      )}
                    </td>
                    <td>
                      {s["wordle:finish"] ?? 0} <span className="muted">{pct(s["wordle:finish"] ?? 0, wordle)}</span>
                    </td>
                    <td>
                      {s["wordle:share"] ?? 0} <span className="muted">of {s["wordle:share_tap"] ?? 0} taps</span>
                    </td>
                    <td>
                      {s["card:share"] ?? 0} <span className="muted">of {s["card:share_tap"] ?? 0} taps{s["support:tap"] ? ` · coffee taps ${s["support:tap"]}` : ""}</span>
                      {(s["next:popup"] || s["next:results"]) && (
                        <span className="muted">
                          {" "}· up next {(s["next:popup"] ?? 0) + (s["next:results"] ?? 0)} (popup {s["next:popup"] ?? 0})
                        </span>
                      )}
                    </td>
                    <td>
                      {stories} <span className="muted">of {storyTaps} taps</span>
                    </td>
                    <td>
                      {promos.reduce((n, [, c]) => n + c, 0)} <span className="muted">of {promoTaps} share taps · opened {promoOpens}</span>
                      {promos.length > 0 && <span className="muted"> · {promos.map(([g, c]) => `${g} ${c}`).join(" · ")}</span>}
                    </td>
                    <td>
                      {s["backstage:show"] ?? 0}{" "}
                      <span className="muted">
                        · sign-in taps {s["backstage:signin"] ?? 0} {pct(s["backstage:signin"] ?? 0, s["backstage:show"] ?? 0)}
                      </span>
                    </td>
                    <td>
                      {arrivals.reduce((n, [, c]) => n + c, 0)}{" "}
                      {arrivals.length > 0 && <span className="muted">{arrivals.map(([g, c]) => `${g} ${c}`).join(" · ")}</span>}
                    </td>
                    <td>
                      {social.reduce((n, [, c]) => n + c, 0)} {social.length > 0 && <span className="muted">{social.map(([g, c]) => `${g} ${c}`).join(" · ")}</span>}
                    </td>
                    <td>
                      {follows.reduce((n, [, c]) => n + c, 0)} {follows.length > 0 && <span className="muted">{follows.map(([g, c]) => `${g} ${c}`).join(" · ")}</span>}
                    </td>
                    <td>
                      {s["remind:on"] ?? 0}
                      {(s["remind:email_signup"] ?? 0) + (s["remind:email"] ?? 0) > 0 && (
                        <span className="muted">
                          {" "}
                          · email {s["remind:email"] ?? 0} of {s["remind:email_signup"] ?? 0}
                        </span>
                      )}
                    </td>
                    <td>{s["league:create"] ?? 0}</td>
                    <td>{s["league:join"] ?? 0}</td>
                    <td>{s["ring:dispute"] ?? 0}</td>
                    <td>
                      {(s["ring:hint_tag"] ?? 0) + (s["ring:hint_ref"] ?? 0) + (s["five:fifty"] ?? 0)}{" "}
                      <span className="muted">
                        tag {s["ring:hint_tag"] ?? 0} · ref {s["ring:hint_ref"] ?? 0} · 50/50 {s["five:fifty"] ?? 0}
                      </span>
                    </td>
                    <td>
                      {(s["wordle:replay_finish"] ?? 0) + (s["ring:replay_finish"] ?? 0)}{" "}
                      <span className="muted">
                        of {(s["wordle:replay_start"] ?? 0) + (s["ring:replay_start"] ?? 0)} · wordle {s["wordle:replay_finish"] ?? 0} · ring{" "}
                        {s["ring:replay_finish"] ?? 0} · sign-in taps {s["archive:signin_tap"] ?? 0}
                      </span>
                    </td>
                    <td>
                      {s["challenge:create"] ?? 0}{" "}
                      <span className="muted">
                        of {s["challenge:make_tap"] ?? 0} taps · posted {s["challenge:post"] ?? 0}
                      </span>
                    </td>
                    <td>
                      {s["challenge:finish"] ?? 0}{" "}
                      <span className="muted">
                        of {s["challenge:start"] ?? 0} started · {s["challenge:view"] ?? 0} views · shared back {s["challenge:share"] ?? 0}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Players = unique devices that finished a game. Wordle started shows how many of the visitors who opened tonight&apos;s Wordle without a guess yet made one, and how many of those first guesses were a one-tap starter. Returning = of those, how many first played on an earlier day. New = first night ever; came back = of those new players, how many played again the next day (counted from the day this went live, and filled in a day late). Counts
          began when each column was added; earlier days show zero. Taps = pressed Share (Challenge a friend before 12-24); shared = actually sent
          or copied it. Reminders on = turned on notifications; email = confirmed the email reminder, of those who asked. Whole card = shared all three results in one post, offered once a player finishes the night&apos;s card; coffee taps = tapped Buy me a coffee on that screen. Story images = shared the 9:16 result image (phones only). Promos = Cut a promo images shared or saved, by game, of taps on Share promo; opened = tapped the cut a promo link under the share buttons (since 2026-12-19 it&apos;s optional, no longer a step before every share). Backstage pitch = players who saw the sign-in pitch between matches (a badge waiting, or a 3+ day streak), and how many tapped through to sign in (taken off the result screens 2026-12-22). Share arrivals = visits that came in
          through a shared link, by the game or poll that sent it. From our posts = visits from links in our own posts and profiles (Bluesky, X, Threads, Facebook, YouTube Shorts, the Instagram bio), counted since 2026-12-22 (Facebook since 2026-12-30). Follow taps = new players (first three nights) who came from one of those networks and tapped Follow there after a game, offered instead of the reminder since 2026-12-30. Leagues started = new friend leagues; joins = players joining someone else&apos;s league. Disputes =
          rejected Ring guesses players said were right. Hints = main Ring Tag in and Ref&apos;s count, and the Five&apos;s 50/50. Replays = past
          Wordles and Rings finished, of started (the last two nights are open to everyone, older ones need sign-in; they count nowhere else), and sign-in taps = signed-out
          players who tapped a locked replay. Challenges made = custom Wordles created, of taps on Make your own, and how many
          creators posted the link. Played = challenge games finished, of started, with link views and results shared back.
        </p>

        <section id="social">
          <div className="section-head">
            <Plate tone="gold">Today&apos;s posts</Plate>
          </div>
          <p className="muted small">
            Bluesky gets these automatically: Wordle at 9am, Daily Five at 1pm, Ring at 7pm Eastern (8am, 12pm and 6pm
            in summer), and so do Instagram and Threads. For X: tap Save image, then Post on X, and attach the image.
          </p>
          {igResult && (
            <p className="small" style={{ marginTop: 10 }}>
              <b>{igResult}</b>
            </p>
          )}
          {social.map((p) => (
            <div key={p.game} style={{ marginTop: 18 }}>
              <p className="caps">
                {SOCIAL_LABEL[p.game]} · {SOCIAL_TIME[p.game]}
              </p>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <a href={p.image} target="_blank" rel="noreferrer"><img src={p.image} alt={p.alt} width={220} height={220} /></a>
                <pre style={{ flex: 1, minWidth: 240, whiteSpace: "pre-wrap", margin: 0, fontFamily: "inherit", fontSize: 15 }}>{p.xText}</pre>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <a className="cta ghost" href={p.image} download={`the-push-${p.game}-${p.number}.png`}>
                  <span>Save image</span>
                </a>
                <a className="cta gold" href={`https://x.com/intent/post?text=${encodeURIComponent(p.xText)}`} target="_blank" rel="noreferrer">
                  <span>Post on X</span>
                </a>
                <form action={postIG}>
                  <input type="hidden" name="game" value={p.game} />
                  <button className="cta ghost" type="submit">
                    <span>Post to Instagram now</span>
                  </button>
                </form>
                <form action={postIG}>
                  <input type="hidden" name="game" value={p.game} />
                  <input type="hidden" name="to" value="threads" />
                  <button className="cta ghost" type="submit">
                    <span>Post to Threads now</span>
                  </button>
                </form>
              </div>
            </div>
          ))}
        </section>

        <section id="disputes">
          <div className="section-head">
            <Plate tone="red">Disputes</Plate>
            <Plate tone="dark">Rejected guesses</Plate>
          </div>
          <p className="muted small">
            Accept makes the answer count right away. Then paste its row into the tags sheet so the next data build keeps it.
          </p>
          {disputes.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Wrestler</th>
                    <th>Should count for</th>
                    <th>Disputes</th>
                    <th>Days</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {disputes.map((g) => (
                    <tr key={g.key}>
                      <td>
                        <b>{g.wrestler}</b>
                      </td>
                      <td>{g.label}</td>
                      <td>
                        {g.count}
                        {g.players > 0 && <span className="muted"> · {g.players} {g.players === 1 ? "player" : "players"}</span>}
                      </td>
                      <td className="muted">{g.days.map((d) => d.slice(5)).join(", ")}</td>
                      <td>
                        {g.status === "accepted" ? (
                          <>
                            Accepted{g.players > 0 ? `; ${g.players} Road Agent${g.players === 1 ? "" : "s"} made` : ""}.{" "}
                            {g.sheet === "added" ? (
                              "In the sheet."
                            ) : (
                              <>
                                Add to the sheet: <code>{g.csv}</code>
                              </>
                            )}
                            <form action={settle} style={{ display: "inline" }}>
                              <input type="hidden" name="key" value={g.key} />
                              <button className="cta ghost" name="verdict" value="undo" style={{ marginLeft: 8 }}>
                                <span>Undo</span>
                              </button>
                            </form>
                          </>
                        ) : g.status === "rejected" ? (
                          <span className="muted">{g.sheet === "undone" ? "Accepted, then undone (and removed in the sheet)" : g.sheet?.startsWith("undo:") ? `Undone on the site; the sheet didn't take the remove row (${g.sheet.slice(6)})` : "Rejected"}</span>
                        ) : (
                          <form action={settle} style={{ display: "flex", gap: 8 }}>
                            <input type="hidden" name="key" value={g.key} />
                            <button className="cta ghost" name="verdict" value="accepted">
                              <span>Accept</span>
                            </button>
                            <button className="cta ghost" name="verdict" value="rejected">
                              <span>Reject</span>
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section id="writeins">
          <div className="section-head">
            <Plate tone="gold">Poll write-ins</Plate>
            <Plate tone="dark">Last 7 nights</Plate>
          </div>
          <p className={pollsLeft().left <= 7 ? undefined : "muted small"}>
            <b>Poll questions left: {pollsLeft().left}</b> (the last runs {pollsLeft().last}). Add a new batch to data/polls.json before it reaches zero.
          </p>
          <p className="muted small">What players typed under Something else, most votes first. Only you see these; a popular one makes a good option for a future poll.</p>
          {written.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            written.map(({ d, poll, answers }) => (
              <div key={d} className="key" style={{ marginBottom: 8 }}>
                <h3 className="caps">
                  No. {poll!.n} · {poll!.question}
                </h3>
                <p>{answers.map((a) => `${a.text}${a.votes > 1 ? ` (${a.votes})` : ""}`).join(" · ")}</p>
              </div>
            ))
          )}
        </section>

        <section id="fixes">
          <div className="section-head">
            <Plate tone="red">Fixes to review</Plate>
            <Plate tone="dark">Claude&apos;s flags</Plate>
          </div>
          <p className="muted small">
            From the nightly fact-check, tomorrow&apos;s card and the week before. Accept makes the fix live now and writes the row to the
            curation sheet&apos;s tags tab, so the next data build keeps it. Sheet sync is{" "}
            <b>{sheetHookOn() ? "on" : "off (set SHEET_HOOK_URL and SHEET_HOOK_SECRET)"}</b>.
          </p>
          {fixResult && <p className="muted">{fixResult}</p>}
          {fixes.length === 0 ? (
            <p className="muted">Nothing flagged.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Card</th>
                    <th>Flag</th>
                    <th>Change</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {fixes.map((f) => (
                    <tr key={f.key}>
                      <td className="muted">
                        {f.day.slice(5)} {f.grid === "main" ? "Ring" : f.grid === "jp" ? "Japan" : "Wordle"}
                      </td>
                      <td>
                        <b>{f.finding.wrestler}</b> · {f.finding.rule}
                        {f.finding.confidence === "medium" && <span className="muted"> · not sure</span>}
                        <br />
                        <span className="muted small">
                          {f.finding.explanation}{" "}
                          <a className="gold" href={f.finding.source} target="_blank" rel="noopener noreferrer">
                            Source
                          </a>
                        </span>
                      </td>
                      <td className="muted small">{f.rows.length ? f.rows.map((r) => `${r[2]} ${r[1]}`).join(", ") : f.why}</td>
                      <td>
                        {f.status ? (
                          <span className="muted">{f.status[0].toUpperCase() + f.status.slice(1)}</span>
                        ) : (
                          <form action={reviewFix} style={{ display: "flex", gap: 8 }}>
                            <input type="hidden" name="key" value={f.key} />
                            {f.rows.length > 0 && (
                              <button className="cta ghost" name="verdict" value="accept">
                                <span>Accept</span>
                              </button>
                            )}
                            <button className="cta ghost" name="verdict" value="dismiss">
                              <span>Dismiss</span>
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <form action={syncSheet} className="post" style={{ marginTop: 12 }}>
            <button className="cta ghost" disabled={!sheetHookOn()}>
              <span>Send the repo&apos;s tags to the sheet</span>
            </button>
          </form>
          <p className="muted small">Adds any row of the repo&apos;s tags file the sheet doesn&apos;t have yet (like the Wikidata sweep&apos;s fixes). Rows already there are skipped.</p>
        </section>

        <section id="flair">
          <div className="section-head">
            <Plate tone="red">{FLAIR["road-agent"]}</Plate>
            <Plate tone="dark">For fixed reports</Plate>
          </div>
          <p className="muted small">
            Accepting a dispute makes everyone who sent it a Road Agent automatically. For other help, the player signs in and sends you the player code from their account page. The badge shows next to their name on the
            standings.
          </p>
          <form action={grant} className="post">
            <input className="field" name="code" placeholder="Player code" maxLength={12} required />
            <button className="cta ghost">
              <span>Give</span>
            </button>
          </form>
          {flairResult && (
            <p className="muted">
              {flairResult === "given" ? "Badge given." : "No signed-in player has that code."}
            </p>
          )}
          {Object.keys(given).length > 0 && (
            <ul className="muted">
              {Object.entries(given).map(([id, f]) => (
                <li key={id}>
                  {flairNames[id] ?? "No ring name yet"} · {f}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
