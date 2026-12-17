import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { readKinds } from "../src/lib/files/docs";
import { fileLink, fileRef } from "../src/lib/files/token";
import { attOfKind, downloadNameOf, QUOTE_PDF_KIND, quotePdfPick, quotePdfTitle, sizeWords, titleOf, uploadKind, uploadPicks, uploadProblem, uploadRows, UPLOAD_MAX_BYTES, UPLOADS_MAX } from "../src/lib/files/uploads";

/** A file uploaded by hand and the quote's PDF in the files a quote emails (Albert, 2026-12-17). INVENTED ids only. */

const QUOTE = "recQQQQQQQQQQQQQ1";
const ATT = "attAAAAAAAAAAAAA1";

describe("uploads on the quote", () => {
  it("reads Airtable's attachments: PDF, JPG and PNG with an id and an address only", () => {
    const rows = uploadRows([
      { id: ATT, url: "https://v5.airtableusercontent.com/a", filename: "Builder form.pdf", size: 245_000, type: "application/pdf" },
      { id: "attBBBBBBBBBBBBB2", url: "https://v5.airtableusercontent.com/b", filename: "plan.PNG", size: 2_400_000, type: "image/png" },
      { id: "attCCCCCCCCCCCCC3", url: "https://v5.airtableusercontent.com/c", filename: "x.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
      { id: "nope", url: "https://x", filename: "y.pdf", type: "application/pdf" },
      null,
    ]);
    expect(rows.map((r) => [r.id, r.format])).toEqual([[ATT, "pdf"], ["attBBBBBBBBBBBBB2", "png"]]);
    expect(uploadRows("nonsense")).toEqual([]);
    // Newest first in the picker, named without the extension.
    expect(uploadPicks(rows).map((d) => [d.kind, d.title, d.chip])).toEqual([["up-attBBBBBBBBBBBBB2", "plan", "2.3 MB"], [`up-${ATT}`, "Builder form", "239 KB"]]);
  });

  it("round-trips an upload's kind, and the server trusts that shape", () => {
    expect(attOfKind(uploadKind(ATT))).toBe(ATT);
    expect(attOfKind("wsib")).toBeNull();
    expect(attOfKind("up-attshort")).toBeNull();
    expect(readKinds([uploadKind(ATT), QUOTE_PDF_KIND, "wsib", "up-../x", "UP-attAAAAAAAAAAAAA1"])).toEqual([uploadKind(ATT), QUOTE_PDF_KIND, "wsib"]);
  });

  it("names the link's file in letters, digits and dashes, keeping the format", () => {
    expect(downloadNameOf("Plan (rev 2)_final.PDF", "pdf")).toBe("Plan-rev-2-final.pdf");
    expect(downloadNameOf("Été.jpg", "jpg")).toBe("Ete.jpg");
    expect(downloadNameOf("....pdf", "pdf")).toBe("File.pdf");
    expect(titleOf("a_b.jpeg")).toBe("a b");
  });

  it("takes a PDF, JPG or PNG up to 4 MB, while the quote has room", () => {
    expect(uploadProblem({ type: "application/pdf", size: 1000 }, 0)).toBeNull();
    expect(uploadProblem({ type: "image/png", size: UPLOAD_MAX_BYTES }, 0)).toBeNull();
    expect(uploadProblem({ type: "image/png", size: UPLOAD_MAX_BYTES + 1 }, 0)).toMatch(/limit is 4 MB/);
    expect(uploadProblem({ type: "application/msword", size: 10 }, 0)).toMatch(/PDF, JPG or PNG/);
    expect(uploadProblem({ type: "application/pdf", size: 0 }, 0)).toMatch(/empty/);
    expect(uploadProblem({ type: "application/pdf", size: 10 }, UPLOADS_MAX)).toMatch(/Remove one/);
    expect(sizeWords(null)).toBe("");
  });
});

describe("the quote's PDF", () => {
  it("is named for its quote and version, accepted when it is the signed one", () => {
    expect(quotePdfTitle({ quoteNumber: "Q-1001", version: 3, accepted: false })).toBe("Quote Q-1001 v3");
    expect(quotePdfTitle({ quoteNumber: "Q-1001", version: 3, accepted: true })).toBe("Quote Q-1001 v3 (accepted)");
    expect(quotePdfTitle({ quoteNumber: null, version: null, accepted: false })).toBe("Quote");
    expect(quotePdfPick({ quoteNumber: "Q-1", version: 1, accepted: false }, true).note).toMatch(/quote's own email/);
    expect(quotePdfPick({ quoteNumber: "Q-1", version: 1, accepted: true }).kind).toBe(QUOTE_PDF_KIND);
  });
});

describe("an upload's signed link", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("names the quote and the attachment, and opens nothing for another of either", () => {
    vi.stubEnv("QUOTE_GALLERY_KEY", "test-key-not-real");
    vi.stubEnv("QUOTE_CUSTOMER_URL", "https://quote.example");
    const link = fileLink({ ref: `u${QUOTE}${ATT}`, downloadName: "Builder-form.pdf" })!;
    expect(link).toMatch(/^https:\/\/quote\.example\/d\/urecQQQQQQQQQQQQQ1attAAAAAAAAAAAAA1-[0-9a-f]{32}\/Builder-form\.pdf$/);
    const token = link.split("/")[4];
    expect(fileRef(token)).toEqual({ table: "u", id: QUOTE, att: ATT });
    expect(fileRef(token.replace("AAA1-", "AAA2-"))).toBeNull();
    expect(fileRef(token.replace("QQQ1", "QQQ2"))).toBeNull();
    // A company-file signature for the same quote id opens no upload.
    const c = fileLink({ ref: `c${QUOTE}`, downloadName: "a.pdf" })!.split("/")[4];
    expect(fileRef(`u${QUOTE}${ATT}-${c.split("-")[1]}`)).toBeNull();
    expect(fileLink({ ref: `u${QUOTE}`, downloadName: "a.pdf" })).toBeNull();
  });
});
