import { describe, expect, it } from "vitest";
import { assignedFrom, fillPlan, projectTypeOf, type Assigned, type FillFacts, type ProjectNow } from "@/lib/projects/wonFill";
import type { Payee } from "@/lib/payout/team";

// Invented people and places only.
const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "aaaaaaaa-0000-0000-0000-000000000002";
const C = "aaaaaaaa-0000-0000-0000-000000000003";
const D = "aaaaaaaa-0000-0000-0000-000000000004";
const team: Payee[] = [
  { id: A, name: "Installer One", oldName: null, active: true, roles: ["Subcontractor"] },
  { id: B, name: "Bin Co", oldName: null, active: true, roles: ["Bin Disposal"] },
  { id: C, name: "Driver Dan", oldName: null, active: true, roles: ["Delivery"] },
  { id: D, name: "Installer Two", oldName: null, active: true, roles: ["Subcontractor"] },
];

const line = (section: string, contractor: string | null, extra: Record<string, unknown> = {}) => ({ lineType: "Item", section, include: true, labourType: null, contractor, ...extra });

const empty: ProjectNow = { contractorIds: [], disposalIds: [], deliveryIds: [], projectType: null, street: null, city: null, quoteLink: null, camUrl: null };
const facts = (assigned: Partial<Assigned>, more: Partial<FillFacts> = {}): FillFacts => ({
  assigned: { install: [], disposal: [], delivery: [], ...assigned },
  projectType: "Flooring",
  street: "1 Test St",
  city: "Testville",
  quoteLink: "https://quote.example/q/recAAAAAAAAAAAAAA",
  camUrl: "https://app.companycam.com/projects/123",
  ...more,
});

describe("who the quote has on each kind of work", () => {
  it("sorts installers, disposal and delivery, once each, skipping All, blanks and lines not included", () => {
    const a = assignedFrom([
      { lines: [line("Install", "Installer One"), line("Moulding", "installer  one"), line("Removal", "Installer Two"), line("Disposal", "Bin Co"), line("Delivery", "Driver Dan"), line("Install", "All"), line("Prep", null), line("Install", "Nobody", { include: false }), line("Materials", "Supplier")] },
    ]);
    expect(a).toEqual({ install: ["Installer One", "Installer Two"], disposal: ["Bin Co"], delivery: ["Driver Dan"] });
  });

  it("reads Disposal and Delivery from the labour type too", () => {
    expect(assignedFrom([{ lines: [line("Other", "Bin Co", { labourType: "Disposal" })] }]).disposal).toEqual(["Bin Co"]);
  });

  it("names the project type from the options' scopes", () => {
    expect(projectTypeOf([{ scope: "Flooring", lines: [] }])).toBe("Flooring");
    expect(projectTypeOf([{ scope: "Flooring", lines: [] }, { scope: "Stairs", lines: [] }])).toBe("Both");
    expect(projectTypeOf([])).toBeNull();
  });
});

