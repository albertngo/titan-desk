/**
 * The last good background reads on All quotes, kept in this browser (Albert, 2026-12-06; vault
 * `05_decisions/2026-12-06-quote-list-device-saved-reads`: "store the previous load in the cache of each person pc …
 * and still loads the new ones in"). The appointments (GHL) and the Notion projects show at once from here, the fresh
 * reads replace them, and a failed read leaves them showing. Older than seven days, a copy is ignored; signing out
 * wipes every copy. The quote list itself is never kept here. Tested in tests/savedReads.test.ts.
 */

export const SAVED_MAX_MS = 7 * 86_400_000;
const PREFIX = "quote-saved:";
/** Raised when what is kept changes shape, so an old copy is ignored rather than misread. */
const VERSION = 1;

export type SavedKey = "appts" | "projects";
export type Saved<T> = { at: number; data: T };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

function browserStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The kept copy, or null when there is none, it is too old, from another version, or storage is off. */
export function loadSaved<T>(key: SavedKey, now = Date.now(), store: Store | null = browserStore()): Saved<T> | null {
  try {
    const raw = store?.getItem(PREFIX + key);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== "object") return null;
    const { at, version, data } = v as { at?: unknown; version?: unknown; data?: unknown };
    if (version !== VERSION || typeof at !== "number" || data === undefined || data === null) return null;
    if (now - at > SAVED_MAX_MS || at > now + 60_000) return null;
    return { at, data: data as T };
  } catch {
    return null;
  }
}

/** Keeps a good read. A full or blocked storage keeps nothing; the app works the same, just without the head start. */
export function keepSaved<T>(key: SavedKey, data: T, now = Date.now(), store: Store | null = browserStore()): void {
  try {
    store?.setItem(PREFIX + key, JSON.stringify({ version: VERSION, at: now, data }));
  } catch {
    // Storage full or blocked.
  }
}

/** Signing out: every kept read goes, whatever its version. */
export function clearSaved(store: Store | null = browserStore()): void {
  try {
    if (!store) return;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    for (const k of keys) store.removeItem(k);
  } catch {
    // Storage blocked: nothing was kept.
  }
}
