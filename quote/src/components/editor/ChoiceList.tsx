"use client";

import { useState } from "react";
import { lineTotal, optionTotals, priceUsed } from "@/lib/calc";
import { money } from "@/lib/format";
import { altKey, choiceLabel, choiceLineOf, inSlot, MAX_CHOICES, slotsOf } from "@/lib/editor/choices";
import { installName, isLinkableInstall, methodLabel } from "@/lib/editor/links";
import { Info } from "../Info";
import { ProductInfo } from "./ProductInfo";
import { boxOf, fullBoxes, type EditorLine, type EditorOption } from "@/lib/editor/model";

/**
 * The floorings an option offers (Albert, 2026-11-26), under its lines in the editor: one row each with its rate, its
 * square feet in whole boxes (and a button to round up to the next box), the flooring's total and the option's total
 * with it. The first is the one the customer sees first. Pure display; every change goes through the editor's apply.
 *
 * Several installs (Albert, 2026-11-30: "multiple groups of multiple selects"): under each flooring line with choices, its
 * install's floorings (add one, stop offering one). With one install it is the one list it always was.
 *
 * Order by dragging (Albert, 2026-12-01: "I find it slightly confusing when ticking the 'shown first' moves the rows. Can
 * we not make the ordering of the flooring options a 'drag and droppable' instead. and no tick"): the top flooring is the
 * one shown first, and the customer sees them in this order. On a phone, where dragging is unreliable, ↑ and ↓ do it.
 * A name opens that flooring to edit, and Financials follow it, wherever it sits.
 */

/** Dragging rows into a new order: what is being dragged, and where it would land. */
function useDragOrder(keys: string[], onOrder: (keys: string[]) => void) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const moved = (from: string, to: string) => {
    const rest = keys.filter((k) => k !== from);
    const at = rest.indexOf(to) + (keys.indexOf(from) < keys.indexOf(to) ? 1 : 0);
    return [...rest.slice(0, at), from, ...rest.slice(at)];
  };
  const step = (key: string, by: -1 | 1) => {
    const i = keys.indexOf(key);
    const j = i + by;
    if (i < 0 || j < 0 || j >= keys.length) return;
    const next = [...keys];
    [next[i], next[j]] = [next[j], next[i]];
    onOrder(next);
  };
  // Only the handle starts a drag (Albert, 2026-12-01: "the dragging is only on the small symbol"); the row it belongs to
  // is what the pointer carries, and any row is where it can land.
  const handle = (key: string) => ({
    draggable: keys.length > 1,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", key);
      const li = (e.currentTarget as HTMLElement).closest("li");
      if (li) e.dataTransfer.setDragImage(li, 24, 20);
      setDragging(key);
    },
    onDragEnd: () => {
      setDragging(null);
      setOver(null);
    },
  });
  const row = (key: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragging) return;
      e.preventDefault();
      if (over !== key) setOver(key);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragging && dragging !== key) onOrder(moved(dragging, key));
      setDragging(null);
      setOver(null);
    },
    onDragEnd: () => {
      setDragging(null);
      setOver(null);
    },
  });
  const cls = (key: string) => [dragging === key ? "dragging" : "", over === key && dragging !== key ? "drop-here" : ""].filter(Boolean).join(" ");
  return { row, handle, cls, step };
}

function Handle({ name, first, last, onStep, drag }: { name: string; first: boolean; last: boolean; onStep: (by: -1 | 1) => void; drag: Record<string, unknown> }) {
  return (
    <span className="ed-choice-first ed-drag">
      <span className="ed-drag-h" aria-hidden title="Drag to reorder. The top one is shown first" {...drag}>
        ⠿
      </span>
      <span className="ed-choice-move">
        <button type="button" className="linkbtn" disabled={first} onClick={() => onStep(-1)} aria-label={`Move ${name} up`}>
          ↑
        </button>
        <button type="button" className="linkbtn" disabled={last} onClick={() => onStep(1)} aria-label={`Move ${name} down`}>
          ↓
        </button>
      </span>
    </span>
  );
}
/**
 * The install with this flooring, behind an (i) (Albert, 2026-12-01: "make it more of a hoverable eye for the install and
 * then the rates that are attached to this at the moment"): its name, method, glue and rate (no total), whether
 * the plank-width rule set the method or it was picked by hand. Nothing shows on the row itself.
 */
function InstallInfo({ l }: { l: EditorLine }) {
  const glue = l.description.split(" · ").find((p) => /^glue:/i.test(p.trim()));
  return (
    <Info label={`Install for this flooring: ${methodLabel(l)}`}>
      <span className="info-line">
        <b>{installName(l)}</b>
      </span>
      <span className="info-line">Method: {methodLabel(l)}</span>
      {glue && <span className="info-line">{glue.trim()}</span>}
      {/* The rate only (same day: "You don't have to give the total of the install"). */}
      <span className="info-line">
        Rate: {money(priceUsed(l))} / {l.uom ?? "sf"}
      </span>
    </Info>
  );
}