describe("filling the Notion project (2026-12-06: only if empty)", () => {
  it("fills every empty field", () => {
    const { properties, notes } = fillPlan(empty, facts({ install: ["Installer One"], disposal: ["Bin Co"], delivery: ["Driver Dan"] }), team);
    expect(properties).toEqual({
      Contractor: { relation: [{ id: A }] },
      "Assign Disposal": { relation: [{ id: B }] },
      "Assign Delivery": { relation: [{ id: C }] },
      "Project Type": { select: { name: "Flooring" } },
      "Street Address": { rich_text: [{ type: "text", text: { content: "1 Test St" } }] },
      City: { rich_text: [{ type: "text", text: { content: "Testville" } }] },
      "Quote Link": { url: "https://quote.example/q/recAAAAAAAAAAAAAA" },
      "CompanyCam Link": { url: "https://app.companycam.com/projects/123" },
    });
    expect(notes).toEqual([]);
  });

  it("never writes over a field that has something", () => {
    const now: ProjectNow = { contractorIds: [D], disposalIds: [B], deliveryIds: [C], projectType: "Stairs", street: "9 Other Rd", city: "Elsewhere", quoteLink: "https://x.example", camUrl: "https://app.companycam.com/projects/9" };
    expect(fillPlan(now, facts({ install: ["Installer One"], disposal: ["Bin Co"], delivery: ["Driver Dan"] }), team).properties).toEqual({});
  });

  it("leaves a person it can't match, and says so", () => {
    const { properties, notes } = fillPlan(empty, facts({ install: ["Installer One", "Stranger"] }), team);
    expect(properties.Contractor).toBeUndefined();
    expect(notes[0]).toMatch(/"Stranger" isn't a Titan Team name/);
  });

  it("takes one person for Assign Disposal and notes the rest", () => {
    const { properties, notes } = fillPlan(empty, facts({ disposal: ["Bin Co", "Installer Two"] }), team);
    expect(properties["Assign Disposal"]).toEqual({ relation: [{ id: B }] });
    expect(notes[0]).toMatch(/Notion takes one/);
  });
});

describe("a change order swaps people (2026-12-06: yes update notion too)", () => {
  const was: Assigned = { install: ["Installer One"], disposal: ["Bin Co"], delivery: [] };

  it("moves the installer when Notion still has the quote's previous one", () => {
    const now = { ...empty, contractorIds: [A], disposalIds: [B], projectType: "Flooring", street: "s", city: "c", quoteLink: "q", camUrl: "k" };
    const { properties } = fillPlan(now, facts({ install: ["Installer Two"], disposal: ["Bin Co"] }), team, was);
    expect(properties).toEqual({ Contractor: { relation: [{ id: D }] } });
  });

  it("leaves someone set by hand in Notion", () => {
    const now = { ...empty, contractorIds: [C], projectType: "Flooring", street: "s", city: "c", quoteLink: "q", camUrl: "k" };
    expect(fillPlan(now, facts({ install: ["Installer Two"] }), team, was).properties).toEqual({});
  });

  it("does nothing when the change didn't move anyone", () => {
    const now = { ...empty, contractorIds: [A], disposalIds: [B], projectType: "Flooring", street: "s", city: "c", quoteLink: "q", camUrl: "k" };
    expect(fillPlan(now, facts({ install: ["Installer One"], disposal: ["Bin Co"] }), team, was).properties).toEqual({});
  });

  it("more than one installer: all go on Contractor, and a change adding or dropping one follows", () => {
    expect(fillPlan(empty, facts({ install: ["Installer One", "Installer Two"] }), team).properties.Contractor).toEqual({ relation: [{ id: A }, { id: D }] });
    const filled = { ...empty, projectType: "Flooring", street: "s", city: "c", quoteLink: "q", camUrl: "k" };
    // Adding a second installer.
    expect(fillPlan({ ...filled, contractorIds: [A] }, facts({ install: ["Installer One", "Installer Two"] }), team, was).properties).toEqual({ Contractor: { relation: [{ id: A }, { id: D }] } });
    // Dropping one of two.
    const two: Assigned = { install: ["Installer One", "Installer Two"], disposal: [], delivery: [] };
    expect(fillPlan({ ...filled, contractorIds: [D, A] }, facts({ install: ["Installer Two"] }), team, two).properties).toEqual({ Contractor: { relation: [{ id: D }] } });
    // A second installer added by hand in Notion stays.
    expect(fillPlan({ ...filled, contractorIds: [A, C] }, facts({ install: ["Installer Two"] }), team, was).properties).toEqual({});
  });

  it("without a change, a filled field is never swapped", () => {
    const now = { ...empty, contractorIds: [A], projectType: "Flooring", street: "s", city: "c", quoteLink: "q", camUrl: "k" };
    expect(fillPlan(now, facts({ install: ["Installer Two"] }), team).properties).toEqual({});
  });
});
