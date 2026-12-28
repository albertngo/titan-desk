import "server-only";
import { notionPayout } from "@/lib/notion/payoutApi";
import type { Member } from "./model";
import { rowUpdate } from "./pending";
import { memberOf, TEAM, type Row } from "./rows";

/**
 * Writes Updates Available and its details on Titan Team rows (Albert, 2026-12-28; the rules are in `pending.ts`). Sets
 * only Project Week Status and Project Week Details, only when they'd change, and reads the row again first so a Send
 * that finished meanwhile is never overwritten. A failed write never stops a run.
 */
async function write(id: string, status: string | null, details: string): Promise<void> {
  await notionPayout("PATCH", `/pages/${id}`, {
    properties: {
      ...(status ? { [TEAM.sendStatus]: { status: { name: status } } } : {}),
      [TEAM.sendDetails]: { rich_text: details ? [{ type: "text", text: { content: details.slice(0, 1900) } }] : [] },
    },
  });
}

/** `wanted` holds each checked person's details line, null when they're up to date. */
export async function syncPending(team: Member[], wanted: Map<string, string | null>, until: number): Promise<string | null> {
  let failed = 0;
  for (const m of team) {
    // Not checked this run: leave it.
    if (!wanted.has(m.id)) continue;
    const details = wanted.get(m.id) ?? null;
    if (!rowUpdate(m, details)) continue;
    if (Date.now() > until) break;
    try {
      const row = memberOf((await notionPayout("GET", `/pages/${m.id}`)) as unknown as Row);
      if (row.lastSent !== m.lastSent || row.lastSentOn !== m.lastSentOn) continue;
      const u = rowUpdate(row, details);
      if (u) await write(m.id, u.status, u.details);
    } catch (e) {
      failed++;
      console.error("project week updates", e instanceof Error ? e.message.slice(0, 200) : typeof e);
    }
  }
  return failed ? `Updates Available couldn't be saved on ${failed} Titan Team row${failed === 1 ? "" : "s"}. Check Project Week Details exists there.` : null;
}

/** After a Send: the details line no longer applies, whatever the result. */
export async function clearPending(members: Member[]): Promise<void> {
  for (const m of members) {
    if (!m.sendDetails) continue;
    try {
      await write(m.id, null, "");
    } catch (e) {
      console.error("project week updates", e instanceof Error ? e.message.slice(0, 200) : typeof e);
    }
  }
}
