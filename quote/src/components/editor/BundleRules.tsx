"use client";

import { money } from "@/lib/format";
import { BUNDLE_RULES_MAX, ruleWords, type BundleDiscount, type BundleMatch, type BundleRule } from "@/lib/pricing/bundle";

type RuleOption = { id: string; name: string; part: string };

/**
 * The bundle discount's rules (Albert, 2026-11-30; vault 05_decisions/2026-11-30-quote-bundle-discount), in the Combined
 * options card: a default for any two or more Parts, and specific combinations of Parts, each of which may be locked to
 * one option. Every amount is typed by hand ("never auto set"), in dollars; a blank one is no rule. One applies, never
 * stacked: `bundleFor()` in src/lib/pricing/bundle.ts. Its own card since 2026-11-30 (BundleCard.tsx), whose ticks go
 * in as `children`, right above the preview of what they get.
 */
export function BundleRules({
  parts,
  options,
  bundle,
  measured,
  preview,
  onChange,
  children,
}: {
  parts: string[];
  options: RuleOption[];
  bundle: BundleDiscount | null;
  measured: boolean;
  /** What the picks above get: the bundle that fits, and the money before and after it; null = fewer than two Parts picked. */
  preview: { match: BundleMatch | null; total: number; after: number; margin: number | null; marginAfter: number | null } | null;
  onChange: (next: BundleDiscount | null) => void;
  /** Above the preview: the card's ticks (2026-11-30, BundleCard.tsx). */
  children?: React.ReactNode;
}) {
  const b: BundleDiscount = bundle ?? { any: null, rules: [] };
  const put = (next: BundleDiscount) => onChange(next.any === null && next.rules.length === 0 ? null : next);
  const setRule = (i: number, rule: BundleRule) => put({ ...b, rules: b.rules.map((r, k) => (k === i ? rule : r)) });
  const amountOf = (v: string): number | null => {
    if (v.trim() === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };
  const names = Object.fromEntries(options.map((o) => [o.id, o.name]));
  const togglePart = (i: number, part: string) => {
    const r = b.rules[i];
    if (r.parts.includes(part)) {
      // A combination is two or more Parts: the last two stay ticked.
      if (r.parts.length <= 2) return;
      const pins = { ...(r.pins ?? {}) };
      delete pins[part];
      setRule(i, { ...r, parts: r.parts.filter((p) => p !== part), ...(Object.keys(pins).length ? { pins } : { pins: undefined }) });
    } else setRule(i, { ...r, parts: parts.filter((p) => r.parts.includes(p) || p === part) });
  };
  const pin = (i: number, part: string, id: string) => {
    const r = b.rules[i];
    const pins = { ...(r.pins ?? {}) };
    if (id) pins[part] = id;
    else delete pins[part];
    setRule(i, { parts: r.parts, amount: r.amount, ...(Object.keys(pins).length ? { pins } : {}) });
  };

  return (
    <div className="ed-bundle">
      <p className="note">
        Dollars off when the customer takes two or more of these together. Typed by hand, nothing is filled in. Exactly one applies, never stacked: the combination below that fits best, else the default. Blank means none.
      </p>
      {!measured && <p className="note ed-bundle-warn">Not on a preliminary: it goes to the customer only when this quote is sent as measured.</p>}
      <div className="ed-bundle-row">
        <span>
          <b>Any two or more</b>
          <span className="faint"> (default) of {parts.join(" · ")}</span>
        </span>
        <label className="ed-bundle-amt">
          <span className="sr-only">Default bundle discount, dollars</span>$
          <input type="number" min={0} step={1} inputMode="decimal" placeholder="none" value={b.any ?? ""} onChange={(e) => put({ ...b, any: amountOf(e.target.value) })} />
        </label>
      </div>
      {b.rules.map((r, i) => (
        <div className="ed-bundle-row rule" key={i}>
          <div className="ed-bundle-parts">
            {parts.map((p) => {
              const on = r.parts.includes(p);
              const mine = options.filter((o) => o.part === p);
              return (
                <span key={p} className={on ? "on" : undefined}>
                  <label className="check-in">
                    <input type="checkbox" checked={on} disabled={on && r.parts.length <= 2} onChange={() => togglePart(i, p)} />
                    <span>{p}</span>
                  </label>
                  {on && mine.length > 1 && (
                    <select aria-label={`Lock ${p} to one option`} value={r.pins?.[p] ?? ""} onChange={(e) => pin(i, p, e.target.value)}>
                      <option value="">any option</option>
                      {mine.map((o) => (
                        <option key={o.id} value={o.id}>
                          only {o.name || "Unnamed option"}
                        </option>
                      ))}
                    </select>
                  )}
                </span>
              );
            })}
          </div>
          <label className="ed-bundle-amt">
            <span className="sr-only">Bundle discount for {ruleWords(r, names)}, dollars</span>$
            <input type="number" min={0} step={1} inputMode="decimal" placeholder="none" value={r.amount ?? ""} onChange={(e) => setRule(i, { ...r, amount: amountOf(e.target.value) })} />
          </label>
          <button type="button" className="btn small danger" onClick={() => put({ ...b, rules: b.rules.filter((_, k) => k !== i) })}>
            Remove
          </button>
        </div>
      ))}
      {parts.length > 2 || b.rules.length === 0 ? (
        <button type="button" className="btn small ed-bundle-add" disabled={b.rules.length >= BUNDLE_RULES_MAX} onClick={() => put({ ...b, rules: [...b.rules, { parts: parts.slice(0, 2), amount: null }] })}>
          + Add a combination
        </button>
      ) : null}
      {children}
      {preview === null ? (
        <p className="note">Pick two or more areas above to see which bundle discount they get.</p>
      ) : preview.match ? (
        <p className="ed-bundle-sum">
          {preview.match.rule ? <>&ldquo;{ruleWords(preview.match.rule, names)}&rdquo; applies</> : <>The default applies</>}: <b>&minus;{money(preview.match.amount)}</b>. Together {money(preview.total)} &rarr; <b>{money(preview.after)}</b> with HST
          {preview.margin !== null && preview.marginAfter !== null ? <>; margin {preview.margin.toFixed(1)}% &rarr; {preview.marginAfter.toFixed(1)}%</> : null}.
        </p>
      ) : (
        <p className="ed-bundle-sum faint">No bundle discount for these picks.</p>
      )}
    </div>
  );
}
