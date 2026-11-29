import { JobFilesButton } from "@/components/JobFilesButton";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AcceptedCard, AcceptForCustomer, ChangeCard, PutOnContract } from "@/components/AcceptStaff";
import { AddressScan } from "@/components/AddressScan";
import { BillingCard } from "@/components/BillingCard";
import { Analysis } from "@/components/Analysis";
import { CompanyCamPhotos } from "@/components/CompanyCamPhotos";
import { ConversationDrawer } from "@/components/Conversation";
import { CustomerCard } from "@/components/CustomerCard";
import { Financials } from "@/components/Financials";
import { LinkJob } from "@/components/LinkJob";
import { OptionSheet } from "@/components/OptionSheet";
import { PayoutCards } from "@/components/PayoutCards";
import { Rooms } from "@/components/Rooms";
import { SiteSheetTab } from "@/components/SiteSheet";
import { SendQuote } from "@/components/SendQuote";
import { sendCardData } from "@/lib/quotes/sendCard";
import { TopBar } from "@/components/TopBar";
import { airtableRecordUrl, T } from "@/lib/airtable/fields";
import { requireQuoter } from "@/lib/auth";
import { optionHst, optionTotals, parityDiffs } from "@/lib/calc";
import { money, pct } from "@/lib/format";
import { jobChoices } from "@/lib/quotes/link";
import { billingState } from "@/lib/quotes/billing";
import { firstOpenOption, partKey, scheduleLines, scopeGroups } from "@/lib/quotes/scope";
import { loadContract } from "@/lib/quotes/contract";
import { contractParts } from "@/lib/contract/model";
import { fromWords } from "@/lib/quotes/group";
import { getQuote, getRateCard, measuredOutOf, otherVersionsOf, acceptedVersionOf, workingDraftOf } from "@/lib/quotes/load";
import { EditorClient } from "@/components/editor/EditorClient";
import { settings } from "@/lib/settings/settings";
import { swapSource } from "@/lib/change/swap";
import { fingerprint, preliminaryLocked } from "@/lib/quotes/savePlan";
import { isLocked, looksForWorkingDraft, quoteHref, screenFor } from "@/lib/quotes/screen";
import { PinOffset } from "@/components/PinOffset";
import { sheetReaderOn } from "@/lib/quotes/sitesheet";
import { parseStored } from "@/lib/sitesheet/sheet";
import { refreshFromGhl } from "@/lib/quotes/refresh";
import { loadCompanyCam } from "@/lib/quotes/companycam";
import { customerView } from "@/lib/view";
import { QuoteDescription } from "@/components/QuoteDescription";
import { fromQuote } from "@/lib/editor/model";
import { previewCopy } from "@/lib/quotes/send";
import { acceptedWhen, addOnsOf, picksOf } from "@/lib/accept/plan";
import { acceptReadiness } from "@/lib/accept/staff";
import { termsLabel } from "@/lib/accept/terms";
import { ghlOpportunityUrl } from "@/lib/ghl/ids";
import { logEntries } from "@/lib/quotes/history";
import { HistoryPanel } from "@/components/QuoteHistory";
import { optionSchedule, optionTitle, partOf } from "@/lib/send/copy";
import { choicesOf, isFollower, staffName } from "@/lib/editor/choices";
import { parseRooms } from "@/lib/rooms/log";
import { defaultOptionIds, parsePayouts, payoutCandidates } from "@/lib/payout/cards";
import { loadPayees } from "@/lib/quotes/payouts";
import { QuoteTabs } from "@/components/QuoteTabs";
import { SEND_ORDER, startTab, tabsFor } from "@/lib/phone/tabs";
import { Ph } from "@/components/Ph";
import { OptionPicker } from "@/components/OptionPicker";
import { BlendFinancials, BlendSheet, BlendTick } from "@/components/Blend";
import { MoneyStrip } from "@/components/MoneyStrip";


export const dynamic = "force-dynamic";
export const metadata = { title: "Quote" };

