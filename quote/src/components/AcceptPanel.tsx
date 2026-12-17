"use client";

import { AreaBox } from "./AreaBox";
import { areaGroups } from "@/lib/quotes/scope";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { acceptAction } from "@/app/c/[token]/actions";
import { acceptedTotals, withBundle } from "@/lib/calc";
import { BUNDLE_LABEL, bundleTaken, nextStep, stepWords, type CopyBundle } from "@/lib/pricing/bundle";
import { money } from "@/lib/format";
import { DepositParts } from "@/components/DepositParts";
import { useFollowViewed, useViewReport } from "@/components/ViewedOptions";
import { acceptStages, depositSplit, paidOnCompletion, payWords, shownStage, type PaymentSchedule, type ScheduleFacts } from "@/lib/pricing/schedule";
import { hstWhere, partKeys, partWords, type HstOn } from "@/lib/send/copy";
import { FilePicks } from "./FilePicks";

/**
 * The Accept panel on a customer's quote (Albert, 2026-10-27). The customer picks the option, ticks
 * any add-ons (the total and the deposit follow as they tick), ticks that they have read the Project
 * Expectations and types their name; on the store tablet they also sign. With flooring and stairs
 * options on one quote (2026-10-28) they pick one of each, or just one of them, and the two make one
 * total and one deposit. The figures here are for
 * the customer to see: the staff app works them out again from the frozen copy and never takes them
 * from the browser.
 */

export type AcceptOption = {
  index: number;
  /** Its number as the customer counts options (2026-11-26: several floorings of one option share it); absent = index + 1. */
  no?: number;
  name: string;
  subtotal: number;
  hst: number;
  /** What its HST is on (2026-11-28), for the words under the HST line; absent = all of it when it has any. */
  hstOn?: HstOn;
  /** What it is an alternative within (2026-10-30): its Part, else its scope. One per Part is taken. */
  part: string;
  addOns: { key: string; description: string; amount: number; taxed: boolean }[];
  /** The frozen stages' amounts, so a material deposit keeps its dollars when add-ons are ticked. */
  frozen: { amount: number | null; when?: string }[];
  /** Its Quote Options record and whether it charges HST on everything (2026-11-30), for the bundle discount. */
  ref?: string | null;
  hstAll?: boolean;
  /** Its own schedule, and what the combined one needs (2026-11-26). Absent on a copy frozen before then. */
  plan?: PaymentSchedule;
  planFacts?: ScheduleFacts;
};

