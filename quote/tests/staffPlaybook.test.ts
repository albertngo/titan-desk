import { describe, expect, it } from "vitest";
import { blocksToText, lookup, parsePlaybookPages, parseRoles, playbookAnswer, slugOf, writeRefusal } from "../src/lib/staff/playbook";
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
      { email: "desk@titan.test", slug: "desk", role: "office", paused: false },
      { email: "pm@titan.test", slug: "pat", role: "pm", paused: true },
    ]);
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

  it("reads role page ids", () => {
    const id = "0123456789abcdef0123456789abcdef";
    expect([...parsePlaybookPages(`office:${id}, pm:01234567-89ab-cdef-0123-456789abcdef, boss:${id}`)]).toEqual([["office", id], ["pm", id]]);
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
