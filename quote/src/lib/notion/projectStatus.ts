import "server-only";
import { memberOf, PROJECT, text } from "@/lib/projectWeek/rows";
import { ACCEPTANCE, ppOf } from "@/lib/projects/early";
import { pmFor, projectRow, type ProjectStatus } from "@/lib/projects/status";
import { DS, normalId, notionPayout, payoutNotionOn, queryAll, type NotionPage } from "./payoutApi";

/**
 * Won and finished projects on All quotes (Albert, 2026-11-27): the Titan Projects rows the list shows, read through
 * the Project Week integration (2f'), which is already shared with Titan Projects, Titan Team and QA Work Orders. Reads
 * only: queries of Titan Projects (made on or after `since`, so the read stays small) and Titan Team (for each project's
 * PM, cc'd on a payment request), and one project page read by id, for a payment request's PM and (2026-11-29) a won
 * quote's site when it opens. Reached only from src/lib/quotes/projects.ts, src/lib/quotes/paymentRequest.ts and
 * src/lib/quotes/refresh.ts.
 */

export const projectStatusOn = payoutNotionOn;

const team = async () => (await queryAll(DS.titanTeam, undefined, 500)).map((r) => memberOf(r));

export async function projectRowsSince(since: string): Promise<Map<string, Omit<ProjectStatus, "payments">>> {
  const [pages, members] = await Promise.all([queryAll(DS.titanProjects, { timestamp: "created_time", created_time: { on_or_after: since } }, 2000), team().catch(() => [])]);
  return new Map(pages.filter((p) => !p.archived && !p.in_trash).map((p) => {
    const r = projectRow(p);
    return [r.id, { ...r.status, pm: pmFor(r.pmIds, members) }] as const;
  }));
}

/**
 * One project's PM and the status of each of its QA work orders (2026-12-01), read the moment a final request is sent:
 * the final follows an open work order (`finalAsk()` in src/lib/projects/request.ts). Null when the page can't be read.
 */
export async function projectFacts(projectUrl: string | null | undefined): Promise<{ pm: { name: string; email: string } | null; workOrders: string[] } | null> {
  const page = await projectPage(projectUrl);
  if (!page) return null;
  const r = projectRow(page);
  return { pm: pmFor(r.pmIds, await team()), workOrders: r.status.workOrders };
}

/**
 * A won job's site on its Notion project (Albert, 2026-11-29): Street Address and City, read when its quote opens
 * (rule: `wonSiteRefresh()` in src/lib/link/refresh.ts). Null when the page can't be found or is in the trash.
 * Since 2026-12-30 also its PP number and whether it still waits for its quote's acceptance (src/lib/projects/early.ts).
 */
export async function projectSite(projectUrl: string | null | undefined): Promise<{ address: string | null; city: string | null; projectNumber: string | null; waiting: boolean } | null> {
  const page = await projectPage(projectUrl);
  if (!page || page.archived || page.in_trash) return null;
  const p = page.properties ?? {};
  return { address: text(p[PROJECT.street]), city: text(p[PROJECT.city]), projectNumber: ppOf(p), waiting: text(p[ACCEPTANCE.field]) === ACCEPTANCE.waiting };
}

/** One Titan Projects page, read by the id in its link. */
async function projectPage(projectUrl: string | null | undefined): Promise<NotionPage | null> {
  const id = normalId(projectUrl);
  return id ? ((await notionPayout("GET", `/pages/${id}`)) as NotionPage) : null;
}
