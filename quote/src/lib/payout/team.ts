/**
 * One name for each contractor (Albert, 2026-11-28: "Id also like ALL names to match from notion to airtable to app. So
 * its clear. Match them to Notion names from now on"; vault `05_decisions/2026-11-28-one-contractor-name-titan-team-dropdown`).
 *
 * The payout card's contractor is a Notion Titan Team person, picked from a list, never typed. Their Titan Team **Name**
 * is the one name: the Rate Card's Contractor choices in Airtable are spelled the same. The card keeps the person's
 * Titan Team row id (`memberId`), so Mark final links by id, not by spelling. A card saved before has a name only: it is
 * matched by Name, then by Old Card Name (Rate Card Name until 2026-11-28), which Titan Team keeps as the old name on those cards (HIEN, TITAN, Tony).
 *
 * Pure: the rows come from src/lib/notion/team.ts.
 */

export type Payee = {
  /** The Titan Team row id, dashed. */
  id: string;
  /** Titan Team → Name: the one name, shown everywhere. */
  name: string;
  /** Titan Team → Old Card Name (Rate Card Name before 2026-11-28): the name on cards saved before 2026-11-28, matched only when Name isn't. */
  oldName: string | null;
  active: boolean;
  roles: string[];
};

/** The Titan Team roles that are staff, never paid on a payout card. A row with only these isn't listed. */
const STAFF_ROLES: ReadonlySet<string> = new Set(["Sales", "Project Manager", "Videographer", "Editor"]);
/** The Rate Card's choice for a rate any contractor is paid: not a person, so never a payee. */
export const ANY_CONTRACTOR = "All";

/**
 * Which Titan Team roles can take a Rate Card line's work (Albert, 2026-11-28: "it should consider if they're a
 * subcontractor, disposal... etc."): Disposal work goes to Bin Disposal, Delivery work to Delivery, any other labour to
 * Subcontractor or GC. A crew (no one labour type) is labour.
 */
export function rolesForWork(labourType: string | null | undefined): string[] {
  const t = (labourType ?? "").trim().toLowerCase();
  if (t === "disposal") return ["Bin Disposal"];
  if (t === "delivery") return ["Delivery"];
  return ["Subcontractor", "GC"];
}

/**
 * Someone the editor's "Someone else" offers for this work: Active in Titan Team, with a role that fits it. Delivery is
 * anyone active (Albert, 2026-12-01: "Delivery can still be selecting from all the list of the contractors in Titan Team").
 */
export const fitsWork = (p: { active: boolean; roles: string[] }, labourType: string | null | undefined) =>
  p.active && ((labourType ?? "").trim().toLowerCase() === "delivery" || p.roles.some((r) => rolesForWork(labourType).includes(r)));

export const nameKey = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** The people a card can go to: active first, then the rest, each by name. Staff-only rows and blank names are left out. */
export function payeeList(team: Payee[]): Payee[] {
  const listed = team.filter((p) => p.name.trim() && nameKey(p.name) !== "none" && !(p.roles.length > 0 && p.roles.every((r) => STAFF_ROLES.has(r))));
  return [...listed].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
}

export type PayeeMatch = { ok: true; payee: Payee } | { ok: false; reason: "none" | "many" | "gone" };

/**
 * Who a card is for: its Titan Team id when it has one (a row since removed is `gone`), else exactly one Titan Team Name
 * equal to its name (case and spacing aside), else exactly one Old Card Name (the old name).
 */
export function findPayee(team: Payee[], card: { memberId?: string | null; contractor: string }): PayeeMatch {
  if (card.memberId) {
    const hit = team.find((p) => p.id === card.memberId);
    return hit ? { ok: true, payee: hit } : { ok: false, reason: "gone" };
  }
  const key = nameKey(card.contractor);
  if (!key) return { ok: false, reason: "none" };
  for (const field of ["name", "oldName"] as const) {
    const hits = team.filter((p) => nameKey(p[field]) === key);
    if (hits.length === 1) return { ok: true, payee: hits[0] };
    if (hits.length > 1) return { ok: false, reason: "many" };
  }
  return { ok: false, reason: "none" };
}

/** Why a card's contractor can't be used, in words for the Payouts tab and Mark final; null when it can. */
export function payeeProblem(m: PayeeMatch, contractor: string): string | null {
  if (m.ok) return null;
  const name = contractor.trim();
  if (m.reason === "gone") return `${name || "This contractor"} isn't in Notion Titan Team any more. Pick who this card is for.`;
  if (m.reason === "many") return `More than one person in Notion Titan Team is called "${name}". Pick the right one from the list.`;
  return name ? `"${name}" isn't a Titan Team name. Pick who this card is for from the list.` : "Pick who this card is for.";
}

/**
 * The Rate Card's contractors that aren't spelled as a Titan Team Name, so the Airtable choice can be renamed to match
 * ("All" aside: it is a rate for anyone).
 */
export function unmatchedRateNames(rateNames: string[], team: Payee[]): string[] {
  const names = new Set(team.map((p) => nameKey(p.name)));
  return [...new Set(rateNames.map((n) => n.trim()).filter((n) => n && nameKey(n) !== nameKey(ANY_CONTRACTOR) && !names.has(nameKey(n))))].sort();
}
