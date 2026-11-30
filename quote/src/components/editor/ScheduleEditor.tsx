"use client";

import { useId } from "react";
import type { StageAmount } from "@/lib/calc";
import { money } from "@/lib/format";
import { PAYMENT_ROUND } from "@/lib/calc";
import { autoReason, depositSplit, MAX_STAGES, OFFERED_PRESETS, PAY_HOWS, PAY_LABELS, payChoices, payFollowsHst, PRESETS, sameSchedule, scheduleProblems, shareOfRest, withAddedStage, type PayHow, type PaymentSchedule, type PresetKey, type ScheduleStage, type StagePart } from "@/lib/pricing/schedule";

/**
 * The payment schedule in the editor's terms (Albert, 2026-10-27): pick a preset, then change any
 * stage's name, share, "when" and how it is paid. The last stage is always the balance. Every change
 * makes the schedule "Custom". Amounts are shown for the option on screen; the rules and the checks
 * are in src/lib/pricing/schedule.ts, the money in src/lib/calc.ts.
 *
 * Automatic (2026-11-05): a version with no schedule of its own follows `auto` (cash with no HST, the material first
 * when only the material carries HST, else 35 / 35 / 30), and changes with the quote's HST. Picking the preset it
 * already is keeps it automatic; picking anything else stores that one.
 */
