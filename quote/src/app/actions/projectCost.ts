"use server";

import type { PlusCost } from "@/lib/costs/plusCost";
import type { InternalCost } from "@/lib/change/log";
import { costsOnFile } from "@/lib/quotes/changesLoad";
import { addCost, costAllowed, type AddCostResult } from "@/lib/quotes/projectCost";

/** +Cost (2026-12-02): whether the person signed in gets the button. Checks the quoter inside. */
export async function costAllowedAction(): Promise<boolean> {
  return costAllowed().catch(() => false);
}

/** The costs already on the project, for the Cost tab (2026-12-06). Null when they can't be read. */
export async function existingCostsAction(versionId: string): Promise<InternalCost[] | null> {
  if (typeof versionId !== "string" || !versionId) return null;
  return costsOnFile(versionId).catch((e) => {
    console.error("existingCostsAction", e);
    return null;
  });
}

/** +Cost (2026-12-02): one line into the project's Notion Project Costs. Checks the quoter and the Settings list inside. */
export async function addCostAction(versionId: string, input: PlusCost): Promise<AddCostResult> {
  if (typeof versionId !== "string" || !versionId) return { ok: false, message: "No quote." };
  return addCost(versionId, input).catch((e) => {
    console.error("addCostAction", e);
    return { ok: false as const, message: "The cost couldn't be added. Try again." };
  });
}
