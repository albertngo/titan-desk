import "server-only";
import { parseState } from "@/lib/followup/plan";
import { SENT_WORDS, sentOutside } from "@/lib/followup/offchannel";
import { stairCost } from "@/lib/pricing/stairCost";
import { requireQuoter } from "@/lib/auth";
import { AirtableError, getRecord, listByIds, listRecords, type AirtableRecord } from "@/lib/airtable/client";
import { CAT, CAT_INFO, CATALOGUE_TABLE, LINE, MATERIAL, MATERIAL_TABLE, OPTION, PROFILE, PROFILE_TABLE, QUICK, QUICK_TABLE, QUOTE, RATE, RATE_TABLE, STAIR, STAIR_TABLE, T, VERSION } from "@/lib/airtable/fields";
import { QUICK_GROUPS, quickProfiles, splitPath, type QuickChoice, type QuickGroup, type QuickPart, type QuickPartMaterial, type QuickProduct, type QuickProfile } from "@/lib/quick/plan";
import { buildCatalogue, materialWords, rankProducts } from "@/lib/editor/model";
import type { ProductFacts } from "@/lib/editor/links";
import { safeLink, type ProductDetails } from "@/lib/editor/productInfo";
import { stairLineUom } from "@/lib/editor/stairGroups";
import { parseAcceptance } from "@/lib/accept/plan";
import { cleanCombined, cleanSchedule } from "@/lib/pricing/schedule";
import { cleanBundle } from "@/lib/pricing/bundle";
import { isStairMethod, isStairType } from "@/lib/quick/stairs";
import { roomsRaw } from "@/lib/rooms/log";
import { floorSheetRaw } from "@/lib/floorsheet/sheet";
import { sheetRaw } from "@/lib/sitesheet/sheet";
import { payoutsRaw } from "@/lib/payout/cards";
import { instructionsRaw } from "@/lib/instructions/model";
import { partValue, scopeValue } from "./scope";
import { measuredOut, workingDraft } from "./savePlan";
import { bool, ids, num, str } from "./values";
import { boughtOf, changeKindOf } from "@/lib/costs/kinds";
import { groupVersions, type QuoteGroup, type QuoteHead } from "./group";
import type { OptionMoney } from "./group";
import { parseContract } from "@/lib/contract/model";
import type { MaterialRow, Quote, QuoteLine, QuoteLink, QuoteOption, RateCard, RateRow, StairProfileRow, StairRow } from "./types";

/** Read-side loaders. Each one checks the caller is a quoter before touching Airtable. */

/** Every quote, newest first, with its versions under it (the All quotes page). */
export async function listQuoteGroups(): Promise<QuoteGroup[]> {
  await requireQuoter();
  const [versions, quotes, options] = await Promise.all([
    listRecords(T.versions, {
      fields: [VERSION.label, VERSION.version, VERSION.status, VERSION.basis, VERSION.quote, VERSION.options, VERSION.openedCount, VERSION.lastOpenedAt, VERSION.trackActivity, VERSION.supersedes, VERSION.changeNo, VERSION.sentAt, VERSION.validUntil, VERSION.acceptedOption, VERSION.acceptedAt],
    }),
    listRecords(T.quotes, {
      fields: [QUOTE.customerName, QUOTE.lastName, QUOTE.firstName, QUOTE.siteCity, QUOTE.quoteNumber, QUOTE.linkStatus, QUOTE.addressStatus, QUOTE.phone, QUOTE.email, QUOTE.projectNumber, QUOTE.description, QUOTE.contract, QUOTE.followUp, QUOTE.ghlContactId],
    }),
    // The Value column and the strip (2026-11-07): each option's customer total, never its cost or margin.
    listRecords(T.options, {
      fields: [OPTION.total, OPTION.recommended, OPTION.notOffered, OPTION.scope, OPTION.part, OPTION.sortOrder, OPTION.version],
    }),
  ]);
  const optionsOf = new Map<string, OptionMoney[]>();
  for (const o of options) {
    const v = ids(o.fields[OPTION.version])[0];
    if (!v) continue; // a removed option is detached from its version, never deleted
    optionsOf.set(v, [
      ...(optionsOf.get(v) ?? []),
      {
        id: o.id,
        total: num(o.fields[OPTION.total]),
        recommended: bool(o.fields[OPTION.recommended]),
        notOffered: bool(o.fields[OPTION.notOffered]),
        part: partValue(str(o.fields[OPTION.part])),
        scope: scopeValue(str(o.fields[OPTION.scope])),
        sortOrder: num(o.fields[OPTION.sortOrder]),
      },
    ]);
  }
  const heads = new Map<string, QuoteHead>(
    quotes.map((q) => [
      q.id,
      {
        quoteRecordId: q.id,
        quoteNumber: str(q.fields[QUOTE.quoteNumber]),
        customerName: customerOf(q.fields),
        siteCity: str(q.fields[QUOTE.siteCity]),
        phone: str(q.fields[QUOTE.phone]),
        email: str(q.fields[QUOTE.email]),
        projectNumber: str(q.fields[QUOTE.projectNumber]),
        linkStatus: str(q.fields[QUOTE.linkStatus]),
        addressStatus: str(q.fields[QUOTE.addressStatus]),
        description: str(q.fields[QUOTE.description]),
        // The row's Conversation button (2026-12-07): the GHL contact whose thread it opens.
        ghlContactId: str(q.fields[QUOTE.ghlContactId]),
        ...(() => {
          const c = parseContract(str(q.fields[QUOTE.contract]));
          return { contractTotal: c?.totals.total ?? null, contractStages: (c?.stages ?? []).map((st) => ({ label: st.label, when: st.when, pay: st.pay, amount: st.amount, kind: st.kind })) };
        })(),
        // Given by text or on a call (2026-11-13), after the app's last send: the row's "Sent by text" chip.
        outside: (() => {
          const off = parseState(str(q.fields[QUOTE.followUp])).offChannel;
          const last = versions.filter((v) => ids(v.fields[VERSION.quote])[0] === q.id).map((v) => str(v.fields[VERSION.sentAt])).filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
          return sentOutside(off, last) ? SENT_WORDS[off.how] : null;
        })(),
      },
    ]),
  );
  return groupVersions(
    versions.map((r) => ({
      id: r.id,
      quoteRecordId: ids(r.fields[VERSION.quote])[0] ?? null,
      label: str(r.fields[VERSION.label]),
      version: num(r.fields[VERSION.version]),
      status: str(r.fields[VERSION.status]),
      basis: str(r.fields[VERSION.basis]),
      optionCount: ids(r.fields[VERSION.options]).length,
      openedCount: num(r.fields[VERSION.openedCount]) ?? 0,
      lastOpenedAt: str(r.fields[VERSION.lastOpenedAt]),
      tracked: bool(r.fields[VERSION.trackActivity]),
      supersedes: ids(r.fields[VERSION.supersedes])[0] ?? null,
      changeNo: num(r.fields[VERSION.changeNo]),
      sentAt: str(r.fields[VERSION.sentAt]),
      validUntil: str(r.fields[VERSION.validUntil]),
      acceptedOptionIds: ids(r.fields[VERSION.acceptedOption]),
      acceptedAt: str(r.fields[VERSION.acceptedAt]),
      options: optionsOf.get(r.id) ?? [],
      createdTime: r.createdTime,
    })),
    heads,
  );
}

