/**
 * Airtable IDs for the quoting tables in the Bert base. IDs, not secrets.
 * Records are read with returnFieldsByFieldId=true, so renaming a field in Airtable never
 * breaks the app; deleting one does (the page shows the gap rather than guessing).
 */
export const BASE_ID = "appWHOVZ0QCS0xQ3M";

/**
 * The four quote tables. Renamed in Airtable on 2026-10-14 (Albert): what was "Quote Families"
 * is now Quotes (one per opportunity, Q-1234) and what was "Quotes" is now Quote Versions
 * (v1 preliminary, v2 measured, …). IDs did not change.
 */
export const T = {
  quotes: "tbl3UuhjUPzbwRPiN",
  versions: "tblyOBAe7Y2W4Tv2q",
  options: "tbldbVTeelE9fU54o",
  lines: "tblGkT8y8JycWkX5b",
  /** Invoices and Receipts (Albert, 2026-10-30): one numbered document per won project. */
  invoices: "tbl49nHIuyKfaCjEp",
  receipts: "tblUEcr7cypJwZOd7",
  /** App Settings (Albert, 2026-11-10): the switches and dials the Settings page changes. */
  settings: "tblDCRTr3lUDwInOt",
  /**
   * Crew Pages (Albert, 2026-12-10; vault `05_decisions/2026-12-10-crew-pages-app-and-airtable`): one row per installer
   * and job, the page their crew opens at `/w/<signed link>` and its translation cache. Written only by
   * src/lib/crew/store.ts (the Project Week run); read on the customer deployment only by src/lib/crew/load.ts.
   */
  crewPages: "tblokdmuSIdYBmyWd",
} as const;

/** Crew Pages fields (2026-12-10). Key is `<Titan Team id>:<Titan Projects id>`, both 32 hex, no dashes. */
export const CREW_PAGE = {
  key: "fldxVso2EhdtKiicB",
  installer: "fldarl9XaKuP7RJ65",
  language: "fldMnAVGXRPttg1NY",
  page: "fldzOgzCdls9QgyJG",
  translations: "flduKKb8knoeie5OF",
  updated: "fld2UCTDKR7ATjd2N",
} as const;

/** App Settings fields (2026-11-10). */
export const SETTING = {
  key: "fld5RKFS9OkI7nJ4A",
  value: "fldHOU5FPgp63VqrR",
  updatedBy: "fldp3f2B6Z6d4SE8w",
  updatedAt: "fldP3MwQurho6f1HM",
  log: "fldqplfi4XNZEao1A",
} as const;

/**
 * The tables this app may ever write to: the four quote tables (milestone 3) and, since 2026-10-30, Invoices
 * and Receipts; App Settings (2026-11-10); Crew Pages (2026-12-10, the run's crew links only). Nothing else, ever.
 */
export const WRITABLE_TABLES: readonly string[] = [T.quotes, T.versions, T.options, T.lines, T.invoices, T.receipts, T.settings, T.crewPages];

/**
 * The one exception for the Rate Card and Stair Items (Albert, 2026-11-01: typed items on a sent quote are "created
 * for next time use" and "require review"): the app may CREATE a row there, only through `createReviewRecord()` in
 * the client, only switched off and marked Needs Review (`REVIEW_MARKS`), and never update or delete one. The
 * catalogue is never written. Rate Card and Stair Items ids are defined below; the strings are repeated here so this
 * list sits beside WRITABLE_TABLES.
 */
export const REVIEW_TABLES: readonly string[] = ["tblGBGezZfBWhEgmu", "tbltRm9tL6r5brZn2"];

