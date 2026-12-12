import { createHash } from "node:crypto";
import { firstName, money, torontoToday } from "@/lib/projectWeek/model";
import { cleanGroupId, dateEnd, dateStart, multi, relation, text, type Row } from "@/lib/projectWeek/rows";
import type { CostLine } from "@/lib/projectWeek/model";

/**
 * The QA dispatch in the app (Albert, 2026-12-11: "move it into the app like Project Week"; vault
 * `05_decisions/2026-12-11-qa-board-in-quote-app`). Pure: reading the Notion rows, what each contractor is owed, nearby
 * jobs, what changed since their last text, the board's blocks and the texts. The requests are in `run.ts`.
 *
 * It does what the titan-agents `qa-weekly-dispatch` skill did, in the same words: each contractor's open QA work
 * orders on their own page under Contractor Boards, with the customer's contact so they can book it, the fix budget,
 * what Titan owes them on that project (held until the work order is closed) and their own jobs nearby. The only money a
 * contractor ever sees is what Titan owes that contractor. The customer's balance is never read.
 */

/** Notion's in-progress group: work orders that went to a contractor (Sending.... has four dots). */
export const ACTIVE_STATUSES = ["Sending....", "Notified Contractor", "Sent to Projects"];
export const SENDING = "Sending....";

export const QA_WO = {
  ref: "Generated Reference",
  id: "ID",
  status: "Status",
  description: "Description To Send (To Contractor)",
  photos: "Shareable Image/Report (CCAM Link)",
  opened: "Date Created",
  budget: "Budget Expense ($$ Payout)",
  contractor: "Contractor To Fix",
  project: "Project",
  completed: "Completed Date",
  notifiedDate: "Contractor Notified Date",
  history: "Sent History",
} as const;

/** The QA fields on a Titan Team row (Albert, 2026-11-03 and 2026-11-25; the snapshot 2026-12-11). */
export const QA_TEAM = {
  name: "Name",
  phone: "Phone",
  email: "Email",
  channels: "QA Dispatch Channels",
  groupId: "WhatsApp Group ID",
  boardUrl: "Work Orders Link",
  status: "QA Dispatch Status",
  sent: "QA Dispatch Sent",
  snapshot: "QA Dispatch Snapshot",
} as const;

export const QA_PROJECT = { customer: "Name", street: "Street Address", city: "City", phone: "Contact", camUrl: "CompanyCam Link", start: "Confirmed Start Date", end: "Project End Date", walkthrough: "Final Walkthrough", contractors: "Contractor" } as const;

export const SETTINGS = {
  lookbackDays: 60,
  lookaheadDays: 35,
  completedLookbackDays: 7,
  maxPairings: 2,
  overdueDays: 90,
  /** Nearby means within this drive (straight line × 1.3 at 42 km/h). */
  nearbyMinutes: 35,
};
const ROAD_FACTOR = 1.3;
const AVG_KMH = 42;
const CHANNEL_ORDER = ["SMS", "WhatsApp", "WhatsApp Group", "Email"] as const;

export type QaContractor = { id: string; name: string; phone: string | null; email: string | null; channels: string[]; groupId: string | null; boardUrl: string | null; snapshot: string | null };
export type QaProject = { id: string; customer: string | null; street: string | null; city: string | null; phone: string | null; camUrl: string | null; start: string | null; startEnd: string | null; end: string | null; walkthrough: string | null; contractors: string[] };
export type QaWorkOrder = {
  id: string;
  label: string;
  ref: string | null;
  status: string | null;
  description: string | null;
  photos: string | null;
  opened: string | null;
  budget: number | null;
  contractorId: string | null;
  projectId: string | null;
  completed: string | null;
  history: string | null;
};
export type LatLon = { lat: number; lon: number };
export type Payout = "paid" | "calculated" | "partial" | "to_calculate";
export type Nearby = { project: QaProject; km: number; min: number; when: string };
export type QaItem = { wo: QaWorkOrder; project: QaProject | null; age: number | null; held: number; payout: Payout; nearby: Nearby[] };
export type QaBoard = {
  contractor: QaContractor;
  today: string;
  items: QaItem[];
  done: QaItem[];
  heldTotal: number;
  thanks: string | null;
  /** What changed since the last text (a Notify run only); null when there is nothing to compare against. */
  changes: string[] | null;
  marks: Record<string, "New" | "Updated">;
};

