import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { galleryLink, galleryProjectId, galleryRef, galleryToken } from "../src/lib/gallery/token";
import { readFirst, type CamPhoto } from "../src/lib/companycam/photos";

// INVENTED ids only: this repo is public.
const CAM = "https://app.companycam.com/projects/123456";

describe("job photo gallery links (2026-11-25)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("makes no link without the key or the customer address", () => {
    expect(galleryToken("123456")).toBeNull();
    expect(galleryLink(CAM)).toBeNull();
    vi.stubEnv("QUOTE_GALLERY_KEY", "test-key-not-real");
    expect(galleryLink(CAM)).toBeNull();
  });

  it("signs a project id and reads it back, and refuses anything else", () => {
    vi.stubEnv("QUOTE_GALLERY_KEY", "test-key-not-real");
    vi.stubEnv("QUOTE_CUSTOMER_URL", "https://quote.example/");
    const t = galleryToken("123456")!;
    expect(t).toMatch(/^123456-[0-9a-f]{32}$/);
    expect(galleryProjectId(t)).toBe("123456");
    expect(galleryLink(CAM)).toBe(`https://quote.example/g/${t}`);
    // Another project with this signature, a made-up signature, or junk: nothing.
    expect(galleryProjectId(t.replace("123456", "123457"))).toBeNull();
    expect(galleryProjectId(`123456-${"a".repeat(32)}`)).toBeNull();
    expect(galleryProjectId("../etc")).toBeNull();
    expect(galleryLink("https://example.com/projects/123456")).toBeNull();
    // A new key turns every old link off.
    vi.stubEnv("QUOTE_GALLERY_KEY", "another-key");
    expect(galleryProjectId(t)).toBeNull();
  });

  it("signs pinned photos with the project, keeps old links working, and refuses changed pins (2026-12-10)", () => {
    vi.stubEnv("QUOTE_GALLERY_KEY", "test-key-not-real");
    vi.stubEnv("QUOTE_CUSTOMER_URL", "https://quote.example");
    const old = galleryToken("123456")!;
    expect(galleryRef(old)).toEqual({ projectId: "123456", pins: [] });
    const t = galleryToken("123456", ["30", "7", "30", "bad"])!;
    expect(t).toMatch(/^123456~30\.7-[0-9a-f]{32}$/);
    expect(galleryRef(t)).toEqual({ projectId: "123456", pins: ["30", "7"] });
    expect(galleryLink(CAM, ["7"])).toBe(`https://quote.example/g/${galleryToken("123456", ["7"])}`);
    // Pins added, dropped or swapped under the same signature: nothing.
    const sig = t.split("-")[1];
    expect(galleryRef(`123456~30.7.8-${sig}`)).toBeNull();
    expect(galleryRef(`123456~30-${sig}`)).toBeNull();
    expect(galleryRef(`123456-${sig}`)).toBeNull();
    expect(galleryRef(`123456~-${sig}`)).toBeNull();
  });

  it("puts pinned and installer-tagged photos first, in CompanyCam's order, and never twice", () => {
    const photo = (id: string, tags: string[] = []): CamPhoto => ({ id, at: null, by: null, description: null, tags, thumb: "", web: "", full: "", annotated: false, pageUrl: null, plain: { original: null, web: null } });
    const { first, rest } = readFirst([photo("1"), photo("2", ["Installer"]), photo("3"), photo("4")], ["3", "99"]);
    expect(first.map((p) => p.id)).toEqual(["2", "3"]);
    expect(rest.map((p) => p.id)).toEqual(["1", "4"]);
  });
});
