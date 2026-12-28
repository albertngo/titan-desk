/**
 * Installer Project Week (Albert, 2026-11-24; vault `05_decisions/2026-11-24-installer-project-week-boards`). Pure: the
 * rows read from Notion in, each installer's page and text out. Tested in tests/projectWeek.test.ts.
 *
 * The rules, from the grilling:
 * - The window is every upcoming job (Albert, 2026-11-25: "can we make the time frame the entire list", "All upcoming
 *   jobs"; it was next Monday to Sunday): a job is in it when its Confirmed Start Date is today or later, or it started
 *   earlier and its Project End Date is today or later, and the installer is in its Contractor relation. Nobody sees a
 *   job they aren't on.
 * - A job's payout is that installer's own Project Costs lines on that project, never anyone else's: the Calculated,
 *   unpaid lines summed. No line yet, or none calculated, reads "pending" (Albert: "can be put as 'pending' if it isn't
 *   set by the PM yet"), and never blocks the page or the text.
 * - Ready to be paid: that installer's Calculated lines with no Paid Reference, on projects that have ended. A line is
 *   on hold while that installer has an open work order on that project (the QA dispatch's rule, ported from
 *   titan-agents `qa-weekly-dispatch/scripts/build_reports.py` `payout_for()`, not imported).
 * - A line on a week job assigned to someone who isn't on the job is left off every page and reported.
 * - Two contractors on different days (Albert, 2026-12-02; vault `05_decisions/2026-12-02-crew-schedule-two-contractors`):
 *   an installer's own Crew Schedule row gives their start and end on that job; with none, the project's dates. Ready
 *   to be paid stays on the project's end date ("After the whole project ends").
 */

import { instructionsFor, type Instructions, type JobInstructions, type PhotoLike, type ScopeLine } from "@/lib/instructions/model";
import { mergeWork, parseWork, workKind, workLines, type Work } from "./work";

export type Member = {
  id: string;
  name: string;
  phone: string | null;
  /**
   * Titan Team → Project Week Channels (SMS, WhatsApp, WhatsApp Group), its own column, apart from the QA dispatch's
   * Dispatch Channels (Albert, 2026-11-24: "I might want the Project Week to be to another channel"). Empty means
   * nothing is sent; it never falls back to Dispatch Channels.
   */
  channels: string[];
  groupId: string | null;
  /** Titan Team → Email: used when Email is ticked in Project Week Channels (Albert, 2026-11-24: "Build email sending"). */
  email?: string | null;
  /** Titan Team → Project Week Link: this installer's page, once made. */
  boardUrl: string | null;
  /** Titan Team → Project Week Snapshot (Last Sent before 2026-11-28): the snapshot of the last live text (changes.ts), or null. */
  lastSent?: string | null;
  /** Titan Team → Project Week Sent, YYYY-MM-DD. */
  lastSentOn?: string | null;
  /** Titan Team → Notion User: the Notion people this row is (project managers), matched to a job's Project Manager. */
  userIds?: string[];
  /** Titan Team → Project Week Status as read at the start of a run. */
  sendStatus?: string | null;
  /** Titan Team → Project Week Details (2026-12-28): when the next automatic text goes, and what changed. */
  sendDetails?: string | null;
  /** Titan Team → Crew Language (2026-12-10): the language of this installer's crew links. Empty is English. */
  crewLanguage?: string | null;
};

export type Job = {
  id: string;
  /** Titan Projects → Name, the customer. Only the first name goes on a page. */
  customer: string | null;
  street: string | null;
  city: string | null;
  phone: string | null;
  type: string | null;
  /** Confirmed Start Date, YYYY-MM-DD. */
  start: string | null;
  /** Project End Date, YYYY-MM-DD. */
  end: string | null;
  contractors: string[];
  /** Titan Projects → CCAM Share Link: the public CompanyCam link, pasted by staff. */
  shareLink: string | null;
  /** The accepted quote's scope (scope.ts), the fallback for Work until a payout card is final (2026-11-25). */
  quoteScope?: Work | null;
  /** Titan Projects → CompanyCam Link: the project's own (signed-in) address, used to find its embed feed. */
  camUrl?: string | null;
  /** Titan Projects → Project Manager: Notion user ids (2026-11-25). */
  pmIds?: string[];
  /** Titan Projects → Quote Link as it stands (an app link, an old OneDrive folder, or empty). */
  quoteLink?: string | null;
  /** Titan Projects → Type of Deal (Invoice, Cash or Warranty): the job's payment type, on the page (2026-12-05). */
  deal?: string | null;
  /** Crew Schedule rows on this project (2026-12-02): a contractor's own dates when they differ from the project's. */
  crew?: CrewDates[];
  /**
   * Special Instructions (2026-12-10): the quote's stored instructions, the accepted scope's lines and the CompanyCam
   * photos they can pin. Filtered per installer in buildBoard.
   */
  instructions?: { data: Pick<Instructions, "lines" | "manual" | "pins">; scope: ScopeLine[]; photos: PhotoLike[] } | null;
};

