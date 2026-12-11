"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { saveInstructionsAction } from "@/app/q/[id]/actions";
import { AutosaveStatus, useAutosave } from "./useAutosave";
import { cleanInstructions, MAX_ITEMS, MAX_TEXT, parseInstructions, reviewState, taggedForInstaller, withEditorNotes, type ScopeLine, type Target } from "@/lib/instructions/model";

/**
 * The Instructions tab (Albert, 2026-12-10; vault `05_decisions/2026-12-10-special-instructions-panel`): what the
 * installers must know, collected while staff work the job. A note on any line of the accepted scope, manual items,
 * and the CompanyCam photos pinned for them (pinned here or on the Photos tab, or tagged "installer" in CompanyCam).
 * Each manual item and pinned photo can go to one installer on the job; left on Everyone, all of them see it.
 *
 * Kept on the quote, so an accepted version needs no new version. Staff only, never on the customer's copy. The
 * installer's Project Week page shows it word for word on its next rebuild. Saved with one button; refused if someone
 * else saved first.
 *
 * The review screen (Albert, 2026-12-10; vault `05_decisions/2026-12-10-special-instructions-capture-then-review`):
 * notes typed in the editor while drafting show here pre-filled (an edit here wins; emptying one keeps it off the
 * installer's page), notes for the crew from payout cards are manual items, and it reads top to bottom in the order the
 * installer reads it. Mark reviewed signs what they will get; any change after reads "Changed since reviewed".
 */

type Photo = { id: string; thumb: string; description: string | null; tags: string[] };
type Draft = { id: string; text: string; installer: string };
type PinDraft = { photoId: string; installer: string };

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const dirty0 = (draft: unknown, stored: Parameters<typeof cleanInstructions>[0]) => !sameJson(draft, cleanInstructions(stored));
const when = (iso: string) => new Date(iso).toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function nextId(items: Draft[]): string {
  let n = items.length + 1;
  while (items.some((d) => d.id === `m${n}`)) n++;
  return `m${n}`;
}

