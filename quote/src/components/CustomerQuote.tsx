import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { depositSplit, shownStage } from "@/lib/pricing/schedule";
import { DepositParts } from "@/components/DepositParts";
import { CHANGE_ACCEPTED_WORDS, changeWords, itemDifference, paidLeft, signedMoney, type CopyChange } from "@/lib/change/diff";
import { money, rate } from "@/lib/format";
import { OptionSwitcher } from "@/components/OptionSwitcher";
import { PlanAtEnd } from "@/components/PlanAtEnd";
import { FlooringChoices } from "@/components/FlooringChoices";
import { ViewedOptions } from "@/components/ViewedOptions";
import { TimeBeacon } from "@/components/TimeBeacon";
import { bundleNote, nextStep, optionStepWords } from "@/lib/pricing/bundle";
import { bundleOffers, offeredBundle, discountRows, dollars, hstRow, isLump, optionEntries, type OptionEntry, partOf, isSplit, scopeHeading, scopeOf, scopesOf, itemHstNote, leadPrice, longDate, partGroups, prelimNote, rangeText, stageFigure, stageNote, stagesOf, type CopyItem, type CopyOption, type CopyState, type CopyText, type CustomerCopy } from "@/lib/send/copy";

/** The customer page's display face (2026-11-07, brand guide): Cysan, for the customer's name, the option
 *  prices and the total only. PT Serif comes from the root layout. Scoped to .cq. */
const cysan = localFont({ src: "../fonts/cysan-regular.woff", variable: "--font-cysan", display: "swap" });
/** Inter, the brand's text face, for the customer page only (staff screens use the system font, 2026-11-07). */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

/**
 * The quote as the customer sees it, drawn from the frozen customer copy only. Used by the
 * customer link (/c/<token>, on the customer deployment) and by staff's Preview, so the two
 * can never differ. It has no internal figure to hide: the copy never held one.
 */

const STATE_NOTE: Partial<Record<CopyState, (c: CustomerCopy) => string>> = {
  expired: (c) => `This quote was good until ${c.validUntil ? longDate(c.validUntil) : "its date"}. Prices may have changed since; get in touch and we'll confirm them.`,
  closed: () => "This quote is no longer open. Get in touch if you'd like us to look at it again.",
  replaced: () => "We've sent you a newer version of this quote. The one below is kept for your records.",
};


function Line({ l }: { l: CopyItem | CopyText }) {
  if (l.kind === "text") {
    return (
      <li className="cq-li text">
        <span className="d">{l.text}</span>
        {l.note && <span className="sub">{l.note}</span>}
      </li>
    );
  }
  const sub = [l.note, l.wastePct ? `includes ${l.wastePct}% waste allowance` : null, l.minimum ? "minimum charge" : null, itemHstNote(l)].filter(Boolean).join(" · ");
  const qty = l.qty !== null ? `${rate(l.qty)}${l.uom ? ` ${l.uom}` : ""}` : null;
  return (
    <li className={`cq-li${l.optional ? " opt" : ""}`}>
      <span className="n" aria-hidden>{l.n ?? ""}</span>
      <span className="d">
        {l.description}
        {sub && <span className="sub">{sub}</span>}
      </span>
      <span className="q">
        {qty}
        {qty && l.unitPrice !== null && <span className="x"> × {money(l.unitPrice)}</span>}
      </span>
      <span className="a">
        {l.optional || l.added ? (
          <>
            <span className="tag">{l.added ? "Added" : "Optional"}</span> {money(l.amount)}
          </>
        ) : l.amount !== null ? (
          money(l.amount)
        ) : null}
      </span>
    </li>
  );
}

