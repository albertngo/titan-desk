import "server-only";
import { appendBlocks, boardsParent, childrenOf, DS, normalId, notionPayout, NotionPayoutError, payoutNotionOn, queryAll } from "@/lib/notion/payoutApi";
import { dispatchConfigured, sendDispatchMessage } from "@/lib/make/client";
import { claimScheduledText } from "@/lib/ledger/client";
import { torontoClock } from "@/lib/projectWeek/changes";
import { COST, costLineOf, type Row } from "@/lib/projectWeek/rows";
import type { CostLine } from "@/lib/projectWeek/model";
import { geocode, resetLookups } from "./geo";
import { historyWhen, markWorkOrder, writeQaLog } from "./log";
import {
  ACTIVE_STATUSES,
  addDays,
  boardProblems,
  buildQaBoard,
  geoQuery,
  historyLine,
  makeSnapshot,
  phaseOf,
  QA_PROJECT,
  QA_TEAM,
  QA_WO,
  qaBoardBlocks,
  qaContractorOf,
  qaMessages,
  qaProjectOf,
  qaWorkOrderOf,
  SENDING,
  SETTINGS,
  short,
  torontoToday,
  weekOf,
  whatChanged,
  type LatLon,
  type QaContractor,
  type QaLogEntry,
  type QaProject,
  type QaWorkOrder,
} from "./model";

/**
 * The QA dispatch, in the app (Albert, 2026-12-11: "move it into the app like Project Week"; vault
 * `05_decisions/2026-12-11-qa-board-in-quote-app`). It replaces the titan-agents `qa-weekly-dispatch` routine's boards
 * and texts, and Make 4513744's per-contractor branches behind the Notify Contractor button.
 *
 * - `notify`: the Notify Contractor button on a QA Work Order (it sets Sending.... and calls /api/qa-dispatch). Only a
 *   work order still on Sending.... is acted on. That contractor's whole board is rebuilt (every open work order of
 *   theirs, not just this one), they are texted on their QA Dispatch Channels with what changed since their last text,
 *   and the work order becomes Notified Contractor or Error: Manual Send Needed, with a line in Sent History. It is never
 *   left on Sending.....
 * - `weekly`: Sunday 10 am Toronto, from Vercel's cron (2026-12-13; until then GitHub Actions, which never ran it on
 *   schedule). Every contractor's board is rebuilt and each one with open work orders is texted, however recently a
 *   Notify Contractor press texted them (Albert, 2026-12-11: "Id like Sunday to go out regardless of when they got the
 *   last one manually"; vault `05_decisions/2026-12-11-qa-texts-live-sunday-always`). Only once QA texts are live:
 *   until then the routine still sends on Sundays, and two Sunday texts must never go out.
 *
 * Boards are the same pages under Contractor Boards ("<Name> - Titan work orders"), found by Titan Team's Work Orders
 * Link. Texts go through the dispatch's Make 5030370, and only to the test phone until QUOTE_QA_DISPATCH_SEND is exactly
 * `live` (Albert's switch, flipped as a dated vault decision).
 */

export type QaScope = { kind: "weekly" } | { kind: "notify"; workOrderId: string };
export type QaResult = { ok: boolean; boards: { name: string; url: string }[]; sent: { name: string; channel: string; test: boolean }[]; notes: string[] };

const sendsLive = () => process.env.QUOTE_QA_DISPATCH_SEND?.trim() === "live";
const testPhone = () => process.env.QUOTE_PROJECT_WEEK_TEST_PHONE?.trim() || null;
const testEmail = () => {
  const e = process.env.QUOTE_PROJECT_WEEK_TEST_EMAIL?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};
