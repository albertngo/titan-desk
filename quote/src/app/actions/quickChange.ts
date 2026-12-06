"use server";

import type { CreditLine } from "@/lib/change/quick";
import type { PackCheck } from "@/lib/change/coReturn";
import { coCreditLines, coPackCheck, coPicks, quickChange, type CoPick, type QuickChangeInput, type QuickChangeResult } from "@/lib/quotes/quickChange";

/** +C/O (2026-11-27): add lines to the project's change, saved as a draft to review and send. Checks the quoter inside. */
export async function quickChangeAction(versionId: string, input: QuickChangeInput): Promise<QuickChangeResult> {
  if (typeof versionId !== "string" || !versionId) return { ok: false, message: "No quote." };
  return quickChange(versionId, input).catch((e) => {
    console.error("quickChangeAction", e);
    return { ok: false as const, message: "The C/O couldn't be saved. Try again, or use the full editor." };
  });
}

/** The Rate Card rows and Stair Items the +C/O card offers. */
export async function coPicksAction(): Promise<CoPick[]> {
  return coPicks().catch((e) => {
    console.error("coPicksAction", e);
    return [];
  });
}

/** The contract's lines a +C/O credit can lower (2026-12-02). */
export async function coCreditLinesAction(versionId: string): Promise<CreditLine[]> {
  if (typeof versionId !== "string" || !versionId) return [];
  return coCreditLines(versionId).catch((e) => {
    console.error("coCreditLinesAction", e);
    return [];
  });
}

/** Each boxed contract line on or off the job's Lightspeed pack sale (2026-12-06). Null when it can't be told. */
export async function coPackCheckAction(versionId: string): Promise<PackCheck | null> {
  if (typeof versionId !== "string" || !versionId) return null;
  return coPackCheck(versionId).catch((e) => {
    console.error("coPackCheckAction", e);
    return null;
  });
}
