import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { quoteMoreItems } from "@/lib/quotes/moreMenu";

/** The editor header's ⋯ menu (Albert, 2026-11-30). Invented ids only. */

const q = (over: Partial<Parameters<typeof quoteMoreItems>[0]> = {}) => ({ optionCount: 2, ghlContactId: "contact1", folderUrl: null, companyCamUrl: null, ...over });

describe("the ⋯ menu's items", () => {
  it("holds Duplicate quote when the version has options, and Create CompanyCam + folder when the job has neither", () => {
    expect(quoteMoreItems(q())).toEqual(["duplicate", "jobFiles", "emailFiles"]);
  });
  it("leaves Duplicate out for a version with no options", () => {
    expect(quoteMoreItems(q({ optionCount: 0 }))).toEqual(["jobFiles", "emailFiles"]);
  });
  it("leaves Create CompanyCam + folder out once the job has a folder or a CompanyCam project, or no GHL contact", () => {
    expect(quoteMoreItems(q({ folderUrl: "https://example.com/folder" }))).toEqual(["duplicate", "emailFiles"]);
    expect(quoteMoreItems(q({ companyCamUrl: "https://app.companycam.com/projects/1" }))).toEqual(["duplicate", "emailFiles"]);
    expect(quoteMoreItems(q({ ghlContactId: null }))).toEqual(["duplicate"]);
  });
  it("offers Email company files on any quote with a GHL contact (2026-12-07)", () => {
    expect(quoteMoreItems(q({ folderUrl: "https://example.com/folder", optionCount: 0 }))).toEqual(["emailFiles"]);
  });
  it("is empty when neither applies, so there is no ⋯", () => {
    expect(quoteMoreItems(q({ optionCount: 0, ghlContactId: null }))).toEqual([]);
  });
});

describe("where the two actions are", () => {
  const page = readFileSync(join(__dirname, "../src/app/q/[id]/page.tsx"), "utf8");
  it("the header's actions are the ⋯ menu, not two buttons", () => {
    const actions = page.slice(page.indexOf("actions: !customer"), page.indexOf("top: ("));
    expect(actions).toContain("<QuoteMore");
    expect(actions).not.toContain("JobFilesButton");
    expect(actions).not.toContain(">Duplicate quote<");
  });
  it("a phone hides the ⋯ menu (the phone bar and the Job card have both actions)", () => {
    const phone = readFileSync(join(__dirname, "../src/app/phone.css"), "utf8");
    expect(phone).toMatch(/\.ed-head \.ed-more[^{]*\{ display: none; \}/);
  });
});