const dashed = (id: string) => {
  const h = id.replace(/-/g, "").toLowerCase();
  return h.length === 32 ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : id.toLowerCase();
};
const num = (p: Record<string, unknown> | undefined): number | null => (typeof p?.number === "number" ? (p.number as number) : null);

/** "WO-84" from Notion's ID property, else null. */
export function uniqueLabel(p: Record<string, unknown> | undefined): string | null {
  const u = p?.unique_id as { prefix?: string | null; number?: number | null } | undefined;
  if (!u || typeof u.number !== "number") return null;
  return u.prefix ? `${u.prefix}-${u.number}` : `#${u.number}`;
}

export function qaContractorOf(r: Row): QaContractor {
  const p = r.properties ?? {};
  return {
    id: dashed(r.id),
    name: text(p[QA_TEAM.name]) ?? "",
    phone: text(p[QA_TEAM.phone]),
    email: text(p[QA_TEAM.email]),
    channels: multi(p[QA_TEAM.channels]),
    groupId: cleanGroupId(text(p[QA_TEAM.groupId])),
    boardUrl: text(p[QA_TEAM.boardUrl]),
    snapshot: text(p[QA_TEAM.snapshot]),
  };
}

export function qaWorkOrderOf(r: Row): QaWorkOrder {
  const p = r.properties ?? {};
  const ref = text(p[QA_WO.ref]);
  return {
    id: dashed(r.id),
    label: uniqueLabel(p[QA_WO.id]) ?? ref ?? "a work order",
    ref,
    status: text(p[QA_WO.status]),
    description: text(p[QA_WO.description]),
    photos: text(p[QA_WO.photos]),
    opened: dateStart(p[QA_WO.opened]),
    budget: num(p[QA_WO.budget]),
    contractorId: relation(p[QA_WO.contractor])[0] ?? null,
    projectId: relation(p[QA_WO.project])[0] ?? null,
    completed: dateStart(p[QA_WO.completed]),
    history: text(p[QA_WO.history]),
  };
}

export function qaProjectOf(r: Row): QaProject {
  const p = r.properties ?? {};
  const start = dateStart(p[QA_PROJECT.start]);
  const startEnd = dateEnd(p[QA_PROJECT.start]);
  return {
    id: dashed(r.id),
    customer: text(p[QA_PROJECT.customer]),
    street: text(p[QA_PROJECT.street]),
    city: text(p[QA_PROJECT.city]),
    phone: text(p[QA_PROJECT.phone]),
    camUrl: text(p[QA_PROJECT.camUrl]),
    start,
    startEnd: startEnd && startEnd !== start ? startEnd : null,
    end: dateStart(p[QA_PROJECT.end]),
    walkthrough: text(p[QA_PROJECT.walkthrough]),
    contractors: relation(p[QA_PROJECT.contractors]),
  };
}

// ---------- dates ----------

const DAY = 86_400_000;
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 11". */
export function short(iso: string | null): string {
  if (!iso) return "n/a";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}
/** The week a run is for: a Sunday run is the coming week (Albert, 2026-11-08). */
export function weekOf(today: string): string {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  return dow === 0 ? addDays(today, 1) : addDays(today, 1 - dow);
}
export { torontoToday };

// ---------- addresses and distance ----------

