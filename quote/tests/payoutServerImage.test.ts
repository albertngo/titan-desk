import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { cardSheet, type PayoutCard, type PayoutLine } from "../src/lib/payout/cards";
import { CARD_MAX_BYTES } from "../src/lib/payout/cardStyle";
import { cardJpeg } from "../src/lib/payout/serverImage";

/** The payout card picture drawn on the server (2026-12-12). Invented names, rates and amounts only. */

let n = 0;
const pl = (over: Partial<PayoutLine>): PayoutLine => ({
  id: `l${++n}`,
  ref: null,
  option: "Option A",
  section: "Install",
  description: "Install vinyl plank",
  area: "Main floor",
  uom: "sqft",
  qty: 400,
  rate: 2,
  cardRate: 2,
  on: true,
  scope: "Flooring",
  ...over,
});

const card: PayoutCard = {
  id: "c1",
  contractor: "Crew Example",
  note: "Bring the long level. Side door code is on the job page.\nCall the office if the subfloor needs more than a patch.",
  pushes: [],
  lines: [
    pl({}),
    pl({ section: "Moulding", description: "Install quarter round along every wall in the main floor and the hallway leading to the back door", area: "", uom: "lf", qty: 120, rate: 1.5 }),
    pl({ section: "Removal", description: "Remove carpet", area: "Basement", qty: 300, rate: 0.75 }),
    pl({ section: "Stairs", option: "Stairs", description: "Cap and riser", area: "", uom: "step", qty: 13, rate: 45, scope: "Stairs" }),
    pl({ description: "Not ticked", on: false }),
  ],
};

const sheet = cardSheet(card, { quoteNumber: "Q-1000", projectNumber: "PP-10", customer: "Pat Example", site: "1 Test St, Town", date: "Dec 12, 2026" });

describe("the payout card picture on the server", () => {
  const realFetch = globalThis.fetch;
  let network: string[] = [];
  beforeEach(() => {
    // The render must not reach the network (no font or emoji downloads). next/og loads its own wasm through fetch()
    // on a data: URL, which stays in the process and is let through.
    network = [];
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith("data:")) return realFetch(input, init);
      network.push(url);
      throw new Error("no network in the card render");
    }) as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("is a JPEG under the push limit, phone-shaped, drawn without the network", async () => {
    expect(sheet.groups.map((g) => g.option)).toEqual(["Flooring", "Stairs"]);
    const jpeg = await cardJpeg(sheet);
    expect([...jpeg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(jpeg.byteLength).toBeLessThan(CARD_MAX_BYTES);
    const { default: sharp } = await import("sharp");
    const meta = await sharp(jpeg).metadata();
    expect(meta.width).toBe(1080);
    expect(meta.height).toBeGreaterThan(0);
    expect(network).toEqual([]);
    if (process.env.CARD_JPEG_OUT) writeFileSync(process.env.CARD_JPEG_OUT, jpeg);
    console.log(`card jpeg: ${jpeg.byteLength} bytes, ${meta.width}x${meta.height}`);
  }, 30_000);

  it("leaves emoji out rather than fetching them", async () => {
    const jpeg = await cardJpeg({ ...sheet, note: "All good \u{1F44D}" });
    expect([...jpeg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(network).toEqual([]);
  }, 30_000);

  it("keeps the same size limit as the push", () => {
    const payouts = readFileSync(path.resolve(__dirname, "../src/lib/quotes/payouts.ts"), "utf8");
    const m = payouts.match(/const MAX_IMAGE_BYTES = ([\d_]+);/);
    expect(Number(m?.[1].replace(/_/g, ""))).toBe(CARD_MAX_BYTES);
  });
});
