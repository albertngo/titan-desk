import { describe, expect, it } from "vitest";
import { blocksToText, lookup, parsePlaybookPages, parseRoles, playbookAnswer, slugOf, teamMemberOf, writeRefusal } from "../src/lib/staff/playbook";
import { staffEventRow } from "../src/lib/ledger/client";
import { vi } from "vitest";
vi.mock("server-only", () => ({}));

// INVENTED people and ids only: this repo is public.
const row = (email: string, slug: string, role: string, paused = false) => ({
  properties: {
    Email: { type: "email", email },
    Slug: { type: "rich_text", rich_text: [{ plain_text: slug }] },
    Role: { type: "select", select: { name: role } },
    Paused: { type: "checkbox", checkbox: paused },
  },
});

describe("Staff Roles (2026-12-12)", () => {
  it("reads complete rows and leaves out half-filled ones", () => {
    const e = parseRoles([row("Desk@Titan.test", "desk", "Office"), row("pm@titan.test", "pat", "PM", true), row("x@titan.test", "", "Office"), row("nope", "n", "PM"), row("y@titan.test", "y", "Boss")]);
    expect(e).toEqual([
      { email: "desk@titan.test", slug: "desk", role: "office", paused: false, teamId: null },
      { email: "pm@titan.test", slug: "pat", role: "pm", paused: true, teamId: null },
    ]);
  });

  it("reads the email drawn from Titan Team (a rollup), first value only", () => {
    const fromTeam = (emails: string[]) => ({
      properties: {
        ...row("", "desk", "Office").properties,
        Email: { type: "rollup", rollup: { type: "array", array: emails.map((email) => ({ type: "email", email })) } },
      },
    });
    expect(parseRoles([fromTeam(["Desk@Titan.test", "other@titan.test"])]).map((x) => x.email)).toEqual(["desk@titan.test"]);
    expect(parseRoles([fromTeam([])])).toEqual([]);
  });

  it("a slug is never an email", () => {
    expect(slugOf("Jo Smith")).toBe("jo-smith");
    expect(slugOf("jo@titan.test")).toBeNull();
  });

  it("paused or an unreadable list stops changes; unlisted and admin go on as before", () => {
    const e = parseRoles([row("pm@titan.test", "pat", "PM", true), row("boss@titan.test", "boss", "Admin", true)]);
    expect(writeRefusal(lookup(e, "PM@titan.test"))).toMatch(/paused/);
    expect(writeRefusal(lookup(e, "boss@titan.test"))).toBeNull();
    expect(writeRefusal(lookup(e, "other@titan.test"))).toBeNull();
    expect(writeRefusal({ kind: "unreadable", message: "Notion 500" })).toMatch(/couldn't be read/);
  });

  it("the playbook answer gives rules only to a listed person", () => {
    const e = parseRoles([row("desk@titan.test", "desk", "Office")]);
    expect(playbookAnswer(lookup(e, "desk@titan.test"), "Rules")).toMatchObject({ listed: true, role: "office", paused: false, playbook: "Rules" });
    expect(playbookAnswer(lookup(e, "x@titan.test"), "Rules")).toMatchObject({ listed: false, playbook: null });
  });

  it("turns playbook blocks into plain text", () => {
    const t = (type: string, s: string) => ({ type, [type]: { rich_text: [{ plain_text: s }] } });
    expect(blocksToText([t("heading_2", "Rules"), t("bulleted_list_item", "Draft customer texts"), { type: "image" }, t("paragraph", "Done")])).toBe("## Rules\n- Draft customer texts\nDone");
  });

  it("links a row to its Titan Team member and reads only who they are", () => {
    const linked = { properties: { ...row("desk@titan.test", "desk", "Office").properties, "Team Member": { type: "relation", relation: [{ id: "01234567-89ab-cdef-0123-456789abcdef" }] } } };
    expect(parseRoles([linked])[0].teamId).toBe("0123456789abcdef0123456789abcdef");
    const you = teamMemberOf({ properties: {
      Name: { type: "title", title: [{ plain_text: "Pat Example" }] },
      Role: { type: "multi_select", multi_select: [{ name: "Project Manager" }] },
      Phone: { type: "phone_number", phone_number: "555-0100" },
      "Lightspeed Account": { type: "rich_text", rich_text: [{ plain_text: "Pat-0000" }] },
      Active: { type: "checkbox", checkbox: true },
      "Pay Method": { type: "multi_select", multi_select: [{ name: "Cash" }] },
    } });
    expect(you).toEqual({ name: "Pat Example", roles: ["Project Manager"], phone: "555-0100", lightspeedAccount: "Pat-0000", active: true });
    expect(playbookAnswer(lookup(parseRoles([linked]), "desk@titan.test"), "Rules", you)).toMatchObject({ you: { name: "Pat Example" } });
  });

  it("reads role page ids", () => {
    const id = "0123456789abcdef0123456789abcdef";
    expect([...parsePlaybookPages(`office:${id}, pm:01234567-89ab-cdef-0123-456789abcdef, boss:${id}`)]).toEqual([["office", id], ["pm", id]]);
  });

  it("reads the Titan-wide rules page id (all) alongside the role pages", () => {
    const id = "0123456789abcdef0123456789abcdef";
    expect(parsePlaybookPages(`office:${id},all:${id}`).get("all")).toBe(id);
    expect(parsePlaybookPages(`all`).size).toBe(0);
  });

  it("gives the Titan-wide rules to every listed person, and never to the unlisted", () => {
    const e = parseRoles([row("desk@titan.test", "desk", "Office"), row("boss@titan.test", "boss", "Admin")]);
    expect(playbookAnswer(lookup(e, "desk@titan.test"), "Desk rules", null, "Shared rules")).toMatchObject({ titan_wide_rules: "Shared rules", playbook: "Desk rules" });
    expect(playbookAnswer(lookup(e, "boss@titan.test"), null, null, "Shared rules")).toMatchObject({ titan_wide_rules: "Shared rules", playbook: null });
    expect(playbookAnswer(lookup(e, "desk@titan.test"), "Desk rules")).toMatchObject({ titan_wide_rules: null });
    expect(playbookAnswer(lookup(e, "x@titan.test"), "Desk rules", null, "Shared rules")).toMatchObject({ listed: false, titan_wide_rules: null });
    expect(playbookAnswer({ kind: "unreadable", message: "Notion 404" }, null)).toMatchObject({ titan_wide_rules: null });
  });
});

describe("the ledger row for a staff change", () => {
  it("names the slug, never an email, and carries ids only", () => {
    const r = staffEventRow({ slug: "desk", role: "office", tool: "save_version", quoteId: "recAAAAAAAAAAAAA1", versionId: "recBBBBBBBBBBBBB2", confirmed: false }, new Date("2026-12-12T15:00:00Z"));
    expect(r).toMatchObject({ actor: "person:desk", actor_kind: "person", entity_type: "quote", entity_source: "airtable", entity_id: "recAAAAAAAAAAAAA1", event_type: "quote.connector_change", result: "executed", sensitivity: "private", approved_by: null });
    expect(JSON.stringify(r)).not.toMatch(/@/);
    expect(String(r.idempotency_key)).toMatch(/^qmcp:[0-9a-f]{40}$/);
  });
});
