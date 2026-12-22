"use client";

import { autoBought, nextBought } from "@/lib/costs/external";
import Link from "next/link";
import { HoldConfirm } from "./HoldConfirm";
import { HstAll } from "./HstAll";
import { addChoices, sectionLinesInOrder, stairGroupLabel, stairGroups, stairSections, type AddChoice } from "@/lib/editor/stairGroups";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { AutosaveResult } from "@/lib/quotes/save";
import { PastQuotes } from "@/components/PastQuotes";
import { copyPastOptions, pastNote } from "@/lib/editor/past";
import { NewContractorForm } from "./NewContractor";
import { TypedLineModal } from "./TypedLineModal";
import { fillTypedLine, isTypedPriced, setTypedFigures, typedSplit } from "@/lib/editor/typedLine";
import { fitsWork } from "@/lib/payout/team";
import { autosaveVersionAction, quickFormAction, productFactsAction, quickOptionAction, saveAsNewVersionAction, saveVersionAction, setDraftBasisAction } from "@/app/q/[id]/edit/actions";
import { estimateWork, glueWait, initialWork, QuickWork, workInput, type WorkState } from "@/components/QuickWork";
import type { QuickChoice, QuickProfile } from "@/lib/quick/plan";
import { methodChoices, switchMethod } from "@/lib/editor/waterfall";
import { deliveryNoMaterial, deliveryNoMaterialWords, sqftCheck, sqftWords } from "@/lib/quotes/sqftCheck";
import { newOptionIds, withFees } from "@/lib/quotes/fees";
import { Financials } from "@/components/Financials";
import { DEFAULT_PRIVATE_LABEL, PRIVATE_SECTION, SECTIONS, hstSplit, isPriced, lineCost, lineFlags, lineTotal, optionTotals, priceUsed, privateRollup, sectionOf, stageAmounts } from "@/lib/calc";
import { manualLine,
  UOMS,
  addLine,
  addLines,
  addBuiltOption,
  addOption,
  buildCatalogue,
  compareCrews,
  crewState,
  duplicateOption,
  entryFor,
  exclusionLine,
  materialChoices,
  setSqftOk,
  materialWords,
  parseNum,
  removeLine,
  removeOption,
  revertLine,
  setContractor,
  setNewContractor,
  sameCrew,
  setCrew,
  setMaterial,
  setMaterialFigures,
  materialSplit,
  setServiceLevel,
  settleContractor,
  holdAccepted,
  releaseAccepted,
  setBundle, setCombinedSchedule,
  setOptionSchedule,
  setAllHst,
  setOptionHst,
  setMaterialsHst,
  showsWaste,
  fullBoxes,
  stepBoxes,
  boxOf,
  roundToBoxes,
  wasteMath,
  withCustomerFrom,
  updateLine,
  updateOption,
  type EditorLine,
  type EditorOption,
  type EditorQuote,
  type HoldChange,
  draftKey,
  distinctIds,
  invertIds,
  renameIds,
} from "@/lib/editor/model";
import { ghlContactUrl } from "@/lib/ghl/ids";
import { money, pct, rate } from "@/lib/format";
import type { RateCard } from "@/lib/quotes/types";
import { AREAS, areaOf, firstOpenOption, STAIRS_FOLDED, optionScope, partKey, partValue, scheduleLines, scopeGroups } from "@/lib/quotes/scope";
import { PutOnContract } from "@/components/AcceptStaff";
import { Picker } from "./Picker";
import { ScheduleEditor } from "./ScheduleEditor";
import { CombinedPlan } from "./CombinedPlan";
import { BundleCard } from "./BundleCard";
import { OptionPicker } from "../OptionPicker";
import { MoneyStrip } from "../MoneyStrip";
import { BlendFinancials, BlendSheet, BlendTick, type BlendFigures } from "../Blend";
import { Toast, Toasts } from "../Toast";
import { Ph } from "../Ph";
import { QuoteTabs } from "../QuoteTabs";
import { QTAB_EVENT, tabsFor } from "@/lib/phone/tabs";
import { StaffTimer } from "./StaffTimer";
import { ProductInfo } from "./ProductInfo";
import { ChoiceList } from "./ChoiceList";
import { addChoice, addProblem, choiceCount, choicesOf, orderAlternatives, orderOptions, slotsOf, isFollower, removeAlternative, removeChoice, slotOf, staffName, startChoices, startProblem, syncChoices } from "@/lib/editor/choices";
import { autoLink, fits, followInstall, glueChip, glueForWidth, installName, installOf, isLinkableInstall, linkMaterial, linkProblems, linkTargets, materialsOf, resetMethod, type GlueNotice, type ProductFacts } from "@/lib/editor/links";

/** Edits that move one flooring's square feet only (a rounding to whole boxes), so the others keep theirs (2026-11-26). */
const keepsQty = new WeakSet<object>();
const keepQty = <T extends object>(q: T): T => (keepsQty.add(q), q);

/** Each install's flooring on an option offered on several installs, "Install: flooring", for the blend's (i) (2026-12-01). */
function floorDetail(o: EditorOption): string[] | undefined {
  const floors = o.lines.filter((l) => l.choiceLine);
  if (floors.length < 2) return undefined;
  return floors.map((l) => {
    const inst = o.lines.find((x) => x.link && x.link === l.link && isLinkableInstall(x));
    return `${inst ? installName(inst) : "Flooring"}: ${l.description.replace(/^material\s*\|\s*/i, "")}`;
  });
}

/**
 * The wide-plank rule's popups (2026-11-30): what changed on the install and what it does to the price, once per flooring
 * and direction however many combinations it touched.
 */
function glueNoticesFor(notices: GlueNotice[]): { key: string; text: string }[] {
  const out = new Map<string, string>();
  for (const n of notices) {
    const key = `${n.added ? "add" : "off"}|${n.flooring}|${n.install}`;
    if (out.has(key)) continue;
    const by = n.change !== null && n.change !== 0 ? ` (${n.change > 0 ? "+" : "-"}${money(Math.abs(n.change))} on the install)` : "";
    out.set(
      key,
      n.added
        ? `${n.flooring || "This flooring"} is 7 in or wider, so ${n.install} is now nailed with glue assist${n.glue ? `, ${n.glue}` : ""}${by}. Change the glue on the install line if needed.`
        : `${n.flooring || "This flooring"} is narrower than 7 in, so ${n.install} is back to Nail down${by}.`,
    );
  }
  return [...out].map(([key, text]) => ({ key: `${key}|${Date.now()}`, text }));
}
import { SwapOption } from "./SwapOption";
import type { SwapSource } from "@/lib/change/swap";
import { autoSchedule, ruleBreaks, shownStage, isCash } from "@/lib/pricing/schedule";
import { SAND_DISCLAIMER, sandFlag, sandRole } from "@/lib/editor/sandRule";
import { syncStairWording } from "@/lib/quick/stairs";
import { EditorSend } from "@/components/editor/EditorSend";
import { optionSchedule } from "@/lib/send/copy";
import { levelApplies, levelOf, PREMIUM_MARKUP, SERVICE_LEVELS } from "@/lib/pricing/service";
import { CONTRACTOR_DISCOUNT, DISCOUNTS_SECTION, MIN_MARGIN_PCT, priceSummary } from "@/lib/pricing/discounts";
import { PriceCard } from "./PriceCard";
import { HistoryPanel } from "@/components/QuoteHistory";

// Discount items live in the price card, never in the line tables (2026-11-04).
const WORK_SECTIONS = SECTIONS.filter((s) => s !== "Exclusions" && s !== DISCOUNTS_SECTION);

/** `base` is the fingerprint of what Airtable held when the draft was started; saving checks it still does. */
type Draft = { savedAt: string; quote: EditorQuote; base?: string };

/** Autosave (2026-11-05): how long after the last change a Draft saves itself, and how long it waits to try again offline. */
/** Select values for a Titan Team person who has no row for the work yet, and for + New contractor (2026-11-28). */
const PERSON = "person:";
const NEW_PERSON = "__new_person__";
const AUTOSAVE_AFTER_MS = 4000;
const AUTOSAVE_RETRY_MS = 30_000;
/** `paused`: a save was refused. A conflict holds autosave until someone acts; anything else, until the next edit. */
type AutoState = { state: "idle" } | { state: "saving" } | { state: "saved"; at: string } | { state: "offline" } | { state: "paused"; conflict: boolean; on: string };

/** A quantity for the waste math: whole numbers bare, else up to two decimals, with thousands commas. */
const fmtQty = (n: number) => n.toLocaleString("en-CA", { maximumFractionDigits: 2 });

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });

/** The header's one line on where the work is: saving, saved to Airtable, or only on this device and why. */
function statusWords({ changed, autoOn, auto, keptAt }: { changed: boolean; autoOn: boolean; auto: AutoState; keptAt: string | null }): string {
  const kept = keptAt ? ` · kept ${clock(keptAt)}` : "";
  if (autoOn && auto.state === "saving") return "Saving…";
  if (!changed) return autoOn && auto.state === "saved" ? `Saved ${clock(auto.at)}` : "No changes";
  if (!autoOn) return `Unsaved changes${kept}`;
  if (auto.state === "offline") return `Offline: kept on this device${kept}`;
  if (auto.state === "paused") return `Not saved: see below${kept}`;
  return `Unsaved changes${kept}`;
}

/** The version being edited, as the edit page read it from Airtable. */
export type EditorVersion = {
  id: string;
  label: string | null;
  version: number | null;
  status: string | null;
  basis: string | null;
  base: string;
  /** A change after acceptance (2026-10-27): its number and the total (with HST) of the contract it changes. */
  change?: { no: number; contractTotal: number | null } | null;
  /** The accepted (or won) quote (2026-10-27): never copied into a new version; it changes only through Make a change. */
  agreed?: boolean;
  /** Two or more measured versions have gone out (Albert, 2026-11-07): Preliminary is not offered, as a switch or as the next draft. */
  prelimLocked?: boolean;
};

const BASES = ["Preliminary", "Measured"] as const;
/** The bases this version may pick: Measured only once two measured quotes have gone out (2026-11-07). */
const basesFor = (v: { prelimLocked?: boolean }) => (v.prelimLocked ? (["Measured"] as const) : BASES);