/** "Jane Doe" when GHL gave us the parts (first name first, Albert 2026-10-14), else whatever single name the quote carries. */
function customerOf(f: Record<string, unknown> | undefined): string | null {
  if (!f) return null;
  const name = [str(f[QUOTE.firstName]), str(f[QUOTE.lastName])].filter(Boolean).join(" ");
  return name || str(f[QUOTE.customerName]);
}

function source(f: Record<string, unknown>): Pick<QuoteLine, "sourceKind" | "sourceId"> {
  const rate = ids(f[LINE.rateItem])[0];
  if (rate) return { sourceKind: "rate", sourceId: rate };
  const stair = ids(f[LINE.stairItem])[0];
  if (stair) return { sourceKind: "stair", sourceId: stair };
  const product = ids(f[LINE.product])[0];
  if (product) return { sourceKind: "product", sourceId: product };
  const profile = ids(f[LINE.stairProfile])[0];
  if (profile) return { sourceKind: "profile", sourceId: profile };
  return { sourceKind: "manual", sourceId: null };
}

/** A lookup's first value as text (a select looks up as its name, or as {name}). */
/** Quote Options → Charge HST (2026-11-04): "Charged" / "Off" set the option's own HST; blank follows the version. */
function hstValue(v: unknown): { showHst?: boolean } {
  const s = str(v);
  return s === "Charged" ? { showHst: true } : s === "Off" ? { showHst: false } : {};
}

function lookupText(v: unknown): string | null {
  const first = Array.isArray(v) ? v[0] : v;
  const t = typeof first === "string" ? first : first && typeof first === "object" && typeof (first as { name?: unknown }).name === "string" ? (first as { name: string }).name : null;
  return t?.trim() || null;
}

/** Install Link (2026-11-30): a key the app wrote, or nothing; anything else typed into Airtable is ignored. */
const linkKeyOf = (s: string | null) => (s && /^[a-z0-9]{2,16}$/.test(s) ? s : null);

/** Choice Key (2026-11-30): a key the app wrote, or nothing. */
const choiceKeyOf = (s: string | null) => (s && /^ck[a-z0-9]{4,16}$/.test(s) ? s : null);

function toLine(r: AirtableRecord): QuoteLine {
  const f = r.fields;
  return {
    id: r.id,
    lineType: str(f[LINE.lineType]),
    section: str(f[LINE.section]),
    include: bool(f[LINE.include]),
    qty: num(f[LINE.qty]),
    waste: num(f[LINE.waste]),
    unitPrice: num(f[LINE.unitPrice]),
    unitPriceSnap: num(f[LINE.unitPriceSnap]),
    unitCostSnap: num(f[LINE.unitCostSnap]),
    costOverride: num(f[LINE.costOverride]),
    manualCost: num(f[LINE.manualCost]),
    minChargeSnap: num(f[LINE.minChargeSnap]),
    noHst: bool(f[LINE.noHst]),
    choiceLine: bool(f[LINE.choiceLine]),
    link: linkKeyOf(str(f[LINE.installLink])),
    glueByWidth: bool(f[LINE.glueByWidth]),
    choiceKey: choiceKeyOf(str(f[LINE.choiceKey])),
    boxSf: (() => { const b = num(f[LINE.boxSf]); return b !== null && b > 0 ? b : null; })(),
    changeKind: changeKindOf(str(f[LINE.changeKind])),
    bought: boughtOf(str(f[LINE.bought])),
    hasSource: [LINE.rateItem, LINE.stairItem, LINE.product, LINE.stairProfile].some((k) => ids(f[k]).length > 0),
    ...source(f),
    labourType: str(f[LINE.rateLaborType]),
    spec: str(f[LINE.rateSpec]),
    description: str(f[LINE.description]),
    area: str(f[LINE.area]),
    // A stair line saved with the old default "piece" reads its Stair Item's Unit (2026-11-04).
    uom: stairLineUom(str(f[LINE.uom]), ids(f[LINE.stairItem]).length > 0, lookupText(f[LINE.stairUnit])),
    // A typed line's contractor is its own (2026-12-06); a card line's is the row's lookup.
    contractor: str(f[LINE.contractor]) ?? str(f[LINE.typedContractor]),
    materialId: ids(f[LINE.installMaterial])[0] ?? null,
    materialGroup: lookupText(f[LINE.rateMaterialGroup]),
    materialPrice: num(f[LINE.materialPrice]),
    materialCost: num(f[LINE.materialCost]),
    costSource: str(f[LINE.typedCostSource]),
    installerNote: str(f[LINE.installerNote]),
    stairCategory: lookupText(f[LINE.stairCategory]),
    customerWording: lookupText(f[LINE.stairWording]),
    clientNote: str(f[LINE.clientNote]),
    sortOrder: num(f[LINE.sortOrder]),
    airtableTotal: num(f[LINE.lineTotal]),
    airtableCost: num(f[LINE.lineCost]),
  };
}