/** Quotes table: one row per quote. Customer fields are display copies; GHL owns them. */
export const QUOTE = {
  legacyId: "fldzAQG3cQOleJ52Y",
  seq: "fldSkqqvTbmpA9oTI",
  quoteNumber: "fld2auo5sktzZwEnc",
  displayName: "fldkmRhIuwTFW4IWz",
  customerName: "fldOShjcS3OIcfuRF",
  firstName: "fldf449CmKjCVgMZM",
  lastName: "fldON7GXfCQwgUZrW",
  phone: "fldWFjH5f48TxQ8c9",
  email: "fldobrsMHsKqAO9xa",
  siteAddress: "fldML5ejPLilqKWIH",
  siteCity: "fldqXqA7N7ufioIQR",
  addressStatus: "fld7OiVXGKP85WSQ2",
  linkStatus: "fldQOCEJX7XJYvw3t",
  projectTiming: "fldTjBuJ9KezNmNOb",
  ghlContactId: "fldeMn6beJXCZLZza",
  ghlOpportunityId: "fld3nW15aOW71NFwi",
  companyCamUrl: "fldbVLfEofje1VUu5",
  folderUrl: "fldjMRYkmz70JbuJq",
  projectNumber: "fld3RVbHUDHJR7SBp",
  notionProjectUrl: "fldKIMbQCupiXuLvA",
  /**
   * The version that is the contract now (2026-10-27): the accepted version, then the newest change
   * sent after it. Its total is what GHL's value and Notion's Value Approx carry. Written by the app.
   */
  contractVersion: "fldQC0eOTE7sZu6OK",
  /**
   * The contract as pointers (2026-10-30): the accepted options, each on a version's frozen copy, with the
   * totals and schedule on the whole. JSON written by the app only (src/lib/contract/model.ts). Blank on a
   * quote accepted before then, which reads Contract Version instead. Contract Version is still written:
   * the newest version on the contract.
   */
  contract: "fldA6EduTlqDnKYXi",
  pipeline: "fldeupuDWQZ0dbXEg",
  notes: "fldnVyjuta6kQjOOf",
  versions: "fldasgos7nsSuqkJh",
  /** 2026-10-27: the Rooms tab's log, JSON written by the app only (src/lib/rooms/log.ts). Nothing prices or checks from it. */
  rooms: "fldSzknHoePiGjWoU",
  /** 2026-11-07: the Follow up page's state, JSON written by the app only (src/lib/followup/plan.ts, src/lib/quotes/followup.ts). */
  followUp: "flde4OVCLXx5wCjH3",
  /** Payment requests sent from All quotes (2026-11-27), a JSON list written only by src/lib/quotes/paymentRequest.ts. */
  paymentRequests: "fldAnxTLq6ZwbHsii",
  /** 2026-10-28: photos of the stair site sheet, uploaded from the Site sheet tab. Attachments, app-written only. */
  siteSheetPhotos: "fldVyJRpAY5Mr8Obn",
  /** 2026-10-28: what was read from the site sheet and what staff checked, JSON (src/lib/sitesheet/sheet.ts). */
  siteSheet: "fldDmKVwRWRZ6tsEc",
  /** 2026-11-03: what was read from the Flooring Site Sheet and what staff checked, JSON (src/lib/floorsheet/sheet.ts). App-written only. */
  floorSheet: "flduz7gPcqgWmi2VE",
  /** 2026-11-23 (Albert): the Lightspeed and Hike customer ids, JSON written by src/lib/quotes/pos.ts only. */
  posCustomers: "fld1My7nMpau0sqKa",
  /** 2026-11-03: the Flooring Site Sheet photos that were read, copied from CompanyCam. Attachments, app-written only. */
  floorSheetPhotos: "fldU4W8cXXqVpi1Is",
  /**
   * 2026-11-03 (Albert): a short staff-only label, "Unit 1204 · kitchen + hall", shown under the customer on All
   * quotes so several quotes for one customer at one address can be told apart. Never in the customer copy.
   */
  description: "fldEZNhUAPfh3U97x",
  /**
   * Building Type (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-building-type-field): House, Townhouse, Condo /
   * Apartment or Commercial, required on the new-quote screen and editable in the quote header. The first-day text reads it.
   */
  buildingType: "fldXyiQiCkkB1Ncn9",
  /** 2026-11-04 (Albert): contractor payout cards, JSON written by the app only (src/lib/payout/cards.ts). Labour only. */
  payouts: "fldKyEJcSb5yhclaD",
  /** 2026-11-04: each payout card image as pushed to the job's CompanyCam project. Attachments, app-written only. */
  payoutCards: "fldPJSJKTm5D0MPLz",
  /**
   * 2026-12-17 (Albert: "an additional manual upload in the attach files"; vault
   * 05_decisions/2026-12-17-quote-attach-upload-and-quote-pdf): files staff uploaded to email to the customer, PDF, JPG
   * or PNG. Attachments, app-written only (src/lib/files/quoteFiles.ts); served by a signed `/d/u…` link.
   */
  customerAttachments: "fldZ9m5WFtP7grohc",
  /**
   * 2026-12-10 (Albert; vault 05_decisions/2026-12-10-special-instructions-panel): the Instructions tab's Special
   * Instructions for installers (line notes, manual items, pinned photos), JSON written by the app only
   * (src/lib/instructions/model.ts). Staff-only: read by the Project Week run, never by the customer copy.
   */
  installerInstructions: "fld7BoaEtRDXbRLue",
  /** 2026-10-30: the quote's invoice or receipt (the inverse links of Invoices → Quote and Receipts → Quote). */
  invoices: "fldYN32jS4YqbfBFf",
  receipts: "fldpnMqQnH8ipaWTT",
  /**
   * Delete quote, project and opportunity (Albert, 2026-12-01; vault 05_decisions/2026-12-01-quote-delete-quote-project-opportunity):
   * ticked, the quote is hidden everywhere (the client's reads skip it) and its links stop working; untick to bring it
   * back. Written only by src/lib/quotes/deleteQuote.ts, with a dated line in Deleted Log of what was removed elsewhere.
   */
  deleted: "fldPjHHrkUu91Mi8v",
  deletedLog: "fldZ99qZF1udOPXIn",
} as const;

