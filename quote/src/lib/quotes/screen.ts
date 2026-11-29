/**
 * One screen for a quote (Albert, 2026-11-29: "do I need the quote page. can we not fold that into an edit page as
 * well"; vault `05_decisions/2026-11-29-quote-one-screen`). `/q/<id>` opens the editor for every version that can be
 * edited; the read-only page is left for the locked ones until step 2. Pure, so the choice is tested on its own.
 */

/** What the choice needs from a version: its status, its Change No, and whether an acceptance stands on it. */
export type ScreenVersion = { status: string | null; changeNo?: number | null; acceptance?: { cancelled?: unknown } | null };

/**
 * Locked: the accepted quote (it changes only through Make a change, 2026-10-30), or a change that has gone out
 * (2026-10-31: the newest change is where edits go). The same rule the quote page used to hide its Edit button.
 */
export function isLocked(v: ScreenVersion): boolean {
  const agreed = Boolean(v.acceptance && !v.acceptance.cancelled);
  return agreed || Boolean(v.changeNo && v.status !== "Draft");
}

/** The editor for an editable version; the read-only page for a locked one (step 1). */
export function screenFor(v: ScreenVersion): "editor" | "view" {
  return isLocked(v) ? "view" : "editor";
}

/**
 * One working quote (2026-10-30): an ordinary version that has gone out opens the draft already being worked on, if
 * there is one. A Draft, a change, or an accepted quote never does.
 */
export function looksForWorkingDraft(v: ScreenVersion): boolean {
  return v.status !== "Draft" && !v.changeNo && !(v.acceptance && !v.acceptance.cancelled);
}

/** The query words `/q/<id>` understands; anything else is dropped when forwarding. */
const KEPT = ["opt", "swap", "copy", "all"] as const;

/**
 * `/q/<id>` with the query kept: the old `/q/<id>/edit` links (Follow up, Make a change, Put on contract, the site
 * sheets, +C/O) and the working-draft forward land on the same option, swap or copy they asked for.
 */
export function quoteHref(id: string, query: Record<string, string | string[] | undefined> = {}): string {
  const p = new URLSearchParams();
  for (const k of KEPT) {
    const v = query[k];
    const one = Array.isArray(v) ? v[0] : v;
    if (typeof one === "string" && one !== "") p.set(k, one);
  }
  const s = p.toString();
  return `/q/${id}${s ? `?${s}` : ""}`;
}
