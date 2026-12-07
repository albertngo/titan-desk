import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { readCc, readFilesEmail, sentWords } from "../src/lib/files/emailPlan";
import { fileLink, fileRef } from "../src/lib/files/token";
import { companyFilesEmailMessage } from "../src/lib/send/plan";

/** Company files by email (Albert, 2026-12-07). INVENTED ids and addresses only: this repo is public. */

const REF = "crecAAAAAAAAAAAAA1";
const company = { name: "Titan Flooring", address: null, phone: "(555) 010-0000", email: "office@example.com", website: null, logoUrl: null };
const files = [
  { title: "WSIB Clearance Certificate", url: "https://quote.example/d/a/Titan-WSIB.pdf" },
  { title: "Commercial Insurance Policy", url: "https://quote.example/d/b/Titan-Insurance.pdf" },
];

describe("signed file links", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("makes no link without the key or an https customer address", () => {
    expect(fileLink({ ref: REF, downloadName: "Titan-WSIB.pdf" })).toBeNull();
    vi.stubEnv("QUOTE_GALLERY_KEY", "test-key-not-real");
    expect(fileLink({ ref: REF, downloadName: "Titan-WSIB.pdf" })).toBeNull();
    vi.stubEnv("QUOTE_CUSTOMER_URL", "http://quote.example");
    expect(fileLink({ ref: REF, downloadName: "Titan-WSIB.pdf" })).toBeNull();
  });

  it("signs a row and reads it back, and refuses another row, a made-up signature, a bad name or a gallery signature", () => {
    vi.stubEnv("QUOTE_GALLERY_KEY", "test-key-not-real");
    vi.stubEnv("QUOTE_CUSTOMER_URL", "https://quote.example/");
    const link = fileLink({ ref: REF, downloadName: "Titan-WSIB-2026-11-23.pdf" })!;
    expect(link).toMatch(/^https:\/\/quote\.example\/d\/crecAAAAAAAAAAAAA1-[0-9a-f]{32}\/Titan-WSIB-2026-11-23\.pdf$/);
    const token = link.split("/")[4];
    expect(fileRef(token)).toEqual({ table: "c", id: "recAAAAAAAAAAAAA1" });
    expect(fileRef(token.replace("AAA1", "AAA2"))).toBeNull();
    expect(fileRef(token.replace(/^c/, "t"))).toBeNull();
    expect(fileRef(`${REF}-${"a".repeat(32)}`)).toBeNull();
    expect(fileRef("../etc")).toBeNull();
    expect(fileLink({ ref: REF, downloadName: "../x.pdf" })).toBeNull();
    expect(fileLink({ ref: "xrecAAAAAAAAAAAAA1", downloadName: "a.pdf" })).toBeNull();
    vi.stubEnv("QUOTE_GALLERY_KEY", "another-key");
    expect(fileRef(token)).toBeNull();
  });
});

describe("the popup's request", () => {
  it("needs a file, trusts known kinds only, and reads Cc addresses from one box", () => {
    expect(readFilesEmail(null).ok).toBe(false);
    expect(readFilesEmail({ kinds: [] })).toEqual({ ok: false, message: "Tick at least one file to send." });
    expect(readFilesEmail({ kinds: ["wsib", "../x"], cc: "Office@Builder.example; pm@builder.example", note: "  For the site office.\n\n\n\nThanks  " })).toEqual({
      ok: true,
      input: { kinds: ["wsib"], cc: ["office@builder.example", "pm@builder.example"], note: "For the site office.\n\nThanks" },
    });
  });

  it("refuses a bad address or more than three", () => {
    expect(readFilesEmail({ kinds: ["wsib"], cc: "not-an-email" })).toEqual({ ok: false, message: "not-an-email isn't an email address. Fix it or clear the Cc box." });
    expect(readFilesEmail({ kinds: ["wsib"], cc: "a@x.ca b@x.ca c@x.ca d@x.ca" }).ok).toBe(false);
    expect(readCc("a@x.ca, a@x.ca")).toEqual({ cc: ["a@x.ca"], bad: [] });
  });

  it("says what went, for the contact note and the Edit Log", () => {
    expect(sentWords(["WSIB Clearance Certificate", "Commercial Insurance Policy"], ["office@builder.example"])).toBe("Emailed company files: WSIB Clearance Certificate and Commercial Insurance Policy, cc office@builder.example");
  });
});

describe("the email", () => {
  it("attaches every file, lists them, carries the note and the Cc, and comes from the office, signed by the company (Albert, 2026-12-07)", () => {
    const m = companyFilesEmailMessage({ company }, files, { contactId: "ctc1", firstName: "Sam" }, { cc: ["pat@example.com", "office@builder.example"], note: "For the <site> office", quoteNumber: "Q-9001" });
    if (m.type !== "Email") throw new Error("expected an email");
    expect(m.subject).toBe("Titan Flooring: WSIB Clearance Certificate and Commercial Insurance Policy");
    expect(m.attachments).toEqual(files.map((f) => f.url));
    expect(m.emailCc).toEqual(["pat@example.com", "office@builder.example"]);
    expect(m.emailFrom).toBe("Titan Flooring <office@example.com>");
    expect(m.html).toContain("Hi Sam, here are the documents you asked for.");
    expect(m.html).toContain("They&rsquo;re attached to this email as PDFs.");
    expect(m.html).toContain("For the &lt;site&gt; office");
    expect(m.html).toContain("Q-9001");
    expect(m.html).toContain("The Titan Flooring team");
    expect(m.html).not.toContain("Pat");
    expect(m.html).not.toContain("—");
  });

  it("a single file reads in the singular; three or more name the count in the subject", () => {
    const one = companyFilesEmailMessage({ company }, files.slice(0, 1), { contactId: "c", firstName: null });
    if (one.type !== "Email") throw new Error("expected an email");
    expect(one.subject).toBe("Titan Flooring: WSIB Clearance Certificate");
    expect(one.html).toContain("Here is the document you asked for.");
    expect(one).not.toHaveProperty("emailCc");
    const three = companyFilesEmailMessage({ company }, [...files, { title: "Installation Labor Warranty", url: "https://quote.example/d/c/w.pdf" }], { contactId: "c", firstName: null });
    expect(three.type === "Email" && three.subject).toBe("Titan Flooring: the documents you asked for (3)");
  });
});
