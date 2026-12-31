"use server";

import { acceptForCustomer, cancelAcceptance, retryHandoff, type CancelResult, type StaffAcceptResult } from "@/lib/accept/staff";
import { confirmAddress, createJobForQuote, linkToJob } from "@/lib/quotes/link";
import { makeChange, type SaveResult } from "@/lib/quotes/save";
import { saveRooms } from "@/lib/quotes/rooms";
import { saveInstructions, savePayouts, type SavePayoutsResult } from "@/lib/quotes/payouts";
import { saveBuilding, saveDescription, type SaveBuildingResult } from "@/lib/quotes/describe";
import { createEarlyProject, type EarlyProjectResult } from "@/lib/quotes/earlyProject";
import { requestJobFiles, type JobFilesResult } from "@/lib/quotes/jobFiles";
import { companyFilesPick, emailCompanyFiles, removeQuoteFile, type CompanyFilesPick, type CompanyFilesSent, type UploadsResult } from "@/lib/quotes/companyFiles";
import { deletePreview, deleteQuote } from "@/lib/quotes/deleteQuote";
import type { DeletePreviewResult, DeleteResult } from "@/lib/quotes/deletePlan";
import { clearSheet, jobCamPhotos, saveFloorSheet, saveSiteSheet, sheetCamPhotos } from "@/lib/quotes/sitesheet";
import type { CompanyCamResult } from "@/lib/quotes/companycam";
import { floorOptions, type FloorOptionsResult } from "@/lib/quotes/quickOption";
import { markQuoteSent, resendQuote, sendQuote } from "@/lib/quotes/send";
import { emailBilling, issueBilling, type BillingChoice, type BillingResult } from "@/lib/quotes/billing";
import type { CamSheetPhotosResult, ConfirmAddressResult, LinkJobResult, ResendResult, SaveDescriptionResult, SaveRoomsResult, SendResult, SiteSheetResult } from "@/lib/quotes/types";

/** Server actions for the quote page. Each checks the quoter allowlist inside. */

export async function linkToJobAction(quoteRecordId: string, opportunityId: string): Promise<LinkJobResult> {
  return linkToJob(String(quoteRecordId ?? ""), String(opportunityId ?? ""));
}

export async function createJobAction(quoteRecordId: string, pick: { pipelineId: string; stageId: string }): Promise<LinkJobResult> {
  return createJobForQuote(String(quoteRecordId ?? ""), pick);
}

export async function confirmAddressAction(quoteRecordId: string, shown: string): Promise<ConfirmAddressResult> {
  return confirmAddress(String(quoteRecordId ?? ""), String(shown ?? ""));
}

export async function sendQuoteAction(versionId: string, input: unknown): Promise<SendResult> {
  return sendQuote(String(versionId ?? ""), input);
}

/** Mark as sent, sending nothing (Albert, 2026-11-17); only the Settings list may. */
export async function markSentAction(versionId: string, input: unknown): Promise<SendResult> {
  return markQuoteSent(String(versionId ?? ""), input);
}

export async function resendQuoteAction(versionId: string, input: unknown): Promise<ResendResult> {
  return resendQuote(String(versionId ?? ""), input);
}

/* Acceptance (2026-10-27): on the customer's behalf, retrying the hand-off, cancelling. */

export async function acceptForCustomerAction(versionId: string, input: unknown): Promise<StaffAcceptResult> {
  return acceptForCustomer(String(versionId ?? ""), input);
}

export async function retryHandoffAction(versionId: string): Promise<StaffAcceptResult> {
  return retryHandoff(String(versionId ?? ""));
}

export async function cancelAcceptanceAction(versionId: string, reason: string): Promise<CancelResult> {
  return cancelAcceptance(String(versionId ?? ""), String(reason ?? ""));
}

/** Make a change after acceptance (2026-10-27): a new version, from the contract as it stands, opened in the editor. */
export async function makeChangeAction(versionId: string): Promise<SaveResult> {
  return makeChange(String(versionId ?? ""));
}

export async function saveRoomsAction(quoteRecordId: string, seen: string, rooms: unknown): Promise<SaveRoomsResult> {
  return saveRooms(String(quoteRecordId ?? ""), String(seen ?? ""), rooms);
}

/** The quote's Building Type (2026-12-01): one of the four, set or changed from the quote header. */
export async function saveBuildingAction(quoteRecordId: string, seen: string, building: string): Promise<SaveBuildingResult> {
  return saveBuilding(String(quoteRecordId ?? ""), String(seen ?? ""), String(building ?? ""));
}

/** The quote's description (2026-11-03): a staff-only label shown under the customer on All quotes. */
export async function saveDescriptionAction(quoteRecordId: string, seen: string, description: string): Promise<SaveDescriptionResult> {
  return saveDescription(String(quoteRecordId ?? ""), String(seen ?? ""), String(description ?? ""));
}