function loadDraft(key: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

/** A number cell: blank means "use the card". Commits on blur or Enter; Escape cancels. */
function NumCell({ value, placeholder, label, onCommit }: { value: number | null; placeholder?: string; label: string; onCommit: (v: number | null) => void }) {
  return (
    <input
      key={String(value)}
      className="cell-in num"
      inputMode="decimal"
      aria-label={label}
      defaultValue={value === null ? "" : String(value)}
      placeholder={placeholder}
      onBlur={(e) => {
        const v = parseNum(e.currentTarget.value);
        if (v !== value) onCommit(v);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.currentTarget.value = value === null ? "" : String(value);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

/** A text cell that commits on blur, so typing never re-renders the whole quote per keystroke. */
function TextCell({ value, placeholder, label, onCommit, className = "cell-in" }: { value: string; placeholder?: string; label: string; onCommit: (v: string) => void; className?: string }) {
  return (
    <input
      key={value}
      className={className}
      aria-label={label}
      defaultValue={value}
      placeholder={placeholder}
      onBlur={(e) => {
        if (e.currentTarget.value !== value) onCommit(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

export default function Editor({
  initial,
  card,
  backHref,
  version,
  customer,
  swap = null,
  swapTo = null,
  sendCard = null,
  lastWay = null,
  copyFrom = null,
  copyAll = false,
  stairsFloor = null,
  people = [],
  openOption = null,
  job = null,
  jobTabs = [],
  putOn = null,
  slots = {},
  readOnly = false,
  acceptedIds = [],
}: {
  initial: EditorQuote;
  card: RateCard;
  backHref: string;
  version: EditorVersion;
  /** Customer view: no cost, margin, contractor, card rate or flags on screen. */
  customer: boolean;
  /** Swap option (2026-10-30): on a draft change, the accepted version's other options; null otherwise. */
  swap?: SwapSource | null;
  /** Put on contract (2026-10-30): the option to start the swap with, opened and chosen. */
  swapTo?: string | null;
  /** The Send card (2026-11-06), drawn on the server as on the quote page; null in Customer view. */
  sendCard?: ReactNode;
  /** How the last version was sent (2026-11-07): the Private note's switch starts on it. */
  lastWay?: "lump" | "itemised" | "range" | "exact" | null;
  /** + From old quotes (2026-11-16): a version picked on New quote, opened in the panel ready to copy. */
  copyFrom?: string | null;
  /** Duplicate quote (2026-11-16): copy every option of `copyFrom` as the editor opens. */
  copyAll?: boolean;
  /** The stairs margin floor from Settings (2026-11-26): a stairs option under it warns on its price card. */
  stairsFloor?: number | null;
  /**
   * Notion Titan Team (2026-11-28): "Someone else" offers the active people whose role fits the work (`fitsWork()`) for a
   * Rate Card line or a whole option without a row for it; the save makes their row as a copy. Empty in Customer view or
   * when Notion can't be read.
   */
  people?: { name: string; active: boolean; roles: string[] }[];
  /** Edit opens on the option being viewed on the quote page (Albert, 2026-11-29); null or unknown = the first open one. */
  openOption?: string | null;
  /**
   * One screen for a quote (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-one-screen`): the quote page's job
   * pages (Rooms, Site sheet, Photos, Payouts, Analysis) open here, drawn on the server; an option tab goes back to editing.
   */
  job?: { key: string; panel: ReactNode } | null;
  /** The job pages' tabs beside the options, as on the quote page; links to `?opt=<key>`. */
  jobTabs?: { key: string; label: string; note: string | null; href: string }[];
  /** Put on contract (2026-10-30): the contract version and the Parts it covers; an option of one of them can replace it. */
  putOn?: { versionId: string; parts: string[] } | null;
  /** The quote page's cards, drawn on the server (2026-11-29, one screen). Each is null where the page would not show it. */
  slots?: { description?: ReactNode; actions?: ReactNode; top?: ReactNode; customer?: ReactNode; headCustomer?: ReactNode; acceptance?: ReactNode; history?: ReactNode; finalProfit?: ReactNode };
  /**
   * One screen, step 2 (Albert, 2026-11-29: "Read only as rows"; vault `05_decisions/2026-11-29-quote-one-screen-step-2`):
   * an accepted, Won or sent-change version opens here read-only. Nothing in the option, its terms or the combined
   * schedule takes input (a disabled fieldset), lines are rows that don't open, and no change is ever applied.
   */
  readOnly?: boolean;
  /** The options an acceptance stands on: marked "Accepted" on their tabs and always in Combined. */
  acceptedIds?: string[];
}) {
  const router = useRouter();
  const key = draftKey(initial);
  const [boot] = useState(() => (readOnly ? null : loadDraft(key)));
  // A restored draft keeps the base it was started from, so a save can tell if Airtable moved on since.
  // Each autosave moves it on to what Airtable holds after it (2026-11-05).
  const [base, setBase] = useState<string>(() => (boot ? (boot.base ?? "unknown") : version.base));
  const isDraft = version.status === "Draft";
  // A new version is usually the measured one, after the site visit.
  const [basis, setBasis] = useState<string>("Measured");
  const [saving, startSave] = useTransition();
  const [saveError, setSaveError] = useState<{ message: string; conflict: boolean } | null>(null);
  // The pinned header slims down once the page is scrolled (Albert, 2026-11-29: "The top bar is sticky on desktop but lets
  // make it skinnier when scrolling down"). Two thresholds, so the header shrinking (which moves the page) can't flip it back.
  const [slimHead, setSlimHead] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setSlimHead((was) => (was ? y > 16 : y > 140));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const leaving = useRef(false);
  // A change still being worked on prices from the contract (2026-12-16): the accepted price discount it carried over is a
  // plain discount there, so an edit moves the price instead of being taken up by the discount. A change made before then
  // is released when it opens, and the next autosave keeps it.
  const [quote, setQuote] = useState<EditorQuote>(() => {
    const start = boot ? withCustomerFrom(boot.quote, initial) : initial;
    return !readOnly && version.change && version.status === "Draft" ? releaseAccepted(start) : start;
  });
  const [restoredAt, setRestoredAt] = useState<string | null>(boot?.savedAt ?? null);
  // The restored note is a popup (2026-11-29); closing it keeps the restored work, Discard still takes it off.
  const [restoredToast, setRestoredToast] = useState(Boolean(boot?.savedAt));
  const [savedAt, setSavedAt] = useState<string | null>(boot?.savedAt ?? null);
  const [activeId, setActiveId] = useState<string | null>(() => (openOption && quote.options.some((o) => o.id === openOption) ? openOption : (firstOpenOption(quote.options)?.id ?? null)));
  const [picking, setPicking] = useState<AddChoice | null>(null);
  /** The typed-line popup (Albert, 2026-12-06): the section it adds to and the words searched. */
  const [typing, setTyping] = useState<{ section: string; description: string } | null>(null);
  // A job page opened from its tab (2026-11-29): shown until an option tab is picked; a new job tab shows it again.
  const [jobSeen, setJobSeen] = useState<string | null>(job?.key ?? null);
  const [jobShown, setJobShown] = useState<boolean>(Boolean(job));
  if ((job?.key ?? null) !== jobSeen) {
    setJobSeen(job?.key ?? null);
    setJobShown(Boolean(job));
  }
  const inJob = Boolean(job) && jobShown;
  /** An option tab: back to editing that option, the address following it so a reload opens the same one. */
  const pickOption = (id: string) => {
    setActiveId(id);
    if (inJob) setJobShown(false);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?opt=${encodeURIComponent(id)}`);
  };
  // On a phone (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-editor-phone-rebuild`): the line open in its sheet,
  // the add-an-option sheet, and the option's name, description and settings unfolded. Phone CSS only reads them.
  const [lineOpen, setLineOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [optMore, setOptMore] = useState(false);
  // A line's "Remove line" asks first on a phone (Albert, 2026-11-29): the line waiting for Remove / Keep.
  const [removing, setRemoving] = useState<string | null>(null);
  // The phone bar's slot for Save (2026-11-29): Save sits at the top like the quote view's Edit.
  const pbSlot = useSyncExternalStore(noSubscribe, findPbSlot, noPbSlot);
  const [newExclusion, setNewExclusion] = useState("");
  /** + From quick form (2026-10-31): the preliminary's screen, opened beside the tabs to build one more option. */
  const [quick, setQuick] = useState<{ choices: QuickChoice[]; profiles: QuickProfile[]; work: WorkState } | "loading" | null>(null);
  const [quickNote, setQuickNote] = useState<string | null>(null);
  /** + From old quotes (2026-11-16): copy options from another quote's version into this one. Staff only. */
  const [past, setPast] = useState<boolean>(Boolean(copyFrom) && !customer);
  const [pastMsg, setPastMsg] = useState<string | null>(null);
  /** The waterfall families (2026-11-06), for the Add search and each line's Method; fetched once, after the editor draws. */
  const [families, setFamilies] = useState<QuickChoice[] | null>(null);
  const wantsFamilies = families === null;
  useEffect(() => {
    if (!wantsFamilies) return;
    let live = true;
    quickFormAction()
      .then((f) => live && setFamilies(f.choices))
      .catch(() => live && setFamilies([]));
    return () => {
      live = false;
    };
  }, [wantsFamilies]);
  const [addingQuick, startQuick] = useTransition();

  // The rate card and the stair items, for the picker and for re-pricing (service level, contractor, material).
  const catalogue = useMemo(() => buildCatalogue(card.rates, card.stairs, card.materials), [card]);
  // What the catalogue says about the products on the lines, kept off the quote so its fingerprint never moves: box sizes
  // (2026-11-17), and since 2026-11-30 category, width and install profile (the install-fit check and the wide-plank glue).
  const [facts, setFacts] = useState<Record<string, ProductFacts | null>>({});
  /** The wide-plank rule once the facts arrive (2026-11-30); set after each render, below `apply`. */
  const glueRef = useRef<((known: Record<string, ProductFacts | null>) => void) | null>(null);
  const boxSf = useMemo<Record<string, number | null>>(() => Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, v?.boxSf ?? null])), [facts]);
  const productIds = useMemo(
    () => [...new Set(quote.options.flatMap((o) => o.lines.filter((l) => l.sourceKind === "product" && l.sourceId).map((l) => l.sourceId as string)))].sort().join(","),
    [quote.options],
  );
  useEffect(() => {
    const missing = productIds.split(",").filter((id) => id && !(id in facts));
    if (missing.length === 0) return;
    let live = true;
    productFactsAction(missing)
      .then((found) => {
        if (!live) return;
        const known = { ...facts, ...Object.fromEntries(missing.map((id) => [id, found[id] ?? null])) };
        setFacts(known);
        glueRef.current?.(known);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [productIds, facts]);
  const pricing = catalogue;
  /** What this version goes out as. A Draft can switch it in place before it is sent (Albert, 2026-11-07). */
  const [basisNow, setBasisNow] = useState<string | null>(version.basis);
  const [switchingBasis, startBasis] = useTransition();
  const [basisNote, setBasisNote] = useState<string | null>(null);
  /** This version is measured (2026-11-06): its new flooring options start with the delivery fee. */
  const measured = basisNow !== "Preliminary";
  /** The flooring Private note's switch (look D, 2026-11-07): which way it shows; a preliminary is always a lump sum. */
  const [privWay, setPrivWay] = useState<"breakdown" | "lump">(lastWay === "lump" ? "lump" : "breakdown");
  const privShown = measured && privWay === "breakdown";
  const [levelNote, setLevelNote] = useState<string | null>(null);
  const [holdNote, setHoldNote] = useState<string | null>(null);
  /** The wide-plank rule's popups (Albert, 2026-11-30: "some sort of notification or 'popup'"), and a link that was refused. */
  const [glueNotes, setGlueNotes] = useState<{ key: string; text: string }[]>([]);
  const [linkNote, setLinkNote] = useState<{ text: string; tone: "warn" | "bad" } | null>(null);
  /** A change waiting on the hold's confirmation (2026-11-21): applied only when someone presses Apply. */
  const [holdAsk, setHoldAsk] = useState<{ quote: EditorQuote; changes: HoldChange[] } | null>(null);
  const [crewNote, setCrewNote] = useState<string | null>(null);
  // + New contractor (2026-11-28): the line, or the whole option's crew, that the name is for.
  const [newFor, setNewFor] = useState<{ kind: "line"; lineId: string; label: string } | { kind: "crew" } | null>(null);
  /** What Airtable holds, in its own ids: the version as the editor opened it, then each autosave's read back (2026-11-05). */
  const [saved, setSaved] = useState<EditorQuote>(initial);
  /** The record each line and option the editor made became, by an autosave; the screen keeps its own ids. */
  const [ids, setIds] = useState<Record<string, string>>({});
  /** The editor's quote in Airtable's ids: what is saved, compared and kept on the device. */
  const asSaved = useMemo(() => renameIds(quote, ids), [quote, ids]);
  const changed = useMemo(() => JSON.stringify(asSaved) !== JSON.stringify(saved), [asSaved, saved]);
  const hasSendCard = sendCard !== null && sendCard !== undefined;

  // Keep a draft on this device: closing the tab or losing signal never loses work.
  useEffect(() => {
    if (leaving.current) return;
    try {
      if (changed) window.localStorage.setItem(key, JSON.stringify({ savedAt: new Date().toISOString(), quote: asSaved, base } satisfies Draft));
      else window.localStorage.removeItem(key);
    } catch {
      // Private browsing or storage full: editing still works, it just is not kept.
    }
  }, [asSaved, changed, key, base]);

  // Autosave (Albert, 2026-11-05): a Draft saves itself a few seconds after the last change, while
  // online. A sent version never does (its save starts the next draft), and a refusal stops it
  // until Save is pressed, so a conflict is never saved over. Offline, the device copy above keeps
  // the work and it tries again when the connection is back.
  const autoOn = isDraft;
  const [auto, setAuto] = useState<AutoState>({ state: "idle" });
  const inFlight = useRef(false);
  const latest = useRef({ quote, ids, base });
  useEffect(() => {
    latest.current = { quote, ids, base };
  }, [quote, ids, base]);

  const autosave = useCallback(async () => {
    if (inFlight.current || leaving.current) return;
    if (navigator.onLine === false) return setAuto({ state: "offline" });
    const own = distinctIds(latest.current.quote);
    if (own !== latest.current.quote) {
      // Two lines sharing an id: give the second its own first, and save on the next round.
      setQuote(own);
      return;
    }
    const { quote: sentQuote, ids: sentIds, base: sentBase } = latest.current;
    inFlight.current = true;
    setAuto({ state: "saving" });
    const sent = renameIds(sentQuote, sentIds);
    let r: AutosaveResult;
    try {
      r = await autosaveVersionAction(version.id, sent, sentBase);
    } catch {
      // The connection dropped: the work is still on this device. The next try finds out whether this one landed.
      inFlight.current = false;
      return setAuto({ state: "offline" });
    }
    inFlight.current = false;
    if (!r.ok) {
      setSaveError({ message: r.message, conflict: Boolean(r.conflict) });
      return setAuto({ state: "paused", conflict: Boolean(r.conflict), on: JSON.stringify(sent) });
    }
    if (!r.fresh) {
      // Saved, but Airtable couldn't be read back: open the editor again from what it holds.
      leaving.current = true;
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Storage unavailable: nothing was kept.
      }
      // The address keeps the open option (`pickOption`), so the reload opens on it.
      window.location.reload();
      return;
    }
    const nextIds = { ...sentIds, ...r.ids };
    const fresh = withCustomerFrom(r.fresh.quote, initial);
    setSaved(fresh);
    setBase(r.fresh.base);
    setIds(nextIds);
    // Untouched while it saved: show exactly what Airtable has, in the editor's own ids. Edited
    // meanwhile: keep those edits; the next autosave takes them.
    if (latest.current.quote === sentQuote) setQuote(renameIds(fresh, invertIds(nextIds)));
    setRestoredAt(null);
    setSaveError(null);
    setAuto({ state: "saved", at: new Date().toISOString() });
    // The Send card in the editor (2026-11-06) checks the version as Airtable now has it; a new contractor's rows
    // (2026-11-28) are on the Rate Card now, so the card is read again.
    if (hasSendCard || r.made?.length) router.refresh();
  }, [version.id, initial, key, hasSendCard, router]);

  // A refusal that wasn't a conflict (a payment schedule that doesn't add up) waits for the edit that fixes it.
  const held = auto.state === "paused" && (auto.conflict || auto.on === JSON.stringify(asSaved));

  useEffect(() => {
    if (!autoOn || !changed || held || saving || auto.state === "saving" || leaving.current) return;
    const t = window.setTimeout(() => void autosave(), auto.state === "offline" ? AUTOSAVE_RETRY_MS : AUTOSAVE_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [autoOn, changed, asSaved, held, saving, auto.state, autosave]);

  // Back online: try again straight away rather than at the next retry.
  useEffect(() => {
    const back = () => setAuto((a) => (a.state === "offline" ? { state: "idle" } : a));
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  // The Contractor level's 10% follows the list price after every change (2026-11-04).
  const apply = (next: EditorQuote, known: Readonly<Record<string, ProductFacts | null>> = facts): boolean => {
    if (readOnly) return false;
    // The accepted price is held, firmly (Albert, 2026-11-04): a change that would move it is taken up by
    // the option's accepted discount. Since 2026-11-21 what is held is what the customer pays, and a change
    // that moves the HST or needs the price before HST above the list waits on a confirmation instead of a refusal.
    // On a preliminary, an option's Customer wording follows its Stair Profile lines (2026-11-07): rewritten when they change.
    // Flooring choices (2026-11-26): every flooring follows its lead after the edit.
    const synced = syncChoices(quote, next, keepsQty.has(next));
    // Linked materials follow their install's square feet, then wide planks get their glue (Albert, 2026-11-30).
    const glued = glueForWidth(quote, followInstall(quote, synced), catalogue, known);
    // Whole boxes, always (Albert, 2026-12-01), on each line's own sf per box or its product's.
    const chosen = roundToBoxes(quote, glued.quote, Object.fromEntries(Object.entries(known).map(([k, v]) => [k, v?.boxSf ?? null])));
    if (glued.notices.length) setGlueNotes((was) => [...was, ...glueNoticesFor(glued.notices)]);
    const worded = measured ? chosen : syncStairWording(quote, chosen, card.profiles ?? []);
    const r = holdAccepted(quote, settleContractor(worded));
    if (r.refused) {
      setHoldNote(
        `Not changed: "${r.refused.name || "this option"}" has nothing priced left to hold its accepted price of ${money(r.refused.total)} on. Press Reset in its price card first to change the price.`,
      );
      return false;
    }
    setHoldNote(null);
    if (r.confirm.length) {
      setHoldAsk({ quote: r.quote, changes: r.confirm });
      return true;
    }
    setQuote(r.quote);
    setSavedAt(new Date().toISOString());
    return true;
  };

  // The catalogue facts arrive after the editor draws (2026-11-30): a wide plank already linked to a Nail-down install gets
  // its glue then, as it would on an edit (`glueRef`, called from the fetch). Only when the rule changes something.
  useEffect(() => {
    glueRef.current = (known) => {
      if (!readOnly && glueForWidth(quote, quote, catalogue, known).quote !== quote) apply(quote, known);
    };
  });

  // Memoized so the hooks below see one stable option per render (the React Compiler lint, 2026-11-20).
  // A flooring choice has no tab of its own (2026-11-26) but opens like any option, from the flooring list, to be priced
  // on its own (same day: "we should still be able to edit the pricing as usual on the other options as well separately").
  const option = useMemo(() => quote.options.find((x) => x.id === activeId) ?? firstOpenOption(quote.options), [quote.options, activeId]);
  // Opening another flooring from its list keeps that list where it was on screen (Albert, 2026-11-30: "why does clicking
  // different floor options move the scroll?"): every line is redrawn for the other option, so the page is put back by
  // the list's own move, before it paints.
  const keepAt = useRef<{ slot: string; top: number } | null>(null);
  const openFlooring = (id: string, slot: string) => {
    const el = document.querySelector(`[data-choice-slot="${CSS.escape(slot)}"]`);
    keepAt.current = el ? { slot, top: el.getBoundingClientRect().top } : null;
    setActiveId(id);
  };
  useLayoutEffect(() => {
    const k = keepAt.current;
    keepAt.current = null;
    if (!k) return;
    const el = document.querySelector(`[data-choice-slot="${CSS.escape(k.slot)}"]`);
    if (el) window.scrollBy(0, el.getBoundingClientRect().top - k.top);
  }, [activeId]);
  // HST is the option's own (Albert, 2026-11-04), the version's only where the option has none set.
  const hstOn = option ? (option.showHst ?? quote.showHst) : quote.showHst;
  const t = option ? optionTotals(option.lines, quote.discountRate, hstOn) : null;
  // Floorings on several installs (Albert, 2026-11-30): Financials names the floorings open and what every pick runs.
  const picks = useMemo(() => {
    if (!option?.choiceGroup) return null;
    const grp = choicesOf(quote, option);
    if (grp.length < 2 || slotsOf(grp).length < 2) return null;
    // One row per install (2026-12-01: "the wording on top… is not right"): the install, and the flooring open on it.
    const rows = option.lines
      .filter((l) => l.choiceLine)
      .map((l) => {
        const inst = option.lines.find((x) => x.link && x.link === l.link && isLinkableInstall(x));
        return { install: inst ? installName(inst) : "Flooring", flooring: l.description.replace(/^material\s*\|\s*/i, "") };
      });
    return { rows };
  }, [quote, option]);
  // Every pick's lines and totals, for the ranges behind each figure's (i) (Albert, 2026-12-01): any option offered in two
  // or more floorings.
  const rangeOf = useMemo(() => {
    if (!option?.choiceGroup) return null;
    const grp = choicesOf(quote, option);
    return grp.length < 2 ? null : grp.map((o) => ({ lines: o.lines, t: optionTotals(o.lines, quote.discountRate, o.showHst ?? quote.showHst) }));
  }, [quote, option]);

  // A change is the whole project, every option of it (2026-10-31: options stay apart), so it compares as one sum.
  const changeTotal = version.change ? quote.options.filter((o) => !o.notOffered).reduce((a, o) => a + optionTotals(o.lines, quote.discountRate, (o.showHst ?? quote.showHst)).total, 0) : null;
  // Blended Financials (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-blended-financials-ticks`): every
  // option's figures, so the ticked ones add up as they are edited. Staff only; kept on this device per version.
  const blendKey = customer ? null : version.id;
  const acceptedSet = useMemo(() => new Set(acceptedIds), [acceptedIds]);
  const blendFigures = useMemo<BlendFigures[]>(
    () =>
      quote.options.map((o) => {
        // An option in several floorings is ticked on its tab, which is its first flooring's: the blend adds up the
        // flooring open in the editor instead, when it is one of them (Albert, 2026-12-01: "changing the selected flooring
        // option. The blended does not make the change").
        const f = o.choiceGroup && option?.choiceGroup === o.choiceGroup && !isFollower(quote, o) ? option : o;
        const detail = floorDetail(f);
        // Floorings on several installs: the option's name on its row, each flooring behind its (i) (2026-12-01).
        return { id: o.id, notOffered: o.notOffered === true, accepted: acceptedSet.has(o.id), space: partKey(o), name: detail ? f.name : staffName(quote.options, f), ...(detail ? { detail } : {}), totals: optionTotals(f.lines, quote.discountRate, f.showHst ?? quote.showHst), lines: f.lines, hstAll: f.showHst ?? quote.showHst };
      }),
    [quote, acceptedSet, option],
  );
  // What this option would cost with each crew (lines set by hand stay as they are).
  const crews = useMemo(() => (option && !customer ? compareCrews(quote, option.id, pricing) : []), [quote, option, pricing, customer]);

  /** After a save, the device copy is done with: Airtable has it. Open the saved version so its parity check shows. */
  const done = (versionId: string) => {
    leaving.current = true;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Storage unavailable: nothing was kept.
    }
    // One screen (2026-11-29): the saved version opens in this same editor, on the option that was open.
    window.location.assign(`/q/${versionId}${activeId ? `?opt=${encodeURIComponent(activeId)}` : ""}`);
  };

  /** A dropped connection throws rather than answering (2026-11-05): said plainly, never as "Airtable did not answer". */
  const LOST =
    "Lost the connection while saving. Your changes are still on this device. Airtable may or may not have them: open the quote to check before saving again.";

  const save = () => {
    setSaveError(null);
    startSave(async () => {
      try {
        const r = await saveVersionAction(version.id, asSaved, base);
        if (r.ok) done(r.versionId);
        else setSaveError({ message: r.message, conflict: Boolean(r.conflict) });
        // A Save pressed after a refusal takes autosave off hold; it pauses again if this one is refused too.
        if (r.ok || !r.conflict) setAuto({ state: "idle" });
      } catch {
        setSaveError({ message: LOST, conflict: false });
      }
    });
  };

  /**
   * Preliminary <-> Measured on a Draft (Albert, 2026-11-07). The Basis is written straight away; going Measured
   * also gives each flooring option its Delivery line as an ordinary change, which autosave keeps (and which can
   * be removed like any line). Going back to Preliminary takes nothing off.
   */
  const switchBasis = (to: (typeof BASES)[number]) => {
    if (to === basisNow || switchingBasis) return;
    setBasisNote(null);
    startBasis(async () => {
      try {
        const r = await setDraftBasisAction(version.id, to);
        if (!r.ok) {
          setBasisNote(r.message);
          return;
        }
        setBasisNow(r.basis);
        if (r.basis === "Measured") {
          const next = withFees(quote, catalogue, true, quote.options.filter((o) => optionScope(o) === "Flooring").map((o) => o.id));
          const added = next !== quote && apply(next);
          // Say what the Delivery lines did to the price (2026-11-29), so a switch from the Send card never moves it silently.
          const sum = (q: typeof quote) => q.options.filter((o) => !o.notOffered).reduce((a, o) => a + optionTotals(o.lines, q.discountRate, o.showHst ?? q.showHst).total, 0);
          const got = added ? next.options.filter((o) => o.lines.length !== (quote.options.find((x) => x.id === o.id)?.lines.length ?? 0)).length : 0;
          const more = added ? sum(next) - sum(quote) : 0;
          setBasisNote(
            added
              ? `Now measured: Delivery added to ${got} flooring option${got === 1 ? "" : "s"}${more > 0 ? ` (+${money(more)} with HST)` : ""}. The customer can get a breakdown, and the quote has a good-until date.`
              : "Now measured: the customer can get a breakdown, and the quote has a good-until date.",
          );
        } else {
          setBasisNote("Now a preliminary: it goes out as one price (or a range), with no good-until date. Delivery lines already on the options stay; remove any you don't want.");
        }
        router.refresh();
      } catch {
        setBasisNote("Lost the connection, so the switch may not have gone through. Open the quote to check which it is.");
      }
    });
  };

  const saveAsNew = () => {
    setSaveError(null);
    startSave(async () => {
      try {
        // A preliminary saved as the measured next draft (2026-11-06): each flooring option gains the delivery fee.
        const toSave = basis === "Measured" && version.basis === "Preliminary" ? withFees(asSaved, catalogue, true, asSaved.options.filter((o) => optionScope(o) === "Flooring").map((o) => o.id)) : asSaved;
        const r = await saveAsNewVersionAction(version.id, toSave, basis);
        if (r.ok) done(r.versionId);
        else setSaveError({ message: r.message, conflict: false });
      } catch {
        setSaveError({ message: LOST, conflict: false });
      }
    });
  };

  const discard = () => {
    if (!window.confirm("Discard every change on this device and go back to what is in Airtable?")) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Storage unavailable: nothing was kept, so there is nothing to clear.
    }
    // Back to what Airtable has: as the editor opened it, or as the last autosave left it.
    setQuote(saved);
    setIds({});
    setRestoredAt(null);
    setSavedAt(null);
    setSaveError(null);
    setAuto({ state: "idle" });
    setActiveId(firstOpenOption(saved.options)?.id ?? null);
  };

  // The short lines the sidebar and the folded terms show (Option C, 2026-11-01).
  const termsRef = useRef<HTMLDetailsElement>(null);

  // On a phone (2026-11-29): Customer and terms starts folded (open on a computer, Albert 2026-11-26), and opens when the
  // Customer tab shows it, since there it is the tab's content.
  useEffect(() => {
    if (termsRef.current && window.matchMedia("(max-width: 640px)").matches) termsRef.current.open = false;
    const onTab = (e: Event) => {
      if ((e as CustomEvent<string>).detail === "customer" && termsRef.current) termsRef.current.open = true;
    };
    window.addEventListener(QTAB_EVENT, onTab);
    return () => window.removeEventListener(QTAB_EVENT, onTab);
  }, []);
  // A line's sheet or the add sheet: only a line of the option on screen stays open, the page holds still under it,
  // and Escape closes it. Neither can open on a computer (their buttons show on a phone only).
  const openLine = option && lineOpen ? (option.lines.find((l) => l.id === lineOpen) ?? null) : null;
  const sheetUp = openLine !== null || adding;
  useEffect(() => {
    if (!sheetUp) return;
    const html = document.documentElement;
    const was = html.style.overflow;
    html.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setLineOpen(null);
      setAdding(false);
    };
    document.addEventListener("keydown", esc);
    return () => {
      html.style.overflow = was;
      document.removeEventListener("keydown", esc);
    };
  }, [sheetUp]);
  // This option's own schedule (Albert, 2026-11-26: it "should always stay with that option and not change the others"):
  // its own, else the one a version saved before then holds for every option, else automatic for this option alone.
  // Stairs never count as material (2026-11-26): `scheduleLines()`.
  const planLines = useMemo(() => (option ? scheduleLines(option) : []), [option]);
  const autoPlan = useMemo(() => autoSchedule([{ lines: planLines, showHst: hstOn, discountRate: quote.discountRate }]), [planLines, hstOn, quote.discountRate]);
  const ownPlan = option ? (option.schedule ?? quote.schedule ?? null) : null;
  const schedule = option ? optionSchedule(quote, option) : autoPlan;
  // A schedule that goes against the HST rules is flagged, never stopped (2026-11-05).
  const scheduleWarnings = useMemo(
    () => (option ? ruleBreaks(schedule, [{ name: option.name, lines: planLines, showHst: hstOn, discountRate: quote.discountRate }]) : []),
    [schedule, option, planLines, hstOn, quote.discountRate],
  );
  const payLine = option && t ? stageAmounts(schedule, planLines, quote.discountRate, option.showHst ?? quote.showHst, t.total).filter(shownStage).map((x) => x.pct).join(" / ") : "35 / 35 / 30";
  const termsLine = [hstOn ? "HST charged" : "HST off", `payment ${payLine}`].join(" · ");

  // A stairs option always shows Stairs, empty or not, each category with its own add (2026-11-04).
  const stairsOption = !!option && optionScope(option) === "Stairs";
  // Customer view leaves the Private section out and shows its total as one row in Other (2026-10-22). Never on a stairs option.
  const hidden = option && customer && !stairsOption ? privateRollup(option.lines) : 0;
  // A stairs option has no Other section (Albert, 2026-11-06: "just a header separation"): Other is the heading inside
  // Stairs, and a line saved there shows under it. Its Private section came back the same day, staff only (see below).
  const secOf = (l: EditorLine) => (stairsOption && STAIRS_FOLDED.includes(sectionOf(l)) ? "Stairs" : sectionOf(l));
  const stairCats = card.stairs.map((x) => x.category);
  const sectionsShown: string[] = option
    ? WORK_SECTIONS.filter((s) =>
        s === PRIVATE_SECTION && customer
          ? false
          : option.lines.some((l) => secOf(l) === s) || (s === "Other" && hidden > 0) || (stairsOption && (s === "Stairs" || s === PRIVATE_SECTION)),
      )
    : [];
  if (option?.lines.some((l) => sectionOf(l) === "Unsorted")) sectionsShown.push("Unsorted");
  const exclusions = option ? option.lines.filter((l) => l.section === "Exclusions") : [];

  let n = 0;
  const numberOf = new Map<string, number>();
  if (option) for (const s of sectionsShown) for (const l of sectionLinesInOrder(s, option.lines.filter((x) => secOf(x) === s))) if (isPriced(l) && l.include) numberOf.set(l.id, ++n);

  // How a line stands against the option's crew: set by hand (with a way back), or not theirs to do.
  const crewMark = (l: EditorLine) => {
    if (!option?.crew) return null;
    const st = crewState(l, option.crew, pricing);
    if (st === "hand")
      return (
        <span className="crew-mark">
          set by hand{" "}
          <button type="button" className="linkbtn" onClick={() => apply(setContractor(quote, option.id, l.id, option.crew!, pricing))}>
            back to {option.crew}
          </button>
        </span>
      );
    if (st === "cannot") return <span className="crew-mark warn">no {option.crew} rate</span>;
    return null;
  };

  const sandFlagOf = (l: EditorLine) => (option ? sandFlag(l, option.lines) : null);

  /** A Rate Card line someone without a row for the work can take, by a copy of its row (2026-11-28). */
  const canCopy = (l: EditorLine) => l.sourceKind === "rate" && Boolean(l.sourceId) && entryFor(l, catalogue)?.kind === "rate";
  /**
   * Titan Team people for "Someone else" (Albert, 2026-11-28: "only ACTIVE people… consider if they're a subcontractor,
   * disposal"): active, a role that fits the work (a crew is labour), and not already among `names`.
   */
  const othersFor = (names: (string | null | undefined)[], labourType: string | null = null) =>
    people.filter((p) => fitsWork(p, labourType) && !names.some((n) => sameCrew(n, p.name)));
  /** Who a typed line can go to (2026-12-06): active Titan Team people for the work; none on a material, which comes from us. */
  const typedCrew = (section: string) => (section === "Materials" ? [] : people.filter((p) => fitsWork(p, section)).map((p) => p.name));

  const row = (l: EditorLine) => {
    if (!option) return null;
    const total = lineTotal(l);
    const cost = lineCost(l);
    const flags = lineFlags(l);
    const entry = entryFor(l, catalogue);
    const contractors = entry && entry.kind === "rate" ? entry.contractors : [];
    const mat = materialChoices(l, pricing);
    const split = mat.current ? materialSplit(l, pricing, levelOf(option)) : null;
    // A typed line's Labor and Material (Albert, 2026-12-06: "simpler… just the labor and material lines filled").
    const typed = isTypedPriced(l) ? typedSplit(l) : null;
    const setTyped = (patch: Parameters<typeof setTypedFigures>[1]) => upd(setTypedFigures(l, patch));
    const setMat = (patch: { price?: number | null; cost?: number | null; methodPrice?: number | null; methodCost?: number | null }) => apply(setMaterialFigures(quote, option.id, l.id, patch, pricing));
    const overridden = l.unitPrice !== null || l.costOverride !== null;
    const margin = total && total > 0 && cost !== null ? ((total - cost) / total) * 100 : null;
    const upd = (patch: Partial<EditorLine>) => apply(updateLine(quote, option.id, l.id, patch));
    const methods = methodChoices(l, families ?? [], pricing, l.section ?? "Install");
    // Linked materials (2026-11-30): a square-foot material picks its install; an install shows what follows it and,
    // for hardwood T&G, whether the plank-width rule set its glue or the method was picked by hand.
    const targets = !customer && sectionOf(l) === "Materials" && l.uom === "sqft" ? linkTargets(option, l, facts) : [];
    const linkedTo = sectionOf(l) === "Materials" ? installOf(option, l) : null;
    const linkFlag = l.link && sectionOf(l) === "Materials" ? linkProblems(option, facts).find((p) => p.lineId === l.id) : undefined;
    const followers = isLinkableInstall(l) ? materialsOf(option, l) : [];
    const chip = !customer ? glueChip(option, l, facts) : null;
    // The line sheet on a phone reads as a settings list (Albert, 2026-11-29, option A; vault
    // `05_decisions/2026-11-29-quote-phone-line-sheet-settings-list`): grouped rows, label left, a small box right.
    // The phone-only cells below (ph-grp, ph-mrow, ph-tail) are hidden on a computer, like ph-head and ph-foot.
    // Materials come from us (Albert, 2026-12-01: "materials should just show… Titan Flooring. There's no other… not show
    // the material supplier"): no supplier on a material line, so its contractor cell stays empty.
    const supplied = sectionOf(l) === "Materials";
    const typedPeople = l.sourceKind === "manual" && !supplied && isTypedPriced(l) ? typedCrew(l.section ?? "") : [];
    const hasCrew = !supplied && (contractors.length > 0 || canCopy(l) || Boolean(l.contractor) || typedPeople.length > 0);
    const hasWork = methods.length > 1 || mat.choices.length > 0 || (!customer && hasCrew);
    return (
      <tr key={l.id} className={[l.include ? "" : "off", lineOpen === l.id ? "ph-open" : ""].filter(Boolean).join(" ") || undefined}>
        <td className="idx">{numberOf.get(l.id) ?? ""}</td>
        {/* On a phone (2026-11-29) the line is one short row; a tap opens every box below in a sheet. Hidden on a computer. */}
        <td className="ph-sum">
          <button type="button" className="ph-row" onClick={() => setLineOpen(l.id)} aria-label={`Edit ${l.description || "this line"}`}>
            <span className="ph-row-t">
              <b>{l.description || <span className="faint">Untitled line</span>}</b>
              <span>{lineMeta(l, total, customer)}</span>
            </span>
            <span className="ph-row-a">{l.include ? money(total) : <span className="note">optional</span>}</span>
            <span className="ph-row-c" aria-hidden>›</span>
          </button>
        </td>
        <td className="ph-head">
          <span className="ph-head-t">
            <small>{sectionOf(l)}</small>
            {l.sourceKind === "manual" ? (
              <span className="ph-name">
                <TextCell value={l.description} label="Description" placeholder="Describe the work" className="cell-in ph-name-in" onCommit={(v) => upd({ description: v })} />
                <span aria-hidden>✎</span>
              </span>
            ) : (
              <b>{l.description || "Line"}</b>
            )}
          </span>
          <button type="button" className="psheet-x" aria-label="Close" onClick={() => setLineOpen(null)}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </td>
        {hasWork && <td className="ph-grp g-work">Work</td>}
        <td className="item">
          {l.sourceKind === "manual" ? (
            <TextCell value={l.description} label="Description" placeholder="Describe the work" onCommit={(v) => upd({ description: v })} />
          ) : (
            <div className="desc" title={l.sourceKind === "rate" && l.labourType ? `${l.labourType} | ${l.spec ?? ""}` : undefined}>
              {l.description}
              {/* The flooring's details behind an (i) (Albert, 2026-12-19). */}
              {!customer && l.sourceKind === "product" && l.sourceId && <ProductInfo recordId={l.sourceId} name={l.description || "this flooring"} />}
            </div>
          )}
          {/* The method, in place (2026-11-06): same quantity and crew; the glue stays when it fits. */}
          {methods.length > 1 && (
            <label className="mat mat-m">
              Method
              <select className="cell-in" value={methods.find((m) => m.on)?.choiceId ?? ""} onChange={(e) => apply(updateLine(quote, option.id, l.id, switchMethod(l, e.target.value, families ?? [], pricing, l.section ?? "Install", levelOf(option))))}>
                {methods.map((m) => (
                  <option key={m.choiceId} value={m.choiceId}>{m.label}</option>
                ))}
              </select>
            </label>
          )}
          {mat.choices.length > 0 && (
            <label className="mat mat-g">
              {glueWord(mat.base?.group)}
              <select className={`cell-in${mat.missing ? " missing" : ""}`} value={mat.current?.id ?? ""} onChange={(e) => e.target.value && apply(setMaterial(quote, option.id, l.id, e.target.value, pricing))}>
                {mat.missing && <option value="">Pick the {glueWord(mat.base?.group).toLowerCase()}…</option>}
                {mat.choices.map((m) => (
                  <option key={m.id} value={m.id}>
                    {materialWords(m)} · {money(m.price)}/{l.uom ?? "unit"}
                    {!customer ? ` · cost ${money(m.cost)}` : ""}
                  </option>
                ))}
              </select>
              {/* Never a default (2026-11-06): the line is the labour alone until a glue is picked, and it can't be sent. */}
              {mat.missing && <span className="sand-flag" role="status">Pick the {glueWord(mat.base?.group).toLowerCase()}: this line is labour only and can&apos;t be sent yet</span>}
            </label>
          )}
          {/* The plank-width rule on a hardwood T&G install (2026-11-30): set by the rule, or picked by hand and locked. */}
          {chip && (
            <span className={`chip glue-chip ${chip.tone}`} title={chip.title}>
              {chip.text}
            </span>
          )}
          {/* Reset (Albert, 2026-11-30: "What about 'reseting it'"): a hand-picked method goes back to the plank-width rule. */}
          {chip?.tone === "hand" && (
            <button type="button" className="linkbtn glue-reset" title="Back to Nail down; a plank 7 in or wider gets glue assist again by itself" onClick={() => apply(resetMethod(quote, option.id, l.id, catalogue))}>
              Reset to the width rule
            </button>
          )}
          {!customer && followers.length > 0 && (
            <div className="link-note faint">
              Square feet flow to {followers.map((m) => m.description.split(" (")[0] || "a material").join(", ")}
            </div>
          )}
          {/* Which install a material goes with (Albert, 2026-11-30): its square feet follow it; one that doesn't fit is greyed out. */}
          {targets.length > 0 && (
            <label className="mat mat-link">
              Install
              <select
                className={`cell-in${linkFlag ? " missing" : ""}`}
                value={linkedTo?.id ?? ""}
                onChange={(e) => {
                  const r = linkMaterial(quote, option.id, l.id, e.target.value || null, facts);
                  if (r.refused) return setLinkNote({ text: r.refused, tone: "bad" });
                  apply(r.quote);
                }}
              >
                <option value="">Not linked</option>
                {targets.map((t) => (
                  <option key={t.line.id} value={t.line.id} disabled={!t.ok}>
                    {t.name}
                    {t.line.qty !== null ? ` · ${fmtQty(t.line.qty)} sf` : ""}
                    {t.ok ? "" : " · doesn't fit"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!customer && linkFlag && (
            <div className="sand-flag" role="status">
              ⚠ {linkFlag.why}
            </div>
          )}
          <div className="subins">
            <span className="ph-pair">
              <span className="ph-lbl" aria-hidden>Area / room</span>
              <TextCell value={l.area} label="Area or room" placeholder="Area / room" className="cell-in mini" onCommit={(v) => upd({ area: v })} />
            </span>
            <span className="ph-pair">
              <span className="ph-lbl" aria-hidden>Note to client</span>
              <TextCell value={l.clientNote} label="Note to client" placeholder="Note to client" className="cell-in mini" onCommit={(v) => upd({ clientNote: v })} />
            </span>
            <span className="rowbtns">
              {overridden && l.hasSource && (
                <button className="iconbtn" title="Back to the card rate and cost" aria-label="Back to the card rate and cost" onClick={() => apply(revertLine(quote, option.id, l.id))}>↺</button>
              )}
              <button className="iconbtn danger" title="Remove line" aria-label="Remove line" onClick={() => apply(removeLine(quote, option.id, l.id))}>✕</button>
            </span>
          </div>
          {/* The line's installer note (2026-12-10, Special Instructions): staff only, never in the customer's copy. */}
          {!customer && (
            <div className="cost-src inst-note">
              <span className="faint">Installer note · staff only</span>
              <TextCell value={l.installerNote ?? ""} label="Note for the installer (staff only)" placeholder="What the installer needs to know about this line" className="cell-in mini" onCommit={(v) => upd(v.trim() ? { installerNote: v.trim().slice(0, 1000) } : { installerNote: undefined })} />
            </div>
          )}
          {/* A typed line's note / source for its cost (2026-12-06): staff only, never in the customer's copy. */}
          {!customer && l.sourceKind === "manual" && isTypedPriced(l) && (
            <div className="cost-src">
              <span className="faint">Cost source · internal</span>
              <TextCell value={l.costSource ?? ""} label="Note or source of the cost (internal)" placeholder="Where the cost came from" className="cell-in mini" onCommit={(v) => upd(v.trim() ? { costSource: v.trim().slice(0, 1000) } : { costSource: undefined })} />
            </div>
          )}
          {!customer && flags.length > 0 && (
            <div className="flags">
              {flags.map((f) => (
                <span key={f} className={`flag ${f}`}>
                  <span className="phs-no">{f}</span>
                  <span className="phs-x">{FLAG_WORDS[f]}</span>
                </span>
              ))}
            </div>
          )}
          {/* Sand steps → painted risers and stringers only (2026-11-06): the disclaimer, and a flag on a clash. */}
          {sectionOf(l) === "Stairs" && sandRole({ id: l.sourceId, name: l.description, category: l.stairCategory }) === "sand" && <div className="sand-note">{SAND_DISCLAIMER}</div>}
          {sectionOf(l) === "Stairs" && sandFlagOf(l) && (
            <div className="sand-flag" role="status">
              ⚠ {sandFlagOf(l)}
            </div>
          )}
        </td>
        {!customer && (
          <td data-label="Contractor" className={hasCrew ? undefined : "phs-none"}>
            {!supplied && (
              <>
            {typedPeople.length > 0 ? (
              <select className="cell-in" aria-label="Contractor" value={l.contractor ?? ""} onChange={(e) => upd({ contractor: e.target.value || null })}>
                <option value="">None (Titan)</option>
                {typedPeople.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
                {l.contractor && !typedPeople.includes(l.contractor) && <option value={l.contractor}>{l.contractor}</option>}
              </select>
            ) : contractors.length > 1 || canCopy(l) ? (
              <select
                className="cell-in"
                aria-label="Contractor"
                value={l.contractor ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === NEW_PERSON) return setNewFor({ kind: "line", lineId: l.id, label: l.description || "this line" });
                  if (v.startsWith(PERSON)) return apply(setNewContractor(quote, option.id, l.id, v.slice(PERSON.length), pricing));
                  apply(setContractor(quote, option.id, l.id, v, pricing));
                }}
              >
                {contractors.map((c, i) => (
                  <option key={c.name} value={c.name}>
                    {c.name} · {money(c.cost)}{i === 0 ? " ★" : ""}
                  </option>
                ))}
                {l.contractor && !contractors.some((c) => c.name === l.contractor) && (
                  <option value={l.contractor}>{l.newContractor ? `${l.contractor} · new, made on save` : l.contractor}</option>
                )}
                {canCopy(l) && othersFor(contractors.map((c) => c.name).concat(l.contractor ?? []), l.labourType).length > 0 && (
                  <optgroup label="Someone else (copies this rate)">
                    {othersFor(contractors.map((c) => c.name).concat(l.contractor ?? []), l.labourType).map((p) => (
                      <option key={p.name} value={`${PERSON}${p.name}`}>{p.name}</option>
                    ))}
                  </optgroup>
                )}
                {canCopy(l) && <option value={NEW_PERSON}>+ New contractor…</option>}
              </select>
            ) : (
              <span className="muted">{l.contractor ?? "-"}</span>
            )}
            {crewMark(l)}
              </>
            )}
          </td>
        )}
        <td className="ph-grp g-amt">Amount</td>
        <td className="r" data-label="Quantity">
          <div className="qty">
            <NumCell value={l.qty} label="Quantity" placeholder="0" onCommit={(v) => upd({ qty: v })} />
            {l.sourceKind === "manual" ? (
              <select className="cell-in uom" aria-label="Unit" value={l.uom ?? ""} onChange={(e) => upd({ uom: e.target.value || null })}>
                <option value="">unit</option>
                {UOMS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            ) : (
              <span className="faint uomtxt">{l.uom ?? ""}</span>
            )}
          </div>
          {showsWaste(l) && (
            <div className="wastein">
              <span className="faint phs-no">+</span>
              <span className="phs-x wst-l">Waste</span>
              <NumCell value={l.waste === null ? null : Math.round(l.waste * 1000) / 10} label="Waste percent" placeholder="0" onCommit={(v) => upd({ waste: v === null ? null : v / 100 })} />
              <span className="faint">%<span className="phs-no"> waste</span></span>
            </div>
          )}
          {/* The material's math, worked out, never typed (2026-11-06): what is typed + the waste = what is ordered. */}
          {showsWaste(l) &&
            (() => {
              const m = wasteMath(l);
              const u = l.uom ?? "";
              return m ? (
                <div className="wastemath" aria-label="Quantity with waste">
                  {fmtQty(m.typed)} {u} + {fmtQty(m.pct)}% = <b>{fmtQty(m.actual)} {u}</b>
                  {(() => {
                    // Whole boxes, always (Albert, 2026-12-01): the quantity is rounded for you, so this only says what it orders,
                    // with the sf per box as a tiny box to correct a wrong catalogue figure ("a tiny, tiny little edit").
                    if (l.sourceKind !== "product" && !l.boxSf) return null;
                    const catalogueBox = l.sourceKind === "product" && l.sourceId ? (boxSf[l.sourceId] ?? null) : null;
                    const box = boxOf(l, boxSf);
                    const fb = box ? fullBoxes(l, box) : null;
                    const boxIn = (
                      <input
                        key={`${l.id}-${l.boxSf ?? ""}`}
                        className={`cell-in num boxsf${l.boxSf ? " typed" : ""}`}
                        inputMode="decimal"
                        aria-label="Square feet per box"
                        title={l.boxSf ? `Typed for this line${catalogueBox ? `; the catalogue says ${fmtQty(catalogueBox)}` : ""}. Clear it to use the catalogue's.` : "From the catalogue. Type the right figure if it is wrong"}
                        placeholder={catalogueBox ? fmtQty(catalogueBox) : "sf"}
                        defaultValue={l.boxSf ? String(l.boxSf) : ""}
                        onBlur={(e) => {
                          const v = parseNum(e.target.value);
                          const next = v !== null && v > 0 ? v : undefined;
                          if (next !== l.boxSf) upd({ boxSf: next });
                        }}
                        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                      />
                    );
                    return (
                      <div className="boxmath">
                        {fb ? (
                          <>
                            {/* One box more or less (Albert, 2026-12-11): moves this flooring's square feet only. */}
                            {!readOnly && (() => {
                              const less = stepBoxes(l, box, -1);
                              const more = stepBoxes(l, box, 1);
                              return (
                                <span className="boxstep">
                                  <button type="button" className="boxstep-b" aria-label="One box less" title="One box less" disabled={less === null} onClick={() => less !== null && apply(keepQty(updateLine(quote, option.id, l.id, { qty: less })))}>
                                    −
                                  </button>
                                  <button type="button" className="boxstep-b" aria-label="One box more" title="One box more" disabled={more === null} onClick={() => more !== null && apply(keepQty(updateLine(quote, option.id, l.id, { qty: more })))}>
                                    +
                                  </button>
                                </span>
                              );
                            })()}
                            {fmtQty(fb.boxes)} box{fb.boxes === 1 ? "" : "es"} of {boxIn} sf
                          </>
                        ) : (
                          <>sf per box {boxIn}</>
                        )}
                      </div>
                    );
                  })()}
                  {/* Flooring choices (2026-11-26): offer the customer other floorings on the same work. */}
                  {/* A second set on another install (2026-11-30): offered on a linked flooring of an option that has choices. Any
                      square-foot material, a Rate Card material row as well as a catalogue product (same day: "The other flooring
                      options dont have offer other options"). */}
                  {!customer && sectionOf(l) === "Materials" && l.uom === "sqft" && !l.choiceLine && (!option.choiceGroup || (l.link && !startProblem(quote, option.id, l.id))) && (
                    <button
                      type="button"
                      className="linkbtn ed-offer"
                      onClick={() => {
                        apply(startChoices(quote, option.id, l.id));
                        setPicking({ label: "Materials", section: "Materials", choice: true, slot: slotOf(l) });
                      }}
                    >
                      {option.choiceGroup ? "Offer floorings for this install too" : "Offer other floorings"}
                    </button>
                  )}
                </div>
              ) : null;
            })()}
        </td>
        <td className="ph-grp g-price">Price per {l.uom || "unit"}</td>
        {/* Unit cost in its own column again (Albert, 2026-11-01: "Can unit cost and price be on different row"). Staff only. */}
        {!customer && (
          <td className="r" data-label="Unit cost" data-ph-label="Cost">
            {split ? (
              // Method and glue each adjustable, the unit worked out (Albert, 2026-11-06: "have the method and glue be
              // 'adjustable' and the total is calculated"). The unit is the line's own figure, so the sum always agrees.
              <MatSum word={glueWord(mat.current?.group)} unit={split.unitCost} uom={l.uom}
                method={<NumCell value={split.methodCost} label="Method unit cost" placeholder={rate(split.labourCost)} onCommit={(v) => setMat({ methodCost: v })} />}
                glue={<NumCell value={split.cost} label="Glue unit cost" placeholder={rate(split.cardCost)} onCommit={(v) => setMat({ cost: v })} />}
              />
            ) : typed ? (
              <TypedPair
                labour={<NumCell value={typed.labourCost} label="Labor unit cost" placeholder="labor" onCommit={(v) => setTyped({ labourCost: v })} />}
                material={<NumCell value={typed.materialCost} label="Material unit cost" placeholder="material" onCommit={(v) => setTyped({ materialCost: v })} />}
              />
            ) : (
              <>
                <NumCell value={l.costOverride} label="Unit cost" placeholder={l.unitCostSnap !== null ? rate(l.unitCostSnap) : "cost"} onCommit={(v) => upd({ costOverride: v })} />
                {l.unitCostSnap !== null && l.costOverride !== null && <span className="sub">card {money(l.unitCostSnap)}</span>}
              </>
            )}
          </td>
        )}
        <td className="r" data-label="Unit price" data-ph-label="Price">
          {split ? (
            <MatSum word={glueWord(mat.current?.group)} unit={split.unitPrice} uom={l.uom}
              method={<NumCell value={split.methodPrice} label="Method unit price" placeholder={rate(split.labourPrice)} onCommit={(v) => setMat({ methodPrice: v })} />}
              glue={<NumCell value={split.price} label="Glue unit price" placeholder={rate(split.cardPrice)} onCommit={(v) => setMat({ price: v })} />}
            />
          ) : typed ? (
            <TypedPair
              labour={<NumCell value={typed.labourPrice} label="Labor unit price" placeholder="labor" onCommit={(v) => setTyped({ labourPrice: v })} />}
              material={<NumCell value={typed.materialPrice} label="Material unit price" placeholder="material" onCommit={(v) => setTyped({ materialPrice: v })} />}
            />
          ) : (
            <>
              <NumCell value={l.unitPrice} label="Unit price" placeholder={l.unitPriceSnap !== null ? rate(l.unitPriceSnap) : "price"} onCommit={(v) => upd({ unitPrice: v })} />
              {/* The card figure is the box's placeholder, so it is only spelled out once typed over or marked up (2026-11-01). */}
              {!customer && l.unitPriceSnap !== null && (l.unitPrice !== null || (levelOf(option) === "Premium" && levelApplies(l))) && (
                <span className="sub">
                  {levelOf(option) === "Premium" && levelApplies(l) ? `card +${Math.round(PREMIUM_MARKUP * 100)}%` : "card"} {money(l.unitPriceSnap)}
                </span>
              )}
            </>
          )}
        </td>
        {!customer && margin !== null && (
          <td className="ph-mrow" data-label="Margin">
            <span className={`chip ${margin < MIN_MARGIN_PCT ? "warn" : "good"}`}>{pct(margin, 1)}</span>
          </td>
        )}
        <td className="ph-grp g-cust">For the customer</td>
        <td className="r amt" data-label="Line total">
          {l.include ? money(total) : <span className="note">optional</span>}
          {!customer && margin !== null && <span className="sub mg">{pct(margin, 0)} margin</span>}
          <label className="inc" title="Untick to show this line as an optional extra, outside the total.">
            <input type="checkbox" checked={l.include} onChange={(e) => upd({ include: e.target.checked })} />
            <span className="phs-no"> in total</span>
            <span className="phs-x">Counts in the total</span>
          </label>
          {sectionOf(l) === "Materials" && (
            <label className="inc" title="A material's own HST: the quote's Charge HST switch never changes it.">
              <input type="checkbox" checked={!l.noHst} onChange={(e) => upd({ noHst: !e.target.checked })} />
              <span className="phs-no"> HST</span>
              <span className="phs-x">Charge HST</span>
            </label>
          )}
          {!customer && (
            <button
              type="button"
              className={`chip bought${l.bought === "Outside" ? "" : " auto"}`}
              title="Where this line comes from (2026-12-06). Stock (automatic) = on the job's Lightspeed sale. Outside = bought outside Lightspeed: once the job is won it gets a Materials (External) line in Notion Project Costs. Click to switch."
              onClick={() => upd({ bought: nextBought(l.bought) })}
            >
              {l.bought === "Outside" ? "Outside" : `${autoBought()} (auto)`}
            </button>
          )}
        </td>
        {/* The sheet's last rows on a phone: "Back to card rate" and "Remove line", which asks first. */}
        <td className="ph-tail">
          <span className="ph-foot-x">
            {overridden && l.hasSource && (
              <button type="button" className="linkbtn" onClick={() => apply(revertLine(quote, option.id, l.id))}>
                Back to card rate
              </button>
            )}
            {removing === l.id ? (
              <span className="ph-rm-ask" role="alert">
                Remove this line?
                <button
                  type="button"
                  className="linkbtn danger"
                  onClick={() => {
                    setRemoving(null);
                    setLineOpen(null);
                    apply(removeLine(quote, option.id, l.id));
                  }}
                >
                  Remove
                </button>
                <button type="button" className="linkbtn" onClick={() => setRemoving(null)}>
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" className="linkbtn danger ph-rm" onClick={() => setRemoving(l.id)}>
                Remove line
              </button>
            )}
          </span>
        </td>
        {/* The sheet's foot on a phone: the line's total and profit (staff only), Done beside them. */}
        <td className="ph-foot">
          <span className="ph-foot-t">
            <span className="k">Line total</span>
            <b>{l.include ? money(total) : "optional"}</b>
            {!customer && total !== null && cost !== null && <span className="ph-foot-p">{money(total - cost)} profit</span>}
          </span>
          <button type="button" className="btn primary" onClick={() => setLineOpen(null)}>Done</button>
        </td>
      </tr>
    );
  };

  /** The tabs of one scope row by space (Part, else scope), in the order each space first appears (2026-11-29). */
  const spaceGroups = <O extends (typeof quote.options)[number]>(list: O[]) => {
    const out: { space: string; options: O[] }[] = [];
    for (const o of list) {
      const space = partKey(o);
      const hit = out.find((x) => x.space === space);
      if (hit) hit.options.push(o);
      else out.push({ space, options: [o] });
    }
    return out;
  };

  /**
   * Goes out as: Preliminary | Measured, on a Draft (2026-11-07). One switch drawn twice (Albert, 2026-11-29, "yes build
   * it"; vault `05_decisions/2026-11-29-quote-basis-in-send-card`): under the name, where it is picked before pricing, and
   * as the Send card's first row, where a forgotten pick is caught. Both call `switchBasis()`, so they never disagree.
   */
  const basisSwitch = (at: "ed" | "sq") => {
    if (!isDraft || version.change) return null;
    const what =
      at === "sq" ? (
        <span className="sub ed-basis-what">
          {measured ? "Exact prices, as a lump sum or the breakdown, with a good-until date." : "One price or a range, always a lump sum, with no good-until date."}
        </span>
      ) : null;
    if (version.prelimLocked && measured)
      return (
        <div className={`ed-basis${at === "sq" ? " sq-basis" : ""}`}>
          <span className="k">Goes out as</span>
          <span className="ed-basis-on" title="Two measured quotes have already gone out on this quote, so it stays measured">Measured</span>
          {what}
        </div>
      );
    return (
      <div className={`ed-basis${at === "sq" ? " sq-basis" : ""}`}>
        <span className="k" id={`${at}-basis-k`}>Goes out as</span>
        <span className="ed-basis-seg" role="group" aria-labelledby={`${at}-basis-k`}>
          {basesFor(version).map((b) => (
            <button key={b} type="button" className={(b === "Preliminary") !== measured ? "on" : ""} aria-pressed={(b === "Preliminary") !== measured} disabled={switchingBasis} onClick={() => switchBasis(b)}>
              {b}
            </button>
          ))}
        </span>
        {switchingBasis ? <span className="sub">Switching…</span> : what}
      </div>
    );
  };

  return (
    <div className={`page is-editor${version.change ? " is-change" : ""}${readOnly ? " is-readonly" : ""}`}>
      {sheetUp && (
        <div
          className="ph-shade"
          aria-hidden
          onClick={() => {
            setLineOpen(null);
            setAdding(false);
          }}
        />
      )}
      {/* Staff time on this version (Albert, 2026-11-28): stored for later, shown nowhere. */}
      <StaffTimer versionId={version.id} />
      {/* Editing an accepted quote (Albert, 2026-10-31: "make it a little bit more obvious"): a band that stays
          in view while scrolling, so nobody mistakes a change for an ordinary draft. */}
      {version.change && (
        <div className="change-band" role="note">
          <span className="change-band-tag">Accepted quote · Change {version.change.no}</span>
          <span className="change-band-t">
            {isDraft
              ? `You are changing ${quote.customerName ? `${quote.customerName}'s` : "the customer's"} accepted quote. When sent, it goes to them as the updated quote for their records.`
              : `This change to ${quote.customerName ? `${quote.customerName}'s` : "the customer's"} accepted quote was ${(version.status ?? "sent").toLowerCase()}.`}
          </span>
          {version.change.contractTotal !== null && changeTotal !== null && (
            <span className={`change-band-d ${changeTotal >= version.change.contractTotal ? "up" : "down"}`}>
              {changeTotal - version.change.contractTotal >= 0 ? "+" : "−"}
              {money(Math.abs(changeTotal - version.change.contractTotal))} vs contract, with HST
            </span>
          )}
        </div>
      )}
      {/* Option C (Albert, 2026-11-01): a compact header with the status and Save always at the top. */}
      <div className={`pagehead ed-head${slimHead ? " slim" : ""}`}>
        <div className="titles">
          <Link href={backHref} className="crumb">
            ← {[version.label ?? (version.version !== null ? `v${version.version}` : null), basisNow].filter(Boolean).join(" · ") || "Back"}
          </Link>
          <h1>{quote.quoteRecordId ? quote.customerName || "No customer" : "New quote"}</h1>
          {slots.description}
          {/* Pick it before it goes out (Albert, 2026-11-07): a Draft switches in place; a sent version picks the next draft's beside Save. */}
          {basisSwitch("ed")}
          {!isDraft && (
            <p className="ed-hint">
              {version.agreed || version.change
                ? `This version is ${(version.status ?? "locked").toLowerCase()}. To change what was agreed, use Make a change on the accepted version.`
                : `Sent (${(version.status ?? "locked").toLowerCase()}): saving starts the next draft, with every option carried over.`}
            </p>
          )}
          {version.change && (
            <p className="change-note">
              Change {version.change.no} to the accepted quote. Edit the work as usual; the customer gets it as an updated quote, for their records, and the payment schedule is worked out again on the new total.
              {" "}Each option the customer has stays its own option, and the customer sees each one as its own part with its own price. New work (a basement, an extra) goes on the option it belongs to, or as a new option: everything on a change goes to the customer as part of the project, for the record, with nothing to accept.
            </p>
          )}
        </div>
        {/* The customer information in the header on a computer (Albert, 2026-11-29: "Can we move this up to here"). */}
        {slots.headCustomer}
        {/* The status sits right under the buttons (Albert, 2026-11-29: "put right under the duplicate, discard and save
            button directly"); on a narrow screen this box is display: contents and the grid places both as before. */}
        <div className="ed-head-r">
        <div className={isDraft ? "actions is-draft" : "actions"}>
          {slots.actions}
          {/* On a phone Discard shows only once there is something to discard (2026-11-03). */}
          {!readOnly && <button className={`btn ed-discard${!changed && !restoredAt ? " idle" : ""}`} onClick={discard} disabled={!changed && !restoredAt}>Discard</button>}
          {/* One working quote (2026-10-30): no Save as new version. A sent version saves as the next draft;
              a change, or the agreed quote, is never copied into an ordinary version (2026-10-27): Make a change is the way. */}
          {!isDraft && !version.change && !version.agreed && (
            <span className="saveas">
              <select className="in" value={basis} onChange={(e) => setBasis(e.target.value)} aria-label="The next draft is" title="Whether the next draft is a preliminary or a measured quote" disabled={saving}>
                {basesFor(version).map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <button className="btn primary" onClick={saveAsNew} disabled={saving || !changed}>
                {saving ? "Saving…" : "Save as the next draft"}
              </button>
            </span>
          )}
          {!readOnly && !isDraft && (version.change || version.agreed) && (
            <Link href={backHref} className="btn primary">
              Back to the quote
            </Link>
          )}
          {isDraft && (
            <button className="btn primary" onClick={save} disabled={saving || auto.state === "saving" || !changed}>
              {saving ? "Saving…" : version.change ? `Save change ${version.change.no}` : "Save"}
            </button>
          )}
        </div>
        <span className={`status ${changed ? "Sent" : "Draft"}`} role="status">
          {readOnly ? (version.status ?? "Locked") : statusWords({ changed, autoOn, auto, keptAt: savedAt })}
        </span>
        </div>
      </div>
      {/* On a phone a draft's Save is the pill at the top, where the quote view has Edit, and Discard a small link beside
          it once there is something to discard (Albert, 2026-11-29). The same handlers as the buttons above. */}
      {pbSlot &&
        isDraft &&
        createPortal(
          <span className="pb-save">
            {(changed || restoredAt) && (
              <button type="button" className="pb-discard" onClick={discard}>
                Discard
              </button>
            )}
            <button type="button" className="pb-savebtn" onClick={save} disabled={saving || auto.state === "saving" || !changed}>
              {saving ? "Saving…" : version.change ? `Save ${version.change.no}` : "Save"}
            </button>
          </span>,
          pbSlot,
        )}
      {/* On a phone the Conversation button sits here, in the page, instead of on the screen's edge (2026-11-03). */}
      <div id="conv-slot" className="conv-slot" />
      {/* The send history at the top of the left column (Albert, 2026-11-20): small, scrollable, not sticky, a Pop out. */}
      {quote.quoteRecordId && (
        <div className="ph-wrap ph-hist" data-ph="send">
          <HistoryPanel quoteRecordId={quote.quoteRecordId} versionId={version.id} status={version.status} />
        </div>
      )}
      {saveError && (
        <p className="card banner bad save-error" role="alert">
          {saveError.message}
          {/* Airtable moved on under this draft: keep this device's work as the next draft, and the other becomes Superseded. */}
          {saveError.conflict && !version.change && !version.agreed && (
            <>
              {" "}
              <button type="button" className="btn" onClick={saveAsNew} disabled={saving}>
                Save mine as the next draft
              </button>
            </>
          )}
        </p>
      )}


      <div className={inJob ? "layout ed-layout full" : "layout ed-layout"}>
        <div className="stack">
          {slots.top}
          {/* Swap option (2026-10-30): the customer changed their mind on which option; sent for record like any change. */}
          {isDraft && version.change && swap && option && (
            <Ph tab="options">
            <SwapOption source={swap} quote={quote} option={option} contractTotal={version.change.contractTotal} apply={apply} preselect={swapTo} />
            </Ph>
          )}
          {/* Options on the left; adding one is a separate column on the right behind a light rule (Albert, 2026-11-01). */}
          <nav className="ed-tabs" aria-label="Options" data-ph="options">
            <div className="ed-opts">
            {/* On a phone the options are a button and a list (Albert, 2026-11-29: "For sharif, I only see one option"). */}
            {(() => {
              const heads = scopeGroups(quote.options.filter((o) => !isFollower(quote, o))).groups.flatMap((g) => g.options.map((o) => ({ ...o, pickScope: g.scope })));
              const totalOf = (x: (typeof quote.options)[number]) => optionTotals(x.lines, quote.discountRate, x.showHst ?? quote.showHst);
              const items = heads.map((o) => {
                const grp = choicesOf(quote, o);
                const cheapest = grp.reduce((a, x) => (totalOf(x).total < totalOf(a).total ? x : a), grp[0]);
                const t = totalOf(cheapest);
                return {
                  id: o.id,
                  name: `${o.name || "Untitled"}${grp.length > 1 ? ` (${choiceCount(grp)})` : ""}`,
                  total: `${grp.length > 1 ? "from " : ""}${money(t.total)}`,
                  margin: customer || t.marginPct === null ? null : pct(t.marginPct, 1),
                  part: o.part ?? null,
                  scope: o.pickScope,
                  notOffered: o.notOffered === true,
                };
              });
              const current = option ? (heads.find((o) => choicesOf(quote, o).some((x) => x.id === option.id))?.id ?? null) : null;
              return <OptionPicker items={items} currentId={inJob ? null : current} onPick={pickOption} />;
            })()}
            {scopeGroups(quote.options.filter((o) => !isFollower(quote, o))).groups.map((g, i, all) => (
              // Each scope is its own row, its label in a fixed column so wrapped tabs still line up (2026-11-01);
              // Stairs start their own row (Albert, 2026-10-31), so flooring tabs never push them off to the right.
              <div className="tab-grp" key={g.scope}>
                {all.length > 1 && <span className="tab-scope">{g.scope}</span>}
                <div className="tab-grp-t">
                {spaceGroups(g.options).map((sp) => {
                  const tabs = sp.options.map((o) => (
                  <button key={o.id} className={o.notOffered ? "tab off" : "tab"} aria-current={!inJob && option && choicesOf(quote, o).some((x) => x.id === option.id) ? "page" : undefined} onClick={() => pickOption(o.id)} title={o.notOffered ? "Not offered: never sent to the customer" : undefined}>
                    {blendKey && <BlendTick blendKey={blendKey} option={{ id: o.id, notOffered: o.notOffered === true, accepted: choicesOf(quote, o).some((x) => acceptedSet.has(x.id)), space: partKey(o) }} label={o.name || "this option"} among={blendFigures} />}
                    {choicesOf(quote, o).some((x) => acceptedSet.has(x.id)) && <span className="t-acc">✓ Accepted</span>}
                    {o.notOffered && <span className="t-off">Not offered</span>}
                    {areaOf(o.part) && <span className="t-part">{areaOf(o.part)}</span>}
                    <span className="t-name">
                      {o.name || "Untitled"}
                      {choicesOf(quote, o).length > 1 && <span className="t-choices"> · {choiceCount(choicesOf(quote, o))}</span>}
                    </span>
                    <span className="t-amt">
                      {choicesOf(quote, o).length > 1 ? "from " : ""}
                      {money(Math.min(...choicesOf(quote, o).map((x) => optionTotals(x.lines, quote.discountRate, x.showHst ?? quote.showHst).total)))}
                    </span>
                  </button>
                  ));
                  // A space's alternatives sit together (Albert, 2026-11-29: "make a slight visual grouping in the line for
                  // easier visibility"), boxed only when the row holds more than one space.
                  return spaceGroups(g.options).length > 1 ? (
                    <div className="tab-space" key={sp.space} role="group" aria-label={sp.space}>
                      <span className="tab-space-l">{sp.space}</span>
                      <div className="tab-space-t">{tabs}</div>
                    </div>
                  ) : (
                    <Fragment key={sp.space}>{tabs}</Fragment>
                  );
                })}
                </div>
              </div>
            ))}
            {/* On a phone the ways to add an option sit behind this +, in a sheet (2026-11-29). */}
            <button type="button" className="tab ph-add" aria-label="Add an option" aria-expanded={adding} onClick={() => setAdding(true)}>+</button>
            </div>
            <div className={adding ? "ed-tabs-add ph-adding" : "ed-tabs-add"} onClickCapture={(e) => (e.target as HTMLElement).closest(".tab") && setAdding(false)}>
            {jobTabs.length > 0 && (
              <div className="ed-jobtabs ed-tools" data-ph="none">
                {jobTabs.map((j) => (
                  <Link key={j.key} className="tab" href={j.href} aria-current={inJob && job?.key === j.key ? "page" : undefined}>
                    <span className="t-name">{j.label}</span>
                    {j.note && <span className="t-amt">{j.note}</span>}
                  </Link>
                ))}
              </div>
            )}
            <div className="ph-sheet-h">
              <b>Add an option</b>
              <button type="button" className="psheet-x" aria-label="Close" onClick={() => setAdding(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <button
              className="tab ed-add-blank"
              onClick={() => {
                // A new option starts with its fee (2026-11-06): delivery on a measured version.
                const added = addOption(quote);
                const next = withFees(added, catalogue, measured, newOptionIds(quote, added));
                apply(next);
                setActiveId(next.options[next.options.length - 1].id);
              }}
            >
              + Add option
            </button>
            <button
              className="tab ed-add-quick"
              aria-expanded={quick !== null}
              disabled={quick === "loading"}
              title="Build an option with the preliminary's quick form"
              onClick={() => {
                setQuickNote(null);
                if (quick !== null) return setQuick(null);
                setQuick("loading");
                startQuick(async () => {
                  const f = await quickFormAction().catch(() => null);
                  if (!f || f.choices.length === 0) {
                    setQuick(null);
                    setQuickNote("The quick form couldn't be opened. Try again in a moment.");
                  } else setQuick({ ...f, work: initialWork(f.choices) });
                });
              }}
            >
              {quick === "loading" ? "Opening…" : "+ From quick form"}
            </button>
            {!customer && (
              <button
                className="tab ed-add-past"
                aria-expanded={past}
                title="Copy options from another quote"
                onClick={() => {
                  setPastMsg(null);
                  setPast(!past);
                }}
              >
                + From old quotes
              </button>
            )}
            </div>
          </nav>
          {/* The option's money on a phone, pinned under the picker (Albert, 2026-11-29: "I really like the sticky
              financials… lets adopt that"): the quote view's strip; the full Financials open from it. */}
          {option && t && (
            <Ph tab="options" only>
              {/* The strip is always the option on screen; its sheet's Combined tab adds options up (2026-11-29). */}
              <MoneyStrip name={option.name || "Untitled"} total={money(t.total)} margin={customer || t.marginPct === null ? null : pct(t.marginPct, 1)} profit={customer ? null : money(t.profit)}>
                {blendKey ? (
                  <BlendSheet blendKey={blendKey} options={blendFigures} customer={customer} bundle={measured ? (quote.bundle ?? null) : null}>
                    <Financials schedule={schedule} lines={planLines} t={t} discountRate={quote.discountRate} showHst={hstOn} agrees={null} customer={customer} hideSchedule picks={picks} rangeOf={rangeOf} />
                  </BlendSheet>
                ) : (
                  <Financials schedule={schedule} lines={planLines} t={t} discountRate={quote.discountRate} showHst={hstOn} agrees={null} customer={customer} hideSchedule picks={picks} rangeOf={rangeOf} />
                )}
              </MoneyStrip>
            </Ph>
          )}

          {past && !customer && (
            <section className="card ed-past" aria-label="Copy options from a past quote" data-ph="options">
              <div className="card-h">
                <span>Copy options from a past quote</span>
                <button type="button" className="linkbtn right" onClick={() => setPast(false)}>Close</button>
              </div>
              <div className="card-b">
                <PastQuotes
                  exceptVersionId={version.id}
                  startVersionId={copyFrom}
                  autoCopy={copyAll}
                  onCopy={(picked) => {
                    // An exact copy (2026-11-16): no fee added, nothing re-priced.
                    const r = copyPastOptions(quote, picked, catalogue);
                    if (!apply(r.quote)) return;
                    setActiveId(r.added[0] ?? activeId);
                    setPast(false);
                    setPastMsg(pastNote(r));
                    // Opened from New quote: drop ?copy= so a reload doesn't offer the same copy again.
                    if (copyFrom) router.replace(window.location.pathname);
                  }}
                />
              </div>
            </section>
          )}
          {quick !== null && quick !== "loading" && (() => {
            const est = estimateWork(quick.choices, quick.profiles, quick.work);
            return (
              // On a phone this is a full-screen sheet with the estimate and Add pinned at the bottom (2026-11-03, globals.css).
              <section className="card ed-quick" aria-label="New option from the quick form" data-ph="options">
                <div className="card-h">
                  <button type="button" className="ed-quick-x" onClick={() => setQuick(null)} disabled={addingQuick} aria-label="Close the quick form">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                  <span className="ed-quick-t">New option from the quick form</span>
                  <span className="right">{est.lines > 0 ? `${est.name} · ${money(est.total)} before discount and HST` : "Pick the work"}</span>
                </div>
                <div className="card-b">
                  <QuickWork choices={quick.choices} profiles={quick.profiles} value={quick.work} onChange={(w) => setQuick({ ...quick, work: w })} quoteWide="hidden" />
                </div>
                  <div className="ed-quick-foot">
                    <span className="ed-quick-est" aria-live="polite">
                      <span>{est.lines > 0 ? "Estimate, before discount and HST" : "Pick the work"}</span>
                      {est.lines > 0 && <b>{money(est.total)}</b>}
                    </span>
                    {glueWait(est.needsGlue, est.needsMaterial) && <span className="sand-flag" role="status">{glueWait(est.needsGlue, est.needsMaterial)}</span>}
                    <button type="button" className="btn" onClick={() => setQuick(null)} disabled={addingQuick}>Cancel</button>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={addingQuick || est.lines === 0 || est.needsGlue.length > 0 || est.needsMaterial.length > 0}
                      onClick={() =>
                        startQuick(async () => {
                          const r = await quickOptionAction(workInput(quick.work, quick.choices), quote.options.map((o) => o.name));
                          if (!r.ok) return setQuickNote(r.message);
                          // Flooring and stairs from one tab are two options (2026-11-06); the first one added opens.
                          const built = r.options.reduce((q, o) => addBuiltOption(q, o), quote);
                          const next = withFees(built, catalogue, measured, newOptionIds(quote, built));
                          apply(next);
                          setActiveId(next.options[quote.options.length]?.id ?? next.options[next.options.length - 1].id);
                          setQuick(null);
                          setQuickNote(r.skipped.length ? `Added. Left out: ${r.skipped.join("; ")}.` : null);
                        })
                      }
                    >
                      {addingQuick ? "Adding…" : "Add this option"}
                    </button>
                  </div>
              </section>
            );
          })()}

          {inJob ? (
            <Ph tab="customer">{job?.panel}</Ph>
          ) : option && t ? (
            <>
            {/* Put on contract (2026-10-30): an option of a Part the contract covers can replace the one there. Outside the
                read-only lock, so an accepted version still offers it. */}
            {putOn && !acceptedSet.has(option.id) && putOn.parts.includes(partKey(option)) && (
              <Ph tab="options">
                <PutOnContract contractVersionId={putOn.versionId} optionId={option.id} part={partKey(option)} />
              </Ph>
            )}
            <fieldset className="ed-lock" disabled={readOnly}>
            <Ph tab="options">
              {option.notOffered && <p className="no-offer-banner" role="note"><b>Not offered.</b> This option stays on the quote but is never sent to the customer. Untick Not offered below to send it.</p>}
              {/* The material against the install (2026-11-06): outside 10-15% over, it stops a send until OK'd for these figures. */}
              {!customer &&
                (() => {
                  const sq = sqftCheck(option.lines);
                  if (!sq || sq.inBand) return null;
                  const ok = option.sqftOk === sq.key;
                  return ok ? (
                    <p className="sqft-ok" role="note">
                      Square feet OK&apos;d: {sqftWords(sq)}{" "}
                      <button type="button" className="linkbtn" onClick={() => apply(setSqftOk(quote, option.id, null))}>Undo</button>
                    </p>
                  ) : (
                    <p className="sand-flag sqft-flag" role="status">
                      ⚠ {sqftWords(sq)} It can&apos;t be sent until you check it.{" "}
                      <button type="button" className="btn small" onClick={() => apply(setSqftOk(quote, option.id, sq.key))}>OK, it&apos;s right</button>
                    </p>
                  );
                })()}
              {/* Delivery with no flooring material (2026-12-16): a warning only, the charge is staff's choice. */}
              {!customer && !version.change && optionScope(option) === "Flooring" &&
                (() => {
                  const d = deliveryNoMaterial(option.lines);
                  return d ? <p className="sand-flag sqft-flag" role="status">⚠ {deliveryNoMaterialWords(d)}</p> : null;
                })()}
              <section className={option.notOffered ? "card ed-opt no-offer-card" : "card ed-opt"}>
                {/* On a phone the option's name, description and settings fold to one row, Option details (2026-11-29). */}
                <button type="button" className="ph-fold" aria-expanded={optMore} onClick={() => setOptMore(!optMore)}>
                  <span>Option details</span>
                  <span className="ph-fold-s">{[levelOf(option), option.crew, option.recommended ? "Recommended" : null].filter(Boolean).join(" · ")}</span>
                </button>
                <div className={optMore ? "ohead" : "ohead ph-shut"}>
                  <div className="oname">
                    <TextCell className="in title" value={option.name} label="Option name" placeholder="Option name" onCommit={(v) => apply(updateOption(quote, option.id, { name: v }))} />
                  </div>
                  {/* A preliminary's stairs option goes to the customer as these words only (2026-11-07, `wordsOnly()` in
                      copy.ts), so the box says so and is drawn as a plain text box to edit by hand (Albert, same day:
                      "Can we have the wordings in a text box that we can edit manually?"). */}
                  {!measured && stairsOption && (
                    <div className="words-h">
                      <b>Customer wording</b>
                      <span>Goes to the customer word for word: on a preliminary these words and the price range are all they get for this option, no lines. Edit it freely; the Send card shows it again before it goes. Left empty, the lines go instead.</span>
                    </div>
                  )}
                  <textarea
                    key={`${option.id}:${option.description}`}
                    className={!measured && stairsOption ? "in area words" : "in area"}
                    aria-label={!measured && stairsOption ? "Customer wording" : "Option description"}
                    placeholder={!measured && stairsOption ? "The words the customer gets for these stairs." : "What the client gets with this option. This text prints on the quote."}
                    defaultValue={option.description}
                    onBlur={(e) => {
                      if (e.currentTarget.value !== option.description) apply(updateOption(quote, option.id, { description: e.currentTarget.value }));
                    }}
                  />
                  <div className="obar">
                    <label className="check-in">
                      <input type="checkbox" checked={option.recommended} onChange={(e) => apply(updateOption(quote, option.id, { recommended: e.target.checked }))} /> Recommended
                    </label>
                    {/* Flooring or stairs (2026-10-28): the customer takes up to one option of each. Auto reads the lines. */}
                    <label className="check-in" title="A customer accepts at most one option of each scope. Auto: Stairs when every priced line is a stair line.">
                      Scope{" "}
                      <select
                        className="in"
                        aria-label="Scope"
                        value={option.scope ?? ""}
                        onChange={(e) => {
                          const next = updateOption(quote, option.id, { scope: e.target.value === "Flooring" || e.target.value === "Stairs" ? e.target.value : null });
                          // Made a stairs option (2026-11-06): it gains Delivery, in Private, if it has none.
                          apply(optionScope(next.options.find((o) => o.id === option.id)!) === "Stairs" ? withFees(next, catalogue, measured, [option.id]) : next);
                        }}
                      >
                        <option value="">Auto ({optionScope({ ...option, scope: null })})</option>
                        <option value="Flooring">Flooring</option>
                        <option value="Stairs">Stairs</option>
                      </select>
                    </label>
                    {/* The area of the home (2026-12-17): options sharing an area and a scope are alternatives; the customer takes one of each.
                        An old stored Part (Main stairs…) shows as its area and is kept until the area is changed, so its scope reads the same. */}
                    <label className="check-in" title="The area this option covers. Options in the same area and scope (flooring or stairs) are alternatives: the customer takes one of each. Say exactly what it covers in the description.">
                      Area{" "}
                      <select
                        className="in"
                        aria-label="Area"
                        value={areaOf(option.part) ?? ""}
                        onChange={(e) => {
                          const area = partValue(e.target.value);
                          if (area === areaOf(option.part)) return;
                          // An old stairs Part implied Stairs: a stairs option keeps that scope when its area changes.
                          const keep = !option.scope && optionScope(option) === "Stairs" && optionScope({ ...option, part: null }) !== "Stairs" ? { scope: "Stairs" as const } : {};
                          apply(updateOption(quote, option.id, { part: area, ...keep }));
                        }}
                      >
                        <option value="">Not categorized</option>
                        {AREAS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </label>
                    {/* Kept on the quote, left off what the customer is sent (2026-10-30). */}
                    <label className="check-in" title="Kept on the quote but left off what the customer is sent. Untick to offer it again.">
                      <input type="checkbox" checked={option.notOffered === true} onChange={(e) => apply(updateOption(quote, option.id, { notOffered: e.target.checked }))} /> Not offered
                    </label>
                    {!customer && (
                      <div className="lvl" role="radiogroup" aria-label="Service level">
                        {SERVICE_LEVELS.map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            role="radio"
                            aria-checked={levelOf(option) === lv}
                            className={levelOf(option) === lv ? "on" : undefined}
                            onClick={() => {
                              if (levelOf(option) === lv) return;
                              const r = setServiceLevel(quote, option.id, lv, pricing);
                              if (!apply(r.quote)) return;
                              setLevelNote(
                                r.notRepriced.length
                                  ? `${r.notRepriced.length} line${r.notRepriced.length === 1 ? "" : "s"} kept ${r.notRepriced.length === 1 ? "its" : "their"} price: the Rate Card row is gone (${r.notRepriced.map((l) => l.description).join(", ")}).`
                                  : null,
                              );
                            }}
                          >
                            {lv}
                            {lv === "Premium" && <span className="pct">+{Math.round(PREMIUM_MARKUP * 100)}%</span>}
                            {lv === "Contractor" && <span className="pct">-{Math.round(CONTRACTOR_DISCOUNT * 100)}%</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    {!customer && crews.length > 0 && (
                      <label className="crew">
                        Crew
                        <select
                          className="in"
                          value={crews.find((c) => sameCrew(c.name, option.crew))?.name ?? option.crew ?? ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === NEW_PERSON) return setNewFor({ kind: "crew" });
                            const r = v.startsWith(PERSON) ? setCrew(quote, option.id, v.slice(PERSON.length), pricing, true) : setCrew(quote, option.id, v || null, pricing);
                            apply(r.quote);
                            const said = [
                              r.kept.length ? `${r.kept.length} line${r.kept.length === 1 ? " was" : "s were"} set by hand and kept (${r.kept.map((l) => l.description).join(", ")}).` : null,
                              r.cannot.length ? `${e.target.value} has no rate for ${r.cannot.map((l) => l.description).join(", ")}; ${r.cannot.length === 1 ? "it keeps its" : "they keep their"} contractor.` : null,
                            ].filter(Boolean);
                            setCrewNote(said.length ? said.join(" ") : null);
                          }}
                        >
                          <option value="">None (pick per line)</option>
                          {crews.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name} · cost {money(c.cost)} · {pct(c.marginPct, 1) || "no margin"}
                              {c.cannot ? ` · can't do ${c.cannot}` : ""}
                            </option>
                          ))}
                          {option.crew && !crews.some((c) => sameCrew(c.name, option.crew)) && <option value={option.crew}>{option.crew}</option>}
                          {othersFor(crews.map((c) => c.name).concat(option.crew ?? [])).length > 0 && (
                            <optgroup label="Someone else (copies this option's rates)">
                              {othersFor(crews.map((c) => c.name).concat(option.crew ?? [])).map((p) => (
                                <option key={p.name} value={`${PERSON}${p.name}`}>{p.name}</option>
                              ))}
                            </optgroup>
                          )}
                          <option value={NEW_PERSON}>+ New contractor…</option>
                        </select>
                      </label>
                    )}
                    <span className="spacer" />
                    <button
                      className="btn small"
                      onClick={() => {
                        const next = duplicateOption(quote, option.id);
                        apply(next);
                        setActiveId(next.options[next.options.findIndex((o) => o.id === option.id) + 1].id);
                      }}
                    >
                      Duplicate option
                    </button>
                    <button
                      className="btn small danger"
                      onClick={() => {
                        if (!window.confirm(`Delete "${option.name || "this option"}" and its ${option.lines.length} lines?`)) return;
                        const next = removeOption(quote, option.id);
                        apply(next);
                        setActiveId(firstOpenOption(next.options)?.id ?? null);
                      }}
                    >
                      Delete option
                    </button>
                  </div>
                  {newFor && !customer && (
                    <NewContractorForm
                      forWhat={newFor.kind === "crew" ? `every line of ${option.name || "this option"}` : `"${newFor.label}"`}
                      onCancel={() => setNewFor(null)}
                      onUse={(name) => {
                        if (newFor.kind === "line") apply(setNewContractor(quote, option.id, newFor.lineId, name, pricing));
                        else {
                          const r = setCrew(quote, option.id, name, pricing, true);
                          apply(r.quote);
                          setCrewNote(r.kept.length ? `${r.kept.length} line${r.kept.length === 1 ? " was" : "s were"} set by hand and kept (${r.kept.map((l) => l.description).join(", ")}).` : null);
                        }
                        setNewFor(null);
                      }}
                    />
                  )}
                  {holdNote && (
                    <p className="lvl-note warn" role="alert">
                      {holdNote}
                    </p>
                  )}
                </div>

                <div className="tbl-wrap">
                  {/* On a phone each line is a card, its cells labelled from data-label (2026-11-03, globals.css). */}
                  <table className="items edit">
                    <thead>
                      <tr>
                        <th className="idx">#</th>
                        <th>Item</th>
                        {!customer && <th>Contractor</th>}
                        <th className="r">Quantity</th>
                        {!customer && <th className="r">Unit cost</th>}
                        <th className="r">Unit price</th>
                        <th className="r">Line total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectionsShown.length === 0 && (
                        <tr>
                          <td colSpan={customer ? 5 : 7} className="empty">No lines yet. Pick a type of work below to add the first one.</td>
                        </tr>
                      )}
                      {sectionsShown.flatMap((s) => {
                        const lines = option.lines.filter((l) => secOf(l) === s);
                        const rollup = s === "Other" && hidden > 0 ? hidden : 0;
                        const sum = lines.reduce((a, l) => a + (lineTotal(l) ?? 0), 0) + rollup;
                        return [
                          <tr className={s === PRIVATE_SECTION ? "sect priv" : "sect"} key={`s-${s}`}>
                            <td colSpan={customer ? 4 : 6}>
                              {s === PRIVATE_SECTION ? <span className="priv-tag">Private</span> : s}{" "}
                              {s === PRIVATE_SECTION && !customer && !stairsOption && (
                                <span className="priv-as" title="These lines are never itemised for the customer. On the page, the PDF and the email they roll up into one row in Other with this name and their total.">
                                  Not itemised for the customer. Shown as{" "}
                                  <TextCell
                                    value={option.privateLabel ?? ""}
                                    placeholder={DEFAULT_PRIVATE_LABEL}
                                    label="Private section, shown to the customer as"
                                    className="cell-in mini"
                                    onCommit={(v) => apply(updateOption(quote, option.id, { privateLabel: v.trim() || null }))}
                                  />
                                </span>
                              )}
                            </td>
                            <td className="r">{customer && stairsOption ? "" : money(sum)}</td>
                          </tr>,
                          // Look B (Albert, 2026-11-06): the Private section says plainly whether the customer sees it, and how.
                          // Flooring: one line, its name and total, on a breakdown. Stairs: never, its money inside the stairs price.
                          ...(s === PRIVATE_SECTION && !customer
                            ? [
                                <tr className="priv-ban-row" key="priv-ban">
                                  <td colSpan={7}>
                                    {stairsOption ? (
                                      // Stairs (2026-11-07: "Ensure it is explicit always never shows"): every way it can be sent, said outright.
                                      <div className="priv-ban never" role="note">
                                        <span className="priv-never-k">Never shown to the customer</span>
                                        Not on a breakdown, not on a lump sum, not on the PDF or the email. Its {money(sum)} is inside the stairs price.
                                      </div>
                                    ) : (
                                      // Look D (Albert, 2026-11-07): one line and a Breakdown / Lump sum switch that starts on the way the
                                      // last version went; tap to see the other. A preliminary is always a lump sum: Breakdown is off.
                                      <div className={`priv-ban ${privShown ? "show" : "lumpway"}`} role="note">
                                        <span className="priv-seg" role="group" aria-label="What the customer sees, sent as">
                                          <button type="button" className={privShown ? "on" : ""} aria-pressed={privShown} disabled={!measured} title={measured ? "Sent as a breakdown" : "A preliminary always goes as a lump sum"} onClick={() => setPrivWay("breakdown")}>
                                            Breakdown
                                          </button>
                                          <button type="button" className={privShown ? "" : "on"} aria-pressed={!privShown} onClick={() => setPrivWay("lump")}>
                                            Lump sum
                                          </button>
                                        </span>
                                        {privShown ? (
                                          <>
                                            The customer sees one line:{" "}
                                            <span className="priv-prev">
                                              {option.privateLabel ?? DEFAULT_PRIVATE_LABEL} <b>{money(sum)}</b>
                                            </span>
                                          </>
                                        ) : (
                                          <>Not shown. Its {money(sum)} is inside the one price.{measured ? "" : " A preliminary is always a lump sum."}</>
                                        )}
                                        <span className="priv-foot">Never listed line by line, no quantities or line prices, either way.</span>
                                      </div>
                                    )}
                                  </td>
                                </tr>,
                              ]
                            : []),
                          // A stairs option: every category, empty or not, its add on its
                          // heading, so a picked item lands right there (2026-11-04). Private's add sits right under its header.
                          ...(stairsOption && s === "Stairs"
                            ? [
                                // No + Build a staircase (Albert, 2026-11-06: "You can take away the 'build staircase' option"):
                                // stairs are added from each category's heading.
                                ...stairSections(lines, stairCats).flatMap((g) => [
                                  <tr className="subsect with-add" key={`g-${g.group ?? "other"}`}>
                                    <td colSpan={customer ? 5 : 7}>
                                      <span className="subsect-in">
                                        <span>{stairGroupLabel(g.group)}</span>
                                        <button
                                          className="addrow"
                                          onClick={() =>
                                            g.group === null
                                              ? setTyping({ section: "Stairs", description: "" })
                                              : setPicking({ label: stairGroupLabel(g.group), section: "Stairs", category: g.group })
                                          }
                                        >
                                          + Add {g.group === null ? "a typed line" : `to ${stairGroupLabel(g.group).toLowerCase()}`}
                                        </button>
                                      </span>
                                    </td>
                                  </tr>,
                                  ...g.lines.map(row),
                                ]),
                              ]
                            : []),
                          // Stairs grouped by the Stair Item's Category (2026-10-28), a small heading over each group.
                          ...(stairsOption && s === "Stairs"
                            ? []
                            : s === "Stairs"
                            ? stairGroups(lines).flatMap((g) => [
                                ...(g.heading
                                  ? [
                                      <tr className="subsect" key={`g-${g.group ?? "other"}`}>
                                        <td colSpan={customer ? 5 : 7}>{stairGroupLabel(g.group)}</td>
                                      </tr>,
                                    ]
                                  : []),
                                ...g.lines.map(row),
                              ])
                            : lines.flatMap((l) =>
                                // The flooring choices sit in Materials, right under the flooring line (Albert, 2026-11-26).
                                l.choiceLine && option.choiceGroup && !customer
                                  ? [
                                      row(l),
                                      <tr className="choice-row" key={`choices-${l.id}`}>
                                        <td />
                                        <td colSpan={6}>
                                          <ChoiceList
                                            editing={option.id}
                                            onEdit={(id) => openFlooring(id, slotOf(l))}
                          options={choicesOf(quote, option)}
                          discountRate={quote.discountRate}
                          hstOf={(o) => o.showHst ?? quote.showHst}
                          boxSf={boxSf}
                          onOrder={(slot, keys) => {
                            // Drag to order (2026-12-01): the top one is shown first; what is being edited stays open.
                            const g = option.choiceGroup!;
                            apply(keepQty(slotsOf(choicesOf(quote, option)).length > 1 ? orderAlternatives(quote, g, slot, keys) : orderOptions(quote, g, keys)));
                          }}
                          onRemove={(id) => {
                            const next = removeChoice(quote, id);
                            apply(keepQty(next));
                            if (id === option.id) setActiveId(choicesOf(quote, option).find((x) => x.id !== id)?.id ?? null);
                          }}
                          onRemoveAlt={(slot, key) => {
                            const next = removeAlternative(quote, option.choiceGroup!, slot, key);
                            apply(keepQty(next));
                            if (!next.options.some((x) => x.id === option.id)) setActiveId(next.options.find((x) => x.choiceGroup === option.choiceGroup)?.id ?? null);
                          }}
                          onAdd={(slot) => setPicking({ label: "Materials", section: "Materials", choice: true, slot })}
                          addWhy={(slot) => addProblem(quote, choicesOf(quote, option)[0].id, slot)}
                          slot={slotOf(l)}
                          combos={lines.filter((x) => x.choiceLine).at(-1)?.id === l.id}
                        />
                                        </td>
                                      </tr>,
                                    ]
                                  : [row(l)],
                              )),
                          ...(rollup > 0
                            ? [
                                <tr key="private-rollup" className="rollup">
                                  <td className="idx">{numberOf.size + 1}</td>
                                  <td>{option.privateLabel ?? DEFAULT_PRIVATE_LABEL}</td>
                                  <td className="r">-</td>
                                  <td className="r">-</td>
                                  <td className="r"><b>{money(rollup)}</b></td>
                                </tr>,
                              ]
                            : []),
                          // "+ Add to …" closes each section (Option C, 2026-11-01). It follows the option's scope (2026-10-30):
                          // a stairs option adds only to Stairs and Private (stair items or typed), a flooring option never to Stairs.
                          // A stairs option's adds are at the top of its sections (above), so none closes them.
                          ...((!stairsOption && s !== "Stairs") || (stairsOption && s === PRIVATE_SECTION)
                            ? [
                                <tr className="sect-add" key={`a-${s}`}>
                                  <td />
                                  <td colSpan={customer ? 4 : 6}>
                                    <button className="addrow" onClick={() => setPicking({ label: s, section: s })}>
                                      + Add to {s === PRIVATE_SECTION ? "Private" : s.toLowerCase()}
                                    </button>
                                  </td>
                                </tr>,
                              ]
                            : []),
                        ];
                      })}
                    </tbody>
                  </table>
                </div>
                {/* A flooring option adds everything but Stairs here. A stairs option has no bar: every category is its own
                    heading with its add (2026-11-04), so nothing would be added far from where it shows. */}
                {!stairsOption && (
                  <div className="addbar">
                    <span className="lbl">Add work</span>
                    {addChoices("Flooring", stairCats, WORK_SECTIONS.filter((s) => !(customer && s === PRIVATE_SECTION))).map((c) => (
                      <button key={`${c.section}:${c.category ?? c.label}`} className="chip-btn" onClick={() => setPicking(c)}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                )}
                {/* Totals at the bottom of the lines, as on an invoice (Albert, 2026-11-01: "the totals should be at the bottom for intuitiveness"). */}
                <div className="ov-foot">
                  <div className="ov-foot-in">
                  {(() => {
                    const ps = priceSummary(option.lines, quote.discountRate, hstOn);
                    return (
                      <>
                        <div className="ov-row"><span className="k">List price</span><span className="v">{money(ps.gross)}</span></div>
                        {ps.items.map((d, i) => (
                          <div className="ov-row" key={i}><span className="k">{d.label}</span><span className="v">{money(-d.amount)}</span></div>
                        ))}
                        {t.discount !== 0 && <div className="ov-row"><span className="k">Accepted price discount ({pct(quote.discountRate * 100, 1)})</span><span className="v">{money(t.discount)}</span></div>}
                      </>
                    );
                  })()}
                  <div className="ov-row"><span className="k">Subtotal</span><span className="v">{money(t.subtotal)}</span></div>
                  {/* HST in two rows, each with its tick (Albert, 2026-12-01: "HST materials is one section… and then HST on
                      labor for the others… The checkbox is on the HST"): the material lines (each keeps its own box; the tick
                      sets them all) and everything else (the option's own HST). "on $…" is what each is charged on. */}
                  {(() => {
                    const h = hstSplit(option.lines, quote.discountRate, hstOn);
                    const partly = h.materials.taxed > 0 && h.materials.taxed < h.materials.count;
                    if (customer) return <div className="ov-row"><span className="k">HST{hstOn ? " (13%)" : t.hst ? " (materials only)" : " (off)"}</span><span className="v">{money(t.hst)}</span></div>;
                    return (
                      <>
                        {h.materials.count > 0 && (
                          <div className="ov-row ov-hst">
                            <label className="k check-in">
                              <input
                                type="checkbox"
                                checked={h.materials.taxed === h.materials.count}
                                ref={(el) => {
                                  if (el) el.indeterminate = partly;
                                }}
                                disabled={readOnly}
                                onChange={() => apply(setMaterialsHst(quote, option.id, h.materials.taxed < h.materials.count))}
                              />
                              HST on materials (13%)
                              <span className="faint">
                                {partly ? `${h.materials.taxed} of ${h.materials.count} lines · ` : ""}on {money(h.materials.base)}
                              </span>
                            </label>
                            <span className="v">{money(h.materials.hst)}</span>
                          </div>
                        )}
                        <div className="ov-row ov-hst">
                          <label className="k check-in">
                            <input type="checkbox" checked={hstOn} disabled={readOnly} onChange={(e) => apply(setOptionHst(quote, option.id, e.target.checked))} />
                            HST on labour and the rest (13%)
                            <span className="faint">on {money(h.labour.base)}</span>
                          </label>
                          <span className="v">{money(h.labour.hst)}</span>
                        </div>
                        {!readOnly && (
                          <div className="ov-hst-all">
                            <HstAll
                              options={quote.options.map((o) => ({ id: o.id, name: o.name, lines: o.lines, hst: o.showHst ?? quote.showHst }))}
                              discountRate={quote.discountRate}
                              onApply={(on) => apply(setAllHst(quote, on))}
                            />
                          </div>
                        )}
                      </>
                    );
                  })()}
                  <div className="ov-total"><span>Total</span><span className="v">{money(t.total)}</span></div>
                  </div>
                </div>
                {/* Said again here: the price card is where most refused changes are typed. */}
                {holdNote && (
                  <p className="lvl-note warn" role="alert">
                    {holdNote}
                  </p>
                )}
                <PriceCard quote={quote} option={option} customer={customer} apply={apply} stairsFloor={stairsOption ? stairsFloor : null} />
              </section>

              <div>
                <section className="card">
                  <div className="card-h">Exclusions</div>
                  <div className="card-b notes">
                    {exclusions.length === 0 && <p className="faint">None yet.</p>}
                    {exclusions.map((x) => (
                      <div className="excl" key={x.id}>
                        <TextCell className="in" value={x.description} label="Exclusion" onCommit={(v) => apply(updateLine(quote, option.id, x.id, { description: v }))} />
                        <button className="iconbtn danger" aria-label="Remove exclusion" onClick={() => apply(removeLine(quote, option.id, x.id))}>✕</button>
                      </div>
                    ))}
                    <form
                      className="excl"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newExclusion.trim()) return;
                        apply(addLine(quote, option.id, exclusionLine(newExclusion.trim())));
                        setNewExclusion("");
                      }}
                    >
                      <input className="in" placeholder="e.g. Appliance removal, by others" value={newExclusion} onChange={(e) => setNewExclusion(e.target.value)} aria-label="New exclusion" />
                      <button className="btn small">Add</button>
                    </form>
                  </div>
                </section>

              </div>
            </Ph>
            </fieldset>
            </>
          ) : (
            <section className="card ed-empty" data-ph="options">
              <p className="empty">No options. Use “+ Add option” to start one.</p>
            </section>
          )}

          {/* Open from the start (Albert, 2026-11-26: "expand the option one by default"). Not on a job page. */}
          <fieldset className="ed-lock" disabled={readOnly}>
          <details className="card ed-terms" ref={termsRef} id="ed-terms" open data-ph="customer" hidden={inJob}>
            <summary className="card-h">
              {/* Its schedule, named for it (Albert, 2026-12-01: "for the customer terms… 'Payment Schedule for'"). */}
              <span>
                Payment schedule for <b>{option?.name || "this option"}</b>
              </span>
              <span className="right">{termsLine}</span>
            </summary>
            <div className="card-b form">
              {/* No customer strip (Albert, 2026-12-01: "get rid of the item that says customer name… We already have
                  information at the top"): the header's customer card has the name, address, its status and the GHL links. */}
              {/* The payment schedule (Albert, 2026-10-27): one per version, frozen when it is sent. */}
              {option && (
              <ScheduleEditor
                title="Stages"
                schedule={ownPlan}
                auto={autoPlan}
                cash={isCash([{ lines: planLines, showHst: hstOn }])}
                flags={scheduleWarnings}
                onChange={(next) => apply(setOptionSchedule(quote, option.id, next))}
                amounts={option && t ? stageAmounts(schedule, planLines, quote.discountRate, hstOn, t.total) : []}
              />
              )}
            </div>
          </details>

          {/* The combined schedule (Albert, 2026-11-26: "lets put the combined below the main area"): under the option's
              terms, a dropdown closed until opened, in a dashed card so it never reads as the option's own. */}
          {!customer && !inJob && quote.options.filter((o) => !o.notOffered).length > 1 && (
            <Ph tab="customer">
            <CombinedPlan
              options={quote.options.filter((o) => !o.notOffered).map((o) => ({ id: o.id, name: staffName(quote.options, o), recommended: o.recommended, part: o.part, scope: o.scope, lines: o.lines, showHst: o.showHst ?? quote.showHst }))}
              discountRate={quote.discountRate}
              combined={quote.combined ?? null}
              onChange={(next) => apply(setCombinedSchedule(quote, next))}
              bundle={quote.bundle ?? null}
              measured={measured}
            />
            </Ph>
          )}
          {/* The bundle discount, a card of its own (Albert, 2026-11-30: "put the combination discount as a separate card"). */}
          {!customer && !inJob && quote.options.filter((o) => !o.notOffered).length > 1 && (
            <Ph tab="customer">
            <BundleCard
              options={quote.options.filter((o) => !o.notOffered).map((o) => ({ id: o.id, name: staffName(quote.options, o), recommended: o.recommended, part: o.part, scope: o.scope, lines: o.lines, showHst: o.showHst ?? quote.showHst }))}
              discountRate={quote.discountRate}
              bundle={quote.bundle ?? null}
              measured={measured}
              onChange={(next) => apply(setBundle(quote, next))}
            />
            </Ph>
          )}
          </fieldset>



        </div>

        <aside className="ed-side" hidden={inJob}>
          {option && t && (
            <Ph tab="none">
              {blendKey ? (
                <BlendFinancials blendKey={blendKey} options={blendFigures} customer={customer} bundle={measured ? (quote.bundle ?? null) : null}>
                  <Financials schedule={schedule} lines={planLines} t={t} discountRate={quote.discountRate} showHst={hstOn} agrees={null} customer={customer} hideSchedule picks={picks} rangeOf={rangeOf} />
                </BlendFinancials>
              ) : (
                <Financials schedule={schedule} lines={planLines} t={t} discountRate={quote.discountRate} showHst={hstOn} agrees={null} customer={customer} hideSchedule picks={picks} rangeOf={rangeOf} />
              )}
            </Ph>
          )}
          {/* What the job made in the end, under what it was sold at (Albert, 2026-12-21). */}
          {slots.finalProfit}
          {slots.customer ? (
            // With the header's compact copy on a computer, the full card is the phone's Customer tab only.
            <Ph tab="customer" only={Boolean(slots.headCustomer)}>{slots.customer}</Ph>
          ) : (
          <section className="card ed-cust" data-ph="none">
            <div className="card-h">Customer and terms</div>
            <div className="card-b">
              <b className="who">{quote.customerName || <span className="faint">No customer</span>}</b>
              <span className="where">{[quote.siteAddress, quote.siteCity].filter(Boolean).join(", ") || <span className="faint">No address yet</span>}</span>
              {quote.addressStatus === "Unconfirmed" && <span className="chip warn">Address unconfirmed</span>}
              {quote.ghlContactId && (
                <a href={ghlContactUrl(quote.ghlContactId)} target="_blank" rel="noreferrer">
                  Open in GHL ↗
                </a>
              )}
              <dl>
                <div><dt>Discount</dt><dd>{quote.discountRate ? `${pct(quote.discountRate * 100, 1)}${quote.discountReason ? `, ${quote.discountReason}` : ""} (every option)` : "Per option, in its price card"}</dd></div>
                <div><dt>HST</dt><dd>{hstOn ? "Charged, 13%" : "Off (materials keep their own)"} (this option)</dd></div>
                <div><dt>Payment</dt><dd>{payLine}</dd></div>
              </dl>
              <button
                type="button"
                className="linkbtn ed-edit"
                onClick={() => {
                  const d = termsRef.current;
                  if (!d) return;
                  d.open = true;
                  d.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                Edit terms
              </button>
            </div>
          </section>
          )}
          {/* The Send card (2026-11-06), as on the quote page; off while this screen holds unsaved changes. */}
          {hasSendCard && (
            <div className="ed-send" data-ph="send">
              <EditorSend.Provider value={{ unsavedAt: changed || auto.state === "saving" ? (savedAt ?? "unknown") : null, basis: basisSwitch("sq") }}>{sendCard}</EditorSend.Provider>
            </div>
          )}
          {slots.acceptance}
          {slots.history}
        </aside>
      </div>

      {picking && option && (
        <Picker
          section={picking.section}
          category={picking.category ?? null}
          stairsOnly={picking.stairsOnly === true}
          catalogue={catalogue}
          profiles={card.profiles ?? []}
          profileLines={option.lines.filter((l) => l.sourceKind === "profile").map((l) => ({ id: l.id, sourceId: l.sourceId }))}
          optionLines={option.lines}
          families={families ?? []}
          level={levelOf(option)}
          crew={option.crew ?? null}
          onClose={() => setPicking(null)}
          customer={customer}
          onType={(description) => {
            setTyping({ section: picking.section, description });
            setPicking(null);
          }}
          onPick={(line, product) => {
            // The product's catalogue facts come with it (2026-11-30), so its fit and width are known straight away.
            const known = product ? { ...facts, [product.recordId]: { boxSf: product.boxSf ?? null, category: product.category ?? null, widthIn: product.widthIn ?? null, profile: product.profile ?? null } } : facts;
            if (product) setFacts(known);
            setPicking(null);
            if (picking.choice) {
              // Another flooring for the option (2026-11-26), in its install's set (2026-11-30), only if it fits that install.
              const slot = picking.slot ?? slotOf(option.lines.find((x) => x.choiceLine) ?? {});
              const lead = choicesOf(quote, option)[0] ?? option;
              const install = slot ? lead.lines.find((x) => x.link === slot && isLinkableInstall(x)) : undefined;
              const fit = install ? fits(install, line, known) : { ok: true, why: null };
              if (!fit.ok) return setLinkNote({ text: `Not added: ${fit.why}`, tone: "bad" });
              const why = addProblem(quote, lead.id, slot, line);
              if (why) return setLinkNote({ text: `Not added: ${why}`, tone: "bad" });
              apply(keepQty(addChoice(quote, lead.id, line, slot)), known);
              return;
            }
            // A new square-foot material goes with the option's only install when it fits it (2026-11-30).
            const added = addLine(quote, option.id, line);
            const auto = autoLink(option, line, known);
            if (auto.install) {
              const r = linkMaterial(added, option.id, line.id, auto.install.id, known);
              apply(r.refused ? added : r.quote, known);
            } else apply(added, known);
            if (auto.refused) setLinkNote({ text: `Added without linking it to the install: ${auto.refused}`, tone: "warn" });
          }}
          onPickMany={(lines, replacing) => {
            apply(addLines(quote, option.id, lines, replacing));
            setPicking(null);
          }}
        />
      )}
      {typing && option && (
        <TypedLineModal
          section={typing.section}
          description={typing.description}
          uom={typing.section === "Delivery" ? "flat" : null}
          contractors={typedCrew(typing.section)}
          contractor={option.crew ?? typedCrew(typing.section).find((n) => /^roy\b/i.test(n)) ?? null}
          costsShown={!customer}
          onCancel={() => setTyping(null)}
          onAdd={(form) => {
            const line = fillTypedLine(manualLine(typing.section), form);
            setTyping(null);
            // A typed square-foot material goes with the option's only install when it fits, as a picked one does (2026-11-30).
            const added = addLine(quote, option.id, line);
            const auto = autoLink(option, line, facts);
            if (auto.install) {
              const r = linkMaterial(added, option.id, line.id, auto.install.id, facts);
              apply(r.refused ? added : r.quote);
            } else apply(added);
          }}
        />
      )}
      {/* The quote view's tabs, on a phone (Albert, 2026-11-29: "almost the same so its intuitive"). */}
      {/* "Just letting you know" notes as popups (Albert, 2026-11-29: "All 'just letting you know' should be a popup"). */}
      <Toasts>
        {glueNotes.map((n) => (
          <Toast key={n.key} tone="info" ms={12_000} onDone={() => setGlueNotes((was) => was.filter((x) => x.key !== n.key))}>
            {n.text}
          </Toast>
        ))}
        {linkNote && (
          <Toast key={`link-${linkNote.text}`} tone={linkNote.tone} onDone={() => setLinkNote(null)}>
            {linkNote.text}
          </Toast>
        )}
        {restoredAt && restoredToast && (
          <Toast key={`restored-${restoredAt}`} tone="warn" ms={15_000} onDone={() => setRestoredToast(false)}>
            <>
              Restored your unsaved changes from {new Date(restoredAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}.{" "}
              <button className="linkbtn" onClick={discard}>Discard them</button>
            </>
          </Toast>
        )}
        {basisNote && !switchingBasis && (
          <Toast key={`basis-${basisNote}`} tone={basisNote.startsWith("Now ") ? "info" : "bad"} onDone={() => setBasisNote(null)}>
            {basisNote}
          </Toast>
        )}
        {quickNote && (
          <Toast key={`quick-${quickNote}`} tone="warn" onDone={() => setQuickNote(null)}>
            {quickNote}
          </Toast>
        )}
        {pastMsg && (
          <Toast key={`past-${pastMsg}`} onDone={() => setPastMsg(null)}>
            {pastMsg}
          </Toast>
        )}
        {levelNote && !customer && (
          <Toast key={`level-${levelNote}`} tone="warn" onDone={() => setLevelNote(null)}>
            {levelNote}
          </Toast>
        )}
        {crewNote && !customer && (
          <Toast key={`crew-${crewNote}`} tone="warn" onDone={() => setCrewNote(null)}>
            {crewNote}
          </Toast>
        )}
      </Toasts>
      <QuoteTabs tabs={tabsFor({ customer, chat: !customer && Boolean(quote.ghlContactId) })} start={inJob ? "customer" : "options"} />
      {holdAsk && (
        <HoldConfirm
          changes={holdAsk.changes}
          onCancel={() => setHoldAsk(null)}
          onApply={() => {
            setQuote(holdAsk.quote);
            setSavedAt(new Date().toISOString());
            setHoldAsk(null);
          }}
        />
      )}
    </div>
  );
}


/* The phone bar's slot (PhoneBar's #pb-slot), found after the page draws; none on the server. */
const noSubscribe = () => () => {};
const findPbSlot = () => document.getElementById("pb-slot");
const noPbSlot = () => null;

/** A line's one row on a phone (2026-11-29): quantity, waste, the unit price the total uses, and the contractor for staff. */
/** A line's flags in words, for the sheet on a phone (Albert, 2026-11-29); a computer keeps the short codes. */
const FLAG_WORDS: Record<string, string> = {
  OVR: "Price or cost changed from the card",
  UNIT: "Costs more than it charges",
  NOSRC: "Typed line, not from the card",
};

function lineMeta(l: EditorLine, total: number | null, customer: boolean): string {
  if (total === null) return "";
  const qty = l.qty !== null ? `${rate(l.qty)}${l.uom ? ` ${l.uom}` : ""}${l.waste ? ` +${rate(l.waste * 100)}%` : ""}` : null;
  return [qty ? `${qty} × $${rate(priceUsed(l))}` : null, customer ? null : l.contractor].filter(Boolean).join(" · ");
}

/** What a Rate Card row's material is called on the line: Glue for a glue group, else Material (2026-11-06). */
function glueWord(group: string | null | undefined): string {
  return group && /glue/i.test(group) ? "Glue" : "Material";
}

/** A typed line's two boxes (Albert, 2026-12-06): Labor and Material per unit; the line total says the rest. */
function TypedPair({ labour, material }: { labour: ReactNode; material: ReactNode }) {
  return (
    <div className="matsum typed-pair" title="Per unit. The line charges labor plus material.">
      <span className="k">Labor</span>
      <span className="v">{labour}</span>
      <span className="k">Material</span>
      <span className="v">{material}</span>
    </div>
  );
}

/**
 * Method + glue = unit (Albert, 2026-11-06): the method and the glue are the two boxes, each blank on the card's figure
 * (its placeholder), and the unit under them is worked out, never typed (`materialSplit()` / `setMaterialFigures()`).
 */
function MatSum({ word, method, glue, unit, uom }: { word: string; method: ReactNode; glue: ReactNode; unit: number | null; uom: string | null }) {
  return (
    <div className="matsum" title={`The method's labour plus the ${word.toLowerCase()}, per unit. A blank box follows the card.`}>
      <span className="k">Method</span>
      <span className="v">{method}</span>
      <span className="k">+ {word}</span>
      <span className="v">{glue}</span>
      <span className="k eq">=</span>
      <span className="v eq">{unit === null ? "-" : money(unit)}<span className="faint">/{uom ?? "unit"}</span></span>
    </div>
  );
}
