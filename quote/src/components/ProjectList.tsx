"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { costAllowedAction } from "@/app/actions/projectCost";
import type { PlanProgress } from "@/lib/calc";
import { money as cad } from "@/lib/format";
import { NEXT_GROUPS, startWords, type NextGroup, type NextStep, type NextTag } from "@/lib/projects/next";
import type { PaymentRequest, RequestKind } from "@/lib/projects/request";
import { hasStarted, type ProjectStatus } from "@/lib/projects/status";
import type { QuoteGroup } from "@/lib/quotes/group";
import { money } from "@/lib/quotes/pipeline";
import { ChangeOrder, DealTag, RequestPayment } from "./ProjectBits";
import { PlusCost } from "./PlusCost";

/**
 * The Won and Complete views, sorted by what to do (Albert, 2026-11-29: "Im finding it hard to look and decide on key
 * information to act on"; "This is good lets build it"; vault `05_decisions/2026-11-29-quote-won-list-act-now`). One line
 * per job: the customer, the next step in words, the date, what is paid, what is due, and the one button for the step;
 * the project's full line and the versions behind the row's arrow. The cards above filter it. `nextStep()` decides.
 */

export type ProjectItem = {
  k: string;
  g: QuoteGroup;
  p: ProjectStatus | null;
  plan: PlanProgress | null;
  next: NextStep;
  /** The payment request the row's button sends, when the step is one. */
  request: { kind: RequestKind; versionId: string; requests: PaymentRequest[]; live: boolean; onDone: () => void } | null;
  sub: string;
  appts: ReactNode;
};

/** Money to ask for now (not a day-one amount still ahead): Won's "due", Complete's "ready". Red, and in Act now's total. */
const collectNow = (it: ProjectItem) => it.next.tags.includes("due") || it.next.tags.includes("ready");

