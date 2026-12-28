import "server-only";
import { staffUrl } from "@/lib/accept/settings";
import { appendBlocks, boardsParent, childrenOf, DS, downloadNotionFile, normalId, notionPayout, NotionPayoutError, payoutNotionOn, queryAll, uploadJpeg, type NotionBlock } from "@/lib/notion/payoutApi";
import { sendDispatchMessage, dispatchConfigured } from "@/lib/make/client";
import { claimScheduledText } from "@/lib/ledger/client";
import { crewLink, galleryLink } from "@/lib/gallery/token";
import { crewKey, crewLang, crewPageOf, freeTexts, parseCache, parseCrewPage, pruneCache, withTranslations, type Lang } from "@/lib/crew/model";
import { readCrewRows, saveCrewRow, type CrewRow } from "@/lib/crew/store";
import { translateTexts } from "@/lib/crew/translate";
import { embedFeedFor, instructionPhotosFor } from "@/lib/quotes/companycam";
import { emptyInstructions } from "@/lib/instructions/model";
import { changeDetails, changesSince, jobChanges, needsHeadsUp, parseSnapshot, torontoClock, serializeSnapshot, snapshotOf } from "./changes";
import { fillProjectLinks, linkUpdates } from "./links";
import { markNothingToSend, writeLog } from "./log";
import { NO_JOBS, pendingDetails, type Details } from "./pending";
import { sentDetails, syncPending } from "./pendingSync";
import { quoteScopes } from "./quoteScope";
import { anchorLink, boardBody, boardTop, buildBoard, crewProblems, isReadyLine, type LogEntry, membersToBuild, messagesFor, upcoming, strayLines, torontoToday, type Board, type Job, type Member, summaryTable } from "./model";
import { BUILD_UNTIL_MS, pageSettled, SEND_BY_MS } from "./settle";
import { costLineOf, COST, CREW, crewOf, jobOf, memberOf, OPEN_WO_STATUSES, PROJECT, TEAM, WORK_ORDER, workOrderOf, type Row } from "./rows";

/**
 * Installer Project Week runs (Albert, 2026-11-24; vault `05_decisions/2026-11-24-installer-project-week-boards`).
 *
 * - `rebuild`: every installer's page is rewritten from Notion. Nobody is texted. Nightly, and after a card goes final.
 * - `all`: rebuild, then text every installer with upcoming jobs and something new since their last text, or a first
 *   text (the Send Project Week button on Project Preparation; changes only since 2026-11-25).
 * - `one`: rebuild and text one installer (the Send my week button on their Titan Team row).
 * - `refresh`: rebuild one installer's page, no text (after their payout card goes final or changes).
 *
 * Texts go through the QA dispatch's Make scenario (5030370), on the installer's own Project Week Channels (Titan Team, apart from the QA dispatch's
 * Dispatch Channels; empty = no text). Until
 * QUOTE_PROJECT_WEEK_SEND is exactly `live` every text goes to QUOTE_PROJECT_WEEK_TEST_PHONE instead, marked as a test;
 * flipping it is Albert's call, as a dated vault decision.
 */

export type RunScope = { kind: "rebuild" | "all" | "weekly" | "headsup" } | { kind: "one" | "refresh"; memberId: string };
export type RunResult = {
  ok: boolean;
  week: string;
  pages: { name: string; url: string }[];
  sent: { name: string; channel: string; test: boolean }[];
  notes: string[];
};

const sendsLive = () => process.env.QUOTE_PROJECT_WEEK_SEND?.trim() === "live";
const testPhone = () => process.env.QUOTE_PROJECT_WEEK_TEST_PHONE?.trim() || null;
/**
 * Test mode's email address (2026-11-25: "sort out the email for gerardo and that pipeline"): an installer's Email
 * message goes there through the real Outlook route, so the email path is tested too. Unset: it comes to the test
 * phone as a text, as before.
 */
