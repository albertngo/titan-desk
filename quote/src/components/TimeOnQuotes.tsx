import Link from "next/link";
import { NamedBars } from "@/components/TimeCharts";
import { REVISED_DAYS, type Outcome, type TimeReport, type TimeRow } from "@/lib/activity/timeReport";
import { torontoDay } from "@/lib/quotes/group";

const m = (n: number | null) => {
  if (n === null) return "n/a";
  if (n > 0 && n < 1) return "under 1 min";
  const r = Math.round(n);
  return r < 60 ? `${r} min` : `${Math.floor(r / 60)} h ${r % 60} min`;
};
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "n/a");
const day = (iso: string | null) => (iso ? new Date(`${torontoDay(iso)}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
const OUTCOME_WORDS: Record<Outcome, string> = { won: "Won", lost: "Lost", open: "Still open" };
const SHOWN = 150;

/** The page's body (2026-12-01), apart from its loader so it can be drawn from any report. Albert only: see app/toq/page.tsx. */
export function TimeOnQuotes({ data }: { data: TimeReport }) {
  const counted = data.sent.filter((r) => !r.isChange && r.before > 0);
  // Preliminary and measured apart (Albert, 2026-12-01: "preliminaries tend ot be shorter; while measured tend to be longer to setup").
  const typeMedian = (basis: string) => data.medianByBasis.find((b) => b.basis === basis)?.median ?? null;
  const typePeople = (basis: string) => data.peopleByBasis.find((b) => b.basis === basis)?.people ?? [];
  const measuredBands = (data.bands.find((g) => g.basis === "Measured")?.rows ?? []).map((b) => ({ name: b.label, v: b.sent ? Math.round((b.revised / b.sent) * 100) : null, tip: `${b.label}: ${b.revised} of ${b.sent} measured revised within ${REVISED_DAYS} days` }));
  const median = (xs: number[]) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const read = data.sent.filter((r) => r.customer.visits);

  return (
    <>
      <div className="page">
        <div className="pagehead">
          <div className="titles">
            {/* TOQ (Albert, 2026-12-01: "so staff doesnt easily see I have the option when im next to them"): the top of the
                screen names nothing; what the page is sits in the footnote. */}
            <h1>TOQ</h1>
          </div>
        </div>
        <div className="tape" aria-hidden />

        <section className="card tq-strip" aria-label="Summary">
          <div>
            <span>Quotes sent with time</span>
            <strong>{counted.length}</strong>
          </div>
          <div>
            <span>Median before sending, measured</span>
            <strong>{m(typeMedian("Measured"))}</strong>
          </div>
          <div>
            <span>Median before sending, preliminary</span>
            <strong>{m(typeMedian("Preliminary"))}</strong>
          </div>
          <div>
            <span>Revised within {REVISED_DAYS} days</span>
            <strong>{pct(counted.filter((r) => r.revisedInDays !== null).length, counted.length)}</strong>
          </div>
          <div>
            <span>Median customer read</span>
            <strong>{m(median(read.map((r) => r.customer.minutes)))}</strong>
          </div>
        </section>

        <section className="card pc-grid-wrap">
          <NamedBars title="Median before sending: measured" note="Each person's own minutes on a measured quote before it went out." rows={typePeople("Measured").map((p) => ({ name: p.name, v: p.medianBefore, tip: `${p.name}: ${m(p.medianBefore)} over ${p.sent} measured` }))} fmt={(n) => m(n)} empty="No measured quotes sent with time yet." />
          <NamedBars title="Median before sending: preliminary" note="The same for preliminaries, which are meant to be quick." rows={typePeople("Preliminary").map((p) => ({ name: p.name, v: p.medianBefore, tip: `${p.name}: ${m(p.medianBefore)} over ${p.sent} preliminary` }))} fmt={(n) => m(n)} empty="No preliminaries sent with time yet." />
          <NamedBars title={`Revised within ${REVISED_DAYS} days, by time spent: measured`} note="Share of measured quotes that needed a new version soon after. Higher on the short bands suggests rushing; preliminaries are in Rushed or careful below." rows={measuredBands} fmt={(n) => `${n}%`} max={100} empty="No measured quotes sent with time yet." />
          <NamedBars title="Customer read time, by outcome" note="Median minutes the customer spent on their link, one figure per quote." rows={data.customerByOutcome.map((c) => ({ name: OUTCOME_WORDS[c.outcome], v: c.medianMinutes, tip: `${OUTCOME_WORDS[c.outcome]}: ${c.quotes} quotes` }))} fmt={(n) => m(n)} empty="No customer has opened a timed link yet." />
        </section>

        <section className="card pf">
          <div className="pf-sec">
            <h2 className="pf-h">By person</h2>
            <p className="pf-note">Ordinary versions they worked on before sending, measured and preliminary apart; changes after acceptance are left out. A sitting is a stretch of work with no gap over 15 minutes.</p>
            {data.peopleByBasis.length === 0 ? (
              <p className="pf-note">Nothing yet.</p>
            ) : (
              <div className="pf-scroll">
                <table className="pf-t">
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th>Quotes</th>
                      <th>Median before sending</th>
                      <th>Median sittings</th>
                      <th>Total</th>
                      <th>Revised within {REVISED_DAYS} days</th>
                      <th>Won</th>
                      <th>Lost</th>
                      <th>On drafts now</th>
                    </tr>
                  </thead>
                  {data.peopleByBasis.map((g) => (
                    <tbody key={g.basis}>
                      <tr className="tq-group">
                        <th scope="rowgroup" colSpan={9}>{g.basis}</th>
                      </tr>
                      {g.people.map((p) => (
                        <tr key={p.email}>
                          <th scope="row" title={p.email}>{p.name}</th>
                          <td>{p.sent}</td>
                          <td>{m(p.medianBefore)}</td>
                          <td>{p.medianSittings ?? "n/a"}</td>
                          <td>{m(p.totalBefore)}</td>
                          <td>{p.sent ? `${p.revised} (${pct(p.revised, p.sent)})` : ""}</td>
                          <td>{p.won}</td>
                          <td>{p.lost}</td>
                          <td>{p.drafting ? m(p.drafting) : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>
            )}
          </div>

          <div className="pf-sec">
            <h2 className="pf-h">Rushed or careful</h2>
            <p className="pf-note">Sent quotes by staff time before sending, all staff together, and what followed. Preliminaries and measured quotes are apart: a preliminary is meant to be quick.</p>
            {data.bands.length === 0 ? (
              <p className="pf-note">Nothing yet.</p>
            ) : (
              <div className="pf-scroll">
                <table className="pf-t">
                  <thead>
                    <tr>
                      <th>Time before sending</th>
                      <th>Sent</th>
                      <th>Revised within {REVISED_DAYS} days</th>
                      <th>Changed after acceptance</th>
                      <th>Won</th>
                      <th>Lost</th>
                      <th>Customer read (median)</th>
                    </tr>
                  </thead>
                  {data.bands.map((g) => (
                    <tbody key={g.basis}>
                      <tr className="tq-group">
                        <th scope="rowgroup" colSpan={7}>{g.basis}</th>
                      </tr>
                      {g.rows.map((b) => (
                        <tr key={b.label}>
                          <th scope="row">{b.label}</th>
                          <td>{b.sent}</td>
                          <td>{b.sent ? `${b.revised} (${pct(b.revised, b.sent)})` : ""}</td>
                          <td>{b.sent ? b.changed : ""}</td>
                          <td>{b.sent ? b.won : ""}</td>
                          <td>{b.sent ? b.lost : ""}</td>
                          <td>{b.medianCustomer === null ? "" : m(b.medianCustomer)}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>
            )}
          </div>

          {data.drafts.length > 0 && (
            <div className="pf-sec">
              <h2 className="pf-h">Being drafted now</h2>
              <p className="pf-note">Drafts with time on them that haven&apos;t gone out.</p>
              <div className="pf-scroll">
                <table className="pf-t tq-t">
                  <thead>
                    <tr>
                      <th>Quote</th>
                      <th>Who</th>
                      <th>So far</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.drafts.map((r) => (
                      <tr key={r.id}>
                        <th scope="row">
                          <QuoteCell r={r} />
                        </th>
                        <td>
                          <People r={r} />
                        </td>
                        <td className="tq-n">{m(r.before)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="pf-sec">
            <h2 className="pf-h">Quotes sent</h2>
            <p className="pf-note">
              Newest first{data.sent.length > SHOWN ? `, the latest ${SHOWN}` : ""}. Before and after sending are staff minutes; the customer&apos;s are on their link, with the options they read longest.
            </p>
            {data.sent.length === 0 ? (
              <p className="pf-note">Nothing sent with time on it yet.</p>
            ) : (
              <div className="pf-scroll">
                <table className="pf-t tq-t">
                  <thead>
                    <tr>
                      <th>Quote</th>
                      <th>Sent</th>
                      <th>Who</th>
                      <th>Before sending</th>
                      <th>After</th>
                      <th>Customer</th>
                      <th>What followed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sent.slice(0, SHOWN).map((r) => (
                      <tr key={r.id}>
                        <th scope="row">
                          <QuoteCell r={r} />
                        </th>
                        <td className="tq-n">{day(r.sentAt)}</td>
                        <td>
                          <People r={r} />
                        </td>
                        <td className="tq-n">{r.before ? m(r.before) : ""}</td>
                        <td className="tq-n">{r.after ? m(r.after) : ""}</td>
                        <td>
                          {r.customer.visits ? (
                            <>
                              {m(r.customer.minutes)} · {r.customer.visits === 1 ? "1 visit" : `${r.customer.visits} visits`}
                              {r.customer.options.length > 0 && <span className="tq-sub">{r.customer.options.slice(0, 3).map((o) => `${o.name} ${m(o.minutes)}`).join(" · ")}</span>}
                            </>
                          ) : (
                            <span className="tq-dim">Not read yet</span>
                          )}
                        </td>
                        <td>
                          <Followed r={r} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="pf-note pf-foot">
            Active time only: the page on screen and someone working on it in the last 3 minutes, counted since {data.since ?? "today"}. Only you can see this page, and nothing staff see mentions it.{" "}
            Revised means a new version of the same quote was made within {REVISED_DAYS} days of sending. Changed after acceptance counts the changes made on the accepted version. These fill in over the coming weeks; the comparison means little until there are a few dozen quotes in each row. <Link href="/performance">Follow-up performance</Link>
          </p>
        </section>
      </div>
    </>
  );
}

function QuoteCell({ r }: { r: TimeRow }) {
  return (
    <>
      <Link href={`/q/${r.id}`}>{r.quoteName}</Link>
      <span className="tq-sub">
        {r.basis && <span className={`tq-basis ${r.basis === "Preliminary" ? "pre" : "mea"}`}>{r.basis}</span>}
        {r.label}
      </span>
    </>
  );
}

function People({ r }: { r: TimeRow }) {
  if (!r.people.length) return <span className="tq-dim">None counted</span>;
  return (
    <>
      {r.people.map((p) => (
        <span key={p.email} className="tq-person" title={p.email}>
          {p.name} {m(p.before + p.after)}
          {p.sittings > 1 ? ` · ${p.sittings} sittings` : ""}
        </span>
      ))}
    </>
  );
}

function Followed({ r }: { r: TimeRow }) {
  const bits = [
    r.revisedInDays !== null ? `Revised after ${r.revisedInDays < 1 ? "under a day" : r.revisedInDays === 1 ? "1 day" : `${Math.round(r.revisedInDays)} days`}` : null,
    r.changes ? (r.changes === 1 ? "1 change after acceptance" : `${r.changes} changes after acceptance`) : null,
  ].filter(Boolean);
  return (
    <>
      <span className={`tq-out ${r.outcome}`}>{OUTCOME_WORDS[r.outcome]}</span>
      {bits.length > 0 && <span className="tq-sub">{bits.join(" · ")}</span>}
    </>
  );
}
