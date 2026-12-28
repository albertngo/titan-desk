import type { CostLine, CrewDates, Job, Member, OpenWorkOrder } from "./model";
import type { Payee } from "@/lib/payout/team";

/**
 * Reading Notion rows for Project Week (2026-11-24). Pure; the requests are in src/lib/notion/payoutApi.ts. Property
 * names are Titan's Notion names; the four new ones (Rate Card Name, Project Week Link and Project Week Channels on Titan
 * Team, CCAM Share Link on Titan Projects) are made by hand in Notion.
 */

type Props = Record<string, Record<string, unknown>>;
export type Row = { id: string; properties?: Props };

/** What the quote app writes into a Project Costs line's Notes so it only ever touches its own lines. */
export const CARD_MARK = "quote-card:";
export const cardMark = (quoteRecordId: string, cardId: string) => `${CARD_MARK}${quoteRecordId}/${cardId}`;

export const TEAM = { name: "Name", role: "Role", active: "Active", phone: "Phone", channels: "Project Week Channels", groupId: "WhatsApp Group ID", rateCardName: "Old Card Name", boardUrl: "Project Week Link", email: "Email", sendStatus: "Project Week Status", sendDetails: "Project Week Details", sentDate: "Project Week Sent", lastSent: "Project Week Snapshot", notionUser: "Notion User", crewLanguage: "Crew Language" } as const;
export const PROJECT = { customer: "Name", street: "Street Address", city: "City", phone: "Contact", type: "Project Type", start: "Confirmed Start Date", end: "Project End Date", contractors: "Contractor", shareLink: "CCAM Share Link", camUrl: "CompanyCam Link", pm: "Project Manager", quoteLink: "Quote Link", deal: "Type of Deal", disposal: "Assign Disposal", delivery: "Assign Delivery" } as const;
export const COST = { name: "Name", category: "Category", project: "Project", assignedTo: "Assigned To", cost: "Cost", calculated: "Calculated (1/3)", paidOut: "Paid Out Date (2/3)", paidRef: "Paid Reference (3/3)", notes: "Notes", source: "Cost Source", quoted: "Quoted Cost", reason: "Change Order Reason", why: "Why?" } as const;
/**
 * Crew Schedule (Albert, 2026-12-02; vault `05_decisions/2026-12-02-crew-schedule-two-contractors`): one row per
 * contractor per project, only when the contractors' days differ. Read only.
 */
export const CREW = { project: "Project", contractor: "Contractor", dates: "Dates", work: "Work" } as const;
export const WORK_ORDER = { status: "Status", contractor: "Contractor To Fix", project: "Project" } as const;
/** The QA dispatch's active statuses (Sending.... has four dots). */
export const OPEN_WO_STATUSES = ["Sending....", "Notified Contractor", "Sent to Projects"];

const dashed = (id: string) => {
  const h = id.replace(/-/g, "").toLowerCase();
  return h.length === 32 ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : id.toLowerCase();
};

export function text(p: Record<string, unknown> | undefined): string | null {
  if (!p) return null;
  const rich = (p.rich_text ?? p.title) as { plain_text?: string }[] | undefined;
  if (Array.isArray(rich)) return rich.map((r) => r.plain_text ?? "").join("").trim() || null;
  for (const k of ["phone_number", "url", "email"]) if (typeof p[k] === "string" && (p[k] as string).trim()) return (p[k] as string).trim();
  const sel = (p.select ?? p.status) as { name?: string } | null | undefined;
  if (sel && typeof sel.name === "string") return sel.name;
  return null;
}

export const relation = (p: Record<string, unknown> | undefined): string[] =>
  Array.isArray(p?.relation) ? (p!.relation as { id?: string }[]).flatMap((r) => (typeof r.id === "string" ? [dashed(r.id)] : [])) : [];

/** A people property's user ids. */
export const people = (p: Record<string, unknown> | undefined): string[] =>
  Array.isArray(p?.people) ? (p!.people as { id?: string }[]).flatMap((u) => (typeof u.id === "string" ? [dashed(u.id)] : [])) : [];

export const multi = (p: Record<string, unknown> | undefined): string[] =>
  Array.isArray(p?.multi_select) ? (p!.multi_select as { name?: string }[]).flatMap((r) => (typeof r.name === "string" ? [r.name] : [])) : [];

export const dateStart = (p: Record<string, unknown> | undefined): string | null => {
  const s = (p?.date as { start?: unknown } | null | undefined)?.start;
  return typeof s === "string" ? s.slice(0, 10) : null;
};

/** A date property's end, or its start when it is a single day. */
export const dateEnd = (p: Record<string, unknown> | undefined): string | null => {
  const e = (p?.date as { end?: unknown } | null | undefined)?.end;
  return typeof e === "string" ? e.slice(0, 10) : dateStart(p);
};

const num = (p: Record<string, unknown> | undefined): number | null => (typeof p?.number === "number" ? (p.number as number) : null);
const check = (p: Record<string, unknown> | undefined): boolean => p?.checkbox === true;

