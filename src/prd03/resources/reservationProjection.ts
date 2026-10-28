import type { Person } from "../types";
import type { CalendarEntry } from "../calendar/projection";
import { dateKey } from "./availability";
import { myReservations } from "./reservations";
import type { ResourcesData } from "./types";

/** Compatibility values for existing calendar renderers only; no event is written or RSVP'd. */
export function reservationEntries(person: Person, data: ResourcesData, range: { start: Date; end: Date }, showCancelled = false, query = ""): CalendarEntry[] {
  return myReservations(data, person.id).flatMap((b) => {
    const resource = data.resources.find((r) => r.id === b.resourceId);
    if (!resource || (b.status === "cancelled" && !showCancelled) || new Date(b.start) >= range.end || new Date(b.end) <= range.start) return [];
    const title = `${resource.name}${b.purpose ? ` · ${b.purpose}` : ""}`;
    if (query && !title.toLowerCase().includes(query.trim().toLowerCase())) return [];
    const date = dateKey(new Date(b.start)), id = `reservation:${b.id}`;
    const event: CalendarEntry['event'] = {
      id, kind: "event", title, category: "personal", description: b.purpose ?? "Reservation", startAt: b.start, endAt: b.end,
      allDay: false, recurrence: null, location: { type: "in_person", roomName: resource.name }, hostPersonId: b.bookedByPersonId,
      isPersonal: true, personal: true, ownerPersonId: person.id, ownerUnitId: resource.ownerUnitId,
      status: b.status === "cancelled" ? "cancelled" : "published", rsvpRequired: false,
      createdBy: b.bookedByPersonId, createdAt: b.createdAt ?? b.start, updatedAt: b.createdAt ?? b.start,
    };
    const occ = { eventId: id, occurrenceDate: date, startAt: b.start, endAt: b.end, cancelled: b.status === "cancelled" };
    return [{ key: `reservation:${b.id}`, sourceType: "reservation", sourceId: b.id, occurrenceDate: date, startAt: b.start, endAt: b.end,
      title, status: b.status === "cancelled" ? "cancelled" : "scheduled", originUnitId: resource.ownerUnitId,
      reason: b.bookedByPersonId === person.id ? "You booked this" : "Booked for you",
      link: { to: "/calendar/resources/$resourceId", params: { resourceId: resource.id }, search: { date, booking: b.id, view: "day", from: undefined, slot: undefined } }, event, occ }];
  });
}