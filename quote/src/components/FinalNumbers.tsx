import type { Comparison } from "@/lib/projects/finalNumbers";
import { money as cad } from "@/lib/format";

const signed = (n: number) => (n === 0 ? cad(0) : `${n > 0 ? "+" : "−"}${cad(Math.abs(n))}`);
const pct = (m: number | null) => (m === null ? "" : `${m.toFixed(1)}%`);

/**
 * Quoted against final (Albert, 2026-12-07; vault 05_decisions/2026-12-07-quote-final-numbers-only-when-complete): shown
 * only once the job is finished and its costs are complete. Profit and margin, never commission. Before HST throughout.
 */
export function FinalNumbers({ n }: { n: Comparison }) {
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
      {n.uncounted.length > 0 && (
        <p className="pj-bad" role="status">
          Not in Notion&apos;s profit yet: {n.uncounted.map((c) => `${c.name} ${cad(c.amount)}`).join(", ")}. New costs are linked each morning; on a job already paid out, link it by hand on its Project Financials row.
        </p>
      )}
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
