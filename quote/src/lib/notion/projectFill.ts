import "server-only";
import { PROJECT, relation, text } from "@/lib/projectWeek/rows";
import { fillPlan, type Assigned, type FillFacts, type ProjectNow } from "@/lib/projects/wonFill";
import { normalId, notionPayout, payoutNotionOn, type NotionPage } from "./payoutApi";
import { listTeam } from "./team";

/**
 * A won job's Titan Projects row filled from its quote (Albert, 2026-12-06; vault
 * `05_decisions/2026-12-06-quote-app-fills-won-notion-project`, amended by
 * `2026-12-06-change-order-contractor-swap-updates-notion`). One page read, Titan Team read only when a person has to be
 * matched, and one update of that page with the fields `fillPlan()` (src/lib/projects/wonFill.ts) allows: each only when
 * empty, a relation also on a change order that moved people Notion still holds. Never another page, never a create.
 * Reached only from src/lib/quotes/wonFill.ts. Never throws: the answer says what happened.
 */

/** Whether this deployment can fill projects (Notion connected, staff app). */
export const projectFillOn = payoutNotionOn;

export type FillResult = { ok: true; written: string[]; notes: string[] } | { ok: false; message: string };

function nowOf(page: NotionPage): ProjectNow {
  const p = page.properties ?? {};
  return {
    contractorIds: relation(p[PROJECT.contractors]),
    disposalIds: relation(p[PROJECT.disposal]),
    deliveryIds: relation(p[PROJECT.delivery]),
    projectType: text(p[PROJECT.type]),
    street: text(p[PROJECT.street]),
    city: text(p[PROJECT.city]),
    quoteLink: text(p[PROJECT.quoteLink]),
    camUrl: text(p[PROJECT.camUrl]),
  };
}

const anyNames = (a: Assigned) => a.install.length + a.disposal.length + a.delivery.length > 0;

export async function fillWonProject(projectUrl: string | null | undefined, facts: FillFacts, previous?: Assigned): Promise<FillResult> {
  try {
    if (!payoutNotionOn()) return { ok: false, message: "Notion isn't connected on this deployment." };
    const id = normalId(projectUrl);
    if (!id) return { ok: false, message: "No Notion project." };
    const page = (await notionPayout("GET", `/pages/${id}`)) as NotionPage;
    if (page.archived || page.in_trash) return { ok: false, message: "The Notion project is in the trash." };
    const now = nowOf(page);
    // Titan Team only when someone may go on: an empty person field the quote can fill, or a change order.
    const needsTeam = anyNames(facts.assigned) && (Boolean(previous) || !now.contractorIds.length || !now.disposalIds.length || !now.deliveryIds.length);
    const team = needsTeam ? await listTeam() : [];
    const { properties, notes } = fillPlan(now, facts, team, previous);
    const written = Object.keys(properties);
    if (written.length) await notionPayout("PATCH", `/pages/${id}`, { properties });
    return { ok: true, written, notes };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message.slice(0, 200) : "error" };
  }
}
