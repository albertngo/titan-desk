import "server-only";
import { createHash } from "node:crypto";

/**
 * The Titan Ledger, written by the Claude connector (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-staff-duet-admin-control`): one row per change a listed staff member makes through Claude.
 * Since 2026-12-13 also the scheduled-send guards' claims (`claimScheduledText`, below).
 * The only file that reads QUOTE_LEDGER_URL, QUOTE_LEDGER_ANON and QUOTE_LEDGER_JWT (a JWT whose role is
 * `ledger_writer`, which can only append; the table refuses every update and delete). Staff deployment only. One
 * request: `ledger_api.append_event`. Rows name the person by their Staff Roles slug, never an email, and carry ids
 * only: no customer words, no money. A ledger failure never fails the change; it is logged to the console.
 */

export type StaffEvent = {
  slug: string;
  role: string;
  tool: string;
  quoteId: string | null;
  versionId: string | null;
  confirmed: boolean;
};

const cfg = () => {
  const url = (process.env.QUOTE_LEDGER_URL ?? "").trim().replace(/\/+$/, "");
  const anon = (process.env.QUOTE_LEDGER_ANON ?? "").trim();
  const jwt = (process.env.QUOTE_LEDGER_JWT ?? "").trim();
  return /^https:\/\//.test(url) && anon && jwt ? { url, anon, jwt } : null;
};

export const ledgerOn = () => cfg() !== null;

const REC = /^rec[A-Za-z0-9]{14}$/;

/** The row sent for one staff change. Pure, so the tests can see exactly what goes. */
export function staffEventRow(e: StaffEvent, at: Date): Record<string, unknown> {
  const entity = e.quoteId && REC.test(e.quoteId) ? e.quoteId : e.versionId && REC.test(e.versionId) ? e.versionId : "unknown";
  const tool = e.tool.replace(/[^a-z0-9_]/g, "").slice(0, 60);
  const occurred = at.toISOString();
  return {
    occurred_at: occurred,
    actor: `person:${e.slug}`,
    actor_kind: "person",
    entity_type: "quote",
    entity_source: "airtable",
    entity_id: entity,
    event_type: "quote.connector_change",
    result: "executed",
    reason: `${tool} via Claude (${e.role})${e.confirmed ? ", confirmed by the person" : ""}`,
    rule_ref: "vault 05_decisions/2026-12-12-staff-duet-admin-control",
    approved_by: e.confirmed ? `person:${e.slug}` : null,
    run_ref: "quote-app-mcp",
    sensitivity: "private",
    payload: { tool, ...(e.versionId && REC.test(e.versionId) ? { version: e.versionId } : {}) },
    idempotency_key: `qmcp:${createHash("sha256").update([e.slug, tool, entity, e.versionId ?? "", occurred].join("|")).digest("hex").slice(0, 40)}`,
  };
}

/** One row to `ledger_api.append_event`: the status it reports, or null when the ledger is off or didn't answer. Never throws. */
async function append(row: Record<string, unknown>, what: string): Promise<"inserted" | "duplicate" | null> {
  const c = cfg();
  if (!c) return null;
  try {
    const res = await fetch(`${c.url}/rest/v1/rpc/append_event`, {
      method: "POST",
      headers: { apikey: c.anon, Authorization: `Bearer ${c.jwt}`, "Content-Type": "application/json", "Content-Profile": "ledger_api" },
      body: JSON.stringify({ e: row }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`ledger: ${res.status} for ${what}`);
      return null;
    }
    const body = (await res.json().catch(() => null)) as { status?: unknown } | null;
    return body?.status === "inserted" || body?.status === "duplicate" ? body.status : null;
  } catch (err) {
    console.error("ledger: append failed", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Append one row. Never throws. */
export async function logStaffChange(e: StaffEvent): Promise<void> {
  await append(staffEventRow(e, new Date()), e.tool);
}

/**
 * The scheduled-send guards (Albert, 2026-12-13: "I want  the  guards"; vault
 * `05_decisions/2026-12-13-scheduled-send-guards-in-ledger`). Vercel's cron can deliver the same run twice, so just
 * before a live scheduled text the run claims that person and that slot here: one row whose idempotency key is the
 * send, the person's Titan Team page and the Toronto date. The ledger refuses a repeated key, so a second delivery
 * gets "duplicate" and skips them. If the ledger is off or doesn't answer the text goes anyway (Albert: "Send
 * anyway"), and the run says so.
 */
export type ScheduledSend = "qa_sunday" | "pw_friday" | "pw_headsup";
export type ScheduledText = { send: ScheduledSend; memberId: string; date: string };

const SCHEDULED: Record<ScheduledSend, { event: string; what: string; run: string }> = {
  qa_sunday: { event: "qa_dispatch.sunday_text", what: "Sunday QA work orders text", run: "qa-dispatch" },
  pw_friday: { event: "project_week.friday_text", what: "Friday Project Week text", run: "project-week" },
  pw_headsup: { event: "project_week.headsup_text", what: "3-day heads-up text", run: "project-week" },
};

/** The claim row for one scheduled text, or null if the page id or date isn't one. Pure, so the tests can see it. */
export function scheduledTextRow(t: ScheduledText, at: Date): Record<string, unknown> | null {
  const id = t.memberId.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) return null;
  const s = SCHEDULED[t.send];
  return {
    occurred_at: at.toISOString(),
    actor: "quote-app",
    actor_kind: "app",
    entity_type: "contractor",
    entity_source: "notion",
    entity_id: id,
    event_type: s.event,
    result: "planned",
    reason: `${s.what} for ${t.date}, claimed just before sending; a repeated run skips it`,
    rule_ref: "vault 05_decisions/2026-12-13-scheduled-send-guards-in-ledger",
    run_ref: `quote-app/${s.run}/${t.date}`,
    sensitivity: "team",
    payload: { date: t.date },
    idempotency_key: `qsend:${t.send}:${id}:${t.date}`,
  };
}

/** "claimed": send it. "duplicate": this person already had this slot's text; skip. "unavailable": send anyway. */
export async function claimScheduledText(t: ScheduledText, at = new Date()): Promise<"claimed" | "duplicate" | "unavailable"> {
  const row = scheduledTextRow(t, at);
  if (!row) return "unavailable";
  const status = await append(row, SCHEDULED[t.send].event);
  return status === "inserted" ? "claimed" : status === "duplicate" ? "duplicate" : "unavailable";
}