/** One Crew Schedule row, as Project Week reads it. */
export type CrewDates = { memberId: string; start: string; end: string | null; work: string | null };

export type CostLine = {
  id: string;
  name: string;
  projectId: string | null;
  assignedTo: string[];
  cost: number | null;
  calculated: boolean;
  /** Paid Reference (3/3) has text: the QA dispatch's test for paid. */
  paid: boolean;
  /** Made by the quote app from a payout card (Notes carries the card marker). */
  fromCard: boolean;
  /** The work on that card, stored as text (work.ts serializeWork, 2026-11-25), or null. */
  work?: string | null;
};

export type OpenWorkOrder = { projectId: string; contractorIds: string[] };

export type Payout = { kind: "final"; amount: number } | { kind: "partial"; amount: number } | { kind: "pending" };

export type BoardJob = {
  job: Job;
  payout: Payout;
  cardLineIds: string[];
  work: Work | null;
  instructions?: JobInstructions | null;
  /**
   * The app gallery signed with this installer's pins (2026-12-10, "App gallery when pinned"), set by the run when they
   * have photos to read first. It replaces a pasted CCAM Share Link as Scope photos, since only the app's gallery can
   * put those photos at the top.
   */
  photoLink?: string | null;
  /**
   * The crew link for this job (Albert, 2026-12-10; vault `05_decisions/2026-12-10-project-week-crew-link`): this job's
   * own page for the crew, no pay. Set by the run once the page is saved; without one the line is left off.
   */
  crewLink?: string | null;
};
export type ReadyLine = { lineId: string; projectId: string; label: string; ended: string; amount: number; held: boolean };

export type Board = {
  member: Member;
  week: Week;
  jobs: BoardJob[];
  ready: ReadyLine[];
  /** Calculated payouts on this week's jobs. */
  weekTotal: number;
  pending: number;
  readyTotal: number;
  /**
   * What changed since the last live text (changes.ts; Albert, 2026-11-25): null on a first text (nothing to compare),
   * [] when nothing changed. Set by the run before the text is built.
   */
  changes?: string[] | null;
  /** The page's "What changed" lines (changes.ts changeDetails), shown at the top; empty or missing shows nothing. */
  details?: string[];
  /** When the last live text went out (Titan Team → Project Week Sent), for "since your last update on …". */
  lastSentOn?: string | null;
  /** The project managers on this installer's jobs, with a Titan Team Email (2026-11-25): CC and Reply-To on the email. */
  pms?: { name: string; email: string }[];
};

export type Week = { mon: string; sun: string };

const DAY = 86_400_000;

/** Today in Toronto, YYYY-MM-DD. */
export function torontoToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** The next Monday to Sunday after `today` (YYYY-MM-DD). On a Monday it is the one a week later. */
export function nextWeek(today: string): Week {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay() || 7; // Mon 1 .. Sun 7
  const mon = addDays(today, 8 - dow);
  return { mon, sun: addDays(mon, 6) };
}

export const inWeek = (d: string | null, w: Week) => d !== null && d >= w.mon && d <= w.sun;