export function ScheduleEditor({
  schedule: stored,
  auto,
  cash,
  flags = [],
  onChange,
  amounts,
  title = "Payment schedule",
  autoTip,
  pickIsOverride = false,
}: {
  schedule: PaymentSchedule | null;
  /** What the version gets with no schedule of its own (2026-11-05). */
  auto: PaymentSchedule;
  /**
   * Whether the option (or the options together) is paid in cash (2026-11-30): the pay words follow it (`payFollowsHst()`),
   * and each payment offers only the ways that fit. Absent = every way, as before.
   */
  cash?: boolean;
  /**
   * Where it goes against the HST rules (2026-11-05; `ruleBreaks()`): shown here, and the send is refused until it is
   * fixed or kept anyway with the override (2026-11-26).
   */
  flags?: string[];
  onChange: (next: PaymentSchedule | null) => void;
  /** The stages in dollars for the option on screen, in order. */
  amounts: StageAmount[];
  /** The heading (2026-11-26): "Payment schedule for option: <name>", or the combined schedule's. */
  title?: React.ReactNode;
  /** In place of the automatic schedule's reason, when it says something else (the combined schedule, 2026-11-26). */
  autoTip?: string;
  /**
   * The combined schedule (2026-11-26): anything picked by hand is itself the override, so a rule it goes against is
   * said, never blocking, with no Keep button.
   */
  pickIsOverride?: boolean;
}) {
  const hid = useId();
  // The cash words follow the option (Albert, 2026-11-30), so what is shown is what the customer gets.
  const follow = (x: PaymentSchedule) => (cash === undefined ? x : payFollowsHst(x, cash));
  const schedule = stored ? follow(stored) : null;
  const s = schedule ?? auto;
  const ways = cash === undefined ? PAY_HOWS : payChoices(cash);
  // A schedule saved with a preset that is no longer offered (2026-11-30) still shows under its own name.
  const retired = s.preset !== "custom" && !OFFERED_PRESETS.includes(s.preset) ? s.preset : null;
  const problems = scheduleProblems(s);
  const depN = depositSplit(s.stages.map((x) => ({ kind: x.part.kind })));
  // An override stays with the schedule through stage edits (2026-11-26); picking a preset starts fresh without it.
  const edit = (stages: ScheduleStage[]) => onChange({ preset: "custom", stages, round: s.round ?? PAYMENT_ROUND, ...(s.override ? { override: true } : {}) });
  const patch = (i: number, p: Partial<ScheduleStage>) => edit(s.stages.map((x, k) => (k === i ? { ...x, ...p } : x)));
  // A typed percent or dollar figure (2026-11-26) remembers what the stage was; clearing it or typing 0 puts that back.
  const setPart = (i: number, part: StagePart) => patch(i, { part, reset: s.stages[i].reset ?? s.stages[i].part });
  const resetPart = (i: number) => {
    const x = s.stages[i];
    if (!x.reset) return;
    const { reset, ...rest } = x;
    edit(s.stages.map((y, k) => (k === i ? { ...rest, part: reset } : y)));
  };
  const typed = (raw: string) => {
    const t = raw.replace(/[$,%\s]/g, "");
    return t === "" ? 0 : Number(t);
  };
  const pick = (key: PresetKey) => {
    if (key === "custom") return;
    // The automatic one is stored as nothing at all, so it keeps following the quote's HST.
    const next = follow(PRESETS[key].schedule());
    onChange(key === auto.preset || sameSchedule(next, auto) ? null : next);
  };
  // On a "paid so far" schedule the added payment is one too (2026-11-28): `withAddedStage()`.
  const add = () => edit(withAddedStage(s.stages));
  const ofRest = shareOfRest(s.stages);

  return (
    <div className="sched" aria-labelledby={hid}>
      <div className="sched-h">
        <span id={hid}>{title}</span>
        <select aria-label="Payment schedule preset" value={s.preset} onChange={(e) => pick(e.target.value as PresetKey)}>
          {OFFERED_PRESETS.map((k) => (
            <option key={k} value={k}>
              {PRESETS[k].name}
              {k === auto.preset ? " (automatic)" : ""}
            </option>
          ))}
          {retired && (
            <option value={retired} disabled>
              {PRESETS[retired].name} (no longer offered)
            </option>
          )}
          {s.preset === "custom" && <option value="custom">Custom</option>}
        </select>
      </div>
      {!schedule ? (
        <p className="sched-tip">
          {autoTip ?? <>{autoReason(auto)} It follows the quote&rsquo;s HST and material until you change it.</>}
        </p>
      ) : (
        !sameSchedule(schedule, auto) && (
          <p className="sched-tip">
            Picked by hand. The automatic one for this quote is {PRESETS[auto.preset as Exclude<PresetKey, "custom">]?.name ?? "35 / 35 / 30"}.{" "}
            <button type="button" className="linkbtn" onClick={() => onChange(null)}>
              Use it
            </button>
          </p>
        )
      )}
      {/* The HST rules (2026-11-05), with an override (Albert, 2026-11-26: "clarify why and have an override if we want to"). */}
      {flags.length > 0 &&
        (pickIsOverride && schedule ? (
          <div className="sq-msg" role="status">
            <b>Picked by hand, so it goes as it is</b>
            <ul>
              {flags.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <button type="button" className="linkbtn" onClick={() => onChange(null)}>
              Use the automatic one ({PRESETS[auto.preset as Exclude<PresetKey, "custom">]?.name ?? "35 / 35 / 30"})
            </button>
          </div>
        ) : s.override ? (
          <div className="sq-msg" role="status">
            <b>Kept against the HST rule, on purpose</b>
            <ul>
              {flags.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <button type="button" className="linkbtn" onClick={() => onChange({ ...s, override: undefined })}>
              Undo: follow the rule again
            </button>
          </div>
        ) : (
          <div className="sq-msg warn" role="status">
            <b>This schedule goes against the HST rule, so the quote can&apos;t be sent yet</b>
            <ul>
              {flags.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p className="sched-tip">
              The rule keeps the payment instructions in step with where HST is charged. Fix the schedule (for example, pick the automatic one), or keep it as it is if you mean it.
            </p>
            <div className="sched-override">
              <button type="button" className="btn small" onClick={() => onChange({ ...s, override: true })}>
                Keep this schedule anyway
              </button>
              {schedule && !sameSchedule({ ...schedule, override: undefined }, auto) && (
                <button type="button" className="linkbtn" onClick={() => onChange(null)}>
                  Use the automatic one ({PRESETS[auto.preset as Exclude<PresetKey, "custom">]?.name ?? "35 / 35 / 30"})
                </button>
              )}
            </div>
          </div>
        ))}
      <ol className="sched-l">
        {/* A deposit in parts (Albert, 2026-11-26: "separation for rest of the deposit combined like the customer quote
            page"): its rows sit together under one Deposit header with their total. */}
        {depN >= 2 && (
          <li className="sched-dep-h">
            <span>
              <b>Deposit</b> <span className="faint">· both parts on acceptance, paid two ways</span>
            </span>
            <span className="amt">{amounts.length >= depN ? money(amounts.slice(0, depN).reduce((t, x) => t + x.amount, 0)) : ""}</span>
          </li>
        )}
        {s.stages.map((x, i) => {
          const last = i === s.stages.length - 1;
          const a = amounts[i];
          const inDep = depN >= 2 && i < depN;
          return (
            <li key={`${i}:${JSON.stringify(x)}:${a?.amount ?? ""}`} className={`sched-r${inDep ? " dep" : ""}${inDep && i === depN - 1 ? " dep-end" : ""}`}>
              <input className="cell-in" aria-label="Payment name" defaultValue={x.label} onBlur={(e) => e.currentTarget.value !== x.label && patch(i, { label: e.currentTarget.value })} />
              <span className="sched-part">
                {x.part.kind === "share" || x.part.kind === "topUp" || x.part.kind === "ofTotal" || x.part.kind === "upTo" ? (
                  <>
                    <input
                      className="cell-in num"
                      inputMode="decimal"
                      aria-label="Share, percent"
                      defaultValue={String(x.part.pct)}
                      onBlur={(e) => {
                        const v = typed(e.currentTarget.value);
                        if (!Number.isFinite(v)) return;
                        if (v === 0) return resetPart(i);
                        if ((x.part.kind === "share" || x.part.kind === "topUp" || x.part.kind === "ofTotal" || x.part.kind === "upTo") && v !== x.part.pct) setPart(i, { kind: x.part.kind, pct: v });
                      }}
                    />
                    {x.part.kind === "ofTotal" ? "% of the total" : x.part.kind === "share" && ofRest ? "% of the rest" : "%"}
                  </>
                ) : x.part.kind === "materials" ? (
                  "the material"
                ) : x.part.kind === "amount" ? (
                  x.reset ? (
                    <>
                      fixed{" "}
                      <button type="button" className="linkbtn" onClick={() => resetPart(i)}>
                        reset
                      </button>
                    </>
                  ) : (
                    money(x.part.amount)
                  )
                ) : (
                  "the balance"
                )}
              </span>
              <input className="cell-in sched-when" aria-label="When it is due" placeholder="When" defaultValue={x.when} onBlur={(e) => e.currentTarget.value !== x.when && patch(i, { when: e.currentTarget.value })} />
              <select aria-label="How it is paid" value={x.pay ?? ""} onChange={(e) => patch(i, { pay: (e.target.value || null) as PayHow })}>
                {!cash && <option value="">Not said</option>}
                {(ways.includes(x.pay as Exclude<PayHow, null>) || x.pay === null ? ways : [...ways, x.pay]).map((p) => (
                  <option key={p} value={p}>
                    {PAY_LABELS[p]}
                  </option>
                ))}
              </select>
              {/* The dollar figure is typed too (2026-11-26): it fixes this payment and the rest follow; clear or 0 resets. */}
              {a && !last && x.part.kind !== "materials" ? (
                <span className={`sched-amt${a.amount < 0 ? " bad" : ""}`}>
                  <input
                    className="cell-in num sched-dollar"
                    inputMode="decimal"
                    aria-label={`${x.label}, dollars`}
                    defaultValue={a.amount.toFixed(2)}
                    onBlur={(e) => {
                      const v = typed(e.currentTarget.value);
                      if (!Number.isFinite(v)) return;
                      if (v <= 0) return resetPart(i);
                      if (Math.abs(v - a.amount) >= 0.005) setPart(i, { kind: "amount", amount: Math.round(v * 100) / 100 });
                    }}
                  />
                  <span className="faint"> · {a.pct}%</span>
                </span>
              ) : (
                <span className={`sched-amt${a && a.amount < 0 ? " bad" : ""}`}>{a ? `${money(a.amount)} · ${a.pct}%` : ""}</span>
              )}
              {!last && i > 0 ? (
                <button type="button" className="linkbtn" aria-label={`Remove ${x.label}`} onClick={() => edit(s.stages.filter((_, k) => k !== i))}>
                  Remove
                </button>
              ) : (
                <span />
              )}
              {/* A share that is not of the total (2026-11-28), so it can't be read as "paid so far". */}
              {x.part.kind === "share" && ofRest && (
                <p className="sched-help">
                  {x.part.pct}% of what is left after the {s.stages.some((y) => y.part.kind === "materials") ? "material" : "fixed payments"}, not of the total.
                  {a ? ` This payment: ${money(a.amount)}.` : ""}
                </p>
              )}
              {/* A running-total stage in plain words (Albert, 2026-11-26: "% of total paid so far" wording, on its own line). */}
              {(x.part.kind === "topUp" || x.part.kind === "upTo") && (
                <p className="sched-help">
                  {x.part.pct}% of the total paid so far, once this is in.
                  {a ? (Math.abs(a.amount) < 0.005 ? " Nothing is due here: what comes before already reaches it." : ` This payment makes up the difference: ${money(a.amount)}.`) : ""}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {s.stages.length < MAX_STAGES && (
        <button type="button" className="linkbtn" onClick={add}>
          + Add a payment
        </button>
      )}
      {problems.length > 0 && (
        <ul className="sched-bad" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
