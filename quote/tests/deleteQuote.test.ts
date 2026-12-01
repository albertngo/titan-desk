import { describe, expect, it } from "vitest";
import { confirmOk, folderNameOf, isDeleter, logLine } from "@/lib/quotes/deletePlan";
import { quoteMoreItems } from "@/lib/quotes/moreMenu";

/** Delete quote, project and opportunity (Albert, 2026-12-01). Invented names and ids only. */

describe("who may delete, and the word", () => {
  it("is Albert alone", () => {
    expect(isDeleter("albert@titanfloors.ca")).toBe(true);
    expect(isDeleter(" Albert@TitanFloors.ca ")).toBe(true);
    expect(isDeleter("someone@titanfloors.ca")).toBe(false);
    expect(isDeleter(null)).toBe(false);
  });
  it("needs Delete typed exactly", () => {
    expect(confirmOk("Delete")).toBe(true);
    expect(confirmOk("  Delete ")).toBe(true);
    expect(confirmOk("delete")).toBe(false);
    expect(confirmOk("Delet")).toBe(false);
    expect(confirmOk(undefined)).toBe(false);
  });
  it("puts Delete last in the ⋯ menu, only when allowed", () => {
    const q = { optionCount: 1, ghlContactId: null, folderUrl: null, companyCamUrl: null };
    expect(quoteMoreItems({ ...q, canDelete: true })).toEqual(["duplicate", "delete"]);
    expect(quoteMoreItems(q)).toEqual(["duplicate"]);
  });
});

describe("the job folder's name from its link", () => {
  const base = "https://example-my.sharepoint.com/personal/someone/Documents/TITAN%20FILES/PROJECT%20FILES/";
  it("is the folder directly in PROJECT FILES, decoded", () => {
    expect(folderNameOf(`${base}Test%20Person%20-%201126%20-%20Q-9999`)).toBe("Test Person - 1126 - Q-9999");
    expect(folderNameOf(`${base}(555)%20000-0000%20-%201126%20-%20Q-9998/`)).toBe("(555) 000-0000 - 1126 - Q-9998");
  });
  it("is nothing for a deeper path, another folder or a bad name", () => {
    expect(folderNameOf(`${base}Job/Sub`)).toBeNull();
    expect(folderNameOf("https://example-my.sharepoint.com/personal/someone/Documents/TITAN%20FILES/Client%20Files/X")).toBeNull();
    expect(folderNameOf(`${base}..`)).toBeNull();
    expect(folderNameOf(`${base}%E0%A4%A`)).toBeNull();
    expect(folderNameOf(null)).toBeNull();
  });
});

describe("the Deleted Log line", () => {
  it("says who, when, each part and any money", () => {
    const line = logLine(new Date("2026-12-01T20:00:00Z"), "Test Person", [{ what: "opportunity", label: "GHL opportunity", done: true, note: "deleted in GHL" }], ["1 invoice issued"]);
    expect(line).toBe("2026-12-01T20:00:00.000Z: deleted by Test Person from the quote app. GHL opportunity: deleted in GHL. Money on the quote at the time: 1 invoice issued.");
  });
});