function toOption(r: AirtableRecord, lines: QuoteLine[]): QuoteOption {
  const f = r.fields;
  return {
    id: r.id,
    name: str(f[OPTION.name]) ?? "Untitled option",
    description: str(f[OPTION.description]),
    sortOrder: num(f[OPTION.sortOrder]),
    recommended: bool(f[OPTION.recommended]),
    serviceLevel: str(f[OPTION.serviceLevel]),
    crew: str(f[OPTION.crew]),
    privateLabel: str(f[OPTION.privateLabel]),
    scope: scopeValue(f[OPTION.scope]),
    part: partValue(f[OPTION.part]),
    notOffered: bool(f[OPTION.notOffered]),
    sqftOk: str(f[OPTION.sqftOk]),
    ...hstValue(f[OPTION.chargeHst]),
    schedule: cleanSchedule(str(f[OPTION.paymentSchedule])),
    choiceGroup: str(f[OPTION.choiceGroup]),
    lines,
    airtable: {
      preDiscount: num(f[OPTION.preDiscount]) ?? undefined,
      discount: num(f[OPTION.discount]) ?? undefined,
      subtotal: num(f[OPTION.subtotal]) ?? undefined,
      cost: num(f[OPTION.cost]) ?? undefined,
      profit: num(f[OPTION.profit]) ?? undefined,
      // Airtable leaves margin blank when the subtotal is not positive; so does the app.
      marginPct: num(f[OPTION.marginPct]),
      hst: num(f[OPTION.hst]) ?? undefined,
      total: num(f[OPTION.total]) ?? undefined,
      payment1: num(f[OPTION.payment1]) ?? undefined,
      payment2: num(f[OPTION.payment2]) ?? undefined,
      paymentFinal: num(f[OPTION.paymentFinal]) ?? undefined,
    },
  };
}

/** Site sheet photos (2026-10-28): Airtable's attachment addresses expire after a few hours, so they are read fresh each time. */
function photosOf(v: unknown): { url: string; name: string }[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((a) => {
    const o = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
    return typeof o.url === "string" && /^https:\/\//.test(o.url) ? [{ url: o.url, name: typeof o.filename === "string" ? o.filename : "photo" }] : [];
  });
}

function linkOf(r: AirtableRecord): QuoteLink {
  const f = r.fields;
  return {
    quoteRecordId: r.id,
    quoteNumber: str(f[QUOTE.quoteNumber]),
    displayName: str(f[QUOTE.displayName]),
    firstName: str(f[QUOTE.firstName]),
    lastName: str(f[QUOTE.lastName]),
    phone: str(f[QUOTE.phone]),
    email: str(f[QUOTE.email]),
    addressStatus: str(f[QUOTE.addressStatus]),
    linkStatus: str(f[QUOTE.linkStatus]),
    projectTiming: str(f[QUOTE.projectTiming]),
    ghlContactId: str(f[QUOTE.ghlContactId]),
    ghlOpportunityId: str(f[QUOTE.ghlOpportunityId]),
    folderUrl: str(f[QUOTE.folderUrl]),
    companyCamUrl: str(f[QUOTE.companyCamUrl]),
    projectNumber: str(f[QUOTE.projectNumber]),
    notionProjectUrl: str(f[QUOTE.notionProjectUrl]),
    description: str(f[QUOTE.description]),
    building: str(f[QUOTE.buildingType]),
    contractVersionId: ids(f[QUOTE.contractVersion])[0] ?? null,
    rooms: roomsRaw(f[QUOTE.rooms]),
    siteSheet: sheetRaw(f[QUOTE.siteSheet]),
    siteSheetPhotos: photosOf(f[QUOTE.siteSheetPhotos]),
    floorSheet: floorSheetRaw(f[QUOTE.floorSheet]),
    floorSheetPhotos: photosOf(f[QUOTE.floorSheetPhotos]),
    payouts: payoutsRaw(f[QUOTE.payouts]),
    installerInstructions: instructionsRaw(f[QUOTE.installerInstructions]),
  };
}

const bySort = <X extends { sortOrder: number | null }>(a: X, b: X) =>
  (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER);

