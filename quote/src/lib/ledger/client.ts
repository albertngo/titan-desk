import "server-only";
import { createHash } from "node:crypto";

/**
 * The Titan Ledger, written by the Claude connector (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-staff-duet-admin-control`): one row per change a listed staff member makes through Claude.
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

/** Append one row. Never throws. */
export async function logStaffChange(e: StaffEvent): Promise<void> {
  const c = cfg();
  if (!c) return;
  try {
    const res = await fetch(`${c.url}/rest/v1/rpc/append_event`, {
      method: "POST",
      headers: { apikey: c.anon, Authorization: `Bearer ${c.jwt}`, "Content-Type": "application/json", "Content-Profile": "ledger_api" },
      body: JSON.stringify({ e: staffEventRow(e, new Date()) }),
      cache: "no-store",
    });
    if (!res.ok) console.error(`ledger: ${res.status} for ${e.tool}`);
  } catch (err) {
    console.error("ledger: append failed", err instanceof Error ? err.message : err);
  }
}
