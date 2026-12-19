/**
 * A flooring's details behind an (i) on its Materials line (Albert, 2026-12-19: "are we able to hover/click over an i in
 * the materials flooring section, to see MORE details for the floor?"). What the Master Flooring Catalogue says about the
 * product, read when the (i) is first opened. Pure: the shape and the rows shown. Read in `productDetails()` (load.ts).
 *
 * Staff only. No cost or price here: the line already shows those. An empty field is left out, and a catalogue checkbox
 * that isn't ticked is left out too, since unticked means nobody recorded it, not "no".
 */
export type ProductDetails = {
  recordId: string;
  sku: string | null;
  name: string | null;
  brand: string | null;
  collection: string | null;
  category: string | null;
  materialType: string | null;
  species: string | null;
  colour: string | null;
  grade: string | null;
  widthIn: number | null;
  length: string | null;
  thicknessMm: number | null;
  wearLayerMil: number | null;
  veneerMm: number | null;
  acRating: string | null;
  finish: string | null;
  profile: string | null;
  installMethod: string | null;
  underpad: string | null;
  waterproof: boolean;
  radiantHeat: boolean;
  petFriendly: boolean;
  warrantyRes: number | null;
  warrantyCom: number | null;
  boxSf: number | null;
  piecesPerBox: number | null;
  stock: string | null;
  notes: string | null;
  swatch: string | null;
  /** The supplier's product page and price list (2026-12-19: "a link to the company page… pdf… price list"); https only. */
  supplierPage: string | null;
  priceList: string | null;
  /** The price list's Effective Date, YYYY-MM-DD (Albert, 2026-12-19: "Price list Effective Date is good to have on there"). */
  priceDate: string | null;
  active: boolean;
};

const n = (v: number) => String(Math.round(v * 100) / 100);

/** Width × length × thickness, the parts the catalogue has. */
export function sizeOf(d: ProductDetails): string | null {
  const parts = [d.widthIn !== null ? `${n(d.widthIn)}"` : null, d.length, d.thicknessMm !== null ? `${n(d.thicknessMm)} mm` : null].filter(Boolean);
  return parts.length ? parts.join(" × ") : null;
}

/** The labelled rows, in reading order; empty ones left out. */
export function infoRows(d: ProductDetails): { label: string; value: string }[] {
  const warranty = [d.warrantyRes !== null ? `${n(d.warrantyRes)} yr residential` : null, d.warrantyCom !== null ? `${n(d.warrantyCom)} yr commercial` : null].filter(Boolean).join(", ");
  const box = [d.boxSf !== null ? `${n(d.boxSf)} sf` : null, d.piecesPerBox !== null ? `${n(d.piecesPerBox)} pcs` : null].filter(Boolean).join(", ");
  const rows: [string, string | null][] = [
    ["Type", [d.category, d.materialType].filter((x, i, a) => x && a.indexOf(x) === i).join(", ") || null],
    ["Species", d.species],
    ["Colour", d.colour],
    ["Grade", d.grade],
    ["Size", sizeOf(d)],
    ["Wear layer", d.wearLayerMil !== null ? `${n(d.wearLayerMil)} mil` : null],
    ["Veneer", d.veneerMm !== null ? `${n(d.veneerMm)} mm` : null],
    ["AC rating", d.acRating],
    ["Finish", d.finish],
    ["Profile", d.profile],
    ["Install", d.installMethod],
    ["Underpad", d.underpad],
    ["Warranty", warranty || null],
    ["Box", box || null],
    ["Stock", d.stock],
  ];
  return rows.filter((r): r is [string, string] => Boolean(r[1])).map(([label, value]) => ({ label, value }));
}

/** The ticked catalogue checkboxes, as short tags. */
export function infoFlags(d: ProductDetails): string[] {
  return [d.waterproof && "Waterproof", d.radiantHeat && "Radiant heat OK", d.petFriendly && "Pet friendly"].filter((x): x is string => Boolean(x));
}

/** The heading: brand and collection over the product's name. */
export function infoTitle(d: ProductDetails): { line: string | null; name: string } {
  const line = [d.brand, d.collection].filter((x, i, a) => x && a.indexOf(x) === i).join(" · ") || null;
  return { line, name: d.name ?? d.sku ?? "This flooring" };
}

/**
 * The product's page on the desk (titan-desk `web/`, `/p/<sku>`): photos, prices, and Ask Bert about it (Albert,
 * 2026-12-19: "also link to the askbert page or website in the future"). Its address is `NEXT_PUBLIC_DESK_URL`, or the
 * desk's own Vercel address. No SKU, no link. The public website gets its own link when it has product pages.
 */
export const DESK_URL = (process.env.NEXT_PUBLIC_DESK_URL || "https://titan-desk-vc.vercel.app").replace(/\/+$/, "");
export function deskProductUrl(sku: string | null, base = DESK_URL): string | null {
  return sku ? `${base}/p/${encodeURIComponent(sku)}` : null;
}

/** A link typed into the catalogue, kept only when it is a plain https address. */
export function safeLink(v: string | null): string | null {
  const t = v?.trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The host of a link, for its label ("vidarflooring.com"). */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** An Airtable date ("2026-11-03") as "Nov 3, 2026", read as written (no time zone); anything else, nothing. */
export function dateLabel(v: string | null): string | null {
  const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const mo = Number(m[2]);
  return mo >= 1 && mo <= 12 ? `${MONTHS[mo - 1]} ${Number(m[3])}, ${m[1]}` : null;
}
