import "server-only";
import { fresh, noCopyReason } from "@/lib/staff/backup";
import { keepPage, keepRoles, pageCopy, rolesCopy } from "@/lib/staff/backupStore";
import { blocksToText, lookup, pageKeyFor, parsePlaybookPages, parseRoles, teamMemberOf, type PageKey, type Role, type RolePage, type StaffEntry, type StaffLookup, type TeamMember } from "@/lib/staff/playbook";

/**
 * The staff playbook and Staff Roles, read live from Notion for the Claude connector (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-staff-duet-admin-control`). The only file that reads QUOTE_NOTION_STAFF_TOKEN: a Notion
 * internal integration with read content only, shared with the admin-only Staff Playbook page (its role pages) and the
 * Staff Roles database alone, and since 2026-12-12 Titan Team (vault `05_decisions/2026-12-12-staff-roles-link-titan-team`),
 * set on the staff deployment only. Three kinds of request, all reads: a query of Staff Roles (QUOTE_STAFF_ROLES_DS),
 * the block children of the playbook page (QUOTE_STAFF_PLAYBOOK_PAGES: the single `all` page for everyone since 2026-12-22,
 * else the role's own page), and the one Titan Team page a Staff
 * Roles row links to (Team Member). Never a write to Notion. Answers are kept 30 seconds, so a change in Notion reaches every staff login within half a minute.
 *
 * The backup copy (Albert, 2026-12-23: "Keep a backup copy"): each good read of Staff Roles or the playbook page is kept
 * in Airtable (`src/lib/staff/backupStore.ts`). When Notion can't be read, a copy under seven days old answers instead,
 * marked with its date (`backupAt`); an older or missing copy leaves the list unreadable and writes stop, as before.
 */

const API = "https://api.notion.com/v1";
const VERSION = "2025-09-03";
const TTL_MS = 30_000;

const token = () => process.env.QUOTE_NOTION_STAFF_TOKEN?.trim() || null;
const rolesSource = () => (process.env.QUOTE_STAFF_ROLES_DS ?? "").trim().replace(/-/g, "");

/** Is the staff list set up on this deployment? Off means the connector behaves as it did before (2i). */
export const staffListOn = () => token() !== null && /^[0-9a-f]{32}$/i.test(rolesSource());

let rolesCache: { at: number; entries: StaffEntry[]; backupAt?: Date } | null = null;
const pageCache = new Map<PageKey, { at: number; text: string; backupAt: Date | null }>();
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

/** Staff Roles from Notion, or from the saved copy when Notion can't be read. Throws when neither can answer. */
async function allRoles(): Promise<{ entries: StaffEntry[]; backupAt?: Date }> {
  if (rolesCache && Date.now() - rolesCache.at < TTL_MS) return rolesCache;
  let entries: StaffEntry[];
  try {
    entries = await rolesFromNotion();
  } catch (e) {
    const notion = e instanceof Error ? e.message : "error";
    let copy: Awaited<ReturnType<typeof rolesCopy>> = null;
    try {
      copy = await rolesCopy();
    } catch (c) {
      throw new Error(`${notion}; the saved copy couldn't be read either (${c instanceof Error ? c.message.slice(0, 80) : "error"})`);
    }
    if (!copy || !fresh(copy.at, new Date())) throw new Error(`${notion}; ${noCopyReason(copy?.at ?? null)}`);
    rolesCache = { at: Date.now(), entries: copy.entries, backupAt: copy.at };
    return rolesCache;
  }
  await keepRoles(entries);
  rolesCache = { at: Date.now(), entries };
  return rolesCache;
}

async function rolesFromNotion(): Promise<StaffEntry[]> {
  const pages: RolePage[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 5; i++) {
    const json = await notionGet(`/data_sources/${rolesSource()}/query`, { body: { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) } });
    pages.push(...((json.results as RolePage[]) ?? []));
    if (!json.has_more || typeof json.next_cursor !== "string") break;
    cursor = json.next_cursor;
  }
  return parseRoles(pages);
}

/** Who this email is on Staff Roles. Never throws: an unreadable list says so, and writes then stop (fails closed). */
export async function staffLookup(email: string): Promise<StaffLookup> {
  if (!staffListOn()) return { kind: "unlisted" };
  try {
    const { entries, backupAt } = await allRoles();
    const found = lookup(entries, email);
    return backupAt && found.kind !== "unreadable" ? { ...found, backupAt } : found;
  } catch (e) {
    return { kind: "unreadable", message: e instanceof Error ? e.message : "error" };
  }
}

/**
 * The playbook a role reads, as plain text: the single page for everyone (`all`) when set, else that role's own page,
 * or null when there is none. `backupAt` is set when the saved copy answered for Notion. Throws when neither can be read.
 */
export async function playbookFor(role: Role): Promise<{ text: string; backupAt: Date | null } | null> {
  const pages = parsePlaybookPages(process.env.QUOTE_STAFF_PLAYBOOK_PAGES);
  const key = pageKeyFor(pages, role);
  return key ? pageText(key, pages.get(key)!) : null;
}

async function pageText(key: PageKey, id: string): Promise<{ text: string; backupAt: Date | null }> {
  const hit = pageCache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return { text: hit.text, backupAt: hit.backupAt };
  let text: string;
  try {
    text = await pageFromNotion(id);
  } catch (e) {
    const notion = e instanceof Error ? e.message : "error";
    const copy = await pageCopy(key).catch(() => null);
    if (!copy || !fresh(copy.at, new Date())) throw new Error(`${notion}; the playbook: ${noCopyReason(copy?.at ?? null)}`);
    pageCache.set(key, { at: Date.now(), text: copy.text, backupAt: copy.at });
    return { text: copy.text, backupAt: copy.at };
  }
  await keepPage(key, text);
  pageCache.set(key, { at: Date.now(), text, backupAt: null });
  return { text, backupAt: null };
}

async function pageFromNotion(id: string): Promise<string> {
  const blocks: Record<string, unknown>[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 5; i++) {
    const json = await notionGet(`/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ""}`);
    blocks.push(...((json.results as Record<string, unknown>[]) ?? []));
    if (!json.has_more || typeof json.next_cursor !== "string") break;
    cursor = json.next_cursor;
  }
  return blocksToText(blocks);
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
