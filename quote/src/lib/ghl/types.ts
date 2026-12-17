/** Shapes the app reads from GHL. Types only, safe to import anywhere. */

export type GhlContact = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  /** Read for Address arrived (2026-10-27): a postal code they texted fills only a blank one. */
  postalCode?: string | null;
  /** Quote Origin and the contact's own Source (2026-10-27): replaced by the pick unless already an exact option. */
  origin?: string | null;
  source?: string | null;
  /** The contact's assigned user and followers, GHL user ids (2026-12-07: the sender is one of them after a send). */
  assignedTo?: string | null;
  followers?: string[];
};

export type GhlOpportunity = {
  id: string;
  name: string | null;
  status: string | null;
  pipelineId: string | null;
  stageId: string | null;
  updatedAt: string | null;
  /** When it was last opened, won, lost or abandoned. */
  statusChangedAt: string | null;
  /** Its CompanyCam URL: set once the job's folder and CompanyCam project were made. */
  companyCamUrl: string | null;
  /** Its Job Folder (2026-11-18): the OneDrive folder's link, set with the CompanyCam URL. Absent reads as none. */
  folderUrl?: string | null;
  /** Its Project Address, to tell two jobs of one customer apart. */
  siteAddress: string | null;
  /** Its Source (2026-10-27): replaced by the picked origin unless it is already one of the exact options. */
  source?: string | null;
  /** When it was made (2026-12-17): a CompanyCam project older than it is an earlier job's. Absent reads as unknown. */
  createdAt?: string | null;
};

/** One of a contact's conversations in GHL; its messages come separately (src/lib/conversation/thread.ts). */
export type GhlConversation = { id: string; lastMessageAt: string | null };

/** One opportunity's site, from its Project Address / Project City custom fields. */
export type GhlSite = { address: string | null; city: string | null };

export type GhlPipeline = { id: string; name: string; stages: { id: string; name: string }[] };