function Totals({ o, copy, end = false }: { o: CopyOption; copy: CustomerCopy; end?: boolean }) {
  const t = o.totals;
  const h = hstRow(copy, t);
  const lead = leadPrice(copy, t);
  const r = o.range;
  // Every page shows the discount (Albert, 2026-11-03); `discountRows()` decides how.
  const disc = discountRows(copy, o, money).map((d) => (
    <div key={d.label} className={d.disc ? "disc" : undefined}><dt>{d.label}</dt><dd>{d.value}</dd></div>
  ));
  // A preliminary's range (Albert, 2026-10-27): no exact figure anywhere, so the discount as a rate, no HST
  // amount and a payment schedule in shares of the final price.
  if (r) {
    return (
      <div className="cq-totals">
        {/* The tape-measure rule over the price (2026-11-07). */}
        <div className="cq-tape" aria-hidden />
        <dl>
          {disc}
          <div className="total range"><dt>Estimated range <span className="tag">before HST</span></dt><dd>{rangeText(r.low, r.high)}</dd></div>
          <div><dt>{h.label}</dt><dd>{h.amount !== null ? "On the final price" : "Not included"}</dd></div>
          {lead.addsHst && <div className="with"><dt>With HST</dt><dd>{rangeText(r.lowWithHst, r.highWithHst)}</dd></div>}
        </dl>
        {!end && <Schedule o={o} title="Payment schedule, on the final price" />}
      </div>
    );
  }
  return (
    <div className="cq-totals">
      {/* The tape-measure rule over the price (2026-11-07). */}
      <div className="cq-tape" aria-hidden />
      <dl>
        {disc}
        {/* Leads before HST, like the email and the text (Albert, 2026-10-24); the tax and the total with it follow. */}
        <div className="total"><dt>{isLump(copy) ? "Price" : "Subtotal"} <span className="tag">before HST</span></dt><dd>{money(t.subtotal)}</dd></div>
        <div><dt>{h.label}</dt><dd>{h.amount !== null ? money(h.amount) : "Not included"}</dd></div>
        {lead.addsHst && <div className="with"><dt>Total with HST</dt><dd>{money(t.total)}</dd></div>}
      </dl>
      {!end && <Schedule o={o} title={`Payment schedule${lead.addsHst ? ", with HST" : ""}`} />}
    </div>
  );
}

