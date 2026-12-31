import "server-only";
import { text } from "@/lib/projectWeek/rows";
import { ACCEPTANCE, acceptedProperties, newProjectProperties, ppOf, type NewProject } from "@/lib/projects/early";
import { DS, notionPayout, payoutNotionOn, queryAll, type NotionPage } from "./payoutApi";

/**
 * A Titan Projects row made before its quote is accepted (Albert, 2026-12-30; rules: src/lib/projects/early.ts). Looks
 * for the opportunity's project first, by Opportunity ID, exactly as Make 3710214 does when a job is won, so one job
 * never gets two; a project found is linked, not made. Then one create, and one update when the quote is accepted.
 * Reached only from src/lib/quotes/earlyProject.ts.
 */

export const projectCreateOn = payoutNotionOn;

export type ProjectMade = { ok: true; url: string; projectNumber: string | null; made: boolean } | { ok: false; message: string };

export async function findOrMakeProject(p: NewProject): Promise<ProjectMade> {
  const found = (await queryAll(DS.titanProjects, { property: "Opportunity ID", rich_text: { equals: p.opportunityId } }, 5)).filter((r) => !r.archived && !r.in_trash);
  if (found.length > 1) return { ok: false, message: "Notion has more than one project for this GHL opportunity. Keep one there, then try again." };
  const page = found[0] ?? ((await notionPayout("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.titanProjects }, properties: newProjectProperties(p) })) as NotionPage);
  if (!page.url) return { ok: false, message: "Notion gave no link for the project. Try again: a project already made is found and linked, never made twice." };
  // One added by hand gets the mark too; everything else on it stays as it is.
  if (found[0] && !text(page.properties?.[ACCEPTANCE.field])) await notionPayout("PATCH", `/pages/${page.id}`, { properties: { [ACCEPTANCE.field]: { select: { name: ACCEPTANCE.waiting } } } });
  return { ok: true, url: page.url, projectNumber: ppOf(page.properties), made: !found[0] };
}

/** The quote was accepted: the mark, the value and the quote link follow, once, only on a page still marked as waiting. */
export async function markProjectAccepted(pageId: string, a: { total: number | null; quoteLink: string | null }): Promise<void> {
  const page = (await notionPayout("GET", `/pages/${pageId}`)) as NotionPage;
  if (page.archived || page.in_trash || text(page.properties?.[ACCEPTANCE.field]) !== ACCEPTANCE.waiting) return;
  await notionPayout("PATCH", `/pages/${pageId}`, { properties: acceptedProperties(a) });
}
