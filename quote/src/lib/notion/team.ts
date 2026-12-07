import "server-only";
import { payeeOf, TEAM, type Row } from "@/lib/projectWeek/rows";
import { nameKey, type Payee } from "@/lib/payout/team";
import { DS, normalId, notionPayout, payoutNotionOn, queryAll } from "./payoutApi";

/**
 * Notion Titan Team as the payout cards' list of contractors (Albert, 2026-11-28; vault
 * `05_decisions/2026-11-28-one-contractor-name-titan-team-dropdown`): "only a drop down to choose so it less error-prone
 * for the linking". Two calls through src/lib/notion/payoutApi.ts: a query of Titan Team, and creating one Titan Team
 * row for a new contractor picked on a quote (Albert, same day: "once it saves it creates the Titan Team Row"; never from
 * the payout card). Never an update. Reached only from src/lib/quotes/payouts.ts (the Payouts tab's list),
 * src/lib/notion/projectCosts.ts (Mark final), src/lib/quotes/newContractor.ts (a quote's save) and, since 2026-12-06,
 * src/lib/notion/projectFill.ts (matching a won quote's people to fill its project).
 */

/** Every Titan Team row as a possible payee; empty when Notion isn't connected on this deployment. */
export async function listTeam(): Promise<Payee[]> {
  if (!payoutNotionOn()) return [];
  return (await queryAll(DS.titanTeam, undefined, 500)).map((r) => payeeOf(r as Row));
}

/**
 * The Titan Team row for a contractor named on a quote: the one already there by that Name (case and spacing aside),
 * else a new row (Name, the Role their work fits, Active). Two rows by that name are refused, so a payout can't go
 * astray. A row already there is never changed.
 */
export async function ensurePayee(name: string, roles: string[] = ["Subcontractor"]): Promise<{ ok: true; payee: Payee; made: boolean } | { ok: false; message: string }> {
  if (!payoutNotionOn()) return { ok: false, message: "Notion Titan Team isn't connected on this app, so a new contractor can't be added here." };
  const same = (await listTeam()).filter((p) => nameKey(p.name) === nameKey(name));
  if (same.length === 1) return { ok: true, payee: same[0], made: false };
  if (same.length > 1) return { ok: false, message: `Titan Team has more than one "${name}". Fix that in Notion first, so their payouts go to the right person.` };
  const page = await notionPayout("POST", "/pages", {
    parent: { type: "data_source_id", data_source_id: DS.titanTeam },
    properties: {
      [TEAM.name]: { title: [{ type: "text", text: { content: name } }] },
      [TEAM.role]: { multi_select: roles.map((r) => ({ name: r })) },
      [TEAM.active]: { checkbox: true },
    },
  });
  const id = normalId(String(page.id ?? ""));
  if (!id) return { ok: false, message: "Notion made the Titan Team row but gave no id. Check Titan Team before saving again." };
  return { ok: true, payee: { id, name, oldName: null, active: true, roles }, made: true };
}
