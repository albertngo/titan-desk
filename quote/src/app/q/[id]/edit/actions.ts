"use server";

import { quickFormForBrowser, quickOption, type QuickOptionResult } from "@/lib/quotes/quickOption";
import type { CatalogueProduct } from "@/lib/editor/model";
import { productBoxes, productDetails, productFacts, searchProducts } from "@/lib/quotes/load";
import type { ProductDetails } from "@/lib/editor/productInfo";
import type { ProductFacts } from "@/lib/editor/links";
import { logStaffTime } from "@/lib/quotes/staffTime";
import { autosaveVersion, saveAsNewVersion, saveVersion, setDraftBasis, type AutosaveResult, type SaveResult } from "@/lib/quotes/save";

/** Server actions for the editor. Each checks the quoter allowlist inside. Quote pages are dynamic, so nothing needs revalidating. */

export async function saveVersionAction(versionId: string, quote: unknown, base: string): Promise<SaveResult> {
  return saveVersion(String(versionId ?? ""), quote, String(base ?? ""));
}

/** Autosave (2026-11-05): a Draft saved in place while it is edited, then read back for the editor. */
export async function autosaveVersionAction(versionId: string, quote: unknown, base: string): Promise<AutosaveResult> {
  return autosaveVersion(String(versionId ?? ""), quote, String(base ?? ""));
}

export async function saveAsNewVersionAction(versionId: string, quote: unknown, basis: string): Promise<SaveResult> {
  return saveAsNewVersion(String(versionId ?? ""), quote, String(basis ?? ""));
}

/** A Draft switched between Preliminary and Measured before it goes out (2026-11-07). */
export async function setDraftBasisAction(versionId: string, basis: string) {
  return setDraftBasis(String(versionId ?? ""), String(basis ?? ""));
}

/** "+ From quick form" (2026-10-31): the form's choices, opened on demand so the editor never waits for them. */
export async function quickFormAction() {
  return quickFormForBrowser();
}

/** One option priced from the quick form, for the editor to add to its unsaved changes. Writes nothing. */
export async function quickOptionAction(work: unknown, taken: unknown): Promise<QuickOptionResult> {
  return quickOption(work, taken);
}

/**
 * The Materials picker's catalogue search (2026-11-17): active products whose SKU, name, collection or brand holds every
 * word typed, an exact SKU first. Quoters only (checked inside). Cost comes too, as it does for every Rate Card line the
 * editor already shows; the Customer view hides it.
 */
export async function searchCatalogueAction(query: string): Promise<CatalogueProduct[]> {
  return (await searchProducts(String(query ?? "").slice(0, 80))).map(({ recordId, sku, name, rate, cost, boxSf }) => ({ recordId, sku, name, rate, cost, boxSf: boxSf ?? null }));
}

/** Box sizes of the catalogue products on the editor's lines (2026-11-17), for the whole-boxes button. Quoters only. */
/** The catalogue facts of the products on the editor's lines (2026-11-30): box size, category, width, install profile. */
export async function productFactsAction(recordIds: unknown): Promise<Record<string, ProductFacts>> {
  return productFacts(Array.isArray(recordIds) ? recordIds.filter((x): x is string => typeof x === "string") : []);
}

/** One flooring's catalogue details, for the (i) on its Materials line (2026-12-19). Quoters only. */
export async function productDetailsAction(recordId: unknown): Promise<ProductDetails | null> {
  return typeof recordId === "string" ? productDetails(recordId) : null;
}

export async function productBoxesAction(recordIds: unknown): Promise<Record<string, number>> {
  return productBoxes(Array.isArray(recordIds) ? recordIds.filter((x): x is string => typeof x === "string") : []);
}

/** Staff time (2026-11-28): the active seconds the editor counted on this version, stored for Albert, shown nowhere. */
export async function logStaffTimeAction(versionId: string, seconds: number): Promise<{ ok: boolean }> {
  return logStaffTime(String(versionId ?? ""), seconds);
}
