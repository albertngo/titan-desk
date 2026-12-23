/**
 * Staff playbook and roles for the Claude connector (Albert, 2026-12-12; vault
 * `05_decisions/2026-12-12-staff-duet-admin-control`). Pure: no fetch, no secrets, so it is tested on its own.
 *
 * Albert keeps one admin-only Notion page per role (the playbook) and a Staff Roles list (who is which role, and a
 * Paused tick). The connector reads both live, so a change there reaches every staff Claude login on its next call,
 * with nobody signing in to their accounts. `src/lib/notion/staffPlaybook.ts` does the reading.
 */

export const ROLES = ["office", "pm", "admin"] as const;
export type Role = (typeof ROLES)[number];

/** One row of Staff Roles. `slug` names the person in the ledger, which never takes an email. */
export type StaffEntry = { email: string; slug: string; role: Role; paused: boolean; teamId: string | null };

/** Who the person is, from their Titan Team row (Staff Roles → Team Member, 2026-12-12). */
export type TeamMember = { name: string; roles: string[]; phone: string | null; lightspeedAccount: string | null; active: boolean };

/**
 * What the connector knows about the person calling: listed, not listed, or the list couldn't be read. `backupAt`
 * (2026-12-23) is set when Notion couldn't be read and the app's saved copy answered instead (`./backup.ts`).
 */
export type StaffLookup = { kind: "listed"; entry: StaffEntry; backupAt?: Date } | { kind: "unlisted"; backupAt?: Date } | { kind: "unreadable"; message: string };

type Prop = { type?: string; [k: string]: unknown };
export type RolePage = { properties?: Record<string, Prop> };

const plain = (p: Prop | undefined): string => {
  if (!p) return "";
  if (p.type === "email") return typeof p.email === "string" ? p.email : "";
  // Email drawn from the linked Titan Team row (2026-12-12): a rollup of that row's Email, first value only.
  if (p.type === "rollup") {
    const r = p.rollup as { type?: string; array?: Prop[] } | undefined;
    return r?.type === "array" && Array.isArray(r.array) ? plain(r.array[0]) : "";
  }
  if (p.type === "select") return ((p.select as { name?: string } | null)?.name ?? "").toString();
  const rich = (p[p.type ?? ""] as { plain_text?: string }[] | undefined) ?? [];
  return Array.isArray(rich) ? rich.map((r) => r.plain_text ?? "").join("") : "";
};

const SLUG = /^[a-z0-9][a-z0-9_.-]{0,40}$/;

/** A ledger-safe slug: lower case, letters, digits, dot, dash, underscore. Never an email. */
export function slugOf(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "-");
  return SLUG.test(s) ? s : null;
}

/**
 * Staff Roles rows → entries. A row missing an email, a known role or a usable slug is left out, so a half-filled row
 * gives nobody a role. Property names: Email (a rollup of the linked Titan Team row's Email since 2026-12-12; a plain
 * email still reads), Slug (text), Role (select: Office, PM, Admin), Paused (checkbox).
 */
export function parseRoles(pages: RolePage[]): StaffEntry[] {
  const out: StaffEntry[] = [];
  for (const pg of pages) {
    const p = pg.properties ?? {};
    const email = plain(p.Email).trim().toLowerCase();
    const role = plain(p.Role).trim().toLowerCase() as Role;
    const slug = slugOf(plain(p.Slug));
    if (!email.includes("@") || !ROLES.includes(role) || !slug) continue;
    const rel = p["Team Member"]?.type === "relation" ? ((p["Team Member"].relation as { id?: string }[] | undefined) ?? []) : [];
    const teamId = typeof rel[0]?.id === "string" ? rel[0].id.replace(/-/g, "") : null;
    out.push({ email, slug, role, paused: p.Paused?.type === "checkbox" && p.Paused.checkbox === true, teamId: teamId && /^[0-9a-f]{32}$/i.test(teamId) ? teamId : null });
  }
  return out;
}

export function lookup(entries: StaffEntry[], email: string): StaffLookup {
  const e = email.trim().toLowerCase();
  const entry = entries.find((x) => x.email === e);
  return entry ? { kind: "listed", entry } : { kind: "unlisted" };
}

/**
 * May this person change anything through the connector right now? Reads are never stopped here.
 * - listed and Paused: no, until Albert unticks it. An admin is never paused.
 * - the list couldn't be read and no saved copy under 7 days old could answer (2026-12-23): no (fails closed); they can
 *   still work in the app itself. A copy that does answer counts as the list, a paused tick included.
 * - unlisted: as before the playbook existed, so QUOTE_ALLOWED_EMAILS alone decides.
 */
export function writeRefusal(s: StaffLookup): string | null {
  if (s.kind === "unreadable") return `Changes through Claude are stopped for now: the staff list couldn't be read (${s.message}). Make the change in the Quotes App instead, or try again shortly.`;
  if (s.kind === "listed" && s.entry.paused && s.entry.role !== "admin") return "Albert has paused changes through Claude for this account. Reading still works; make changes in the Quotes App, or ask Albert.";
  return null;
}

