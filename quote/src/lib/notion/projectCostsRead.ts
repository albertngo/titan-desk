import "server-only";
import type { InternalCost } from "@/lib/change/log";
import { addedBy, COST_MARK } from "@/lib/costs/plusCost";
import { EXTERNAL_MARK } from "@/lib/costs/external";
import { COST, text, type Row } from "@/lib/projectWeek/rows";
import { DS, normalId, payoutNotionOn, queryAll } from "./payoutApi";

/**
 * One project's Project Costs lines for the Changes log and +C/O's Cost tab (Albert, 2026-12-02): every line, whoever
 * made it and wherever (2026-12-21; until then a line typed into Notion without a Why? was left out, so the Cost tab said
 * "No costs added yet" on a job that had them). Reads only: one query of Project Costs by the project. Imported only by src/lib/quotes/changesLoad.ts.
 */
export async function projectCostLines(projectUrl: string | null): Promise<InternalCost[] | null> {
  const projectId = normalId(projectUrl);
  if (!projectId || !payoutNotionOn()) return null;
  const rows = (await queryAll(DS.projectCosts, { property: COST.project, relation: { contains: projectId } }, 300)) as Row[];
  return rows.map((r) => {
    const p = r.properties ?? {};
    const notes = text(p[COST.notes]) ?? "";
    const why = text(p[COST.why]);
    const made = notes.includes(EXTERNAL_MARK) ? "outside" : notes.includes(COST_MARK) ? "added" : "other";
    const n = (v: Record<string, unknown> | undefined) => (typeof v?.number === "number" ? (v.number as number) : null);
    const created = typeof (r as { created_time?: unknown }).created_time === "string" ? String((r as { created_time?: string }).created_time).slice(0, 10) : null;
    return { name: text(p[COST.name]) ?? "", category: text(p[COST.category]), why, cost: n(p[COST.cost]), quoted: n(p[COST.quoted]), on: created, made, by: addedBy(notes), id: normalId(r.id) } satisfies InternalCost;
  });
}
