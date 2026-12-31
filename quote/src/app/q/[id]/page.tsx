import { EmailFilesButton } from "@/components/EmailFilesButton";
import { JobFilesButton } from "@/components/JobFilesButton";
import { NotionProjectButton } from "@/components/NotionProjectButton";
import { QuoteMore } from "@/components/QuoteMore";
import { quoteMoreItems } from "@/lib/quotes/moreMenu";
import { canMakeProject } from "@/lib/projects/early";
import { projectCreateOn } from "@/lib/notion/projectCreate";
import { isDeleter } from "@/lib/quotes/deletePlan";
import Link from "next/link";
import { FinalProfit } from "@/components/FinalProfit";
import { notFound, redirect } from "next/navigation";
import { AcceptedCard, AcceptForCustomer, ChangeCard } from "@/components/AcceptStaff";
import { AddressScan } from "@/components/AddressScan";
import { BillingCard } from "@/components/BillingCard";
import { Analysis } from "@/components/Analysis";
import { CompanyCamPhotos } from "@/components/CompanyCamPhotos";
import { ConversationDrawer } from "@/components/Conversation";
import { JobDrawers } from "@/components/JobDrawers";
import { CustomerCard } from "@/components/CustomerCard";
import { LinkJob } from "@/components/LinkJob";
import { PayoutCards } from "@/components/PayoutCards";
import { SpecialInstructions } from "@/components/SpecialInstructions";
import { editorNotes, hasInstructions, parseInstructions, reviewState, scopeLines } from "@/lib/instructions/model";
import { Rooms } from "@/components/Rooms";
import { SiteSheetTab } from "@/components/SiteSheet";
import { SendQuote } from "@/components/SendQuote";
import { sendCardData } from "@/lib/quotes/sendCard";
import { TopBar } from "@/components/TopBar";
import { airtableRecordUrl, T } from "@/lib/airtable/fields";
import { requireQuoter } from "@/lib/auth";
import { jobChoices } from "@/lib/quotes/link";
import { billingState } from "@/lib/quotes/billing";
import { contractInstallerNotes, loadContract } from "@/lib/quotes/contract";
import { contractParts } from "@/lib/contract/model";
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
import { QuoteBuilding } from "@/components/QuoteBuilding";
import { QuoteDescription } from "@/components/QuoteDescription";
import { fromQuote } from "@/lib/editor/model";
import { previewCopy } from "@/lib/quotes/send";
import { acceptedWhen, addOnsOf, picksOf } from "@/lib/accept/plan";
import { acceptReadiness } from "@/lib/accept/staff";
import { termsLabel } from "@/lib/accept/terms";
import { ghlOpportunityUrl } from "@/lib/ghl/ids";
import { logEntries } from "@/lib/quotes/history";
import { optionTitle, partOf } from "@/lib/send/copy";
import { staffName } from "@/lib/editor/choices";
import { parseRooms } from "@/lib/rooms/log";
import { defaultOptionIds, parsePayouts, payoutCandidates } from "@/lib/payout/cards";
import { loadPayees } from "@/lib/quotes/payouts";
import { Ph } from "@/components/Ph";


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
  // The Instructions tab (2026-12-10): Special Instructions for the installers' Project Week page, staff only.
  const showInstructions = opt === "instructions" && !customer;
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
  const duplicateHref = !customer && quote.options.length > 0 ? `/new?from=${quote.id}` : null;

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
        instructionsRaw={quote.link.installerInstructions ?? ""}
        team={payees?.ok ? payees.team : []}
        teamError={payees && !payees.ok ? payees.message : null}
        camUrl={camUrl}
        projectUrl={quote.link?.notionProjectUrl ?? null}
      />
    ) : null;
  // CompanyCam is read only when the Photos tab is open, so it never slows a quote opening.
  const camPhotos = showPhotos ? await loadCompanyCam(camUrl) : null;
  // Special Instructions (2026-12-10): the accepted scope's lines, Titan Team for "who it's for", and the job's photos.
  const instructionsRaw = quote.link?.installerInstructions ?? "";
  const instructionsStored = parseInstructions(instructionsRaw);
  const [instrPayees, instrCam, instrEditor] =
    showInstructions && quote.link
      ? await Promise.all([payees ?? loadPayees(), camUrl ? loadCompanyCam(camUrl) : Promise.resolve(null), loadedContract ? contractInstallerNotes(loadedContract) : Promise.resolve([])])
      : [null, null, []];
  const instructionsTab =
    showInstructions && quote.link ? (
      <SpecialInstructions
        quoteRecordId={quote.link.quoteRecordId}
        raw={instructionsRaw}
        scope={loadedContract ? scopeLines(loadedContract.view) : []}
        team={instrPayees?.ok ? instrPayees.team.map((p) => ({ id: p.id, name: p.name })) : []}
        teamError={instrPayees && !instrPayees.ok ? instrPayees.message : null}
        photos={instrCam?.ok ? instrCam.photos.map((p) => ({ id: p.id, thumb: p.thumb, description: p.description, tags: p.tags })) : null}
        photosNote={!camUrl ? "This quote has no CompanyCam project linked yet, so there are no photos to pin." : instrCam && !instrCam.ok ? instrCam.message : null}
        accepted={Boolean(loadedContract)}
        fromEditor={loadedContract ? editorNotes(scopeLines(loadedContract.view), instrEditor) : {}}
      />
    ) : null;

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
            ) : showInstructions ? (
              instructionsTab ?? (
                <section className="card">
                  <p className="empty">This version isn&apos;t attached to a quote in Airtable, so there is nowhere to keep special instructions.</p>
                </section>
              )
            ) : showPhotos && camPhotos && camUrl ? (
              <CompanyCamPhotos result={camPhotos} linkUrl={camUrl} pin={quote.link ? { quoteRecordId: quote.link.quoteRecordId, raw: instructionsRaw } : null} />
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
  const jobKey = showInstructions ? "instructions" : showPayouts ? "payouts" : showPhotos ? "photos" : showSheet ? "sheet" : showRooms ? "rooms" : showAnalysis ? "analysis" : null;
  // The same tabs beside the options, on both screens: staff only, Photos with a CompanyCam project, Analysis with options.
  const jobTabs = [
    ...(!customer
      ? [
          // In the order the job is worked (Albert, 2026-12-10: "Pics -> quote -> Payout -/ Special Instructions -> Send").
          ...(camUrl ? [{ key: "photos", label: "Photos", note: null }] : []),
          { key: "rooms", label: "Rooms", note: roomsLog.rooms.length > 0 ? String(roomsLog.rooms.length) : null },
          { key: "sheet", label: "Site sheet", note: sheetStored ? (sheetStored.checked ? "checked" : "to check") : null },
          { key: "payouts", label: "Payouts", note: payoutsStored && payoutsStored.cards.length > 0 ? String(payoutsStored.cards.length) : null },
          {
            key: "instructions",
            label: "Instructions",
            note: ["never", "changed"].includes(reviewState(instructionsStored))
              ? "to review"
              : hasInstructions(instructionsStored)
                ? String(Object.keys(instructionsStored.lines).length + instructionsStored.manual.length + instructionsStored.pins.length)
                : null,
          },
        ]
      : []),
    ...(quote.options.length > 0 ? [{ key: "analysis", label: "Analysis", note: null }] : []),
  ].map((j) => ({ ...j, href: `/q/${quote.id}?opt=${j.key}` }));

  // Create Notion project (Albert, 2026-12-30): in the ⋯ menu, and on a phone in the Job card.
  const makeProject = Boolean(
    !customer && quote.link && projectCreateOn() && canMakeProject({ ...quote.link, accepted: Boolean(quote.link.contractVersionId || (quote.acceptance && !quote.acceptance.cancelled)) }),
  );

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
        {makeProject && (
          <div className="ph-job-f">
            <NotionProjectButton versionId={quote.id} />
          </div>
        )}
        {/* Email company files (2026-12-07): the phone's way to the ⋯ menu's popup. */}
        {quote.link?.ghlContactId && (
          <div className="ph-job-f">
            <EmailFilesButton versionId={quote.id} />
          </div>
        )}
      </section>
    </Ph>
  ) : null;

  // ---------- One screen (2026-11-29): every version opens in the editor; since step 2 (Albert: "Read only as rows";
  // vault `05_decisions/2026-11-29-quote-one-screen-step-2`) a locked one (accepted, Won, a change that has gone out) read-only. ----------
  {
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
        {/* Rooms and Photos pull out from the right edge like Conversation (Albert, 2026-11-29), staff only. Before
            ConversationDrawer, so its tab finds the column to join. */}
        {!customer && quote.link && (
          <JobDrawers
            rooms={{ quoteRecordId: quote.link.quoteRecordId, quoteNumber: quote.link.quoteNumber, raw: roomsRaw, savedLabel: roomsSaved, count: roomsLog.rooms.length }}
            photos={camUrl ? { quoteRecordId: quote.link.quoteRecordId, linkUrl: camUrl, pinRaw: instructionsRaw } : null}
          />
        )}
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
          // On a computer Rooms and Photos are tabs on the screen's edge now (2026-11-29); a phone keeps them in its Job card.
          jobTabs={!customer && quote.link ? jobTabs.filter((j) => j.key !== "rooms" && j.key !== "photos") : jobTabs}
          putOn={putOn ? { versionId: putOn.versionId, parts: [...putOn.parts] } : null}
          readOnly={locked}
          acceptedIds={[...acceptedIds]}
          slots={{
            description: !customer && quote.link ? (
              <>
                <QuoteDescription key={quote.link.quoteRecordId} quoteRecordId={quote.link.quoteRecordId} initial={quote.link.description ?? null} />
                {/* Building Type (2026-12-01), beside the description. */}
                <QuoteBuilding key={`b-${quote.link.quoteRecordId}`} quoteRecordId={quote.link.quoteRecordId} initial={quote.link.building ?? null} />
              </>
            ) : null,
            // Duplicate quote and Create CompanyCam + folder live in a ⋯ menu beside Discard (Albert, 2026-11-30).
            actions: !customer ? (
              <QuoteMore
                versionId={quote.id}
                items={quoteMoreItems({ optionCount: quote.options.length, ghlContactId: quote.link?.ghlContactId ?? null, folderUrl: quote.link?.folderUrl ?? null, companyCamUrl: quote.link?.companyCamUrl ?? null, canDelete: Boolean(quote.link) && isDeleter(email), canMakeProject: makeProject })}
              />
            ) : null,
            top: (
              <>
                <Ph tab="customer">{unlinked && jobs && <LinkJob quoteRecordId={unlinked.quoteRecordId} quoteNumber={unlinked.quoteNumber} jobs={jobs} />}</Ph>
                <Ph tab="customer">{!customer && quote.link?.ghlContactId && !quote.link.projectNumber && <AddressScan quoteRecordId={quote.link.quoteRecordId} skip={Boolean(quote.siteAddress)} />}</Ph>
                {phoneJobCard}
                {quote.legacyLineCount > 0 && (
                  <p className="card banner warn" data-ph="customer">
                    {quote.legacyLineCount} line{quote.legacyLineCount === 1 ? " is" : "s are"} in the old A/B/C format and
                    belong to no option, so they are not shown. <a href={airtableUrl} target="_blank" rel="noreferrer">Open in Airtable</a> to see them.
                  </p>
                )}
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
            // What the job made, from Notion (Albert, 2026-12-21): the contract version of a won job, staff only.
            finalProfit:
              !customer && quote.link?.projectNumber && quote.link.contractVersionId === quote.id ? (
                <Ph tab="send"><FinalProfit quoteRecordId={quote.link.quoteRecordId} /></Ph>
              ) : null,
            history: <Ph tab="send">{historyCard}</Ph>,
          }}
        />
      </>
    );
  }

}