export async function getQuote(id: string): Promise<Quote | null> {
  await requireQuoter();
  let q: AirtableRecord;
  try {
    q = await getRecord(T.versions, id);
  } catch (e) {
    if (e instanceof AirtableError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  }
  const f = q.fields;
  const familyId = ids(f[VERSION.quote])[0];
  const sourceId = ids(f[VERSION.supersedes])[0];
  const [family, optionRecs, lineRecs, source] = await Promise.all([
    familyId ? getRecord(T.quotes, familyId) : Promise.resolve(null),
    listByIds(T.options, ids(f[VERSION.options])),
    listByIds(T.lines, ids(f[VERSION.lines])),
    // Only for the header's "from v8": a failed lookup just leaves it out.
    sourceId ? listByIds(T.versions, [sourceId], [VERSION.version]).catch(() => []) : Promise.resolve([]),
  ]);

  const byOption = new Map<string, QuoteLine[]>();
  let legacyLineCount = 0;
  for (const r of lineRecs) {
    const optionId = ids(r.fields[LINE.option])[0];
    if (!optionId) {
      legacyLineCount++;
      continue;
    }
    byOption.set(optionId, [...(byOption.get(optionId) ?? []), toLine(r)]);
  }

  const options = optionRecs
    .map((r) => toOption(r, (byOption.get(r.id) ?? []).sort(bySort)))
    .sort((a, b) => bySort(a, b) || a.name.localeCompare(b.name));

  return {
    id: q.id,
    quoteId: str(f[VERSION.label]),
    version: num(f[VERSION.version]),
    status: str(f[VERSION.status]),
    basis: str(f[VERSION.basis]),
    showHst: bool(f[VERSION.showHst]),
    discountRate: num(f[VERSION.discountRate]) ?? 0,
    discountReason: str(f[VERSION.discountReason]),
    itemised: bool(f[VERSION.itemised]),
    schedule: cleanSchedule(str(f[VERSION.paymentSchedule])),
    combined: cleanCombined(str(f[VERSION.paymentSchedule])),
    bundle: cleanBundle(str(f[VERSION.bundle])),
    acceptance: parseAcceptance(str(f[VERSION.acceptance])),
    changeNo: num(f[VERSION.changeNo]),
    fromVersion: source[0] ? num(source[0].fields[VERSION.version]) : null,
    fromVersionId: sourceId ?? null,
    validUntil: str(f[VERSION.validUntil]),
    sentAt: str(f[VERSION.sentAt]),
    sendBlock: str(f[VERSION.sendBlock]),
    customerToken: str(f[VERSION.customerToken]),
    sentBy: str(f[VERSION.sentBy]),
    sentTo: str(f[VERSION.sentTo]),
    createdBy: str(f[VERSION.createdBy]),
    lastEditedBy: str(f[VERSION.lastEditedBy]),
    lastEditedAt: str(f[VERSION.lastEditedAt]),
    editLog: str(f[VERSION.editLog]),
    activity: {
      tracked: bool(f[VERSION.trackActivity]),
      openedCount: num(f[VERSION.openedCount]) ?? 0,
      firstOpenedAt: str(f[VERSION.firstOpenedAt]),
      lastOpenedAt: str(f[VERSION.lastOpenedAt]),
      pdfDownloads: num(f[VERSION.pdfDownloads]) ?? 0,
      activityLog: str(f[VERSION.activityLog]),
    },
    notes: str(f[VERSION.notes]),
    customerName: customerOf(family?.fields),
    siteAddress: str(family?.fields[QUOTE.siteAddress]),
    siteCity: str(family?.fields[QUOTE.siteCity]),
    link: family ? linkOf(family) : null,
    options,
    legacyLineCount,
  };
}

/**
 * Active Stair Profiles (2026-10-20), in their order. A row whose type or method isn't one the app
 * knows is left off rather than described wrongly. Since 2026-11-02 a row needs no stored price: the
 * preliminary prices it from its Stair Items (`quickProfiles()` in src/lib/quick/plan.ts).
 */
async function loadProfiles(): Promise<StairProfileRow[]> {
  const recs = await listRecords(PROFILE_TABLE, { fields: Object.values(PROFILE), filterByFormula: `{${PROFILE.active}}` });
  return recs
    .flatMap((r): StairProfileRow[] => {
      const f = r.fields;
      const name = str(f[PROFILE.name]);
      const type = str(f[PROFILE.stairType]);
      const method = str(f[PROFILE.method]);
      if (!name || !isStairType(type) || !isStairMethod(method)) return [];
      return [
        {
          id: r.id,
          name,
          type,
          method,
          steps: num(f[PROFILE.steps]),
          sort: num(f[PROFILE.sort]) ?? 999,
          standardItemId: ids(f[PROFILE.standardItem])[0] ?? null,
          preset: {
            boxedSteps: num(f[PROFILE.presetBoxed]),
            openSideSteps: num(f[PROFILE.presetOpenSides]) ?? 0,
            curvedSteps: num(f[PROFILE.presetCurved]) ?? 0,
            handrailFt: num(f[PROFILE.presetHandrailFt]) ?? 0,
            nosingFt: num(f[PROFILE.presetNosingFt]) ?? 0,
            landings: num(f[PROFILE.presetLandings]) ?? 0,
            spindles: num(f[PROFILE.presetSpindles]) ?? 0,
            posts: num(f[PROFILE.presetPosts]) ?? 0,
          },
          template: {
            perStep: ids(f[PROFILE.perStep]),
            perStaircase: ids(f[PROFILE.perStaircase]),
            perBoxed: ids(f[PROFILE.perBoxed]),
            perOpenSide: ids(f[PROFILE.perOpenSide]),
            perCurved: ids(f[PROFILE.perCurved]),
            perHandrailFt: ids(f[PROFILE.perHandrailFt]),
            perNosingFt: ids(f[PROFILE.perNosingFt]),
            perLanding: ids(f[PROFILE.perLanding]),
            perSpindle: ids(f[PROFILE.perSpindle]),
            perPost: ids(f[PROFILE.perPost]),
          },
        },
      ];
    })
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}

/** The preliminary's staircase dropdown. Costs included: quoters only; the page strips them before the browser. */
/**
 * The accepted version a change goes back to (Swap option, 2026-10-30): Supersedes, followed back
 * through earlier changes to the version that carries the acceptance. Null when there is none.
 */
export async function acceptedVersionOf(q: Quote): Promise<Quote | null> {
  await requireQuoter();
  let at: Quote | null = q;
  for (let hop = 0; at && hop < 12; hop++) {
    if (at.acceptance && !at.acceptance.cancelled) return at;
    if (!at.changeNo || !at.fromVersionId) return null;
    at = await getQuote(at.fromVersionId);
  }
  return null;
}

type WorkingDraft = { id: string; version: number | null };

/** The quote's working draft (2026-10-30), when it is another version than `q`: the editor opens it instead. */
export async function workingDraftOf(q: Quote): Promise<WorkingDraft | null> {
  await requireQuoter();
  if (!q.link) return null;
  const quote = (await listByIds(T.quotes, [q.link.quoteRecordId], [QUOTE.versions]))[0];
  const rows = quote ? await listByIds(T.versions, ids(quote.fields[QUOTE.versions]), [VERSION.version, VERSION.status, VERSION.changeNo]) : [];
  return workingDraft(rows.map((v) => ({ id: v.id, status: str(v.fields[VERSION.status]), changeNo: num(v.fields[VERSION.changeNo]), version: num(v.fields[VERSION.version]) })), q.id);
}

/** How many measured versions of this quote have gone out (2026-11-07, `measuredOut()`); 0 when unlinked. */
export async function measuredOutOf(q: Quote): Promise<number> {
  await requireQuoter();
  if (!q.link) return 0;
  return measuredOutFor(q.link.quoteRecordId);
}

/** The same count, by the Quotes record id. */
export async function measuredOutFor(quoteRecordId: string): Promise<number> {
  await requireQuoter();
  const quote = (await listByIds(T.quotes, [quoteRecordId], [QUOTE.versions]))[0];
  const rows = quote ? await listByIds(T.versions, ids(quote.fields[QUOTE.versions]), [VERSION.basis, VERSION.sentAt, VERSION.status, VERSION.changeNo]) : [];
  return measuredOut(rows.map((v) => ({ basis: str(v.fields[VERSION.basis]), sentAt: str(v.fields[VERSION.sentAt]), status: str(v.fields[VERSION.status]), changeNo: num(v.fields[VERSION.changeNo]) })));
}

/**
 * The quote's ordinary versions other than `exclude` (2026-10-30: Swap option draws from any version), newest first,
 * at most `limit`. Changes are left out: their one option is the contract, already joined.
 */
export async function otherVersionsOf(q: Quote, exclude: string[], limit = 4): Promise<Quote[]> {
  await requireQuoter();
  if (!q.link) return [];
  const quote = (await listByIds(T.quotes, [q.link.quoteRecordId], [QUOTE.versions]))[0];
  const rows = quote ? await listByIds(T.versions, ids(quote.fields[QUOTE.versions]), [VERSION.version, VERSION.changeNo]) : [];
  const wanted = rows
    .filter((v) => !exclude.includes(v.id) && !((num(v.fields[VERSION.changeNo]) ?? 0) > 0))
    .sort((a, b) => (num(b.fields[VERSION.version]) ?? 0) - (num(a.fields[VERSION.version]) ?? 0))
    .slice(0, limit);
  const loaded = await Promise.all(wanted.map((v) => getQuote(v.id)));
  return loaded.filter((x): x is Quote => x !== null);
}

export async function getStairProfiles(): Promise<StairProfileRow[]> {
  await requireQuoter();
  return loadProfiles();
}

/**
 * The preliminary's staircase dropdown (2026-11-02): each Stair Profile expanded into its preset Stair
 * Item lines from today's card, costs included (quoters only; `browserProfiles()` strips them).
 */
export async function getQuickProfiles(): Promise<QuickProfile[]> {
  await requireQuoter();
  const card = await getRateCard();
  return quickProfiles(card.profiles ?? [], buildCatalogue([], card.stairs));
}

/** Active Rate Card rows, Stair Items, Install Materials and Stair Profiles, for the editor. Costs included: quoters only. */
export async function getRateCard(): Promise<RateCard> {
  await requireQuoter();
  const [rateRecs, stairRecs, materialRecs, profiles] = await Promise.all([
    listRecords(RATE_TABLE, { fields: Object.values(RATE) }),
    listRecords(STAIR_TABLE, { fields: Object.values(STAIR) }),
    listRecords(MATERIAL_TABLE, { fields: Object.values(MATERIAL), filterByFormula: `{${MATERIAL.active}}` }),
    loadProfiles(),
  ]);
  const rates = rateRecs
    .filter((r) => bool(r.fields[RATE.active]))
    .flatMap((r): RateRow[] => {
      const f = r.fields;
      const labourType = str(f[RATE.laborType]);
      const spec = str(f[RATE.spec]);
      const rate = num(f[RATE.rate]);
      if (!labourType || !spec || rate === null) return [];
      return [
        {
          id: r.id,
          labourType,
          spec,
          contractor: str(f[RATE.contractor]) ?? "Unassigned",
          uom: str(f[RATE.uom]),
          rate,
          cost: num(f[RATE.totalCost]) ?? 0,
          labourCost: num(f[RATE.laborCost]),
          minCharge: num(f[RATE.minCharge]),
          defaultWaste: num(f[RATE.defaultWaste]),
          materialGroup: str(f[RATE.materialGroup]),
          defaultMaterialId: ids(f[RATE.defaultMaterial])[0] ?? null,
          wording: str(f[RATE.wording]),
        },
      ];
    });
  const stairs = stairRecs
    .filter((r) => bool(r.fields[STAIR.active]))
    .flatMap((r): StairRow[] => {
      const f = r.fields;
      const name = str(f[STAIR.name]);
      const rate = num(f[STAIR.rate]);
      if (!name || rate === null) return [];
      return [{ id: r.id, name, category: str(f[STAIR.category]), size: str(f[STAIR.size]), rate, cost: stairCost(num(f[STAIR.cost]), num(f[STAIR.materialCost])), labourCost: num(f[STAIR.cost]), unit: str(f[STAIR.unit]) }];
    });
  const materials = materialRecs.flatMap((r): MaterialRow[] => {
    const f = r.fields;
    const name = str(f[MATERIAL.name]);
    const group = str(f[MATERIAL.group]);
    return name && group ? [{ id: r.id, name, group, cost: num(f[MATERIAL.cost]), price: num(f[MATERIAL.price]), wording: str(f[MATERIAL.wording]) }] : [];
  });
  return { rates, stairs, materials, profiles };
}

// ---------- the quick form (src/lib/quick/plan.ts) ----------

function toProduct(r: AirtableRecord): QuickProduct | null {
  const f = r.fields;
  const rate = num(f[CAT.retail]);
  const name = str(f[CAT.name]);
  if (rate === null || !name) return null;
  const box = num(f[CAT.boxSf]);
  const width = num(f[CAT.widthIn]);
  return {
    recordId: r.id,
    sku: str(f[CAT.sku]) ?? "",
    name,
    rate,
    cost: num(f[CAT.cost]),
    boxSf: box !== null && box > 0 ? box : null,
    category: lookupText(f[CAT.category]),
    widthIn: width !== null && width > 0 ? width : null,
    profile: lookupText(f[CAT.profile]),
  };
}

const skuFormula = (skus: string[]) => `OR(${skus.map((s) => `{${CAT.sku}}='${s.replace(/[\\']/g, "")}'`).join(",")})`;