/** Quote Versions table: one row per version of a quote. */
export const VERSION = {
  label: "fld0Ahq1ydIdBTyHb",
  version: "fldvZo1lss1aYrzxu",
  status: "fldkPrMJXkkJyKPIE",
  basis: "fldRpkmNhPmwKXK1y",
  showHst: "fldGVuwi6PUAKNz78",
  validUntil: "fldHv3BsyS5XfOjqT",
  sentAt: "fldVMuWtrCG1RSeS5",
  notes: "fldgjbZ6qzH4SiQ1E",
  quote: "fldvNuCszkwy0gB8o",
  lines: "fldCmBh6M92eJoVTW",
  options: "fldGHuPGdZ1zbUmeF",
  discountRate: "fldiQXF2LNtK5Auix",
  /** 2026-10-22: why the discount was given, in the customer's words; prints beside the Discount row. */
  discountReason: "fldD60VsOq8Ob2atE",
  /** 2026-10-22: Itemised Pricing. Unticked (the default) = lump sum, one price for the project; ticked = unit prices and line amounts. */
  itemised: "fldCOPt8yqlgd8sJf",
  /** The version this one replaced (Save as new version). */
  supersedes: "fldPJSJz7AWEBdyRD",
  /** Airtable's own guard (formula): text when a preliminary must not be sent because a measured version exists. */
  sendBlock: "fld0Rr4cYWdLIPhgI",
  /** Sending (2026-10-15): the customer link's secret, the frozen customer copy, and who sent it how. */
  customerToken: "fld1fHEStYhiWXIp8",
  customerCopy: "fldolHclfZEvpNfVD",
  sentBy: "fld9H5ufunLFG5Tak",
  sentTo: "fldC6n0ROmUBqL7pw",
  /**
   * Who worked on the version (2026-10-22, Albert: "editing and saving should have a history of the
   * person working on the file"): the signed-in person who created it, who last saved it and when,
   * and an append-only log, one line per save or send. Written by the app only.
   */
  createdBy: "fldyHhdyjLMds9x0H",
  lastEditedBy: "fldhfKZGSX2R9AiiM",
  lastEditedAt: "fldRCdXB6ehz1Nkqk",
  editLog: "fldvoKc0aiv9xktcg",
  /** 2026-10-27: the payment schedule as JSON (src/lib/pricing/schedule.ts); blank = 35 / 35 / balance. */
  paymentSchedule: "fldz0pG0gxLgzIs7p",
  /** 2026-11-30: the bundle discount as JSON (src/lib/pricing/bundle.ts); blank = none. */
  bundle: "fldMKi5vwMXZekxhq",
  /**
   * Acceptance (2026-10-27): the record of the customer's yes, as JSON (src/lib/accept/plan.ts), the
   * option it was for, and the day. Written once, by the app, when the version becomes Accepted.
   */
  acceptance: "fldsqfGVC27KQd4lW",
  acceptedOption: "fldglEl68TZ2XJdWp",
  acceptedAt: "fldPf4Ks6UHCdaPTA",
  /** 2026-10-27: 1, 2, … on a version made with Make a change after acceptance; blank on an ordinary version. */
  changeNo: "fldZNj3La4y8dJY3Z",
  /**
   * Open tracking (Albert, 2026-10-27): the customer's link reports each open and each PDF download
   * from its page, through the staff app's /api/activity (src/lib/quotes/activity.ts). Counts, first
   * and last open, and an append-only Activity Log ("2026-10-27 14:03 · opened · iPhone"). First Open
   * Noted At and Summary Noted At stamp the two GHL comments so each goes once; Track Activity is set
   * on send, so versions sent before tracking never get a summary.
   */
  openedCount: "fldDukIf4PJI1jdSu",
  firstOpenedAt: "fld7KIM7LSXLP8zQA",
  lastOpenedAt: "fldQrz6iQ0xlkh2rt",
  pdfDownloads: "fldXZ5JYXO0H90Kn6",
  activityLog: "fldoCliOvKWW3FlQL",
  firstOpenNotedAt: "fldnYRsV8IQiqaJMJ",
  summaryNotedAt: "fldsrd6yHGpXCYHlf",
  trackActivity: "fldOXliSwNNIRRALZ",
  /** Time spent (2026-11-28; src/lib/activity/time.ts): the customer's on the link, and staff's in the editor. JSON + minutes. */
  customerViewTime: "fldowlBLvzT38FDTK",
  customerMinutesViewed: "fldcyOTZOzRW8kknH",
  staffTime: "fldPofWCwlUybo7xl",
  staffMinutesBeforeSend: "fldxP1Yjxqkx4saFV",
  /** Ticked with its quote's Deleted (2026-12-01): the version is hidden and its customer link 404s. */
  deleted: "fld7Gay1cE9OjfYGg",
} as const;