const testEmail = () => {
  const e = process.env.QUOTE_PROJECT_WEEK_TEST_EMAIL?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};
/**
 * Albert's switch for CompanyCam's embed feed as the scope link (2026-11-24: "Try the embed feed link"): exactly `on`
 * once a feed has been opened logged out and shows no payout photos. A pasted CCAM Share Link always wins.
 */
const embedOn = () => process.env.QUOTE_PROJECT_WEEK_EMBED?.trim() === "on";

const updatedLabel = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);

/**
 * Whether a page is shared to the web, and its public address when it is. The boards sit under Contractor Boards
 * (Albert, 2026-11-24: "Why cant they be in the same pages as Contractor Boards"), which is never published itself:
 * each installer's page is published on its own, by hand, once (Share, Publish). Notion's API can't publish a page, so
 * until then the page has no public address and nothing is texted.
 */
function published(page: Record<string, unknown>): string | null {
  return typeof page.public_url === "string" && /^https:\/\//.test(page.public_url) ? page.public_url : null;
}

type BoardPage = { id: string; url: string; publicUrl: string | null };

/** The installer's page: the one on their Titan Team row if it is still under the boards page, else a new one. */
async function boardFor(member: Member, parent: string): Promise<BoardPage | null> {
  const known = normalId(member.boardUrl);
  let page: Record<string, unknown> | null = null;
  if (known) {
    try {
      const found = await notionPayout("GET", `/pages/${known}`);
      const under = normalId(String((found.parent as Record<string, unknown> | undefined)?.page_id ?? ""));
      if (under === parent && !found.archived && !found.in_trash) page = found;
    } catch (e) {
      if (!(e instanceof NotionPayoutError && (e.status === 404 || e.status === 400))) throw e;
    }
  }
  page ??= await notionPayout("POST", "/pages", {
    parent: { type: "page_id", page_id: parent },
    properties: { title: { title: [{ type: "text", text: { content: `${member.name}: Project Week`.slice(0, 200) } }] } },
  });
  const id = normalId(String(page.id ?? ""));
  if (!id) return null;
  const publicUrl = published(page);
  const url = publicUrl ?? (typeof page.url === "string" ? page.url : null);
  if (!url) return null;
  // The one field the app sets on a Titan Team row: where this person's own page is (its public address once published).
  if (url !== member.boardUrl) await notionPayout("PATCH", `/pages/${member.id}`, { properties: { [TEAM.boardUrl]: { url } } });
  return { id, url, publicUrl };
}

/** The newest payout card picture on a Project Costs line the app made. */
async function lastCardImage(lineId: string): Promise<Uint8Array | null> {
  const blocks = await childrenOf(lineId);
  const img = [...blocks].reverse().find((b) => b.type === "image") as (NotionBlock & { image?: { file?: { url?: string } } }) | undefined;
  const url = img?.image?.file?.url;
  return typeof url === "string" ? downloadNotionFile(url) : null;
}

/**
 * Rewrites the page: the new content goes on first, then the old is taken off, so it is never empty. Returns the page's
 * block ids in order once it is finished, so a send can check nothing else is still changing it.
 */
async function publish(board: Board, pageId: string, pageUrl: string, cache: Map<string, Uint8Array | null>, now: Date): Promise<string[]> {
  const images = new Map<string, string[]>();
  for (const j of board.jobs) {
    const ids: string[] = [];
    for (const lineId of j.cardLineIds) {
      if (!cache.has(lineId)) cache.set(lineId, await lastCardImage(lineId).catch(() => null));
      const bytes = cache.get(lineId);
      if (bytes) ids.push(await uploadJpeg(bytes, `Payout ${board.member.name}.jpg`));
    }
    images.set(j.job.id, ids);
  }
  const old = await childrenOf(pageId);
  // The summary table's "Go to job" links point at each job's own heading, whose id exists only once it is written
  // (Albert, 2026-12-12). So the top and the jobs go on first, then the table right under the top, with the links.
  const top = boardTop(board, updatedLabel(now));
  const body = boardBody(board, images);
  const made = await appendBlocks(pageId, [...top, ...body]);
  const headings = made.slice(top.length).filter((m) => m.type === "heading_3").map((m) => m.id);
  const anchors = board.jobs.map((_, n) => (headings[n] ? anchorLink(pageUrl, headings[n]) : null));
  const table = summaryTable(board, anchors);
  const lastTop = made[top.length - 1]?.id;
  const placed = table.length && lastTop ? await appendBlocks(pageId, table, lastTop) : [];
  for (const b of old) await notionPayout("DELETE", `/blocks/${normalId(b.id)}`);
  return [...made.slice(0, top.length), ...placed, ...made.slice(top.length)].map((b) => b.id);
}

