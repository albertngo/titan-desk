import "server-only";
import { blocksToText, lookup, parsePlaybookPages, parseRoles, teamMemberOf, type PageKey, type Role, type RolePage, type StaffEntry, type StaffLookup, type TeamMember } from "@/lib/staff/playbook";

/**
 * The staff playbook and Staff Roles, read live from Notion for the Claude connector (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-staff-duet-admin-control`). The only file that reads QUOTE_NOTION_STAFF_TOKEN: a Notion
 * internal integration with read content only, shared with the admin-only Staff Playbook page (its role pages) and the
 * Staff Roles database alone, and since 2026-12-12 Titan Team (vault `05_decisions/2026-12-12-staff-roles-link-titan-team`),
 * set on the staff deployment only. Three kinds of request, all reads: a query of Staff Roles (QUOTE_STAFF_ROLES_DS),
 * the block children of one role's playbook page or of the Titan-wide rules page (QUOTE_STAFF_PLAYBOOK_PAGES, key `all`,
 * 2026-12-22), and the one Titan Team page a Staff
 * Roles row links to (Team Member). Never a write. Answers are kept 30 seconds, so a change in Notion reaches every staff login within half a minute.
 */

const API = "https://api.notion.com/v1";
const VERSION = "2025-09-03";
const TTL_MS = 30_000;

const token = () => process.env.QUOTE_NOTION_STAFF_TOKEN?.trim() || null;
const rolesSource = () => (process.env.QUOTE_STAFF_ROLES_DS ?? "").trim().replace(/-/g, "");

/** Is the staff list set up on this deployment? Off means the connector behaves as it did before (2i). */
export const staffListOn = () => token() !== null && /^[0-9a-f]{32}$/i.test(rolesSource());

let rolesCache: { at: number; entries: StaffEntry[] } | null = null;
const pageCache = new Map<PageKey, { at: number; text: string }>();
const teamCache = new Map<string, { at: number; member: TeamMember }>();

async function notionGet(path: string, init?: { body: object }): Promise<Record<string, unknown>> {
  const t = token();
  if (!t) throw new Error("the staff list isn't set up (QUOTE_NOTION_STAFF_TOKEN)");
  const res = await fetch(`${API}${path}`, {
    method: init ? "POST" : "GET",
    headers: { Authorization: `Bearer ${t}`, "Notion-Version": VERSION, ...(init ? { "Content-Type": "application/json" } : {}) },
    ...(init ? { body: JSON.stringify(init.body) } : {}),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Notion ${res.status}: ${typeof json.message === "string" ? json.message.slice(0, 120) : "unreadable"}`);
  return json;
}

async function allRoles(): Promise<StaffEntry[]> {
  if (rolesCache && Date.now() - rolesCache.at < TTL_MS) return rolesCache.entries;
  const pages: RolePage[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 5; i++) {
    const json = await notionGet(`/data_sources/${rolesSource()}/query`, { body: { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) } });
    pages.push(...((json.results as RolePage[]) ?? []));
    if (!json.has_more || typeof json.next_cursor !== "string") break;
    cursor = json.next_cursor;
  }
  const entries = parseRoles(pages);
  rolesCache = { at: Date.now(), entries };
  return entries;
}

/** Who this email is on Staff Roles. Never throws: an unreadable list says so, and writes then stop (fails closed). */
export async function staffLookup(email: string): Promise<StaffLookup> {
  if (!staffListOn()) return { kind: "unlisted" };
  try {
    return lookup(await allRoles(), email);
  } catch (e) {
    return { kind: "unreadable", message: e instanceof Error ? e.message : "error" };
  }
}

/** One role's playbook as plain text, or null when that role has no page. Throws when Notion can't be read. */
export async function playbookFor(role: Role): Promise<string | null> {
  return pageText(role);
}

/** The Titan-wide rules every staff member gets (key `all`), or null when not set up. Throws when Notion can't be read. */
export async function sharedRules(): Promise<string | null> {
  return pageText("all");
}

async function pageText(key: PageKey): Promise<string | null> {
  const id = parsePlaybookPages(process.env.QUOTE_STAFF_PLAYBOOK_PAGES).get(key);
  if (!id) return null;
  const hit = pageCache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.text;
  const blocks: Record<string, unknown>[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 5; i++) {
    const json = await notionGet(`/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ""}`);
    blocks.push(...((json.results as Record<string, unknown>[]) ?? []));
    if (!json.has_more || typeof json.next_cursor !== "string") break;
    cursor = json.next_cursor;
  }
  const text = blocksToText(blocks);
  pageCache.set(key, { at: Date.now(), text });
  return text;
}

/** The Titan Team row a Staff Roles entry links to: name, role, phone, Lightspeed account. Null when it can't be read. */
export async function teamMemberFor(teamId: string | null): Promise<TeamMember | null> {
  if (!teamId || !/^[0-9a-f]{32}$/i.test(teamId)) return null;
  const hit = teamCache.get(teamId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.member;
  try {
    const member = teamMemberOf((await notionGet(`/pages/${teamId}`)) as RolePage);
    teamCache.set(teamId, { at: Date.now(), member });
    return member;
  } catch {
    return null;
  }
}
