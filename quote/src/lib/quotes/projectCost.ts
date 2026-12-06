import "server-only";
import { requireQuoterPerson } from "@/lib/auth";
import { plusCostProblem, type CostCategory, type CostWhy, type PlusCost } from "@/lib/costs/plusCost";
import { addProjectCost } from "@/lib/notion/projectCosts";
import { getQuote } from "./load";

/**
 * +Cost on Won and Complete (Albert, 2026-12-02), now +C/O's Cost tab: a cost the quote and Lightspeed never see, straight
 * into the project's Notion Project Costs. Every quoter since 2026-12-06 (vault
 * 05_decisions/2026-12-06-quote-cost-open-to-all-quoters, which retired Settings' +Cost list), with who added it. Rules: src/lib/costs/plusCost.ts; the write: `addProjectCost()` in src/lib/notion/projectCosts.ts.
 * Nothing in Airtable changes.
 */

/** Whether the person signed in may add a cost: every quoter (2026-12-06). Throws for anyone else. */
export async function costAllowed(): Promise<boolean> {
  await requireQuoterPerson();
  return true;
}

export type AddCostResult = { ok: true; message: string } | { ok: false; message: string };

export async function addCost(versionId: string, input: PlusCost): Promise<AddCostResult> {
  const person = await requireQuoterPerson();
  const bad = plusCostProblem(input);
  if (bad) return { ok: false, message: bad };
  const q = await getQuote(versionId);
  const link = q?.link;
  if (!link?.contractVersionId) return { ok: false, message: "This quote isn't won, so it has no project to add a cost to." };
  const r = await addProjectCost({
    quoteRecordId: link.quoteRecordId,
    projectUrl: link.notionProjectUrl,
    ref: link.projectNumber ?? link.quoteNumber,
    amount: Math.round(input.amount * 100) / 100,
    category: input.category as CostCategory,
    why: input.why ? (input.why as CostWhy) : null,
    note: input.note.replace(/\s+/g, " ").trim().slice(0, 200),
    by: person.name ?? person.email,
  });
  return r.ok ? { ok: true, message: "Added to the project's Notion Project Costs." } : r;
}