/** Two crew pages are the same when only their Updated time differs, so an unchanged job's row isn't rewritten. */
const samePage = (a: string | null, b: string): boolean => {
  const x = parseCrewPage(a);
  const y = parseCrewPage(b);
  return !!x && !!y && JSON.stringify({ ...x, updated: "" }) === JSON.stringify({ ...y, updated: "" });
};

/** How a send reads in the log on the Titan Team page. */
const PRESSED: Partial<Record<RunScope["kind"], string>> = { all: "Send all", one: "Send my week", weekly: "Friday send", headsup: "Heads-up" };

export async function runProjectWeek(scope: RunScope, now = new Date()): Promise<RunResult> {
  const started = Date.now();
  const today = torontoToday(now);
  // Every upcoming job (Albert, 2026-11-25: "All upcoming jobs"); it was next Monday to Sunday.
  const week = upcoming(today);
  const result: RunResult = { ok: false, week: `${week.mon} on`, pages: [], sent: [], notes: [] };
  // The automatic sends check the Toronto clock themselves (Albert, 2026-11-25: "Build the Friday 3pm send and 3-day
  // heads-up"), so a schedule that runs wide, or twice across a time change, sends once.
  const clock = torontoClock(now);
  if (scope.kind === "weekly" && !(clock.weekday === 5 && clock.hour === 15)) return { ...result, ok: true, notes: ["Not Friday 3 pm in Toronto; nothing sent."] };
  if (scope.kind === "headsup" && (clock.hour < 8 || clock.hour >= 19)) return { ...result, ok: true, notes: ["Outside 8 am to 7 pm in Toronto; nothing sent."] };
  if (!payoutNotionOn()) return { ...result, notes: ["Project Week isn't set up on this deployment."] };
  const parent = boardsParent();
  if (!parent) return { ...result, notes: ["Project Week has no boards page (QUOTE_PROJECT_WEEK_PARENT)."] };

  const team = (await queryAll(DS.titanTeam, undefined, 500)).map((r) => memberOf(r as Row));
  const weekJobs = (await queryAll(DS.titanProjects, { or: [{ property: PROJECT.start, date: { on_or_after: today } }, { property: PROJECT.end, date: { on_or_after: today } }] }, 1000)).map((r) => jobOf(r as Row));
  const yearAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 365 * 86_400_000).toISOString().slice(0, 10);
  const ended = (await queryAll(DS.titanProjects, { and: [{ property: PROJECT.end, date: { on_or_before: today } }, { property: PROJECT.end, date: { on_or_after: yearAgo } }] }, 1000)).map((r) => jobOf(r as Row));
  const lines = (await queryAll(DS.projectCosts, { property: COST.paidRef, rich_text: { is_empty: true } }, 3000)).map((r) => costLineOf(r as Row));
  const workOrders = (await queryAll(DS.workOrders, { or: OPEN_WO_STATUSES.map((s) => ({ property: WORK_ORDER.status, status: { equals: s } })) }, 1000)).flatMap((r) => workOrderOf(r as Row) ?? []);

  // Crew Schedule (2026-12-02): each contractor's own dates on a two-crew job. A failed read leaves the project dates.
  let crewRead = true;
  try {
    const crew = (await queryAll(DS.crewSchedule, { property: CREW.dates, date: { is_not_empty: true } }, 1000)).flatMap((r) => crewOf(r as Row) ?? []);
    for (const j of weekJobs) j.crew = crew.filter((c) => c.projectId === j.id).map((c) => ({ memberId: c.memberId, start: c.start, end: c.end, work: c.work }));
    const names = new Map(team.map((m) => [m.id, m.name]));
    for (const p of crewProblems(weekJobs))
      result.notes.push(
        p.why === "not on the job"
          ? `Crew Schedule: ${names.get(p.crew.memberId) ?? "someone"} has dates on the ${p.job.customer ?? "?"} job in ${p.job.city ?? "?"} but isn't in its Contractor list, so it is on nobody's page.`
          : `Crew Schedule: ${names.get(p.crew.memberId) ?? "someone"}'s dates on the ${p.job.customer ?? "?"} job in ${p.job.city ?? "?"} fall outside the project's start and end dates.`,
      );
  } catch (e) {
    crewRead = false;
    console.error("crew schedule", e instanceof Error ? e.message.slice(0, 200) : typeof e);
    result.notes.push("Crew Schedule couldn't be read, so every installer was shown the project dates.");
  }

  const facts = await quoteScopes(weekJobs.map((j) => j.id));
  for (const j of weekJobs) {
    const f = facts.get(j.id.replace(/-/g, ""));
    j.quoteScope = f?.scope ?? null;
    // Titan Projects' CompanyCam Link (when empty) and Quote Link (when not the app's page) from the quote (links.ts).
    const updates = linkUpdates(j, f, staffUrl());
    try {
      if (await fillProjectLinks(j.id, updates)) result.notes.push(`Filled ${Object.keys(updates).join(" and ")} on the ${j.customer ?? "?"} project from its quote.`);
    } catch (e) {
      console.error("project links", e instanceof Error ? e.message.slice(0, 200) : typeof e);
    }
    // No CompanyCam Link on the Titan Projects row: the job's quote's own link (2026-11-25).
    if (!j.camUrl && f?.camUrl) j.camUrl = f.camUrl;
  }
  // Special Instructions (2026-12-10): the quote's stored instructions and the job's CompanyCam photos (pins, and any
  // photo tagged "installer"). A CompanyCam read that fails leaves the photos out; the rest still shows.
  const camJobs = weekJobs.filter((j) => j.camUrl);
  const photosUnread = new Set<string>();
  for (let n = 0; n < camJobs.length; n += 4)
    await Promise.all(
      camJobs.slice(n, n + 4).map(async (j) => {
        const list = await instructionPhotosFor(j.camUrl ?? null);
        if (!list) {
          photosUnread.add(j.id);
          return;
        }
        const f = facts.get(j.id.replace(/-/g, ""));
        j.instructions = { data: f?.instructions ?? emptyInstructions(), scope: f?.scopeLines ?? [], photos: list };
      }),
    );
  for (const j of weekJobs) {
    const f = facts.get(j.id.replace(/-/g, ""));
    if (!j.instructions && f?.instructions) j.instructions = { data: f.instructions, scope: f.scopeLines ?? [], photos: [] };
  }
  // The scope link: a pasted CCAM Share Link, else the app's own photo gallery (2026-11-25), else the embed feed if on.
  for (const j of weekJobs) if (!j.shareLink) j.shareLink = galleryLink(j.camUrl ?? null);
  if (embedOn()) for (const j of weekJobs) if (!j.shareLink && j.camUrl) j.shareLink = await embedFeedFor(j.camUrl);
  const projects = new Map<string, Job>([...ended, ...weekJobs].map((j) => [j.id, j]));
  for (const s of strayLines(weekJobs, lines)) result.notes.push(`"${s.line.name}" on the ${s.job.start ?? ""} job in ${s.job.city ?? "?"} is assigned to someone who isn't in its Contractor list, so it is on nobody's page.`);

  const ready = lines.filter((l) => isReadyLine(l) && l.projectId && (projects.get(l.projectId)?.end ?? "9999") <= today);
  let members = membersToBuild(team, weekJobs, ready);
  if (scope.kind === "one" || scope.kind === "refresh") {
    const one = team.find((m) => m.id === normalId(scope.memberId));
    if (!one) return { ...result, notes: ["That Titan Team row wasn't found."] };
    members = [one];
  }

  // Project managers by Notion user id, from Titan Team rows with a Notion User and an Email (2026-11-25).
  const pmByUser = new Map<string, { name: string; email: string }>();
  for (const m of team) for (const id of m.userIds ?? []) if (m.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) pmByUser.set(id, { name: m.name, email: m.email });
  const cache = new Map<string, Uint8Array | null>();
  // Crew links (Albert, 2026-12-10; vault `05_decisions/2026-12-10-project-week-crew-link`): the Crew Pages rows, read
  // once, and one translation cache per language gathered from them, so a text any page already translated isn't asked
  // again. A failed read leaves the crew line off every page this run; the pages themselves still go out.
  let crew: { rows: Map<string, CrewRow>; caches: Map<Lang, Record<string, string>> } | null | undefined;
  const crewStore = async () => {
    if (crew !== undefined) return crew;
    try {
      const rows = await readCrewRows();
      const caches = new Map<Lang, Record<string, string>>();
      for (const r of rows.values()) {
        const c = parseCache(r.translations);
        if (c) caches.set(c.lang, { ...caches.get(c.lang), ...c.t });
      }
      crew = { rows, caches };
    } catch (e) {
      console.error("crew pages", e instanceof Error ? e.message.slice(0, 200) : typeof e);
      result.notes.push("Crew Pages couldn't be read, so no crew links were added this time.");
      crew = null;
    }
    return crew;
  };
  let translateFailed = false;
  /** Saves each job's crew page for this installer and puts its link on their board. No pay is read into it. */
  const crewPages = async (board: Board, member: Member, changes: (jobId: string) => ReturnType<typeof jobChanges>) => {
    const lang = crewLang(member.crewLanguage);
    for (const bj of board.jobs) {
      const link = crewLink(member.id, bj.job.id);
      const key = crewKey(member.id, bj.job.id);
      if (!link || !key) continue;
      const store = await crewStore();
      if (!store) return;
      try {
        const english = crewPageOf(bj, { lang, updated: now.toISOString(), changes: changes(bj.job.id) });
        const used = freeTexts(english);
        const known = store.caches.get(lang) ?? {};
        let map: Record<string, string> = Object.fromEntries(used.flatMap((u) => (typeof known[u] === "string" ? [[u, known[u]]] : [])));
        if (lang !== "en") {
          try {
            map = (await translateTexts(lang, used, known)).map;
            store.caches.set(lang, { ...known, ...map });
          } catch (e) {
            console.error("crew translate", e instanceof Error ? e.message.slice(0, 200) : typeof e);
            if (!translateFailed) result.notes.push("Crew page translation failed this time; new lines show in English until the next rebuild.");
            translateFailed = true;
          }
        }
        const existing = store.rows.get(key);
        const fresh = JSON.stringify(withTranslations(english, map));
        const page = existing && samePage(existing.page, fresh) && existing.page ? existing.page : fresh;
        await saveCrewRow(key, existing, { installer: member.name, language: lang, page, translations: JSON.stringify(pruneCache(lang, used, map)), updated: now.toISOString() });
        bj.crewLink = link;
      } catch (e) {
        console.error("crew page", member.name, e instanceof Error ? e.message.slice(0, 200) : typeof e);
        result.notes.push(`${member.name}: the crew page for the ${bj.job.customer ?? "?"} job couldn't be saved, so its crew line was left off.`);
      }
    }
  };
  const send = scope.kind === "all" || scope.kind === "one" || scope.kind === "weekly" || scope.kind === "headsup";
  if (send && !dispatchConfigured()) result.notes.push("Texts aren't switched on for this deployment; the pages were still updated.");
  // Mark reviewed (2026-12-10): a send never holds anything back, it only says which jobs' instructions nobody checked
  // since they last changed, so the office can look before the next one.
  if (send)
    for (const j of weekJobs) {
      const r = facts.get(j.id.replace(/-/g, ""))?.review;
      if (r === "never" || r === "changed")
        result.notes.push(`${j.customer ?? "A job"}, ${j.city ?? "?"}: special instructions ${r === "never" ? "were never marked reviewed" : "changed since they were last reviewed"}. They went out as they are.`);
    }
  // The send log (2026-11-25): each person's Titan Team row gets a status and a dated line per message (log.ts).
  const log: LogEntry[] = [];
  // What each person is sent this time, kept after a live text so the next one can say what changed (changes.ts).
  const snaps = new Map<string, string>();
  // Updates Available (2026-12-28, pending.ts): what each checked person's row should say.
  const waiting = new Map<string, Details>();
  // Every page is built before anyone is texted (Albert, 2026-12-28, settle.ts), so each has time to settle.
  const toSend: { member: Member; jobs: number; pageId: string; built: string[]; builtAt: number; messages: ReturnType<typeof messagesFor> }[] = [];
  for (const member of members) {
    let jobs = 0;
    const manual = (reason: string) => log.push({ memberId: member.id, name: member.name, status: "Needs Manual", channel: "None", test: !sendsLive(), jobs, reason });
    try {
      const board = buildBoard({ member, week, today, jobs: weekJobs, projects, lines, openWorkOrders: workOrders });
      // Photos to read first (2026-12-10): Scope photos becomes the app gallery signed with this installer's own pins,
      // even over a pasted CCAM Share Link. No key or customer address: the link stays as it was.
      for (const bj of board.jobs) if (bj.instructions?.photos.length) bj.photoLink = galleryLink(bj.job.camUrl ?? null, bj.instructions.pinIds);
      // Against the last live text (changes.ts): the text's What's new and the page's What changed box.
      const snap = snapshotOf(board);
      const prev = parseSnapshot(member.lastSent);
      board.changes = prev ? changesSince(prev, snap, today) : null;
      board.details = prev ? changeDetails(prev, board, today) : [];
      board.lastSentOn = member.lastSentOn ?? null;
      // The project managers on their jobs (Titan Projects → Project Manager, matched by Notion User on Titan Team).
      board.pms = [...new Map(board.jobs.flatMap(({ job }) => job.pmIds ?? []).flatMap((id) => pmByUser.get(id) ?? []).map((p) => [p.email, p])).values()];
      snaps.set(member.id, serializeSnapshot(snap));
      // A read that failed would look like a change: with no Crew Schedule or no quotes at all, the rows are left as they
      // are until the next check, and with a job's photos unread, its special instructions aren't called changed.
      const unread = board.jobs.some((bj) => photosUnread.has(bj.job.id));
      if (crewRead && (facts.size > 0 || !weekJobs.length))
        waiting.set(member.id, pendingDetails({ prev, snap, changes: board.changes?.filter((c) => !(unread && c === "Special instructions updated")) ?? null, jobs: board.jobs.length, ready: board.ready.length, hasChannel: messagesFor(board, "").length > 0, lastSentOn: member.lastSentOn ?? null }, now));
      // Who gets a text: a button press as before; Friday's send only someone with jobs and something new (or a first
      // text); the heads-up only someone whose next 3 days moved, at most once a day.
      const wantsText =
        scope.kind === "one"
          ? board.jobs.length > 0 || board.ready.length > 0
          : scope.kind === "all" || scope.kind === "weekly"
            ? // Send all, like Friday's send (Albert, 2026-11-25: "Yes"): only someone with something new, or a first text.
              board.jobs.length > 0 && (board.changes === null || (board.changes?.length ?? 0) > 0)
              : scope.kind === "headsup"
                ? prev !== null && needsHeadsUp(prev, snap, today) && member.lastSentOn !== today
                : false;
      // The heads-up, Send all and Friday's send only rebuild the pages they text about, so a run stays well inside the
      // time Vercel allows; the nightly rebuild does everyone else.
      if ((scope.kind === "headsup" || scope.kind === "all" || scope.kind === "weekly") && !wantsText) continue;
      // Out of time for another page: the ones already built still go out, and this person's row says what to do.
      if (send && Date.now() - started > BUILD_UNTIL_MS) {
        const why = "This run ran out of time before this page was built, so nothing was sent. Press Send Project Week on this row.";
        result.notes.push(`${member.name}: ${why}`);
        manual(why);
        continue;
      }
      const page = await boardFor(member, parent);
      if (!page) {
        result.notes.push(`${member.name}'s page couldn't be made.`);
        continue;
      }
      await crewPages(board, member, (jobId) => jobChanges(prev, snap, jobId));
      const built = await publish(board, page.id, page.url, cache, now);
      const builtAt = Date.now();
      result.pages.push({ name: member.name, url: page.url });
      jobs = board.jobs.length;
      if (!send || !wantsText) continue;
      if (!dispatchConfigured()) {
        manual("Texts aren't switched on for this deployment (the Make dispatch hook isn't set).");
        continue;
      }
      if (!page.publicUrl) {
        const why = `${member.name}'s Project Week page isn't published yet, so nothing was sent. Open it under Contractor Boards, Share, Publish, then press Send again.`;
        result.notes.push(why);
        manual(why);
        continue;
      }
      const messages = messagesFor(board, page.publicUrl);
      if (!messages.length) {
        const why = `${member.name} has no Project Week Channels with a phone, group or email set in Titan Team, so nothing was sent.`;
        result.notes.push(why);
        manual(why);
        continue;
      }
      toSend.push({ member, jobs, pageId: page.id, built, builtAt, messages });
    } catch (e) {
      console.error("project week", member.name, e instanceof Error ? e.message.slice(0, 300) : typeof e);
      const why = e instanceof Error ? e.message.slice(0, 300) : "failed";
      result.notes.push(`${member.name}: ${why.slice(0, 160)}`);
      if (send) manual(`The page or text failed: ${why}`);
    }
  }
  for (const { member, jobs, pageId, built, builtAt, messages } of toSend) {
    const manual = (reason: string) => log.push({ memberId: member.id, name: member.name, status: "Needs Manual", channel: "None", test: !sendsLive(), jobs, reason });
    try {
      // The wait (Albert, 2026-12-28): the text goes only once the page has been finished a while and nothing is rewriting it.
      const settled = await pageSettled({
        builtAt,
        built,
        deadline: started + SEND_BY_MS,
        look: async () => (await childrenOf(pageId)).map((b) => b.id),
        now: Date.now,
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      });
      if (!settled) {
        const why = "The page was still being updated, so nothing was sent. Press Send Project Week on this row in a few minutes.";
        result.notes.push(`${member.name}: ${why}`);
        manual(why);
        continue;
      }
      // The guard (Albert, 2026-12-13; vault 05_decisions/2026-12-13-scheduled-send-guards-in-ledger): a live Friday
      // send or heads-up claims this person and today in the ledger first, so a repeated cron delivery texts nobody twice.
      if (sendsLive() && (scope.kind === "weekly" || scope.kind === "headsup")) {
        const claim = await claimScheduledText({ send: scope.kind === "weekly" ? "pw_friday" : "pw_headsup", memberId: member.id, date: today }, now);
        if (claim === "duplicate") {
          result.notes.push(`${member.name} already had today's ${scope.kind === "weekly" ? "Friday send" : "heads-up"}; this repeated run sent nothing.`);
          continue;
        }
        if (claim === "unavailable") result.notes.push(`LEDGER needs_attention: ${member.name}'s ${scope.kind === "weekly" ? "Friday send" : "heads-up"} couldn't be claimed in the ledger, so it went without the duplicate check.`);
      }
      for (const m of messages) {
        const entry = { memberId: member.id, name: member.name, channel: m.channel, test: !sendsLive(), jobs };
        // Each message is tried on its own: one channel failing doesn't stop the others, and each gets its own row.
        try {
          if (sendsLive()) {
            await sendDispatchMessage({ name: member.name, ...m });
          } else if (m.channel === "Email" && testEmail()) {
            await sendDispatchMessage({ name: member.name, ...m, cc: [], reply_to: [], email: testEmail(), subject: `[Test for ${member.name}] ${m.subject ?? ""}`.trim(), text: `[Test: for ${member.name} to ${m.email}]\n${m.text}` });
          } else {
            const phone = testPhone();
            if (!phone) {
              const why = "Sending is in test mode and QUOTE_PROJECT_WEEK_TEST_PHONE is empty, so no text went out.";
              result.notes.push(why);
              log.push({ ...entry, status: "Needs Manual", reason: why });
              continue;
            }
            await sendDispatchMessage({ name: member.name, channel: "SMS", phone, whatsapp_group_id: null, text: `[Test: for ${member.name} by ${m.channel}${m.email ? ` to ${m.email}` : ""}]\n${m.text}` });
          }
          result.sent.push({ name: member.name, channel: m.channel, test: !sendsLive() });
          log.push({ ...entry, status: "Sent Successfully", reason: null });
        } catch (e) {
          const why = e instanceof Error ? e.message.slice(0, 300) : "failed";
          console.error("project week send", member.name, m.channel, why);
          result.notes.push(`${member.name} (${m.channel}): ${why.slice(0, 160)}`);
          log.push({ ...entry, status: "Needs Manual", reason: why });
        }
      }
    } catch (e) {
      console.error("project week", member.name, e instanceof Error ? e.message.slice(0, 300) : typeof e);
      const why = e instanceof Error ? e.message.slice(0, 300) : "failed";
      result.notes.push(`${member.name}: ${why.slice(0, 160)}`);
      if (send) manual(`The page or text failed: ${why}`);
    }
  }
  // A row the button put on Sending..... that got no text (nothing new, or nothing booked) becomes Nothing to Send, so
  // no row is left on Sending..... once a run is over (2026-11-25: Send all sets every row before it calls the app).
  if (send) {
    const texted = new Set(log.map((e) => e.memberId));
    const left = (scope.kind === "one" ? members : team).filter((m) => !texted.has(m.id) && (scope.kind === "one" || m.sendStatus === "Sending....."));
    for (const m of left) {
      await markNothingToSend(m.id);
      m.sendStatus = "Nothing to Send";
    }
  }
  if (send && log.length) {
    const note = await writeLog(log, week, PRESSED[scope.kind] ?? "Send my week", now, snaps);
    if (note) result.notes.push(note);
  }
  // Updates Available and its details, on the rows this run didn't text (2026-12-28). A run over everyone also
  // covers people on Project Week with no jobs now.
  const texted = new Set(log.map((e) => e.memberId));
  if (scope.kind !== "one" && scope.kind !== "refresh") for (const m of team) if (!members.includes(m) && (m.channels.length > 0 || m.sendDetails)) waiting.set(m.id, { pending: false, text: NO_JOBS });
  await sentDetails(team.filter((m) => texted.has(m.id)), new Set(log.filter((e) => e.status === "Needs Manual").map((e) => e.memberId)));
  const missed = await syncPending(team.filter((m) => !texted.has(m.id)), waiting, started + SEND_BY_MS);
  if (missed) result.notes.push(missed);
  return { ...result, ok: true };
}
