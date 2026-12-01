import "server-only";
import { requireQuoterPerson } from "@/lib/auth";
import { getRecord, listRecords, updateRecord, updateRecords, AirtableError, type AirtableRecord } from "@/lib/airtable/client";
import { QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { deleteConfigured, deleteElsewhere } from "@/lib/make/client";
import { paymentsForProjects } from "@/lib/notion/payments";
import { notionPageId } from "@/lib/notion/rows";
import { confirmOk, folderNameOf, isDeleter, logLine, type DeleteOutcome, type DeletePart, type DeletePreview, type DeletePreviewResult, type DeleteResult } from "./deletePlan";
import { ids, str } from "./values";

/**
 * Delete quote, project and opportunity (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-delete-quote-project-opportunity).
 * Albert only (`isDeleter`), after typing "Delete". In order: the GHL opportunity is deleted, the Notion Titan Projects row
 * goes to Notion's Trash and the OneDrive job folder to the recycle bin, each through Make 5078521 (src/lib/make/client.ts,
 * `deleteElsewhere`); then the quote and every version get Deleted ticked (hidden, recoverable: nothing is removed from
 * Airtable) and Deleted Log a dated line of what happened. A part another live quote still uses is skipped, not deleted.
 * Money on the quote (invoices, receipts, payments in the Master Payments Log) is listed in the confirm box and the log,
 * and doesn't stop it ("Allow, but warn"). Writes only Quotes (Deleted, Deleted Log) and Quote Versions (Deleted).
 */

type Target = {
  versionId: string;
  quote: AirtableRecord;
  versionIds: string[];
  oppId: string | null;
  pageId: string | null;
  folderName: string | null;
  folderUrl: string | null;
};

async function target(versionId: string): Promise<Target | null> {
  if (!/^rec[A-Za-z0-9]{14}$/.test(versionId)) return null;
  try {
    const v = await getRecord(T.versions, versionId);
    const quoteId = ids(v.fields[VERSION.quote])[0];
    if (!quoteId) return null;
    const quote = await getRecord(T.quotes, quoteId);
    const opp = str(quote.fields[QUOTE.ghlOpportunityId]);
    const folderUrl = str(quote.fields[QUOTE.folderUrl]);
    return {
      versionId,
      quote,
      versionIds: [...new Set([versionId, ...ids(quote.fields[QUOTE.versions])])],
      oppId: opp && /^[A-Za-z0-9]{10,40}$/.test(opp) ? opp : null,
      pageId: notionPageId(str(quote.fields[QUOTE.notionProjectUrl])),
      folderName: folderNameOf(folderUrl),
      folderUrl,
    };
  } catch (e) {
    if (e instanceof AirtableError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  }
}

/** Which of the opportunity, project and folder another live (not deleted) quote also uses. */
async function sharedWith(t: Target): Promise<{ opp: string[]; project: string[]; folder: string[] }> {
  const rows = await listRecords(T.quotes, { fields: [QUOTE.quoteNumber, QUOTE.ghlOpportunityId, QUOTE.notionProjectUrl, QUOTE.folderUrl] });
  const others = rows.filter((r) => r.id !== t.quote.id);
  const num = (r: AirtableRecord) => str(r.fields[QUOTE.quoteNumber]) ?? "another quote";
  return {
    opp: t.oppId ? others.filter((r) => str(r.fields[QUOTE.ghlOpportunityId]) === t.oppId).map(num) : [],
    project: t.pageId ? others.filter((r) => notionPageId(str(r.fields[QUOTE.notionProjectUrl])) === t.pageId).map(num) : [],
    folder: t.folderUrl ? others.filter((r) => str(r.fields[QUOTE.folderUrl]) === t.folderUrl).map(num) : [],
  };
}

const money$ = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function moneyOn(t: Target): Promise<string[]> {
  const out: string[] = [];
  const inv = ids(t.quote.fields[QUOTE.invoices]).length;
  const rec = ids(t.quote.fields[QUOTE.receipts]).length;
  if (inv) out.push(`${inv} invoice${inv === 1 ? "" : "s"} issued`);
  if (rec) out.push(`${rec} receipt${rec === 1 ? "" : "s"} issued`);
  if (t.pageId) {
    try {
      const pays = (await paymentsForProjects([t.pageId])).get(t.pageId) ?? [];
      const total = pays.reduce((a, p) => a + (p.amount || 0), 0);
      if (pays.length) out.push(`${pays.length} payment${pays.length === 1 ? "" : "s"} in the Master Payments Log, ${money$(total)}`);
    } catch {
      out.push("payments couldn't be read from Notion, so check the Master Payments Log");
    }
  }
  return out;
}

function parts(t: Target, shared: Awaited<ReturnType<typeof sharedWith>>): DeletePart[] {
  const used = (list: string[]) => `also on ${list.join(", ")}, so it stays`;
  const out: DeletePart[] = [];
  if (t.oppId) out.push(shared.opp.length ? { what: "opportunity", label: "GHL opportunity", action: "skip", why: used(shared.opp) } : { what: "opportunity", label: "GHL opportunity", action: "delete" });
  else out.push({ what: "opportunity", label: "GHL opportunity", action: "skip", why: "none on this quote" });
  if (t.pageId) out.push(shared.project.length ? { what: "project", label: "Notion project", action: "skip", why: used(shared.project) } : { what: "project", label: "Notion project", action: "delete" });
  else out.push({ what: "project", label: "Notion project", action: "skip", why: "none on this quote" });
  if (t.folderName) out.push(shared.folder.length ? { what: "folder", label: "OneDrive job folder", action: "skip", why: used(shared.folder) } : { what: "folder", label: "OneDrive job folder", action: "delete" });
  else out.push({ what: "folder", label: "OneDrive job folder", action: "skip", why: t.folderUrl ? "not in PROJECT FILES, so delete it by hand" : "none on this quote" });
  return out;
}

async function plan(versionId: string): Promise<{ t: Target; preview: DeletePreview } | { message: string }> {
  const t = await target(versionId);
  if (!t) return { message: "That quote couldn't be found. It may already be deleted." };
  const [shared, money] = await Promise.all([sharedWith(t), moneyOn(t)]);
  return {
    t,
    preview: {
      versionId,
      quoteNumber: str(t.quote.fields[QUOTE.quoteNumber]),
      customerName: str(t.quote.fields[QUOTE.customerName]),
      versions: t.versionIds.length,
      parts: parts(t, shared),
      money,
    },
  };
}

const NOT_ALLOWED = "Only Albert can delete a quote.";

export async function deletePreview(versionId: string): Promise<DeletePreviewResult> {
  const who = await requireQuoterPerson();
  if (!isDeleter(who.email)) return { ok: false, message: NOT_ALLOWED };
  if (!deleteConfigured()) return { ok: false, message: "Delete isn't switched on yet (Vercel needs the delete webhook and its key)." };
  const p = await plan(versionId);
  return "message" in p ? { ok: false, message: p.message } : { ok: true, preview: p.preview };
}

export async function deleteQuote(versionId: string, typed: unknown): Promise<DeleteResult> {
  const who = await requireQuoterPerson();
  if (!isDeleter(who.email)) return { ok: false, message: NOT_ALLOWED };
  if (!confirmOk(typed)) return { ok: false, message: 'Type "Delete" to confirm.' };
  if (!deleteConfigured()) return { ok: false, message: "Delete isn't switched on yet." };
  const p = await plan(versionId);
  if ("message" in p) return { ok: false, message: p.message };
  const { t, preview } = p;

  const outcomes: DeleteOutcome[] = [];
  for (const part of preview.parts) {
    if (part.action === "skip") {
      outcomes.push({ what: part.what, label: part.label, done: false, note: `kept (${part.why})` });
      continue;
    }
    const req =
      part.what === "opportunity" ? ({ mode: "delete-opportunity", opportunityId: t.oppId! } as const)
      : part.what === "project" ? ({ mode: "trash-project", pageId: t.pageId!.replace(/-/g, "") } as const)
      : ({ mode: "delete-folder", folderName: t.folderName! } as const);
    let done = false;
    try {
      done = await deleteElsewhere(req);
    } catch {
      done = false; // Make unreachable or switched off: reported, and the rest goes ahead.
    }
    const where = part.what === "opportunity" ? "deleted in GHL" : part.what === "project" ? "moved to Notion's Trash" : "moved to the OneDrive recycle bin";
    outcomes.push({ what: part.what, label: part.label, done, note: done ? where : "not confirmed, so check it by hand" });
  }

  const at = new Date();
  const old = str(t.quote.fields[QUOTE.deletedLog]);
  const line = logLine(at, who.name ?? who.email, outcomes, preview.money);
  await updateRecords(T.versions, t.versionIds.map((id) => ({ id, fields: { [VERSION.deleted]: true } })));
  await updateRecord(T.quotes, t.quote.id, { [QUOTE.deleted]: true, [QUOTE.deletedLog]: [old, line].filter(Boolean).join("\n") });

  const missed = outcomes.filter((o) => !o.done && o.note.startsWith("not confirmed"));
  const name = preview.quoteNumber ?? "The quote";
  return {
    ok: true,
    outcomes,
    message: missed.length ? `${name} is deleted, but ${missed.map((o) => o.label).join(" and ")} ${missed.length === 1 ? "wasn't" : "weren't"} confirmed. Check ${missed.length === 1 ? "it" : "them"} by hand.` : `${name} is deleted.`,
  };
}