/**
 * A click anywhere on a flooring's row opens it to edit (Albert, 2026-12-01: "can a larger select box be used for selecting
 * when editing"), except on its own buttons (remove, round up, ↑ ↓) and the drag handle. The name stays a button for the
 * keyboard.
 */
const pick = (e: React.MouseEvent) => !(e.target as HTMLElement).closest("button, a, input, select, .ed-drag");

export function ChoiceList({
  options,
  editing,
  onEdit,
  discountRate,
  hstOf,
  boxSf,
  onOrder,
  onRemove,
  onRemoveAlt,
  onAdd,
  addWhy,
  slot,
  combos = true,
}: {
  /** The group, the lead first. */
  options: EditorOption[];
  /** The flooring open in the editor (2026-11-26): each is priced on its own, opened from here. */
  editing: string;
  onEdit: (optionId: string) => void;
  discountRate: number;
  hstOf: (o: EditorOption) => boolean;
  boxSf: Readonly<Record<string, number | null | undefined>>;
  /** The floorings in a new order, first shown first (2026-12-01): option ids with one install, else the set's keys. */
  onOrder: (slot: string, keys: string[]) => void;
  onRemove: (optionId: string) => void;
  /** Stop offering one flooring of an install's set (several installs, 2026-11-30). */
  onRemoveAlt: (slot: string, key: string) => void;
  onAdd: (slot: string) => void;
  /** Why another flooring can't be added to a set, or null. */
  addWhy: (slot: string) => string | null;
  /** The set shown here (several installs): the flooring line's install link. */
  slot: string;
  /** Show the combinations under it: the last set's list does. */
  combos?: boolean;
}) {
  const totals = options.map((o) => optionTotals(o.lines, discountRate, hstOf(o)).total);
  const slots = slotsOf(options);
  const multi = slots.length > 1;
  const lo = Math.min(...totals);
  const hi = Math.max(...totals);
  const set = multi ? (slots.find((x) => x.slot === slot) ?? slots[0]) : null;
  const drag = useDragOrder(set ? set.alts.map((a) => a.key) : options.map((o) => o.id), (keys) => onOrder(set ? set.slot : slot, keys));

  if (set) {
    // No pricing per combination (Albert, 2026-11-30); a name opens the flooring to edit (its rate), marked Editing.
    const install = options[0].lines.find((l) => l.link === set.slot && l.section !== "Materials");
    const why = addWhy(set.slot);
    const open = options.find((o) => o.id === editing) ?? options[0];
    const keyIn = (o: EditorOption, s: string) => { const l = inSlot(o, s); return l ? altKey(l) : ""; };
    /** The pick with `key` for this install and the open one's floorings for the others (else any pick with it). */
    const toEdit = (key: string) =>
      options.find((o) => keyIn(o, set.slot) === key && slots.every((x) => x.slot === set.slot || keyIn(o, x.slot) === keyIn(open, x.slot))) ?? options.find((o) => keyIn(o, set.slot) === key);
    return (
      <section className="ed-choices" data-choice-slot={set.slot} aria-label="Floorings the customer can choose for this install">
        <div className="ed-choices-h">
          <b>Floorings for {install ? installName(install) : "this install"}</b>
          <span className="faint">Drag ⠿ to order · the top one is shown first · click a flooring to edit it</span>
        </div>
        <ol className="ed-choices-l">
          {set.alts.map((a, i) => {
            const editingThis = keyIn(open, set.slot) === a.key;
            const target = toEdit(a.key);
            const inst = target?.lines.find((l) => l.link === set.slot && isLinkableInstall(l));
            return (
              <li
                key={a.key}
                {...drag.row(a.key)}
                onClick={(e) => !editingThis && target && pick(e) && onEdit(target.id)}
                className={[i === 0 ? "first" : "", editingThis ? "editing" : "pickable", drag.cls(a.key)].filter(Boolean).join(" ")}
              >
                <Handle name={a.line.description} first={i === 0} last={i === set.alts.length - 1} onStep={(by) => drag.step(a.key, by)} drag={drag.handle(a.key)} />
                <span className="ed-choice-n">
                  <span className="ed-choice-name">
                    {editingThis || !target ? (
                      <b>{a.line.description}</b>
                    ) : (
                      <button type="button" className="linkbtn" onClick={() => onEdit(target.id)} title="Edit this flooring's rate and see the quote with it">
                        {a.line.description}
                      </button>
                    )}
                    {i === 0 && <span className="chip">Shown first</span>}
                    {editingThis && <span className="chip ok">Editing</span>}
                    {a.line.sourceKind === "product" && a.line.sourceId && <ProductInfo recordId={a.line.sourceId} name={a.line.description} />}
                    {inst && <InstallInfo l={inst} />}
                  </span>
                  <small>
                    {money(priceUsed(a.line))} / {a.line.uom ?? "sf"}
                    {a.line.qty != null ? ` · ${Math.round(a.line.qty * 100) / 100} ${a.line.uom ?? "sf"}` : ""}
                  </small>
                </span>
                <span className="ed-choice-m">{money(lineTotal(a.line) ?? 0)}</span>
                <span />
                <button type="button" className="linkbtn ed-choice-x" onClick={() => onRemoveAlt(set.slot, a.key)} aria-label={`Stop offering ${a.line.description}`} title={set.alts.length > 1 ? "Stop offering this flooring" : "Stop offering choices for this install"}>
                  ×
                </button>
              </li>
            );
          })}
        </ol>
        {set.alts.length < MAX_CHOICES && (
          <button type="button" className="addrow" disabled={why !== null} title={why ?? undefined} onClick={() => onAdd(set.slot)}>
            + Offer another flooring for this install
          </button>
        )}
        {combos && <p className="note">Set a flooring&apos;s rate on its line, or leave the standard. A plank 7 in or wider gets glue assist on its install.</p>}
      </section>
    );
  }

  const boxes = options.map((o) => {
    const l = choiceLineOf(o);
    const box = l ? boxOf(l, boxSf) : null;
    return l && box ? fullBoxes(l, box) : null;
  });

  return (
    <section className="ed-choices" data-choice-slot={slot} aria-label="Floorings the customer can choose">
      <div className="ed-choices-h">
        <b>Floorings the customer can choose</b>
        {options.length > 1 && <span className="faint">Drag ⠿ to order · the top one is shown first</span>}
        <span className="faint">
          {options.length > 1 ? `Total ${money(lo)} to ${money(hi)}` : "Add a second flooring to offer a choice"}
        </span>
      </div>
      <ol className="ed-choices-l">
        {options.map((o, i) => {
          const l = choiceLineOf(o);
          const fb = boxes[i];
          const box = l ? boxOf(l, boxSf) : null;
          return (
            <li
              key={o.id}
              {...drag.row(o.id)}
              onClick={(e) => o.id !== editing && pick(e) && onEdit(o.id)}
              className={[i === 0 ? "first" : "", o.id === editing ? "editing" : "pickable", drag.cls(o.id)].filter(Boolean).join(" ")}
            >
              <Handle name={choiceLabel(o)} first={i === 0} last={i === options.length - 1} onStep={(by) => drag.step(o.id, by)} drag={drag.handle(o.id)} />
              <span className="ed-choice-n">
                <span className="ed-choice-name">
                  {o.id === editing ? (
                    <b>{choiceLabel(o)}</b>
                  ) : (
                    <button type="button" className="linkbtn" onClick={() => onEdit(o.id)} title="Open this flooring to edit its price">
                      {choiceLabel(o)}
                    </button>
                  )}
                  {i === 0 && <span className="chip">Shown first</span>}
                  {o.id === editing ? <span className="chip ok">Editing</span> : null}
                  {l?.sourceKind === "product" && l.sourceId && <ProductInfo recordId={l.sourceId} name={choiceLabel(o)} />}
                  {/* The plank-width rule (2026-11-30): this flooring's install has glue assist the others don't. */}
                  {(() => {
                    const inst = l?.link ? o.lines.find((x) => x.link === l.link && isLinkableInstall(x)) : undefined;
                    return inst ? <InstallInfo l={inst} /> : null;
                  })()}
                </span>
                <small>
                  {l ? `${money(priceUsed(l))} / ${l.uom ?? "sf"}` : ""}
                  {l?.qty != null ? ` · ${Math.round(l.qty * 100) / 100} ${l.uom ?? "sf"}` : ""}
                  {fb && box ? ` · ${Math.round(fb.boxes * 100) / 100} boxes of ${Math.round(box * 100) / 100} sf` : ""}

                </small>
              </span>
              <span className="ed-choice-m">{l ? money(lineTotal(l) ?? 0) : ""}</span>
              <span className="ed-choice-t">{money(totals[i])}</span>
              <button type="button" className="linkbtn ed-choice-x" onClick={() => onRemove(o.id)} aria-label={`Stop offering ${choiceLabel(o)}`} title={i === 0 && options.length > 1 ? "The next flooring is shown first instead" : "Stop offering this flooring"}>
                ×
              </button>
            </li>
          );
        })}
      </ol>
      {options.length < MAX_CHOICES && (
        <button type="button" className="addrow" onClick={() => onAdd(slot)}>
          + Offer another flooring
        </button>
      )}
      <p className="note">
        Drag to order: the top one is shown first. Click a flooring to edit its own price: its flooring line and its price card (discounts, accepted price)
        are its own. The square feet, waste and every other line are shared. A plank 7 in or wider gets glue assist on its install, on that flooring only.
      </p>
    </section>
  );
}