/** The payment schedule as it was frozen (2026-10-27): each stage, when it is due and how it is paid, and its figure. */
function Schedule({ o, title }: { o: CopyOption; title: string }) {
  const shown = stagesOf(o).filter(shownStage);
  // A deposit in parts (2026-11-26) shows as one outlined Deposit, each part with how it is paid.
  const n = depositSplit(shown);
  const split = n >= 2 ? shown.slice(0, n) : [];
  const sum = split.every((s) => s.amount !== null) ? money(split.reduce((a, s) => a + (s.amount ?? 0), 0)) : stageFigure(split[split.length - 1] ?? shown[0], money);
  return (
    <div className="cq-pay">
      <h4>{title}</h4>
      {split.length > 0 && <DepositParts total={sum} parts={split.map((s) => ({ label: s.label, note: stageNote({ when: s.when, pay: null, kind: s.kind }), figure: stageFigure(s, money), pay: s.pay }))} />}
      {shown.slice(split.length).map((s, i) => {
        const note = stageNote(s);
        return (
          <div key={i}>
            <span>
              {s.label}
              {s.amount !== null && (s.kind === "share" || s.kind === "ofTotal") && s.pct !== null ? ` (${s.pct}%)` : ""}
              {note && <span className="sub">{note}</span>}
            </span>
            <span>{stageFigure(s, money)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** A change after acceptance (2026-10-27): what changed, the difference, and the schedule before and after. */
function ChangeBox({ c, o, lump }: { c: CopyChange; o: CopyOption; lump: boolean }) {
  const after = stagesOf(o);
  return (
    <section className="cq-card cq-change" aria-labelledby="chg-h">
      <h2 id="chg-h">What changed since {longDate(c.sinceOn)}</h2>
      {c.items.length > 0 ? (
        <ul>
          {c.items.map((it, i) => {
            const d = lump ? null : itemDifference(it);
            return (
              <li key={i} className={it.kind}>
                <span>{changeWords(it)}</span>
                {d !== null && <span className="amt">{signedMoney(d, money)}</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="faint">The scope is the same; the price changed.</p>
      )}
      <dl>
        <div className="diff"><dt>Change, before HST</dt><dd>{signedMoney(c.difference, money)}</dd></div>
        <div><dt>Total was</dt><dd>{money(c.before.total)}</dd></div>
        <div className="now"><dt>Total now</dt><dd>{money(o.totals.total)}</dd></div>
        {paidLeft(c, o.totals.total) && (
          <>
            <div><dt>Paid so far</dt><dd>{money(paidLeft(c, o.totals.total)!.paid)}</dd></div>
            <div className="now"><dt>Left to pay</dt><dd>{money(paidLeft(c, o.totals.total)!.left)}</dd></div>
          </>
        )}
      </dl>
      {c.before.stages.length > 0 && (
        <div className="cq-pay">
          <h4>Payment schedule, before and after</h4>
          {after.map((s, i) => {
            if (!shownStage(s)) return null;
            const was = c.before.stages[i]?.amount ?? null;
            const moved = was !== null && s.amount !== null && Math.abs(was - s.amount) > 0.004;
            return (
              <div key={i}>
                <span>{s.label}</span>
                <span>
                  {moved && <s className="was">{money(was)}</s>} {s.amount !== null ? money(s.amount) : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <p className="faint">This updated quote is the record of the change. {CHANGE_ACCEPTED_WORDS} The full quote follows.</p>
    </section>
  );
}

function Sections({ sections }: { sections: CopyOption["sections"] }) {
  return (
    <>
      {sections.map((s, k) => (
        <div className="cq-sec" key={`${s.name}-${k}`}>
          <h3>
            <span>{s.name}</span>
            {/* No section totals for the customer (Albert, 2026-11-07: "too many numbers if too many sections"): each line
                keeps its own amount on a breakdown, and the price block has the total. */}
          </h3>
          <ul>
            {s.lines.map((l, j) => (
              <Line key={j} l={l} />
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/**
 * One option as the customer counts them (2026-11-26): a plain option's block, or for an option offered in several
 * floorings the "Choose your flooring" picker with each flooring's own block under it.
 */
function EntryBlock({ e, copy, numbered, end, lone = false }: { e: OptionEntry; copy: CustomerCopy; numbered: boolean; end: boolean; lone?: boolean }) {
  const no = numbered ? e.no : null;
  if (e.members.length < 2) return <OptionBlock o={copy.options[e.members[0]]} i={no} copy={copy} end={end} />;
  const grp = e.members.map((i) => copy.options[i]);
  const ranged = grp.some((o) => o.range);
  const amount = (o: CopyOption) => leadPrice(copy, o.totals).amount;
  const labels = grp.map((o) => o.choiceLabel ?? o.name);
  const figures = grp.map((o) => (o.range ? rangeText(o.range.low, o.range.high) : `${money(amount(o))} ${leadPrice(copy, o.totals).tag}`));
  const diffs = ranged ? grp.map(() => "") : grp.map((o, k) => (k === 0 ? "Included" : `${amount(o) >= amount(grp[0]) ? "+" : "-"} ${money(Math.abs(amount(o) - amount(grp[0])))}`));
  let headline: string | undefined;
  let why: string | undefined;
  if (ranged) {
    const lows = grp.map((o) => o.range?.low ?? amount(o));
    const highs = grp.map((o) => o.range?.high ?? amount(o));
    const lo = lows.indexOf(Math.min(...lows));
    const hi = highs.indexOf(Math.max(...highs));
    headline = `From ${dollars(lows[lo])} (${labels[lo]}) to ${dollars(highs[hi])} (${labels[hi]})`;
    why = "Your flooring choice sets most of the price. Each range covers the space until we've measured.";
  }
  // Choices on several installs (2026-11-30): one picker per install, from each member's flooring for it.
  const n = grp[0].choiceSlots?.length ?? 0;
  const slots =
    n > 1 && grp.every((o) => o.choiceSlots?.length === n)
      ? grp[0].choiceSlots!.map((x, k) => {
          // Floorings told apart by their key (2026-11-30: one standard material at two prices is two SKUs), shown by name.
          const id = (o: CopyOption) => o.choiceSlots![k].key ?? o.choiceSlots![k].label;
          const ids: string[] = [];
          const names: string[] = [];
          for (const o of grp) {
            if (ids.includes(id(o))) continue;
            ids.push(id(o));
            names.push(o.choiceSlots![k].label);
          }
          return { title: x.install, labels: names, pick: grp.map((o) => ids.indexOf(id(o))) };
        })
      : undefined;
  return (
    <FlooringChoices
      labels={labels}
      figures={figures}
      diffs={diffs}
      headline={headline}
      why={why}
      members={e.members}
      lone={lone}
      slots={slots}
      amounts={ranged ? undefined : grp.map(amount)}
      glue={grp.map((o) => o.widthGlue === true)}
    >
      {grp.map((o, k) => <OptionBlock key={k} o={o} i={no} copy={copy} end={end} />)}
    </FlooringChoices>
  );
}

function OptionBlock({ o, i, copy, end = false }: { o: CopyOption; i: number | null; copy: CustomerCopy; end?: boolean }) {
  const groups = partGroups(o);
  // A contract of several options (Albert, 2026-10-31): each keeps its own heading, words, work and price, then one total.
  const joined = groups.length > 1;
  // Three cards, with space between them (Albert, 2026-10-31: "more separation between the actual details and the
  // summaries"): what the option is, what it includes, and what it costs and when it is paid.
  return (
    <div className="cq-opt" id={i ? `option-${i}` : undefined}>
      <section className={`cq-card cq-opt-head${joined ? " joined" : ""}`} aria-labelledby={`opt-h-${i ?? 0}`}>
        <h2 id={`opt-h-${i ?? 0}`}>
          {i && <span className="cq-num">{isSplit(copy) ? `${scopeOf(o)} · ` : ""}Option {i}</span>}
          {joined ? "Your project" : o.name}
        </h2>
        {o.recommended && i && <span className="cq-rec">Recommended</span>}
        {joined ? (
          <p>
            {groups.length} parts, each with its own work and price below. The total and the payment schedule are for the whole project.
          </p>
        ) : (
          o.description && <p>{o.description}</p>
        )}
      </section>
      {/* A preliminary's stairs option goes as its words only (2026-11-07): no lines, so no What's included card. */}
      {(o.sections.length > 0 || o.exclusions.length > 0) && (
      <section className="cq-card cq-block" aria-label="What's included">
        <h3 className="cq-bh">What&apos;s included</h3>
        {groups.map((g, k) =>
          g.part ? (
            <div className="cq-part" key={k}>
              <div className="cq-part-h">
                <h3>
                  <span className="cq-num">Part {k + 1}</span>
                  {g.part.name}
                </h3>
                <span className="cq-part-p">
                  {money(g.part.subtotal)} <span className="faint">before HST</span>
                </span>
              </div>
              {g.part.description && <p className="cq-part-d">{g.part.description}</p>}
              <Sections sections={g.sections} />
            </div>
          ) : (
            <Sections key={k} sections={g.sections} />
          ),
        )}
        {o.exclusions.length > 0 && (
          <div className="cq-excl">
            <h4>Not included</h4>
            <ul>{o.exclusions.map((e, k) => <li key={k}>{e}</li>)}</ul>
          </div>
        )}
      </section>
      )}
      <section className="cq-card cq-block cq-price" aria-label="Price and payment">
        <h3 className="cq-bh">Price and payment</h3>
        <Totals o={o} copy={copy} end={end} />
        <BundleStep o={o} copy={copy} />
      </section>
    </div>
  );
}

/** Under an option's price (2026-11-30): what adding another area to it would save, when the quote has a bundle discount. */
function BundleStep({ o, copy }: { o: CopyOption; copy: CustomerCopy }) {
  const b = offeredBundle(copy);
  const step = b ? nextStep(b, [{ part: partOf(o), ref: o.ref ?? null }], bundleOffers(copy)) : null;
  return step ? <p className="cq-bundle-step">{optionStepWords(step)}</p> : null;
}

/** Above the options (Albert, 2026-11-30): "the wording that allows for them to know there are combo discounts when they do more than one with us". */
function BundleNote({ copy }: { copy: CustomerCopy }) {
  const note = bundleNote(offeredBundle(copy));
  if (!note) return null;
  return (
    <section className="cq-card cq-bundle" aria-labelledby="bundle-h">
      <h2 id="bundle-h">{note.title}</h2>
      <p>{note.body}</p>
      {note.list.length > 0 && (
        <ul>
          {note.list.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
      <p className="cq-bundle-how">The bundle discount comes off when you accept the areas together.</p>
    </section>
  );
}

export function CustomerQuote({
  copy,
  state,
  pdfHref,
  newerHref,
  banner,
  note: noteSlot,
  after,
  scheduleAtEnd = false,
  timePath,
}: {
  copy: CustomerCopy;
  state: CopyState;
  /** Null when the sender didn't offer the PDF (2026-10-27): no button at all. */
  pdfHref: string | null;
  newerHref: string | null;
  /** Staff preview only: a line above everything saying what this is. */
  banner?: React.ReactNode;
  /** Above the quote: what an accepted quote's customer does next (2026-10-27). Replaces the state line. */
  note?: React.ReactNode;
  /** Under the options: the Accept panel (2026-10-27). */
  after?: React.ReactNode;
  /**
   * The payment schedule once, at the end (Albert, 2026-11-26), not under each option: in the Accept panel when there is
   * one, else in PlanAtEnd. Off for an accepted quote and a change, which show the one schedule they have where it was.
   */
  scheduleAtEnd?: boolean;
  /** Where the page reports the customer's time on it (2026-11-28; `TimeBeacon`): the link's own /c/<token>/time. Absent = not counted. */
  timePath?: string;
}) {
  const c = copy.company;
  // An option offered in several floorings counts once (2026-11-26).
  const entries = optionEntries(copy);
  const several = entries.length > 1;
  const note = STATE_NOTE[state]?.(copy);
  const site = [copy.customer.siteAddress, copy.customer.siteCity].filter(Boolean).join(", ");

  return (
    <div className={`cq ${cysan.variable} ${inter.variable}`}>
      {banner}
      <header className="cq-head">
        <div className="cq-co">
          {/* The brand guide's horizontal lockup (2026-11-07), as the email's header has it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cq-logo" src="/brand/titan-flooring-logo.png" alt={c.name} width={168} height={50} />
          {c.address && <div>{c.address}</div>}
        </div>
        {pdfHref && (
          <a className="btn cq-dl" href={pdfHref}>
            {state === "accepted" ? "Download accepted PDF" : "Download PDF"}
          </a>
        )}
      </header>

      {/* Which option is on screen in each Part (Albert, 2026-11-28): the Accept panel and the schedule at the end follow it. */}
      <ViewedOptions parts={copy.options.map((o) => partOf(o))}>
      {timePath && <TimeBeacon path={timePath} />}
      <main className="cq-main">
        {noteSlot}
        {!noteSlot && note && state === "replaced" ? (
          // An old link (Albert, 2026-10-31): impossible to miss that it is an older version, with the newer one a button.
          <div className="cq-state replaced" role="status">
            <p className="cq-old-h">This is an older version of your quote</p>
            <p>{note}</p>
            {newerHref && <a className="btn primary cq-newer" href={newerHref}>See the newer quote &rarr;</a>}
          </div>
        ) : (
          !noteSlot && note && (
            <p className={`cq-state ${state}`} role="status">
              {note}
              {newerHref && (
                <>
                  {" "}
                  <a href={newerHref}>See the newer quote</a>
                </>
              )}
            </p>
          )
        )}

        <section className="cq-hero">
          {/* A preliminary's header is a solid tag, as in the email and the PDF (Albert, 2026-10-31). */}
          {copy.basis === "Preliminary" && !copy.change && <p className="cq-prelim-tag">Preliminary estimate</p>}
          <p className="cq-kicker">{copy.change ? `Updated quote · change ${copy.change.no} ·` : "Quote"} {copy.quoteNumber}{copy.version !== null ? ` · v${copy.version}` : ""}</p>
          <h1>{copy.customer.name ? `Prepared for ${copy.customer.name}` : "Your flooring quote"}</h1>
          {site && <p className="cq-site">{site}</p>}
          <dl className="cq-meta">
            <div><dt>Date</dt><dd>{longDate(copy.sentOn)}</dd></div>
            {copy.validUntil && <div><dt>Good until</dt><dd>{longDate(copy.validUntil)}</dd></div>}
          </dl>
          {copy.basis === "Preliminary" && (
            <p className="cq-prelim">{prelimNote(copy)}</p>
          )}
          {isLump(copy) && <p className="cq-lump">Priced as one sum for the project. The items below show what it includes.</p>}
        </section>

        {copy.change && copy.options[0] && <ChangeBox c={copy.change} o={copy.options[0]} lump={isLump(copy)} />}

        <BundleNote copy={copy} />

        {several ? (
          // Options side by side (Albert, 2026-10-31): pick one and its details show right here, no scrolling
          // down to it. With flooring and stairs options (2026-10-28), one switcher per scope under its heading.
          // An option offered in several floorings (2026-11-26) is one tab, its floorings chosen inside it.
          (isSplit(copy) ? scopesOf(copy) : [null]).map((scope) => {
            const mine = entries.filter((e) => !scope || scopeOf(copy.options[e.members[0]]) === scope);
            return (
              <OptionSwitcher
                key={scope ?? "all"}
                label={scope ? scopeHeading(scope, mine.length) : "Your options"}
                heading={scope ? scopeHeading(scope, mine.length) : "Your options"}
                tabs={mine.map((e) => {
                  const o = copy.options[e.members[0]];
                  const grp = e.members.map((i) => copy.options[i]);
                  const low = Math.min(...grp.map((x) => (x.range ? x.range.low : leadPrice(copy, x.totals).amount)));
                  const price = grp.length > 1 ? `from ${o.range ? dollars(low) : money(low)}` : o.range ? rangeText(o.range.low, o.range.high) : money(leadPrice(copy, o.totals).amount);
                  // Compare first (2026-12-16): the total with HST and the option's words, for one exact price only.
                  const lead = leadPrice(copy, o.totals);
                  const withHst = grp.length === 1 && !o.range && lead.addsHst ? money(o.totals.total) : null;
                  const choices = grp.length > 1 ? grp.map((x, k) => ({ index: e.members[k], price: x.range ? rangeText(x.range.low, x.range.high) : money(leadPrice(copy, x.totals).amount), withHst: !x.range && leadPrice(copy, x.totals).addsHst ? money(x.totals.total) : null })) : undefined;
                  return { no: e.no, name: o.name, price, tag: lead.tag, recommended: o.recommended, withHst, blurb: o.description || null, choices };
                })}
                panels={mine.map((e) => <EntryBlock key={e.no} e={e} copy={copy} numbered end={scheduleAtEnd} />)}
                views={mine.map((e) => e.members)}
              />
            );
          })
        ) : (
          entries.map((e) => <EntryBlock key={e.no} e={e} copy={copy} numbered={false} end={scheduleAtEnd} lone />)
        )}

        {after}
        {scheduleAtEnd && !after && <PlanAtEnd copy={copy} />}

        {/* The "Questions?" card with Call / Email buttons is gone (Albert, 2026-10-24): replies go to the
            message the quote came in. The website stays, as one quiet line. No HST number (Albert,
            2026-10-27: "This is just an estimate, so it's not like a formal invoice"). */}
        {/* The brand's mascot as a sign-off (2026-11-07). */}
        <div className="cq-signoff">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/titan-mascot-blue.png" alt="" width={96} height={94} />
          <p>Thanks for choosing {c.name}</p>
        </div>
        {c.website && <footer className="cq-legal">{c.website}</footer>}
      </main>
      </ViewedOptions>
    </div>
  );
}
