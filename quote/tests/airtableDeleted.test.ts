import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/mode", () => ({ isCustomerDeployment: () => false }));

/** Deleted quotes are never read (2026-12-01). */
describe("withoutDeleted", () => {
  it("adds NOT(Deleted) to quotes and versions lists, and leaves other tables alone", async () => {
    const { withoutDeleted } = await import("@/lib/airtable/client");
    const { QUOTE, T, VERSION } = await import("@/lib/airtable/fields");
    expect(withoutDeleted(T.quotes, undefined)).toBe(`NOT({${QUOTE.deleted}})`);
    expect(withoutDeleted(T.versions, "{x}='1'")).toBe(`AND(NOT({${VERSION.deleted}}),{x}='1')`);
    expect(withoutDeleted(T.options, "{x}='1'")).toBe("{x}='1'");
    expect(withoutDeleted(T.lines, undefined)).toBeUndefined();
  });
});
