import type { Person } from "../types";
import type { CalendarEntry } from "../calendar/projection";
import type { ResourcesData } from "./types";
import { dateKey, slotKey } from "./availability";

/** Read-only renderer bridge, never written into event data. */
export function shiftEntries(person: Person, data: ResourcesData, range: { start: Date; end: Date }, showCancelled = false, query = ""): CalendarEntry[] {
  return data.shifts.flatMap((s) => {
    const r = data.resources.find((r) => r.id === s.resourceId);
    if (!r || s.status === "draft" || !s.assignedPersonIds.includes(person.id) || (s.status === "cancelled" && !showCancelled) || new Date(s.start) >= range.end || new Date(s.end) <= range.start || (query && !r.name.toLowerCase().includes(query.trim().toLowerCase()))) return [];
    const date = dateKey(new Date(s.start)), id = `shift:${slotKey(s)}`;
    const event: CalendarEntry['event'] = { id, kind: "event", title: r.name, category: "personal", description: "You're on shift", startAt: s.start, endAt: s.end, allDay: false, recurrence: null, location: { type: "in_person", roomName: r.location }, hostPersonId: person.id, isPersonal: true, personal: true, ownerPersonId: person.id, ownerUnitId: r.ownerUnitId, status: s.status === "cancelled" ? "cancelled" : "published", rsvpRequired: false, createdBy: person.id, createdAt: s.start, updatedAt: s.start };
    const occ = { eventId: id, occurrenceDate: date, startAt: s.start, endAt: s.end, cancelled: s.status === "cancelled" };
    return [{ key: id, sourceType: "shift", sourceId: slotKey(s), occurrenceDate: date, startAt: s.start, endAt: s.end, title: r.name, status: s.status === "cancelled" ? "cancelled" : "scheduled", originUnitId: r.ownerUnitId, reason: s.assignments?.some((a) => a.personId === person.id && !a.releasedAt && a.actorId !== person.id) ? "Assigned to you" : "You're on shift", link: { to: "/calendar/resources/$resourceId", params: { resourceId: r.id }, search: { date, slot: slotKey(s), view: "week", from: undefined, booking: undefined } }, event, occ }];
  });
}