/** Every upcoming job from `today` on (2026-11-25): the window has no end. */
export const OPEN_END = "9999-12-31";
export const upcoming = (today: string): Week => ({ mon: today, sun: OPEN_END });
const openEnded = (w: Week) => w.sun === OPEN_END;
/** A job is in the window when it starts in it, or started before it and is still running. */
export const jobInWindow = (j: Pick<Job, "start" | "end">, w: Week) => inWeek(j.start, w) || (j.start !== null && j.start < w.mon && j.end !== null && j.end >= w.mon);
/** "Wed Nov 25 on" for the open window, else "Mon Nov 30 to Sun Dec 6". */
export const periodLabel = (w: Week) => (openEnded(w) ? `${dayLabel(w.mon)} on` : `${dayLabel(w.mon)} to ${dayLabel(w.sun)}`);
/** The Monday of a date's week, for grouping the page by week. */
export function mondayOf(iso: string): string {
  const dow = new Date(`${iso}T12:00:00Z`).getUTCDay() || 7;
  return addDays(iso, 1 - dow);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Mon Dec 1". */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function money(n: number): string {
  const r = Math.round(n * 100) / 100;
  const whole = Math.abs(r - Math.round(r)) < 0.005;
  return `$${r.toLocaleString("en-CA", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
}

export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** That installer's payout on that job, from their own lines only. */
export function payoutFor(jobId: string, memberId: string, lines: CostLine[]): Payout {
  const mine = lines.filter((l) => l.projectId === jobId && l.assignedTo.includes(memberId) && !l.paid);
  const calc = mine.filter((l) => l.calculated && l.cost !== null);
  if (!calc.length) return { kind: "pending" };
  const amount = round2(calc.reduce((s, l) => s + (l.cost ?? 0), 0));
  return calc.length === mine.length ? { kind: "final", amount } : { kind: "partial", amount };
}

/**
 * An installer's own dates on a job: their Crew Schedule rows (first start to last end, if they have several), else the
 * project's. Pure.
 */
export function datesFor(job: Pick<Job, "start" | "end" | "crew">, memberId: string): { start: string | null; end: string | null } {
  const rows = (job.crew ?? []).filter((c) => c.memberId === memberId);
  if (!rows.length) return { start: job.start, end: job.end };
  const start = rows.map((c) => c.start).sort()[0];
  const end = rows.map((c) => c.end ?? c.start).sort().at(-1) ?? null;
  return { start, end };
}

/** The job as this installer sees it: the same job with their own dates. */
export const ownJob = (job: Job, memberId: string): Job => ({ ...job, ...datesFor(job, memberId) });

/**
 * Crew Schedule rows the office should look at (they are still used): the contractor isn't in the project's Contractor
 * list (so the row shows on nobody's page), or the dates fall outside the project's start and end. Pure.
 */
export function crewProblems(jobs: Job[]): { job: Job; crew: CrewDates; why: "not on the job" | "outside the project dates" }[] {
  const out: { job: Job; crew: CrewDates; why: "not on the job" | "outside the project dates" }[] = [];
  for (const job of jobs)
    for (const c of job.crew ?? []) {
      if (!job.contractors.includes(c.memberId)) out.push({ job, crew: c, why: "not on the job" });
      else if ((job.start && c.start < job.start) || (job.end && (c.end ?? c.start) > job.end)) out.push({ job, crew: c, why: "outside the project dates" });
    }
  return out;
}

/** Lines on a week job assigned to someone who isn't on that job: left off every page, reported to the office. */
export function strayLines(jobs: Job[], lines: CostLine[]): { line: CostLine; job: Job }[] {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const out: { line: CostLine; job: Job }[] = [];
  for (const l of lines) {
    const job = l.projectId ? byId.get(l.projectId) : undefined;
    if (!job || l.paid) continue;
    if (l.assignedTo.some((a) => !job.contractors.includes(a))) out.push({ line: l, job });
  }
  return out;
}

/** Everyone a page is built for: on a job this week, or with something ready to be paid. */
export function membersToBuild(members: Member[], weekJobs: Job[], ready: CostLine[]): Member[] {
  const ids = new Set<string>();
  for (const j of weekJobs) for (const c of j.contractors) ids.add(c);
  for (const l of ready) for (const a of l.assignedTo) ids.add(a);
  return members.filter((m) => ids.has(m.id));
}

export const isReadyLine = (l: CostLine) => l.calculated && !l.paid && l.cost !== null;

/**
 * One installer's page. `jobs` is every job in the week; `projects` also holds the projects of their ready lines.
 * Only rows naming this installer are ever read into it.
 */
export function buildBoard(input: { member: Member; week: Week; today: string; jobs: Job[]; projects: Map<string, Job>; lines: CostLine[]; openWorkOrders: OpenWorkOrder[] }): Board {
  const { member, week, today } = input;
  const strays = new Set(strayLines(input.jobs, input.lines).map((s) => s.line.id));
  const lines = input.lines.filter((l) => !strays.has(l.id) && l.assignedTo.includes(member.id));
  const jobs: BoardJob[] = input.jobs
    .filter((j) => j.contractors.includes(member.id))
    .map((j) => ownJob(j, member.id))
    .filter((j) => jobInWindow(j, week))
    .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? "") || (a.city ?? "").localeCompare(b.city ?? ""))
    .map((job) => ({
      job,
      payout: payoutFor(job.id, member.id, lines),
      cardLineIds: lines.filter((l) => l.projectId === job.id && l.fromCard && !l.paid).map((l) => l.id),
      // Albert, 2026-11-25 ("Card, else quote"): the installer's own card work once final, else the accepted quote's scope.
      work: lines.filter((l) => l.projectId === job.id && !l.paid).reduce<Work | null>((acc, l) => mergeWork(acc, parseWork(l.work)), null) ?? job.quoteScope ?? null,
      // Special Instructions (2026-12-10): shared items, and only the ones targeted to this installer.
      instructions: job.instructions ? instructionsFor(job.instructions.data, job.instructions.scope, job.instructions.photos, member.id) : null,
    }));
  const ready: ReadyLine[] = [];
  for (const l of lines) {
    if (!isReadyLine(l) || !l.projectId) continue;
    const p = input.projects.get(l.projectId);
    if (!p || !p.end || p.end > today) continue;
    const held = input.openWorkOrders.some((w) => w.projectId === l.projectId && w.contractorIds.includes(member.id));
    // Albert, 2026-11-25: "The payouts names should show the Name of the contact; the address; and Stairs/Flooring/Both".
    const address = [p.street, p.city].filter(Boolean).join(", ");
    const label = [p.customer?.trim(), address, p.type].filter(Boolean).join(" · ") || "A job";
    ready.push({ lineId: l.id, projectId: l.projectId, label, ended: p.end, amount: round2(l.cost ?? 0), held });
  }
  ready.sort((a, b) => a.ended.localeCompare(b.ended));
  const weekTotal = round2(jobs.reduce((s, j) => s + (j.payout.kind === "pending" ? 0 : j.payout.amount), 0));
  return {
    member,
    week,
    jobs,
    ready,
    weekTotal,
    pending: jobs.filter((j) => j.payout.kind !== "final").length,
    readyTotal: round2(ready.filter((r) => !r.held).reduce((s, r) => s + r.amount, 0)),
  };
}

/* ---------- the words ---------- */

export function payoutWords(p: Payout): string {
  if (p.kind === "final") return money(p.amount);
  if (p.kind === "partial") return `${money(p.amount)} so far, more pending (your project manager will confirm)`;
  return "Pending, your project manager will confirm";
}

/**
 * The job's payment type, one line on each job (Albert, 2026-12-05: "include one line in each project to say what the
 * payment type will be? Cash or Invoice. so the contractor knows"). Notion's Type of Deal as it is; empty reads "To be
 * confirmed".
 */
export const paymentTypeWords = (deal: string | null | undefined): string => deal?.trim() || "To be confirmed";

/** The text that carries the link (the QA dispatch's opener). No em dashes. */
export function messageText(b: Board, link: string): string {
  // No payout total in the text (Albert, 2026-11-25: "keep the total payout off the SMS"); payouts are on the page.
  const n = b.jobs.length;
  const parts = [`${n} job${n === 1 ? "" : "s"}`];
  if (b.pending) parts.push(`${b.pending} payout${b.pending === 1 ? "" : "s"} still pending`);
  const changes = b.changes == null ? "" : b.changes.length ? ` What's new: ${b.changes.join(", ")}.` : " No changes since your last update.";
  const ready = b.readyTotal > 0 && !(b.changes ?? []).includes("Payment on the way") ? `\n\nYour finished jobs are done and payment is on the way.` : "";
  // Special Instructions (Albert, 2026-12-09: "Flag only"): a count here, the instructions themselves on the page.
  const flagged = b.jobs.filter((j) => (j.instructions?.count ?? 0) > 0).length;
  const instr = flagged ? `\n\n${flagged === 1 ? "1 job has" : `${flagged} jobs have`} special instructions. Check your page.` : "";
  return (
    `${PW_LABEL}\nHello ${firstName(b.member.name)}. This is Titan Flooring.\n\n` +
    `${openEnded(b.week) ? "Your upcoming jobs" : `Your project week, ${periodLabel(b.week)}`}: ${parts.join(", ")}.${changes}${ready}${instr}\n\n` +
    `Your schedule, scope photos and payouts: ${link}`
  );
}

