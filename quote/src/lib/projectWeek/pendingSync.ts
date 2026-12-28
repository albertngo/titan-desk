import "server-only";
import { notionPayout } from "@/lib/notion/payoutApi";
import type { Member } from "./model";
import { DIDNT_GO, NOTHING_NEW, rowUpdate, type Details } from "./pending";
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
      [TEAM.sendDetails]: { rich_text: [{ type: "text", text: { content: details.slice(0, 1900) } }] },
    },
  });
}

/** `wanted` holds each checked person's details line, and whether something is waiting. */
export async function syncPending(team: Member[], wanted: Map<string, Details>, until: number): Promise<string | null> {
  let failed = 0;
  for (const m of team) {
    // Not checked this run: leave it.
    const details = wanted.get(m.id);
    if (!details || !rowUpdate(m, details)) continue;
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

/** After a Send: each texted person's line says it went, or that it didn't. */
export async function sentDetails(members: Member[], failed: Set<string>): Promise<void> {
  for (const m of members) {
    const text = failed.has(m.id) ? DIDNT_GO : NOTHING_NEW;
    if (m.sendDetails === text) continue;
    try {
      await write(m.id, null, text);
    } catch (e) {
      console.error("project week updates", e instanceof Error ? e.message.slice(0, 200) : typeof e);
    }
  }
}