export function SpecialInstructions({
  quoteRecordId,
  raw,
  scope,
  team,
  teamError,
  photos,
  photosNote,
  accepted,
  fromEditor = {},
}: {
  quoteRecordId: string;
  raw: string;
  /** The accepted option's lines; empty before acceptance. */
  scope: ScopeLine[];
  /** Who an item can go to: Titan Team, as the Payouts tab lists them. */
  team: Target[];
  teamError: string | null;
  /** The job's CompanyCam photos, when the quote links a project and CompanyCam answered. */
  photos: Photo[] | null;
  photosNote: string | null;
  accepted: boolean;
  /** The editor's installer notes on the accepted lines, by scope key (2026-12-10). */
  fromEditor?: Record<string, string>;
}) {
  const [seen, setSeen] = useState(raw);
  const stored = useMemo(() => parseInstructions(seen), [seen]);
  const [lines, setLines] = useState<Record<string, string>>(stored.lines);
  const [manual, setManual] = useState<Draft[]>(() => stored.manual.map((m) => ({ id: m.id, text: m.text, installer: m.installer?.id ?? "" })));
  const [pins, setPins] = useState<PinDraft[]>(() => stored.pins.map((p) => ({ photoId: p.photoId, installer: p.installer?.id ?? "" })));
  const [cleared, setCleared] = useState<string[]>(stored.cleared);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState<string | null>(stored.at ? `Last saved by ${stored.by ?? "someone"}` : null);
  const [reviewing, startReview] = useTransition();

  const byId = useMemo(() => new Map(team.map((t) => [t.id.replace(/-/g, "").toLowerCase(), t])), [team]);
  const toTarget = (id: string): Target | null => (id ? (byId.get(id) ?? stored.manual.find((m) => m.installer?.id === id)?.installer ?? stored.pins.find((p) => p.installer?.id === id)?.installer ?? null) : null);
  const draft = useMemo(
    () =>
      cleanInstructions({
        lines,
        manual: manual.map((m) => ({ id: m.id, text: m.text, installer: toTarget(m.installer) })),
        pins: pins.map((p) => ({ photoId: p.photoId, installer: toTarget(p.installer) })),
        cleared,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, manual, pins, cleared, byId, stored],
  );
  // What the installers get: the editor's notes under this tab's own.
  const effective = withEditorNotes(draft, fromEditor);
  const review = dirty0(draft, stored) ? "unsaved" : reviewState({ ...effective, reviewed: stored.reviewed });
  // A line's box: this tab's note, else the editor's (unless emptied here). Typing the editor's own words back follows it again.
  const lineValue = (k: string) => lines[k] ?? (cleared.includes(k) ? "" : (fromEditor[k] ?? ""));
  const setLine = (k: string, v: string) => {
    const ed = fromEditor[k];
    setLines((l) => {
      const next = { ...l };
      if (ed !== undefined && v.trim() === ed.trim()) delete next[k];
      else next[k] = v;
      return next;
    });
    setCleared((c) => (ed !== undefined && !v.trim() ? [...new Set([...c, k])] : c.filter((x) => x !== k)));
  };
  const dirty = dirty0(draft, stored);

  /** The tab's drafts from what Airtable now holds. */
  const takeSaved = (raw: string) => {
    const back = parseInstructions(raw);
    setLines(back.lines);
    setManual(back.manual.map((m) => ({ id: m.id, text: m.text, installer: m.installer?.id ?? "" })));
    setPins(back.pins.map((p) => ({ photoId: p.photoId, installer: p.installer?.id ?? "" })));
    setCleared(back.cleared);
  };
  // Saves itself like the editor (Albert, 2026-12-11, `useAutosave`), keeping the last review as it was; Mark reviewed
  // stays a button, since it signs what the installers will get.
  const write = useCallback(
    async (next: typeof draft, current: () => boolean) => {
      const r = await saveInstructionsAction(quoteRecordId, seen, next, false);
      if (!r.ok) return r;
      setSeen(r.saved);
      if (current()) takeSaved(r.saved);
      setLabel("Saved just now");
      return { ok: true as const };
    },
    [quoteRecordId, seen],
  );
  const { auto, saving, error: autoError } = useAutosave({ value: draft, dirty, save: write, enabled: !reviewing });

  const photoById = useMemo(() => new Map((photos ?? []).map((p) => [p.id, p])), [photos]);
  const tagged = (photos ?? []).filter((p) => taggedForInstaller(p) && !pins.some((x) => x.photoId === p.id));
  const orphanKeys = Object.keys(lines).filter((k) => !scope.some((s) => s.key === k));
  const count = Object.values(effective.lines).length + draft.manual.length + draft.pins.length + tagged.length;

  // Installers already chosen on items, kept in the list even if Titan Team couldn't be read.
  const choices = useMemo(() => {
    const out = new Map(team.map((t) => [t.id.replace(/-/g, "").toLowerCase(), t.name]));
    for (const m of stored.manual) if (m.installer && !out.has(m.installer.id)) out.set(m.installer.id, m.installer.name);
    for (const p of stored.pins) if (p.installer && !out.has(p.installer.id)) out.set(p.installer.id, p.installer.name);
    return [...out.entries()];
  }, [team, stored]);
  const picker = (value: string, onChange: (v: string) => void, label: string) => (
    <select className="in si-who" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">Everyone on the job</option>
      {choices.map(([id, name]) => (
        <option key={id} value={id}>
          {name} only
        </option>
      ))}
    </select>
  );

  /** Mark reviewed (2026-12-10): saves what is on the tab and signs it, in one click. */
  function markReviewed() {
    setError(null);
    startReview(async () => {
      const r = await saveInstructionsAction(quoteRecordId, seen, draft, true);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setSeen(r.saved);
      takeSaved(r.saved);
      setLabel("Reviewed just now");
    });
  }


  return (
    <section className="card si" aria-labelledby="si-h">
      <div className="card-h" id="si-h">
        Special instructions
        <span className="right faint num">
          {count} for the installer{count === 1 ? "" : "s"}
        </span>
      </div>
      <div className="card-b si-body">
        <p className="faint si-intro">
          Everything the installers will get, in the order they read it: notes on the quote&apos;s lines (from the editor, or typed here),
          pinned photos, then your own items. It shows on their Project Week page word for word, in a Special instructions dropdown under
          Work. Check it over and mark it reviewed before the week goes out. Staff only: the customer never sees it.
        </p>

        <fieldset className="si-set" disabled={reviewing}>
          <legend className="si-h">From the quote</legend>
          {scope.length === 0 && orphanKeys.length === 0 ? (
            <p className="empty si-empty">{accepted ? "The accepted option has no lines to note." : "Line notes open once the customer accepts an option. Manual items and photos work now."}</p>
          ) : (
            <ol className="si-lines">
              {scope.map((s) => (
                <li key={s.key} className="si-line">
                  <label>
                    <span className="si-line-l">
                      <span className="faint">{s.section}</span> {s.label}
                      {fromEditor[s.key] !== undefined && lines[s.key] === undefined && !cleared.includes(s.key) && <span className="chip faint si-from">From the editor</span>}
                      {fromEditor[s.key] !== undefined && cleared.includes(s.key) && <span className="chip faint si-from">Editor note left off</span>}
                    </span>
                    <textarea
                      className="in si-text"
                      rows={lineValue(s.key) ? 2 : 1}
                      maxLength={MAX_TEXT}
                      placeholder="Note for the installer (optional)"
                      value={lineValue(s.key)}
                      onChange={(e) => setLine(s.key, e.target.value)}
                    />
                  </label>
                </li>
              ))}
              {orphanKeys.map((k) => (
                <li key={k} className="si-line si-orphan">
                  <label>
                    <span className="si-line-l">
                      <span className="chip warn">No longer on the contract</span> {k.split("|")[1] ?? k}
                    </span>
                    <textarea className="in si-text" rows={2} maxLength={MAX_TEXT} value={lines[k] ?? ""} onChange={(e) => setLines((l) => ({ ...l, [k]: e.target.value }))} />
                  </label>
                </li>
              ))}
            </ol>
          )}
        </fieldset>

        <fieldset className="si-set" disabled={reviewing}>
          <legend className="si-h">Photos</legend>
          <p className="faint si-intro">Pin a photo on the Photos tab, or tag it &ldquo;installer&rdquo; in CompanyCam. It goes first in the installer&apos;s job photos with its description, and their page points to it.</p>
          {photosNote && <p className="banner warn">{photosNote}</p>}
          {pins.length === 0 && tagged.length === 0 ? (
            <p className="empty si-empty">No photos pinned.</p>
          ) : (
            <ul className="si-photos">
              {pins.map((p) => {
                const ph = photoById.get(p.photoId);
                return (
                  <li key={p.photoId} className="si-photo">
                    {ph ? <img src={ph.thumb} alt={ph.description ?? "Pinned photo"} loading="lazy" referrerPolicy="no-referrer" /> : <span className="si-photo-x">Photo {p.photoId}</span>}
                    <span className="si-photo-d">{ph?.description ?? (ph ? "(no description)" : "Not on the CompanyCam project any more")}</span>
                    <div className="si-item-f">
                      {picker(p.installer, (v) => setPins((ps) => ps.map((x) => (x.photoId === p.photoId ? { ...x, installer: v } : x))), "Who this photo is for")}
                      <button type="button" className="iconbtn danger" title="Unpin" aria-label="Unpin this photo" onClick={() => setPins((ps) => ps.filter((x) => x.photoId !== p.photoId))}>
                        ✕
                      </button>
                    </div>
                  </li>
                );
              })}
              {tagged.map((p) => (
                <li key={p.id} className="si-photo">
                  <img src={p.thumb} alt={p.description ?? "Tagged photo"} loading="lazy" referrerPolicy="no-referrer" />
                  <span className="si-photo-d">{p.description ?? "(no description)"}</span>
                  <span className="chip faint">Tagged in CompanyCam, everyone</span>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <fieldset className="si-set" disabled={reviewing}>
          <legend className="si-h">Manual</legend>
          <p className="faint si-intro">Notes for the crew typed on a payout card land here, for that card&apos;s installer.</p>
          {teamError && <p className="banner warn">{teamError}</p>}
          {manual.length === 0 && <p className="empty si-empty">Nothing typed yet.</p>}
          <ul className="si-manual">
            {manual.map((m, i) => (
              <li key={m.id} className="si-item">
                <textarea
                  className="in si-text"
                  rows={2}
                  maxLength={MAX_TEXT}
                  aria-label={`Instruction ${i + 1}`}
                  placeholder="e.g. Dog in the backyard, use the front door"
                  value={m.text}
                  onChange={(e) => setManual((ms) => ms.map((x) => (x.id === m.id ? { ...x, text: e.target.value } : x)))}
                />
                <div className="si-item-f">
                  {picker(m.installer, (v) => setManual((ms) => ms.map((x) => (x.id === m.id ? { ...x, installer: v } : x))), `Who instruction ${i + 1} is for`)}
                  <button type="button" className="iconbtn danger" title="Remove" aria-label={`Remove instruction ${i + 1}`} onClick={() => setManual((ms) => ms.filter((x) => x.id !== m.id))}>
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="chip-btn" disabled={manual.length >= MAX_ITEMS} onClick={() => setManual((ms) => [...ms, { id: nextId(ms), text: "", installer: "" }])}>
            + Add instruction
          </button>
        </fieldset>

        {(error ?? autoError) && <p className="banner bad">{error ?? autoError}</p>}
        <div className="si-foot">
          <AutosaveStatus auto={auto} dirty={dirty} idleLabel={label} />
          <span className={`si-review si-review-${review}`} role="status">
            {review === "reviewed" && stored.reviewed
              ? `Reviewed by ${stored.reviewed.by} ${when(stored.reviewed.at)}`
              : review === "changed" && stored.reviewed
                ? `Changed since reviewed by ${stored.reviewed.by} ${when(stored.reviewed.at)}`
                : review === "never"
                  ? "Not reviewed yet"
                  : ""}
          </span>
          <button type="button" className="btn primary" disabled={saving || reviewing || review === "reviewed" || review === "empty"} onClick={markReviewed} title="Save and mark these as checked before the week is sent">
            {review === "reviewed" ? "✓ Reviewed" : "Save and mark reviewed"}
          </button>
        </div>
      </div>
    </section>
  );
}
