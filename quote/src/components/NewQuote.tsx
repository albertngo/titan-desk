"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { searchCustomersAction, startQuoteAction } from "@/app/new/actions";
import { displayPhone } from "@/lib/link/identity";
import { stageFor, TIMINGS, type Timing } from "@/lib/link/lead";
import { isOrigin, ORIGINS, replaceable } from "@/lib/link/origin";
import type { NewQuoteKind } from "@/lib/link/newQuote";
import { distinctNames, MAX_QUICK_OPTIONS, type QuickChoice, type QuickProfile } from "@/lib/quick/plan";
import type { CustomerSearch, FoundCustomer } from "@/lib/quotes/types";
import { money } from "@/lib/format";
import { Conversation } from "./Conversation";
import { BUILDINGS } from "@/lib/quick/plan";
import { Chips, copyWork, estimateWork, glueWait, initialWork, QuickWork, workInput, type WorkState } from "./QuickWork";
import { DESCRIPTION_MAX } from "@/lib/quotes/group";
import { PastQuotes, type PickedVersion } from "./PastQuotes";
import type { DuplicateOf } from "@/lib/quotes/past";
import type { SiteChoice } from "@/lib/link/repeatSite";

type Choice = { contactId: string; opportunityId: string | null } | { newCustomer: true } | null;

const blankCustomer = { firstName: "", lastName: "", phone: "", email: "", address: "", city: "" };

/**
 * Start a quote: find the customer in GHL, pick the opportunity (or a new one), answer the
 * timing question. Customer details are never typed here unless the customer is brand new.
 * Two kinds (Albert, 2026-10-18): a preliminary adds the quick form and becomes v1 Preliminary; a
 * full quote stops at the timing question and opens v1 Measured, empty, in the editor.
 * `conversation`: show the picked customer's GHL conversation under the customer (off in Customer view).
 */
