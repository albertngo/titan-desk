import { describe, expect, it } from "vitest";
import { AUTOSAVE_AFTER_MS, AUTOSAVE_RETRY_MS, autosaveWords } from "../src/components/useAutosave";

/** Every panel on a quote saves like the editor (2026-12-11): same timing, same words. */
describe("autosave, as the editor does it", () => {
  it("waits 4 s after the last change, 30 s when offline", () => {
    expect(AUTOSAVE_AFTER_MS).toBe(4000);
    expect(AUTOSAVE_RETRY_MS).toBe(30_000);
  });

  it("says where the work is", () => {
    expect(autosaveWords({ state: "saving" }, true)).toBe("Saving…");
    expect(autosaveWords({ state: "idle" }, false)).toBe("No changes");
    expect(autosaveWords({ state: "idle" }, false, "Saved Dec 1")).toBe("Saved Dec 1");
    expect(autosaveWords({ state: "saved", at: "2026-12-11T15:04:00Z" }, false)).toMatch(/^Saved /);
    expect(autosaveWords({ state: "idle" }, true)).toBe("Unsaved changes");
    expect(autosaveWords({ state: "offline" }, true)).toBe("Offline: saves when you're back online");
    expect(autosaveWords({ state: "paused", conflict: true, message: "x", on: "" }, true)).toBe("Not saved: see below");
  });
});
