import "server-only";
import { payeeOf, type Row } from "@/lib/projectWeek/rows";
import type { Payee } from "@/lib/payout/team";
import { DS, payoutNotionOn, queryAll } from "./payoutApi";

/**
 * Notion Titan Team as the payout cards' list of contractors (Albert, 2026-11-28; vault
 * `05_decisions/2026-11-28-one-contractor-name-titan-team-dropdown`): "only a drop down to choose so it less error-prone
 * for the linking". Read only: one query of Titan Team through src/lib/notion/payoutApi.ts. A new contractor is not made
 * from the payout card (Albert, same day: "Without the create on the payout card"). Reached only from
 * src/lib/quotes/payouts.ts (the Payouts tab's list) and src/lib/notion/projectCosts.ts (Mark final).
 */

/** Every Titan Team row as a possible payee; empty when Notion isn't connected on this deployment. */
export async function listTeam(): Promise<Payee[]> {
  if (!payoutNotionOn()) return [];
  return (await queryAll(DS.titanTeam, undefined, 500)).map((r) => payeeOf(r as Row));
}
