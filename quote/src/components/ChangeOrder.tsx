"use client";

import { useState } from "react";
import { addCostAction, changeCostAction, costAllowedAction, existingCostsAction } from "@/app/actions/projectCost";
import { coCreditLinesAction, coPackCheckAction, coPicksAction, quickChangeAction } from "@/app/actions/quickChange";
import type { PackCheck } from "@/lib/change/coReturn";
import { COST_CATEGORIES, COST_WHYS, costFixProblem, plusCostProblem, type PlusCost } from "@/lib/costs/plusCost";
import type { CostOnFile } from "@/lib/quotes/changesLoad";
import { coLineAmount } from "@/lib/calc";
import { CO_SECTIONS, creditTakeOff, returnPost, type CoKind, type CoLine, type CreditLine } from "@/lib/change/quick";
import { UOMS } from "@/lib/editor/model";
import type { CoPick } from "@/lib/quotes/quickChange";
import { money as cad } from "@/lib/format";

/** How a price reads against its unit: "each", "flat", else "per sqft", "per steps"… */
const perWords = (u: string) => (u === "each" || u === "flat" ? u : `per ${u}`);
/** The card's tabs: the three kinds of change line, and Cost (2026-12-06), which never goes on the change. */
type Tab = CoKind | "cost";
const KIND_WORDS: Record<Tab, string> = { work: "Work", credit: "Credit", discount: "Discount", cost: "Cost" };

/**
 * +C/O, the quick change order (Albert, 2026-11-27: "make the Change wording to +C/O"; the mockup's card). Three kinds
 * since 2026-12-02 (vault 05_decisions/2026-12-02-quote-change-order-kinds):
 * - Work: search the Rate Card and pick (price and cost from the card), or type it in yourself with what it costs us.
 * - Credit: lower a line on the contract (flooring by whole boxes coming back, work by its own unit), or type one in for
 *   anything not on the contract; always with a reason. Boxes coming back give a ready RETURN post for the group.
 * - Discount: money off with no cost, and the reason in our words; the customer reads "Discount · reason".
 * Saved as a draft on the change (the open one, else the next), to review and send for the record on the quote page.
 * - Cost (2026-12-06, vault 05_decisions/2026-12-06-quote-plus-cost-folded-into-co; was the +Cost button): a cost the quote
 *   and Lightspeed never see, straight into the project's Notion Project Costs on save. Never on the change and never seen
 *   by the customer; a C/O of costs alone saves no draft. No labor (payout cards carry it). Every quoter
 *   since 2026-12-06 (vault 05_decisions/2026-12-06-quote-cost-open-to-all-quoters), and each shows who added it.
 */
