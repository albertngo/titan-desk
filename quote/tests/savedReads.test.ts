import { describe, expect, it } from "vitest";
import { clearSaved, keepSaved, loadSaved, SAVED_MAX_MS } from "@/lib/device/savedReads";

/** A Storage stand-in, invented data only. */
function mem(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe("reads saved on this computer (2026-12-06)", () => {
  const t0 = Date.parse("2026-12-06T15:00:00Z");

  it("gives back a kept read with its time", () => {
    const s = mem();
    keepSaved("appts", { ok: true, n: 3 }, t0, s);
    expect(loadSaved("appts", t0 + 60_000, s)).toEqual({ at: t0, data: { ok: true, n: 3 } });
    expect(loadSaved("projects", t0, s)).toBeNull();
  });

  it("ignores a copy older than seven days, or one from the future", () => {
    const s = mem();
    keepSaved("projects", { ok: true }, t0, s);
    expect(loadSaved("projects", t0 + SAVED_MAX_MS, s)).not.toBeNull();
    expect(loadSaved("projects", t0 + SAVED_MAX_MS + 1, s)).toBeNull();
    expect(loadSaved("projects", t0 - 10 * 60_000, s)).toBeNull();
  });

  it("ignores what it can't read, and never throws when storage is off or full", () => {
    const s = mem();
    s.setItem("quote-saved:appts", "{not json");
    expect(loadSaved("appts", t0, s)).toBeNull();
    s.setItem("quote-saved:appts", JSON.stringify({ version: 0, at: t0, data: {} }));
    expect(loadSaved("appts", t0, s)).toBeNull();
    expect(loadSaved("appts", t0, null)).toBeNull();
    const full = { ...mem(), setItem: () => { throw new Error("quota"); } } as unknown as Storage;
    expect(() => keepSaved("appts", { ok: true }, t0, full)).not.toThrow();
  });

  it("signing out wipes every saved read and nothing else", () => {
    const s = mem();
    keepSaved("appts", { ok: true }, t0, s);
    keepSaved("projects", { ok: true }, t0, s);
    s.setItem("quote-blend:v1", "[]");
    clearSaved(s);
    expect(s.length).toBe(1);
    expect(s.getItem("quote-blend:v1")).toBe("[]");
  });
});
