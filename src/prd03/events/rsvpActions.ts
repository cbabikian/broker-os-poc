import type { CalendarEvent, Prd03Data } from "../types";
import { addNotification, getPrd03Data, upsertRsvp } from "../store";
import { effectiveStatus, promotedNotice, promotionAfter, type RsvpWrite } from "./capacity";

/** Saves an RSVP honoring capacity (Going becomes Waitlisted when full), then fills any freed spot. Returns the saved status. */
export function saveRsvpWithCapacity(d: Prd03Data, e: CalendarEvent, r: RsvpWrite) {
  const status = effectiveStatus(d, e, r.occurrenceDate, r.personId, r.status);
  upsertRsvp({ ...r, status });
  promoteFromWaitlist(e.id, r.occurrenceDate);
  return status;
}

/** Promotes the first waitlisted person if a spot is free and notifies them. */
export function promoteFromWaitlist(eventId: string, occurrenceDate: string | null) {
  const d = getPrd03Data();
  const e = d.events.find((x) => x.id === eventId);
  if (!e) return null;
  const next = promotionAfter(d, e, occurrenceDate);
  if (!next) return null;
  upsertRsvp({ eventId, occurrenceDate, personId: next.person.id, status: "going", ...(next.note ? { note: next.note } : {}) });
  addNotification({ recipientId: next.person.id, ...promotedNotice(e, eventId) });
  return next.person.id;
}