/** A WhatsApp group id pasted as a link ("[1203...@g.us](mailto:...)") read bare, as the QA dispatch does. */
export function cleanGroupId(v: string | null): string | null {
  if (!v) return null;
  return v.match(/\d{8,}(?:-\d+)?@g\.us/)?.[0] ?? (v.trim() || null);
}

/**
 * The snapshot column's old name (Albert, 2026-11-28: it read like a date). Notion renames a column in place, so until
 * every deployment runs this code the column may carry either name: read both, and write whichever the row has.
 */
/**
 * Old Card Name was Rate Card Name until 2026-11-28 (Albert: "check the Rate card matches in Notion to the app/airtable").
 * The Rate Card's contractors are spelled as the Titan Team Name now, so the column keeps only the old names on payout
 * cards saved before that day. Read under either name while deployments catch up; the app never writes it.
 */
export const OLD_CARD_NAME_WAS = "Rate Card Name";

export const LAST_SENT_OLD = "Project Week Last Sent";
export const snapshotKey = (props: Record<string, unknown> | undefined): string => (props && !(TEAM.lastSent in props) && LAST_SENT_OLD in props ? LAST_SENT_OLD : TEAM.lastSent);

export function memberOf(r: Row): Member {
  const p = r.properties ?? {};
  return {
    id: dashed(r.id),
    name: text(p[TEAM.name]) ?? "",
    phone: text(p[TEAM.phone]),
    channels: multi(p[TEAM.channels]),
    groupId: cleanGroupId(text(p[TEAM.groupId])),
    email: text(p[TEAM.email]),
    boardUrl: text(p[TEAM.boardUrl]),
    lastSent: text(p[snapshotKey(p)]),
    lastSentOn: dateStart(p[TEAM.sentDate]),
    userIds: people(p[TEAM.notionUser]),
    sendStatus: text(p[TEAM.sendStatus]),
    sendDetails: text(p[TEAM.sendDetails]),
    crewLanguage: text(p[TEAM.crewLanguage]),
  };
}

/** A Titan Team row as a payout card's contractor (2026-11-28, src/lib/payout/team.ts). */
export function payeeOf(r: Row): Payee {
  const p = r.properties ?? {};
  return { id: dashed(r.id), name: text(p[TEAM.name]) ?? "", oldName: text(p[TEAM.rateCardName] ?? p[OLD_CARD_NAME_WAS]), active: check(p[TEAM.active]), roles: multi(p[TEAM.role]) };
}

export function jobOf(r: Row): Job {
  const p = r.properties ?? {};
  const link = text(p[PROJECT.shareLink]);
  return {
    id: dashed(r.id),
    customer: text(p[PROJECT.customer]),
    street: text(p[PROJECT.street]),
    city: text(p[PROJECT.city]),
    phone: text(p[PROJECT.phone]),
    type: text(p[PROJECT.type]),
    start: dateStart(p[PROJECT.start]),
    end: dateStart(p[PROJECT.end]),
    contractors: relation(p[PROJECT.contractors]),
    shareLink: link && /^https:\/\//.test(link) ? link : null,
    camUrl: text(p[PROJECT.camUrl]),
    pmIds: people(p[PROJECT.pm]),
    quoteLink: text(p[PROJECT.quoteLink]),
    deal: text(p[PROJECT.deal]),
  };
}

/** The work a card-made line's Notes carry ("... Work: <scope>. Made by the quote app ..."), or null. */
export function workOf(notes: string | null): string | null {
  if (!notes || !notes.includes(CARD_MARK)) return null;
  const m = notes.match(/Work: (.*?)\. Made by the quote app/);
  return m && m[1].trim() && m[1].trim() !== "see the card" ? m[1].trim() : null;
}

export function costLineOf(r: Row): CostLine {
  const p = r.properties ?? {};
  return {
    id: dashed(r.id),
    name: text(p[COST.name]) ?? "",
    projectId: relation(p[COST.project])[0] ?? null,
    assignedTo: relation(p[COST.assignedTo]),
    cost: num(p[COST.cost]),
    calculated: check(p[COST.calculated]),
    paid: Boolean(text(p[COST.paidRef])),
    fromCard: (text(p[COST.notes]) ?? "").includes(CARD_MARK),
    work: workOf(text(p[COST.notes])),
  };
}

export function workOrderOf(r: Row): OpenWorkOrder | null {
  const p = r.properties ?? {};
  const project = relation(p[WORK_ORDER.project])[0];
  return project ? { projectId: project, contractorIds: relation(p[WORK_ORDER.contractor]) } : null;
}

/** A Crew Schedule row: its project and one contractor's own dates. Null without a project, a contractor or a start. */
export function crewOf(r: Row): (CrewDates & { projectId: string }) | null {
  const p = r.properties ?? {};
  const projectId = relation(p[CREW.project])[0];
  const memberId = relation(p[CREW.contractor])[0];
  const start = dateStart(p[CREW.dates]);
  if (!projectId || !memberId || !start) return null;
  return { projectId, memberId, start, end: dateEnd(p[CREW.dates]), work: text(p[CREW.work]) };
}