export type OutMessage = { channel: string; phone: string | null; whatsapp_group_id: string | null; email: string | null; subject: string | null; text: string; cc?: { address: string; name: string }[]; reply_to?: { address: string; name: string }[] };

/**
 * The first line of every Project Week text, so it can't be mistaken for the QA work orders text (Albert, 2026-12-11:
 * "Since QA dispatch and Project Week is on different messages. can we make them more distinct?", emoji + label). The
 * QA dispatch's label is QA_LABEL in lib/qaDispatch/model.ts.
 */
// No "[Automated]" before Hello (Albert, 2026-12-12: "I think you can remove the [AUTOMATED]"); the label says what it is.
export const PW_LABEL = "\u{1F4C5} TITAN PROJECT WEEK (your schedule)";

/** The email's subject, led by the same emoji as the text. */
export const emailSubject = (b: Board) => `\u{1F4C5} ${openEnded(b.week) ? "Your upcoming jobs with Titan Flooring" : `Your project week, ${periodLabel(b.week)}`}`;

/**
 * One message per selected channel, as the QA dispatch's Make scenario (5030370) takes them. Email (since 2026-11-24)
 * goes from info@ through that scenario's Outlook route, to the Titan Team Email. A channel without its contact is skipped,
 * never swapped for another.
 */
