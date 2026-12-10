/**
 * Special Instructions for installers (Albert, 2026-12-09/10; vault `05_decisions/2026-12-10-project-week-special-instructions`
 * and `2026-12-10-special-instructions-panel`). Staff flag what an installer must know while they work the job: a note
 * on a line of the accepted scope, a manual item, or a pinned CompanyCam photo. The Project Week page shows them word
 * for word, grouped Quote / Photos / Manual, in a closed "Special instructions (N)" toggle after Work.
 *
 * Kept on the quote (Quotes → Installer Instructions, JSON written by the app only), so every version shows the same
 * instructions and an accepted version needs no new version to change them. Staff-only: the customer copy never reads
 * this field. Pure, browser-safe; tested in tests/instructions.test.ts.
 *
 * Shared by default (Albert: "Shared, optional target"): a manual item or a photo pin can name one installer on the
 * job, by their Titan Team row id; the others don't see it. A CompanyCam tag `installer` pins a photo for everyone.
 */

import { taggedForInstaller } from "@/lib/companycam/photos";

export const MAX_TEXT = 1000;
export const MAX_ITEMS = 50;

/** One installer, as the panel shows and stores them: their Titan Team row id and Name. */
export type Target = { id: string; name: string };

export type ManualItem = { id: string; text: string; installer: Target | null };
export type PhotoPin = { photoId: string; installer: Target | null };

export type Instructions = {
  v: 1;
  /** A note per accepted-scope line, keyed by `scopeKey()`. */
  lines: Record<string, string>;
  manual: ManualItem[];
  pins: PhotoPin[];
  by: string | null;
  at: string | null;
};

export const emptyInstructions = (): Instructions => ({ v: 1, lines: {}, manual: [], pins: [], by: null, at: null });

/** The field as stored, a string either way. */
export const instructionsRaw = (v: unknown): string => (typeof v === "string" ? v : "");

const text = (v: unknown): string => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, MAX_TEXT) : "");
const hexId = (v: unknown): string | null => {
  const hex = typeof v === "string" ? v.replace(/-/g, "").toLowerCase() : "";
  return /^[0-9a-f]{32}$/.test(hex) ? hex : null;
};
function target(v: unknown): Target | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  const id = hexId(t.id);
  const name = typeof t.name === "string" ? t.name.trim().slice(0, 80) : "";
  return id ? { id, name: name || "Installer" } : null;
}

/**
 * Cleans what the browser sent (or what was stored) into the one shape. Blank notes and items are dropped, text is
 * trimmed and capped, ids that aren't Titan Team ids are dropped (the item then shows to everyone on the job).
 */
export function cleanInstructions(input: unknown): Omit<Instructions, "by" | "at"> {
  const o = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const lines: Record<string, string> = {};
  if (o.lines && typeof o.lines === "object") {
    for (const [k, v] of Object.entries(o.lines as Record<string, unknown>).slice(0, MAX_ITEMS)) {
      const key = typeof k === "string" ? k.slice(0, 300) : "";
      const t = text(v);
      if (key && t) lines[key] = t;
    }
  }
  const manual: ManualItem[] = [];
  const seenIds = new Set<string>();
  for (const [i, m] of (Array.isArray(o.manual) ? o.manual : []).entries()) {
    if (manual.length >= MAX_ITEMS || !m || typeof m !== "object") continue;
    const r = m as Record<string, unknown>;
    const t = text(r.text);
    if (!t) continue;
    let id = typeof r.id === "string" && /^[\w-]{1,40}$/.test(r.id) ? r.id : `m${i + 1}`;
    while (seenIds.has(id)) id = `${id}x`;
    seenIds.add(id);
    manual.push({ id, text: t, installer: target(r.installer) });
  }
  const pins: PhotoPin[] = [];
  const pinned = new Set<string>();
  for (const p of Array.isArray(o.pins) ? o.pins : []) {
    if (pins.length >= MAX_ITEMS || !p || typeof p !== "object") continue;
    const r = p as Record<string, unknown>;
    const photoId = typeof r.photoId === "string" || typeof r.photoId === "number" ? String(r.photoId).trim() : "";
    if (!/^\d{1,20}$/.test(photoId) || pinned.has(photoId)) continue;
    pinned.add(photoId);
    pins.push({ photoId, installer: target(r.installer) });
  }
  return { v: 1, lines, manual, pins };
}

/** The stored field read back; anything the app didn't write reads as empty, never as an error. */
export function parseInstructions(raw: string | null | undefined): Instructions {
  if (!raw || !raw.trim()) return emptyInstructions();
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || o.v !== 1) return emptyInstructions();
    return { ...cleanInstructions(o), by: typeof o.by === "string" ? o.by : null, at: typeof o.at === "string" ? o.at : null };
  } catch {
    return emptyInstructions();
  }
}

export const serializeInstructions = (i: Omit<Instructions, "by" | "at">, by: string, at: string): string => JSON.stringify({ ...i, v: 1, by, at });

