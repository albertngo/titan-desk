import "server-only";
import { optionHst } from "@/lib/calc";
import { requireQuoterPerson } from "@/lib/auth";
import { AirtableError, createRecord, createRecords, getRecord, listByIds, updateRecord, updateRecords } from "@/lib/airtable/client";
import { LINE, OPTION, QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { discountLine, fromQuote, releaseAccepted, type EditorQuote } from "@/lib/editor/model";
import { versionLabel } from "@/lib/link/identity";
import { restagedSchedule, scheduleProblems } from "@/lib/pricing/schedule";
import { BUNDLE_LABEL, bundleField, cleanBundle, renameBundle } from "@/lib/pricing/bundle";
import { parseAcceptance } from "@/lib/accept/plan";
import { contractVersions } from "@/lib/contract/model";
import type { Quote, QuoteOption } from "./types";
import { AUTOSAVE_WORDS, authorFields, autosaveWritesLine, describePlan, type Person } from "./history";
import { loadContract } from "./contract";
import { getQuote, measuredOutFor } from "./load";
import { alreadySaved, basisRefusal, measuredOut, prelimRefusal, changeSlot, workingDraft, cleanEditorQuote, fingerprint, isRecordId, newVersionRefusal, planIsEmpty, planSave, type SavePlan } from "./savePlan";
import { ids, num, str } from "./values";
import { makeNewContractors } from "./newContractor";

/**
 * Saving the editor to Airtable (milestone 3, 2026-10-14). What to write is decided in
 * savePlan.ts (pure, tested); this file only checks who is asking, reads the version as Airtable
 * has it now, and carries the plan out. Nothing is ever deleted: removed lines and options are
 * detached from the version.
 */

export type SaveResult =
  | {
      ok: true;
      versionId: string;
      writes: number;
      /** Editor id -> the record it was created as. */
      ids?: Record<string, string>;
      /** New contractors this save added to Titan Team and the Rate Card (2026-11-28); the editor reloads the card. */
      made?: string[];
    }
  | { ok: false; message: string; conflict?: boolean };

/**
 * An autosave's answer (2026-11-05): the version as Airtable now has it, read back after the
 * writes, so the editor carries on from it without reloading; `ids` names the record each of the
 * editor's new lines and options became, so the next autosave updates them rather than making them
 * again. `fresh` is null only when the writes went through and the read back did not.
 */
export type AutosaveResult =
  | { ok: true; writes: number; ids: Record<string, string>; fresh: { quote: EditorQuote; base: string } | null; made?: string[] }
  | { ok: false; message: string; conflict?: boolean };

export const BASES = ["Preliminary", "Measured"] as const;

/** A payment schedule that can't be saved (2026-10-27), said to staff; null when it is fine or the default. */
function scheduleTrouble(q: EditorQuote): string | null {
  const bad = [q.schedule, q.combined, ...q.options.map((o) => o.schedule)].flatMap((s) => (s ? scheduleProblems(s) : []));
  return bad.length ? `Nothing was saved: ${bad.join(" ")}` : null;
}
export type Basis = (typeof BASES)[number];
export type BasisResult = { ok: true; basis: Basis } | { ok: false; message: string };

/** Overwrite a Draft version with what the editor holds. Refused if Airtable changed since the editor opened it. */
export async function saveVersion(versionId: string, raw: unknown, base: string): Promise<SaveResult> {
  const person = await requireQuoterPerson();
  return saveDraft(person, versionId, raw, base, false);
}

/**
 * Autosave (Albert, 2026-11-05): the same save, the same checks and the same refusals as Save, on
 * a Draft only. One Edit Log line a sitting, not one a save (`autosaveWritesLine()`); Last Edited
 * By / At move every time. Then the version is read back for the editor.
 */
export async function autosaveVersion(versionId: string, raw: unknown, base: string): Promise<AutosaveResult> {
  const person = await requireQuoterPerson();
  const r = await saveDraft(person, versionId, raw, base, true);
  if (!r.ok) return r;
  const now = await getQuote(versionId).catch(() => null);
  const quote = now ? fromQuote(now) : null;
  return { ok: true, writes: r.writes, ids: r.ids ?? {}, fresh: quote ? { quote, base: fingerprint(quote) } : null, ...(r.made?.length ? { made: r.made } : {}) };
}

/** Saving a Draft in place, for Save and autosave alike. `person` has already passed the quoter check. */
async function saveDraft(person: Person, versionId: string, raw: unknown, base: string, auto: boolean): Promise<SaveResult> {
  if (!isRecordId(versionId)) return { ok: false, message: "That isn't a quote version." };
  const current = await getQuote(versionId);
  if (!current) return { ok: false, message: "This version isn't in Airtable any more." };
  if (current.status !== "Draft") {
    return { ok: false, message: `This version is ${current.status ?? "not a draft"}, so it can't be changed. Your changes are still on this device: open the quote's editor again and save them as the next draft.` };
  }
  const original = fromQuote(current);
  const edited = cleanEditorQuote(raw);
  if (fingerprint(original) !== base) {
    // The editor's last save landed but its answer never came back (2026-11-05): nothing to write, nothing to refuse.
    const landed = alreadySaved(original, edited);
    if (landed) return { ok: true, versionId, writes: 0, ids: landed };
    return {
      ok: false,
      conflict: true,
      message: "This version changed in Airtable since you opened it, so saving would overwrite that. Your changes are still on this device: save them as the next draft, or discard them and start from what's in Airtable.",
    };
  }
  const bad = scheduleTrouble(edited);
  if (bad) return { ok: false, message: bad };
  // A contractor picked as new on a line gets their Titan Team row and Rate Card rows first (2026-11-28).
  const fresh = await makeNewContractors(edited, contractorContext(current, person));
  if (!fresh.ok) return fresh;
  const plan = planSave(original, fresh.quote);
  if (planIsEmpty(plan)) return { ok: true, versionId, writes: 0, ids: {} };
  // Who saved, when, and what: in the same update as the version's own fields (2026-10-22).
  const now = new Date();
  const author = authorFields(person, now, auto ? `${AUTOSAVE_WORDS} while editing, starting with ${describePlan(plan)}` : `saved: ${describePlan(plan)}`, current.editLog);
  // An autosave later in the same sitting moves Last Edited By / At and leaves the log as it is (2026-11-05).
  if (auto && !autosaveWritesLine(current, person, now)) delete author[VERSION.editLog];
  plan.version = { ...plan.version, ...author };
  const done = await carryOut(versionId, plan);
  return done.ok && fresh.made.length ? { ...done, made: fresh.made } : done;
}

/** How a new contractor's Rate Card copy says where it came from: the quote, who saved, and the day. */
function contractorContext(q: Pick<Quote, "link">, person: Person) {
  const on = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return { quoteLabel: q.link?.quoteNumber ?? "a quote", by: person.name ?? person.email, on };
}

/**
 * Switch a Draft between Preliminary and Measured before it goes out (Albert, 2026-11-07). Writes the version's
 * Basis and an Edit Log line, nothing else: the delivery fee a measured version's flooring options start with is
 * added by the editor as an ordinary unsaved change, so it saves (and can be removed) like any other line.
 */
export async function setDraftBasis(versionId: string, basis: string): Promise<BasisResult> {
  const person = await requireQuoterPerson();
  if (!isRecordId(versionId)) return { ok: false, message: "That isn't a quote version." };
  const current = await getQuote(versionId);
  if (!current) return { ok: false, message: "This version isn't in Airtable any more." };
  const out = basis === "Preliminary" && current.link ? await measuredOutFor(current.link.quoteRecordId) : 0;
  const refused = basisRefusal({ status: current.status, changeNo: current.changeNo ?? null }, basis, out);
  if (refused) return { ok: false, message: refused };
  if (current.basis === basis) return { ok: true, basis: basis as Basis };
  await updateRecord(T.versions, versionId, {
    [VERSION.basis]: basis,
    ...authorFields(person, new Date(), `switched to ${basis.toLowerCase()} (was ${(current.basis ?? "not set").toLowerCase()})`, current.editLog),
  });
  return { ok: true, basis: basis as Basis };
}

/** Save what the editor holds as the next version of the same quote, leaving the version it came from as it was. */
export async function saveAsNewVersion(versionId: string, raw: unknown, basis: string): Promise<SaveResult> {
  const person = await requireQuoterPerson();
  if (!isRecordId(versionId)) return { ok: false, message: "That isn't a quote version." };
  if (!(BASES as readonly string[]).includes(basis)) return { ok: false, message: "Choose Preliminary or Measured." };
  const from = await getRecord(T.versions, versionId).catch((e) => {
    if (e instanceof AirtableError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  });
  const quoteId = from ? ids(from.fields[VERSION.quote])[0] : undefined;
  if (!from || !quoteId) return { ok: false, message: "This version isn't linked to a quote, so a new version has nowhere to go." };

  const acceptance = parseAcceptance(str(from.fields[VERSION.acceptance]));
  const refused = newVersionRefusal({ changeNo: num(from.fields[VERSION.changeNo]), agreed: Boolean(acceptance && !acceptance.cancelled) });
  if (refused) return { ok: false, message: refused };

  const quote = await getRecord(T.quotes, quoteId);
  const siblings = await listByIds(T.versions, ids(quote.fields[QUOTE.versions]), [VERSION.version, VERSION.status, VERSION.changeNo, VERSION.basis, VERSION.sentAt]);
  // Two measured quotes out (2026-11-07): the next draft is measured.
  const locked = prelimRefusal(basis, measuredOut(siblings.map((v) => ({ basis: str(v.fields[VERSION.basis]), sentAt: str(v.fields[VERSION.sentAt]), status: str(v.fields[VERSION.status]), changeNo: num(v.fields[VERSION.changeNo]) }))));
  if (locked) return { ok: false, message: locked };
  // One working quote (2026-10-30): a second ordinary draft would be a branch. The editor opens the draft instead.
  const draft = workingDraft(siblings.map((v) => ({ id: v.id, status: str(v.fields[VERSION.status]), changeNo: num(v.fields[VERSION.changeNo]), version: num(v.fields[VERSION.version]) })), versionId);
  if (draft) return { ok: false, message: `v${draft.version ?? "?"} is already the draft for this quote, so nothing was saved here. Your changes are still on this device: open v${draft.version ?? "?"} and make them there.` };
  const n = Math.max(0, ...siblings.map((v) => num(v.fields[VERSION.version]) ?? 0)) + 1;
  const quoteNo = str(quote.fields[QUOTE.quoteNumber]);

  const cleaned = cleanEditorQuote(raw);
  const bad = scheduleTrouble(cleaned);
  if (bad) return { ok: false, message: bad };
  const fresh = await makeNewContractors(cleaned, contractorContext({ link: quoteNo ? ({ quoteNumber: quoteNo } as Quote["link"]) : null }, person));
  if (!fresh.ok) return fresh;
  const plan = planSave(null, fresh.quote);
  let created: string;
  try {
    const v = await createRecord(T.versions, {
      ...plan.version,
      [VERSION.label]: quoteNo ? versionLabel(quoteNo, n) : `v${n}`,
      [VERSION.version]: n,
      [VERSION.status]: "Draft",
      [VERSION.basis]: basis,
      [VERSION.quote]: [quoteId],
      [VERSION.supersedes]: [versionId],
      ...authorFields(person, new Date(), `created v${n} from v${num(from.fields[VERSION.version]) ?? "?"} (${basis.toLowerCase()}): ${describePlan(plan)}`, null, true),
    });
    created = v.id;
  } catch (e) {
    return { ok: false, message: `Nothing was saved: Airtable refused the new version (${message(e)}).` };
  }
  const r = await carryOut(created, { ...plan, version: {} });
  if (!r.ok) return r;
  // A draft that has been replaced is no longer the one to work on; a sent one stays as sent.
  if (str(from.fields[VERSION.status]) === "Draft") await updateRecord(T.versions, versionId, { [VERSION.status]: "Superseded" });
  return { ok: true, versionId: created, writes: r.writes + 1, ...(fresh.made.length ? { made: fresh.made } : {}) };
}

/**
 * Make a change after acceptance (Albert, 2026-10-27). The accepted version stays frozen; the change
 * is a new version of the same quote, numbered (Change No 1, 2, …), that starts as the contract
 * stands: only the accepted option, its ticked add-ons now part of the work and the others gone, and
 * (2026-10-28) a flooring option and a stairs option taken together joined into that one option (since
 * 2026-10-31 each stays its own option), and (2026-10-30) the contract's schedule restaged on the new total, not the difference on the final payment.
 * Staff then edit it like any version and send it for the customer's records.
 */
export async function makeChange(versionId: string): Promise<SaveResult> {
  const person = await requireQuoterPerson();
  if (!isRecordId(versionId)) return { ok: false, message: "That isn't a quote version." };
  const from = await getQuote(versionId);
  if (!from?.link) return { ok: false, message: "This version isn't linked to a quote." };
  if (from.link.contractVersionId !== from.id) return { ok: false, message: "Only the version that is the contract now can be changed. Open the newest one." };
  const loaded = await loadContract(from.link.quoteRecordId);
  if (!loaded) return { ok: false, message: "This version hasn't been accepted, so there is nothing to change yet." };
  const { contract } = loaded;

  // The live options the contract points at (2026-10-30: each on its own version), and its stages as agreed.
  const sources = new Map<string, Quote | null>([[from.id, from]]);
  for (const id of contractVersions(contract)) if (!sources.has(id)) sources.set(id, await getQuote(id));
  // A change's options are all the project (2026-10-31): a change that joined new work brings every option it sent.
  const taken = contract.items.flatMap((it) => {
    const v = sources.get(it.versionId);
    // Each keeps the HST it was accepted with (2026-11-04), whichever version it came from.
    const own = (o: QuoteOption | undefined) => (o && v ? { ...o, showHst: optionHst(v, o) } : o);
    if (it.via === "change" && v && v.options.filter((o) => !o.notOffered).length > 1) return v.options.filter((o) => !o.notOffered).map(own);
    return [own(it.ref ? v?.options.find((o) => o.id === it.ref) : v?.options.length === 1 ? v.options[0] : undefined)];
  });
  const parts0 = taken;
  // Each option's share of the bundle discount (2026-11-30), in the same order: on the change it is a discount line.
  const shares = contract.items.flatMap((it) => {
    const v = sources.get(it.versionId);
    if (it.via === "change" && v && v.options.filter((o) => !o.notOffered).length > 1) return v.options.filter((o) => !o.notOffered).map(() => 0);
    return [it.bundle ?? 0];
  });
  if (taken.length === 0 || taken.some((o) => !o)) return { ok: false, message: "The accepted option isn't on this version any more, so a change can't start from it." };
  // Each option the customer has stays its own option on the change (Albert, 2026-10-31: "all options should stay
  // separate"), so the customer can tell which work is for which part of the home; one schedule on the whole.
  // Until then they were joined into one option here, every line in one list.
  const parts = (taken as QuoteOption[]).map((o) => (parts0.length > 1 ? { ...o, recommended: false } : o));
  const stages = contract.stages;
  if (!stages.length) return { ok: false, message: "This version has no payment schedule to carry over." };

  // Ticked add-ons are part of the work now; the ones the customer didn't take are gone.
  const took = new Set(contract.items.flatMap((i) => i.addOns).map((a) => a.description.replace(/\s+/g, " ").trim().toLowerCase()));
  const kept = (o: QuoteOption) => o.lines.flatMap((l) => (l.include ? [l] : took.has((l.description ?? "").replace(/\s+/g, " ").trim().toLowerCase()) ? [{ ...l, include: true }] : []));
  // The bundle discount the customer was given stays as a "Bundle discount" line on each option, and the change carries
  // no bundle rules of its own (2026-11-30): it is the project as agreed, so nothing is taken off twice.
  // The accepted price discount is a plain discount on the change (2026-12-16), so what is added or taken off moves the price.
  const opened = releaseAccepted(fromQuote({ ...from, bundle: null, options: parts.map((o) => ({ ...o, lines: kept(o) })) }));
  const withShares = { ...opened, options: opened.options.map((o, i) => (shares[i] > 0 ? { ...o, lines: [...o.lines, discountLine(BUNDLE_LABEL, shares[i])] } : o)) };
  const edited = cleanEditorQuote({ ...withShares, schedule: restagedSchedule(stages) });

  const quote = await getRecord(T.quotes, from.link.quoteRecordId);
  const siblings = await listByIds(T.versions, ids(quote.fields[QUOTE.versions]), [VERSION.version, VERSION.changeNo, VERSION.status, VERSION.sentAt]);
  // A change already open is reopened, not duplicated; only changes that were sent take a number.
  const slot = changeSlot(siblings.map((v) => ({ id: v.id, status: str(v.fields[VERSION.status]), changeNo: num(v.fields[VERSION.changeNo]), sentAt: str(v.fields[VERSION.sentAt]) })));
  if (slot.open) return { ok: true, versionId: slot.open, writes: 0 };
  const n = Math.max(0, ...siblings.map((v) => num(v.fields[VERSION.version]) ?? 0)) + 1;
  const change = slot.next;
  const quoteNo = str(quote.fields[QUOTE.quoteNumber]);
  const plan = planSave(null, edited);
  let created: string;
  try {
    const v = await createRecord(T.versions, {
      ...plan.version,
      [VERSION.label]: quoteNo ? versionLabel(quoteNo, n) : `v${n}`,
      [VERSION.version]: n,
      [VERSION.status]: "Draft",
      [VERSION.basis]: "Measured",
      [VERSION.quote]: [from.link.quoteRecordId],
      [VERSION.supersedes]: [from.id],
      [VERSION.changeNo]: change,
      ...authorFields(person, new Date(), `created v${n} as change ${change} to v${from.version ?? "?"}: ${describePlan(plan)}`, null, true),
    });
    created = v.id;
  } catch (e) {
    return { ok: false, message: `Nothing was saved: Airtable refused the change (${message(e)}).` };
  }
  const r = await carryOut(created, { ...plan, version: {} });
  return r.ok ? { ok: true, versionId: created, writes: r.writes + 1 } : r;
}

/**
 * Fill a brand-new, still-empty version with what the quick form built (start.ts). Same plan and
 * the same writes as Save as new version; never used on a version that already has lines.
 */
export async function fillVersion(versionId: string, quote: EditorQuote): Promise<SaveResult> {
  const person = await requireQuoterPerson();
  if (!isRecordId(versionId)) return { ok: false, message: "That isn't a quote version." };
  const current = await getRecord(T.versions, versionId);
  if (ids(current.fields[VERSION.options]).length > 0) return { ok: false, message: "This version already has options, so the quick form didn't add to it." };
  const plan = planSave(null, cleanEditorQuote(quote));
  plan.version = { ...plan.version, ...authorFields(person, new Date(), `priced from the quick form: ${describePlan(plan)}`, str(current.fields[VERSION.editLog])) };
  return carryOut(versionId, plan);
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

/**
 * Writes the plan in an order where every step only needs ids that already exist: the version's
 * terms, then options (so new lines have an option to point at), then lines, then detaching.
 */
async function carryOut(versionId: string, plan: SavePlan): Promise<SaveResult> {
  let writes = 0;
  const ids: Record<string, string> = {};
  const count = (n: number) => {
    writes += n;
  };
  try {
    if (Object.keys(plan.version).length > 0) {
      await updateRecord(T.versions, versionId, plan.version);
      count(1);
    }

    const made = await createRecords(T.options, plan.createOptions.map((o) => ({ ...o.fields, [OPTION.version]: [versionId] })), count);
    const optionId = new Map(plan.createOptions.map((o, i) => [o.ref, made[i].id]));
    plan.createOptions.forEach((o, i) => {
      if (o.client) ids[o.client] = made[i].id;
    });
    const resolve = (ref: string) => optionId.get(ref) ?? ref;
    // A bundle rule locked to an option made just now (2026-11-30) names its new record, not the editor's id.
    const bundle = plan.version[VERSION.bundle];
    if (typeof bundle === "string" && plan.createOptions.length) {
      const renamed = bundleField(renameBundle(cleanBundle(bundle)!, ids));
      if (renamed !== bundle) {
        await updateRecord(T.versions, versionId, { [VERSION.bundle]: renamed });
        count(1);
      }
    }

    await updateRecords(T.options, plan.updateOptions, count);
    const lines = await createRecords(
      T.lines,
      plan.createLines.map((l) => ({ ...l.fields, [LINE.version]: [versionId], [LINE.option]: [resolve(l.option)] })),
      count,
    );
    plan.createLines.forEach((l, i) => {
      if (l.client) ids[l.client] = lines[i].id;
    });
    await updateRecords(
      T.lines,
      plan.updateLines.map((l) => ({ id: l.id, fields: { ...l.fields, [LINE.option]: [resolve(l.option)] } })),
      count,
    );
    await updateRecords(T.lines, plan.detachLines.map((id) => ({ id, fields: { [LINE.version]: [], [LINE.option]: [] } })), count);
    await updateRecords(T.options, plan.detachOptions.map((id) => ({ id, fields: { [OPTION.version]: [] } })), count);
  } catch (e) {
    return {
      ok: false,
      message:
        writes === 0
          ? `Nothing was saved: Airtable refused it (${message(e)}). Your changes are still on this device; try again.`
          : `Only part of this saved before Airtable refused it (${message(e)}). Your changes are still on this device: open the quote to see what's in Airtable, then save them as the next draft.`,
    };
  }
  return { ok: true, versionId, writes, ids };
}
