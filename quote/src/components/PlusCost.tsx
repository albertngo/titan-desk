"use client";

import { useState } from "react";
import { addCostAction } from "@/app/actions/projectCost";
import { COST_CATEGORIES, COST_WHYS, plusCostProblem } from "@/lib/costs/plusCost";

/**
 * +Cost (Albert, 2026-12-02; vault 05_decisions/2026-12-02-quote-plus-cost-settings-list): one cost straight into the
 * project's Notion Project Costs, for spending the quote and Lightspeed never see. Shown only to people on Settings'
 * "+Cost" list. Nothing on the quote changes and nothing goes to the customer.
 */
export function PlusCost({ id, versionId, name }: { id: string; versionId: string; name: string }) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("Materials (External)");
  const [why, setWhy] = useState<string>("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const input = { amount: Number(amount.replace(/[$,\s]/g, "")), category, why: why || null, note };
  const problem = plusCostProblem(input);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    const r = await addCostAction(versionId, input).catch(() => ({ ok: false as const, message: "The cost couldn't be added. Try again." }));
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setAmount("");
      setNote("");
      setWhy("");
    }
  };
  return (
    <>
      <button type="button" className="btn small" popoverTarget={id}>
        +Cost
      </button>
      <div id={id} popover="auto" className="pj-pop pj-reqcard pj-co">
        <div className="pj-pop-h">
          <strong>Add a cost</strong>
          <span>{name}</span>
          <button type="button" className="pj-x" popoverTarget={id} popoverTargetAction="hide" aria-label="Close">
            ×
          </button>
        </div>
        <div className="pj-req-body">
          <p className="pj-test pj-info-note">Goes straight to this project&apos;s Notion Project Costs. The quote and the customer don&apos;t change.</p>
          <div className="pj-co-form">
            <div className="pj-co-nums">
              <label className="pj-req-as">
                <span className="k">Amount</span>
                <span className="qw-amt pre">
                  <span>$</span>
                  <input inputMode="decimal" autoFocus value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
                </span>
              </label>
              <label className="pj-req-as">
                <span className="k">Kind</span>
                <select className="pj-co-sec" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {COST_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="pj-req-as">
              <span className="k">Why</span>
              <select className="pj-co-sec" value={why} onChange={(e) => setWhy(e.target.value)}>
                <option value="">Planned cost</option>
                {COST_WHYS.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            </label>
            <label className="pj-req-as">
              <span className="k">What it was</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. OSB 5/8 x4, Home Depot" />
            </label>
          </div>
          {msg && (
            <p className={msg.ok ? "pj-ok" : "pj-bad"} role="status">
              {msg.text}
            </p>
          )}
        </div>
        <div className="pj-req-f">
          <button type="button" className="btn" popoverTarget={id} popoverTargetAction="hide">Close</button>
          <button type="button" className="btn primary" onClick={save} disabled={busy || problem !== null} title={problem ?? undefined}>
            {busy ? "Adding…" : "Add cost"}
          </button>
        </div>
      </div>
    </>
  );
}
