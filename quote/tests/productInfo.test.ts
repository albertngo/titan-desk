import { describe, expect, it } from "vitest";
import { dateLabel, deskProductUrl, hostOf, infoFlags, infoRows, infoTitle, safeLink, sizeOf, type ProductDetails } from "../src/lib/editor/productInfo";

// Invented product (quote/CLAUDE.md rule 4: no real data).
const base: ProductDetails = {
  recordId: "recAAAAAAAAAAAAAA", sku: "TST-001", name: "Test Oak 7in", brand: "Acme", collection: "Grove", category: "Engineered hardwood",
  materialType: "Engineered hardwood", species: "White oak", colour: "Natural", grade: null, widthIn: 7.5, length: "RL to 72\"", thicknessMm: 15,
  wearLayerMil: null, veneerMm: 4, acRating: null, finish: "Matte", profile: "T&G", installMethod: "Nail down", underpad: null,
  waterproof: false, radiantHeat: true, petFriendly: false, warrantyRes: 25, warrantyCom: null, boxSf: 23.4, piecesPerBox: 8,
  stock: "In stock", notes: null, swatch: null, supplierPage: null, priceList: null, priceDate: null, active: true,
};

describe("a flooring's details behind its (i) (2026-12-19)", () => {
  it("lists only the rows the catalogue has, a repeated type once", () => {
    const rows = infoRows(base);
    expect(rows.map((r) => r.label)).toEqual(["Type", "Species", "Colour", "Size", "Veneer", "Finish", "Profile", "Install", "Warranty", "Box", "Stock"]);
    expect(rows[0].value).toBe("Engineered hardwood");
    expect(sizeOf(base)).toBe('7.5" × RL to 72" × 15 mm');
    expect(rows.find((r) => r.label === "Box")!.value).toBe("23.4 sf, 8 pcs");
    expect(rows.find((r) => r.label === "Warranty")!.value).toBe("25 yr residential");
  });

  it("shows ticked checkboxes only, since unticked means not recorded", () => {
    expect(infoFlags(base)).toEqual(["Radiant heat OK"]);
  });

  it("titles by brand and collection over the name, falling back to the SKU", () => {
    expect(infoTitle(base)).toEqual({ line: "Acme · Grove", name: "Test Oak 7in" });
    expect(infoTitle({ ...base, name: null, brand: null, collection: null })).toEqual({ line: null, name: "TST-001" });
  });

  it("links the desk's product page by SKU, and nothing without one", () => {
    expect(deskProductUrl("TST 001/A", "https://desk.example")).toBe("https://desk.example/p/TST%20001%2FA");
    expect(deskProductUrl(null, "https://desk.example")).toBeNull();
  });

  it("keeps only https links from the catalogue", () => {
    expect(safeLink(" https://www.example.com/list.pdf ")).toBe("https://www.example.com/list.pdf");
    expect(safeLink("javascript:alert(1)")).toBeNull();
    expect(safeLink("http://example.com")).toBeNull();
    expect(safeLink("not a link")).toBeNull();
    expect(hostOf("https://www.example.com/a")).toBe("example.com");
  });

  it("writes the price list's Effective Date as it is in Airtable", () => {
    expect(dateLabel("2026-11-03")).toBe("Nov 3, 2026");
    expect(dateLabel("2026-12-31")).toBe("Dec 31, 2026");
    expect(dateLabel(null)).toBeNull();
    expect(dateLabel("soon")).toBeNull();
  });
});