export const OPTION = {
  name: "fldCHIOvfWzmfS4vL",
  description: "fldlFCZXTxESWL8KB",
  sortOrder: "fldqiHTiJqZhNpGlk",
  recommended: "fldslboCP3IZCEhJj",
  /** Standard / Premium (2026-10-16): Premium prices the option's labour at the card rate +15%. */
  serviceLevel: "fld7emrZTif7sChk8",
  /** The contractor picked for the whole option (2026-10-16), a Rate Card Contractor name. Sets cost only. */
  crew: "fldAclqYwusXAlizF",
  /** 2026-10-22: what the customer sees in place of the option's Private section (one rolled-up row); blank = "Additional work". */
  privateLabel: "fldBYBPfe6bcSdsQD",
  /** Flooring / Stairs (2026-10-28): a customer accepts at most one option of each. Blank = from the lines. */
  scope: "fldSJma4kK5YZn8P0",
  /** 2026-10-30: Main floor / Upstairs / Basement / Main stairs / Basement stairs; one option per Part is taken. Blank = the scope. */
  part: "fldJCihXClTHJR9Az",
  /** 2026-10-30: kept on the quote, left off what the customer is sent. */
  notOffered: "fldBXH91HUa5kMsQ4",
  /** 2026-11-06: the "install/material" square feet a person OK'd outside the 10-15% band (src/lib/quotes/sqftCheck.ts). */
  sqftOk: "fldPhmJ3nlqRbN16x",
  /** 2026-11-04 (Albert): Charge HST for this option only, "Charged" / "Off"; blank = the version's Show HST. The option's HST formula reads it. */
  chargeHst: "fldabPO6MNY8i4NjM",
  /** 2026-11-26 (Albert): this option's own payment schedule as JSON (src/lib/pricing/schedule.ts); blank = the version's, else automatic. */
  paymentSchedule: "fldy0P3XMEBLksTZJ",
  /** 2026-11-26 (Albert): flooring choices. Options that are one option offered in several floorings share this key. */
  choiceGroup: "fldQwEJwvP0XnyT4t",
  lines: "fldYmOczi2hNUldJU",
  /** The version this option belongs to; emptied, never deleted, when the option is removed. */
  version: "flduprOIp2Z5Z6JcG",
  // Airtable's own rollups/formulas, read only to show the parity check.
  preDiscount: "fldBTYJKRLPbCkuWw",
  cost: "fldOfXmrlI9Kkh5RF",
  discount: "flditLXPBk6OZHKmN",
  subtotal: "fldIW8a0q6C9wTR2P",
  profit: "fldzpJCHZRAsYoaft",
  marginPct: "fldK84tuL3C0lpVIU",
  hst: "fld8g2GA01hi61gMA",
  total: "fldWOoereqWe2BDBh",
  payment1: "fldsTtqVb0GO4Dx0D",
  payment2: "fldtbc3V5w2jKbWoo",
  paymentFinal: "fld97vzuzezJqcLjm",
} as const;

