import "server-only";
import type { LatLon } from "./model";

/**
 * Where a job is, for "your job nearby" on a contractor's QA board (Albert, 2026-12-11: "move it into the app like
 * Project Week"). OpenStreetMap's Nominatim, as the titan-agents skill used without a Google key: free, at most one
 * request a second, a real User-Agent, no key. The only file that looks an address up. An address it can't place stays
 * unplaced and the run says so; nothing is guessed. Results are kept in memory for as long as the function stays warm.
 */

const URL_BASE = "https://nominatim.openstreetmap.org/search";
const UA = "TitanFlooring-QADispatch/1.0 (titanfloors.ca)";
const cache = new Map<string, LatLon | null>();
let last = 0;
let looked = 0;

/** Lookups one run may make, so a run stays inside Vercel's five minutes. */
export const MAX_LOOKUPS = 120;
export const resetLookups = () => {
  looked = 0;
};

export async function geocode(query: string): Promise<LatLon | null> {
  const key = query.toLowerCase().replace(/\s+/g, " ").trim();
  if (cache.has(key)) return cache.get(key) ?? null;
  if (looked >= MAX_LOOKUPS) return null;
  looked++;
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  try {
    const res = await fetch(`${URL_BASE}?${new URLSearchParams({ q: query, format: "json", limit: "1", countrycodes: "ca" })}`, { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { lat?: string; lon?: string }[];
    const hit = json[0] && Number.isFinite(Number(json[0].lat)) && Number.isFinite(Number(json[0].lon)) ? { lat: Number(json[0].lat), lon: Number(json[0].lon) } : null;
    cache.set(key, hit);
    return hit;
  } catch {
    return null;
  }
}