export function ChangeOrder({ id, versionId, name, paid, refNo }: { id: string; versionId: string; name: string; paid: number | null; refNo?: string | null }) {
  const [picks, setPicks] = useState<CoPick[] | null>(null);
  const [credits, setCredits] = useState<CreditLine[] | null>(null);
  // The pack check (2026-12-06): undefined until asked, null when it can't be told.
  const [pack, setPack] = useState<PackCheck | null | undefined>(undefined);
  const [lines, setLines] = useState<CoLine[]>([]);
  const [tab, setTab] = useState<Tab>("work");
  const kind: CoKind = tab === "cost" ? "work" : tab;
  const [canCost, setCanCost] = useState(false);
  const [costs, setCosts] = useState<PlusCost[]>([]);
  const [costAmt, setCostAmt] = useState("");
  const [category, setCategory] = useState<string>("Materials (External)");
  const [why, setWhy] = useState("");
  const [note, setNote] = useState("");
  // What's already in Project Costs (2026-12-06): undefined until the Cost tab opens, null when it can't be read.
  const [onFile, setOnFile] = useState<CostOnFile[] | null | undefined>(undefined);
  // Fix and Remove (2026-12-07): one line open at a time.
  const [edit, setEdit] = useState<{ id: string; mode: "fix" | "remove"; amount: string; category: string; why: string; note: string; reason: string } | null>(null);
  const [editMsg, setEditMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const readOnFile = () => {
    setOnFile(undefined);
    existingCostsAction(versionId).then(setOnFile).catch(() => setOnFile(null));
  };
  const startEdit = (c: CostOnFile, mode: "fix" | "remove") => {
    setEditMsg(null);
    setEdit({ id: c.id!, mode, amount: c.cost !== null ? String(c.cost) : "", category: c.category ?? "Other", why: c.why ?? "", note: c.note, reason: "" });
  };
  const editing = (c: CostOnFile) => (edit && edit.id === c.id ? edit : null);
  const fixProblem = (c: CostOnFile) =>
    !edit ? "Nothing to fix." : costFixProblem({ amount: n(edit.amount), category: edit.category, why: edit.why || null, note: edit.note, reason: edit.reason }, { amount: c.cost, category: c.category, why: c.why, note: c.note });
  const sendEdit = async () => {
    if (!edit) return;
    setBusy(true);
    setEditMsg(null);
    const change = edit.mode === "remove" ? { kind: "remove" as const, reason: edit.reason } : { kind: "fix" as const, fix: { amount: n(edit.amount), category: edit.category, why: edit.why || null, note: edit.note, reason: edit.reason } };
    const r = await changeCostAction(versionId, edit.id, change).catch(() => ({ ok: false as const, message: "The cost couldn't be changed. Try again." }));
    setBusy(false);
    setEditMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setEdit(null);
      readOnFile();
    }
  };
  const [section, setSection] = useState<string>("Install");
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<CoPick | null>(null);
  const [lower, setLower] = useState<CreditLine | null>(null);
  const [typing, setTyping] = useState(false);
  const [item, setItem] = useState("");
  const [qty, setQty] = useState("1");
  const [rate, setRate] = useState("");
  const [cost, setCost] = useState("");
  const [unit, setUnit] = useState<string>("each");
  const [reason, setReason] = useState("");
  const [ownPrice, setOwnPrice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; versionId?: string; posts?: { text: string; what: string; sale: string | null; why: string | null }[] } | null>(null);
  const load = () => {
    if (!picks) coPicksAction().then(setPicks).catch(() => setPicks([]));
    if (!credits) coCreditLinesAction(versionId).then(setCredits).catch(() => setCredits([]));
    if (!canCost) costAllowedAction().then(setCanCost).catch(() => setCanCost(false));
  };
  const reset = () => {
    setQ("");
    setPick(null);
    setLower(null);
    setTyping(false);
    setItem("");
    setQty("1");
    setRate("");
    setCost("");
    setUnit("each");
    setOwnPrice(false);
  };
  const choose = (k: Tab) => {
    setTab(k);
    if (k === "cost" && onFile === undefined) readOnFile();
    if (k === "credit" && pack === undefined) {
      setPack(null);
      coPackCheckAction(versionId).then(setPack).catch(() => setPack(null));
    }
    reset();
    setReason("");
  };
  const pickWork = (p: CoPick) => {
    setPick(p);
    setTyping(false);
    setItem(p.label);
    setQty("1");
    setRate(p.rate !== null ? String(p.rate) : "");
    setOwnPrice(p.rate === null);
    if (p.stairs) setSection("Stairs");
  };
  const pickLine = (c: CreditLine) => {
    setLower(c);
    setTyping(false);
    setQty("1");
  };
  const typeIt = () => {
    setPick(null);
    setLower(null);
    setTyping(true);
    setItem(q.trim());
    setQty("1");
    setRate("");
  };
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (s: string) => words.every((w) => s.toLowerCase().includes(w));
  const foundWork = words.length === 0 ? [] : (picks ?? []).filter((p) => matches(p.label)).slice(0, 30);
  const foundLines = (credits ?? []).filter((c) => matches(`${c.sku ?? ""} ${c.description} ${c.option} ${c.section}`)).slice(0, 30);
  /** A boxed line on or off the job's Lightspeed pack (vault 05_decisions/2026-12-06-co-credit-sku-and-pack-check). */
  const packNote = (c: CreditLine) => {
    const m = pack?.marks[c.key];
    if (!m) return null;
    const sale = pack?.pack ? ` ${pack.pack}` : "";
    if (m === "on") return <span className="mt pack on">On the pack{sale}</span>;
    if (m === "off") return <span className="mt pack off">Not on the pack{sale}: no return will be parked. Check it&apos;s the right product.</span>;
    return <span className="mt pack">No Lightspeed id in the catalogue, so no return will be parked</span>;
  };
  const skuFor = (l: CoLine) => (l.target ? credits?.find((c) => c.key === l.target!.key)?.sku ?? null : null);
  const n = (s: string) => Number(s.replace(/[$,\s]/g, ""));
  const boxed = !!lower?.boxSf;
  const off = lower ? creditTakeOff(lower, boxed ? { boxes: n(qty), qty: null } : { boxes: null, qty: n(qty) }) : null;

  const open = kind === "discount" || typing || pick !== null || lower !== null;
  const draft: CoLine | null = !open
    ? null
    : kind === "discount"
      ? { kind, section: "Other", entryKey: null, description: "Discount", qty: 1, uom: "flat", rate: n(rate), ourCost: null, reason, target: null }
      : lower
        ? { kind: "credit", section: lower.section, entryKey: null, description: lower.description, qty: off?.billed ?? 0, uom: lower.uom, rate: lower.price, ourCost: null, reason, target: { key: lower.key, boxes: boxed ? n(qty) : null, qty: boxed ? null : n(qty) } }
        : { kind, section, entryKey: kind === "work" && pick ? pick.key : null, description: item.trim(), qty: n(qty), uom: pick ? pick.uom : unit, rate: n(rate), ourCost: cost.trim() === "" ? null : n(cost), reason, target: null };
  const draftOk = (() => {
    if (!draft) return false;
    if (kind !== "work" && !reason.trim()) return false;
    if (kind === "discount") return draft.rate > 0;
    if (lower) return !!off && (!boxed || Number.isInteger(n(qty)));
    if (!draft.description || !(draft.qty > 0) || !(draft.rate > 0)) return false;
    if (kind === "work" && !pick) return draft.ourCost !== null && draft.ourCost >= 0;
    return draft.ourCost === null || draft.ourCost >= 0;
  })();
  const add = () => {
    if (!draft || !draftOk) return;
    setLines((ls) => [...ls, draft]);
    reset();
    setReason("");
    setMsg(null);
  };
  const costDraft: PlusCost = { amount: n(costAmt), category, why: why || null, note };
  const costProblem = plusCostProblem(costDraft);
  /** A cost already on file, or already on the card, for the same amount: shown, never blocking. */
  const twin =
    costProblem === null
      ? (onFile ?? []).find((c) => !c.removed && c.cost !== null && Math.abs(c.cost - costDraft.amount) < 0.005)?.name ??
        costs.find((c) => Math.abs(c.amount - costDraft.amount) < 0.005)?.note ??
        null
      : null;
  const addCost = () => {
    if (costProblem) return;
    setCosts((cs) => [...cs, { ...costDraft, note: note.trim() }]);
    setCostAmt("");
    setWhy("");
    setNote("");
    setMsg(null);
  };
  const costTotal = costs.reduce((a, c) => a + c.amount, 0);
  /** The costs to Notion one by one; the ones that fail stay on the card to try again. */
  const saveCosts = async (): Promise<{ added: number; failed: string | null }> => {
    let added = 0;
    const left: PlusCost[] = [];
    let failed: string | null = null;
    for (const c of costs) {
      const r = await addCostAction(versionId, c).catch(() => ({ ok: false as const, message: "The cost couldn't be added. Try again." }));
      if (r.ok) added++;
      else {
        left.push(c);
        failed ??= r.message;
      }
    }
    setCosts(left);
    if (added > 0) readOnFile();
    return { added, failed };
  };
  const costWords = (added: number) => (added === 0 ? "" : ` ${added === 1 ? "1 cost" : `${added} costs`} added to the project's Notion Project Costs.`);
  const total = lines.reduce((a, l) => a + coLineAmount(l), 0);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    if (lines.length === 0) {
      // Costs alone: nothing goes on the change and nothing to send.
      const c = await saveCosts();
      setBusy(false);
      return setMsg(c.failed ? { ok: false, text: `${c.failed}${costWords(c.added)}` } : { ok: true, text: `${costWords(c.added).trim()} The quote and the customer don't change.` });
    }
    const r = await quickChangeAction(versionId, { lines }).catch(() => ({ ok: false as const, message: "The C/O couldn't be saved. Try again, or use the full editor." }));
    if (!r.ok) {
      setBusy(false);
      return setMsg({ ok: false, text: r.message });
    }
    const c = costs.length ? await saveCosts() : { added: 0, failed: null };
    setBusy(false);
    setLines([]);
    setCredits(null);
    const was = r.before !== null ? `${cad(r.before)} to ` : "";
    const left = paid !== null ? `; final payment now ${cad(Math.max(0, r.after - paid))}` : "";
    // A parked Lightspeed return sale when Settings has it on (2026-12-06), else the post to copy.
    const posts = r.returns.map((x) => ({ text: returnPost(refNo ?? null, name, x.boxes, x.what), what: x.what, sale: x.sale, why: x.why }));
    const costNote = c.failed ? ` The costs left on the card weren't added: ${c.failed}` : costWords(c.added);
    setMsg({ ok: !c.failed, versionId: r.versionId, posts, text: `Saved on the change as a draft: contract ${was}${cad(r.after)}, HST in${left}. Review it and send it for the record.${costNote}` });
  };
  const copy = (t: string) => navigator.clipboard?.writeText(t).catch(() => undefined);

  const label = (l: CoLine) => (l.kind === "discount" ? `Discount · ${l.reason}` : l.kind === "credit" ? `Credit: ${l.description}` : l.description);
  const detail = (l: CoLine) =>
    l.kind === "discount"
      ? "no cost"
      : l.target
        ? `${skuFor(l) ? `${skuFor(l)} · ` : ""}${l.target.boxes ? `${l.target.boxes} ${l.target.boxes === 1 ? "box" : "boxes"} back` : `${l.target.qty} ${l.uom ?? ""} less`} · ${l.reason}`
        : `${l.section} · ${l.qty} ${l.uom ?? ""} × ${cad(l.rate)}${l.ourCost !== null ? ` · our cost ${cad(l.ourCost)}` : ""}${l.reason ? ` · ${l.reason}` : ""}`;

  return (
    <>
      <button type="button" className="btn small" popoverTarget={id} onClick={load}>
        +C/O
      </button>
      <div id={id} popover="auto" className="pj-pop pj-reqcard pj-co">
        <div className="pj-pop-h">
          <strong>Change order</strong>
          <span>{name}</span>
          <button type="button" className="pj-x" popoverTarget={id} popoverTargetAction="hide" aria-label="Close">
            ×
          </button>
        </div>
        <div className="pj-req-body">
          {tab !== "cost" && <p className="pj-test pj-info-note">Changes after the yes are taken as accepted and sent for the record. Talk it through with the customer first.</p>}
          <div className="pj-co-form">
            <div className="pj-co-top">
              <div role="group" aria-label="Kind of line" className="pj-co-kind">
                {(canCost ? (["work", "credit", "discount", "cost"] as const) : (["work", "credit", "discount"] as const)).map((k) => (
                  <button key={k} type="button" className="ql-f" aria-pressed={tab === k} onClick={() => choose(k)}>{KIND_WORDS[k]}</button>
                ))}
              </div>
              {tab !== "cost" && kind !== "discount" && !lower && (
                <select className="pj-co-sec" aria-label="Section" value={section} onChange={(e) => setSection(e.target.value)}>
                  {CO_SECTIONS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              )}
            </div>

            {tab === "cost" && (
              <>
                <p className="pj-test pj-info-note">Goes straight to this project&apos;s Notion Project Costs when you save. Not on the change; the customer doesn&apos;t see it. Labor goes through payout cards.</p>
                <div className="pj-co-nums">
                  <label className="pj-req-as">
                    <span className="k">Amount</span>
                    <span className="qw-amt pre">
                      <span>$</span>
                      <input inputMode="decimal" autoFocus value={costAmt} placeholder="0.00" onChange={(e) => setCostAmt(e.target.value)} />
                    </span>
                  </label>
                  <label className="pj-req-as">
                    <span className="k">Kind</span>
                    <select className="pj-co-sec" value={category} onChange={(e) => setCategory(e.target.value)}>
                      {COST_CATEGORIES.map((x) => (
                        <option key={x}>{x}</option>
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
                <div className="pj-co-onfile">
                  <span className="k">Already on this project</span>
                  {onFile === undefined ? (
                    <p className="faint">Reading Notion Project Costs…</p>
                  ) : onFile === null ? (
                    <p className="faint">Couldn&apos;t read Notion Project Costs. Check there before adding.</p>
                  ) : onFile.length === 0 ? (
                    <p className="faint">No costs on this project in Notion yet.</p>
                  ) : (
                    <ul>
                      {onFile.map((c, i) => {
                        const e = editing(c);
                        const fp = e?.mode === "fix" ? fixProblem(c) : null;
                        return (
                          <li key={c.id ?? i} className={c.removed ? "removed" : undefined}>
                            <div className="row">
                              <span className="what">
                                <span>{c.name}</span>
                                <span className="faint">{[c.on, c.category, c.why ?? (c.made === "outside" ? "Bought outside" : c.made === "added" ? "Planned cost" : "From Notion"), c.by ? `by ${c.by}` : null].filter(Boolean).join(" · ")}</span>
                              </span>
                              <span className="amt">{c.cost !== null ? cad(c.cost) : c.quoted !== null ? `${cad(c.quoted)} quoted` : ""}</span>
                              {c.canChange && !e && (
                                <span className="acts">
                                  <button type="button" className="linkbtn" onClick={() => startEdit(c, "fix")}>Fix</button>
                                  <button type="button" className="linkbtn" onClick={() => startEdit(c, "remove")}>Remove</button>
                                </span>
                              )}
                            </div>
                            {e && (
                              <div className="pj-co-fix">
                                {e.mode === "fix" && (
                                  <>
                                    <div className="pj-co-nums">
                                      <label className="pj-req-as">
                                        <span className="k">Amount</span>
                                        <span className="qw-amt pre">
                                          <span>$</span>
                                          <input inputMode="decimal" value={e.amount} onChange={(ev) => setEdit({ ...e, amount: ev.target.value })} />
                                        </span>
                                      </label>
                                      <label className="pj-req-as">
                                        <span className="k">Kind</span>
                                        <select className="pj-co-sec" value={e.category} onChange={(ev) => setEdit({ ...e, category: ev.target.value })}>
                                          {COST_CATEGORIES.map((x) => (
                                            <option key={x}>{x}</option>
                                          ))}
                                        </select>
                                      </label>
                                    </div>
                                    <label className="pj-req-as">
                                      <span className="k">Why</span>
                                      <select className="pj-co-sec" value={e.why} onChange={(ev) => setEdit({ ...e, why: ev.target.value })}>
                                        <option value="">Planned cost</option>
                                        {COST_WHYS.map((w) => (
                                          <option key={w}>{w}</option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="pj-req-as">
                                      <span className="k">What it was</span>
                                      <input value={e.note} onChange={(ev) => setEdit({ ...e, note: ev.target.value })} />
                                    </label>
                                  </>
                                )}
                                {e.mode === "remove" && <p className="faint">Sets it to {cad(0)} in Notion and keeps the line, with your reason on it.</p>}
                                <label className="pj-req-as">
                                  <span className="k">{e.mode === "fix" ? "Why it's being fixed" : "Why it's being removed"}</span>
                                  <input autoFocus value={e.reason} onChange={(ev) => setEdit({ ...e, reason: ev.target.value })} placeholder={e.mode === "fix" ? "e.g. Typo, the receipt says $95" : "e.g. Added twice"} />
                                </label>
                                <div className="pj-co-act">
                                  <button type="button" className="linkbtn" onClick={() => setEdit(null)}>Cancel</button>
                                  {e.mode === "fix" ? (
                                    <button type="button" className="btn" onClick={sendEdit} disabled={busy || fp !== null} title={fp ?? undefined}>{busy ? "Saving…" : "Save fix"}</button>
                                  ) : (
                                    <button type="button" className="btn danger" onClick={sendEdit} disabled={busy || !e.reason.trim()}>{busy ? "Removing…" : `Remove ${c.cost !== null ? cad(c.cost) : ""}`.trim()}</button>
                                  )}
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                {editMsg && (
                  <p className={editMsg.ok ? "pj-ok" : "pj-bad"} role="status">{editMsg.text}</p>
                )}
                {twin && <p className="pj-bad pj-co-twin" role="status">Already one for {cad(costDraft.amount)}: “{twin}”. Check it isn&apos;t the same cost.</p>}
                <div className="pj-co-act">
                  <button type="button" className="btn" onClick={addCost} disabled={costProblem !== null} title={costProblem ?? undefined}>
                    Add cost {costProblem === null ? cad(costDraft.amount) : ""}
                  </button>
                </div>
              </>
            )}

            {tab !== "cost" && !open && kind === "work" && (
              <div className="pj-co-search">
                <input className="in" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the Rate Card, e.g. baseboard, stairs" aria-label="Search the Rate Card" />
                <ul className="pick-list">
                  {picks === null && <li className="empty">Loading the Rate Card…</li>}
                  {foundWork.map((p) => (
                    <li key={p.key}>
                      <button type="button" className="pick" onClick={() => pickWork(p)}>
                        <span className="nm">{p.label}</span>
                        <span className="mt">{p.rate !== null ? `${cad(p.rate)} / ${p.uom ?? "unit"}` : "no price on the card"}{p.stairs ? " · stairs" : ""}</span>
                      </button>
                    </li>
                  ))}
                  {picks !== null && words.length > 0 && foundWork.length === 0 && <li className="empty">Nothing on the Rate Card matches “{q.trim()}”.</li>}
                  <li>
                    <button type="button" className="pick manual" onClick={typeIt}>
                      <span className="nm">Type it in yourself{q.trim() ? `: “${q.trim()}”` : ""}</span>
                      <span className="mt">Your own price, and what it costs us</span>
                    </button>
                  </li>
                </ul>
              </div>
            )}

            {tab !== "cost" && !open && kind === "credit" && (
              <div className="pj-co-search">
                <input className="in" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find the line on the contract" aria-label="Find the line on the contract" />
                <ul className="pick-list">
                  {credits === null && <li className="empty">Loading the contract…</li>}
                  {pack?.why && <li className="empty">No pack check: {pack.why}.</li>}
                  {foundLines.map((c) => (
                    <li key={c.key}>
                      <button type="button" className="pick" onClick={() => pickLine(c)}>
                        <span className="nm">{c.description}</span>
                        <span className="mt">{c.sku ? `${c.sku} · ` : ""}{c.option} · {c.qty} {c.uom ?? ""} at {cad(c.price)}{c.boxSf ? ` · ${c.boxSf} sf/box` : ""}</span>
                        {packNote(c)}
                      </button>
                    </li>
                  ))}
                  {credits !== null && foundLines.length === 0 && <li className="empty">{words.length ? `Nothing on the contract matches “${q.trim()}”.` : "No lines on the contract to lower."}</li>}
                  <li>
                    <button type="button" className="pick manual" onClick={typeIt}>
                      <span className="nm">Type a credit yourself{q.trim() ? `: “${q.trim()}”` : ""}</span>
                      <span className="mt">For something not on the contract</span>
                    </button>
                  </li>
                </ul>
              </div>
            )}

            {tab !== "cost" && open && (pick || lower) && (
              <div className="pj-co-chosen">
                <div className="pj-co-what">
                  <span className="nm">{pick ? pick.label : lower!.description}</span>
                  <span className="mt">
                    {pick ? `Rate Card${pick.rate !== null ? ` · ${cad(pick.rate)} / ${pick.uom ?? "unit"}` : ""}` : `${lower!.sku ? `${lower!.sku} · ` : ""}On the contract · ${lower!.qty} ${lower!.uom ?? ""} at ${cad(lower!.price)}${lower!.boxSf ? ` · ${lower!.boxSf} sf/box` : ""}`}
                  </span>
                  {lower && packNote(lower)}
                </div>
                <button type="button" className="linkbtn" onClick={reset}>Change</button>
              </div>
            )}

            {tab !== "cost" && open && kind !== "discount" && !pick && !lower && (
              <label className="pj-req-as">
                <span className="k">{kind === "credit" ? "What is credited" : "What it is"}</span>
                <input autoFocus value={item} onChange={(e) => setItem(e.target.value)} placeholder={kind === "credit" ? "e.g. Baseboard not installed in the den" : "e.g. Remove and haul old carpet"} />
              </label>
            )}

            {tab !== "cost" && open && lower && (
              <div className="pj-co-nums">
                <label className="pj-req-as">
                  <span className="k">{boxed ? "Boxes coming back" : `How much less, in ${lower.uom ?? "units"}`}</span>
                  <span className="qw-amt">
                    <input inputMode="decimal" autoFocus value={qty} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setQty(e.target.value)} />
                    <span>{boxed ? "boxes" : (lower.uom ?? "")}</span>
                  </span>
                </label>
                <div className="pj-req-as">
                  <span className="k">Comes off</span>
                  <span className="pj-co-rate">{off ? `${off.billed} ${lower.uom ?? ""} · ${cad(off.billed * lower.price)}` : "more than the line has"}</span>
                </div>
              </div>
            )}

            {tab !== "cost" && open && !lower && kind !== "discount" && (
              <div className="pj-co-nums">
                {pick ? (
                  <label className="pj-req-as">
                    <span className="k">How many</span>
                    <span className="qw-amt">
                      <input inputMode="decimal" autoFocus value={qty} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setQty(e.target.value)} />
                      <span>{pick.uom ?? "unit"}</span>
                    </span>
                  </label>
                ) : (
                  <div className="pj-req-as">
                    <span className="k">How many</span>
                    <span className="pj-co-qty">
                      <input inputMode="decimal" aria-label="How many" value={qty} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setQty(e.target.value)} />
                      <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
                        {UOMS.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </span>
                  </div>
                )}
                {pick && !ownPrice ? (
                  <div className="pj-req-as">
                    <span className="k">Price</span>
                    <span className="pj-co-rate">
                      {cad(n(rate))} / {pick.uom ?? "unit"}{" "}
                      <button type="button" className="linkbtn" onClick={() => setOwnPrice(true)}>Different price</button>
                    </span>
                  </div>
                ) : (
                  <label className="pj-req-as">
                    <span className="k">{`${kind === "credit" ? "Credit" : "Price"} ${perWords(pick ? (pick.uom ?? "unit") : unit)}, before HST`}</span>
                    <span className="qw-amt pre">
                      <span>$</span>
                      <input inputMode="decimal" autoFocus={!!pick} value={rate} placeholder="0.00" onChange={(e) => setRate(e.target.value)} />
                    </span>
                  </label>
                )}
                {!pick && (
                  <label className="pj-req-as">
                    <span className="k">{kind === "credit" ? `Our cost back ${perWords(unit)} (if any)` : `Our cost ${perWords(unit)}`}</span>
                    <span className="qw-amt pre">
                      <span>$</span>
                      <input inputMode="decimal" value={cost} placeholder={kind === "credit" ? "blank = none" : "0.00"} onChange={(e) => setCost(e.target.value)} />
                    </span>
                  </label>
                )}
              </div>
            )}

            {tab !== "cost" && open && kind === "discount" && (
              <div className="pj-co-nums">
                <label className="pj-req-as">
                  <span className="k">Comes off, before HST</span>
                  <span className="qw-amt pre">
                    <span>$</span>
                    <input inputMode="decimal" autoFocus value={rate} placeholder="0.00" onChange={(e) => setRate(e.target.value)} />
                  </span>
                </label>
              </div>
            )}

            {tab !== "cost" && open && kind !== "work" && (
              <label className="pj-req-as">
                <span className="k">Reason (the customer sees it)</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={kind === "discount" ? "e.g. Delay on our side" : "e.g. Three boxes not needed"} />
              </label>
            )}

            {tab !== "cost" && open && (
              <div className="pj-co-act">
                {kind !== "discount" && (
                  <button type="button" className="linkbtn" onClick={reset}>{kind === "credit" ? "Back to the contract" : "Back to the Rate Card"}</button>
                )}
                <button type="button" className="btn" onClick={add} disabled={!draftOk}>
                  {`Add ${kind === "work" ? "" : KIND_WORDS[kind].toLowerCase()}`.trim()} {draftOk && draft ? cad(coLineAmount(draft)) : ""}
                </button>
              </div>
            )}
          </div>
          {lines.length > 0 && (
            <ul className="pj-co-lines">
              {lines.map((l, i) => (
                <li key={i}>
                  <span className={`sign${l.kind !== "work" ? " credit" : ""}`} aria-hidden>{l.kind !== "work" ? "−" : "+"}</span>
                  <span className="what">
                    <span>{label(l)}</span>
                    <span className="faint">{detail(l)}</span>
                  </span>
                  <span className="amt">{cad(coLineAmount(l))}</span>
                  <button type="button" className="pj-x" aria-label="Remove line" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>×</button>
                </li>
              ))}
              <li className="sum">
                <span className="what">This C/O, before HST</span>
                <span className="amt">{cad(total)}</span>
              </li>
            </ul>
          )}
          {costs.length > 0 && (
            <ul className="pj-co-lines">
              {costs.map((c, i) => (
                <li key={i}>
                  <span className="sign cost" aria-hidden>$</span>
                  <span className="what">
                    <span>Cost: {c.note}</span>
                    <span className="faint">{c.category} · {c.why ?? "Planned cost"} · Notion only</span>
                  </span>
                  <span className="amt">{cad(c.amount)}</span>
                  <button type="button" className="pj-x" aria-label="Remove cost" onClick={() => setCosts((cs) => cs.filter((_, j) => j !== i))}>×</button>
                </li>
              ))}
              {costs.length > 1 && (
                <li className="sum">
                  <span className="what">Costs to Notion</span>
                  <span className="amt">{cad(costTotal)}</span>
                </li>
              )}
            </ul>
          )}
          {msg && (
            <div className={msg.ok ? "pj-ok" : "pj-bad"} role="status">
              <p>
                {msg.text} {msg.versionId && <a href={`/q/${msg.versionId}`}>Review and send</a>}
              </p>
              {msg.posts?.map((t) =>
                t.sale ? (
                  <p key={t.text} className="pj-co-post">
                    <span>
                      Return sale <code>{t.sale}</code> is parked in Lightspeed for {t.what}. When the boxes are in, complete it as a refund or store credit (a return can&apos;t go on account).
                    </span>
                  </p>
                ) : (
                  <p key={t.text} className="pj-co-post">
                    <span>
                      {t.why ? `No Lightspeed return (${t.why}). ` : ""}Post this in Returns/Extras with a photo: <code>{t.text}</code>
                    </span>{" "}
                    <button type="button" className="linkbtn" onClick={() => copy(t.text)}>Copy</button>
                  </p>
                ),
              )}
            </div>
          )}
        </div>
        <div className="pj-req-f">
          <button type="button" className="btn" popoverTarget={id} popoverTargetAction="hide">Close</button>
          <button type="button" className="btn primary" onClick={save} disabled={busy || (lines.length === 0 && costs.length === 0)}>
            {busy ? "Saving…" : lines.length === 0 && costs.length > 0 ? (costs.length === 1 ? "Add cost" : "Add costs") : "Save C/O"}
          </button>
        </div>
      </div>
    </>
  );
}