export function messagesFor(b: Board, link: string): OutMessage[] {
  const text = messageText(b, link);
  const out: OutMessage[] = [];
  for (const channel of ["SMS", "WhatsApp", "WhatsApp Group"]) {
    if (!b.member.channels.includes(channel)) continue;
    if (channel === "WhatsApp Group" ? !b.member.groupId : !b.member.phone) continue;
    out.push({ channel, phone: channel === "WhatsApp Group" ? null : b.member.phone, whatsapp_group_id: channel === "WhatsApp Group" ? b.member.groupId : null, email: null, subject: null, text });
  }
  const email = (b.member.email ?? "").trim();
  if (b.member.channels.includes("Email") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    // From info@, the job's project manager on CC and as Reply-To (Albert, 2026-11-25), every PM on their jobs.
    const pms = (b.pms ?? []).map((p) => ({ address: p.email, name: p.name }));
    // The label line is for texts, which have no subject; the email's subject already carries it (Albert, 2026-12-12:
    // "I also dont like how the subject in the email shows a repeat").
    const body = text.startsWith(`${PW_LABEL}\n`) ? text.slice(PW_LABEL.length + 1) : text;
    out.push({ channel: "Email", phone: null, whatsapp_group_id: null, email, subject: emailSubject(b), text: body, cc: pms, reply_to: pms });
  }
  return out;
}

/* ---------- the page (Notion blocks) ---------- */

const rich = (content: string, link?: string | null) => [{ type: "text", text: { content: content.slice(0, 1900), ...(link ? { link: { url: link } } : {}) } }];
const para = (content: string) => ({ object: "block", type: "paragraph", paragraph: { rich_text: rich(content) } });
const heading = (level: 1 | 2 | 3, content: string) => ({ object: "block", type: `heading_${level}`, [`heading_${level}`]: { rich_text: rich(content) } });
const bullet = (label: string, value: string, link?: string | null) => ({
  object: "block",
  type: "bulleted_list_item",
  bulleted_list_item: { rich_text: [{ type: "text", text: { content: `${label}: ` }, annotations: { bold: true } }, ...rich(value, link)] },
});
const bulletWith = (label: string, value: string, children: object[]) => {
  const b = bullet(label, value) as { bulleted_list_item: Record<string, unknown> };
  return children.length ? { ...b, bulleted_list_item: { ...b.bulleted_list_item, children } } : b;
};
/** A toggle ("dropdown") with a bold label, closed until tapped, holding `children`. */
const toggle = (label: string, value: string, children: object[]) => ({
  object: "block",
  type: "toggle",
  toggle: { rich_text: [{ type: "text", text: { content: `${label}: ` }, annotations: { bold: true } }, ...rich(value)], children },
});
const divider = () => ({ object: "block", type: "divider", divider: {} });
/** Before a larger section: an empty line for room, then a line, so it stands apart more than the line between two jobs. */
const sectionBreak = () => [{ object: "block", type: "paragraph", paragraph: { rich_text: [] } }, divider()];
const image = (uploadId: string) => ({ object: "block", type: "image", image: { type: "file_upload", file_upload: { id: uploadId } } });
const plainBullet = (content: string, link?: string | null) => ({ object: "block", type: "bulleted_list_item", bulleted_list_item: { rich_text: rich(content, link) } });
const groupHeading = (content: string) => ({ object: "block", type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content }, annotations: { bold: true } }] } });

