"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { whenWords } from "@/lib/activity/track";
import { displayPhone } from "@/lib/link/identity";
import { ago, DEFAULT_SORT, torontoDay, followUpReasons, fromWords, inFilter, quoteValue, reasonWords, isQuoteSort, lastSentVersion, matchesSearch, nextSort, openedOn, opensWords, QUOTE_FILTERS, QUOTE_SORTS, sortGroups, type QuoteFilter, type QuoteGroup, type QuoteSort, type QuoteSortKey, type VersionRow } from "@/lib/quotes/group";
import { history, money, outIn, PERIOD_UNITS, periodOf, periodWords, pulse, valueWords, yesIn, type Period, type PeriodUnit, type Tally } from "@/lib/quotes/pipeline";
import { quoteAppointmentsAction } from "@/app/actions/appointments";
import { APPT_FILTERS, apptWords, inApptFilter, type ApptFilter } from "@/lib/quotes/appts";
import type { QuoteApptsResult } from "@/lib/quotes/appointments";
import { projectEndsAction, projectStatusesAction } from "@/app/actions/projects";
import { isFinished, projectPlan, secondPaymentDue, type ProjectsResult, type ProjectStatus } from "@/lib/projects/status";
import { nextStep, type NextTag } from "@/lib/projects/next";
import { ConversationDrawer } from "./Conversation";
import { Info } from "./Info";
import { DealTag, ProjectLine } from "./ProjectBits";
import { ProjectChanges } from "./ProjectChanges";
import { ProjectCards, ProjectList, type ProjectCard, type ProjectItem } from "./ProjectList";
import { DraftHistory, useSendHistory, VersionHistory } from "./QuoteHistory";
import { keepSaved, loadSaved } from "@/lib/device/savedReads";