/**
 * The quick form's choices, each with the prices behind it, from the Quick Quote Choices table.
 * Only active choices whose Rate Card rows and Stair Items are active; a material choice keeps
 * its standard product when the SKU is found.
 */
export async function getQuickForm(): Promise<QuickChoice[]> {
  await requireQuoter();
  const [choiceRecs, card] = await Promise.all([listRecords(QUICK_TABLE, { fields: Object.values(QUICK), filterByFormula: `{${QUICK.active}}` }), getRateCard()]);
  const rates = new Map(card.rates.map((r) => [r.id, r]));
  const stairs = new Map(card.stairs.map((s) => [s.id, s]));
  // Each Rate Card row's swappable material (the glue, 2026-11-06), read exactly as the editor's catalogue reads it.
  const materialOf = new Map<string, QuickPartMaterial>();
  for (const e of buildCatalogue(card.rates, [], card.materials ?? []))
    if (e.kind === "rate")
      for (const c of e.contractors)
        if (c.material) materialOf.set(c.recordId, { group: c.material.default.group, default: { id: c.material.default.id, name: materialWords(c.material.default), price: c.material.default.price, cost: c.material.default.cost }, choices: c.material.choices.map((m) => ({ id: m.id, name: materialWords(m), price: m.price, cost: m.cost })) });
  const skus = [...new Set(choiceRecs.map((r) => str(r.fields[QUICK.standardSku])).filter((s): s is string => Boolean(s)))];
  const productRecs = skus.length ? await listRecords(CATALOGUE_TABLE, { fields: Object.values(CAT), filterByFormula: skuFormula(skus) }) : [];
  const bySku = new Map(productRecs.flatMap((r) => { const p = toProduct(r); return p ? [[p.sku, p] as const] : []; }));

  return choiceRecs
    .flatMap((r): QuickChoice[] => {
      const f = r.fields;
      const group = str(f[QUICK.group]);
      const label = str(f[QUICK.choice]);
      if (!label || !group || !(QUICK_GROUPS as readonly string[]).includes(group)) return [];
      const rateParts = ids(f[QUICK.rateCard]).map((id) => rates.get(id));
      const stairParts = ids(f[QUICK.stairItems]).map((id) => stairs.get(id));
      const sku = str(f[QUICK.standardSku]);
      const product = sku ? (bySku.get(sku) ?? null) : null;
      // A material with a standard product is priced from it (2026-10-22): a Rate Card row linked beside
      // it is a fallback for when there is no product, never a requirement, so a dead link doesn't hide the choice.
      const material = group === "Material";
      // Otherwise a linked row that's inactive or unpriced makes the whole choice unpriceable: leave it off rather than quote part of it.
      if (!(material && product) && (rateParts.some((x) => !x) || stairParts.some((x) => !x))) return [];
      const parts: QuickPart[] = [
        ...rateParts.flatMap((x) => (x ? [{ kind: "rate" as const, recordId: x.id, labourType: x.labourType, spec: x.spec, description: x.wording || `${x.labourType} | ${x.spec}`, contractor: x.contractor, uom: x.uom, rate: x.rate, cost: x.cost, minCharge: x.minCharge, material: materialOf.get(x.id) ?? null }] : [])),
        ...stairParts.flatMap((x) => (x ? [{ kind: "stair" as const, recordId: x.id, labourType: null, spec: null, description: `${x.name}${x.size ? ` (${x.size})` : ""}`, contractor: null, uom: x.unit ?? null, rate: x.rate, cost: x.cost, minCharge: null }] : [])),
      ];
      if (material ? !product && parts.length === 0 : parts.length === 0) return [];
      return [{ id: r.id, group: group as QuickGroup, label, sort: num(f[QUICK.sort]) ?? 999, path: splitPath(str(f[QUICK.path])), suggestMaterial: ids(f[QUICK.suggestMaterial])[0] ?? null, times: Math.max(1, Math.round(num(f[QUICK.times]) ?? 1)), parts, product }];
    })
    .sort((a, b) => QUICK_GROUPS.indexOf(a.group) - QUICK_GROUPS.indexOf(b.group) || a.sort - b.sort || a.label.localeCompare(b.label));
}