export const LINE = {
  /** Primary field: a short name for the row in Airtable's own grid. */
  label: "fld5HNeCqalHUg5RD",
  lineType: "fldO97Rvu3klZxv6z",
  section: "fldwnlPh9z5Tt3w79",
  sortOrder: "flds1Vp3RhbjWhU7R",
  area: "fldhrdklHPWAnuDtn",
  qty: "fldleEE3dx1biWQdZ",
  uom: "fldscUQhu6TFM78DK",
  waste: "fldKoT5NHBtDtDcyz",
  unitPrice: "fldxtw912i4r310LB",
  unitPriceSnap: "fldAlvYWmm81UGJlx",
  unitCostSnap: "fldAihbNToePyOSWF",
  minChargeSnap: "fld1DbqT1YgygkSZb",
  manualCost: "fldV76miZBNkp308Z",
  costOverride: "fldCbFSZOcHtBRXbg",
  clientNote: "flduFJN9sMhFgvim7",
  include: "fldODrvxNHlLz5UoQ",
  rateItem: "fldpl8V8mmqZI4PfG",
  rateLaborType: "fldi7WLWqNYcqWZuN",
  rateSpec: "fld23EpiOraWWexlL",
  stairItem: "fldHLNdWOwGBCyl0b",
  product: "fld3mukkZxpqaMXcN",
  description: "fldQXq4uPhVV1oO1O",
  contractor: "fldN5I9ZqWDH1IYGj",
  option: "fldfvQS0ZV3Xls8DN",
  /** The version this line belongs to (Quote Versions.Lines reads it). */
  version: "fldToFEW9FfhPXrfg",
  /** Typed wording; when blank, `description` (a formula) falls back to the Rate Card / Stair Item name. */
  descriptionOverride: "fldAdkBeY59oOSPNh",
  /** Materials lines only (2026-10-16): ticked = no HST on this material. Other sections follow Show HST. */
  noHst: "fldq8sPfy3iaBFJu5",
  /** 2026-11-26: the flooring line that differs between an option's flooring choices; every other line is shared. */
  choiceLine: "fldiC59rGgwg3RZt0",
  /**
   * 2026-11-30 (Albert): a short key shared by an Install line and the Materials lines tied to it (Install Link, text).
   * The install's square feet flow to its materials, and a material's type must fit its install. See src/lib/editor/links.ts.
   */
  installLink: "fld9y35zhW94TcI9M",
  /** 2026-11-30: ticked = the app moved this install to Nail + Glue Assist because its flooring is 7 in or wider. */
  glueByWidth: "fldbga2mbK7bWEV2Q",
  /**
   * 2026-11-30 (Albert: the standard material "can be in different lines with different prices as they represent different
   * skus"): which flooring a flooring-choice line is, so it is recognised in every combination. Text, app-written.
   */
  choiceKey: "fldnwypmeDUPCx4hP",
  /** 2026-12-01 (Albert): the sf per box typed on a line when the catalogue's is wrong; blank = the catalogue's. */
  boxSf: "fldDLTyuziYHesg4t",
  /** 2026-12-02 (Albert): what a +C/O line is (Work, Credit, Discount); blank = not from a +C/O. See src/lib/costs/kinds.ts. */
  changeKind: "fldfRx2SZLB0zfUnu",
  /** 2026-12-02 (Albert): a Materials line's source (Stock, Outside); blank = the rule in src/lib/costs/external.ts. */
  bought: "fldWDcU53I9EsH86a",
  /** 2026-10-16: the Install Material picked for a Rate Card line; its price and cost are in the snaps. */
  installMaterial: "fldLHVDiQWa3lOIcq",
  /** 2026-11-06: lookup of the Rate Card row's Material Group; with no Install Material, the glue isn't picked yet. */
  rateMaterialGroup: "fldBmdSxgPuEI59Vd",
  /** 2026-11-06: the glue's typed price and cost per unit; Unit Price / Cost Override hold method + glue. */
  materialPrice: "fldb42mmb4FyjX8s6",
  materialCost: "fld69rEXAxRZyzuO0",
  /**
   * 2026-12-06 (Albert): the contractor picked on a typed line (text, a Titan Team name). `contractor` above is a lookup of
   * the Rate Card row, so a typed line keeps its own here. Its Material Unit Price / Cost hold the material, as above.
   */
  typedContractor: "fldPRVsC1WKDMt0s7",
  /** 2026-12-06 (Albert): a typed line's note / source for its cost (long text). Staff only, never in a customer copy. */
  typedCostSource: "fldkeeUMuPFRQ61j9",
  /** Installer Note (2026-12-10, Special Instructions): a staff-only note on the line for the installer; never in a customer copy. */
  installerNote: "fldhAZfkmdF6DowGE",
  /** 2026-10-20: the Stair Profiles row a preliminary's staircase line was priced from. */
  stairProfile: "fldx3bE8kRnoGRRwu",
  /** 2026-11-01: a typed line on a sent quote, matched to or saved as a Rate Card / Stair Items row for review. App-written. */
  customRateItem: "fldliwYLyyjA6ZjZQ",
  customStairItem: "fldWFwcybcdL2mnfN",
  /** 2026-10-28: lookup of the Stair Item's Category, for grouping the Stairs section. Read only. */
  stairCategory: "fldSFOxH6jcSqDxLL",
  /** 2026-11-02: lookup of the Stair Item's Customer Wording; the customer copy merges lines that share it. Read only. */
  stairWording: "fldbhcMQLCGVMq3XC",
  /** 2026-11-04: lookup of the Stair Item's Unit; a line saved with the old default "piece" reads it instead. Read only. */
  stairUnit: "fldvdBLzLNIHlOOHO",
  // Airtable's own per-line results, read only for the parity check.
  lineTotal: "fldtr6qmdjmWc1YFM",
  lineCost: "fld64HUgwqcRso3Br",
} as const;

export const airtableRecordUrl = (table: string, record: string) =>
  `https://airtable.com/${BASE_ID}/${table}/${record}`;

/**
 * Quote Settings: one row, read only. Online Acceptance is the switch for accepting quotes (Albert,
 * 2026-10-27): ticked = on, unticked = off everywhere at once, with no redeploy.
 */
export const SETTINGS_TABLE = "tbl87nxBec8uKta8V";
export const SETTINGS = {
  onlineAcceptance: "fldTFU2lpwpqrWTrv",
} as const;

/**
 * Terms Versions, read only: one row per saved version of the Project Expectations Word doc, made by
 * Make ("Project Expectations → PDF", 2026-10-27) and never edited, so what a customer agreed to
 * never changes underneath them. The newest by Modified At is the one a customer agrees to today.
 */
