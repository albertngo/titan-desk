import { ghlContactUrl } from "@/lib/ghl/ids";
import { fixAddressLink } from "@/lib/link/linkJob";
import { ConfirmAddress } from "./ConfirmAddress";
import { pct } from "@/lib/format";
import type { Quote } from "@/lib/quotes/types";
import { optionHst, optionTotals } from "@/lib/calc";
import { discountOffered } from "@/lib/pricing/discounts";

const ADDRESS_CHIP: Record<string, string> = { Confirmed: "good", Unconfirmed: "warn", "No address": "warn" };

/**
 * The quote's customer, its links to GHL and the job files, and its terms. `compact` is the editor header's version
 * (Albert, 2026-11-29: "Can we move this up to here"; vault `05_decisions/2026-11-29-quote-customer-info-in-header`):
 * no card, no name or quote number (the header has them), only the figures there are, the chips in two short rows.
 */
export function CustomerCard({ quote, compact = false }: { quote: Quote; compact?: boolean }) {
  const l = quote.link;
  const quoteLabel = [l?.quoteNumber ?? quote.quoteId, quote.version !== null ? `v${quote.version}` : null].filter(Boolean).join(" · ") || null;
  const rows: [string, string | null][] = [
    ["Customer", quote.customerName],
    ["Site address", quote.siteAddress],
    ["City", quote.siteCity],
    ["Phone", l?.phone ?? null],
    ["Email", l?.email ?? null],
    ["Quote", quoteLabel],
    ["Project", l?.projectNumber ?? (l?.notionProjectUrl ? `${l.earlyProjectNumber ?? "Made"}, not accepted yet` : null)],
    ["Timing", l?.projectTiming ?? null],
    ["Valid until", quote.validUntil],
    ["Sent", quote.sentAt],
  ];
  // Where a wrong address is put right: the contact, the opportunity or the Notion project, by its status.
  const fix = l ? fixAddressLink(l) : null;
  const links: [string, string | null][] = [
    ["GHL contact", l?.ghlContactId ? ghlContactUrl(l.ghlContactId) : null],
    ["Folder", l?.folderUrl ?? null],
    ["CompanyCam", l?.companyCamUrl ?? null],
    ["Notion project", l?.notionProjectUrl ?? null],
  ];
  const chips = (
    <>
      {l && (
        <div className="chips">
          <span className="lbl">Links</span>
          {l.linkStatus && <span className={`chip ${l.linkStatus === "Linked" ? "good" : "bad"}`}>{l.linkStatus}</span>}
          {l.addressStatus && <span className={`chip ${ADDRESS_CHIP[l.addressStatus] ?? ""}`}>{l.addressStatus === "No address" ? "No address yet" : `Address ${l.addressStatus.toLowerCase()}`}</span>}
          {l.addressStatus === "Unconfirmed" && quote.siteAddress && !l.projectNumber && (
            <ConfirmAddress quoteRecordId={l.quoteRecordId} address={quote.siteAddress} city={quote.siteCity} linked={Boolean(l.ghlOpportunityId)} />
          )}
          {fix && (
            <a className="chip accent" href={fix.href} target="_blank" rel="noreferrer" title={fix.hint}>
              Fix address ↗
            </a>
          )}
          {links.map(([k, href]) =>
            href ? (
              <a key={k} className="chip accent" href={href} target="_blank" rel="noreferrer">
                {k} ↗
              </a>
            ) : (
              <span key={k} className="chip faint" title={`No ${k} yet`}>
                {k}
              </span>
            ),
          )}
        </div>
      )}
      <div className="chips">
        <span className="lbl">Terms</span>
        {quote.basis && <span className={`chip ${quote.basis === "Measured" ? "good" : "warn"}`}>{quote.basis}</span>}
        <span className="chip accent">{discountChip(quote)}</span>
        <span className="chip">{hstChip(quote)}</span>
        <span className="chip">{quote.options.length} option{quote.options.length === 1 ? "" : "s"}</span>
      </div>
    </>
  );
  if (compact) {
    const shown = rows.filter(([k, v]) => v && k !== "Customer" && k !== "Quote");
    return (
      <section className="ed-chead" aria-label="Customer information">
        {shown.length > 0 && (
          <dl className="ed-chead-f">
            {shown.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {chips}
      </section>
    );
  }
  return (
    <section className="card">
      <div className="card-h">Customer information</div>
      <div className="card-b">
        <div className="fields">
          {rows.map(([k, v]) => (
            <div className="field" key={k}>
              <span className="k">{k}</span>
              <span className="v">{v ?? <span className="faint">-</span>}</span>
            </div>
          ))}
        </div>
        {chips}
      </div>
    </section>
  );
}

/**
 * The discount the options carry (2026-11-29): their own discount lines, not only an old version-wide rate, which read
 * "Discount 0%" on a quote whose options were discounted. One figure when every offered option has the same share off,
 * "Discount per option" when they differ, "No discount" when none has any.
 */
function discountChip(quote: Quote): string {
  const shares = quote.options
    .filter((o) => !o.notOffered)
    .map((o) => discountOffered(o.lines, optionTotals(o.lines, quote.discountRate, optionHst(quote, o))).pct ?? 0);
  if (!shares.some((x) => x > 0)) return "No discount";
  const one = new Set(shares.map((x) => Math.round(x)));
  return one.size === 1 ? `Discount ${pct([...one][0], 0)}` : "Discount per option";
}

/** "HST on" / "HST off", or "HST per option" when the options differ (2026-11-04: each option has its own). */
function hstChip(quote: Quote): string {
  const on = new Set(quote.options.map((o) => optionHst(quote, o)));
  if (on.size > 1) return "HST per option";
  return (on.size ? [...on][0] : quote.showHst) ? "HST on" : "HST off";
}
