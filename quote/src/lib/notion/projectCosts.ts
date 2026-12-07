import "server-only";
import { cardMark, COST, jobOf, text, type Row } from "@/lib/projectWeek/rows";
import { money } from "@/lib/projectWeek/model";
import { findPayee, payeeProblem } from "@/lib/payout/team";
import { listTeam } from "./team";
import { EXTERNAL_MARK, externalIdOf, externalMark, externalPlan, type ExistingExternal, type WantedExternal } from "@/lib/costs/external";
import { addedBy, COST_MARK, costChanges, costFixProblem, costRemoveProblem, REMOVED_PREFIX, type CostFix, type CostCategory, type CostWhy } from "@/lib/costs/plusCost";
import { appendBlocks, DS, normalId, notionPayout, NotionPayoutError, payoutNotionOn, queryAll, uploadJpeg } from "./payoutApi";

/**
 * A final payout card into Notion Project Costs (Albert, 2026-11-24: "Yes on final and update own line. It should post
 * the screenshot of the payout card to the page. And append only if it gets updated for a log of the history"; vault
 * `05_decisions/2026-11-24-installer-project-week-boards`). The only file that writes Project Costs: payout cards, and since
 * 2026-12-02 materials bought outside (`syncExternalLines()`) and +Cost (`addProjectCost()`), at the end of this file.
 *
 * - One line per card, found by the card's mark in Notes (`quote-card:<quote>/<card>`). A line without the mark (typed
 *   by hand) is never read for writing, changed or removed.
 * - First time: a Labor line, Assigned To the card's Titan Team person (its row id since 2026-11-28; a card saved before
 *   is matched by Name, then the Old Card Name, exactly one, or nothing is written), Calculated (1/3) ticked, the
 *   card's picture on the page.
 * - Again: the line's Cost, Assigned To and Name are updated, and a dated entry (old to new amount, the new picture) is
 *   added under the earlier ones, which are never edited.
 * - Refused once the line has a Paid Out Date (2/3) or a Paid Reference (3/3), or points at another project.
 */

export type CardSync =
  | { ok: true; pageId: string; memberId: string; warning: string | null }
  | { ok: false; message: string };

export type CardSyncInput = {
  quoteRecordId: string;
  cardId: string;
  contractor: string;
  /** The card's Titan Team row (2026-11-28); null on a card saved before, matched by name instead. */
  memberId: string | null;
  total: number;
  /** "PP-123" or the quote number. */
  ref: string | null;
  projectUrl: string | null;
  by: string;
  jpeg: Uint8Array;
  filename: string;
  /** The card in one line, for the entry. */
  summary: string;
  /** The work on the card (cardScope), shown on the installer's Project Week page. */
  scope: string;
};

const when = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(d);

const rt = (content: string) => [{ type: "text", text: { content: content.slice(0, 1900) } }];
/** Notes on a card's line: the mark first (how the app finds it), then the work, read back by the Project Week page. */
const notesFor = (mark: string, scope: string) => `${mark} Work: ${scope.replace(/\. Made by/g, ", made by") || "see the card"}. Made by the quote app from the payout card. Change the card in the quote app, not this line.`;

