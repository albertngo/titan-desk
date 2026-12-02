"use server";

import type { PlusCost } from "@/lib/costs/plusCost";
import { addCost, costAllowed, type AddCostResult } from "@/lib/quotes/projectCost";

/** +Cost (2026-12-02): whether the person signed in gets the button. Checks the quoter inside. */
export async function costAllowedAction(): Promise<boolean> {
  return costAllowed().catch(() => false);
}

/** +Cost (2026-12-02): one line into the project's Notion Project Costs. Checks the quoter and the Settings list inside. */
export async function addCostAction(versionId: string, input: PlusCost): Promise<AddCostResult> {
  if (typeof versionId !== "string" || !versionId) return { ok: false, message: "No quote." };
  return addCost(versionId, input).catch((e) => {
    console.error("addCostAction", e);
    return { ok: false as const, message: "The cost couldn't be added. Try again." };
  });
}