export const TERMS_TABLE = "tblYN4djj4SmQWvkJ";
export const TERMS = {
  name: "fldGtf9hRLteG4H4i",
  modifiedAt: "fldLwcbjCbaPEvJqC",
  pdf: "fldLT70qt6VSG54Iq",
  sourceFileId: "fld0DByOwla08481v",
} as const;

/**
 * Company Files, read only (2026-11-23): one row per save of a file in OneDrive `TITAN FILES/Warranty and Insurance`,
 * made by Make "Warranty and Insurance -> Company Files" (5062776) and never edited after, except Hidden, which Albert
 * ticks to pull a row from the app. Read by src/lib/files/live.ts.
 */
export const COMPANY_FILES_TABLE = "tbl9eTGa4RM7DLUeB";
export const COMPANY_FILES = {
  name: "fldaawFgSlMA7wdbV",
  fileName: "fldvoezuzbkRF9ife",
  modifiedAt: "fldfJM0PT9OmBkPfQ",
  sourceFileId: "fldu1JdyUDbdNryE4",
  pdf: "fldfVbYxhHWv0b9O5",
  hidden: "fldBZKqShvJT50Rb6",
  /** The OneDrive folder (2026-12-07): blank = Warranty and Insurance, "Product Specs" = spec sheets (Make 5091983). */
  folder: "fldoYTLOasYsF4EgV",
} as const;

export const RATE_TABLE = "tblGBGezZfBWhEgmu";
export const RATE = {
  laborType: "fldawNJcW3bbKnCp8",
  spec: "fldVYJ1psh6cfrNhG",
  contractor: "fldm8lMxWDE4rF44O",
  uom: "fldJvK2PyDAdTkIn9",
  rate: "fldVKBNdPycTVFUgH",
  totalCost: "fldD18VKUPrcLtRTP",
  minCharge: "fldheQ38Y9S1myfWo",
  defaultWaste: "fldO2w5Frt7Q2QeTj",
  active: "fld2ZHDbhu8PYIJFe",
  /** 2026-10-16: the Install Materials group this job's material swaps within; blank = no swap. */
  materialGroup: "fldskxNatiyqheLSd",
  /** 2026-10-16: the Install Material a line starts with, added on top of the Titan Rate and Total Cost (labour only, 2026-10-28). */
  defaultMaterial: "fldKoeawws0YkMo78",
  // Written only when the app creates a row for review (2026-11-01, `createReviewRecord()`).
  rateKey: "fld4Di8ZJG9hoYg26",
  laborCost: "fldnkv18xLCBdSQMW",
  materialCost: "fldbF5AXtXeyk6VWl",
  /** Import Status: OK / Needs Review. A row the app makes is always Needs Review. */
  importStatus: "fldt43qJAQUirdaQ7",
  productNote: "fldttQIgxw4WpiGec",
  /** 2026-11-06: how a line names this work, staff and customer alike; blank = "Labor Type | Specification". */
  wording: "fldOUi7gGpzh0eGjC",
  /**
   * 2026-11-28: the row a new contractor's row was copied from (`createContractorRow()`). While the copy is Needs Review,
   * an Airtable automation keeps its rates on the source's ("Rate Card: Needs Review copies follow their source").
   */
  copiedFrom: "fldSdLuEIfSRicRyC",
} as const;

/** Install Materials (2026-10-16), read-only: what a Rate Card job's material can be swapped for. */
export const MATERIAL_TABLE = "tblyljyGUu6lexd2g";
export const MATERIAL = {
  name: "fldCDrRgRpJYeqY63",
  group: "fldJOxaEfw9HI9KC0",
  cost: "fldcSDm7iSlX6u9ZA",
  price: "fldlWjoshIgciIxIy",
  active: "fldK9CMq2NQfVi2L9",
  /** 2026-11-06: how a line and the glue choices name this material; blank = Name. */
  wording: "fldOo2QfHYm7Tet6X",
} as const;

/**
 * Stair Profiles (created 2026-10-20): one row per staircase on the preliminary's dropdown, with
 * the stair type and method the customer description is written from, six links to Stair Items and
 * the preset counts they are multiplied by (2026-11-02: the preliminary adds those Stair Item lines;
 * the stored price and cost are the old GHL figures, read only for lines made before). Read-only here.
 */