export async function syncCardToProjectCosts(c: CardSyncInput): Promise<CardSync> {
  if (!payoutNotionOn()) return { ok: false, message: "Project Costs isn't connected on this app yet." };
  const projectId = normalId(c.projectUrl);
  if (!projectId) return { ok: false, message: "This quote has no Notion project yet. It's filled in once the job is won; mark the card final after that." };
  try {
    const match = findPayee(await listTeam(), { memberId: c.memberId, contractor: c.contractor });
    if (!match.ok) return { ok: false, message: `${payeeProblem(match, c.contractor)} Nothing went to Project Costs.` };
    const member = match.payee;
    const project = jobOf((await notionPayout("GET", `/pages/${projectId}`)) as Row);
    const warning = project.contractors.includes(member.id)
      ? null
      : `${member.name} isn't in this project's Contractor list in Notion, so the payout won't show on their Project Week page until they're added.`;

    const mark = cardMark(c.quoteRecordId, c.cardId);
    const existing = await queryAll(DS.projectCosts, { property: COST.notes, rich_text: { contains: mark } }, 5);
    if (existing.length > 1) return { ok: false, message: "Project Costs has two lines for this card. Delete the extra one in Notion, then mark it final again." };

    const now = new Date();
    const name = `Labour: ${c.contractor.trim()}${c.ref ? ` (${c.ref})` : ""}`.slice(0, 200);
    const upload = await uploadJpeg(c.jpeg, c.filename);
    const image = { object: "block", type: "image", image: { type: "file_upload", file_upload: { id: upload } } };

    if (!existing.length) {
      const page = await notionPayout("POST", "/pages", {
        parent: { type: "data_source_id", data_source_id: DS.projectCosts },
        properties: {
          [COST.name]: { title: rt(name) },
          [COST.category]: { select: { name: "Labor" } },
          [COST.project]: { relation: [{ id: projectId }] },
          [COST.assignedTo]: { relation: [{ id: member.id }] },
          [COST.cost]: { number: c.total },
          [COST.calculated]: { checkbox: true },
          [COST.source]: { select: { name: "Quote" } },
          [COST.notes]: { rich_text: rt(notesFor(mark, c.scope)) },
        },
        children: [
          { object: "block", type: "heading_3", heading_3: { rich_text: rt(`${when(now)}: marked final by ${c.by}, ${money(c.total)}`) } },
          { object: "block", type: "paragraph", paragraph: { rich_text: rt(c.summary) } },
          image,
        ],
      });
      const id = normalId(String(page.id ?? ""));
      if (!id) return { ok: false, message: "Notion made the line but gave no id. Check Project Costs before trying again." };
      return { ok: true, pageId: id, memberId: member.id, warning };
    }

    const line = existing[0];
    const id = normalId(line.id)!;
    const p = line.properties ?? {};
    const paidOut = (p[COST.paidOut]?.date as { start?: string } | null | undefined)?.start;
    const paidRef = ((p[COST.paidRef]?.rich_text as { plain_text?: string }[] | undefined) ?? []).map((r) => r.plain_text ?? "").join("").trim();
    if (paidOut || paidRef) return { ok: false, message: "This payout has already been paid out in Notion, so it can't change. Add a new line in Project Costs for anything extra." };
    const linked = ((p[COST.project]?.relation as { id?: string }[] | undefined) ?? []).map((r) => normalId(r.id ?? ""));
    if (linked.length && !linked.includes(projectId)) return { ok: false, message: "This card's Project Costs line points at a different project. Check it in Notion first." };
    const before = typeof p[COST.cost]?.number === "number" ? (p[COST.cost].number as number) : null;

    await notionPayout("PATCH", `/pages/${id}`, {
      properties: {
        [COST.name]: { title: rt(name) },
        [COST.cost]: { number: c.total },
        [COST.assignedTo]: { relation: [{ id: member.id }] },
        [COST.calculated]: { checkbox: true },
        [COST.notes]: { rich_text: rt(notesFor(mark, c.scope)) },
      },
    });
    const change = before === null ? money(c.total) : before === c.total ? `${money(c.total)}, amount unchanged` : `${money(before)} to ${money(c.total)}`;
    await appendBlocks(id, [
      { object: "block", type: "divider", divider: {} },
      { object: "block", type: "heading_3", heading_3: { rich_text: rt(`${when(now)}: changed by ${c.by}, ${change}`) } },
      { object: "block", type: "paragraph", paragraph: { rich_text: rt(c.summary) } },
      image,
    ]);
    return { ok: true, pageId: id, memberId: member.id, warning };
  } catch (e) {
    console.error("project costs sync", e instanceof Error ? e.message.slice(0, 300) : typeof e);
    const m = e instanceof NotionPayoutError ? e.message : "Notion didn't answer";
    return { ok: false, message: `The payout didn't reach Project Costs (${m.slice(0, 160)}). Try again.` };
  }
}

/* ---------- materials bought outside, and costs added by hand (Albert, 2026-12-02) ---------- */
//
// Vault 05_decisions/2026-12-02-quote-change-kind-and-bought-fields and -quote-plus-cost-settings-list. These lines carry
// their own marks (`quote-ext:` and `quote-cost:`), never an Assigned To and never Calculated (1/3), so no installer's
// payout or Project Week page ever counts them. A line typed by hand, or a card's line, is never read for writing.

