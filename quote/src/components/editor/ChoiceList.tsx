"use client";

import { lineTotal, optionTotals, priceUsed } from "@/lib/calc";
import { money } from "@/lib/format";
import { altKey, choiceLabel, choiceLineOf, inSlot, MAX_CHOICES, slotsOf } from "@/lib/editor/choices";
import { installName } from "@/lib/editor/links";
import { fullBoxes, type EditorOption } from "@/lib/editor/model";

/**
 * The floorings an option offers (Albert, 2026-11-26), under its lines in the editor: one row each with its rate, its
 * square feet in whole boxes (and a button to round up to the next box), the flooring's total and the option's total
 * with it. The first is the one the customer sees first. Pure display; every change goes through the editor's apply.
 *
 * Several installs (Albert, 2026-11-30: "multiple groups of multiple selects"): under each flooring line with choices, its
 * install's floorings (add one, stop offering one); under the last of them, every combination with its total, to open and
 * price on its own and to pick the one shown first. With one install it is the one list it always was.
 */
export function ChoiceList({
  options,
  editing,
  onEdit,
  discountRate,
  hstOf,
  boxSf,
  onShowFirst,
  onRemove,
  onRemoveAlt,
  onRound,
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
  onShowFirst: (optionId: string) => void;
  onRemove: (optionId: string) => void;
  /** Stop offering one flooring of an install's set (several installs, 2026-11-30). */
  onRemoveAlt: (slot: string, key: string) => void;
  onRound: (optionIds: string[]) => void;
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

  if (multi) {
    // No pricing per combination (Albert, 2026-11-30: "i jsut need to set the price rate or keep them at standard. No 'combo'
    // pricing for each flooring option"): no list of combinations. A flooring opens the combination with it and the open
    // one's other floorings, as the customer would pick them; its rate is the same in every combination with it.
    const set = slots.find((x) => x.slot === slot) ?? slots[0];
    const install = options[0].lines.find((l) => l.link === set.slot && l.section !== "Materials");
    const why = addWhy(set.slot);
    const open = options.find((o) => o.id === editing) ?? options[0];
    const openAt = options.indexOf(open);
    const keyIn = (o: EditorOption, s: string) => { const l = inSlot(o, s); return l ? altKey(l) : ""; };
    const withAlt = (key: string) =>
      options.find((o) => keyIn(o, set.slot) === key && slots.every((x) => x.slot === set.slot || keyIn(o, x.slot) === keyIn(open, x.slot))) ?? options.find((o) => keyIn(o, set.slot) === key);
    return (
      <section className="ed-choices" data-choice-slot={set.slot} aria-label="Floorings the customer can choose for this install">
        <div className="ed-choices-h">
          <b>Floorings for {install ? installName(install) : "this install"}</b>
          <span className="faint">The customer picks one for each install</span>
        </div>
        <ol className="ed-choices-l">
          {set.alts.map((a) => {
            const on = keyIn(open, set.slot) === a.key;
            const target = withAlt(a.key);
            const glue = target?.lines.some((l) => l.glueByWidth && l.link === set.slot);
            return (
              <li key={a.key} className={on ? "editing" : undefined}>
                <span />
                <span className="ed-choice-n">
                  <span className="ed-choice-name">
                    {on || !target ? (
                      <b>{a.line.description}</b>
                    ) : (
                      <button type="button" className="linkbtn" onClick={() => onEdit(target.id)} title="Open the quote with this flooring, the other installs as they are">
                        {a.line.description}
                      </button>
                    )}
                    {on && <span className="chip ok">Open</span>}
                    {glue && <span className="chip glue-chip auto" title="7 in or wider: its install is nailed with glue assist">Glue assist</span>}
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
        {combos && (
          <div className="ed-choices-h ed-combos-h">
            <span>
              Open: <b>{choiceLabel(open)}</b> · {money(totals[openAt])}
              {openAt === 0 ? (
                <>
                  {" · "}
                  <span className="chip">Shown first</span>
                </>
              ) : (
                <>
                  {" · "}
                  <button type="button" className="linkbtn" onClick={() => onShowFirst(open.id)}>
                    Show the customer this one first
                  </button>
                </>
              )}
            </span>
            <span className="faint">
              Total {money(lo)} to {money(hi)}
            </span>
          </div>
        )}
        {combos && (
          <p className="note">
            Click a flooring to open the quote with it. Set its rate on its line, or leave the standard: it is the same wherever that flooring is picked. Discounts
            are for the whole option, and work taken together gets the bundle discount. A plank 7 in or wider gets glue assist on its install.
          </p>
        )}
      </section>
    );
  }

  const boxes = options.map((o) => {
    const l = choiceLineOf(o);
    return l?.sourceId ? fullBoxes(l, boxSf[l.sourceId]) : null;
  });
  const roundable = options.filter((_, i) => boxes[i] && !boxes[i]!.whole).map((o) => o.id);

  return (
    <section className="ed-choices" data-choice-slot={slot} aria-label="Floorings the customer can choose">
      <div className="ed-choices-h">
        <b>Floorings the customer can choose</b>
        <span className="faint">
          {options.length > 1 ? `Total ${money(lo)} to ${money(hi)}` : "Add a second flooring to offer a choice"}
          {roundable.length > 1 && (
            <>
              {" · "}
              <button type="button" className="linkbtn" onClick={() => onRound(roundable)}>
                Round every flooring up to full boxes
              </button>
            </>
          )}
        </span>
      </div>
      <ol className="ed-choices-l">
        {options.map((o, i) => {
          const l = choiceLineOf(o);
          const fb = boxes[i];
          const box = l?.sourceId ? boxSf[l.sourceId] : null;
          return (
            <li key={o.id} className={[i === 0 ? "first" : "", o.id === editing ? "editing" : ""].filter(Boolean).join(" ") || undefined}>
              <label className="ed-choice-first" title="The flooring the customer sees first">
                <input type="radio" name={`first-${options[0].choiceGroup}`} checked={i === 0} onChange={() => onShowFirst(o.id)} aria-label={`Show ${choiceLabel(o)} first`} />
              </label>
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
                  {/* The plank-width rule (2026-11-30): this flooring's install has glue assist the others don't. */}
                  {o.lines.some((x) => x.glueByWidth) && <span className="chip glue-chip auto" title="7 in or wider: its install is nailed with glue assist">Glue assist</span>}
                </span>
                <small>
                  {l ? `${money(priceUsed(l))} / ${l.uom ?? "sf"}` : ""}
                  {l?.qty != null ? ` · ${Math.round(l.qty * 100) / 100} ${l.uom ?? "sf"}` : ""}
                  {fb && box ? ` · ${Math.round(fb.boxes * 100) / 100} boxes of ${Math.round(box * 100) / 100} sf` : ""}
                  {fb && !fb.whole && (
                    <>
                      {" · "}
                      <button type="button" className="linkbtn" onClick={() => onRound([o.id])}>
                        Round up to {fb.up} boxes
                      </button>
                    </>
                  )}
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
        Click a flooring to edit its own price: its flooring line and its price card (discounts, accepted price) are its own. The square feet, waste and every
        other line are shared, wherever you change them. A plank 7 in or wider gets glue assist on its install, on that flooring only.
      </p>
    </section>
  );
}