export function NewQuote({ ghlWrites, choices, profiles, kind, conversation = false, duplicate = null }: { ghlWrites: boolean; choices: QuickChoice[]; profiles: QuickProfile[]; kind: NewQuoteKind; conversation?: boolean; duplicate?: DuplicateOf | null }) {
  const prelim = kind === "preliminary";
  /** One quick form per option (Albert, 2026-10-31): tabs over the Job card; each becomes an option of v1. */
  const [works, setWorks] = useState<WorkState[]>(() => [initialWork(choices)]);
  const [tab, setTab] = useState(0);
  const work = works[Math.min(tab, works.length - 1)];
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<CustomerSearch | null>(null);
  const [searching, startSearch] = useTransition();
  const [choice, setChoice] = useState<Choice>(null);
  const [nc, setNc] = useState(blankCustomer);
  const [timing, setTiming] = useState<Timing | null>(null);
  /** What version 1 goes out as (Albert, 2026-11-07): picked on both screens, Preliminary for a completely new quote. */
  // A duplicate starts the way the quote it copies went (2026-11-16).
  const [basis, setBasis] = useState<"Preliminary" | "Measured">(duplicate?.basis ?? "Preliminary");
  const [confirmed, setConfirmed] = useState(false);
  /** A repeat customer's site (2026-12-17): asked only when the contact's address is already one of their quotes' site. */
  const [site, setSite] = useState<SiteChoice>("new");
  const [newSite, setNewSite] = useState({ address: "", city: "" });
  /** Where they found us (2026-10-27): preliminaries only; fills Quote Origin and Source in GHL where blank. */
  const [origin, setOrigin] = useState("");
  /** The quote's description (2026-11-03): optional, staff only, shown under the name on All quotes. */
  const [description, setDescription] = useState("");
  /** Building Type (Albert, 2026-12-01: "yes required"; "it should be in the new quote screen too"): every quote, either basis. */
  const [building, setBuilding] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** Set when a "new" customer turned out to be in GHL already; the matches are in `result`. */
  const [dupeNote, setDupeNote] = useState<string | null>(null);
  const [creating, startCreate] = useTransition();
  /** Start from a past quote (2026-11-16): the editor opens on this version's options, ready to copy. Staff only. */
  const [copyFrom, setCopyFrom] = useState<PickedVersion | null>(duplicate ? { versionId: duplicate.versionId, words: duplicate.words } : null);
  /** Duplicate quote (2026-11-16): every option comes over by itself; a version picked here is ticked through instead. */
  const copyAll = duplicate !== null && copyFrom?.versionId === duplicate.versionId;
  const [pastOpen, setPastOpen] = useState(false);

  function choose(next: Choice) {
    setChoice(next);
    setSite("new");
    setNewSite({ address: "", city: "" });
    setOrigin("");
    setError(null);
    setDupeNote(null);
  }

  const customers = result?.ok ? result.customers : [];
  const picked: FoundCustomer | null = choice && "contactId" in choice ? (customers.find((c) => c.contact.id === choice.contactId) ?? null) : null;
  const isNew = choice !== null && "newCustomer" in choice;
  const repeat = picked?.sameSite?.length ? picked.sameSite : null;

  function search(e?: React.FormEvent) {
    e?.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    setError(null);
    setDupeNote(null);
    startSearch(async () => {
      setResult(await searchCustomersAction(q));
      setChoice(null);
    });
  }

  function create(forceNew = false) {
    setError(null);
    const shared = { timing, basis, kind: prelim ? "preliminary" : "measured", works: prelim ? works.map((w) => workInput({ ...w, building }, choices)) : undefined, building, origin: prelim && origin ? origin : undefined, description: description.trim() || undefined };
    const input = picked
      ? { ...shared, contactId: picked.contact.id, opportunityId: (choice as { opportunityId: string | null }).opportunityId, addressConfirmed: confirmed, ...(repeat && picked.contact.address ? { site, newSite: site === "new" ? newSite : undefined } : {}) }
      : { ...shared, newCustomer: nc, forceNew };
    startCreate(async () => {
      const r = await startQuoteAction(input, copyFrom?.versionId ?? null, copyAll);
      if (!r || r.ok) return;
      if (r.duplicates?.length) {
        // Show who GHL already has; picking one turns this into an existing-customer quote.
        setResult({ ok: true, customers: r.duplicates });
        setChoice(null);
        setDupeNote(r.message);
      } else setError(r.message);
    });
  }

  const linked = picked !== null && (choice as { opportunityId: string | null }).opportunityId !== null;
  const siteReady = !(repeat && picked?.contact.address && site === "new" && !newSite.address.trim());
  const ready = timing !== null && building !== "" && siteReady && (picked !== null || (isNew && (nc.firstName.trim() || nc.lastName.trim()) && (nc.phone.trim() || nc.email.trim())));
  const estimates = prelim ? works.map((w) => estimateWork(choices, profiles, w)) : [];
  const names = distinctNames(estimates);
  const estimate = prelim ? estimates[Math.min(tab, works.length - 1)] : null;
  // Every tab's glue and tied material must be picked before Create (2026-11-06): never a default.
  const tag = (g: string, i: number) => (works.length > 1 ? `${g} (option ${i + 1})` : g);
  const glueNote = prelim ? glueWait(estimates.flatMap((e, i) => e.needsGlue.map((g) => tag(g, i))), estimates.flatMap((e, i) => e.needsMaterial.map((g) => tag(g, i)))) : null;

  /** A tab's change. Building and the description are the quote's, so a change to either goes on every tab. */
  function setWork(next: WorkState) {
    const at = Math.min(tab, works.length - 1);
    setWorks(works.map((w, i) => (i === at ? next : { ...w, building: next.building, description: next.description })));
  }
  function addWork(from: WorkState | null) {
    if (works.length >= MAX_QUICK_OPTIONS) return;
    const blank = initialWork(choices);
    const next = from ? copyWork(from) : { ...blank, building: work.building, description: work.description };
    setWorks([...works, next]);
    setTab(works.length);
  }
  function removeWork(at: number) {
    if (works.length < 2 || !window.confirm(`Remove option ${at + 1}, ${names[at]}?`)) return;
    setWorks(works.filter((_, i) => i !== at));
    setTab(Math.max(0, Math.min(tab > at ? tab - 1 : tab, works.length - 2)));
  }

  // Sections in order (Albert, 2026-10-18): Job → Customer → Timeline. The job card is only on a
  // preliminary, so the numbers are counted, not typed.
  const hasJob = prelim;
  const step = (n: number) => (hasJob ? n : n - 1);

  return (
    <div className="page newq">
      <div className="pagehead">
        <div className="titles">
          <Link className="crumb" href="/">← Quotes</Link>
          <h1>{duplicate ? "Duplicate quote" : prelim ? "From quick form" : "New quote"}</h1>
          <p>
            {duplicate
              ? `A new quote with every option from ${duplicate.words}. Find the customer in GHL (any customer, any opportunity) and say when they plan to do the project. The old quote is not changed.`
              : prelim
              ? "Pick the work, find the customer in GHL and their opportunity, then say when they plan to do the project. Choose below whether it goes out as a preliminary or a measured quote."
              : "Find the customer in GHL, pick their opportunity and say when they plan to do the project. The quote opens empty in the editor; choose below whether it goes out as a preliminary or a measured quote."}
          </p>
        </div>
      </div>

      {hasJob && (
        <section className="card">
          <div className="card-h">1 · Job <span className="right">Preliminary, not measured</span></div>
          <div className="card-b">
            {/* Several options from one form (2026-10-31): a tab each, named for what it installs. */}
            <nav className="tabs nq-tabs" aria-label="Options">
              {works.map((w, i) => (
                <button key={i} type="button" className="tab" aria-current={i === Math.min(tab, works.length - 1) ? "page" : undefined} onClick={() => setTab(i)}>
                  <span className="t-part">Option {i + 1}</span>
                  {estimates[i].lines > 0 ? names[i] : "Nothing yet"}
                  {estimates[i].lines > 0 && <span className="t-amt">{money(estimates[i].total)}</span>}
                </button>
              ))}
              {works.length < MAX_QUICK_OPTIONS && (
                <>
                  <span className="tab-sep" aria-hidden />
                  <button type="button" className="tab" onClick={() => addWork(null)}>+ Another option</button>
                  <button type="button" className="tab" onClick={() => addWork(work)} title="A copy of this option, to change a few things">Duplicate</button>
                </>
              )}
              {works.length > 1 && (
                <button type="button" className="tab nq-tab-x" onClick={() => removeWork(Math.min(tab, works.length - 1))}>Remove option {Math.min(tab, works.length - 1) + 1}</button>
              )}
            </nav>
            <QuickWork key={Math.min(tab, works.length - 1)} choices={choices} profiles={profiles} value={work} onChange={setWork} quoteWide={works.length > 1 ? "shared" : "one"} showBuilding={false} />
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-h">{step(2)} · Customer</div>
        <div className="card-b nq-body">
          <form className="nq-search" onSubmit={search} role="search">
            <input
              id="nq-query"
              className="in"
              placeholder="Name, phone or email"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search GHL contacts"
            />
            <button className="btn primary" type="submit" disabled={searching || query.trim().length < 2}>
              {searching ? "Searching…" : "Search GHL"}
            </button>
          </form>

          {dupeNote && (
            <div className="banner warn nq-dupe" role="alert">
              <p>{dupeNote}</p>
              <button type="button" className="btn small" disabled={creating || timing === null} onClick={() => create(true)}>
                It&apos;s a different person, create new
              </button>
            </div>
          )}
          {result && !result.ok && (
            <div className={`banner ${result.reason === "not-configured" ? "warn" : "bad"}`}>
              {result.message} You can still add them as a new customer below.
            </div>
          )}
          {result?.ok && customers.length === 0 && <p className="empty">Nobody in GHL matches “{query.trim()}”.</p>}

          {customers.length > 0 && (
            <ul className="nq-list" aria-label="Matching contacts">
              {customers.map(({ contact, opportunities }) => {
                const on = picked?.contact.id === contact.id;
                const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.name || "No name";
                return (
                  <li key={contact.id} className={`nq-contact${on ? " on" : ""}`}>
                    <button type="button" className="nq-who" aria-pressed={on} onClick={() => { choose({ contactId: contact.id, opportunityId: null }); setConfirmed(false); }}>
                      <span className="nm">{name}</span>
                      <span className="mt">{[displayPhone(contact.phone), contact.email, [contact.address, contact.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "No details on the contact"}</span>
                    </button>
                    {on && (
                      <fieldset className="nq-opps">
                        <legend>Which work is this quote for?</legend>
                        {opportunities.map((o) =>
                          o.existing ? (
                            <div key={o.id} className="nq-opp taken">
                              <span className="nm">{o.name ?? "Opportunity"}</span>
                              <span className="mt">{[o.pipeline, o.stage, o.status].filter(Boolean).join(" · ")}</span>
                              <span className="mt">
                                Already quoted as <b>{o.existing.quoteNumber ?? "a quote"}</b>
                                {o.existing.versionId && <> · <Link href={`/q/${o.existing.versionId}`}>Open it</Link></>}
                              </span>
                            </div>
                          ) : (
                            <label key={o.id} className="nq-opp">
                              <input type="radio" name="nq-opp" checked={(choice as { opportunityId: string | null }).opportunityId === o.id} onChange={() => choose({ contactId: contact.id, opportunityId: o.id })} />
                              <span className="nm">{o.name ?? "Opportunity"}</span>
                              <span className="mt">{[o.pipeline, o.stage, o.status].filter(Boolean).join(" · ")}</span>
                            </label>
                          ),
                        )}
                        {opportunities.length > 0 && (
                          <div className="opp-or" aria-hidden="true">
                            <span>or</span>
                          </div>
                        )}
                        <label className="nq-opp new">
                          <input type="radio" name="nq-opp" checked={(choice as { opportunityId: string | null }).opportunityId === null} onChange={() => choose({ contactId: contact.id, opportunityId: null })} />
                          <span className="nm">+ New opportunity for this customer</span>
                          <span className="mt">Different work from anything listed above</span>
                        </label>
                      </fieldset>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <button type="button" className={`linkbtn nq-newtoggle${isNew ? " on" : ""}`} onClick={() => choose(isNew ? null : { newCustomer: true })} aria-expanded={isNew}>
            {isNew ? "Cancel new customer" : "Not in GHL? Add a new customer"}
          </button>
          {isNew && (
            <div className="form nq-form">
              {(
                [
                  ["firstName", "First name", "given-name"],
                  ["lastName", "Last name", "family-name"],
                  ["phone", "Phone", "tel"],
                  ["email", "Email", "email"],
                  ["address", "Site address (if they gave it)", "street-address"],
                  ["city", "City", "address-level2"],
                ] as const
              ).map(([k, label, ac]) => (
                <label key={k}>
                  {label}
                  <input id={`nq-${k}`} className="in" autoComplete={ac} value={nc[k]} onChange={(e) => setNc({ ...nc, [k]: e.target.value })} />
                </label>
              ))}
            </div>
          )}

          {picked && (
            <div className="nq-site">
              <span className="nq-site-h">Site address</span>
              {picked.contact.address && repeat ? (
                <>
                  {/* A repeat customer (Albert, 2026-12-17: "it will most likely be for a different one"): flag it and ask. */}
                  <p className="nq-repeat">
                    The contact&apos;s address, <b>{[picked.contact.address, picked.contact.city].filter(Boolean).join(", ")}</b>, is already the site of{" "}
                    {repeat.map((q, i) => (
                      <span key={q.versionId ?? i}>
                        {i > 0 && ", "}
                        {q.versionId ? <Link href={`/q/${q.versionId}`}>{q.quoteNumber ?? "a quote"}</Link> : (q.quoteNumber ?? "a quote")}
                        {q.won && " (won)"}
                      </span>
                    ))}
                    . A new quote is usually somewhere else. Where is this one?
                  </p>
                  <fieldset className="nq-opps">
                    <legend className="sr-only">Where is this quote?</legend>
                    <label className="nq-opp">
                      <input type="radio" name="nq-site" checked={site === "new"} onChange={() => setSite("new")} />
                      <span className="nm">A new site</span>
                      <span className="mt">Type it below. It goes on the GHL contact, as the next job&apos;s address.</span>
                    </label>
                    <label className="nq-opp">
                      <input type="radio" name="nq-site" checked={site === "same"} onChange={() => setSite("same")} />
                      <span className="nm">The same site</span>
                      <span className="mt">Another unit or area at the same address. Say which in the description below.</span>
                    </label>
                    <label className="nq-opp">
                      <input type="radio" name="nq-site" checked={site === "unknown"} onChange={() => { setSite("unknown"); setConfirmed(false); }} />
                      <span className="nm">Not known yet</span>
                      <span className="mt">No address for now. Put the new site on the GHL contact when you get it, and the quote follows.</span>
                    </label>
                  </fieldset>
                  {site === "new" && (
                    <div className="nq-form">
                      <label>
                        Site address
                        <input id="nq-site-address" className="in" autoComplete="street-address" value={newSite.address} onChange={(e) => setNewSite({ ...newSite, address: e.target.value })} />
                      </label>
                      <label>
                        City
                        <input id="nq-site-city" className="in" autoComplete="address-level2" value={newSite.city} onChange={(e) => setNewSite({ ...newSite, city: e.target.value })} />
                      </label>
                    </div>
                  )}
                  {site !== "unknown" && (
                    <>
                      <label className="check-in">
                        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                        {site === "new" ? "Checked with the customer: this is the site" : "This is the site for this quote"}
                      </label>
                      {!confirmed && <p className="note">Left unticked, the quote shows it as unconfirmed until it&apos;s confirmed at booking.</p>}
                    </>
                  )}
                </>
              ) : picked.contact.address ? (
                <>
                  <p>
                    The contact&apos;s address is <b>{[picked.contact.address, picked.contact.city].filter(Boolean).join(", ")}</b>.
                  </p>
                  <label className="check-in">
                    <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                    This is the site for this quote
                  </label>
                  {!confirmed && <p className="note">Left unticked, the quote shows it as unconfirmed until it&apos;s confirmed at booking.</p>}
                </>
              ) : (
                <p className="muted">No address on the contact. That&apos;s fine for a preliminary: type it on the GHL contact when you get it, or the booking automation will ask them.</p>
              )}
            </div>
          )}
          {/* Where they found us (2026-10-27): preliminaries only. GHL's value is kept when it has one. */}
          {prelim && (picked || isNew) && (
            <div className="nq-origin">
              {picked && isOrigin(picked.contact.origin) ? (
                <p className="muted">
                  Found us via <b>{picked.contact.origin}</b>, from GHL. It stays as it is.
                </p>
              ) : (
                <label>
                  <span className="k">Where did they find us?</span>
                  <select className="in" value={origin} onChange={(e) => setOrigin(e.target.value)} disabled={creating}>
                    <option value="">Choose…</option>
                    {ORIGINS.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                  <span className="sub">
                    {picked && !replaceable(picked.contact.source)
                      ? `Goes into Quote Origin and the opportunity's Source in GHL. The contact's Source stays “${picked.contact.source}”.`
                      : `Goes into Quote Origin and Source in GHL, on the contact and the opportunity${
                          picked?.contact.source ? `, replacing “${picked.contact.source}”` : ""
                        }. A source that is already one of these options is kept.`}
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      </section>

      {/* What the customer told us, with their photos, while the job above is priced (Albert, 2026-10-20). */}
      {conversation && picked && <Conversation key={picked.contact.id} contactId={picked.contact.id} defaultOpen />}

      <section className="card">
        <div className="card-h">{step(3)} · Timeline <span className="right">When are they planning to do the project?</span></div>
        <div className="card-b">
          <div className="nq-seg" role="radiogroup" aria-label="Project timing">
            {TIMINGS.map((t) => (
              <label key={t} className={`nq-seg-b${timing === t ? " on" : ""}`}>
                <input type="radio" name="nq-timing" checked={timing === t} onChange={() => setTiming(t)} />
                <span className="nm">{t}</span>
                <span className={`chip ${stageFor(t) === "Hot" ? "bad" : stageFor(t) === "Warm" ? "warn" : ""}`}>{stageFor(t)}</span>
              </label>
            ))}
          </div>
          {/* Building Type (2026-12-01): required on every new quote; the first-day text's arrival time follows it. */}
          <div className="nq-site nq-building">
            <span className="nq-site-h">Building type <span className="faint">(required)</span></span>
            <Chips label="Building type" options={BUILDINGS} value={building} onChange={setBuilding} />
          </div>
          {/* Quote Description (2026-11-03): several quotes for one customer at one address (a building's units) read apart on All quotes. */}
          <label className="nq-site nq-desc">
            <span className="nq-site-h">Description <span className="faint">(optional, staff only)</span></span>
            <input
              className="in"
              value={description}
              maxLength={DESCRIPTION_MAX}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Unit 1204 · kitchen + hall"
            />
            <span className="note">Shows under the customer&apos;s name on All quotes. The customer never sees it. You can change it later on the quote page.</span>
          </label>
        </div>
      </section>

      {/* Start from a past quote (Albert, 2026-11-16): reuse another quote's options. Hidden in Customer view, like the conversation. */}
      {conversation && (
        <section className="card">
          <div className="card-h">{duplicate ? "Duplicating" : "Start from a past quote"} <span className="right faint">{duplicate ? `${duplicate.optionCount} option${duplicate.optionCount === 1 ? "" : "s"}` : "Optional"}</span></div>
          <div className="card-b">
            {copyFrom ? (
              <p className="note">
                {copyAll ? (
                  <>Every option from <b>{copyFrom.words}</b> comes over as the editor opens: an exact copy, prices and discounts included.</>
                ) : (
                  <>The editor opens with <b>{copyFrom.words}</b> ready to copy: you pick which options come over.</>
                )}{" "}
                <button type="button" className="linkbtn" onClick={() => setCopyFrom(null)} disabled={creating}>Don&apos;t copy</button>
              </p>
            ) : pastOpen ? (
              <PastQuotes busy={creating} onPick={(p) => { setCopyFrom(p); setPastOpen(false); }} />
            ) : (
              <p className="note">
                Same kind of job as one you&apos;ve quoted before?{" "}
                <button type="button" className="linkbtn" onClick={() => setPastOpen(true)}>Find the past quote</button>
              </p>
            )}
          </div>
        </section>
      )}

      {/* Preliminary or measured (2026-11-07): what version 1 goes out as, whichever screen this is. */}
      <section className="card">
        <div className="card-h">This quote goes out as <span className="right">You can pick again for every new version</span></div>
        <div className="card-b">
          <div className="nq-seg" role="radiogroup" aria-label="This quote goes out as">
            {(["Preliminary", "Measured"] as const).map((b) => (
              <label key={b} className={`nq-seg-b${basis === b ? " on" : ""}`}>
                <input type="radio" name="nq-basis" checked={basis === b} onChange={() => setBasis(b)} />
                <span className="nm">{b}</span>
              </label>
            ))}
          </div>
          <p className="note">
            {basis === "Preliminary"
              ? "A preliminary goes as a price range, with no good-until date, before anyone has measured."
              : "A measured quote goes as one price with a good-until date, and flooring options start with Delivery."}
          </p>
        </div>
      </section>

      <div className="nq-foot">
        {(picked || isNew) && (
          <p className="note">
            {linked
              ? ghlWrites
                ? "This quote is tied to the opportunity you picked. Its quote number and timing go to GHL."
                : "This quote is tied to the opportunity you picked."
              : ghlWrites
                ? `GHL gets ${isNew ? "a new contact and " : ""}a new opportunity in Lead Qualification${timing ? `, at ${stageFor(timing)}` : ""}.`
                : "GHL will need a new opportunity for this. Until that's automatic, the quote is saved as Needs linking; create the opportunity in GHL and link it."}
          </p>
        )}
        {error && <div className="banner bad" role="alert">{error}</div>}
      </div>
      <div className="qw-foot" aria-live="polite">
        {estimate ? (
          <div className="est">
            <span className="k">{works.length > 1 ? `Option ${Math.min(tab, works.length - 1) + 1} of ${works.length}` : `${basis} estimate`}</span>
            <b>{money(estimate.total)}</b>
            <span className="faint">{estimate.lines} line{estimate.lines === 1 ? "" : "s"}, before discount and HST</span>
          </div>
        ) : (
          <div className="est">
            <span className="k">{basis} quote</span>
            <span className="faint">{copyAll ? "Opens in the editor with the options copied" : copyFrom ? "Opens in the editor, ready to copy" : "Opens empty in the editor"}</span>
          </div>
        )}
        {glueNote && <span className="sand-flag" role="status">{glueNote}</span>}
        <button className="btn primary" type="button" disabled={!ready || creating || glueNote !== null} title={building === "" ? "Pick the building type first" : (glueNote ?? undefined)} onClick={() => create()}>
          {creating ? "Creating…" : `Create ${basis.toLowerCase()}${prelim && works.length > 1 ? `, ${works.length} options` : ""}`}
        </button>
      </div>
    </div>
  );
}
