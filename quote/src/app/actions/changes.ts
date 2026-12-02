"use server";

import { loadChanges, type ChangesLog } from "@/lib/quotes/changesLoad";
import { externalNow } from "@/lib/quotes/externalCosts";
import type { ExternalSync } from "@/lib/notion/projectCosts";

/** The Changes log on a Won or Complete project (2026-12-02), read when opened. Read only; the loader checks the quoter. */
export async function changesAction(quoteRecordId: string): Promise<ChangesLog | { error: string }> {
  return loadChanges(String(quoteRecordId ?? "")).catch((e) => {
    console.error("changesAction", e);
    return { error: "The changes couldn't be read. Try again." };
  });
}

/** Bring this project's outside materials up to date in Notion Project Costs (2026-12-02). Checks the quoter inside. */
export async function externalNowAction(quoteRecordId: string): Promise<ExternalSync> {
  return externalNow(String(quoteRecordId ?? "")).catch((e) => {
    console.error("externalNowAction", e);
    return { ok: false as const, message: "Couldn't reach Project Costs. Try again." };
  });
}
