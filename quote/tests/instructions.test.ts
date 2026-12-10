import { describe, expect, it } from "vitest";
import { changeDetails, changesSince, parseSnapshot, serializeSnapshot, snapshotOf } from "@/lib/projectWeek/changes";
import { boardBlocks, buildBoard, instructionBlocks, messageText, nextWeek, type Job, type Member } from "@/lib/projectWeek/model";
import {
  cleanInstructions,
  emptyInstructions,
  instructionsFor,
  instructionsSig,
  MAX_ITEMS,
  MAX_TEXT,
  parseInstructions,
  scopeKey,
  scopeLines,
  serializeInstructions,
  taggedForInstaller,
} from "@/lib/instructions/model";

/** Special Instructions (Albert, 2026-12-10). Invented people, jobs and words only. */

const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const AH = A.replace(/-/g, "");
const J1 = "11111111-1111-1111-1111-111111111111";
const J2 = "22222222-2222-2222-2222-222222222222";

const copy = {
  options: [
    {
      sections: [
        { name: "Install", lines: [{ kind: "item", description: "Vinyl plank", note: "Main floor", optional: false }, { kind: "item", description: "Extra room", note: null, optional: true }] },
        { name: "Stairs", lines: [{ kind: "text", text: "A heading" }, { kind: "item", description: "Stair treads", note: null, optional: false }] },
      ],
    },
  ],
};

describe("the stored field", () => {
  it("round-trips, and anything the app didn't write reads as empty", () => {
    const raw = serializeInstructions(cleanInstructions({ lines: { k: "note" }, manual: [{ id: "m1", text: "Dog in the yard" }], pins: [{ photoId: "123" }] }), "staff@example.test", "2026-12-10T12:00:00Z");
    const back = parseInstructions(raw);
    expect(back.lines).toEqual({ k: "note" });
    expect(back.manual).toEqual([{ id: "m1", text: "Dog in the yard", installer: null }]);
    expect(back.pins).toEqual([{ photoId: "123", installer: null }]);
    expect(back.by).toBe("staff@example.test");
    expect(parseInstructions("hello")).toEqual(emptyInstructions());
    expect(parseInstructions('{"v":2}')).toEqual(emptyInstructions());
    expect(parseInstructions("")).toEqual(emptyInstructions());
  });

  it("drops blanks, caps text and counts, and refuses ids that aren't Titan Team ids or CompanyCam ids", () => {
    const c = cleanInstructions({
      lines: { a: "  ", b: "x".repeat(MAX_TEXT + 50) },
      manual: [{ text: " " }, { text: "keep", installer: { id: "not-an-id", name: "X" } }, { text: "for A", installer: { id: A, name: "Alex" } }],
      pins: [{ photoId: "abc" }, { photoId: "42" }, { photoId: 42 }],
    });
    expect(Object.keys(c.lines)).toEqual(["b"]);
    expect(c.lines.b.length).toBe(MAX_TEXT);
    expect(c.manual.map((m) => [m.text, m.installer])).toEqual([["keep", null], ["for A", { id: AH, name: "Alex" }]]);
    expect(c.pins).toEqual([{ photoId: "42", installer: null }]);
    const many = cleanInstructions({ manual: Array.from({ length: MAX_ITEMS + 5 }, (_, i) => ({ text: `t${i}` })) });
    expect(many.manual.length).toBe(MAX_ITEMS);
  });
});

describe("the accepted scope's lines", () => {
  it("lists the lines the customer took, keyed by section, description and room", () => {
    const lines = scopeLines(copy);
    expect(lines).toEqual([
      { key: scopeKey("Install", "Vinyl plank", "Main floor"), section: "Install", label: "Vinyl plank (Main floor)" },
      { key: scopeKey("Stairs", "Stair treads", null), section: "Stairs", label: "Stair treads" },
    ]);
    expect(scopeKey(" Install ", "Vinyl  Plank", "main floor")).toBe(scopeKey("install", "vinyl plank", "Main Floor"));
    expect(scopeLines(null)).toEqual([]);
  });
});