/** Catalogue products by record id, for the materials staff picked instead of the standard one. */
export async function quickProducts(recordIds: string[]): Promise<Map<string, QuickProduct>> {
  await requireQuoter();
  if (recordIds.length === 0) return new Map();
  const recs = await listByIds(CATALOGUE_TABLE, recordIds, Object.values(CAT));
  return new Map(recs.filter((r) => r.fields[CAT.active] !== false).flatMap((r) => { const p = toProduct(r); return p ? [[p.recordId, p] as const] : []; }));
}

/**
 * Active catalogue products by exact SKU, case ignored (2026-11-03: a SKU written on the flooring sheet). Keyed by
 * the upper-case SKU asked for. A SKU not found is simply absent: the caller never swaps in another product.
 */
export async function productsBySku(skus: string[]): Promise<Map<string, string>> {
  await requireQuoter();
  const wanted = [...new Set(skus.map((s) => s.toUpperCase().replace(/[^A-Z0-9 ._\-/]/g, "")).filter(Boolean))].slice(0, 4);
  if (wanted.length === 0) return new Map();
  const formula = `AND({${CAT.active}},OR(${wanted.map((s) => `UPPER({${CAT.sku}})='${s}'`).join(",")}))`;
  const recs = await listRecords(CATALOGUE_TABLE, { fields: Object.values(CAT), filterByFormula: formula });
  return new Map(recs.flatMap((r) => { const p = toProduct(r); return p && wanted.includes(p.sku.toUpperCase()) ? [[p.sku.toUpperCase(), p.recordId] as const] : []; }));
}