/** A street address without its unit ("2825 Gananoque Dr #41" is "2825 Gananoque Dr"), as the skill geocoded it. */
export function stripUnit(street: string | null): string {
  let s = street ?? "";
  for (const re of [/\s*(#|unit|apt|suite|ste)\s*[\w-]+\s*$/i, /\s*,\s*(#|unit|apt|suite|ste)\s*[\w-]+/gi, /\s+#\s*[\w-]+/g]) s = s.replace(re, "");
  s = s.replace(/^\s*\d+\s*-\s*(?=\d)/, "");
  return s.replace(/^[\s,]+|[\s,]+$/g, "");
}

/** What is looked up for a place: "street, city, ON, Canada", or null with no street. */
export function geoQuery(street: string | null, city: string | null): string | null {
  const s = stripUnit(street);
  if (!s) return null;
  return [s, city?.trim() || null, "ON, Canada"].filter(Boolean).join(", ");
}

export function travel(a: LatLon, b: LatLon): { km: number; min: number } {
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h)) * ROAD_FACTOR;
  return { km: Math.round(km * 10) / 10, min: Math.max(1, Math.round((km / AVG_KMH) * 60)) };
}

export const addressOf = (p: Pick<QaProject, "street" | "city"> | null): string => {
  const parts = [p?.street, p?.city].filter((x): x is string => !!x);
  return parts.length ? parts.join(", ") : "address missing";
};

/** Whether a pipeline job counts: on site now (started in the lookback, not ended, walkthrough not done) or starting soon. */
export function phaseOf(p: QaProject, today: string): "in_progress" | "upcoming" | null {
  if (!p.start) return null;
  if (p.start <= today) {
    if (p.start < addDays(today, -SETTINGS.lookbackDays)) return null;
    if (p.end && p.end < today) return null;
    if (p.walkthrough === "Completed" || p.walkthrough === "None") return null;
    return "in_progress";
  }
  return p.start <= addDays(today, SETTINGS.lookaheadDays) ? "upcoming" : null;
}

export function projectWhen(p: QaProject, today: string): string {
  if (phaseOf(p, today) === "in_progress") return `on site now (started ${short(p.start)})`;
  if (p.start && p.startEnd) {
    const s = new Date(`${p.start}T12:00:00Z`);
    const e = new Date(`${p.startEnd}T12:00:00Z`);
    return `${short(p.start)}–${e.getUTCMonth() === s.getUTCMonth() ? String(e.getUTCDate()) : short(p.startEnd)}`;
  }
  return short(p.start);
}

/** Up to two of the contractor's own jobs within 35 minutes of the fix, nearest first. Never another crew's. */
export function nearbyJobs(contractorId: string, fixProjectId: string | null, at: LatLon | null, pipeline: QaProject[], coords: Map<string, LatLon>, today: string): Nearby[] {
  if (!at) return [];
  return pipeline
    .filter((p) => p.id !== fixProjectId && p.contractors.includes(contractorId) && phaseOf(p, today) !== null)
    .flatMap((p) => {
      const c = coords.get(p.id);
      if (!c) return [];
      const t = travel(at, c);
      return t.min <= SETTINGS.nearbyMinutes ? [{ project: p, km: t.km, min: t.min, when: projectWhen(p, today) }] : [];
    })
    .sort((a, b) => a.min - b.min)
    .slice(0, SETTINGS.maxPairings);
}

// ---------- money ----------

/** What Titan owes this contractor on the work order's project: only Calculated, unpaid lines are ever summed. */
export function payoutFor(projectId: string | null, contractorId: string, lines: CostLine[]): { payout: Payout; held: number; noLine: boolean; pending: number } {
  const rows = projectId ? lines.filter((l) => l.projectId === projectId && l.assignedTo.includes(contractorId)) : [];
  const unpaid = rows.filter((l) => !l.paid);
  const calc = unpaid.filter((l) => l.calculated && l.cost !== null);
  const pending = unpaid.length - calc.length;
  const held = Math.round(calc.reduce((s, l) => s + (l.cost ?? 0), 0) * 100) / 100;
  const payout: Payout = !rows.length ? "to_calculate" : !unpaid.length ? "paid" : calc.length && !pending ? "calculated" : calc.length ? "partial" : "to_calculate";
  return { payout, held, noLine: !rows.length, pending };
}

export function budgetWords(wo: QaWorkOrder, long = false): string {
  if (!wo.budget) return long ? "Budget for this fix: to be confirmed by the office." : "to be confirmed";
  return long ? `Budget for this fix: ${money(wo.budget)}.` : money(wo.budget);
}

export function payoutWords(it: QaItem, long = false): string | null {
  const amt = money(it.held);
  const tail = " Full funds are released once this work order is closed.";
  if (it.payout === "paid") return null;
  if (it.payout === "calculated") return long ? `Owing to you on this project: ${amt}.${tail}` : amt;
  if (it.payout === "partial") return long ? `Owing to you on this project: ${amt}, plus more still owing, to be calculated.${tail}` : `${amt} + more still owing, to be calculated`;
  return long ? `Owing to you on this project: still owing, to be calculated.${tail}` : "still owing, to be calculated";
}

const pendingAny = (items: QaItem[]) => items.some((it) => it.payout === "partial" || it.payout === "to_calculate");

export function owingLine(b: Pick<QaBoard, "items" | "heldTotal">): string {
  const n = b.items.length;
  const wo = `${n} open work order${n === 1 ? "" : "s"}`;
  if (b.heldTotal > 0) return `You have ${wo} to complete before ${money(b.heldTotal)} in funds${pendingAny(b.items) ? " (plus more still to be calculated)" : ""} can be released to you.`;
  if (pendingAny(b.items)) return `You have ${wo} to complete before your funds can be released to you.`;
  return `You have ${wo} to complete.`;
}

export const woName = (wo: QaWorkOrder, project: QaProject | null) => project?.customer ?? wo.ref ?? wo.label;

export function thanksText(done: QaItem[]): string | null {
  if (!done.length) return null;
  const names = done.map((it) => woName(it.wo, it.project));
  const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const total = done.reduce((s, it) => s + it.held, 0);
  if (total > 0) return `Thanks for completing ${who}, ${money(total)} + any extras will be released to you for these projects shortly.`;
  if (pendingAny(done)) return `Thanks for completing ${who}. Your payout for these projects is still to be calculated and will be released to you shortly.`;
  return `Thanks for completing ${who}.`;
}

// ---------- building one contractor's board ----------

export type BoardInput = {
  contractor: QaContractor;
  today: string;
  open: QaWorkOrder[];
  completed: QaWorkOrder[];
  projects: Map<string, QaProject>;
  pipeline: QaProject[];
  coords: Map<string, LatLon>;
  lines: CostLine[];
};

export function buildQaBoard(x: BoardInput): QaBoard {
  const item = (wo: QaWorkOrder): QaItem => {
    const project = wo.projectId ? (x.projects.get(wo.projectId) ?? null) : null;
    const pay = payoutFor(wo.projectId, x.contractor.id, x.lines);
    const at = wo.projectId ? (x.coords.get(wo.projectId) ?? null) : null;
    return { wo, project, age: wo.opened ? daysBetween(wo.opened, x.today) : null, held: pay.held, payout: pay.payout, nearby: nearbyJobs(x.contractor.id, wo.projectId, at, x.pipeline, x.coords, x.today) };
  };
  const items = x.open.filter((w) => w.contractorId === x.contractor.id && ACTIVE_STATUSES.includes(w.status ?? "")).map(item).sort((a, b) => (b.age ?? 0) - (a.age ?? 0));
  const done = x.completed
    .filter((w) => w.contractorId === x.contractor.id && w.status === "Done" && w.completed && daysBetween(w.completed, x.today) <= SETTINGS.completedLookbackDays)
    .map(item)
    .sort((a, b) => (a.wo.completed ?? "").localeCompare(b.wo.completed ?? ""));
  const heldTotal = Math.round(items.reduce((s, it) => s + it.held, 0) * 100) / 100;
  return { contractor: x.contractor, today: x.today, items, done, heldTotal, thanks: thanksText(done), changes: null, marks: {} };
}

/** What Albert should look at, from one board: the skill's "Needs Albert" lines. */
export function boardProblems(b: QaBoard, lines: CostLine[]): string[] {
  const out: string[] = [];
  for (const it of b.items) {
    const who = b.contractor.name;
    const pay = payoutFor(it.wo.projectId, b.contractor.id, lines);
    if (it.wo.status === SENDING) out.push(`${it.wo.label} is still on Sending.... (its Notify Contractor run did not finish). It is on ${who}'s board; set its Status by hand.`);
    if (pay.noLine) out.push(`${it.wo.label}: no Project Costs line for ${who} on this project yet.`);
    if (pay.pending) out.push(`${it.wo.label}: ${pay.pending} cost line(s) for ${who} not yet calculated.`);
    if (!it.wo.budget) out.push(`${it.wo.label} has no Budget Expense ($$ Payout), so ${who} sees "to be confirmed".`);
    if (!it.project?.phone) out.push(`${it.wo.label} has no customer phone on the project, so ${who} can't book it themselves.`);
  }
  return out;
}

// ---------- what changed since the last text ----------

const hash6 = (v: string | null) => createHash("sha1").update((v ?? "").trim()).digest("hex").slice(0, 6);
/** A work order's short stable key: the last 8 hex of its page id (the same key the skill saved). */
export const woKey = (wo: Pick<QaWorkOrder, "id">) => wo.id.replace(/-/g, "").slice(-8);

/**
 * What the contractor was sent, saved on Titan Team (QA Dispatch Snapshot) after a live text that reached them: per
 * open work order its key, name, fix budget and hashes of the notes and photos link, plus the total held. The same
 * shape the skill saved (v1), so a snapshot it wrote still reads.
 */
export function makeSnapshot(b: Pick<QaBoard, "items" | "heldTotal" | "today">): string {
  return JSON.stringify({ v: 1, d: b.today, held: Math.round(b.heldTotal * 100) / 100, w: b.items.map((it) => [woKey(it.wo), woName(it.wo, it.project), it.wo.budget, hash6(it.wo.description), hash6(it.wo.photos)]) });
}

type Snap = { held: number; w: [string, string, number | null, string, string][] };
export function parseSnapshot(s: string | null): Snap | null {
  try {
    const o = s ? (JSON.parse(s) as { v?: unknown; held?: unknown; w?: unknown }) : null;
    if (!o || o.v !== 1 || !Array.isArray(o.w)) return null;
    const w = o.w.filter((r): r is Snap["w"][number] => Array.isArray(r) && r.length >= 5 && typeof r[0] === "string");
    return { held: typeof o.held === "number" ? o.held : 0, w };
  } catch {
    return null;
  }
}

const shortDesc = (wo: QaWorkOrder, n = 70) => {
  const t = (wo.description ?? "").split(/\s+/).filter(Boolean).join(" ");
  return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`;
};
const newLine = (it: QaItem) => {
  const where = it.project?.city ?? it.project?.street ?? "";
  const desc = shortDesc(it.wo);
  return `New: ${woName(it.wo, it.project)}${where ? `, ${where}` : ""}${desc ? ` - ${desc}` : ""}`;
};
const budgetOrTbc = (n: number | null | undefined) => (n ? money(n) : "to be confirmed");

/**
 * The text's list and the board's New / Updated marks (Albert, 2026-12-11, "Full version"). With no saved snapshot
 * (a first message) only the pressed work order is named, and `lines` is null when even that isn't on the board.
 */
export function whatChanged(prevStr: string | null, b: QaBoard, pressedId: string | null): { lines: string[] | null; marks: Record<string, "New" | "Updated"> } {
  const marks: Record<string, "New" | "Updated"> = {};
  const cur = new Map(b.items.map((it) => [woKey(it.wo), it]));
  const prev = parseSnapshot(prevStr);
  if (!prev) {
    const k = pressedId ? woKey({ id: pressedId }) : null;
    const it = k ? cur.get(k) : undefined;
    if (!it || !k) return { lines: null, marks };
    marks[k] = "New";
    return { lines: [newLine(it)], marks };
  }
  const old = new Map(prev.w.map((r) => [r[0], r]));
  const added: string[] = [];
  const updated: string[] = [];
  for (const [k, it] of cur) {
    const o = old.get(k);
    if (!o) {
      added.push(newLine(it));
      marks[k] = "New";
      continue;
    }
    const bits: string[] = [];
    if ((o[2] ?? null) !== (it.wo.budget ?? null)) bits.push(`fix budget ${budgetOrTbc(o[2])} → ${budgetOrTbc(it.wo.budget)}`);
    if (o[3] !== hash6(it.wo.description)) bits.push("new notes");
    if (o[4] !== hash6(it.wo.photos)) bits.push("new photos");
    if (bits.length) {
      updated.push(`Updated: ${woName(it.wo, it.project)} - ${bits.join(", ")}`);
      marks[k] = "Updated";
    }
  }
  const lines = [...added, ...updated];
  const done = new Set(b.done.map((it) => woKey(it.wo)));
  for (const [k, o] of old) if (!cur.has(k)) lines.push(done.has(k) ? `Completed: ${o[1]}. Thank you!` : `Off your list: ${o[1]}`);
  if (Math.round(prev.held * 100) !== Math.round(b.heldTotal * 100)) lines.push(`Held for you: ${money(prev.held)} → ${money(b.heldTotal)}`);
  return { lines, marks };
}

// ---------- texts ----------

/** The fixed contractor text (Albert, 2026-11-08); a Notify press says the board was just updated (2026-12-10). */
/**
 * The first line of every QA work orders text, so it can't be mistaken for the Project Week text (Albert, 2026-12-11,
 * emoji + label). Project Week's is PW_LABEL in lib/projectWeek/model.ts.
 */
// No "[Automated]" before Hello (Albert, 2026-12-12: "I think you can remove the [AUTOMATED]").
export const QA_LABEL = "\u{1F527} TITAN WORK ORDERS (fix-ups)";

export function nudgeText(b: QaBoard, link: string, notify: boolean): string {
  const hello = `${QA_LABEL}\nHello ${firstName(b.contractor.name) || "there"}. This is Titan Flooring.\n\n`;
  if (!notify) return `${hello}${owingLine(b)}\n\nHere are the weekly outstanding work orders. Please take a look and schedule as soon as possible: ${link}`;
  const what =
    b.changes === null
      ? "Your work orders board was just updated."
      : b.changes.length
        ? `Your work orders board was just updated. What changed since our last message:\n${b.changes.map((c) => `- ${c}`).join("\n")}`
        : "Your work orders board was just updated. Nothing changed since our last message.";
  return `${hello}${what}\n\n${owingLine(b)}\n\nPlease take a look and schedule as soon as possible: ${link}`;
}

export function emailText(b: QaBoard, link: string, notify: boolean): { subject: string; text: string } {
  const n = b.items.length;
  const subject = `\u{1F527} Titan Flooring work orders - ${n} open work order${n === 1 ? "" : "s"} to schedule (week of ${short(weekOf(b.today))})`;
  const L: string[] = [`Hi ${firstName(b.contractor.name) || "there"},`, ""];
  if (notify) L.push(b.changes?.length ? `Your work orders board was just updated. What changed since our last message:\n${b.changes.map((c) => `- ${c}`).join("\n")}` : "Your work orders board was just updated.", "");
  if (b.thanks) L.push(b.thanks, "");
  L.push("Here are the work orders still open under your name. Please call each customer directly to book a time, then reply to this email with the date you'll be there.", "");
  b.items.forEach((it, i) => {
    L.push(`${i + 1}. ${woName(it.wo, it.project)} - ${addressOf(it.project)}`);
    L.push(`   Customer phone: ${it.project?.phone ?? "not on file - call the office"}`);
    L.push(`   Issue: ${it.wo.description ?? "see photos"}`);
    L.push(`   ${budgetWords(it.wo, true)}`);
    const photos = it.wo.photos ?? it.project?.camUrl;
    if (photos) L.push(`   Photos: ${photos}`);
    if (it.age !== null) L.push(`   Open since ${short(it.wo.opened)} (${it.age} days)${it.age > SETTINGS.overdueDays ? " - overdue, please prioritise" : ""}`);
    const pw = payoutWords(it, true);
    if (pw) L.push(`   ${pw}`);
    const near = it.nearby[0];
    if (near) L.push(`   Fits with your job at ${addressOf(near.project)} - ${near.when}, about ${near.min} min away.`);
    L.push("");
  });
  L.push(owingLine(b), "", `Your board, with maps and links: ${link}`, "", "Thanks,", "Titan Flooring Inc.");
  return { subject, text: L.join("\n") };
}

export type QaMessage = { channel: string; phone: string | null; whatsapp_group_id: string | null; email: string | null; subject: string | null; text: string };

/** One message per selected QA Dispatch Channel that has its contact set. Empty channels = nothing is sent. */
export function qaMessages(b: QaBoard, link: string, notify: boolean): { messages: QaMessage[]; skipped: string[] } {
  const c = b.contractor;
  const messages: QaMessage[] = [];
  const skipped: string[] = [];
  const text = nudgeText(b, link, notify);
  for (const ch of CHANNEL_ORDER) {
    if (!c.channels.includes(ch)) continue;
    if ((ch === "SMS" || ch === "WhatsApp") && !c.phone) skipped.push(`${ch} is selected but there is no Phone in Titan Team.`);
    else if (ch === "WhatsApp Group" && !c.groupId) skipped.push("WhatsApp Group is selected but there is no WhatsApp Group ID in Titan Team.");
    else if (ch === "Email" && !(c.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email))) skipped.push("Email is selected but there is no Email in Titan Team.");
    else if (ch === "Email") {
      const e = emailText(b, link, notify);
      messages.push({ channel: ch, phone: null, whatsapp_group_id: null, email: c.email, subject: e.subject, text: e.text });
    } else messages.push({ channel: ch, phone: ch === "WhatsApp Group" ? null : c.phone, whatsapp_group_id: ch === "WhatsApp Group" ? c.groupId : null, email: null, subject: null, text });
  }
  return { messages, skipped };
}

// ---------- the board page ----------

type Rich = { type: "text"; text: { content: string; link?: { url: string } | null }; annotations?: Record<string, boolean> };
const rt = (content: string, a: { bold?: boolean; italic?: boolean; link?: string } = {}): Rich => ({
  type: "text",
  text: { content: content.slice(0, 1900), ...(a.link ? { link: { url: a.link } } : {}) },
  ...(a.bold || a.italic ? { annotations: { ...(a.bold ? { bold: true } : {}), ...(a.italic ? { italic: true } : {}) } } : {}),
});
const para = (...r: Rich[]) => ({ object: "block", type: "paragraph", paragraph: { rich_text: r } });
const bullet = (s: string) => ({ object: "block", type: "bulleted_list_item", bulleted_list_item: { rich_text: [rt(s)] } });
const callout = (emoji: string, color: string, rich: Rich[], children: object[] = []) => ({ object: "block", type: "callout", callout: { rich_text: rich, icon: { type: "emoji", emoji }, color, ...(children.length ? { children } : {}) } });
const table = (rows: Rich[][][], header: { row?: boolean; column?: boolean }) => ({
  object: "block",
  type: "table",
  table: {
    table_width: rows[0].length,
    has_column_header: !!header.row,
    has_row_header: !!header.column,
    children: rows.map((cells) => ({ object: "block", type: "table_row", table_row: { cells } })),
  },
});
const cell = (s: string, bold = false): Rich[] => [rt(s, { bold })];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function gmapsRoute(origin: string | null, dest: string): string {
  const q = new URLSearchParams({ api: "1", destination: dest, travelmode: "driving", ...(origin ? { origin } : {}) });
  return `https://www.google.com/maps/dir/?${q.toString()}`;
}

const TAGS = { New: " \u{1F195} New", Updated: " ✏️ Updated" } as const;
export const cardLabel = (b: QaBoard, it: QaItem) => woName(it.wo, it.project) + (b.marks[woKey(it.wo)] ? TAGS[b.marks[woKey(it.wo)]] : "");

const activeFor = (it: QaItem) => (it.age === null ? "Active" : `${it.age} days (since ${short(it.wo.opened)})${it.age > SETTINGS.overdueDays ? " - overdue" : ""}`);
const owingCell = (it: QaItem) => ({ paid: "Paid out", calculated: money(it.held), partial: `${money(it.held)} + to be calculated`, to_calculate: "To be calculated" })[it.payout];

/** The contractor's whole page, as Notion blocks. `updated` is the Toronto date already formatted. */
export function qaBoardBlocks(b: QaBoard, updated: string): object[] {
  const out: object[] = [];
  if (b.changes?.length) out.push(callout("\u{1F514}", "yellow_background", [rt(`What changed since our last message (${short(b.today)})`, { bold: true })], b.changes.map(bullet)));
  if (b.thanks) out.push(callout("✅", "green_background", [rt(b.thanks)]));
  if (!b.items.length) {
    out.push(callout("\u{1F44D}", "gray_background", [rt("No open work orders this week. Thanks!")]));
    out.push(para(rt(`Updated ${updated}. Questions? Text or call the Titan office.`, { italic: true })));
    return out;
  }
  const pending = pendingAny(b.items);
  const [big, sub] =
    b.heldTotal > 0
      ? [money(b.heldTotal), `${pending ? "Plus amounts still being calculated. " : ""}Released as each work order below is closed.`]
      : pending
        ? ["To be calculated", "Your payout on these projects is being calculated. It's released once each work order below is closed."]
        : ["$0", "You have been paid in full on these projects. Nothing is being held."];
  out.push(callout("\u{1F4B0}", "blue_background", [rt("Owing to you on these projects\n"), rt(big, { bold: true }), rt(`\n${sub}`)]));
  const n = b.items.length;
  out.push(para(rt(`${n} open work order${n === 1 ? "" : "s"}`, { bold: true }), rt(` · updated ${updated} · refreshed every Sunday. Call each customer to book a time, then text the office the date you'll be there.`)));
  const near = (it: QaItem) => (it.nearby.length ? it.nearby.map((p) => `${p.when} · ${addressOf(p.project)} · ~${p.min} min`).join("\n") : `None within ${SETTINGS.nearbyMinutes} min`);
  const totalOwing = b.heldTotal > 0 ? `${money(b.heldTotal)}${pending ? " + to be calculated" : ""}` : pending ? "To be calculated" : "$0";
  out.push(
    table(
      [
        ["Work order", "Active for", "Owing to you", "Fix budget", "Nearby job dates"].map((h) => cell(h)),
        ...b.items.map((it, i) => [cell(`${i + 1}. ${cardLabel(b, it)}`), cell(activeFor(it)), cell(owingCell(it)), cell(cap(budgetWords(it.wo))), cell(near(it))]),
        [cell("Total", true), cell(""), cell(totalOwing, true), cell(""), cell("")],
      ],
      { row: true },
    ),
  );
  b.items.forEach((it, i) => {
    out.push({ object: "block", type: "heading_2", heading_2: { rich_text: [rt(`${i + 1}. ${cardLabel(b, it)} - ${addressOf(it.project)}`)] } });
    const photos = it.wo.photos ?? it.project?.camUrl ?? null;
    const rows: Rich[][][] = [
      [cell("Customer phone"), cell(it.project?.phone ?? "Not on file - call the office")],
      [cell("Issue"), cell((it.wo.description ?? "See photos").replace(/\n+/g, " "))],
      [cell("Active for"), cell(activeFor(it) + (it.age !== null && it.age > SETTINGS.overdueDays ? ", please prioritise" : ""))],
      [cell("Budget for this fix"), cell(cap(budgetWords(it.wo)), true)],
      [cell("Owing to you"), cell(cap((payoutWords(it, true) ?? "Paid out on this project").replace("Owing to you on this project: ", "")))],
    ];
    if (photos && /^https:\/\//.test(photos)) rows.push([cell("Photos"), [rt("Open photos", { link: photos })]]);
    if (it.nearby.length) it.nearby.forEach((p, k) => rows.push([cell(`Your job nearby${it.nearby.length > 1 ? ` (${k + 1})` : ""}`), [rt(p.when, { bold: true }), rt(` · ${addressOf(p.project)} · ~${p.min} min away`)]]));
    else rows.push([cell("Your job nearby"), cell(`None within ${SETTINGS.nearbyMinutes} min this period - plan a separate visit`)]);
    out.push(table(rows, { column: true }));
    const from = it.nearby[0]?.project ?? null;
    const dest = addressOf(it.project);
    if (it.project?.street) out.push(para(rt(`${from ? `Route from ${from.street ?? addressOf(from)} to this fix` : "Directions to this fix"} in Google Maps ↗`, { link: gmapsRoute(from ? addressOf(from) : null, dest) })));
    out.push({ object: "block", type: "divider", divider: {} });
  });
  out.push(para(rt("Questions about a work order or payout? Text or call the Titan office. This page is private to you - please don't share the link.", { italic: true })));
  return out;
}

// ---------- the send log and the work order's history ----------

export type QaLogEntry = { memberId: string; name: string; status: "Sent Successfully" | "Needs Manual"; channel: string; test: boolean; count: number; reason: string | null };
export const qaStatus = (entries: QaLogEntry[]): QaLogEntry["status"] => (entries.some((e) => e.status === "Needs Manual") ? "Needs Manual" : "Sent Successfully");

/** One dated line for the QA Dispatch column of the Dispatch Log on the person's Titan Team page. Pure. */
export function qaLogLine(e: QaLogEntry, weekMon: string, pressedBy: string, when: string): string {
  const how = [e.channel === "None" ? null : e.channel, e.test ? "Test" : "Live", pressedBy].filter(Boolean).join(", ");
  return `${when}: ${e.status}. QA Dispatch week of ${short(weekMon)}, ${e.count} work order${e.count === 1 ? "" : "s"} (${how}).${e.reason ? ` ${e.reason}` : ""}`;
}

/** The line added to the end of a work order's Sent History after a Notify press. */
export function historyLine(when: string, outcome: { ok: true; name: string; channels: string[] } | { ok: false; reason: string }): string {
  return outcome.ok ? `${when}: Notified ${firstName(outcome.name) || outcome.name} by ${outcome.channels.join(", ")} (board link).` : `${when}: Manual send needed - ${outcome.reason}`;
}