describe("what one installer sees", () => {
  const scope = scopeLines(copy);
  const stored = cleanInstructions({
    lines: { [scope[1].key]: "Keep the white risers", [scope[0].key]: "Reducer at the patio door", "gone|old line|": "Still say this" },
    manual: [{ id: "m1", text: "Use the front door" }, { id: "m2", text: "Bring nosing stock", installer: { id: A, name: "Alex" } }],
    pins: [{ photoId: "1" }, { photoId: "2", installer: { id: B, name: "Bo" } }],
  });
  const photos = [
    { id: "1", description: "Cracked subfloor by the fridge", tags: [] },
    { id: "2", description: null, tags: [] },
    { id: "3", description: "Tagged one", tags: ["Installer"] },
    { id: "4", description: "Not for installers", tags: ["Before"] },
  ];

  it("keeps the quote's order, words as typed, and a note whose line has gone", () => {
    const a = instructionsFor(stored, scope, photos, A);
    expect(a.quote).toEqual([
      { label: "Vinyl plank (Main floor)", text: "Reducer at the patio door" },
      { label: "Stair treads", text: "Keep the white risers" },
      { label: "old line", text: "Still say this" },
    ]);
  });

  it("shows shared items to everyone and a targeted one only to that installer", () => {
    const a = instructionsFor(stored, scope, photos, A);
    const b = instructionsFor(stored, scope, photos, B);
    expect(a.manual).toEqual(["Use the front door", "Bring nosing stock"]);
    expect(b.manual).toEqual(["Use the front door"]);
    expect(a.photos.map((p) => p.id)).toEqual(["1", "3"]);
    expect(b.photos).toEqual([{ id: "1", description: "Cracked subfloor by the fridge" }, { id: "2", description: null }, { id: "3", description: "Tagged one" }]);
    expect(a.count).toBe(3 + 2 + 2);
  });

  it("treats an installer tag as a pin for everyone, and shows a tagged and pinned photo once", () => {
    expect(taggedForInstaller({ tags: [" installer "] })).toBe(true);
    expect(taggedForInstaller({ tags: ["installers"] })).toBe(false);
    const both = instructionsFor(cleanInstructions({ pins: [{ photoId: "3" }] }), [], photos, A);
    expect(both.photos.map((p) => p.id)).toEqual(["3"]);
  });

  it("changes its fingerprint when the words change, and has none when empty", () => {
    const a = instructionsFor(stored, scope, photos, A);
    const edited = instructionsFor({ ...stored, manual: [{ id: "m1", text: "Use the side door", installer: null }] }, scope, photos, A);
    expect(instructionsSig(a)).not.toBe(instructionsSig(edited));
    expect(instructionsSig(instructionsFor(emptyInstructions(), [], [], A))).toBe("");
  });
});

