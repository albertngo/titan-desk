"use client";

import { useState } from "react";
import { money, pct } from "@/lib/format";
import { UOMS, parseNum } from "@/lib/editor/model";
import { MIN_MARGIN_PCT } from "@/lib/pricing/discounts";
import { TYPED_LABELS, typedFormProblem, type TypedForm } from "@/lib/editor/typedLine";

/**
 * Type it in yourself, as a popup (Albert, 2026-12-06: "a more 'modal' method. popup. With 'Labor Cost, Material Cost'
 * 'Labor Price, Material Price' and its Contractor… so that we can properly give the item its proper cost"). The four
 * figures are per unit; the line then shows Labor + Material = unit in the editor, like an install's method + glue.
 * Costs and the contractor are staff only: in Customer view the popup asks for the prices alone.
 */
export function TypedLineModal({
  section,
  description,
  uom,
  contractors,
  contractor,
  costsShown,
  onAdd,
  onCancel,
}: {
  section: string;
  description: string;
  uom: string | null;
  /** Titan Team people who can do this work; empty = no contractor box (a material comes from us). */
  contractors: string[];
  contractor: string | null;
  costsShown: boolean;
  onAdd: (form: TypedForm) => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState<TypedForm>({
    description,
    uom,
    qty: 1,
    contractor: contractor && contractors.includes(contractor) ? contractor : null,
    labourCost: null,
    materialCost: null,
    labourPrice: null,
    materialPrice: null,
    costSource: "",
  });
  const [tried, setTried] = useState(false);
  const problem = typedFormProblem(f, costsShown);
  const set = (patch: Partial<TypedForm>) => setF((was) => ({ ...was, ...patch }));
  const num = (k: keyof typeof TYPED_LABELS) => (
    <input
      className="in num"
      inputMode="decimal"
      aria-label={TYPED_LABELS[k]}
      placeholder="0.00"
      value={f[k] === null ? "" : String(f[k])}
      onChange={(e) => set({ [k]: parseNum(e.target.value) } as Partial<TypedForm>)}
    />
  );
  const unitPrice = f.labourPrice === null && f.materialPrice === null ? null : (f.labourPrice ?? 0) + (f.materialPrice ?? 0);
  const unitCost = f.labourCost === null && f.materialCost === null ? null : (f.labourCost ?? 0) + (f.materialCost ?? 0);
  const qty = f.qty ?? 0;
  const margin = unitPrice && unitPrice > 0 && unitCost !== null ? ((unitPrice - unitCost) / unitPrice) * 100 : null;
  const u = f.uom || "unit";
  const submit = () => {
    setTried(true);
    if (!problem) onAdd(f);
  };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={`Type a line in ${section}`} onClick={onCancel} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <form
        className="modal-card typed-m"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="card-h">
          Type a line · {section}
          <button type="button" className="linkbtn right" onClick={onCancel}>
            Cancel
          </button>
        </div>
        <div className="card-b">
          <label className="tm-f">
            <span>Description</span>
            <input className="in" autoFocus value={f.description} maxLength={300} placeholder="Describe the work" onChange={(e) => set({ description: e.target.value })} />
          </label>
          <div className="tm-row">
            <label className="tm-f">
              <span>Quantity</span>
              <input className="in num" inputMode="decimal" value={f.qty === null ? "" : String(f.qty)} onChange={(e) => set({ qty: parseNum(e.target.value) })} />
            </label>
            <label className="tm-f">
              <span>Unit</span>
              <select className="in" value={f.uom ?? ""} onChange={(e) => set({ uom: e.target.value || null })}>
                <option value="">unit</option>
                {UOMS.map((x) => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </label>
            {costsShown && contractors.length > 0 && (
              <label className="tm-f tm-crew">
                <span>Contractor</span>
                <select className="in" value={f.contractor ?? ""} onChange={(e) => set({ contractor: e.target.value || null })}>
                  <option value="">None (Titan)</option>
                  {contractors.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {/* Per unit, labour and material apart; the unit is their sum, never typed. */}
          <table className="tm-grid">
            <thead>
              <tr>
                <th>Per {u}</th>
                {costsShown && <th className="r">Our cost</th>}
                <th className="r">Customer price</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Labor</th>
                {costsShown && <td className="r">{num("labourCost")}</td>}
                <td className="r">{num("labourPrice")}</td>
              </tr>
              <tr>
                <th>Material</th>
                {costsShown && <td className="r">{num("materialCost")}</td>}
                <td className="r">{num("materialPrice")}</td>
              </tr>
              <tr className="tm-sum">
                <th>Line ({qty} {u})</th>
                {costsShown && <td className="r">{unitCost === null ? "-" : money(unitCost * qty)}</td>}
                <td className="r">{unitPrice === null ? "-" : money(unitPrice * qty)}</td>
              </tr>
            </tbody>
          </table>
          {/* Note / source (Albert, 2026-12-06): where the cost came from. Internal only, never on the customer's copy. */}
          {costsShown && (
            <label className="tm-f">
              <span>Note / source of the cost · internal only</span>
              <textarea
                className="in tm-src"
                rows={2}
                maxLength={1000}
                placeholder="Supplier quote, invoice, link, who priced it…"
                value={f.costSource ?? ""}
                onChange={(e) => set({ costSource: e.target.value })}
              />
            </label>
          )}
          {costsShown && margin !== null && (
            <p className="tm-margin">
              <span className={`chip ${margin < MIN_MARGIN_PCT ? "warn" : "good"}`}>{pct(margin, 1)} margin</span>
            </p>
          )}
          {tried && problem && (
            <p className="sand-flag" role="status">
              {problem}
            </p>
          )}
          <div className="hst-all-acts">
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn primary">
              Add line
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