/** Active catalogue products whose SKU, name or collection contains every word typed. At most 12. */
export async function searchProducts(query: string): Promise<QuickProduct[]> {
  await requireQuoter();
  const words = query.toLowerCase().replace(/[^a-z0-9 .\-]/g, " ").split(/\s+/).filter((w) => w.length > 0).slice(0, 4);
  if (words.join("").length < 3) return [];
  const hay = `LOWER({${CAT.sku}}&' '&{${CAT.name}}&' '&{${CAT.collection}}&' '&{${CAT.brand}})`;
  const formula = `AND({${CAT.active}},${words.map((w) => `SEARCH('${w}',${hay})`).join(",")})`;
  const recs = await listRecords(CATALOGUE_TABLE, { fields: Object.values(CAT), filterByFormula: formula });
  // An exact SKU first (2026-11-17), so typing a SKU in the editor's Materials search finds that product at the top.
  return rankProducts(recs.flatMap((r) => { const p = toProduct(r); return p ? [p] : []; }), query).slice(0, 12);
}

/**
 * What the editor needs to know about the catalogue products on its lines (2026-11-30): box size (the whole-boxes button,
 * 2026-11-17), Category, Width (in) and Install profile (the install-fit check and the wide-plank glue). Read-only; any
 * product, active or not, since a saved line may point at one switched off since. Absent = not found.
 */
export async function productFacts(recordIds: string[]): Promise<Record<string, ProductFacts>> {
  await requireQuoter();
  const wanted = [...new Set(recordIds.filter((id) => /^rec[A-Za-z0-9]{14}$/.test(id)))].slice(0, 100);
  if (wanted.length === 0) return {};
  const recs = await listByIds(CATALOGUE_TABLE, wanted, [CAT.name, CAT.boxSf, CAT.category, CAT.widthIn, CAT.profile]);
  const out: Record<string, ProductFacts> = {};
  for (const r of recs) {
    const b = num(r.fields[CAT.boxSf]);
    const w = num(r.fields[CAT.widthIn]);
    out[r.id] = { boxSf: b !== null && b > 0 ? b : null, category: lookupText(r.fields[CAT.category]), widthIn: w !== null && w > 0 ? w : null, profile: lookupText(r.fields[CAT.profile]) };
  }
  return out;
}