export const PROFILE_TABLE = "tblyRK2dJf4in5NW0";
export const PROFILE = {
  name: "fld7ADLJHKax2reWx",
  stairType: "fldf2CphffH6hIGSQ",
  method: "fld9kfFNAmCycehXK",
  steps: "fld5kQiQQLYUrBg0h",
  active: "fldUHwprPSCOCY9RK",
  sort: "fldTYCChkMwsqolSH",
  perStep: "flds7wtg7wPOrdsU7",
  perStaircase: "fldlQUdGb6ZJ6MTMR",
  perOpenSide: "fld2akp8oQoqfSWKY",
  perHandrailFt: "fld4SlG2nrbJvfYcr",
  perSpindle: "fldUjDQvUIjYB6VHr",
  perPost: "fld56yJLtiGsBdlU4",
  /** 2026-11-02: each step type's own piece; Per step is what every step gets. */
  perBoxed: "fldzREAhou4bs6LQN",
  perCurved: "fldgHYbd2Rnbv9Tlv",
  perNosingFt: "fldivcgjfcsAiqAoz",
  perLanding: "fldLKs273JkUcQ0Jw",
  /** 2026-11-02: what the preliminary's staircase assumes beyond its steps; blank = 0. */
  presetBoxed: "fldRLTaiLL5gk3B2i",
  presetOpenSides: "fldixLY9XBGwkCml5",
  presetCurved: "fldnjlU1PRNZeTyK8",
  presetHandrailFt: "fldeiaYVi2IIpd37c",
  presetNosingFt: "fldofXtjKqsNrNwDM",
  presetLandings: "fldpijJx6Q3E2UfDU",
  presetSpindles: "fldrqXaGxmJM4rZHI",
  presetPosts: "fld377QxIdjw4DqGs",
  /** 2026-11-07 (Albert): the one Stair Item (category Stair Profile) the quick form adds for this staircase. */
  standardItem: "fldV3zSorthG3EFkf",
} as const;

export const STAIR_TABLE = "tbltRm9tL6r5brZn2";
export const STAIR = {
  name: "fld8SLwwaodFia9PL",
  category: "fldOxeVyLo8XHV9zV",
  size: "fldrU1r8MKJzzLL1P",
  rate: "fldPFjFyKzHu0nxYx",
  /** Labor Cost. A Stair Item's cost is this plus Material Cost (2026-10-31), as Airtable's own Profit formula has it. */
  cost: "fldX96S7DulWrGjUC",
  materialCost: "fldmD89fOLP8N6L9I",
  active: "fldZwEDirc4fNjRIm",
  note: "fldSnyFju6GA8vBZZ",
  /** Review Status (2026-11-01): OK / Needs Review. A row the app makes is always Needs Review. */
  reviewStatus: "fldtGHMDHiTMc3uS4",
  /** Unit (2026-11-04, Albert): steps / sets / ft / pcs; blank = the number only (stringers, landings, complex handrail). */
  unit: "fldy34aSI7uThd0p5",
} as const;

/** What every row the app creates in a review table must carry (2026-11-01): switched off and Needs Review. */
export const REVIEW_MARKS: Readonly<Record<string, readonly (readonly [string, unknown])[]>> = {
  tblGBGezZfBWhEgmu: [
    ["fld2ZHDbhu8PYIJFe", false],
    ["fldt43qJAQUirdaQ7", "Needs Review"],
  ],
  tbltRm9tL6r5brZn2: [
    ["fldZwEDirc4fNjRIm", false],
    ["fldtGHMDHiTMc3uS4", "Needs Review"],
  ],
};

/**
 * A new contractor's Rate Card row (Albert, 2026-11-28: "once it saves it creates the Titan Team Row and Selects in
 * Airtable with the copied rates from the line item"): a copy of a row that is already on the card, so it is switched
 * ON (the person is on the quote now), marked Needs Review, and points at the row it came from.
 */
export const COPY_MARKS: readonly (readonly [string, unknown])[] = [
  ["fld2ZHDbhu8PYIJFe", true],
  ["fldt43qJAQUirdaQ7", "Needs Review"],
];

/**
 * Quick Quote Choices (created 2026-10-15): one row per choice on the quick, preliminary form.
 * Read-only here. Each choice points at Rate Card rows, Stair Items or a catalogue SKU; prices
 * are always read from those, never stored on the choice.
 */
export const QUICK_TABLE = "tbld59a6L9SitP0wa";
export const QUICK = {
  choice: "fldFyolLOohvDtYJv",
  group: "fldvhNhq35uLpfevx",
  rateCard: "fldBgMA3pI8xyqujw",
  stairItems: "fldjheShInlh7A8OE",
  standardSku: "fld1gO7oLmBsxOpc2",
  times: "fldcjNeNpoUhgzdoX",
  sort: "fld7L4cwcyMS8pZHG",
  active: "fldlu05SAWQ2wj7qm",
  needs: "fldTEn9j8KzrJDeQX",
  /** 2026-11-06: the waterfall, parts split on " > " ("Solid Hardwood T&G > Full gluedown"); blank = its own chip. */
  path: "fldtooWZybh3XscTb",
  /** 2026-11-06: an Install choice's suggested Material choice (a link to this table); blank = no material to start. */
  suggestMaterial: "fldRPmoMoex1e20wd",
} as const;