export function AcceptPanel({
  token,
  store,
  options,
  schedule,
  combined = null,
  bundle = null,
  terms,
  defaultPicks,
  docs = [],
}: {
  token: string;
  /** Opened from the staff app's "Accept with customer": a drawn signature is taken too. */
  store: boolean;
  options: AcceptOption[];
  schedule: PaymentSchedule;
  /** The version's combined schedule (2026-11-26), for two or more options taken together; null = automatic on them. */
  combined?: PaymentSchedule | null;
  /** The copy's bundle discount (2026-11-30), on two or more Parts taken together; null = none. */
  bundle?: CopyBundle | null;
  /** The Project Expectations shown: its Terms Versions row goes back with the Accept, so a newer one since is caught. */
  terms: { id: string; label: string; href: string };
  /** What starts chosen: an option index per Part. */
  defaultPicks: number[];
  /** Company files they may ask for (Albert, 2026-12-07: "for the client to select"): names only; the ones ticked come in their own email from the office, after the acceptance email. */
  docs?: { kind: string; title: string }[];
}) {
  const router = useRouter();
  const [picks, setPicks] = useState<number[]>(defaultPicks);
  const [ticked, setTicked] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [name, setName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [wanted, setWanted] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** Compare first (2026-12-16, layout C): one Part's options are picked in the table above, so here a line names the one
   *  taken, with Change opening the list. Two or more Parts keep their lists. */
  const [changing, setChanging] = useState(false);
  const [busy, start] = useTransition();
  const parts = partKeys(options);
  const split = parts.length > 1;
  const chosen = useMemo(() => options.filter((x) => picks.includes(x.index)), [options, picks]);
  const addOns = chosen.flatMap((x) => x.addOns);

  // The bundle discount (2026-11-30), exactly as buildAcceptance() will take it from the same copy.
  const taken = useMemo(() => bundleTaken(bundle, chosen.map((x) => ({ part: x.part, ref: x.ref ?? null, subtotal: x.subtotal, hst: x.hst, hstAll: x.hstAll ?? false }))), [bundle, chosen]);
  const step = useMemo(() => nextStep(bundle, chosen.map((x) => ({ part: x.part, ref: x.ref ?? null })), options.map((x) => ({ part: x.part, ref: x.ref ?? null, name: x.name }))), [bundle, chosen, options]);
  const totals = useMemo(() => {
    const sent = { subtotal: chosen.reduce((a, x) => a + x.subtotal, 0), hst: chosen.reduce((a, x) => a + x.hst, 0) };
    return withBundle(acceptedTotals(sent, addOns.filter((a) => ticked.includes(a.key))), taken?.money ?? null);
  }, [chosen, addOns, ticked, taken]);
  // The schedule follows what is chosen (Albert, 2026-11-26): one option's own, or the combined one on two or more.
  const stages = useMemo(() => acceptStages(chosen.map((x) => ({ plan: x.plan, planFacts: x.planFacts, stages: x.frozen })), combined, schedule, totals.total).stages, [chosen, combined, schedule, totals.total]);
  // Which option the HST is on (2026-11-28); a taxed add-on ticked on an option otherwise without full HST makes it "part".
  const hstNote = hstWhere(
    chosen.map((x) => {
      const on: HstOn = x.hstOn !== undefined ? x.hstOn : x.hst ? "all" : null;
      const taxedAddOn = x.addOns.some((a) => a.taxed && ticked.includes(a.key));
      return { no: x.no ?? x.index + 1, on: on !== "all" && taxedAddOn ? "part" : on };
    }),
  );
  const shown = stages.filter(shownStage);
  const n = depositSplit(shown);
  const depParts = n >= 2 ? shown.slice(0, n) : [];
  const ready = chosen.length > 0 && agreed && name.trim().length >= 2 && (!store || signature);
  /** Choose `index` for its Part (null = none for that Part), dropping the add-ons of what it replaces. */
  const choose = (part: string, index: number | null) => {
    const others = options.filter((x) => x.part !== part && picks.includes(x.index)).map((x) => x.index);
    const next = index === null ? others : [...others, index];
    setPicks(next);
    setTicked(ticked.filter((k) => next.some((i) => k.startsWith(`${i}.`))));
  };
  // The option on screen above is the one picked here (Albert, 2026-11-28), until the customer picks another here.
  // Picking here opens that option above too (2026-11-28), keeping this box where it is on screen.
  const viewing = useViewReport();
  const panel = useRef<HTMLElement>(null);
  useFollowViewed((part, index) => {
    // Two Parts can arrive together on the first load, so each works from the picks as they stand.
    if (!options.some((x) => x.index === index && x.part === part)) return;
    setPicks((now) => {
      if (now.includes(index)) return now;
      const next = [...options.filter((x) => x.part !== part && now.includes(x.index)).map((x) => x.index), index];
      setTicked((t) => t.filter((k) => next.some((i) => k.startsWith(`${i}.`))));
      return next;
    });
  });

  const accept = () => {
    setError(null);
    start(async () => {
      const r = await acceptAction(token, { optionIndexes: picks, addOns: ticked, name: name.trim(), terms: agreed, termsId: terms.id, signature, docs: wanted }, store);
      if (r.ok) router.refresh();
      else setError(r.message);
    });
  };

  return (
    <section ref={panel} className="cq-card cq-accept" aria-labelledby="acc-h">
      <h2 id="acc-h">Accept this quote</h2>
      {areaGroups(parts).map((g) => (
        <AreaBox key={g.keys.join("|")} area={split ? g.area : null}>
        {g.keys.map((part) => {
        const mine = options.filter((x) => x.part === part);
        const words = partWords(part);
        if (!split && mine.length < 2) return null;
        const current = mine.find((x) => picks.includes(x.index))?.index ?? null;
        const on = mine.find((x) => x.index === current);
        if (!split && !changing && on) {
          return (
            <p className="acc-pick" key={part}>
              <span>
                You&apos;re accepting <b>Option {on.no ?? on.index + 1}: {on.name}</b>, {money(on.subtotal)} before HST.
              </span>{" "}
              <button type="button" className="linkbtn" onClick={() => setChanging(true)}>
                Change
              </button>
            </p>
          );
        }
        return (
          <fieldset className="acc-opts" key={part}>
            <legend>{split ? words.which : "Which option?"}</legend>
            {mine.map((x) => (
              <label key={x.index} className={x.index === current ? "on" : undefined}>
                <input type="radio" name={`acc-option-${part}`} checked={x.index === current} onChange={() => {
                    choose(part, x.index);
                    viewing?.show(x.index, panel.current);
                  }} />
                <span className="nm">
                  Option {x.no ?? x.index + 1}: {x.name}
                </span>
                <span className="amt">{money(x.subtotal)} before HST</span>
              </label>
            ))}
            {split && (
              <label className={current === null ? "on" : undefined}>
                <input type="radio" name={`acc-option-${part}`} checked={current === null} onChange={() => choose(part, null)} />
                <span className="nm">{words.none}</span>
              </label>
            )}
          </fieldset>
        );
        })}
        </AreaBox>
      ))}
      {addOns.length > 0 && (
        <fieldset className="acc-adds">
          <legend>Add anything?</legend>
          {addOns.map((a) => (
            <label key={a.key}>
              <input type="checkbox" checked={ticked.includes(a.key)} onChange={(e) => setTicked(e.target.checked ? [...ticked, a.key] : ticked.filter((k) => k !== a.key))} />
              <span className="nm">{a.description}</span>
              <span className="amt">+ {money(a.amount)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {step && chosen.length > 0 && <p className="acc-bundle-step">{stepWords(step, taken?.match.amount ?? 0)}</p>}
      <dl className="acc-sum">
        {taken && (
          <div className="acc-bundle">
            <dt>{BUNDLE_LABEL}</dt>
            <dd>&minus;{money(taken.money.amount)}</dd>
          </div>
        )}
        <div>
          <dt>Price before HST</dt>
          <dd>{money(totals.subtotal)}</dd>
        </div>
        <div>
          <dt>
            <span>
            HST{hstNote && <span className="hst-on"> {hstNote}</span>}
            </span>
          </dt>
          <dd>{totals.hst ? money(totals.hst) : "Not included"}</dd>
        </div>
        <div className="tot">
          <dt>Total</dt>
          <dd>{money(totals.total)}</dd>
        </div>
        {/* A deposit in parts (2026-11-26): one outlined Deposit, each part with how it is paid. */}
        {depParts.length > 0 && (
          <div className="dep-group">
            <dt className="sr-only">Deposit</dt>
            <dd>
              <DepositParts total={money(depParts.reduce((a, s) => a + s.amount, 0))} parts={depParts.map((s) => ({ label: s.label, note: s.when, figure: money(s.amount), pay: s.pay }))} />
            </dd>
          </div>
        )}
        {shown.slice(depParts.length).map((s, i) => (
          <div key={i} className={i === 0 && depParts.length === 0 ? "dep" : "stage"}>
            <dt>
              {s.label}
              <span className="sub">{[s.when, payWords(s.pay)].filter(Boolean).join(", ")}</span>
            </dt>
            <dd>{money(s.amount)}</dd>
          </div>
        ))}
      </dl>
      <p className="acc-note">{paidOnCompletion(shown) ? "Nothing is due today. Payment is due when the work is done." : "Nothing is final until the deposit is in. We send you the details the moment you accept."}</p>
      {docs.length > 0 && (
        <div className="acc-docs">
          <p className="acc-docs-h">
            Need our paperwork? <span className="sub">Optional. Tick any you&apos;d like and we&apos;ll email them to you separately, so they&apos;re easy to forward.</span>
          </p>
          <FilePicks docs={docs.map((d) => ({ ...d, note: "", chip: "", stale: false }))} picked={wanted} onChange={setWanted} disabled={busy} staff={false} />
        </div>
      )}
      <label className="acc-terms">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>
          I&apos;ve read and agree to the{" "}
          <a href={terms.href} target="_blank" rel="noreferrer">
            Project Expectations ({terms.label})
          </a>
          .
        </span>
      </label>
      <label className="acc-name">
        Your full name
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
      </label>
      {store && <SignaturePad onChange={setSignature} />}
      {error && (
        <p className="acc-err" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn primary acc-go" disabled={!ready || busy} onClick={accept}>
        {busy ? "Accepting…" : chosen.length === 0 ? "Choose an option" : options.length > 1 ? `Accept ${chosen.length > 1 ? "options" : "option"} ${chosen.map((x) => x.no ?? x.index + 1).join(" and ")}` : "Accept this quote"}
      </button>
    </section>
  );
}

/**
 * A finger or pen signature (2026-10-27: drawn on the store tablet). Kept as an SVG path of whole
 * numbers in a 1000 × 300 box, the shape src/lib/accept/plan.ts reads back and the PDF draws.
 */
function SignaturePad({ onChange }: { onChange: (path: string | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const path = useRef<string[]>([]);
  const drawing = useRef(false);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 300)].map((v, i) => Math.max(0, Math.min(i ? 300 : 1000, v))) as [number, number];
  };
  const line = (x: number, y: number, move: boolean) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f2a37";
    if (move) {
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  return (
    <div className="acc-sign">
      <span>Sign here</span>
      <canvas
        ref={canvas}
        width={1000}
        height={300}
        aria-label="Signature"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const [x, y] = point(e);
          path.current.push(`M${x} ${y}`);
          line(x, y, true);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const [x, y] = point(e);
          // Keep the path short: a point only once the pen has moved a little.
          const last = path.current.at(-1)?.slice(1).split(" ").map(Number) ?? [x, y];
          if (Math.abs(x - last[0]) + Math.abs(y - last[1]) < 4) return;
          path.current.push(`L${x} ${y}`);
          line(x, y, false);
        }}
        onPointerUp={() => {
          drawing.current = false;
          onChange(path.current.length > 2 ? path.current.join(" ") : null);
        }}
      />
      <button
        type="button"
        className="linkbtn"
        onClick={() => {
          path.current = [];
          const c = canvas.current;
          c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
          onChange(null);
        }}
      >
        Clear
      </button>
    </div>
  );
}