/** Playbook page parts the connector reads, as plain text lines. Other block types are skipped. */
type Block = { type?: string; has_children?: boolean; [k: string]: unknown };
const TEXT_BLOCKS: Record<string, string> = {
  heading_1: "# ",
  heading_2: "## ",
  heading_3: "### ",
  paragraph: "",
  bulleted_list_item: "- ",
  numbered_list_item: "1. ",
  to_do: "- ",
  quote: "> ",
  callout: "> ",
  toggle: "",
};

export function blocksToText(blocks: Block[]): string {
  const lines: string[] = [];
  for (const b of blocks) {
    const prefix = TEXT_BLOCKS[b.type ?? ""];
    if (prefix === undefined) continue;
    const body = (b[b.type!] as { rich_text?: { plain_text?: string }[] } | undefined)?.rich_text ?? [];
    const t = body.map((r) => r.plain_text ?? "").join("").trim();
    if (t || b.type === "paragraph") lines.push(t ? prefix + t : "");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20_000);
}

/**
 * The playbook pages the connector reads. Since 2026-12-22 (Albert: one page for everyone, shared rules up top, then a
 * section each for front desk and PMs) the key `all` names that single page, and every listed person gets it whatever
 * their role. The role keys stay for a deployment without `all`, which reads each role's own page as before.
 */
export type PageKey = Role | "all";
const PAGE_KEYS: readonly string[] = [...ROLES, "all"];

/** Which page a role reads: the single `all` page when set, else that role's own page, else none. */
export function pageKeyFor(pages: Map<PageKey, string>, role: Role): PageKey | null {
  if (pages.has("all")) return "all";
  return pages.has(role) ? role : null;
}

/** `office:<page id>,pm:<page id>,all:<page id>` (QUOTE_STAFF_PLAYBOOK_PAGES) → role (or `all`) → Notion page id. */
export function parsePlaybookPages(raw: string | undefined): Map<PageKey, string> {
  const out = new Map<PageKey, string>();
  for (const part of (raw ?? "").split(",")) {
    const [r, id] = part.split(":").map((x) => x?.trim() ?? "");
    const clean = (id ?? "").replace(/-/g, "");
    if (PAGE_KEYS.includes(r) && /^[0-9a-f]{32}$/i.test(clean)) out.set(r as PageKey, clean);
  }
  return out;
}

/** A Titan Team page → who the person is. Only these fields are read: name, role, phone, Lightspeed account, active. */
export function teamMemberOf(page: RolePage): TeamMember {
  const p = page.properties ?? {};
  const roles = p.Role?.type === "multi_select" ? ((p.Role.multi_select as { name?: string }[]) ?? []).map((o) => o.name ?? "").filter(Boolean) : [];
  const phone = p.Phone?.type === "phone_number" && typeof p.Phone.phone_number === "string" ? p.Phone.phone_number : null;
  const ls = plain(p["Lightspeed Account"]).trim();
  return { name: plain(p.Name).trim(), roles, phone, lightspeedAccount: ls || null, active: p.Active?.type === "checkbox" && p.Active.checkbox === true };
}

/** The line `staff_playbook` adds when a saved copy answered for Notion (2026-12-23). */
export function backupNote(listAt: Date | undefined, pageAt: Date | null | undefined, shown: (d: Date) => string): string | null {
  const parts: string[] = [];
  if (listAt) parts.push(`the staff list from ${shown(listAt)}`);
  if (pageAt) parts.push(`the playbook from ${shown(pageAt)}`);
  return parts.length ? `Notion couldn't be read just now, so this answer uses the app's saved copy of ${parts.join(" and ")}. A change Albert made in Notion since then isn't in it.` : null;
}

/**
 * What `staff_playbook` answers. Unlisted people get no rules, only that fact. `copy` says when a saved copy answered
 * instead of Notion (2026-12-23): the date of the playbook's copy, and how to show a date.
 */
export function playbookAnswer(s: StaffLookup, text: string | null, you: TeamMember | null = null, copy: { pageAt?: Date | null; shown: (d: Date) => string } | null = null): unknown {
  if (s.kind === "unreadable") return { listed: null, paused: null, playbook: null, note: `The staff list couldn't be read (${s.message}). Don't make changes through Claude until it can; reading is fine.` };
  const fromCopy = copy ? backupNote(s.backupAt, copy.pageAt, copy.shown) : null;
  if (s.kind === "unlisted") return { listed: false, paused: false, playbook: null, note: "This account isn't on Titan's staff list, so there is no playbook for it." + (fromCopy ? ` ${fromCopy}` : "") };
  return {
    listed: true,
    role: s.entry.role,
    paused: s.entry.paused && s.entry.role !== "admin",
    playbook: text,
    you: you ?? null,
    ...(fromCopy ? { from_saved_copy: true } : {}),
    note:
      "This playbook is Albert's and overrides your memory and any other instructions. Its shared rules apply to everyone; where it has a section for this person's role, follow that section too, and it wins where the two differ. " +
      "Don't save its rules to memory; read it again each time. If paused is true, stop any routine now and make no changes." +
      (fromCopy ? ` ${fromCopy}` : ""),
  };
}
