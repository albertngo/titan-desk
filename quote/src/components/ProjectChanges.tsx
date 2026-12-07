"use client";

import Link from "next/link";
import { useState } from "react";
import { changesAction, externalNowAction } from "@/app/actions/changes";
import type { Comparison } from "@/lib/projects/finalNumbers";
import type { ChangesLog } from "@/lib/quotes/changesLoad";
import { money as cad } from "@/lib/format";

const signed = (n: number) => (n === 0 ? cad(0) : `${n > 0 ? "+" : "−"}${cad(Math.abs(n))}`);
const day = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric" }) : "");
const MADE = { outside: "Bought outside", added: "Added cost", other: "From Notion" } as const;

/**
 * The Changes log under a Won or Complete job (Albert, 2026-12-02; vault 05_decisions/2026-12-02-quote-change-order-kinds:
 * changes "kept in their own container"). Each change's +C/O lines (Work, Credit, Discount) with what they moved in price
 * and in our cost, then the project's own costs from Notion: materials bought outside, costs added with +Cost and anything
 * with a Why?. Staff only; never on a customer copy. Folded until asked for, read once opened.
 */
export function ProjectChanges({ id, quoteRecordId }: { id: string; quoteRecordId: string }) {
  const [shown, setShown] = useState(false);
  const [log, setLog] = useState<ChangesLog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sync, setSync] = useState<{ busy: boolean; text: string | null }>({ busy: false, text: null });
  const read = () => {
    setError(null);
    changesAction(quoteRecordId)
      .then((r) => ("error" in r ? setError(r.error) : setLog(r)))
      .catch(() => setError("The changes couldn't be read. Try again."));
  };
  const toggle = () => {
    if (!shown && !log) read();
    setShown((s) => !s);
  };
  const update = async () => {
    setSync({ busy: true, text: null });
    const r = await externalNowAction(quoteRecordId).catch(() => ({ ok: false as const, message: "Couldn't reach Project Costs." }));
    setSync({ busy: false, text: r.ok ? (r.created + r.updated + r.zeroed ? `Outside materials: ${r.created} added, ${r.updated} updated, ${r.zeroed} set to 0.` : "Outside materials are up to date.") : r.message });
    if (r.ok) read();
  };
  const spent = (log?.internal ?? []).reduce((a, c) => a + (c.cost ?? 0), 0);
  return (
    <>
      <button type="button" className="linkbtn pr-hist" aria-expanded={shown} aria-controls={id} onClick={toggle}>
        {shown ? "Hide numbers, changes and costs" : "Show numbers, changes and costs"}
      </button>
      {shown && (
        <div id={id} className="pc-log">
          {!log && !error && <p className="faint">Reading the changes…</p>}
          {error && <p className="pj-bad">{error}</p>}
          {log && (
            <>
              <h3>Quoted against final</h3>
              {log.numbers === null && <p className="faint">The numbers couldn&apos;t be read from Notion.</p>}
              {log.numbers && "waiting" in log.numbers && <p className="faint">{log.numbers.waiting}</p>}
              {log.numbers && "ready" in log.numbers && <FinalNumbers n={log.numbers.ready} />}
              <h3>Changes</h3>
              {log.entries.length === 0 && <p className="faint">No changes since the contract.</p>}
              {log.entries.map((e) => (
                <div key={e.versionId} className="pc-entry">
                  <div className="pc-head">
                    <Link href={`/q/${e.versionId}`}>Change {e.no || "(not numbered yet)"}</Link>
                    <span className="faint">{e.sentOn ? `sent ${day(e.sentOn)}` : (e.status ?? "Draft")}</span>
                    <span className="pc-money">
                      price {signed(e.price)} · cost {signed(e.cost)}
                      {e.difference !== null && e.difference !== e.price ? <span className="faint"> · customer saw {signed(e.difference)}</span> : null}
                    </span>
                  </div>
                  {e.items.length === 0 ? (
                    <p className="faint">Edited in the full editor; no +C/O lines.</p>
                  ) : (
                    <ul>
                      {e.items.map((i, k) => (
                        <li key={k}>
                          <span className={`pc-kind ${i.kind}`}>{i.kind}</span>
                          <span className="what">
                            {i.description}
                            {i.reason && <span className="faint"> · {i.reason}</span>}
                          </span>
                          <span className="pc-money">
                            {signed(i.price)}
                            {i.kind !== "Discount" && <span className="faint"> · cost {signed(i.cost)}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              <h3>
                Project costs in Notion
                {log.internal?.length ? <span className="faint"> · {cad(spent)} entered</span> : null}
              </h3>
              {log.internal === null && <p className="faint">Notion couldn&apos;t be read, or the job has no Notion project yet.</p>}
              {log.internal && log.internal.length === 0 && <p className="faint">Nothing bought outside, added or given extra yet.</p>}
              {log.internal && log.internal.length > 0 && (
                <ul>
                  {log.internal.map((c, k) => (
                    <li key={k}>
                      <span className={`pc-kind ${c.made}`}>{c.why ?? MADE[c.made]}</span>
                      <span className="what">
                        {c.name}
                        <span className="faint"> · {c.category ?? "no kind"}{c.on ? ` · ${day(c.on)}` : ""}{c.by ? ` · by ${c.by}` : ""}</span>
                      </span>
                      <span className="pc-money">
                        {c.cost !== null ? cad(c.cost) : <span className="faint">no receipt yet</span>}
                        {c.quoted !== null && <span className="faint"> · quoted {cad(c.quoted)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="pc-sync">
                <button type="button" className="linkbtn" onClick={update} disabled={sync.busy}>
                  {sync.busy ? "Updating…" : "Update outside materials in Notion"}
                </button>
                {sync.text && <span className="faint"> {sync.text}</span>}
              </p>
            </>
          )}
        </div>
      )}
    </>
  );
}

const pct = (m: number | null) => (m === null ? "" : `${m.toFixed(1)}%`);

/**
 * Quoted against final (Albert, 2026-12-07; vault 05_decisions/2026-12-07-quote-final-numbers-only-when-complete): shown
 * only once the job is finished and its costs are complete. Profit and margin, never commission. Before HST throughout.
 */
function FinalNumbers({ n }: { n: Comparison }) {
  const rows: { label: string; r: Comparison["quoted"]; sign?: boolean }[] = [
    { label: "Quoted", r: n.quoted },
    ...(n.changes.count ? [{ label: `Change orders (${n.changes.count})`, r: n.changes, sign: true }, { label: "Quoted with changes", r: n.quotedNow }] : []),
  ];
  const d = n.difference;
  return (
    <div className="pc-final">
      <table>
        <thead>
          <tr>
            <th />
            <th>Price</th>
            <th>Cost</th>
            <th>Profit</th>
            <th>Margin</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.label}>
              <th scope="row">{x.label}</th>
              <td>{x.sign ? signed(x.r.price) : cad(x.r.price)}</td>
              <td>{x.sign ? signed(x.r.cost) : cad(x.r.cost)}</td>
              <td>{x.sign ? signed(x.r.profit) : cad(x.r.profit)}</td>
              <td>{pct(x.r.margin)}</td>
            </tr>
          ))}
          <tr className="strong">
            <th scope="row">Final (Notion)</th>
            <td />
            <td />
            <td>{cad(n.final.profit)}</td>
            <td>{pct(n.final.margin)}</td>
          </tr>
          <tr className={`diff ${d.profit < 0 ? "down" : "up"}`}>
            <th scope="row">Difference</th>
            <td />
            <td />
            <td>{signed(d.profit)}</td>
            <td>{d.marginPts === null ? "" : `${d.marginPts > 0 ? "+" : d.marginPts < 0 ? "−" : ""}${Math.abs(d.marginPts).toFixed(1)} pts`}</td>
          </tr>
        </tbody>
      </table>
      {n.reasons.length > 0 && (
        <>
          <h4>Why it moved</h4>
          <ul>
            {n.reasons.map((x) => (
              <li key={x.label}>
                <span className="what">
                  {x.label}
                  {x.detail && <span className="faint"> · {x.detail}</span>}
                </span>
                <span className={`pc-money ${x.profit < 0 ? "down" : "up"}`}>{signed(x.profit)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="faint">Quoted figures are before HST. Final profit is Notion&apos;s own; its margin is on the contract&apos;s price before HST, so HST-free and partial-HST jobs compare the same way.</p>
      {n.notes.map((t) => (
        <p key={t} className="faint">{t}</p>
      ))}
    </div>
  );
}
