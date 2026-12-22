import { describe, expect, it } from "vitest";
import { camNeedsSite } from "../src/lib/link/camSite";

describe("a job's CompanyCam project follows its site (2026-12-22)", () => {
  const site = { address: "12 Example Crt", city: "Brampton" };

  it("updates a project with no address, another street or another city", () => {
    expect(camNeedsSite({ street: null, city: null }, site)).toBe(true);
    expect(camNeedsSite({ street: "40 Other Ave", city: "Brampton" }, site)).toBe(true);
    expect(camNeedsSite({ street: "12 Example Court", city: "Mississauga" }, site)).toBe(true);
    expect(camNeedsSite({ street: "12 Example Court", city: null }, site)).toBe(true);
  });

  it("leaves a project that already agrees, read loosely, and never blanks one", () => {
    expect(camNeedsSite({ street: "12 example court", city: "BRAMPTON" }, site)).toBe(false);
    expect(camNeedsSite({ street: "12 Example Crt.", city: "Brampton" }, { address: "12 Example Crt", city: null })).toBe(false);
    expect(camNeedsSite({ street: "40 Other Ave", city: "Brampton" }, { address: null, city: "Brampton" })).toBe(false);
    expect(camNeedsSite({ street: "40 Other Ave", city: "Brampton" }, { address: "  ", city: null })).toBe(false);
  });
});