export default async function QuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ opt?: string; swap?: string; copy?: string; all?: string }>;
}) {
  const email = await requireQuoter();
  const { id } = await params;
  const sp = await searchParams;
  const { opt } = sp;
  const loaded = await getQuote(id);
  if (!loaded) notFound();
  // One screen for a quote (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-one-screen`): an ordinary version
  // that has gone out opens the draft already being worked on, if there is one (One working quote, 2026-10-30).
  if (screenFor(loaded) === "editor" && looksForWorkingDraft(loaded)) {
    const draft = await workingDraftOf(loaded);
    if (draft) redirect(quoteHref(draft.id, sp));
  }
  const [quote, customer] = await Promise.all([refreshFromGhl(loaded), customerView()]);

  const showAnalysis = opt === "analysis";
  // The Rooms tab (2026-10-27): staff only, so Customer view never has it.
  const showRooms = opt === "rooms" && !customer;
  // The Site sheet tab (2026-10-28): staff only, like Rooms.
  const showSheet = opt === "sheet" && !customer;
  // The Photos tab (2026-10-30): the job's CompanyCam project, staff only, on a quote that links one.
  const camUrl = quote.link?.companyCamUrl ?? null;
  const showPhotos = opt === "photos" && !customer && Boolean(camUrl);
  // The Payouts tab (2026-11-04): contractor payout cards, staff only (it shows what we pay).
  const showPayouts = opt === "payouts" && !customer;
  const option = showAnalysis || showRooms || showSheet || showPhotos || showPayouts ? null : (quote.options.find((o) => o.id === opt) ?? firstOpenOption(quote.options));
  // An option offered in several floorings (2026-11-27) is one tab, as in the editor; its floorings are picked under the tabs.
  const tabGroups = scopeGroups(quote.options.filter((o) => !isFollower(quote, o)));
  const floorings = option ? choicesOf(quote, option) : [];
  const choiceName = (o: (typeof quote.options)[number]) => o.lines.find((l) => l.choiceLine)?.description?.trim() || o.name;
  const optTotal = (o: (typeof quote.options)[number]) => optionTotals(o.lines, quote.discountRate, optionHst(quote, o)).total;
  // The option's own HST (2026-11-04), else the version's.
  const hstOn = optionHst(quote, option);
  const totals = option ? optionTotals(option.lines, quote.discountRate, hstOn) : null;
  const madeFrom = fromWords(quote.changeNo, null);
  const airtableUrl = airtableRecordUrl(T.versions, quote.id);
  // A quote with no GHL opportunity yet (Needs linking): offer the customer's jobs to link it to.
  const unlinked = quote.link && !quote.link.ghlOpportunityId ? quote.link : null;
  // The accepted quote has no Edit (2026-10-30): it changes only through Make a change, as the editor says.
  const agreed = Boolean(quote.acceptance && !quote.acceptance.cancelled);
  // A change that has gone out (Sent, or Superseded by a later change) has no Edit either (2026-10-31): the editor
  // could not save it, so the button only raised "why can't I save?". The newest change is where edits go.
  const locked = isLocked(quote);
  // The option tabs mark what the customer took (2026-10-30), one per scope at most.
  // Put on contract (2026-10-30): on a quote with a contract, an option of a Part the contract covers can replace the one there.
  const contractId = quote.link?.contractVersionId ?? null;
  const loadedContract = !customer && contractId && quote.link ? await loadContract(quote.link.quoteRecordId) : null;
  const putOn = loadedContract && contractId && !quote.changeNo ? { versionId: contractId, parts: new Set(contractParts(loadedContract.contract)) } : null;
  const acceptedIds = new Set(agreed && quote.acceptance ? picksOf(quote.acceptance).flatMap((p) => (p.ref ? [p.ref] : [])) : []);
  const jobs = unlinked ? await jobChoices(unlinked.quoteRecordId) : null;
  // Edit opens the editor on the option being viewed (Albert, 2026-11-29), on a phone and a computer alike.
  // Since one screen (2026-11-29) an editable version opens straight into the editor; this page shows locked ones only.
  const editHref = locked ? null : `/q/${quote.id}${option ? `?opt=${option.id}` : ""}`;
  const duplicateHref = !customer && quote.options.length > 0 ? `/new?from=${quote.id}` : null;
  const jobView = showRooms || showSheet || showPayouts || showPhotos;
  // The phone's option picker (Albert, 2026-11-29: "For sharif, I only see one option"): the same options as the tabs,
  // an option offered in several floorings once (its floorings stay under the switch), its total "from" the cheapest.
  const tabOptions = tabGroups.groups.flatMap((g) => g.options.map((o) => ({ ...o, pickScope: g.scope })));
  const picker = tabOptions.map((o) => {
    const grp = choicesOf(quote, o);
    const cheapest = grp.reduce((a, x) => (optTotal(x) < optTotal(a) ? x : a), grp[0]);
    const margin = optionTotals(cheapest.lines, quote.discountRate, optionHst(quote, cheapest)).marginPct;
    return {
      id: o.id,
      name: `${o.name || "Untitled"}${grp.length > 1 ? ` (${grp.length} floorings)` : ""}`,
      total: `${grp.length > 1 ? "from " : ""}${money(optTotal(cheapest))}`,
      margin: customer || margin === null ? null : pct(margin, 1),
      part: o.part ?? null,
      scope: o.pickScope,
      accepted: grp.some((x) => acceptedIds.has(x.id)),
      notOffered: o.notOffered === true,
      href: `/q/${quote.id}?opt=${o.id}`,
    };
  });
  const pickedId = option ? (tabOptions.find((o) => choicesOf(quote, o).some((x) => x.id === option.id))?.id ?? null) : null;
  // Blended Financials (Albert, 2026-11-29; vault `05_decisions/2026-11-29-quote-blended-financials-ticks`): ticked
  // options add up in Financials; the accepted ones always. Staff only, kept on this device per version.
  const blendKey = customer ? null : quote.id;
  const blendFigures = quote.options.map((o) => ({
    id: o.id,
    notOffered: o.notOffered === true,
    accepted: acceptedIds.has(o.id),
    name: staffName(quote.options, o),
    totals: optionTotals(o.lines, quote.discountRate, optionHst(quote, o)),
    lines: o.lines,
  }));

  // Sending (milestone 4): the Send card, built the same way here and in the editor (2026-11-06).
  const sending = await sendCardData(quote, customer);
  const { link, sendAs, base } = sending;
  const send = sending.props ? <SendQuote {...sending.props} /> : null;
  // The Rooms log lives on the quote (Quotes → Rooms), so every version shows the same rooms.
  const roomsRaw = quote.link?.rooms ?? "";
  const roomsLog = parseRooms(roomsRaw);
  const roomsSaved = roomsLog.by && roomsLog.at
    ? `Last saved by ${roomsLog.by} · ${new Date(roomsLog.at).toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
    : null;

  // The stair site sheet (2026-10-28) lives on the quote too (Quotes → Site Sheet); the card is read only when the tab is open.
  const sheetRaw = quote.link?.siteSheet ?? "";
  const sheetStored = parseStored(sheetRaw);
  const [sheetCard, sheetOn] = showSheet && quote.link ? await Promise.all([getRateCard(), sheetReaderOn()]) : [null, false];
  // Payout cards (2026-11-04) live on the quote (Quotes → Payouts); the card is read only when the tab is open.
  const payoutsRawText = quote.link?.payouts ?? "";
  const payoutsStored = parsePayouts(payoutsRawText);
  const payoutCard = showPayouts && quote.link ? (sheetCard ?? (await getRateCard())) : null;
  // Who a card can go to (2026-11-28): Notion Titan Team, read only when the tab is open.
  const payees = payoutCard ? await loadPayees() : null;
  const payoutTab =
    showPayouts && quote.link && payoutCard ? (
      <PayoutCards
        quoteRecordId={quote.link.quoteRecordId}
        versionId={quote.id}
        raw={payoutsRawText}
        options={quote.options.map((o) => ({ id: o.id, name: staffName(quote.options, o), part: o.part ?? null, accepted: acceptedIds.has(o.id), notOffered: o.notOffered === true }))}
        defaultIds={defaultOptionIds(quote)}
        candidates={payoutCandidates(quote, quote.options.map((o) => o.id), payoutCard)}
        header={{
          quoteNumber: quote.link.quoteNumber,
          projectNumber: quote.link.projectNumber,
          customer: [quote.link.firstName, quote.link.lastName].filter(Boolean).join(" ") || quote.customerName,
          site: [quote.siteAddress, quote.siteCity].filter(Boolean).join(", ") || null,
          date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" }),
        }}
        rateNames={[...new Set(payoutCard.rates.map((r) => r.contractor).filter(Boolean))].sort()}
        team={payees?.ok ? payees.team : []}
        teamError={payees && !payees.ok ? payees.message : null}
        camUrl={camUrl}
        projectUrl={quote.link?.notionProjectUrl ?? null}
      />
    ) : null;
  // CompanyCam is read only when the Photos tab is open, so it never slows a quote opening.
  const camPhotos = showPhotos ? await loadCompanyCam(camUrl) : null;

  // Acceptance (2026-10-27): on a measured version out with the customer, accept with them or for them;
  // once accepted, what was agreed and where the hand-off to GHL and Notion stands. Staff only.
  const acceptable = !customer && quote.status === "Sent" && quote.basis === "Measured" && !quote.changeNo && !quote.acceptance;
  const [acceptGate, sentCopy] = acceptable ? await Promise.all([acceptReadiness(), previewCopy(quote.id)]) : [null, null];
  const acceptCard =
    acceptable && sentCopy ? (
      <AcceptForCustomer
        versionId={quote.id}
        link={link}
        options={sentCopy.options.map((o, index) => ({ index, name: optionTitle(sentCopy, index), subtotal: o.totals.subtotal, part: partOf(o), addOns: addOnsOf(sentCopy, index) }))}
        customerName={[quote.link?.firstName, quote.link?.lastName].filter(Boolean).join(" ") || quote.customerName}
        terms={acceptGate?.terms ? { id: acceptGate.terms.id, label: termsLabel(acceptGate.terms.on) } : null}
        off={acceptGate?.off ?? null}
      />
    ) : null;
  const acceptedCard =
    !customer && quote.acceptance ? (
      <AcceptedCard
        versionId={quote.id}
        a={quote.acceptance}
        when={acceptedWhen(quote.acceptance.at)}
        projectNumber={quote.link?.projectNumber ?? null}
        links={[
          ...(quote.link?.ghlOpportunityId ? [{ label: "GHL opportunity", href: ghlOpportunityUrl(quote.link.ghlOpportunityId) }] : []),
          ...(quote.link?.notionProjectUrl ? [{ label: "Notion project", href: quote.link.notionProjectUrl }] : []),
          ...(quote.link?.folderUrl ? [{ label: "Job folder", href: quote.link.folderUrl }] : []),
          ...(quote.link?.companyCamUrl ? [{ label: "CompanyCam", href: quote.link.companyCamUrl }] : []),
          ...(link ? [{ label: "Customer's accepted page", href: link }] : []),
        ]}
        canChange={quote.link?.contractVersionId === quote.id}
        current={quote.link?.contractVersionId === quote.id}
      />
    ) : null;

  // The project's invoice or receipt (2026-10-30): on the contract version only, staff only.
  const billing = !customer && quote.link?.contractVersionId === quote.id && ["Accepted", "Won", "Sent"].includes(quote.status ?? "") ? await billingState(quote.id) : null;
  const billingCard = billing ? <BillingCard versionId={quote.id} s={billing} sendAs={sendAs} /> : null;

  const changeCard =
    !customer && quote.changeNo ? (
      <ChangeCard versionId={quote.id} changeNo={quote.changeNo} status={quote.status} sentAt={quote.sentAt} current={quote.link?.contractVersionId === quote.id} />
    ) : null;

  // Who worked on this version (2026-10-22): newest first, from the append-only Edit Log. Staff only.
  const history = logEntries(quote.editLog);
  const historyCard = customer ? null : (
    <section className="card hist" aria-labelledby="hist-h">
      <div className="card-h" id="hist-h">
        History
        {quote.lastEditedBy && <span className="right faint">last saved by {quote.lastEditedBy}</span>}
      </div>
      <div className="card-b">
        {history.length === 0 ? (
          <p className="faint">No saves recorded yet{quote.createdBy ? ` · created by ${quote.createdBy}` : ""}.</p>
        ) : (
          <details open={history.length <= 3}>
            <summary>{history.length} {history.length === 1 ? "entry" : "entries"}</summary>
            <ul className="hist-l">
              {history.map((h, i) => (
                <li key={i}>
                  <span className="hist-when">{h.when}</span>
                  <span className="hist-who">{h.who}</span>
                  <span className="hist-what">{h.what}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );

  // The job's own pages (Rooms, Site sheet, Photos, Payouts) and Analysis, one value for the read-only page and the
  // editor alike (2026-11-29, one screen); null on an option.
  const jobPanel =
    showPayouts ? (
              payoutTab ?? (
                <section className="card">
                  <p className="empty">This version isn&apos;t attached to a quote in Airtable, so there is nowhere to keep payout cards.</p>
                </section>
              )
            ) : showPhotos && camPhotos && camUrl ? (
              <CompanyCamPhotos result={camPhotos} linkUrl={camUrl} />
            ) : showSheet ? (
              quote.link && sheetCard ? (
                <SiteSheetTab
                  quoteRecordId={quote.link.quoteRecordId}
                  versionId={quote.id}
                  raw={sheetRaw}
                  photos={quote.link.siteSheetPhotos ?? []}
                  initial={fromQuote(quote)}
                  base={base}
                  card={sheetCard}
                  measured={quote.basis !== "Preliminary"}
                  enabled={sheetOn}
                  camLinked={Boolean(camUrl)}
                  floorRaw={quote.link.floorSheet ?? ""}
                  floorPhotos={quote.link.floorSheetPhotos ?? []}
                  roomsRaw={quote.link.rooms ?? ""}
                />
              ) : (
                <section className="card">
                  <p className="empty">This version isn&apos;t attached to a quote in Airtable, so there is nowhere to keep a site sheet.</p>
                </section>
              )
            ) : showRooms ? (
              quote.link ? (
                <Rooms quoteRecordId={quote.link.quoteRecordId} quoteNumber={quote.link.quoteNumber} raw={roomsRaw} savedLabel={roomsSaved} />
              ) : (
                <section className="card">
                  <p className="empty">This version isn&apos;t attached to a quote in Airtable, so there is nowhere to keep rooms.</p>
                </section>
              )
            ) : showAnalysis ? (
              <Analysis quote={quote} customer={customer} />
            ) : null;
  const jobKey = showPayouts ? "payouts" : showPhotos ? "photos" : showSheet ? "sheet" : showRooms ? "rooms" : showAnalysis ? "analysis" : null;
  // The same tabs beside the options, on both screens: staff only, Photos with a CompanyCam project, Analysis with options.
  const jobTabs = [
    ...(!customer
      ? [
          { key: "rooms", label: "Rooms", note: roomsLog.rooms.length > 0 ? String(roomsLog.rooms.length) : null },
          { key: "sheet", label: "Site sheet", note: sheetStored ? (sheetStored.checked ? "checked" : "to check") : null },
          { key: "payouts", label: "Payouts", note: payoutsStored && payoutsStored.cards.length > 0 ? String(payoutsStored.cards.length) : null },
          ...(camUrl ? [{ key: "photos", label: "Photos", note: null }] : []),
        ]
      : []),
    ...(quote.options.length > 0 ? [{ key: "analysis", label: "Analysis", note: null }] : []),
  ].map((j) => ({ ...j, href: `/q/${quote.id}?opt=${j.key}` }));

  // The job's pages on a phone (Albert, 2026-11-29): the computer has them beside the option tabs.
  const phoneJobCard = !customer ? (
    <Ph tab="customer" only>
      <section className="card ph-job">
        <div className="card-h">Job</div>
        <nav className="ph-job-l" aria-label="The job">
          {jobTabs
            .filter((j) => j.key !== "analysis")
            .map((j) => (
              <Link key={j.key} href={j.href} aria-current={jobKey === j.key ? "page" : undefined}>
                {j.label}
                {j.note && <span>{j.note}</span>}
              </Link>
            ))}
        </nav>
        {quote.link?.ghlContactId && !quote.link.folderUrl && !quote.link.companyCamUrl && (
          <div className="ph-job-f">
            <JobFilesButton versionId={quote.id} />
          </div>
        )}
      </section>
    </Ph>
  ) : null;

  // ---------- One screen (2026-11-29): an editable version opens straight into the editor. ----------
  if (!locked) {
    const [card, prelimOut] = await Promise.all([getRateCard(), measuredOutOf(quote)]);
    const initial = fromQuote(quote);
    // A change after acceptance (2026-10-27): the editor shows how far it moves the contract's total.
    const contract = quote.changeNo ? (await previewCopy(quote.id))?.change ?? null : null;
    const change = quote.changeNo ? { no: quote.changeNo, contractTotal: contract?.before.total ?? null } : null;
    // Swap option (2026-10-30): on a draft change, the options of the same Part, on any version, the customer could take instead.
    const accepted = quote.changeNo && quote.status === "Draft" ? await acceptedVersionOf(quote) : null;
    const others = accepted ? await otherVersionsOf(quote, [accepted.id, quote.id]) : [];
    const swap = accepted?.acceptance
      ? swapSource(fromQuote(accepted), picksOf(accepted.acceptance).map((p) => p.ref), accepted.version, others.map((v) => ({ version: v.version, quote: fromQuote(v) })))
      : null;
    // Who can take a Rate Card line or a whole option as a new contractor (2026-11-28): Notion Titan Team, staff view only.
    const editPayees = customer ? null : (payees ?? (await loadPayees()));
    const people = editPayees?.ok ? editPayees.team.map((p) => ({ name: p.name, active: p.active, roles: p.roles })) : [];
    const version = {
      prelimLocked: preliminaryLocked(prelimOut),
      id: quote.id,
      label: quote.quoteId,
      version: quote.version,
      status: quote.status,
      basis: quote.basis,
      base: fingerprint(initial),
      change,
      agreed,
    };
    const rec = (v: unknown) => (typeof v === "string" && /^rec[A-Za-z0-9]{14}$/.test(v) ? v : null);
    const openOption = typeof opt === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(opt) && !jobKey ? opt : null;
    return (
      <>
        <TopBar email={email} quote={{ editHref: null, duplicateHref }} />
        {/* The customer's GHL conversation beside the lines being priced: staff only, never in Customer view. */}
        {!customer && quote.link?.ghlContactId && <ConversationDrawer contactId={quote.link.ghlContactId} />}
        <PinOffset />
        <EditorClient
          initial={initial}
          card={card}
          backHref="/"
          version={version}
          customer={customer}
          swap={swap}
          swapTo={rec(sp.swap)}
          sendCard={customer ? null : send}
          copyFrom={customer ? null : rec(sp.copy)}
          copyAll={sp.all === "1"}
          lastWay={sending.props?.lastSent?.way ?? null}
          stairsFloor={customer ? null : (await settings()).stairsMarginFloor}
          people={people}
          openOption={openOption}
          job={jobKey ? { key: jobKey, panel: jobPanel } : null}
          jobTabs={jobTabs}
          putOn={putOn ? { versionId: putOn.versionId, parts: [...putOn.parts] } : null}
          slots={{
            description: !customer && quote.link ? <QuoteDescription key={quote.link.quoteRecordId} quoteRecordId={quote.link.quoteRecordId} initial={quote.link.description ?? null} /> : null,
            actions: !customer ? (
              <>
                {quote.options.length > 0 && (
                  <Link className="btn" href={`/new?from=${quote.id}`} title="Start a new quote, for any customer, with this version's options">Duplicate quote</Link>
                )}
                {quote.link?.ghlContactId && !quote.link.folderUrl && !quote.link.companyCamUrl && <JobFilesButton versionId={quote.id} />}
              </>
            ) : null,
            top: (
              <>
                <Ph tab="customer">{unlinked && jobs && <LinkJob quoteRecordId={unlinked.quoteRecordId} quoteNumber={unlinked.quoteNumber} jobs={jobs} />}</Ph>
                <Ph tab="customer">{!customer && quote.link?.ghlContactId && !quote.link.projectNumber && <AddressScan quoteRecordId={quote.link.quoteRecordId} skip={Boolean(quote.siteAddress)} />}</Ph>
                {phoneJobCard}
              </>
            ),
            customer: <CustomerCard quote={quote} />,
            headCustomer: <CustomerCard quote={quote} compact />,
            acceptance: (
              <>
                <Ph tab="send">{changeCard}</Ph>
                <Ph tab="send">{acceptedCard}</Ph>
                <Ph tab="send">{billingCard}</Ph>
                <Ph tab="send">{acceptCard}</Ph>
              </>
            ),
            history: <Ph tab="send">{historyCard}</Ph>,
          }}
        />
      </>
    );
  }

  return (
    <>
      <PinOffset />
      <TopBar email={email} quote={{ editHref, duplicateHref }} />
      {/* The customer's GHL conversation, docked to the right edge: staff only, so Customer view never has it, and never on a quote with no contact. */}
      {!customer && quote.link?.ghlContactId && <ConversationDrawer contactId={quote.link.ghlContactId} />}
      <div className="page is-quote">
        {/* Option C everywhere (Albert, 2026-11-01): the same compact header as the editor, the main action on the right. */}
        <div className="pagehead ed-head">
          <div className="titles">
            <Link href="/" className="crumb">← All quotes</Link>
            <h1>{quote.customerName ?? "No customer"}</h1>
            <p>
              {quote.quoteId ?? "No quote ID"}
              {/* The label already ends in "v4"; only an unlabelled version needs the number. */}
              {quote.version !== null && !(quote.quoteId ?? "").endsWith(`v${quote.version}`) && ` · v${quote.version}`}
              {madeFrom && ` · ${madeFrom}`}
            </p>
            {/* Quote Description (2026-11-03): staff's label for this quote on All quotes. Never in Customer view. */}
            {!customer && quote.link && <QuoteDescription key={quote.link.quoteRecordId} quoteRecordId={quote.link.quoteRecordId} initial={quote.link.description ?? null} />}
          </div>
          {quote.status && <span className={`status ${quote.status}`}>{quote.status}</span>}
          {(!locked || !customer) && (
            <div className="actions">
              {/* Duplicate quote (Albert, 2026-11-16): a new quote for another customer and opportunity, with these options. */}
              {!customer && quote.options.length > 0 && (
                <Link className="btn" href={`/new?from=${quote.id}`} title="Start a new quote, for any customer, with this version's options">Duplicate quote</Link>
              )}
              {/* Create CompanyCam + folder (2026-11-16): the booked steps for a job never booked. Staff only, until the links exist. */}
              {!customer && quote.link?.ghlContactId && !quote.link.folderUrl && !quote.link.companyCamUrl && <JobFilesButton versionId={quote.id} />}
              {editHref && <Link className="btn primary" href={editHref}>Edit quote</Link>}
            </div>
          )}
        </div>
        {/* On a phone the Conversation button sits here instead of on the screen's edge (2026-11-03). */}
        <div id="conv-slot" className="conv-slot" />
        {/* The send history at the top of the left column (Albert, 2026-11-20): small, scrollable, not sticky, a Pop out
            for the whole of it. Staff only. */}
        {!customer && quote.link?.quoteRecordId && (
          <div className="ph-wrap ph-hist" data-ph="send">
            <HistoryPanel quoteRecordId={quote.link.quoteRecordId} versionId={quote.id} status={quote.status} />
          </div>
        )}

        <div className={`layout ed-layout${option && totals ? "" : " full"}`}>
          <div className="stack">
            <Ph tab="customer">{unlinked && jobs && <LinkJob quoteRecordId={unlinked.quoteRecordId} quoteNumber={unlinked.quoteNumber} jobs={jobs} />}</Ph>

            {/* Address arrived (2026-10-27): a quote still without an address reads the customer's messages for one. Staff only. */}
            <Ph tab="customer">{!customer && quote.link?.ghlContactId && !quote.link.projectNumber && <AddressScan quoteRecordId={quote.link.quoteRecordId} skip={Boolean(quote.siteAddress)} />}</Ph>

            <Ph tab="customer">
              <CustomerCard quote={quote} />
            </Ph>

            {phoneJobCard}

            {quote.legacyLineCount > 0 && (
              <p className="card banner warn" data-ph="customer">
                {quote.legacyLineCount} line{quote.legacyLineCount === 1 ? " is" : "s are"} in the old A/B/C format and
                belong to no option, so they are not shown. <a href={airtableUrl} target="_blank" rel="noreferrer">Open in Airtable</a> to see them.
              </p>
            )}

            {(quote.options.length > 0 || !customer) && (
              // The same options panel as the editor (2026-11-01): one row per scope, its label in a fixed column, and the
              // quote's other tabs (Rooms, Site sheet, Photos, Analysis) in their own column on the right.
              <nav className="ed-tabs" aria-label="Options" data-ph="options">
                <div className="ed-opts">
                  <OptionPicker items={picker} currentId={pickedId} />
                  {tabGroups.groups.map((g) => (
                    <div className="tab-grp" key={g.scope}>
                      {tabGroups.split && <span className="tab-scope">{g.scope}</span>}
                      <div className="tab-grp-t">
                        {g.options.map((o) => {
                          const grp = choicesOf(quote, o);
                          const accepted = grp.some((x) => acceptedIds.has(x.id));
                          return (
                            <Link
                              key={o.id}
                              className={["tab", accepted ? "accepted" : "", o.notOffered ? "off" : ""].filter(Boolean).join(" ")}
                              href={`/q/${quote.id}?opt=${o.id}`}
                              aria-current={option && grp.some((x) => x.id === option.id) ? "page" : undefined}
                              title={o.notOffered ? "Not offered: never sent to the customer" : undefined}
                            >
                              {blendKey && <BlendTick blendKey={blendKey} option={{ id: o.id, notOffered: o.notOffered === true, accepted }} label={o.name || "this option"} />}
                              {accepted && <span className="t-acc">✓ Accepted</span>}
                              {o.notOffered && <span className="t-off">Not offered</span>}
                              {o.part && <span className="t-part">{o.part}</span>}
                              <span className="t-name">
                                {o.name || "Untitled"}
                                {grp.length > 1 && <span className="t-choices"> · {grp.length} floorings</span>}
                              </span>
                              <span className="t-amt">
                                {grp.length > 1 ? "from " : ""}
                                {money(Math.min(...grp.map(optTotal)))}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {quote.options.length === 0 && <p className="faint">No options yet.</p>}
                </div>
                {(!customer || quote.options.length > 0) && (
                  <div className="ed-tabs-add ed-tools">
                    {jobTabs.map((j) => (
                      <Link key={j.key} className="tab" href={j.href} aria-current={jobKey === j.key ? "page" : undefined}>
                        <span className="t-name">{j.label}</span>
                        {j.note && <span className="t-amt">{j.note}</span>}
                      </Link>
                    ))}
                  </div>
                )}
              </nav>
            )}

            {/* No Analysis on a phone (Albert, 2026-11-29: "We do not need a mobile analysis option"): computers keep it beside the tabs. */}

            {/* The floorings of the option open (2026-11-27): one option the customer chooses a flooring in, each priced on its own. */}
            {floorings.length > 1 && option && (
              <nav className="q-floorings" aria-label="Floorings the customer can choose" data-ph="options">
                <span className="faint">Floorings to choose from</span>
                {floorings.map((o, i) => (
                  <Link key={o.id} className="q-flooring" href={`/q/${quote.id}?opt=${o.id}`} aria-current={o.id === option.id ? "page" : undefined}>
                    {acceptedIds.has(o.id) && <span className="t-acc">✓ Accepted</span>}
                    <span className="t-name">{choiceName(o)}</span>
                    <span className="t-amt">
                      {money(optTotal(o))}
                      {i === 0 ? " · shown first" : ""}
                    </span>
                  </Link>
                ))}
              </nav>
            )}

            {/* The option's money on a phone (2026-11-29): pinned under the switch, the full Financials one tap away. */}
            {option && totals && !jobView && (
              <Ph tab="options" only>
                <MoneyStrip
                  name={option.name || "Untitled"}
                  total={money(totals.total)}
                  margin={customer ? null : pct(totals.marginPct, 1) || null}
                  profit={customer ? null : money(totals.profit)}
                >
                  <BlendSheet blendKey={blendKey ?? quote.id} options={blendKey ? blendFigures : []} customer={customer}>
                  <Financials
                    schedule={optionSchedule(quote, option)}
                    lines={scheduleLines(option)}
                    t={totals}
                    discountRate={quote.discountRate}
                    showHst={hstOn}
                    agrees={parityDiffs(totals, option.airtable).length === 0}
                    customer={customer}
                  />
                  </BlendSheet>
                </MoneyStrip>
              </Ph>
            )}

            <Ph tab={jobView ? "customer" : "options"}>
            {jobPanel ?? (option && totals ? (
              <>
              {!customer && option.notOffered && <p className="no-offer-banner" role="note"><b>Not offered.</b> This option stays on the quote but is never sent to the customer. Untick Not offered in the editor to send it.</p>}
              {putOn && !acceptedIds.has(option.id) && putOn.parts.has(partKey(option)) && (
                <PutOnContract contractVersionId={putOn.versionId} optionId={option.id} part={partKey(option)} />
              )}
              <OptionSheet
                option={option}
                t={totals}
                discountRate={quote.discountRate}
                showHst={hstOn}
                quoteNotes={quote.notes}
                editHref={null}
                customer={customer}
                lumpSum={quote.itemised !== true}
                preliminary={quote.basis === "Preliminary"}
              />
              </>
            ) : (
              <section className="card">
                <p className="empty">This quote has no options yet.</p>
              </section>
            ))}
            </Ph>
            {/* The work tabs (Rooms, Site sheet, Payouts, Photos) show their own content only: the quote's own cards (Send, History…) stay on the option tabs and Analysis (Albert, 2026-11-05). */}
            {!(option && totals) && !(showRooms || showSheet || showPayouts || showPhotos) && (
              <>
                <Ph tab="send" order={SEND_ORDER.change}>{changeCard}</Ph>
                <Ph tab="send" order={SEND_ORDER.accepted}>{acceptedCard}</Ph>
                <Ph tab="send" order={SEND_ORDER.billing}>{billingCard}</Ph>
                <Ph tab="send" order={SEND_ORDER.accept}>{acceptCard}</Ph>
                <Ph tab="send" order={SEND_ORDER.send}>{send}</Ph>
                <Ph tab="send" order={SEND_ORDER.editLog}>{historyCard}</Ph>
              </>
            )}
            {/* The Send tab with nothing on it, on a phone: say why rather than show an empty screen. */}
            {!customer && (jobView || ![changeCard, acceptedCard, billingCard, acceptCard, send].some(Boolean)) && (
              <Ph tab="send" order={0} only>
                <p className="card ph-empty">{jobView ? "The Send card is on the quote's options. Open one from the Options tab." : "Nothing to send from this version yet. Send it from the editor's Send card."}</p>
              </Ph>
            )}
          </div>

          {option && totals && (
            <div className="stack">
              {/* Financials first, so it stays in view as the column follows the scroll (Albert, 2026-11-29). */}
              <Ph tab="none">
              <BlendFinancials blendKey={blendKey ?? quote.id} options={blendKey ? blendFigures : []} customer={customer}>
              <Financials
                schedule={optionSchedule(quote, option)}
                lines={scheduleLines(option)}
                t={totals}
                discountRate={quote.discountRate}
                showHst={hstOn}
                agrees={parityDiffs(totals, option.airtable).length === 0}
                customer={customer}
              />
              </BlendFinancials>
              </Ph>
              <Ph tab="send" order={SEND_ORDER.change}>{changeCard}</Ph>
              <Ph tab="send" order={SEND_ORDER.accepted}>{acceptedCard}</Ph>
              <Ph tab="send" order={SEND_ORDER.billing}>{billingCard}</Ph>
              <Ph tab="send" order={SEND_ORDER.accept}>{acceptCard}</Ph>
              <Ph tab="send" order={SEND_ORDER.send}>{send}</Ph>
              <Ph tab="send" order={SEND_ORDER.editLog}>{historyCard}</Ph>
            </div>
          )}
        </div>
        {/* The quote page's tabs on a phone (2026-11-29); hidden on a computer. */}
        <QuoteTabs tabs={tabsFor({ customer, chat: Boolean(!customer && quote.link?.ghlContactId) })} start={startTab(opt)} />
      </div>
    </>
  );
}