describe("on the Project Week page and in the text", () => {
  const today = "2026-11-25";
  const week = nextWeek(today);
  const member = (id: string, name: string): Member => ({ id, name, phone: "+15550000000", channels: ["SMS"], groupId: null, boardUrl: null });
  const job = (id: string, extra: Partial<Job> = {}): Job => ({
    id,
    customer: "Pat Example",
    street: "1 Test St",
    city: "Testville",
    phone: null,
    type: "Flooring",
    start: "2026-12-01",
    end: null,
    contractors: [A, B],
    shareLink: null,
    ...extra,
  });
  const data = cleanInstructions({ manual: [{ id: "m1", text: "Use the front door" }, { id: "m2", text: "Alex only item", installer: { id: A, name: "Alex" } }] });
  const withInstr = job(J1, { instructions: { data, scope: [], photos: [{ id: "9", description: "Gas line here", tags: ["installer"] }] } });
  const board = (m: Member, jobs: Job[]) => buildBoard({ member: m, week, today, jobs, projects: new Map(), lines: [], openWorkOrders: [] });

  it("is a closed toggle after Work, labelled with its count, grouped and word for word", () => {
    const a = board(member(A, "Alex One"), [withInstr]);
    const blocks = instructionBlocks(a.jobs[0].instructions, new Map([["9", "upload-1"]]));
    expect(blocks).toHaveLength(1);
    const text = JSON.stringify(blocks);
    expect(text).toContain('"type":"toggle"');
    expect(text).toContain("Special instructions (3)");
    expect(text).toContain('"content":"Photos"');
    expect(text).toContain('"content":"Manual"');
    expect(text).not.toContain('"content":"Quote"');
    expect(text).toContain("upload-1");
    expect(text).toContain("Gas line here");
    expect(text).toContain("Alex only item");
    const page = JSON.stringify(boardBlocks(a, new Map(), "now"));
    expect(page.indexOf("Special instructions (3)")).toBeLessThan(page.indexOf("Payment type"));
    expect(page).not.toMatch(/[—–]/);
  });

  it("isn't there at all when a job has none, and never shows another installer's item", () => {
    expect(instructionBlocks(null)).toEqual([]);
    expect(JSON.stringify(boardBlocks(board(member(A, "Alex One"), [job(J2)]), new Map(), "now"))).not.toContain("Special instructions");
    const b = board(member(B, "Bo Two"), [withInstr]);
    expect(JSON.stringify(boardBlocks(b, new Map(), "now"))).not.toContain("Alex only item");
    expect(JSON.stringify(boardBlocks(b, new Map(), "now"))).toContain("Special instructions (2)");
  });

  it("shows a photo with no picture uploaded as its words only, and no description as (no description)", () => {
    const j = job(J1, { instructions: { data: cleanInstructions({ pins: [{ photoId: "5" }] }), scope: [], photos: [{ id: "5", description: null, tags: [] }] } });
    const text = JSON.stringify(boardBlocks(board(member(A, "Alex One"), [j]), new Map(), "now"));
    expect(text).toContain("(no description)");
    expect(text).not.toContain('"type":"image"');
  });

  it("flags the count of jobs in the text, never the instructions themselves", () => {
    const a = board(member(A, "Alex One"), [withInstr, job(J2)]);
    const t = messageText(a, "https://x.test/a");
    expect(t).toContain("1 job has special instructions. Check your page.");
    expect(t).not.toContain("front door");
    const two = board(member(A, "Alex One"), [withInstr, job(J2, { instructions: { data, scope: [], photos: [] } })]);
    expect(messageText(two, "https://x.test/a")).toContain("2 jobs have special instructions.");
    expect(messageText(board(member(A, "Alex One"), [job(J2)]), "https://x.test/a")).not.toContain("special instructions");
  });

  it("reads as a change in What changed, but an older snapshot with no instructions slot never does", () => {
    const before = board(member(A, "Alex One"), [withInstr]);
    const prev = snapshotOf(before);
    const edited = job(J1, { instructions: { data: cleanInstructions({ manual: [{ id: "m1", text: "Use the side door" }] }), scope: [], photos: [] } });
    const after = board(member(A, "Alex One"), [edited]);
    expect(changesSince(prev, snapshotOf(after), today)).toEqual(["Special instructions updated"]);
    expect(changeDetails(prev, after, today)).toEqual(["Pat, Testville: special instructions updated."]);
    // A snapshot kept before 2026-12-10 had six slots.
    const old = parseSnapshot(serializeSnapshot({ ...prev, j: Object.fromEntries(Object.entries(prev.j).map(([k, v]) => [k, v.slice(0, 6) as typeof v])) }))!;
    expect(changesSince(old, snapshotOf(after), today)).toEqual([]);
    expect(changeDetails(old, after, today)).toEqual([]);
  });
});
