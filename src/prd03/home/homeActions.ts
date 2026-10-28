import { format, parseISO } from "date-fns";
import type { Prd03Data } from "../types";
import { DEFAULT_PERSONA_ID } from "../seed";
import { addNotification, removeRsvp } from "../store";
import { promoteFromWaitlist, saveRsvpWithCapacity } from "../events/rsvpActions";
import { resolveRsvp, shouldNotifyHost } from "../events/rsvp";

/**
 * Home's Going toggle writes the same shared RSVP record the Calendar uses.
 * going=true saves "Going"; going=false removes the answer (back to no response).
 */
export function setHomeGoing(d: Prd03Data, eventId: string, occurrenceDate: string | null, going: boolean) {
  const e = d.events.find((x) => x.id === eventId);
  if (!e) return;
  const me = d.people.find((p) => p.id === DEFAULT_PERSONA_ID);
  if (!going) { removeRsvp(eventId, DEFAULT_PERSONA_ID, occurrenceDate); promoteFromWaitlist(eventId, occurrenceDate); return; }
  const prev = resolveRsvp(d.rsvps, eventId, DEFAULT_PERSONA_ID, occurrenceDate);
  const saved = saveRsvpWithCapacity(d, e, { eventId, occurrenceDate, personId: DEFAULT_PERSONA_ID, status: "going" });
  if (saved !== "going") return;
  if (shouldNotifyHost(prev, "going") && me)
    addNotification({ recipientId: e.hostPersonId, type: "event_rsvp", title: `${me.name} is going to ${e.title}`, body: `Going for ${format(parseISO(e.startAt), "EEE, MMM d")}`, link: `/calendar/events/${e.id}` });
}