/** Whether anything is set at all. */
export const hasInstructions = (i: Pick<Instructions, "lines" | "manual" | "pins">) => Object.keys(i.lines).length > 0 || i.manual.length > 0 || i.pins.length > 0;

/* ---------- the accepted scope's lines ---------- */

/** One line of the accepted scope, as the panel lists it and a note is keyed to it. */
export type ScopeLine = { key: string; section: string; label: string };

/**
 * A line's key: its section and description, and its room or note when there is one, so the key survives the contract's
 * copy being rebuilt and two same-named lines in different rooms stay apart. Lowercased and spaced alike.
 */
export const scopeKey = (section: string, description: string, note: string | null | undefined) =>
  [section, description, note ?? ""].map((s) => s.trim().replace(/\s+/g, " ").toLowerCase()).join("|").slice(0, 300);

/** The shape of a customer copy this reads (send/copy.ts's CustomerCopy), kept loose so the module stays pure. */
type CopyLike = { options: { sections: { name: string; lines: ({ kind: string; description?: string; note?: string | null; optional?: boolean } | { kind: string })[] }[] }[] };

/** The accepted option's lines the customer took (no add-ons left out), the same lines Work is built from. */
export function scopeLines(copy: CopyLike | null | undefined): ScopeLine[] {
  const option = copy?.options[0];
  if (!option) return [];
  const out: ScopeLine[] = [];
  const seen = new Set<string>();
  for (const s of option.sections)
    for (const l of s.lines) {
      if (l.kind !== "item" || !("description" in l) || l.optional || !l.description?.trim()) continue;
      const key = scopeKey(s.name, l.description, l.note);
      if (seen.has(key)) continue;
      seen.add(key);
      const note = l.note?.trim();
      out.push({ key, section: s.name, label: note ? `${l.description.trim()} (${note})` : l.description.trim() });
    }
  return out;
}

/* ---------- what one installer sees ---------- */

/** A CompanyCam photo as this needs it (companycam/photos.ts's CamPhoto). */
export type PhotoLike = { id: string; description: string | null; tags: string[] };

/** A photo tagged `installer` in CompanyCam: read first by everyone on the job. One test, shared with the gallery. */
export { taggedForInstaller };

export type JobInstructions = {
  quote: { label: string; text: string }[];
  /** Every photo this installer reads first (pinned for them or tagged), in CompanyCam's order. */
  photos: { id: string; description: string | null }[];
  /**
   * The pinned ones only, for the signed gallery link (2026-12-10): the gallery finds tagged photos itself. Only photos
   * still on the project, so a deleted photo never rides in a link.
   */
  pinIds: string[];
  manual: string[];
  /** Line notes + manual items + 1 for the photo pointer line when there are photos (Albert: "One pointer line"). */
  count: number;
};

const forMe = (t: Target | null, memberId: string | null) => !t || (memberId !== null && t.id === memberId.replace(/-/g, "").toLowerCase());

/**
 * One job's Special Instructions as one installer sees them. `memberId` null means everyone's shared items only.
 * A line note whose line is no longer in the accepted scope is still shown, under its stored key's description, so a
 * change to the quote never silently drops an instruction. Photos keep CompanyCam's order; a photo both tagged and
 * pinned shows once.
 */
export function instructionsFor(i: Pick<Instructions, "lines" | "manual" | "pins">, scope: ScopeLine[], photos: PhotoLike[], memberId: string | null): JobInstructions {
  const labels = new Map(scope.map((s) => [s.key, s.label]));
  const order = new Map(scope.map((s, n) => [s.key, n]));
  const quote = Object.entries(i.lines)
    .sort(([a], [b]) => (order.get(a) ?? 1e6) - (order.get(b) ?? 1e6))
    .map(([key, t]) => ({ label: labels.get(key) ?? key.split("|")[1] ?? "Line", text: t }));
  const pinnedForMe = new Set(i.pins.filter((p) => forMe(p.installer, memberId)).map((p) => p.photoId));
  const first = photos.filter((p) => pinnedForMe.has(p.id) || taggedForInstaller(p));
  const shown = first.map((p) => ({ id: p.id, description: p.description?.trim() || null }));
  const pinIds = first.filter((p) => pinnedForMe.has(p.id) && !taggedForInstaller(p)).map((p) => p.id);
  const manual = i.manual.filter((m) => forMe(m.installer, memberId)).map((m) => m.text);
  return { quote, photos: shown, pinIds, manual, count: quote.length + (shown.length ? 1 : 0) + manual.length };
}

/** A stable fingerprint of what an installer sees, for Project Week's "What changed" (not for security). */
export function instructionsSig(j: JobInstructions | null | undefined): string {
  if (!j || !j.count) return "";
  const s = JSON.stringify([j.quote.map((q) => [q.label, q.text]), j.photos.map((p) => [p.id, p.description]), j.manual]);
  let h = 5381;
  for (let n = 0; n < s.length; n++) h = ((h << 5) + h + s.charCodeAt(n)) | 0;
  return (h >>> 0).toString(36);
}
