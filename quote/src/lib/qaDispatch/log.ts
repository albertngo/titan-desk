import "server-only";
import { appendBlocks, childrenOf, notionPayout, type NotionBlock } from "@/lib/notion/payoutApi";
import { dispatchLogBlocks, isDispatchColumns } from "@/lib/projectWeek/model";
import { QA_TEAM, QA_WO, qaLogLine, qaStatus, type QaLogEntry } from "./model";

/**
 * The QA side of the send log (Albert, 2026-11-25: "a dispatch log on the PAGE… a 2 column field where the left is the
 * project week, and right is the QA"; in the app since 2026-12-11). After a send, each contractor it was for gets their
 * Titan Team row's QA Dispatch Status (Needs Manual if anything failed), QA Dispatch Sent when everything went out, QA
 * Dispatch Snapshot after a live text that fully went out, and one dated line per message under "QA Dispatch", the
 * right column of the Dispatch Log on their page. Only ever adds lines. Never touches a Project Week field, never sets
 * Done Manually (Albert's).
 *
 * The one other write: a pressed work order's Status, Contractor Notified Date and Sent History (`markWorkOrder`).
 */

const chunks = (s: string) => (s.match(/[\s\S]{1,1900}/g) ?? []).map((content) => ({ type: "text", text: { content } }));

const heading = (b: NotionBlock | undefined): string => {
  const h = b && (b[b.type] as { rich_text?: { plain_text?: string }[] } | undefined);
  return (h?.rich_text ?? []).map((r) => r.plain_text ?? "").join("").trim();
};

/** The QA Dispatch column's id on the person's page, made with its Project Week neighbour when there isn't one yet. */
async function qaColumn(memberId: string): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const list of (await childrenOf(memberId)).filter((b) => b.type === "column_list")) {
      const cols = await childrenOf(list.id);
      const firsts: string[] = [];
      for (const c of cols) firsts.push(heading((await childrenOf(c.id))[0]));
      if (isDispatchColumns(firsts)) return cols[1].id;
    }
    if (attempt === 0) await appendBlocks(memberId, dispatchLogBlocks());
  }
  throw new Error("The Dispatch Log columns couldn't be made on the page.");
}

export async function writeQaLog(entries: QaLogEntry[], weekMon: string, pressedBy: string, at: Date, snaps: Map<string, string>): Promise<string | null> {
  const when = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(at);
  const byMember = new Map<string, QaLogEntry[]>();
  for (const e of entries) byMember.set(e.memberId, [...(byMember.get(e.memberId) ?? []), e]);
  const failed: string[] = [];
  for (const [memberId, list] of byMember) {
    try {
      const status = qaStatus(list);
      const sent = status === "Sent Successfully" ? { [QA_TEAM.sent]: { date: { start: at.toISOString() } } } : {};
      const snap = snaps.get(memberId);
      const keepIt = status === "Sent Successfully" && list.every((e) => !e.test) && snap;
      const keep = keepIt ? { [QA_TEAM.snapshot]: { rich_text: chunks(snap) } } : {};
      await notionPayout("PATCH", `/pages/${memberId}`, { properties: { [QA_TEAM.status]: { select: { name: status } }, ...sent, ...keep } });
      const column = await qaColumn(memberId);
      await appendBlocks(
        column,
        list.map((e) => ({ object: "block", type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ type: "text", text: { content: qaLogLine(e, weekMon, pressedBy, when).slice(0, 1900) }, annotations: e.status === "Needs Manual" ? { color: "red" } : {} }] } })),
      );
    } catch (err) {
      failed.push(list[0].name);
      console.error("qa dispatch send log", err instanceof Error ? err.message.slice(0, 200) : typeof err);
    }
  }
  return failed.length ? `The QA send log didn't save on ${failed.join(", ")}'s Titan Team row. Check the QA Dispatch Status column exists there.` : null;
}

/** "Dec 11, 2026, 9:05 a.m." in Toronto, for Sent History. */
export const historyWhen = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(at);

/**
 * A pressed work order's outcome: Notified Contractor (with today's Contractor Notified Date) or one of the two error
 * statuses, and a line added to the end of Sent History, keeping what is there. Nothing else on the work order.
 */
export async function markWorkOrder(woId: string, status: "Notified Contractor" | "Error: Manual Send Needed" | "Error: No Contractor Selected", history: string | null, line: string, today: string): Promise<void> {
  const notified = status === "Notified Contractor" ? { [QA_WO.notifiedDate]: { date: { start: today } } } : {};
  const all = [history?.trim(), line].filter(Boolean).join("\n");
  await notionPayout("PATCH", `/pages/${woId}`, { properties: { [QA_WO.status]: { status: { name: status } }, ...notified, [QA_WO.history]: { rich_text: chunks(all) } } });
}