type Props = Record<string, Record<string, unknown>>;
const paidOf = (p: Props) =>
  Boolean((p[COST.paidOut]?.date as { start?: string } | null | undefined)?.start) ||
  Boolean(((p[COST.paidRef]?.rich_text as { plain_text?: string }[] | undefined) ?? []).map((r) => r.plain_text ?? "").join("").trim());
const notesText = (p: Props) => ((p[COST.notes]?.rich_text as { plain_text?: string }[] | undefined) ?? []).map((r) => r.plain_text ?? "").join("");
const linkedTo = (p: Props) => ((p[COST.project]?.relation as { id?: string }[] | undefined) ?? []).map((r) => normalId(r.id ?? ""));

export type ExternalSyncInput = {
  quoteRecordId: string;
  projectUrl: string | null;
  /** "PP-123" or the quote number. */
  ref: string | null;
  wanted: WantedExternal[];
  /** Why now, for the dated entry: "won", "change 2 sent". */
  occasion: string;
};
export type ExternalSync = { ok: true; created: number; updated: number; zeroed: number } | { ok: false; message: string };

const externalNotes = (mark: string, ref: string | null) =>
  `${mark} Bought outside Lightspeed. Quoted Cost is the quote's cost; put the receipt's amount in Cost (post it in Returns/Extras: RECEIPT · ${ref ?? "PP-####"}). Made by the quote app; the quote changes Quoted Cost, never Cost.`;

/** Materials (External) lines for one contract: made, kept up to date (Quoted Cost only) and set to 0, never deleted. */
export async function syncExternalLines(x: ExternalSyncInput): Promise<ExternalSync> {
  if (!payoutNotionOn()) return { ok: false, message: "Project Costs isn't connected on this app yet." };
  const projectId = normalId(x.projectUrl);
  if (!projectId) return { ok: false, message: "This quote has no Notion project yet." };
  try {
    const rows = await queryAll(DS.projectCosts, { property: COST.notes, rich_text: { contains: `${EXTERNAL_MARK}${x.quoteRecordId}/` } }, 200);
    const existing: ExistingExternal[] = rows.flatMap((r) => {
      const p = (r.properties ?? {}) as Props;
      const id = externalIdOf(notesText(p), x.quoteRecordId);
      if (!id) return [];
      const linked = linkedTo(p);
      return [{ pageId: normalId(r.id)!, id, quoted: typeof p[COST.quoted]?.number === "number" ? (p[COST.quoted].number as number) : null, paid: paidOf(p), otherProject: linked.length > 0 && !linked.includes(projectId) }];
    });
    const steps = externalPlan(x.wanted, existing);
    const now = when(new Date());
    const counts = { created: 0, updated: 0, zeroed: 0 };
    for (const s of steps) {
      if (s.kind === "create") {
        await notionPayout("POST", "/pages", {
          parent: { type: "data_source_id", data_source_id: DS.projectCosts },
          properties: {
            [COST.name]: { title: rt(`Outside: ${s.want.name}${x.ref ? ` (${x.ref})` : ""}`.slice(0, 200)) },
            [COST.category]: { select: { name: "Materials (External)" } },
            [COST.project]: { relation: [{ id: projectId }] },
            [COST.quoted]: { number: s.want.quoted },
            [COST.source]: { select: { name: "Quote" } },
            ...(s.want.reason ? { [COST.reason]: { rich_text: rt(s.want.reason) } } : {}),
            [COST.notes]: { rich_text: rt(externalNotes(externalMark(x.quoteRecordId, s.want.id), x.ref)) },
          },
          children: [{ object: "block", type: "paragraph", paragraph: { rich_text: rt(`${now}: ${x.occasion}, quoted cost ${money(s.want.quoted)}.`) } }],
        });
        counts.created++;
      } else {
        const to = s.kind === "update" ? s.want.quoted : 0;
        await notionPayout("PATCH", `/pages/${s.pageId}`, {
          properties: { [COST.quoted]: { number: to }, ...(s.kind === "update" && s.want.reason ? { [COST.reason]: { rich_text: rt(s.want.reason) } } : {}) },
        });
        const was = s.before === null ? "blank" : money(s.before);
        const why = s.kind === "zero" ? "no longer on the contract" : "the quote changed";
        await appendBlocks(s.pageId, [{ object: "block", type: "paragraph", paragraph: { rich_text: rt(`${now}: ${x.occasion}, ${why}: quoted cost ${was} to ${money(to)}.`) } }]);
        counts[s.kind === "zero" ? "zeroed" : "updated"]++;
      }
    }
    return { ok: true, ...counts };
  } catch (e) {
    console.error("external costs sync", e instanceof Error ? e.message.slice(0, 300) : typeof e);
    const m = e instanceof NotionPayoutError ? e.message : "Notion didn't answer";
    return { ok: false, message: `Outside materials didn't reach Project Costs (${m.slice(0, 160)}).` };
  }
}