/**
 * One flooring's details for the (i) on its Materials line (Albert, 2026-12-19; src/lib/editor/productInfo.ts). Read only;
 * any product, active or not, since a saved line may point at one switched off since. Null = not found.
 */
export async function productDetails(recordId: string): Promise<ProductDetails | null> {
  await requireQuoter();
  if (!/^rec[A-Za-z0-9]{14}$/.test(recordId)) return null;
  const C = { ...CAT, ...CAT_INFO };
  const [r] = await listByIds(CATALOGUE_TABLE, [recordId], [C.sku, C.name, C.brand, C.collection, C.category, C.boxSf, C.widthIn, C.profile, C.active, ...Object.values(CAT_INFO)]);
  if (!r) return null;
  const f = r.fields;
  const text = (v: unknown) => lookupText(v) ?? str(v);
  const pos = (v: unknown) => { const x = num(v); return x !== null && x > 0 ? x : null; };
  const swatch = (Array.isArray(f[C.swatches]) ? f[C.swatches] : []) as { url?: unknown; thumbnails?: { large?: { url?: unknown } } }[];
  const pic = swatch[0]?.thumbnails?.large?.url ?? swatch[0]?.url;
  const padType = text(f[C.underpadType]);
  const underpad = bool(f[C.underpadIncluded]) ? `Included${padType ? `, ${padType}` : ""}` : padType;
  return {
    recordId: r.id,
    sku: str(f[C.sku]),
    name: str(f[C.name]),
    brand: text(f[C.brand]),
    collection: text(f[C.collection]),
    category: text(f[C.category]),
    materialType: text(f[C.materialType]),
    species: text(f[C.species]),
    colour: text(f[C.colour]),
    grade: text(f[C.grade]),
    widthIn: pos(f[C.widthIn]),
    length: text(f[C.length]),
    thicknessMm: pos(f[C.thicknessMm]),
    wearLayerMil: pos(f[C.wearLayerMil]),
    veneerMm: pos(f[C.veneerMm]),
    acRating: text(f[C.acRating]),
    finish: text(f[C.finish]),
    profile: text(f[C.profile]),
    installMethod: text(f[C.installMethod]),
    underpad,
    waterproof: bool(f[C.waterproof]),
    radiantHeat: bool(f[C.radiantHeat]),
    petFriendly: bool(f[C.petFriendly]),
    warrantyRes: pos(f[C.warrantyRes]),
    warrantyCom: pos(f[C.warrantyCom]),
    boxSf: pos(f[C.boxSf]),
    piecesPerBox: pos(f[C.piecesPerBox]),
    stock: text(f[C.stock]),
    notes: str(f[C.salesNotes]),
    swatch: typeof pic === "string" && /^https:\/\/([a-z0-9-]+\.)*airtableusercontent\.com\//.test(pic) ? pic : null,
    supplierPage: safeLink(str(f[C.supplierPage])),
    priceList: safeLink(str(f[C.priceList])),
    priceDate: str(f[C.priceDate]),
    active: f[C.active] !== false,
  };
}

/**
 * Lightspeed ids of catalogue products by record id (2026-12-06), for a +C/O credit's return sale
 * (src/lib/quotes/coReturn.ts). Read-only. Absent = not found or no Lightspeed id.
 */
export async function productLightspeedIds(recordIds: string[]): Promise<Record<string, string>> {
  await requireQuoter();
  const wanted = [...new Set(recordIds.filter((id) => /^rec[A-Za-z0-9]{14}$/.test(id)))].slice(0, 100);
  if (wanted.length === 0) return {};
  const recs = await listByIds(CATALOGUE_TABLE, wanted, [CAT.lightspeedId]);
  const out: Record<string, string> = {};
  for (const r of recs) {
    const v = r.fields[CAT.lightspeedId];
    if (typeof v === "string" && v.trim()) out[r.id] = v.trim().toLowerCase();
  }
  return out;
}

/**
 * SKU and Lightspeed id of catalogue products by record id (2026-12-06; vault 05_decisions/2026-12-06-co-credit-sku-and-pack-check),
 * for the +C/O credit picker: the SKU shown and searched, the id checked against the job's pack. Read-only.
 */
export type ProductCode = { sku: string | null; lightspeedId: string | null };
export async function productCodes(recordIds: string[]): Promise<Record<string, ProductCode>> {
  await requireQuoter();
  const wanted = [...new Set(recordIds.filter((id) => /^rec[A-Za-z0-9]{14}$/.test(id)))].slice(0, 100);
  if (wanted.length === 0) return {};
  const recs = await listByIds(CATALOGUE_TABLE, wanted, [CAT.sku, CAT.lightspeedId]);
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return Object.fromEntries(recs.map((r) => [r.id, { sku: text(r.fields[CAT.sku]), lightspeedId: text(r.fields[CAT.lightspeedId])?.toLowerCase() ?? null }]));
}

/** Box Size (sf) of catalogue products by record id (2026-11-17). Superseded in the editor by `productFacts()` (2026-11-30). */
export async function productBoxes(recordIds: string[]): Promise<Record<string, number>> {
  await requireQuoter();
  const wanted = [...new Set(recordIds.filter((id) => /^rec[A-Za-z0-9]{14}$/.test(id)))].slice(0, 100);
  if (wanted.length === 0) return {};
  const recs = await listByIds(CATALOGUE_TABLE, wanted, [CAT.boxSf]);
  const out: Record<string, number> = {};
  for (const r of recs) { const b = num(r.fields[CAT.boxSf]); if (b !== null && b > 0) out[r.id] = b; }
  return out;
}