const updatedLabel = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" }).format(d);
const published = (page: Record<string, unknown>): string | null => (typeof page.public_url === "string" && /^https:\/\//.test(page.public_url) ? page.public_url : null);

type BoardPage = { id: string; url: string; publicUrl: string | null };
const TITLE = (name: string) => `${name} - Titan work orders`;
const OLD_TITLE = (name: string) => `${name} ${String.fromCharCode(0x2014)} Titan work orders`;

/**
 * The contractor's board: the page their Work Orders Link points to if it is still under the boards page, else the one
 * titled for them there, else (only when `create`) a new one. Sets Work Orders Link only to a published address.
 */
async function qaBoardFor(c: QaContractor, parent: string, create: boolean, kids: () => Promise<{ id: string; title: string }[]>): Promise<BoardPage | null> {
  let page: Record<string, unknown> | null = null;
  const tryPage = async (id: string | null) => {
    if (!id || page) return;
    try {
      const found = await notionPayout("GET", `/pages/${id}`);
      const under = normalId(String((found.parent as Record<string, unknown> | undefined)?.page_id ?? ""));
      if (under === parent && !found.archived && !found.in_trash) page = found;
    } catch (e) {
      if (!(e instanceof NotionPayoutError && (e.status === 404 || e.status === 400))) throw e;
    }
  };
  await tryPage(normalId(c.boardUrl));
  if (!page) {
    const mine = (await kids()).find((k) => k.title === TITLE(c.name) || k.title === OLD_TITLE(c.name));
    await tryPage(mine?.id ?? null);
  }
  if (!page && create)
    page = await notionPayout("POST", "/pages", {
      parent: { type: "page_id", page_id: parent },
      icon: { type: "emoji", emoji: "\u{1F9F0}" },
      properties: { title: { title: [{ type: "text", text: { content: TITLE(c.name).slice(0, 200) } }] } },
    });
  if (!page) return null;
  const p = page as Record<string, unknown>;
  const id = normalId(String(p.id ?? ""));
  const publicUrl = published(p);
  const url = publicUrl ?? (typeof p.url === "string" ? p.url : null);
  if (!id || !url) return null;
  // The one field the run sets on a Titan Team row besides the send log: where this contractor's board is published.
  if (publicUrl && publicUrl !== c.boardUrl) await notionPayout("PATCH", `/pages/${c.id}`, { properties: { [QA_TEAM.boardUrl]: { url: publicUrl } } });
  return { id, url, publicUrl };
}

/** Rewrites the board: the new content goes on first, then the old is taken off, so it is never empty. */
async function publish(pageId: string, blocks: object[]): Promise<void> {
  const old = await childrenOf(pageId);
  await appendBlocks(pageId, blocks);
  for (const b of old) await notionPayout("DELETE", `/blocks/${normalId(b.id)}`);
}

export async function runQaDispatch(scope: QaScope, now = new Date()): Promise<QaResult> {
  const today = torontoToday(now);
  const result: QaResult = { ok: false, boards: [], sent: [], notes: [] };
  const notify = scope.kind === "notify";
  const clock = torontoClock(now);
  if (scope.kind === "weekly" && !(clock.weekday === 7 && clock.hour === 10)) return { ...result, ok: true, notes: ["Not Sunday 10 am in Toronto; nothing sent."] };
  if (scope.kind === "weekly" && !sendsLive()) return { ...result, ok: true, notes: ["QA texts aren't live yet (QUOTE_QA_DISPATCH_SEND), so the Sunday routine still sends; the app did nothing."] };
  if (!payoutNotionOn()) return { ...result, notes: ["The QA dispatch isn't set up on this deployment."] };
  const parent = boardsParent();
  if (!parent) return { ...result, notes: ["The QA dispatch has no boards page (QUOTE_PROJECT_WEEK_PARENT)."] };

  // A Notify press: only a work order still on Sending.... is acted on, so a second press can't text twice.
  let pressed: QaWorkOrder | null = null;
  let finished = false;
  const at = historyWhen(now);
  if (scope.kind === "notify") {
    const id = normalId(scope.workOrderId);
    if (!id) return { ...result, notes: ["No work order in the request."] };
    const page = await notionPayout("GET", `/pages/${id}`);
    const ds = normalId(String((page.parent as Record<string, unknown> | undefined)?.data_source_id ?? ""));
    if (ds !== DS.workOrders) return { ...result, notes: ["That page isn't a QA Work Order."] };
    pressed = qaWorkOrderOf(page as Row);
    if (pressed.status !== SENDING) return { ...result, ok: true, notes: [`${pressed.label} is ${pressed.status ?? "without a status"}, not Sending...., so nothing was sent (someone already handled it).`] };
    if (!pressed.contractorId) {
      await markWorkOrder(pressed.id, "Error: No Contractor Selected", pressed.history, historyLine(at, { ok: false, reason: "no Contractor To Fix is selected." }), today);
      return { ...result, ok: true, notes: [`${pressed.label} has no Contractor To Fix.`] };
    }
  }

  try {
    resetLookups();
    const team = new Map((await queryAll(DS.titanTeam, undefined, 500)).map((r) => qaContractorOf(r as Row)).map((c) => [c.id, c]));
    const open = (await queryAll(DS.workOrders, { or: ACTIVE_STATUSES.map((s) => ({ property: QA_WO.status, status: { equals: s } })) }, 1000)).map((r) => qaWorkOrderOf(r as Row));
    const completed = (await queryAll(DS.workOrders, { and: [{ property: QA_WO.status, status: { equals: "Done" } }, { property: QA_WO.completed, date: { on_or_after: addDays(today, -SETTINGS.completedLookbackDays) } }] }, 500)).map((r) => qaWorkOrderOf(r as Row));
    for (const w of open) if (!w.contractorId) result.notes.push(`${w.label} is ${w.status} but has no Contractor To Fix, so nobody receives it.`);

    // Who this run is for.
    let ids: string[];
    if (pressed?.contractorId) ids = [pressed.contractorId];
    else ids = [...new Set([...open, ...completed].flatMap((w) => (w.contractorId ? [w.contractorId] : [])).concat([...team.values()].filter((c) => c.boardUrl).map((c) => c.id)))];
    const contractors = ids.flatMap((id) => {
      const c = team.get(id);
      if (!c) result.notes.push("A work order's Contractor To Fix isn't a Titan Team row the app can read.");
      return c ? [c] : [];
    });
    const mine = (w: QaWorkOrder) => !!w.contractorId && ids.includes(w.contractorId);
    const ourOpen = open.filter(mine);
    const ourDone = completed.filter(mine);

    // The work orders' projects (each read once), and the contractors' own jobs on site now or starting soon.
    const projects = new Map<string, QaProject>();
    for (const pid of [...new Set([...ourOpen, ...ourDone].flatMap((w) => (w.projectId ? [w.projectId] : [])))]) {
      try {
        projects.set(pid, qaProjectOf((await notionPayout("GET", `/pages/${pid}`)) as Row));
      } catch (e) {
        console.error("qa project", e instanceof Error ? e.message.slice(0, 200) : typeof e);
      }
    }
    const pipeline = (await queryAll(DS.titanProjects, { and: [{ property: QA_PROJECT.start, date: { on_or_after: addDays(today, -SETTINGS.lookbackDays) } }, { property: QA_PROJECT.start, date: { on_or_before: addDays(today, SETTINGS.lookaheadDays) } }] }, 1000))
      .map((r) => qaProjectOf(r as Row))
      .filter((p) => phaseOf(p, today) !== null && p.contractors.some((c) => ids.includes(c)));

    // What Titan owes them: every Project Costs line on the work orders' projects, paid or not.
    const lines: CostLine[] = [];
    const pids = [...projects.keys()];
    for (let i = 0; i < pids.length; i += 40)
      lines.push(...(await queryAll(DS.projectCosts, { or: pids.slice(i, i + 40).map((id) => ({ property: COST.project, relation: { contains: id } })) }, 3000)).map((r) => costLineOf(r as Row)));

    // Where each place is. One that can't be placed has no nearby jobs, and the run says so.
    const coords = new Map<string, LatLon>();
    const fixIds = new Set([...ourOpen].flatMap((w) => (w.projectId ? [w.projectId] : [])));
    for (const p of [...[...projects.values()].filter((p) => fixIds.has(p.id)), ...pipeline]) {
      if (coords.has(p.id)) continue;
      const q = geoQuery(p.street, p.city);
      const hit = q ? await geocode(q) : null;
      if (hit) coords.set(p.id, hit);
      else if (fixIds.has(p.id)) result.notes.push(`${p.customer ?? "A work order's job"}: the address couldn't be placed (${q ? "no match" : "no street address"}), so no nearby jobs were worked out.`);
    }

    let kidsCache: { id: string; title: string }[] | null = null;
    const kids = async () => {
      kidsCache ??= (await childrenOf(parent)).flatMap((b) => (b.type === "child_page" ? [{ id: normalId(b.id) ?? b.id, title: String((b.child_page as { title?: string } | undefined)?.title ?? "") }] : []));
      return kidsCache;
    };

    const send = notify || scope.kind === "weekly";
    if (send && !dispatchConfigured()) result.notes.push("Texts aren't switched on for this deployment (the Make dispatch hook isn't set); the boards were still updated.");
    const log: QaLogEntry[] = [];
    const snaps = new Map<string, string>();
    const reached: string[] = [];
    let whyNot: string | null = null;

    for (const c of contractors) {
      const board = buildQaBoard({ contractor: c, today, open: ourOpen, completed: ourDone, projects, pipeline, coords, lines });
      if (notify) {
        const w = whatChanged(c.snapshot, board, pressed?.id ?? null);
        board.changes = w.lines;
        board.marks = w.marks;
      }
      result.notes.push(...boardProblems(board, lines).filter((n) => !notify || !n.includes("still on Sending....")));
      const count = board.items.length;
      const manual = (reason: string) => {
        log.push({ memberId: c.id, name: c.name, status: "Needs Manual", channel: "None", test: !sendsLive(), count, reason });
        whyNot ??= reason;
      };
      try {
        const page = await qaBoardFor(c, parent, count > 0 || board.done.length > 0, kids);
        if (!page) continue;
        await publish(page.id, qaBoardBlocks(board, updatedLabel(now)));
        result.boards.push({ name: c.name, url: page.url });
        snaps.set(c.id, makeSnapshot(board));
        if (!send || !count) continue;
        if (!dispatchConfigured()) {
          manual("Texts aren't switched on for this deployment (the Make dispatch hook isn't set).");
          continue;
        }
        if (!page.publicUrl) {
          const why = `${c.name}'s work orders board isn't published yet. Open it under Contractor Boards, Share, Publish, then press Notify Contractor again.`;
          result.notes.push(why);
          manual(why);
          continue;
        }
        const { messages, skipped } = qaMessages(board, page.publicUrl, notify);
        for (const s of skipped) {
          result.notes.push(`${c.name}: ${s}`);
          manual(s);
        }
        if (!messages.length && !skipped.length) manual(`${c.name} has no QA Dispatch Channels set in Titan Team, so nothing was sent.`);
        // The guard (Albert, 2026-12-13; vault 05_decisions/2026-12-13-scheduled-send-guards-in-ledger): a live Sunday send
        // claims this contractor and today in the ledger first, so a repeated cron delivery never texts them twice.
        if (scope.kind === "weekly" && sendsLive() && messages.length) {
          const claim = await claimScheduledText({ send: "qa_sunday", memberId: c.id, date: today }, now);
          if (claim === "duplicate") {
            result.notes.push(`${c.name} already had today's Sunday text; this repeated run sent nothing.`);
            continue;
          }
          if (claim === "unavailable") result.notes.push(`LEDGER needs_attention: ${c.name}'s Sunday text couldn't be claimed in the ledger, so it went without the duplicate check.`);
        }
        for (const m of messages) {
          const entry = { memberId: c.id, name: c.name, channel: m.channel, test: !sendsLive(), count };
          try {
            if (sendsLive()) await sendDispatchMessage({ name: c.name, ...m });
            else if (m.channel === "Email" && testEmail()) await sendDispatchMessage({ name: c.name, ...m, email: testEmail(), subject: `[Test for ${c.name}] ${m.subject ?? ""}`.trim(), text: `[Test: for ${c.name} to ${m.email}]\n${m.text}` });
            else {
              const phone = testPhone();
              if (!phone) {
                const why = "QA texts are in test mode and QUOTE_PROJECT_WEEK_TEST_PHONE is empty, so no text went out.";
                log.push({ ...entry, status: "Needs Manual", reason: why });
                whyNot ??= why;
                continue;
              }
              await sendDispatchMessage({ name: c.name, channel: "SMS", phone, whatsapp_group_id: null, text: `[Test: QA for ${c.name} by ${m.channel}${m.email ? ` to ${m.email}` : ""}]\n${m.text}` });
            }
            result.sent.push({ name: c.name, channel: m.channel, test: !sendsLive() });
            log.push({ ...entry, status: "Sent Successfully", reason: null });
            if (sendsLive()) reached.push(m.channel);
          } catch (e) {
            const why = e instanceof Error ? e.message.slice(0, 300) : "failed";
            result.notes.push(`${c.name} (${m.channel}): ${why.slice(0, 160)}`);
            log.push({ ...entry, status: "Needs Manual", reason: why });
            whyNot ??= why;
          }
        }
        if (!sendsLive() && messages.length) whyNot ??= `QA texts are in test mode, so the text went to the test phone, not to ${c.name}.`;
      } catch (e) {
        const why = e instanceof Error ? e.message.slice(0, 300) : "failed";
        console.error("qa dispatch", c.name, why);
        result.notes.push(`${c.name}: ${why.slice(0, 160)}`);
        if (send && count) manual(`The board or text failed: ${why}`);
      }
    }

    if (log.length) {
      const note = await writeQaLog(log, weekOf(today), notify ? `Notify button, ${pressed?.label ?? ""}`.trim() : "Weekly run", now, snaps);
      if (note) result.notes.push(note);
    }
    if (pressed) {
      const c = team.get(pressed.contractorId ?? "");
      if (reached.length) await markWorkOrder(pressed.id, "Notified Contractor", pressed.history, historyLine(at, { ok: true, name: c?.name ?? "", channels: [...new Set(reached)] }), today);
      else await markWorkOrder(pressed.id, "Error: Manual Send Needed", pressed.history, historyLine(at, { ok: false, reason: whyNot ?? "nothing went out." }), today);
      finished = true;
    }
    result.notes.unshift(`QA dispatch week of ${short(weekOf(today))}: ${result.boards.length} board(s), ${result.sent.length} message(s)${sendsLive() ? "" : " (test mode)"}.`);
    return { ...result, ok: true };
  } finally {
    // A press is never left on Sending.... (2026-12-10): whatever failed, the run's last act says so.
    if (pressed && !finished) {
      try {
        await markWorkOrder(pressed.id, "Error: Manual Send Needed", pressed.history, historyLine(at, { ok: false, reason: "the app's run failed before it could send; see the function log." }), today);
      } catch (e) {
        console.error("qa dispatch mark", e instanceof Error ? e.message.slice(0, 200) : typeof e);
      }
    }
  }
}