export type ProjectCostInput = {
  quoteRecordId: string;
  projectUrl: string | null;
  ref: string | null;
  amount: number;
  category: CostCategory;
  why: CostWhy | null;
  note: string;
  by: string;
};

/** +Cost (2026-12-02): one line a person adds from Won or Complete. Always a new line; the app never changes it after. */
export async function addProjectCost(c: ProjectCostInput): Promise<{ ok: true; pageId: string } | { ok: false; message: string }> {
  if (!payoutNotionOn()) return { ok: false, message: "Project Costs isn't connected on this app yet." };
  const projectId = normalId(c.projectUrl);
  if (!projectId) return { ok: false, message: "This quote has no Notion project yet, so there is nowhere to put the cost." };
  const mark = `${COST_MARK}${c.quoteRecordId}/${crypto.randomUUID().slice(0, 8)}`;
  try {
    const page = await notionPayout("POST", "/pages", {
      parent: { type: "data_source_id", data_source_id: DS.projectCosts },
      properties: {
        [COST.name]: { title: rt(`${c.note.trim() || c.category}${c.ref ? ` (${c.ref})` : ""}`.slice(0, 200)) },
        [COST.category]: { select: { name: c.category } },
        [COST.project]: { relation: [{ id: projectId }] },
        [COST.cost]: { number: c.amount },
        [COST.source]: { select: { name: "Manual" } },
        ...(c.why ? { [COST.why]: { select: { name: c.why } } } : {}),
        [COST.notes]: { rich_text: rt(`${mark} Added with Cost on +C/O in the quote app by ${c.by}. ${c.note.trim()}`.trim()) },
      },
      children: [{ object: "block", type: "paragraph", paragraph: { rich_text: rt(`${when(new Date())}: added by ${c.by}, ${money(c.amount)}.`) } }],
    });
    const id = normalId(String(page.id ?? ""));
    return id ? { ok: true, pageId: id } : { ok: false, message: "Notion made the line but gave no id. Check Project Costs before adding it again." };
  } catch (e) {
    console.error("project cost add", e instanceof Error ? e.message.slice(0, 300) : typeof e);
    const m = e instanceof NotionPayoutError ? e.message : "Notion didn't answer";
    return { ok: false, message: `The cost didn't reach Project Costs (${m.slice(0, 160)}). Try again.` };
  }
}

export type CostChange = { kind: "fix"; fix: CostFix } | { kind: "remove"; reason: string };

/**
 * Fix or Remove a cost the app added (Albert, 2026-12-07; vault 05_decisions/2026-12-07-quote-cost-fix-and-remove). Only a
 * line carrying this quote's +Cost mark, on this project, not paid out; only when `may(addedBy)` says the person can. The
 * line is changed in place and a dated note goes on its page; Remove sets the amount to $0. Never deletes a line.
 */
