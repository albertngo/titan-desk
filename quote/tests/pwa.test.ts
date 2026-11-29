import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// The root layout loads a Google font through Next, which only runs inside Next.
vi.mock("next/font/google", () => ({ PT_Serif: () => ({ variable: "--font-ptserif" }) }));

/**
 * The staff app installs to a phone's home screen (Albert, 2026-11-29; vault
 * `05_decisions/2026-11-29-quote-app-installable-phone-shell`). The customer deployment never does.
 */
const root = join(__dirname, "..");

describe("installable staff app", () => {
  it("opens full-screen as Titan Quotes, with icons that exist", () => {
    const m = JSON.parse(readFileSync(join(root, "public/manifest.webmanifest"), "utf8")) as { name: string; display: string; start_url: string; icons: { src: string; purpose?: string }[] };
    expect(m.name).toBe("Titan Quotes");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const i of m.icons) expect(existsSync(join(root, "public", i.src))).toBe(true);
    expect(existsSync(join(root, "public/icons/apple-touch-icon.png"))).toBe(true);
  });

  it("is a static file, so Next doesn't link it on customer links", () => {
    expect(existsSync(join(root, "src/app/manifest.ts"))).toBe(false);
  });

  it("lets the manifest through before sign-in, and nothing that only starts with its name", () => {
    const proxy = readFileSync(join(root, "src/proxy.ts"), "utf8");
    const src = proxy.match(/const OPEN_ON_STAFF = (\/.*\/);/)![1];
    const open = new RegExp(src.slice(1, -1));
    expect(open.test("/manifest.webmanifest")).toBe(true);
    expect(open.test("/manifest.webmanifest/x")).toBe(false);
    expect(open.test("/q/rec00000000000000")).toBe(false);
  });
});

describe("the customer deployment", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("adds no manifest, home-screen settings or notch layout to customer links", async () => {
    vi.stubEnv("QUOTE_MODE", "customer");
    const { generateMetadata, generateViewport } = await import("@/app/layout");
    const meta = generateMetadata();
    expect(meta.manifest).toBeUndefined();
    expect(meta.appleWebApp).toBeUndefined();
    expect(generateViewport().viewportFit).toBeUndefined();
  });

  it("gives the staff app all three", async () => {
    vi.stubEnv("QUOTE_MODE", "");
    const { generateMetadata, generateViewport } = await import("@/app/layout");
    expect(generateMetadata().manifest).toBe("/manifest.webmanifest");
    expect(generateMetadata().appleWebApp).toBeTruthy();
    expect(generateViewport().viewportFit).toBe("cover");
  });
});
