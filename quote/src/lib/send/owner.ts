/**
 * The sender on the GHL contact (Albert, 2026-12-07: "the person assigned to the customer, as well as the follower,
 * should at least one of them have the person sending out the quote. So if the Assigned user is empty; assign it. If
 * it is NOT empty, and it is not the user sending the quote, add them as a follower").
 *
 * Pure: what to ask GHL for, given the contact as GHL has it now and the sender's GHL user id. Never takes anyone off
 * the contact: an assigned user is never replaced and a follower is only ever added. The request bodies are exactly
 * what Make 4975508's `assign` and `follow` routes accept (their filters refuse anything else).
 */

export type ContactOwners = { assignedTo: string | null; followers: string[] };

export type OwnerStep =
  | { kind: "assign"; userId: string }
  | { kind: "follow"; userId: string }
  | { kind: "none"; why: "assigned" | "following" };

const GHL_USER = /^[A-Za-z0-9]{10,40}$/;

export function ownerStep(contact: ContactOwners, senderUserId: string): OwnerStep {
  if (!GHL_USER.test(senderUserId)) throw new Error("Not a GHL user id.");
  if (!contact.assignedTo) return { kind: "assign", userId: senderUserId };
  if (contact.assignedTo === senderUserId) return { kind: "none", why: "assigned" };
  if (contact.followers.includes(senderUserId)) return { kind: "none", why: "following" };
  return { kind: "follow", userId: senderUserId };
}

/** PUT /contacts/{id}: the assigned user only. */
export const assignBody = (userId: string) => JSON.stringify({ assignedTo: userId });

/** POST /contacts/{id}/followers: adds this one follower; GHL keeps the others. */
export const followBody = (userId: string) => JSON.stringify({ followers: [userId] });

/** What to tell the sender when GHL couldn't be changed, so they can do it by hand. */
export function ownerMissedWords(step: OwnerStep, name: string, why: string): string {
  if (step.kind === "assign") return `The quote went, but GHL's contact couldn't be assigned to ${name} (${why}). Assign it in GHL.`;
  if (step.kind === "follow") return `The quote went, but ${name} couldn't be added as a follower on the GHL contact (${why}). Add them in GHL.`;
  return "";
}