export async function changeAddedCost(x: {
  pageId: string;
  quoteRecordId: string;
  projectUrl: string | null;
  ref: string | null;
  by: string;
  change: CostChange;
  may: (addedBy: string | null) => boolean;
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  if (!payoutNotionOn()) return { ok: false, message: "Project Costs isn't connected on this app yet." };
  const id = normalId(x.pageId);
  const projectId = normalId(x.projectUrl);
  if (!id || !projectId) return { ok: false, message: "That cost or its project couldn't be found." };
  try {
    const line = (await notionPayout("GET", `/pages/${id}`)) as Row & { archived?: boolean; in_trash?: boolean };
    const p = (line.properties ?? {}) as Props;
    const notes = (text(p[COST.notes]) ?? "");
    if (line.archived || line.in_trash) return { ok: false, message: "That cost was deleted in Notion." };
    if (!notes.startsWith(`${COST_MARK}${x.quoteRecordId}/`)) return { ok: false, message: "Only costs added in the app can be changed here. Change this one in Notion." };
    const linked = ((p[COST.project]?.relation as { id?: string }[] | undefined) ?? []).map((r) => normalId(r.id ?? ""));
    if (!linked.includes(projectId)) return { ok: false, message: "That cost points at a different project. Check it in Notion." };
    if (paidOf(p)) return { ok: false, message: "That cost has been paid out in Notion, so it can't change here." };
    const who = addedBy(notes);
    if (!x.may(who)) return { ok: false, message: `Only ${who ?? "whoever added it"} or an admin can change this cost.` };

    const name = (text(p[COST.name]) ?? "");
    const amount = typeof p[COST.cost]?.number === "number" ? (p[COST.cost].number as number) : null;
    const category = (p[COST.category]?.select as { name?: string } | null | undefined)?.name ?? null;
    const why = (p[COST.why]?.select as { name?: string } | null | undefined)?.name ?? null;
    const suffix = x.ref ? ` (${x.ref})` : "";
    const note = name.endsWith(suffix) ? name.slice(0, name.length - suffix.length) : name;
    const now = { amount, category, why, note, name };
    const day = when(new Date());

    if (x.change.kind === "remove") {
      const reason = x.change.reason.replace(/\s+/g, " ").trim().slice(0, 200);
      const bad = costRemoveProblem(reason, now);
      if (bad) return { ok: false, message: bad };
      await notionPayout("PATCH", `/pages/${id}`, {
        properties: {
          [COST.name]: { title: rt(`${REMOVED_PREFIX}${name}`) },
          [COST.cost]: { number: 0 },
          [COST.notes]: { rich_text: rt(`${notes} Removed ${day} by ${x.by}: ${reason}.`) },
        },
      });
      await appendBlocks(id, [{ object: "block", type: "paragraph", paragraph: { rich_text: rt(`${day}: removed by ${x.by}, ${money(amount ?? 0)} to ${money(0)}. Why: ${reason}.`) } }]);
      return { ok: true, message: `Removed: set to ${money(0)} in Notion, with the reason on the line.` };
    }

    const typed = String(x.change.fix.note ?? "").replace(/\s+/g, " ").trim();
    const fix = { ...x.change.fix, amount: Math.round(Number(x.change.fix.amount) * 100) / 100, note: (suffix && typed.endsWith(suffix) ? typed.slice(0, -suffix.length) : typed).slice(0, 200), reason: String(x.change.fix.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 200) };
    const bad = costFixProblem(fix, now);
    if (bad) return { ok: false, message: bad };
    const changed = costChanges(now, fix).join("; ");
    await notionPayout("PATCH", `/pages/${id}`, {
      properties: {
        [COST.name]: { title: rt(`${fix.note}${suffix}`.slice(0, 200)) },
        [COST.cost]: { number: fix.amount },
        [COST.category]: { select: { name: fix.category as CostCategory } },
        [COST.why]: { select: fix.why ? { name: fix.why as CostWhy } : null },
        [COST.notes]: { rich_text: rt(`${notes} Fixed ${day} by ${x.by}: ${fix.reason}.`) },
      },
    });
    await appendBlocks(id, [{ object: "block", type: "paragraph", paragraph: { rich_text: rt(`${day}: fixed by ${x.by}: ${changed}. Why: ${fix.reason}.`) } }]);
    return { ok: true, message: "Fixed in Notion, with what it was on the line." };
  } catch (e) {
    console.error("project cost change", e instanceof Error ? e.message.slice(0, 300) : typeof e);
    const m = e instanceof NotionPayoutError ? e.message : "Notion didn't answer";
    return { ok: false, message: `The change didn't reach Project Costs (${m.slice(0, 160)}). Try again.` };
  }
}
