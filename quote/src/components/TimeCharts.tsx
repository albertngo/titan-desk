/**
 * The Time on quotes page's graphs (Albert, 2026-12-01), drawn like the Performance page's (PerfCharts): plain SVG on the
 * server, thin bars from a zero baseline, a value on every bar and a native tooltip on every mark, one series each so no
 * legend. The tables under them hold the exact figures.
 */

import { barPath } from "./PerfCharts";

const W = 520;
const BAR = 18;
const GAP = 10;

export type NamedValue = { name: string; v: number | null; tip?: string };

/** Horizontal bars, one per row, with a label column wide enough for its longest name. */
export function NamedBars({ title, note, rows, fmt, max, empty }: { title: string; note: string; rows: NamedValue[]; fmt: (n: number) => string; max?: number; empty: string }) {
  const labelW = Math.min(170, Math.max(70, ...rows.map((r) => r.name.length * 6.6 + 12)));
  const top = max ?? Math.max(1, ...rows.map((r) => r.v ?? 0));
  const plot = W - labelW - 56;
  const h = rows.length * (BAR + GAP) + GAP;
  return (
    <figure className="pc">
      <figcaption>
        <strong>{title}</strong>
        <span>{note}</span>
      </figcaption>
      {rows.every((r) => r.v === null) ? (
        <p className="pc-empty">{empty}</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label={`${title}: ${rows.map((r) => `${r.name} ${r.v === null ? "no data" : fmt(r.v)}`).join(", ")}`}>
          <line x1={labelW} x2={labelW} y1={0} y2={h} className="pc-axis" />
          {rows.map((r, i) => {
            const y = GAP + i * (BAR + GAP);
            const w = r.v === null ? 0 : Math.max(2, (r.v / top) * plot);
            return (
              <g key={r.name}>
                <title>{r.tip ?? `${r.name}: ${r.v === null ? "no data yet" : fmt(r.v)}`}</title>
                <rect x={0} y={y - GAP / 2} width={W} height={BAR + GAP} fill="transparent" />
                <text x={labelW - 8} y={y + BAR / 2} className="pc-label" textAnchor="end" dominantBaseline="middle">
                  {r.name.length > 24 ? `${r.name.slice(0, 23)}…` : r.name}
                </text>
                {r.v !== null && <path d={barPath(labelW, y, w, BAR)} className="pc-bar s1" />}
                <text x={labelW + w + 6} y={y + BAR / 2} className="pc-value" dominantBaseline="middle">
                  {r.v === null ? "none yet" : fmt(r.v)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </figure>
  );
}