/** The Site sheet tab's Save check (2026-10-28): the fields as a person corrected them. */
export async function saveSiteSheetAction(quoteRecordId: string, seen: string, sheet: unknown, checked: boolean = true): Promise<SiteSheetResult> {
  return saveSiteSheet(String(quoteRecordId ?? ""), String(seen ?? ""), sheet, checked !== false);
}

/* Invoices and receipts (2026-10-30). */

/** The job's CompanyCam photos for picking the site sheet (2026-11-03). The quote's own link is read in Airtable. */
export async function camSheetPhotosAction(quoteRecordId: string): Promise<CamSheetPhotosResult> {
  return sheetCamPhotos(String(quoteRecordId ?? ""));
}

/** The job's CompanyCam photos for the Photos drawer (2026-11-29). The quote's own link is read in Airtable. */
export async function jobPhotosAction(quoteRecordId: string): Promise<CompanyCamResult> {
  return jobCamPhotos(String(quoteRecordId ?? ""));
}

/** Start over on a sheet (2026-11-03): clears what was read, compare-and-swap. The photos stay. */
export async function clearSheetAction(quoteRecordId: string, seen: string, kind: "stairs" | "flooring"): Promise<SiteSheetResult> {
  return clearSheet(String(quoteRecordId ?? ""), String(seen ?? ""), kind === "flooring" ? "flooring" : "stairs");
}

export async function saveFloorSheetAction(quoteRecordId: string, seen: string, sheet: unknown, checked: boolean = true): Promise<SiteSheetResult> {
  return saveFloorSheet(String(quoteRecordId ?? ""), String(seen ?? ""), sheet, checked !== false);
}

/** The checked flooring sheet priced into options for the editor's draft (2026-11-03). Writes nothing. */
export async function floorOptionsAction(sheet: unknown, taken: unknown): Promise<FloorOptionsResult> {
  return floorOptions(sheet, taken);
}

export async function issueBillingAction(versionId: string, choice: BillingChoice): Promise<BillingResult> {
  return issueBilling(String(versionId ?? ""), { showCredit: choice?.showCredit === true });
}

export async function emailBillingAction(versionId: string, choice: BillingChoice): Promise<BillingResult> {
  return emailBilling(String(versionId ?? ""), { showCredit: choice?.showCredit === true, as: typeof choice?.as === "string" ? choice.as : null });
}

/** Payout cards (2026-11-04): Quotes → Payouts, refused if it changed since the page opened. */
export async function savePayoutsAction(quoteRecordId: string, seen: string, cards: unknown): Promise<SavePayoutsResult> {
  return savePayouts(String(quoteRecordId ?? ""), String(seen ?? ""), cards);
}

/** Special Instructions (2026-12-10): Quotes → Installer Instructions, refused if it changed since the page opened. */
export async function saveInstructionsAction(quoteRecordId: string, seen: string, instructions: unknown, review?: boolean): Promise<SavePayoutsResult> {
  return saveInstructions(String(quoteRecordId ?? ""), String(seen ?? ""), instructions, review === true);
}

/** Create CompanyCam + folder (2026-11-16): starts Make's booked steps for this quote; the site is not confirmed. */
export async function requestJobFilesAction(versionId: string): Promise<JobFilesResult> {
  return requestJobFiles(String(versionId ?? ""));
}

/** Create Notion project (Albert, 2026-12-30): makes or links the job's Titan Projects row; the quote is not accepted. */
export async function createEarlyProjectAction(versionId: string): Promise<EarlyProjectResult> {
  return createEarlyProject(String(versionId ?? ""));
}

/** Delete quote, project and opportunity (Albert, 2026-12-01): what it will do, then the delete once "Delete" is typed. Albert only, checked inside. */
export async function deletePreviewAction(versionId: string): Promise<DeletePreviewResult> {
  return deletePreview(String(versionId ?? ""));
}

export async function deleteQuoteAction(versionId: string, typed: string): Promise<DeleteResult> {
  return deleteQuote(String(versionId ?? ""), String(typed ?? ""));
}

/** Email company files (Albert, 2026-12-07): what the popup offers, then the send. Signed in, checked inside. */
export async function companyFilesPickAction(versionId: string): Promise<CompanyFilesPick> {
  return companyFilesPick(String(versionId ?? ""));
}

export async function emailCompanyFilesAction(versionId: string, input: unknown): Promise<CompanyFilesSent> {
  return emailCompanyFiles(String(versionId ?? ""), input);
}

/** Take a file uploaded by hand off the quote (2026-12-17). The upload itself is `/api/attachment` (too big for an action). */
export async function removeQuoteFileAction(versionId: string, kind: string): Promise<UploadsResult> {
  return removeQuoteFile(String(versionId ?? ""), String(kind ?? ""));
}