/** The Master Flooring Catalogue, read-only: material prices for the quick form. Ids from platform-settings/airtable.json. */
export const CATALOGUE_TABLE = "tblfLXD3zkSdNQGbS";
export const CAT = {
  sku: "fldx3byCOht5HbKmH",
  name: "fldPSbURaP3wp0Tce",
  brand: "fldUnNZptVhSQYp4h",
  collection: "fldL8miCdB55TWmfJ",
  cost: "flduJqOhE4YuX3Bmq",
  retail: "fldpH6d7GlytLLh7Q",
  /** Box Size (sf): square feet in one box (2026-11-17, shown beside a product in the pickers). */
  boxSf: "fldFXyeHxIVYjWM4R",
  active: "fldPsKISM495IjaWU",
  /**
   * 2026-11-30 (Albert): what a material is and how wide, so a material can only be linked to an install it fits and a
   * plank 7 in or wider gets glue. Category (LVP, Engineered hardwood…), Width (in), Install profile (T&G, Click…).
   */
  category: "fldPPKZFhN91SDDbI",
  widthIn: "fldb9VH0GrYL2y8OK",
  profile: "fldAxs1u4wam2TuNe",
  /** 2026-12-06: the product's Lightspeed id, so a +C/O credit can park the return sale (src/lib/quotes/coReturn.ts). */
  lightspeedId: "fldQhbI35Ng2ZxNKL",
} as const;

/**
 * 2026-12-19: more of the catalogue, for a flooring's details behind the (i) on its Materials line
 * (src/lib/editor/productInfo.ts). Read only, one product at a time. Kept apart from CAT so searches don't fetch it.
 */
export const CAT_INFO = {
  materialType: "fldIM2DCPpSon7A3J",
  species: "fldvWLfeSvsMnd1vL",
  colour: "fldNTc3qponIjsNLV",
  grade: "fld42aGNM67nKH2hp",
  length: "fldnx613WYktJTVpT",
  thicknessMm: "fldEevOqBS3QngAGu",
  wearLayerMil: "fldM0h6glmExHSWwH",
  veneerMm: "fldT6pX7eAeneU6Ez",
  acRating: "fld6d4PhPa1yZBKoZ",
  finish: "fldo6Em81uoydl9Jj",
  installMethod: "fldRbQwtrXcKNYZo4",
  underpadType: "fld66Qq8UteH8kNeh",
  underpadIncluded: "fldVhtPuaLy2v6nXS",
  waterproof: "fldzCXqsqj6kwSiOk",
  radiantHeat: "fld9QVoh2IdPqTGlh",
  petFriendly: "fldtm2O7rcdJ52sBy",
  warrantyRes: "fldpDLLqVkhMrU9QN",
  warrantyCom: "fldkMjKlwCoGWNPbF",
  piecesPerBox: "fldjznD2AfUlFXqan",
  stock: "fld0sft4ZRTMHt5Hi",
  salesNotes: "fldm06jdSIM9o3PXI",
  swatches: "fldbRlqkxa7hp7quH",
  /** The supplier's page for the product, and their price list (a PDF link), both URLs. */
  supplierPage: "flduFw93z4YwnOA3I",
  priceList: "fldEmZtBFeNQcVa0I",
  /** The price list's Effective Date (2026-12-19), a date field: YYYY-MM-DD. */
  priceDate: "fld67650y8QClqoMc",
} as const;

/**
 * Invoices and Receipts (Albert, 2026-10-30): the same fields in each table. `seq` is Airtable's autonumber and
 * `number` its formula (INV- & 82570 + Seq; R- & 10244 + Seq, REC- after the cut-off of 2026-12-09), so a number is never chosen by the app and never
 * reused. The app writes the rest; nobody deletes a row.
 */
export const INVOICE = {
  seq: "fldc97YfvLuRsm5eq",
  number: "fldXKMoP8K1U6fVlQ",
  quote: "fldfnxVbAyfwQdS6Y",
  contractVersion: "fldUFdUNrCJt41HYo",
  issuedAt: "fldMIvQFcn6NAlvW6",
  issuedBy: "fldNN2AiG5ijeqtBP",
  snapshot: "fldXsZHXszEJBb1o6",
  lastSentAt: "fld7j32RWQiI9MSNO",
  sentTo: "fldOfWaoSeGAJ1ngb",
  log: "fld1rTqHl5jxCEU48",
} as const;

export const RECEIPT: typeof INVOICE extends Record<infer K, string> ? Record<K, string> : never = {
  seq: "fldfm20LwWNofIJhC",
  number: "fldqMqUW6TrqFgMiO",
  quote: "fldi5FxFy7Z5WXXyh",
  contractVersion: "fldubZqsoQGWqVQlg",
  issuedAt: "fldnMd6MCcYRqptNk",
  issuedBy: "fldW1GUYQZadK7aQw",
  snapshot: "fldojAX1r4clYjcDG",
  lastSentAt: "fldWlp3pYLqRd6grg",
  sentTo: "fld1DQ3cH89sIyaHD",
  log: "fldvvVPnn6JDaYpS7",
};