const dayWords = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : null);
const initials = (name: string | null) =>
  (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

function Chevron() {
  return (
    <svg className="chev" width="14" height="14" viewBox="0 0 16 16" aria-hidden>
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export type ProjectCard = { tag: NextTag; label: string; big: string; sub: string; tone?: "bad" | "warn" };

/** The view's own cards (Albert, 2026-11-29: "make it more for the current view"): each filters the list; pressed again, it shows all. */
export function ProjectCards({ cards, tag, onTag, collected, read, busy, onRefresh }: { cards: ProjectCard[]; tag: NextTag | null; onTag: (t: NextTag | null) => void; collected: { paid: number; total: number } | null; read: string; busy: boolean; onRefresh: () => void }) {
  const pct = collected && collected.total > 0 ? Math.min(100, Math.round((collected.paid / collected.total) * 100)) : null;
  return (
    <section className="qp pr-cards" aria-label="This view at a glance">
      {cards.map((c) => (
        <button key={c.tag} type="button" className={`qp-t${c.tone ? ` ${c.tone}` : ""}`} aria-pressed={tag === c.tag} onClick={() => onTag(tag === c.tag ? null : c.tag)} title={tag === c.tag ? "Show all" : `Show ${c.label.toLowerCase()}`}>
          <span className="k">{c.label}</span>
          <span className="big">{c.big}</span>
          <span className="sub">{c.sub}</span>
        </button>
      ))}
      {collected && (
        <div className="qp-t">
          <span className="k">Collected</span>
          <span className="big">{money(collected.paid, true)}</span>
          <span className="pr-bar" aria-hidden>
            <i style={{ width: `${pct ?? 0}%` }} />
          </span>
          <span className="sub">of {money(collected.total, true)} in contracts</span>
        </div>
      )}
      <div className="qp-t pr-read">
        <span className="k">From Notion</span>
        <span className="sub">{read}</span>
        <button type="button" className="btn small" onClick={onRefresh} disabled={busy}>
          {busy ? "Reading…" : "Refresh"}
        </button>
      </div>
    </section>
  );
}

export function ProjectList({ view, items, today, open, onToggle, details }: { view: "won" | "complete"; items: ProjectItem[]; today: string; open: Set<string>; onToggle: (k: string) => void; details: (it: ProjectItem) => ReactNode }) {
  // Nothing to do starts folded; the others open.
  const [folded, setFolded] = useState<Set<NextGroup>>(() => new Set(["done"]));
  // +Cost (2026-12-02) only for people on Settings' list; asked once per list.
  const [canCost, setCanCost] = useState(false);
  useEffect(() => {
    costAllowedAction().then(setCanCost).catch(() => setCanCost(false));
  }, []);
  const fold = (key: NextGroup) =>
    setFolded((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  const groups = NEXT_GROUPS.map((d) => ({ ...d, rows: items.filter((it) => it.next.group === d.key) })).filter((d) => d.rows.length > 0);
  return (
    <ul className="pr">
      <li className="pr-head" aria-hidden>
        <span />
        <span>Customer</span>
        <span>Next step</span>
        <span>{view === "won" ? "Starts" : "Ended"}</span>
        <span>Paid so far</span>
        <span className="r">{view === "won" ? "Due" : "Balance"}</span>
        <span />
      </li>
      {groups.map((d) => {
        const isOpen = !folded.has(d.key);
        const due = d.key === "act" ? d.rows.filter(collectNow).reduce((a, it) => a + (it.next.due ?? 0), 0) : 0;
        return [
          <li key={`h-${d.key}`} className={`pr-sec ${d.key}`}>
            <button type="button" aria-expanded={isOpen} onClick={() => fold(d.key)}>
              <Chevron />
              <h2>{d.title}</h2>
              <span className="n">{d.rows.length}</span>
              <span className="rule">{d.rule}</span>
              {due > 0 && <span className="sum">{cad(due)} to collect</span>}
            </button>
          </li>,
          ...(isOpen ? d.rows.map((it) => <Row key={it.k} it={it} view={view} today={today} act={d.key === "act" && collectNow(it)} expanded={open.has(it.k)} onToggle={() => onToggle(it.k)} details={details} canCost={canCost} />) : []),
        ];
      })}
    </ul>
  );
}

function Row({ it, view, today, act, expanded, onToggle, details, canCost }: { it: ProjectItem; view: "won" | "complete"; today: string; act: boolean; expanded: boolean; onToggle: () => void; details: (it: ProjectItem) => ReactNode; canCost: boolean }) {
  const { g, p, plan, next } = it;
  const latest = g.versions[0];
  const name = g.customerName ?? "this project";
  const date = view === "won" ? p?.start ?? null : p?.end ?? null;
  const started = view === "won" && hasStarted(p, today);
  const pct = plan && plan.total > 0 ? Math.min(100, Math.round((plan.paid / plan.total) * 100)) : null;
  return (
    <li className={`pr-q${expanded ? " open" : ""}`}>
      <div className="pr-row">
        <button type="button" className="ql-tog" aria-expanded={expanded} aria-controls={`pr-${it.k}`} aria-label={`${expanded ? "Hide" : "Show"} the details of ${name}`} onClick={onToggle}>
          <Chevron />
        </button>
        <div className="pr-who">
          <span className="ql-av" aria-hidden>{initials(g.customerName)}</span>
          <span className="pr-who-t">
            <span className="ql-name">
              <Link className="cust" href={`/q/${latest.id}`}>{g.customerName ?? "No customer"}</Link>
              {p && <DealTag deal={p.deal} />}
            </span>
            {g.description && <span className="ql-desc" title={g.description}>{g.description}</span>}
            {it.sub && <span className="mt">{it.sub}</span>}
            {it.appts}
          </span>
        </div>
        <div className={`pr-next ${next.tone}`}>
          <span className="s">{next.step}</span>
          {next.sub && <span className="mt">{next.sub}</span>}
        </div>
        <div className="pr-date">
          {date ? (
            <>
              <span className={`d${view === "won" && !started && (startWords(date, today) ?? "").match(/^(today|tomorrow|in [1-7] days)$/) ? " soon" : ""}`}>{dayWords(date)}</span>
              <span className="mt">{startWords(date, today)}</span>
            </>
          ) : (
            <span className="mt">No date</span>
          )}
        </div>
        <div className="pr-paid">
          {plan ? (
            <>
              <span className="pr-bar" aria-hidden>
                <i style={{ width: `${pct ?? 0}%` }} />
              </span>
              <span className="mt">
                <b>{cad(plan.paid)}</b> of {cad(plan.total)}
              </span>
            </>
          ) : (
            <span className="mt">{p?.payments === null ? "Couldn't read" : "n/a"}</span>
          )}
        </div>
        <div className="pr-due">
          {next.due && next.due > 0 ? (
            <>
              <span className={`a${act ? " now" : ""}`}>{cad(next.due)}</span>
              {next.dueWhen && <span className="mt">{next.dueWhen}</span>}
            </>
          ) : (
            <span className="mt">{view === "won" ? "Nothing" : plan ? "Paid in full" : ""}</span>
          )}
        </div>
        <div className="pr-acts">
          {it.request && plan && (next.action === "second" || next.action === "final") && (
            <RequestPayment id={`req-${it.k}`} kind={it.request.kind} versionId={it.request.versionId} plan={plan} name={name} deal={p?.deal ?? null} pm={p?.pm ?? null} workOrders={p?.workOrders ?? []} requests={it.request.requests} live={it.request.live} onDone={it.request.onDone} />
          )}
          {next.action === "address" && (
            <Link className="btn small pr-fix" href={`/q/${latest.id}`}>
              Confirm address
            </Link>
          )}
          {next.action === "link" && (
            <Link className="btn small pr-fix" href={`/q/${latest.id}`}>
              Link it
            </Link>
          )}
          {g.projectNumber && <ChangeOrder id={`co-${it.k}`} versionId={latest.id} name={name} paid={plan?.paid ?? null} refNo={g.projectNumber} />}
          {g.projectNumber && canCost && <PlusCost id={`cost-${it.k}`} versionId={latest.id} name={name} />}
        </div>
      </div>
      {expanded && (
        <div className="pr-more" id={`pr-${it.k}`}>
          {details(it)}
        </div>
      )}
    </li>
  );
}