/** The crew line's label (Albert, 2026-12-10: "For your crew (no pay): <link>"). */
export const CREW_LINE = "For your crew (no pay)";

/** "3 photos to read first, at the top of your job photos" (Albert, 2026-12-10: "One pointer line"). */
export const photoPointer = (n: number) => `${n === 1 ? "1 photo" : `${n} photos`} to read first, at the top of your job photos`;

/**
 * The Special instructions toggle (Albert, 2026-12-09: "Toggle after Work", "Count in toggle label", "Verbatim, grouped"):
 * closed until tapped, Quote / Photos / Manual, each word for word, no author or date. Photos are one line pointing at
 * the job's gallery, where they sit first with their notes (2026-12-10, "First in the gallery"); they count as one.
 * None: no toggle at all. Pure.
 */
export function instructionBlocks(ins: JobInstructions | null | undefined, photoLink: string | null = null): object[] {
  if (!ins || !ins.count) return [];
  const children: object[] = [];
  if (ins.quote.length) children.push(groupHeading("Quote"), ...ins.quote.map((q) => plainBullet(`${q.label}: ${q.text}`)));
  if (ins.photos.length) children.push(groupHeading("Photos"), plainBullet(photoPointer(ins.photos.length), photoLink));
  if (ins.manual.length) children.push(groupHeading("Manual"), ...ins.manual.map((m) => plainBullet(m)));
  return [
    {
      object: "block",
      type: "toggle",
      toggle: { rich_text: [{ type: "text", text: { content: `Special instructions (${ins.count})` }, annotations: { bold: true } }], children },
    },
  ];
}

/**
 * A job's size for the summary table (Albert, 2026-12-12: "Size"): the floor's square feet, and the steps.
 * Moulding and other units are left out. Nothing known: "". Pure.
 */
export function jobSize(work: Work | null | undefined): string {
  if (!work) return "";
  // A line's square feet: "500sf" or "500sqft", as work.ts writes them.
  const sfOf = (t: string) => Number(t.match(/^(\d+(?:\.\d+)?)\s*(?:sf|sq\s?ft)\b/i)?.[1] ?? 0);
  // The material and its install both carry the area, so counting both would double it: the labour lines
  // ("Install | ...") are added up when there are any, else the largest line is the floor.
  const labour = work.install.filter((t) => /\binstall\s*\|/i.test(t)).map(sfOf).filter((n) => n > 0);
  const sf = labour.length ? labour.reduce((a, b) => a + b, 0) : Math.max(0, ...work.install.map(sfOf));
  const parts = [sf > 0 ? `${Math.round(sf)} sf` : "", work.stairs.steps > 0 ? `${work.stairs.steps} step${work.stairs.steps === 1 ? "" : "s"}` : ""];
  return parts.filter(Boolean).join(", ");
}

/** The summary table's columns, and the last one's words. */
// City folded into Address (Albert, 2026-12-12: "merge City into Address"), so the table is narrower on a phone.
export const SUMMARY_COLUMNS = ["Date", "Name", "Address", "Size", ""] as const;
export const GO_TO_JOB = "Go to job";

/**
 * The short table at the top (Albert, 2026-12-12: "a smaller more condensed table at the top for simple details like
 * Name, Address, Date, City, Size ... and a 'go to section' and it scrolls to the project section"): one row per job,
 * in page order. `anchors[n]` is the link to job n's own section (the page's address and that heading's block id); the
 * run fills them once the page is written, and a missing one leaves the cell plain. No jobs: nothing. Pure.
 */
