import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { projectIdOf } from "@/lib/companycam/photos";

/**
 * Job photos for installers (Albert, 2026-11-25: "can the quote app host the photos and share it all with its own
 * link"; vault `05_decisions/2026-11-25-installer-photo-gallery`). A gallery link is `/g/<project id>-<signature>` on
 * the customer deployment: the CompanyCam project id and an HMAC of it keyed by QUOTE_GALLERY_KEY, which both
 * deployments hold. The staff app signs (the Project Week run); the customer deployment checks. Nothing is stored, so
 * a link works until the key changes, and changing the key turns every link off at once.
 */

const LENGTH = 32;
/** Pinned photos, read first (Albert, 2026-12-10; vault `05_decisions/2026-12-10-pinned-photos-first-in-gallery`). */
export const MAX_PINS = 50;
const ID = /^\d{1,15}$/;
/** `<project>-<sig>`, or with pins `<project>~<photo>.<photo>-<sig>`: the pins are signed with the project. */
export const GALLERY_TOKEN = /^(\d{1,15})(?:~(\d{1,15}(?:\.\d{1,15}){0,49}))?-([0-9a-f]{32})$/;

export type GalleryRef = { projectId: string; pins: string[] };

const key = () => process.env.QUOTE_GALLERY_KEY?.trim() || null;
/** With no pins this signs exactly what links made before 2026-12-10 carry, so they keep working. */
const sign = (k: string, projectId: string, pins: string[]) =>
  createHmac("sha256", k)
    .update(pins.length ? `gallery:${projectId}:${pins.join(".")}` : `gallery:${projectId}`)
    .digest("hex")
    .slice(0, LENGTH);

/** Pin ids in one order, each once, digits only, at most MAX_PINS. */
const tidyPins = (pins: readonly string[]): string[] => [...new Set(pins.filter((p) => ID.test(p)))].sort().slice(0, MAX_PINS);

export function galleryToken(projectId: string, pins: readonly string[] = []): string | null {
  const k = key();
  if (!k || !ID.test(projectId)) return null;
  const p = tidyPins(pins);
  return `${projectId}${p.length ? `~${p.join(".")}` : ""}-${sign(k, projectId, p)}`;
}

/** The project and pinned photos a token names, or null when it isn't one this key signed. */
export function galleryRef(token: string): GalleryRef | null {
  const m = GALLERY_TOKEN.exec(token);
  const k = key();
  if (!m || !k) return null;
  const pins = m[2] ? m[2].split(".") : [];
  const a = Buffer.from(m[3]);
  const b = Buffer.from(sign(k, m[1], pins));
  return a.length === b.length && timingSafeEqual(a, b) ? { projectId: m[1], pins } : null;
}

/** The CompanyCam project id a token names, or null when it isn't one this key signed. */
export const galleryProjectId = (token: string): string | null => galleryRef(token)?.projectId ?? null;

/**
 * The gallery link for a job's CompanyCam project, or null when the key, the customer address or the project is
 * missing. `pins`: the photos this installer reads first (2026-12-10).
 */
export function galleryLink(companyCamUrl: string | null, pins: readonly string[] = []): string | null {
  const id = projectIdOf(companyCamUrl);
  const base = process.env.QUOTE_CUSTOMER_URL?.trim().replace(/\/+$/, "");
  const token = id ? galleryToken(id, pins) : null;
  return token && base && /^https:\/\//.test(base) ? `${base}/g/${token}` : null;
}