/** When a read was made: the time today, else the day and time (2026-12-06, for a copy saved on this computer). */
const readWhen = (at: Date, now: Date) => {
  const time = at.toLocaleTimeString("en-CA", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" });
  return torontoDay(at) === torontoDay(now) ? time : `${at.toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" })}, ${time}`;
};
const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" });
const initials = (name: string | null) =>
  (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

type OpenInfo = Pick<VersionRow, "status" | "openedCount" | "lastOpenedAt" | "tracked">;
const openTitle = (n: number, lastOpenedAt: string | null | undefined) =>
  `Customer opened the link ${n === 1 ? "once" : `${n} times`}${lastOpenedAt ? `, last ${whenWords(new Date(lastOpenedAt))}` : ""}`;

/**
 * Open tracking (2026-10-27): how often the customer opened this version's link and when last;
 * "Not opened" once it is tracked. The count always shows, one open included (Albert, 2026-10-31),
 * and each version keeps its own: a new version starts again at none.
 */
function Opened({ v, now }: { v: OpenInfo; now: Date }) {
  const n = v.openedCount ?? 0;
  if (n > 0) {
    const when = v.lastOpenedAt ? openedOn(v.lastOpenedAt, now) : null;
    return (
      <span className="ql-open" title={openTitle(n, v.lastOpenedAt)}>
        Opened · {opensWords(n)}
        {when && <span className="ql-open-at">, last {when}</span>}
      </span>
    );
  }
  if (v.tracked && v.status === "Sent") return <span className="ql-open none">Not opened</span>;
  return null;
}

/**
 * The Last opened column (2026-10-27): the newest version that went out, its last open and how many
 * opens it has. A newer draft doesn't blank it (Albert, 2026-10-31): the customer still has the sent
 * one's link, so that is what shows, labelled with its version when it isn't the current one.
 */
function LastOpened({ versions, now }: { versions: (OpenInfo & Pick<VersionRow, "id" | "version">)[]; now: Date }) {
  const v = lastSentVersion(versions);
  if (!v) return <div className="ql-seen" />;
  const which = v.id !== versions[0]?.id ? <span className="ql-seen-v">v{v.version ?? "?"}</span> : null;
  const n = v.openedCount ?? 0;
  if (n > 0) {
    const when = v.lastOpenedAt ? openedOn(v.lastOpenedAt, now) : null;
    return (
      <div className="ql-seen" title={`${v.version != null ? `v${v.version}: ` : ""}${openTitle(n, v.lastOpenedAt)}`}>
        <span className="at">
          <span className="k">Last opened: </span>
          {when ? when[0].toUpperCase() + when.slice(1) : "Opened"}
        </span>
        <span className="mt">
          {which}
          {opensWords(n)}
        </span>
      </div>
    );
  }
  if (!(v.tracked && v.status === "Sent")) return <div className="ql-seen" />;
  return (
    <div className="ql-seen">
      <span className="none">Not opened</span>
      {which && <span className="mt">{which}</span>}
    </div>
  );
}

/**
 * A quote's versions, newest first (one working quote, 2026-10-30: versions are the send history; only a change keeps its
 * number), each with its own history right under its line (Albert, 2026-11-20).
 */
function Versions({ id, versions, latestId, quoteRecordId, now }: { id: string; versions: VersionRow[]; latestId: string; quoteRecordId: string | null; now: Date }) {
  const { history, error, loading } = useSendHistory(quoteRecordId, versions.map((v) => `${v.id}:${v.status ?? ""}`).join(","));
  return (
    <ul className="ql-vs" id={id}>
      {versions.map((v) => {
        const from = fromWords(v.changeNo, null);
        const row = history?.rows.find((r) => r.id === v.id) ?? null;
        const draft = history?.draft?.id === v.id ? history.draft : null;
        return (
          <li key={v.id}>
            <Link href={`/q/${v.id}`} className="ql-v">
              <span className="nm">{v.label ?? `v${v.version ?? "?"}`}</span>
              {from && <span className="ql-from">{from}</span>}
              {v.id === latestId && <span className="ql-cur">Current</span>}
              <Status status={v.status} />
              {v.basis && <span className={`ql-basis ${v.basis}`}>{v.basis}</span>}
              <Opened v={v} now={now} />
              <span className="mt">
                {v.optionCount > 0 ? `${v.optionCount} option${v.optionCount === 1 ? "" : "s"}` : "old A/B/C format"} · {dateOf(v.createdTime)}
              </span>
            </Link>
            {row && <VersionHistory row={row} />}
            {draft && <DraftHistory draft={draft} />}
          </li>
        );
      })}
      {loading && <li className="qh-wait faint">Reading the history…</li>}
      {error && <li className="qh-wait bad">{error}</li>}
    </ul>
  );
}

/**
 * The versions and their history under a Won or Complete job, folded until asked for (Albert, 2026-11-29: "expanding
 * shouldnt expand the entire history of all quotes. just keep that unexpanded"). The history is read only once opened.
 */
function ProjectVersions({ id, g, now }: { id: string; g: QuoteGroup; now: Date }) {
  const [shown, setShown] = useState(false);
  const n = g.versions.length;
  return (
    <>
      <button type="button" className="linkbtn pr-hist" aria-expanded={shown} aria-controls={id} onClick={() => setShown((s) => !s)}>
        {shown ? "Hide versions and history" : `Show versions and history (${n} version${n === 1 ? "" : "s"})`}
      </button>
      {shown && <Versions id={id} versions={g.versions} latestId={g.versions[0].id} quoteRecordId={g.quoteRecordId} now={now} />}
    </>
  );
}

/** A version's status as a quiet dot badge; the colour carries the state, the word stays readable. */
function Status({ status }: { status: string | null }) {
  if (!status) return null;
  return (
    <span className={`ql-sb ${status}`}>
      <i aria-hidden />
      {status}
    </span>
  );
}

/**
 * The sort chosen on this device (2026-11-05), so coming back from a quote keeps it. Read as the raw
 * stored text (a stable snapshot); storage that is off or unreadable gives the default.
 */
const SORT_KEY = "ql_sort";
const sortListeners = new Set<() => void>();
const sortStore = {
  read: (): string => {
    try {
      return localStorage.getItem(SORT_KEY) ?? "";
    } catch {
      return "";
    }
  },
  server: (): string => "",
  write: (s: QuoteSort) => {
    try {
      if (s.key === DEFAULT_SORT.key && s.dir === DEFAULT_SORT.dir) localStorage.removeItem(SORT_KEY);
      else localStorage.setItem(SORT_KEY, JSON.stringify(s));
    } catch {
      // Private window or storage blocked: nothing is remembered, and the list keeps the default.
    }
    sortListeners.forEach((l) => l());
  },
  subscribe: (l: () => void) => {
    sortListeners.add(l);
    return () => void sortListeners.delete(l);
  },
};
function parseSort(raw: string): QuoteSort {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    return isQuoteSort(v) ? v : DEFAULT_SORT;
  } catch {
    return DEFAULT_SORT;
  }
}

const dirWords = (key: QuoteSortKey, dir: "asc" | "desc") => {
  if (key === "customer" || key === "quote") return dir === "asc" ? "A to Z" : "Z to A";
  if (key === "version") return dir === "asc" ? "drafts first" : "outcomes first";
  if (key === "value") return dir === "desc" ? "highest first" : "lowest first";
  if (key === "attention") return dir === "desc" ? "most first" : "least first";
  return dir === "desc" ? "newest first" : "oldest first";
};

/** A column heading that sorts the list (2026-11-05): click to sort by it, click again to turn it round. */
function SortHead({ k, label, sort, onSort, className, title }: { k: QuoteSortKey; label: string; sort: QuoteSort; onSort: (k: QuoteSortKey) => void; className?: string; title?: string }) {
  const on = sort.key === k;
  return (
    <span className={className}>
      <button
        type="button"
        className={`ql-sort${on ? " on" : ""}`}
        onClick={() => onSort(k)}
        title={title ?? `Sort by ${label.toLowerCase()}`}
        aria-label={`${label}${on ? `, sorted ${dirWords(k, sort.dir)}` : ""}. Sort by ${label.toLowerCase()}${on ? `, ${dirWords(k, sort.dir === "asc" ? "desc" : "asc")}` : ""}`}
      >
        <span className="lb">{label}</span>
        <svg className="ar" width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          {on ? (
            <path d={sort.dir === "asc" ? "M5 2 8.5 7h-7z" : "M5 8 1.5 3h7z"} fill="currentColor" />
          ) : (
            <path d="M5 1 7.5 4h-5zM5 9 2.5 6h5z" fill="currentColor" />
          )}
        </svg>
      </button>
    </span>
  );
}

/**
 * The Value column (2026-11-07): the contract once accepted, else what the current version offers, with HST.
 * Several options read as a range, with the recommended price under it.
 */
function Value({ g }: { g: QuoteGroup }) {
  const w = valueWords(quoteValue(g));
  if (!w) return <div className="ql-val none" title="No priced option on the current version">No price</div>;
  return (
    <div className={`ql-val${w.sub === "Contract" ? " won" : ""}`} title={`${w.title}, with HST`}>
      <span className="amt">{w.main}</span>
      {w.sub && <span className="mt">{w.sub}</span>}
    </div>
  );
}

/** One number in the strip; a button when a filter is behind it (pressed again, it shows everything). */
function Tile({ f, k, big, sub, tone, filter, onFilter }: { f?: QuoteFilter; k: string; big: string; sub: string; tone?: string; filter: QuoteFilter; onFilter: (f: QuoteFilter) => void }) {
  const body = (
    <>
      <span className="k">{k}</span>
      <span className="big">{big}</span>
      <span className="sub">{sub}</span>
    </>
  );
  if (!f) return <div className={`qp-t${tone ? ` ${tone}` : ""}`}>{body}</div>;
  const on = filter === f;
  return (
    <button type="button" className={`qp-t${tone ? ` ${tone}` : ""}`} aria-pressed={on} onClick={() => onFilter(on ? "all" : f)} title={on ? "Show all quotes" : `Show ${k.toLowerCase()}`}>
      {body}
    </button>
  );
}

/** Which history card filters the list (2026-12-01): quotes still out that were sent in the period, or accepted in it. */
type Scope = "out" | "yes" | null;

const quotesWord = (n: number) => `${n} quote${n === 1 ? "" : "s"}`;

/**
 * The last six periods under a history card (Albert, 2026-12-01), oldest first, the chosen one on the right and
 * darker. Bars are the value; when nothing in them is priced they show the count. A fixed height, so the card never
 * moves. Hovering a bar shows its period, value and count straight away (Albert, 2026-12-01: "when you hover the
 * month; should see the value too"), a popup over the card, never a native tooltip.
 */
function Bars({ rows, today }: { rows: { period: Period; t: Tally }[]; today: string }) {
  const byValue = rows.some((r) => r.t.value > 0);
  const of = (t: Tally) => (byValue ? t.value : t.count);
  const max = Math.max(1, ...rows.map((r) => of(r.t)));
  return (
    <span className="qp-bars" aria-hidden>
      {rows.map((r, i) => {
        const w = periodWords(r.period, today);
        const v = of(r.t);
        // Weeks read "Oct 26, Nov 2, 9, 16": the month only where it changes, so six fit a narrow card.
        const label = r.period.unit === "week" && i > 0 && rows[i - 1].period.start.slice(5, 7) === r.period.start.slice(5, 7) ? String(Number(r.period.start.slice(8, 10))) : w.short;
        return (
          <span key={r.period.start} className={`qp-bar${i === rows.length - 1 ? " on" : ""}`} data-tip={`${w.title} · ${money(r.t.value)} · ${quotesWord(r.t.count)}${r.t.unpriced ? `, ${r.t.unpriced} unpriced` : ""}`}>
            <i style={{ height: `${v > 0 ? Math.max(8, Math.round((v / max) * 100)) : 0}%` }} />
            <b>{label}</b>
          </span>
        );
      })}
    </span>
  );
}

/** A card with a history under it; pressed, it filters the list to what it counts. */
function HistoryTile({ k, big, sub, tone, on, onPress, rows, today, title }: { k: string; big: string; sub: string; tone?: string; on: boolean; onPress: () => void; rows: { period: Period; t: Tally }[]; today: string; title: string }) {
  return (
    <button type="button" className={`qp-t qp-h${tone ? ` ${tone}` : ""}`} aria-pressed={on} onClick={onPress} aria-label={`${k}: ${big}, ${sub}. ${on ? "Show all quotes" : title}`}>
      <span className="k">{k}</span>
      <span className="big">{big}</span>
      <span className="sub">{sub}</span>
      <Bars rows={rows} today={today} />
    </button>
  );
}

/**
 * The strip above the list (2026-11-07): what is out with customers, what to chase, what was accepted, and what is
 * blocked. Over every quote, whatever the search; a tile with a filter behind it opens it. Since 2026-12-01 the two
 * money cards follow a period (week, month, quarter, year or all time, stepped back with the arrows) and show the
 * periods before it.
 */
function Pulse({ groups, now, filter, onFilter, unit, back, onPeriod, scope, onScope }: {
  groups: QuoteGroup[];
  now: Date;
  filter: QuoteFilter;
  onFilter: (f: QuoteFilter) => void;
  unit: PeriodUnit;
  back: number;
  onPeriod: (unit: PeriodUnit, back: number) => void;
  scope: Scope;
  onScope: (s: Scope) => void;
}) {
  const today = torontoDay(now);
  const period = useMemo(() => periodOf(unit, today, back), [unit, today, back]);
  const p = useMemo(() => pulse(groups, now, period), [groups, now, period]);
  const h = useMemo(() => history(groups, unit, today, back), [groups, unit, today, back]);
  const w = periodWords(period, today);
  const all = unit === "all";
  const unpriced = (t: Tally) => (t.unpriced ? `, ${t.unpriced} unpriced` : "");
  const outSub = all ? `${quotesWord(p.out.count)}${unpriced(p.out)}` : `${quotesWord(p.out.count)} sent ${w.phrase}${unpriced(p.out)} · ${p.outAll.count} out in all`;
  const unitWord = PERIOD_UNITS.find((u) => u.key === unit)!.label.toLowerCase();
  return (
    <>
      <div className="qp-per" role="group" aria-label="Period for the cards">
        <span className="seg">
          {PERIOD_UNITS.map((u) => (
            <button key={u.key} type="button" className="ql-f" aria-pressed={unit === u.key} onClick={() => onPeriod(u.key, 0)}>
              {u.label}
            </button>
          ))}
        </span>
        {!all && (
          <span className="step">
            <button type="button" className="qp-arr" onClick={() => onPeriod(unit, back + 1)} aria-label={`Previous ${unitWord}`} title={`Previous ${unitWord}`}>
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M10 3.5 5.5 8 10 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <span className="now" aria-live="polite">{w.title}</span>
            <button type="button" className="qp-arr" onClick={() => onPeriod(unit, back - 1)} disabled={back === 0} aria-label={`Next ${unitWord}`} title={`Next ${unitWord}`}>
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {back > 0 && (
              <button type="button" className="linkbtn" onClick={() => onPeriod(unit, 0)}>
                This {unitWord}
              </button>
            )}
          </span>
        )}
      </div>
      <div className="qp" role="group" aria-label="At a glance">
        <HistoryTile
          k="Out with customers"
          big={money(p.out.value, true)}
          sub={outSub}
          on={scope === "out"}
          onPress={() => onScope(scope === "out" ? null : "out")}
          rows={h.map((r) => ({ period: r.period, t: r.out }))}
          today={today}
          title={all ? "Show the quotes out with customers" : `Show the quotes sent ${w.phrase} and still out`}
        />
        <Tile filter={filter} onFilter={onFilter} f="followup" k="Follow up" big={String(p.followUp)} sub={p.followUp ? "sent quotes to nudge" : "nothing to chase"} tone={p.followUp ? "warn" : undefined} />
        <HistoryTile
          k={all ? "Accepted, all time" : `Accepted ${w.phrase}`}
          big={money(p.accepted.value, true)}
          sub={quotesWord(p.accepted.count)}
          tone="good"
          on={scope === "yes"}
          onPress={() => onScope(scope === "yes" ? null : "yes")}
          rows={h.map((r) => ({ period: r.period, t: r.accepted }))}
          today={today}
          title={`Show the quotes accepted ${all ? "at any time" : w.phrase}`}
        />
        <Tile filter={filter} onFilter={onFilter} f="linking" k="Needs linking" big={String(p.linking)} sub={p.linking ? "not on an opportunity yet" : "all linked"} tone={p.linking ? "bad" : undefined} />
      </div>
    </>
  );
}

/** A row's Conversation button (2026-12-07): opens the customer's GHL thread in the side panel, as Follow up does. */
function ConvButton({ g, onOpen, label }: { g: QuoteGroup; onOpen: (g: QuoteGroup) => void; label?: string }) {
  if (!g.ghlContactId) return null;
  return (
    <button
      type="button"
      className={label ? "btn small" : "ql-conv"}
      title="Conversation from GHL"
      aria-label={`Conversation with ${g.customerName ?? "this customer"}`}
      onClick={() => onOpen(g)}
    >
      {label ?? (
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
          <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" />
        </svg>
      )}
    </button>
  );
}

function Chevron() {
  return (
    <svg className="chev" width="14" height="14" viewBox="0 0 16 16" aria-hidden>
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The All quotes list: quick filters, a search, one row per quote, and its versions folded under it. */
export function QuoteList({ groups }: { groups: QuoteGroup[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilterRaw] = useState<QuoteFilter>("all");
  /** The Won or Complete view's card filter (2026-11-29); a new view starts unfiltered. */
  const [projTag, setProjTag] = useState<NextTag | null>(null);
  /** The history cards' period and the card filtering the list, if any (2026-12-01); a quick filter clears the card. */
  const [unit, setUnit] = useState<PeriodUnit>("month");
  const [back, setBack] = useState(0);
  const [scope, setScopeRaw] = useState<Scope>(null);
  const setFilter = (f: QuoteFilter) => {
    setFilterRaw(f);
    setProjTag(null);
    setScopeRaw(null);
  };
  const setScope = (sc: Scope) => {
    setFilterRaw(sc === "out" ? "sent" : "all");
    setProjTag(null);
    setScopeRaw(sc);
  };
  const setPeriod = (u: PeriodUnit, b: number) => {
    setUnit(u);
    setBack(Math.max(0, b));
  };
  /** Appointments (Albert, 2026-11-26): read from GHL once the list has drawn; the filter row waits for them. */
  const [appts, setAppts] = useState<QuoteApptsResult | null>(null);
  const [apptFilter, setApptFilter] = useState<ApptFilter>("any");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  /** The customer whose conversation the side panel shows (2026-12-07); each press bumps signal so the panel opens. */
  const [conv, setConv] = useState<{ contactId: string; name: string | null; signal: number } | null>(null);
  const openConv = (g: QuoteGroup) => g.ghlContactId && setConv((c) => ({ contactId: g.ghlContactId as string, name: g.customerName, signal: (c?.signal ?? 0) + 1 }));
  const sortRaw = useSyncExternalStore(sortStore.subscribe, sortStore.read, sortStore.server);
  const sort = useMemo(() => parseSort(sortRaw), [sortRaw]);
  const sortBy = (k: QuoteSortKey) => sortStore.write(nextSort(sort, k));
  const pickSort = (v: string) => {
    const [key, dir] = v.split(":");
    const n = { key, dir };
    if (isQuoteSort(n)) sortStore.write(n);
  };
  const search = useRef<HTMLInputElement>(null);
  const now = useMemo(() => new Date(), []);

  // "/" jumps to the search, as in most list screens; never while typing somewhere else.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || t?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      search.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /**
   * Saved on this computer (Albert, 2026-12-06; vault 05_decisions/2026-12-06-quote-list-device-saved-reads): the last
   * good appointments show at once, the fresh read replaces them, and a failed read leaves them showing with their time.
   * `apptAt` is when what is showing was read.
   */
  const [apptBusy, setApptBusy] = useState(false);
  const apptAt = useRef<number | null>(null);
  const takeAppts = (r: QuoteApptsResult) => {
    if (r.ok) {
      apptAt.current = Date.now();
      setAppts(r);
      if (!r.note) keepSaved("appts", r);
      return;
    }
    const at = apptAt.current;
    setAppts((prev) => (prev?.ok && at ? { ...prev, note: `GHL didn't answer just now, so these are from ${readWhen(new Date(at), now)}.` } : r));
  };
  const readAppts = (fresh: boolean) => {
    setApptBusy(true);
    return quoteAppointmentsAction(fresh)
      .catch(() => ({ ok: false as const, message: "Appointments couldn't be read. Try again in a moment." }))
      .then(takeAppts)
      .finally(() => setApptBusy(false));
  };
  useEffect(() => {
    // Storage is read after the first render, which matches the server's; then the fresh read.
    queueMicrotask(() => {
      const saved = loadSaved<QuoteApptsResult>("appts");
      if (saved?.data.ok && apptAt.current === null) {
        apptAt.current = saved.at;
        setAppts({ ...saved.data, today: torontoDay(new Date()) });
      }
      void readAppts(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Retry (2026-12-06): asks GHL again past the five-minute keep; what is showing stays until the answer is in. */
  const retryAppts = () => void readAppts(true);
  const apptOf = (g: QuoteGroup) => (appts?.ok && g.quoteRecordId ? appts.byQuote[g.quoteRecordId] : null);

  /**
   * Won and finished projects (Albert, 2026-11-27): each linked quote's Notion project and its payments, read once the
   * list has drawn, again on Refresh, and again when the tab comes back after five minutes or more. Live every time.
   */
  const [projects, setProjects] = useState<ProjectsResult | null>(null);
  const [projBusy, setProjBusy] = useState(false);
  const [projAt, setProjAt] = useState<Date | null>(null);
  /** A fresh read has come in this visit (2026-12-06); until then `projects` may be the copy saved on this computer. */
  const [projFresh, setProjFresh] = useState(false);
  /** The last read failed while an earlier one is still showing. */
  const [projErr, setProjErr] = useState<string | null>(null);
  const fetchProjects = () =>
    projectStatusesAction()
      .catch(() => ({ ok: false as const, message: "Notion projects couldn't be read. Try again in a moment." }))
      .then((r) => {
        if (r.ok) {
          setProjects(r);
          setProjAt(new Date());
          setProjFresh(true);
          setProjErr(null);
          keepSaved("projects", r);
        } else {
          setProjects((prev) => (prev?.ok ? prev : r));
          setProjErr(r.message);
        }
      })
      .finally(() => setProjBusy(false));
  const readProjects = () => {
    setProjBusy(true);
    void fetchProjects();
  };
  /**
   * The end dates alone (2026-12-06; vault 05_decisions/2026-12-06-quote-list-won-count-and-ghl-appointments), asked
   * beside the full read: they split Won from Complete in the counts without waiting for every project's payments.
   */
  const [ends, setEnds] = useState<ProjectsResult | null>(null);
  useEffect(() => {
    queueMicrotask(() => {
      const saved = loadSaved<ProjectsResult>("projects");
      if (saved?.data.ok) {
        setProjects((prev) => prev ?? { ...saved.data, today: torontoDay(new Date()) });
        setProjAt((prev) => prev ?? new Date(saved.at));
      }
      setProjBusy(true);
      void fetchProjects();
    });
    projectEndsAction()
      .then(setEnds)
      .catch(() => setEnds({ ok: false, message: "Notion projects couldn't be read." }));
  }, []);
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === "visible" && projAt && Date.now() - projAt.getTime() > 5 * 60_000) readProjects();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projAt]);
  const today = projects?.ok ? projects.today : null;
  const projOf = (g: QuoteGroup): ProjectStatus | null => (projects?.ok && g.quoteRecordId ? (projects.byQuote[g.quoteRecordId] ?? null) : null);
  // Fresh end dates first, then the copy saved on this computer.
  const endsFrom = projFresh && projects?.ok ? projects : ends?.ok ? ends : projects?.ok ? projects : null;
  const finishedOf = (g: QuoteGroup) => (endsFrom && g.quoteRecordId ? isFinished(endsFrom.byQuote[g.quoteRecordId] ?? null, endsFrom.today) : false);
  /** Until Notion has answered, Won would count every project and Complete none, so both show "…" (2026-12-06). */
  const endsPending = projects === null && !ends?.ok;
  const planOf = (g: QuoteGroup) => {
    const p = projOf(g);
    return p ? projectPlan({ total: g.contractTotal ?? null, stages: g.contractStages ?? [] }, p) : null;
  };
  const requestsOf = (g: QuoteGroup) => (projects?.ok && g.quoteRecordId ? (projects.requests[g.quoteRecordId] ?? []) : []);
  const secondDue = (g: QuoteGroup) => Boolean(today && g.projectNumber && secondPaymentDue(projOf(g), planOf(g), today));
  const inAppt = (g: QuoteGroup, f: ApptFilter) => f === "any" || (appts?.ok === true && inApptFilter(apptOf(g), f));

  const searched = useMemo(() => groups.filter((g) => matchesSearch(g, query)), [groups, query]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const counts = useMemo(() => Object.fromEntries(QUOTE_FILTERS.map((f) => [f.key, searched.filter((g) => inFilter(g, f.key, now, finishedOf(g)) && inAppt(g, apptFilter)).length])), [searched, now, appts, apptFilter, projects, ends]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const apptCounts = useMemo(() => Object.fromEntries(APPT_FILTERS.map((f) => [f.key, searched.filter((g) => inFilter(g, filter, now, finishedOf(g)) && inAppt(g, f.key)).length])), [searched, now, appts, filter, projects, ends]);
  const scopePeriod = useMemo(() => periodOf(unit, torontoDay(now), back), [unit, now, back]);
  const inScope = (g: QuoteGroup) => (scope === "out" ? outIn(g, scopePeriod) : scope === "yes" ? yesIn(g, scopePeriod) : true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = useMemo(() => sortGroups(searched.filter((g) => inFilter(g, filter, now, finishedOf(g)) && inAppt(g, apptFilter) && inScope(g)), sort), [searched, filter, sort, now, appts, apptFilter, projects, ends, scope, scopePeriod]);
  const scopeWords = scope ? (scope === "out" ? (unit === "all" ? "out with customers" : `sent ${periodWords(scopePeriod, torontoDay(now)).phrase} and still out`) : unit === "all" ? "accepted at any time" : `accepted ${periodWords(scopePeriod, torontoDay(now)).phrase}`) : null;
  /** The Won and Complete views (2026-11-27), sorted by what to do since 2026-11-29 (ProjectList); every other view is one list. */
  const projView = filter === "won" || filter === "complete" ? filter : null;
  const projItems = ((): ProjectItem[] => {
    if (!projView || !projects?.ok) return [];
    return shown.map((g) => {
      const p = g.projectNumber ? projOf(g) : null;
      const plan = p ? planOf(g) : null;
      const requests = requestsOf(g);
      const next = nextStep({ view: projView, p, plan, today: projects.today, address: g.addressStatus ?? null, needsLinking: g.linkStatus === "Needs linking", requests });
      const kind = next.action === "second" || next.action === "final" ? next.action : null;
      return {
        k: g.quoteRecordId ?? g.versions[0].id,
        g,
        p,
        plan,
        next,
        request: kind ? { kind, versionId: g.versions[0].id, requests, live: projects.requestsLive, onDone: readProjects } : null,
        sub: [displayPhone(g.phone), g.siteCity].filter(Boolean).join(" · "),
        appts:
          appts?.ok && apptWords(apptOf(g), appts.today).length > 0 ? (
            <span className="ql-appt">
              {apptWords(apptOf(g), appts.today).map((a) => (
                <span key={a.where} className={`ql-appt-i ${a.where}${a.ahead ? " ahead" : ""}`}>{a.text}</span>
              ))}
            </span>
          ) : null,
      };
    });
  })();
  const projShown = projTag ? projItems.filter((it) => it.next.tags.includes(projTag)) : projItems;
  const projCards = ((): ProjectCard[] => {
    const tagged = (t: NextTag) => projItems.filter((it) => it.next.tags.includes(t));
    const sum = (list: ProjectItem[]) => list.reduce((a, it) => a + (it.next.due ?? 0), 0);
    const jobs = (n: number) => `${n} job${n === 1 ? "" : "s"}`;
    if (projView === "won") {
      const due = tagged("due");
      const week = tagged("week");
      const fix = tagged("fix");
      return [
        { tag: "due", label: "Due now", big: money(sum(due), true), sub: due.length ? `${jobs(due.length)} to collect from` : "nothing to collect", tone: due.length ? "bad" : undefined },
        { tag: "week", label: "Starting in the next 7 days", big: String(week.length), sub: "second payment due on day one" },
        { tag: "fix", label: "Needs fixing", big: String(fix.length), sub: fix.length ? "address or link to sort out" : "nothing to fix", tone: fix.length ? "warn" : undefined },
      ];
    }
    const owing = tagged("owing");
    const ready = tagged("ready");
    const asked = tagged("asked");
    const notready = tagged("notready");
    return [
      { tag: "owing", label: "Left to collect", big: money(sum(owing), true), sub: owing.length ? `${jobs(owing.length)} with a balance` : "everything paid", tone: owing.length ? "bad" : undefined },
      { tag: "ready", label: "Ready to collect", big: String(ready.length), sub: ready.length ? `${money(sum(ready), true)} to ask for` : "as Notion's Ready to Collect says" },
      { tag: "asked", label: "Requested, not paid", big: String(asked.length), sub: "final payment asked from the app" },
      { tag: "notready", label: "Not ready to collect", big: String(notready.length), sub: "Notion lists what is still open", tone: notready.length ? "warn" : undefined },
    ];
  })();
  const projCollected = projView === "won" && projItems.length ? projItems.reduce((a, it) => (it.plan ? { paid: a.paid + it.plan.paid, total: a.total + it.plan.total } : a), { paid: 0, total: 0 }) : null;
  const projRead =
    projects === null || (projBusy && !projAt)
      ? "Reading the Notion projects…"
      : !projects.ok
        ? projects.message
        : `Read ${projAt ? readWhen(projAt, now) : ""}${projects.paymentsRead ? "" : ". Payments couldn't be read"}${projErr ? ". Notion didn't answer just now" : !projFresh ? ". Updating…" : ""}`;
  const keyOf = (g: QuoteGroup) => g.quoteRecordId ?? g.versions[0].id;
  const toggle = (k: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const reset = () => {
    setQuery("");
    setScopeRaw(null);
    setFilter("all");
    setApptFilter("any");
    search.current?.focus();
  };

  return (
    <>
    {/* The cards follow the view (Albert, 2026-11-29: "make it more for the current view"): the sales cards on the quote
        views, the project's own cards (which filter the list) on Won and Complete. */}
    {groups.length > 0 && !projView && <Pulse groups={groups} now={now} filter={filter} onFilter={setFilter} unit={unit} back={back} onPeriod={setPeriod} scope={scope} onScope={setScope} />}
    {projView && <ProjectCards cards={projCards} tag={projTag} onTag={setProjTag} collected={projCollected} read={projRead} busy={projBusy} onRefresh={readProjects} />}
    <section className="card ql-card">
      <div className="ql-tools">
        <label className="ql-search">
          <svg className="ql-mag" width="15" height="15" viewBox="0 0 16 16" aria-hidden>
            <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            ref={search}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, Q-number, description, city or phone"
            aria-label="Search quotes"
            autoComplete="off"
            enterKeyHint="search"
          />
          {query ? (
            <button type="button" className="ql-clear" onClick={() => setQuery("")} aria-label="Clear search">
              ×
            </button>
          ) : (
            <kbd className="ql-kbd" aria-hidden>/</kbd>
          )}
        </label>
        <div className="ql-filters" role="group" aria-label="Show">
          {QUOTE_FILTERS.map((f) => (
            <button key={f.key} type="button" className="ql-f" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
              {endsPending && (f.key === "won" || f.key === "complete") ? (
                <span className="n" title="Reading the Notion projects">…</span>
              ) : (
                <span className="n">{counts[f.key]}</span>
              )}
            </button>
          ))}
        </div>
        {/* Appointments (Albert, 2026-11-26): had one, and which: in-home, in-store or both. Booked ones still ahead count. */}
        <div className="ql-filters ql-appt-f" role="group" aria-label="Appointment">
          <span className="k">Appointment</span>
          {appts === null ? (
            <span className="faint">Reading GHL…</span>
          ) : !appts.ok ? (
            <>
              <span className="faint" title={appts.message}>Couldn&apos;t read GHL</span>
              <button type="button" className="linkbtn ql-appt-retry" onClick={retryAppts} disabled={apptBusy}>
                {apptBusy ? "Retrying…" : "Retry"}
              </button>
            </>
          ) : (
            <>
              {APPT_FILTERS.map((f) => (
                <button key={f.key} type="button" className="ql-f" aria-pressed={apptFilter === f.key} onClick={() => setApptFilter(f.key)}>
                  {f.label}
                  <span className="n">{apptCounts[f.key]}</span>
                </button>
              ))}
              {apptBusy && !appts.note && <span className="faint">Updating…</span>}
              {/* A read missing part of the year, or an older one GHL didn't refresh (2026-12-06): said behind an (i). */}
              {appts.note && (
                <>
                  <Info label="About these appointments">{appts.note}</Info>
                  <button type="button" className="linkbtn ql-appt-retry" onClick={retryAppts} disabled={apptBusy}>
                    {apptBusy ? "Retrying…" : "Retry"}
                  </button>
                </>
              )}
            </>
          )}
        </div>
        {/* On a phone the column headings are hidden, so the sort is a menu there (2026-11-05). */}
        <label className="ql-sortpick">
          <span className="k">Sort</span>
          <select value={`${sort.key}:${sort.dir}`} onChange={(e) => pickSort(e.target.value)} aria-label="Sort quotes">
            {QUOTE_SORTS.flatMap((c) =>
              (c.first === "asc" ? (["asc", "desc"] as const) : (["desc", "asc"] as const)).map((d) => (
                <option key={`${c.key}:${d}`} value={`${c.key}:${d}`}>
                  {c.label}, {dirWords(c.key, d)}
                </option>
              )),
            )}
          </select>
        </label>
      </div>
      {scopeWords && (
        <div className="ql-scope">
          <span>
            Showing {quotesWord(shown.length)} {scopeWords}
          </span>
          <button type="button" className="linkbtn" onClick={() => setScope(null)}>
            Show all quotes
          </button>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="ql-empty">
          <p className="t">No quotes yet</p>
          <p className="s">Quotes start from a booking in GHL, or from New quote.</p>
        </div>
      ) : shown.length === 0 ? (
        <div className="ql-empty">
          <p className="t">Nothing matches{query.trim() ? ` “${query.trim()}”` : ""}{scopeWords ? ` ${scopeWords}` : filter !== "all" ? ` in ${QUOTE_FILTERS.find((f) => f.key === filter)!.label}` : ""}{apptFilter !== "any" ? ` with ${APPT_FILTERS.find((f) => f.key === apptFilter)!.label.toLowerCase()}` : ""}</p>
          <button type="button" className="btn small" onClick={reset}>Show all quotes</button>
        </div>
      ) : projView && projects?.ok ? (
        projShown.length === 0 ? (
          <div className="ql-empty">
            <p className="t">Nothing here right now</p>
            <button type="button" className="btn small" onClick={() => setProjTag(null)}>Show all</button>
          </div>
        ) : (
          <ProjectList
            view={projView}
            items={projShown}
            today={projects.today}
            open={open}
            onToggle={toggle}
            details={(it) => (
              <>
                {it.p && it.g.projectNumber && <ProjectLine id={it.k} p={it.p} plan={it.plan} today={projects.today} name={it.g.customerName ?? "this project"} view={projView} />}
                <div className="pr-meta">
                  <span>
                    {it.g.quoteNumber ?? "No number"}
                    {it.g.projectNumber ? ` · ${it.g.projectNumber}` : ""}
                  </span>
                  <span>
                    v{it.g.versions[0].version ?? "?"} <Status status={it.g.versions[0].status} />
                  </span>
                  <LastOpened versions={it.g.versions} now={now} />
                  <ConvButton g={it.g} onOpen={openConv} label="Conversation" />
                </div>
                <ProjectVersions id={`v-${it.k}`} g={it.g} now={now} />
                {it.g.projectNumber && it.g.quoteRecordId && <ProjectChanges id={`c-${it.k}`} quoteRecordId={it.g.quoteRecordId} />}
              </>
            )}
          />
        )
      ) : (
        <>
        {/* Column headings (2026-10-27), sortable since 2026-11-05: each one is a button. */}
        <div className="ql-head">
          {QUOTE_SORTS.map((c) => (
            <SortHead
              key={c.key}
              k={c.key}
              label={c.label}
              sort={sort}
              onSort={sortBy}
              className={c.key === "customer" ? "c-who" : c.key === "created" ? "c-when" : c.key === "value" ? "c-val" : undefined}
              title={c.key === "created" ? "When the current version was created. Sort by it" : undefined}
            />
          ))}
        </div>
        <ul className="ql">
          {shown.map((g) => {
            const k = keyOf(g);
            const latest = g.versions[0];
            const expanded = open.has(k);
            const sub = [displayPhone(g.phone), g.siteCity].filter(Boolean).join(" · ");
            const proj = g.projectNumber ? projOf(g) : null;
            return (
              <li key={k} className={`ql-q${expanded ? " open" : ""}`}>
                <div className="ql-row">
                  <button
                    type="button"
                    className="ql-tog"
                    aria-expanded={expanded}
                    aria-controls={`v-${k}`}
                    aria-label={`${expanded ? "Hide" : "Show"} the versions of ${g.quoteNumber ?? "this quote"}`}
                    onClick={() => toggle(k)}
                  >
                    <Chevron />
                  </button>
                  <span className="ql-av" aria-hidden>{initials(g.customerName)}</span>
                  <div className="ql-who">
                    <span className="ql-name">
                      <Link className="cust" href={`/q/${latest.id}`}>{g.customerName ?? "No customer"}</Link>
                      {/* Invoice or Cash (2026-11-27): Notion's Type of Deal, beside the name, plain grey. */}
                      {proj && <DealTag deal={proj.deal} />}
                      <ConvButton g={g} onOpen={openConv} />
                    </span>
                    {/* Quote Description (2026-11-03): tells apart several quotes for one customer at one address. */}
                    {g.description && <span className="ql-desc" title={g.description}>{g.description}</span>}
                    {sub && <span className="mt">{sub}</span>}
                    {appts?.ok && apptWords(apptOf(g), appts.today).length > 0 && (
                      <span className="ql-appt">
                        {apptWords(apptOf(g), appts.today).map((a) => (
                          <span key={a.where} className={`ql-appt-i ${a.where}${a.ahead ? " ahead" : ""}`}>{a.text}</span>
                        ))}
                      </span>
                    )}
                  </div>
                  <div className="ql-num">
                    <span>{g.quoteNumber ?? <span className="faint">No number</span>}</span>
                    {g.projectNumber && <span className="mt">{g.projectNumber}</span>}
                  </div>
                  <div className="ql-latest">
                    <span className="ql-v-n">v{latest.version ?? "?"}</span>
                    <Status status={latest.status} />
                    {latest.basis && <span className={`ql-basis ${latest.basis}`}>{latest.basis}</span>}
                  </div>
                  <Value g={g} />
                  <LastOpened versions={g.versions} now={now} />
                  <div className="ql-flags">
                    {/* Follow up (2026-11-07): why this sent quote wants a nudge. */}
                    {followUpReasons(g, now).map((r) => {
                      const w = reasonWords(r);
                      return (
                        <span key={r.kind} className={`chip ${w.tone}`}>
                          {w.text}
                        </span>
                      );
                    })}
                    {g.outside && <span className="chip warn">{g.outside}</span>}
                    {/* Ready for second payment (2026-11-27): on site, and the day-one payment isn't in yet. */}
                    {secondDue(g) && <span className="chip accent">Second payment due</span>}
                    {g.linkStatus === "Needs linking" && <span className="chip bad">Needs linking</span>}
                    {g.addressStatus === "Unconfirmed" && <span className="chip warn">Address unconfirmed</span>}
                    {g.addressStatus === "No address" && <span className="chip warn">No address yet</span>}
                  </div>
                  <span className="ql-when" title={dateOf(g.latestAt)}>{ago(g.latestAt, now)}</span>
                </div>
                {/* Each version's history right under its line (Albert, 2026-11-20), read when the row is opened. */}
                {expanded && <Versions id={`v-${k}`} versions={g.versions} latestId={latest.id} quoteRecordId={g.quoteRecordId} now={now} />}
              </li>
            );
          })}
        </ul>
        </>
      )}
    </section>
    {conv && <ConversationDrawer contactId={conv.contactId} title={conv.name} openSignal={conv.signal} />}
    </>
  );
}