export function summaryTable(b: Board, anchors: (string | null)[] = []): object[] {
  if (!b.jobs.length) return [];
  const cell = (t: string, link?: string | null) => (t ? rich(t, link) : []);
  const header = { object: "block", type: "table_row", table_row: { cells: SUMMARY_COLUMNS.map((c) => (c ? [{ type: "text", text: { content: c }, annotations: { bold: true } }] : [])) } };
  const rows = b.jobs.map(({ job, work }, n) => ({
    object: "block",
    type: "table_row",
    table_row: {
      cells: [
        cell(job.start ? dayLabel(job.start) : "To be confirmed"),
        cell(firstName(job.customer)),
        cell([job.street, job.city].filter(Boolean).join(", ") || "To be confirmed"),
        cell(jobSize(work)),
        cell(GO_TO_JOB, anchors[n] ?? null),
      ],
    },
  }));
  return [{ object: "block", type: "table", table: { table_width: SUMMARY_COLUMNS.length, has_column_header: true, has_row_header: false, children: [header, ...rows] } }];
}

/** A link to one block on the page: Notion scrolls to it. */
export const anchorLink = (pageUrl: string, blockId: string) => `${pageUrl.split("#")[0]}#${blockId.replace(/-/g, "")}`;

/**
 * The page's content, rebuilt whole each time. `images` maps a job's id to the card pictures already uploaded for this
 * page. `updated` is a plain "Nov 24, 9:15 pm" from the caller.
 */
export function boardBlocks(b: Board, images: Map<string, string[]>, updated: string, anchors: (string | null)[] = []): object[] {
  return [...boardTop(b, updated), ...summaryTable(b, anchors), ...boardBody(b, images)];
}

/** The page's top: title, who it's for, and What changed. The summary table goes right under it. Pure. */
export function boardTop(b: Board, updated: string): object[] {
  const out: object[] = [
    heading(1, openEnded(b.week) ? "Your upcoming jobs" : `Project week: ${periodLabel(b.week)}`),
    para(`For ${firstName(b.member.name)} only. Updated ${updated.replace(/\.$/, "")}. This page updates itself when your schedule or payouts change.`),
  ];
  // What changed since their last update, at the top (Albert, 2026-11-25).
  if (b.details?.length) {
    out.push({
      object: "block",
      type: "callout",
      callout: {
        rich_text: [{ type: "text", text: { content: `What changed since your last update${b.lastSentOn ? ` (${dayLabel(b.lastSentOn)})` : ""}` }, annotations: { bold: true } }],
        icon: { type: "emoji", emoji: "🔔" },
        color: "yellow_background",
        children: b.details.map((d) => ({ object: "block", type: "bulleted_list_item", bulleted_list_item: { rich_text: rich(d) } })),
      },
    });
  }
  return out;
}

