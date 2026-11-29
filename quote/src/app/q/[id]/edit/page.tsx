import { notFound, redirect } from "next/navigation";
import { settings } from "@/lib/settings/settings";
import { ConversationDrawer } from "@/components/Conversation";
import { EditorClient } from "@/components/editor/EditorClient";
import { SendQuote } from "@/components/SendQuote";
import { sendCardData } from "@/lib/quotes/sendCard";
import { TopBar } from "@/components/TopBar";
import { requireQuoter } from "@/lib/auth";
import { fromQuote } from "@/lib/editor/model";
import { previewCopy } from "@/lib/quotes/send";
import { picksOf } from "@/lib/accept/plan";
import { swapSource } from "@/lib/change/swap";
import { acceptedVersionOf, getQuote, getRateCard, measuredOutOf, otherVersionsOf, workingDraftOf } from "@/lib/quotes/load";
import { refreshFromGhl } from "@/lib/quotes/refresh";
import { fingerprint, preliminaryLocked } from "@/lib/quotes/savePlan";
import { customerView } from "@/lib/view";
import { loadPayees } from "@/lib/quotes/payouts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit quote" };

export default async function EditQuotePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ swap?: string; copy?: string; all?: string; opt?: string }> }) {
  const email = await requireQuoter();
  const { id } = await params;
  const { swap: swapTo, copy, all, opt } = await searchParams;
  const [loaded, card, customer] = await Promise.all([getQuote(id), getRateCard(), customerView()]);
  if (!loaded) notFound();
  // One working quote (2026-10-30): editing a sent version opens the draft already being worked on, if there is one.
  if (loaded.status !== "Draft" && !loaded.changeNo && !(loaded.acceptance && !loaded.acceptance.cancelled)) {
    const draft = await workingDraftOf(loaded);
    if (draft) redirect(`/q/${draft.id}/edit`);
  }
  // A change that has gone out is never edited (2026-10-31): the quote page offers no Edit, and a typed URL lands there too.
  if (loaded.changeNo && loaded.status !== "Draft") redirect(`/q/${loaded.id}`);
  const quote = await refreshFromGhl(loaded);
  const initial = fromQuote(quote);
  // A change after acceptance (2026-10-27): the editor shows how far it moves the contract's total.
  const contract = quote.changeNo ? (await previewCopy(quote.id))?.change ?? null : null;
  const change = quote.changeNo ? { no: quote.changeNo, contractTotal: contract?.before.total ?? null } : null;
  // Swap option (2026-10-30): on a draft change, the options of the same Part, on any version of the quote, the customer could take instead.
  const accepted = quote.changeNo && quote.status === "Draft" ? await acceptedVersionOf(quote) : null;
  const others = accepted ? await otherVersionsOf(quote, [accepted.id, quote.id]) : [];
  const swap = accepted?.acceptance
    ? swapSource(fromQuote(accepted), picksOf(accepted.acceptance).map((p) => p.ref), accepted.version, others.map((v) => ({ version: v.version, quote: fromQuote(v) })))
    : null;
  // The Send card in the editor (Albert, 2026-11-06), the same card the quote page shows; never in Customer view.
  const sending = customer ? null : await sendCardData(quote, customer);
  // Who can take a Rate Card line or a whole option as a new contractor (2026-11-28): Notion Titan Team, staff view only.
  const payees = customer ? null : await loadPayees();
  const people = payees?.ok ? payees.team.map((p) => ({ name: p.name, active: p.active, roles: p.roles })) : [];
  const sendCard = sending?.props ? <SendQuote {...sending.props} /> : null;
  // Two measured quotes out (2026-11-07): Preliminary is no longer offered, here or on the next draft.
  const prelimLocked = preliminaryLocked(await measuredOutOf(quote));
  const version = { prelimLocked, id: quote.id, label: quote.quoteId, version: quote.version, status: quote.status, basis: quote.basis, base: fingerprint(initial), change, agreed: Boolean(quote.acceptance && !quote.acceptance.cancelled) };
  return (
    <>
      <TopBar email={email} />
      {/* The customer's GHL conversation beside the lines being priced: staff only, never in Customer view. */}
      {!customer && quote.link?.ghlContactId && <ConversationDrawer contactId={quote.link.ghlContactId} />}
      <EditorClient initial={initial} card={card} backHref={`/q/${quote.id}`} version={version} customer={customer} swap={swap} swapTo={typeof swapTo === "string" && /^rec[A-Za-z0-9]{14}$/.test(swapTo) ? swapTo : null} sendCard={sendCard} copyFrom={!customer && typeof copy === "string" && /^rec[A-Za-z0-9]{14}$/.test(copy) ? copy : null} copyAll={all === "1"} lastWay={sending?.props?.lastSent?.way ?? null} stairsFloor={customer ? null : (await settings()).stairsMarginFloor} people={people} openOption={typeof opt === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(opt) ? opt : null} />
    </>
  );
}
