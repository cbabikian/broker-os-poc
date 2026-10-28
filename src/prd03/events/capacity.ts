import type { CalendarEvent, Prd03Data, Rsvp, RsvpStatus } from "../types";
import { deriveRoster, resolveRsvp, type RosterRow } from "./rsvp";

/**
 * Event capacity and waitlist (preview of a future capability).
 * Capacity counts Going only; the waitlist is ordered by response time.
 */
export const CAPACITY_MIN = 1;
export const CAPACITY_MAX = 500;
type D = Pick<Prd03Data, "org" | "people" | "roleAssignments" | "rsvps">;

export const hasCapacity = (e: Pick<CalendarEvent, "capacity" | "isPersonal">) => !e.isPersonal && typeof e.capacity === "number" && e.capacity > 0;

export function goingCount(d: D, e: CalendarEvent, occurrenceDate: string | null) {
  return deriveRoster(d, e, occurrenceDate).filter((r) => r.status === "going").length;
}
/** Waitlisted invitees, earliest response first. */
export function waitlist(d: D, e: CalendarEvent, occurrenceDate: string | null): RosterRow[] {
  return deriveRoster(d, e, occurrenceDate).filter((r) => r.status === "waitlisted")
    .sort((a, b) => (a.respondedAt ?? "").localeCompare(b.respondedAt ?? ""));
}
export function capacityState(d: D, e: CalendarEvent, occurrenceDate: string | null) {
  if (!hasCapacity(e)) return null;
  const going = goingCount(d, e, occurrenceDate);
  const list = waitlist(d, e, occurrenceDate);
  return { capacity: e.capacity!, going, waitlisted: list.length, full: going >= e.capacity!, list };
}
/** 1-based waitlist position, or null when the person isn't waitlisted. */
export function waitlistPosition(d: D, e: CalendarEvent, occurrenceDate: string | null, personId: string) {
  const i = waitlist(d, e, occurrenceDate).findIndex((r) => r.person.id === personId);
  return i < 0 ? null : i + 1;
}
export const capacityLine = (c: { capacity: number; going: number; waitlisted: number }) =>
  `${c.going} of ${c.capacity} spots filled${c.waitlisted ? ` · ${c.waitlisted} on the waitlist` : ""}`;

/** Going is replaced by the waitlist when full (unless the person already holds a spot). */
export function effectiveStatus(d: D, e: CalendarEvent, occurrenceDate: string | null, personId: string, wanted: RsvpStatus): RsvpStatus {
  if (wanted !== "going" || !hasCapacity(e)) return wanted;
  const prev = resolveRsvp(d.rsvps, e.id, personId, occurrenceDate);
  if (prev?.status === "going") return "going";
  return goingCount(d, e, occurrenceDate) >= e.capacity! ? "waitlisted" : "going";
}

/** After a change, the first waitlisted person is promoted if a spot is free. Returns who to promote. */
export function promotionAfter(d: D, e: CalendarEvent, occurrenceDate: string | null): RosterRow | null {
  const c = capacityState(d, e, occurrenceDate);
  if (!c || c.going >= c.capacity) return null;
  return c.list[0] ?? null;
}

/** Capacity may not drop below the current Going count. */
export function capacityError(value: number | undefined, currentGoing: number): string | undefined {
  if (value === undefined || !Number.isFinite(value) || !Number.isInteger(value) || value < CAPACITY_MIN || value > CAPACITY_MAX) return `Capacity must be a whole number from ${CAPACITY_MIN} to ${CAPACITY_MAX}.`;
  if (value < currentGoing) return `${currentGoing} people are already going. Capacity can't be lower than that.`;
  return undefined;
}

export type RsvpWrite = { eventId: string; occurrenceDate: string | null; personId: string; status: RsvpStatus; note?: string };
export const promotedNotice = (e: CalendarEvent, eventId: string) => ({ type: "event_waitlist_promoted", title: `A spot opened up: you're now going to ${e.title}`, body: "You were first on the waitlist.", link: `/calendar/events/${eventId}` });
export type { Rsvp };