/** Everything under the summary table: the jobs (one heading_3 each, in order), Ready to be paid, the closing line. Pure. */
export function boardBody(b: Board, images: Map<string, string[]>): object[] {
  const out: object[] = [];
  // Separators (Albert, 2026-12-12: "have a separator between jobs and larger sections so its easy to read. Especially on
  // mobile"): a line between every two jobs, and a gap plus a line before each larger section.
  out.push(...sectionBreak());
  if (!openEnded(b.week)) out.push(heading(2, "This week"));
  if (!b.jobs.length) out.push(para(openEnded(b.week) ? "No upcoming jobs booked for you yet." : "No jobs booked for you this week yet."));
  // No "Week of" headings (Albert, 2026-12-12): each job's own date says when. Jobs already started sit under
  // "In progress", and the rest under "Coming up" when there are both.
  const started = (j: Job) => openEnded(b.week) && !(j.start && j.start >= b.week.mon);
  const anyStarted = b.jobs.some(({ job }) => started(job));
  b.jobs.forEach(({ job, payout, work, instructions, photoLink, crewLink }, n) => {
    if (anyStarted && n === 0) out.push(heading(2, "In progress"));
    else if (anyStarted && !started(job) && started(b.jobs[n - 1].job)) out.push(...sectionBreak(), heading(2, "Coming up"));
    else if (n > 0) out.push(divider());
    out.push(heading(3, `${job.start ? dayLabel(job.start) : "Date to be confirmed"}: ${job.city ?? "City to be confirmed"}`));
    if (firstName(job.customer)) out.push(bullet("Customer", firstName(job.customer)));
    out.push(bullet("Address", [job.street, job.city].filter(Boolean).join(", ") || "To be confirmed"));
    if (job.phone) out.push(bullet("Customer phone", job.phone));
    if (job.type && !work) out.push(bullet("Type", job.type));
    if (work) out.push(bulletWith("Work", workKind(work, job.type), workLines(work).map((w) => bullet(w.label, w.text))));
    const scopeLink = photoLink ?? job.shareLink;
    out.push(...instructionBlocks(instructions, scopeLink));
    out.push(bullet("Payment type", paymentTypeWords(job.deal)));
    out.push(scopeLink ? bullet("Scope photos", "Open the job photos", scopeLink) : bullet("Scope photos", "Scope link coming"));
    // The card pictures fold under the payout line (Albert, 2026-11-25: "make the card picture a dropdown from the
    // your payout line"): a toggle, closed until tapped. No picture yet: a plain line.
    const pics = (images.get(job.id) ?? []).map(image);
    out.push(pics.length ? toggle("Your payout", payoutWords(payout), pics) : bullet("Your payout", payoutWords(payout)));
    // The crew link (2026-12-10): the address itself, so it can be copied and pasted to the crew.
    if (crewLink) out.push(bullet(CREW_LINE, crewLink, crewLink));
  });
  // No total at the bottom (Albert, 2026-12-12: "No 'total confirmed' price at the bottom"); each job shows its own payout.
  out.push(...sectionBreak(), heading(2, "Ready to be paid"));
  if (!b.ready.length) out.push(para("Nothing waiting right now."));
  for (const r of b.ready) out.push(bullet(`${r.label} (finished ${dayLabel(r.ended)})`, r.held ? "Done. Payment on hold until your open work order there is closed" : "Done. Payment is on the way"));
  out.push(...sectionBreak(), para("Questions about a job or a payout? Ask your project manager."));
  return out;
}

/** One send result for the send log on a Titan Team row (2026-11-25): a message that went, or one that needs a manual send. */
export type LogEntry = {
  memberId: string;
  name: string;
  status: "Sent Successfully" | "Needs Manual";
  channel: string;
  test: boolean;
  jobs: number;
  reason: string | null;
};

/** The row's Project Week Status after a press: Needs Manual if anything failed, else Sent Successfully. Pure. */
export const memberStatus = (entries: LogEntry[]): LogEntry["status"] => (entries.some((e) => e.status === "Needs Manual") ? "Needs Manual" : "Sent Successfully");

/** One dated line for the bottom of the person's Titan Team page. Pure; `when` is the Toronto time already formatted. */
export function logLine(e: LogEntry, week: { mon: string; sun: string }, pressedBy: string, when: string): string {
  const what = `Project Week ${periodLabel(week)}, ${e.jobs} job${e.jobs === 1 ? "" : "s"}`;
  const how = [e.channel === "None" ? null : e.channel, e.test ? "Test" : "Live", pressedBy].filter(Boolean).join(", ");
  return `${when}: ${e.status}. ${what} (${how}).${e.reason ? ` ${e.reason}` : ""}`;
}

/**
 * The Dispatch Log on a Titan Team page (Albert, 2026-11-25: "a 2 column field where the left is the project week, and
 * right is the QA"): a "Dispatch Log" heading over two columns, each headed by its name. The quote app writes the left,
 * the weekly QA dispatch the right; whichever writes first makes both. Pure.
 */
export const DISPATCH_COLUMNS = ["Project Week", "QA Dispatch"] as const;
export const isDispatchColumns = (firstHeadings: string[]): boolean =>
  firstHeadings.length === 2 && firstHeadings[0] === DISPATCH_COLUMNS[0] && firstHeadings[1] === DISPATCH_COLUMNS[1];
export function dispatchLogBlocks(): object[] {
  const h = (type: "heading_2" | "heading_3", t: string) => ({ object: "block", type, [type]: { rich_text: [{ type: "text", text: { content: t } }] } });
  return [
    h("heading_2", "Dispatch Log"),
    { object: "block", type: "column_list", column_list: { children: DISPATCH_COLUMNS.map((name) => ({ object: "block", type: "column", column: { children: [h("heading_3", name)] } })) } },
  ];
}
