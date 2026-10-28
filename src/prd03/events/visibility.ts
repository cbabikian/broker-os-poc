import type { Actor, CalendarEvent, EventCategory, Occurrence, Person } from "../types";
import { canAdminister, canView } from "../permissions";
import { getDescendants, getManagedUnitIds, getRoot, getUnit, getVisibleUnitIds, isWithin } from "../orgScope";
import { isOwner } from "../ownership";
import { effectiveEvent, expandOccurrences } from "./recurrence";

export interface EventFilters {
  calendars: EventCategory[];
  /** "all" | "brokerage" | a unit id */
  office: string;
  includeBelow: boolean;
  showCancelled: boolean;
  q: string;
}
export interface VisibleOccurrence { event: CalendarEvent; occ: Occurrence }

/** Status + permission rules only (no page filters). */
export function canSeeEvent(user: Actor, e: CalendarEvent, showCancelled: boolean, contextId?: string) {
  if (e.isPersonal) return isOwner(e, user) && canView(user, e).allowed;
  if (e.status === "draft") return e.createdBy === user.person.id || canAdminister(user, e).allowed;
  if (e.status === "cancelled" && !showCancelled) return false;
  return canView(user, e, { contextId }).allowed;
}

function matchesOffice(user: Actor, e: CalendarEvent, office: string, includeBelow: boolean) {
  if (office === "all") return true;
  if (office === "brokerage") return !e.isPersonal && e.ownerUnitId === getRoot(user.org)?.id;
  const units = [e.ownerUnitId, ...(e.audience?.unitIds ?? [])];
  return units.some((u) => u === office || (includeBelow && isWithin(user.org, u, office)));
}

export function locationText(user: Actor, e: CalendarEvent) {
  const l = e.location;
  const officeName = l.officeId ? getUnit(user.org, l.officeId)?.name : undefined;
  const place = [l.roomName, officeName].filter(Boolean).join(", ");
  if (l.type === "virtual") return place ? `Virtual · ${place}` : "Virtual";
  if (l.type === "hybrid") return `${place || "In person"} + virtual`;
  return place || "In person";
}

function matchesSearch(user: Actor, people: Person[], e: CalendarEvent, q: string) {
  if (!q.trim()) return true;
  const host = people.find((p) => p.id === e.hostPersonId)?.name ?? "";
  const hay = [e.title, e.description, locationText(user, e), host].join(" ").toLowerCase();
  return hay.includes(q.trim().toLowerCase());
}

export function getVisibleEvents(
  user: Actor,
  filters: EventFilters,
  range: { start: Date; end: Date },
  data: { events: CalendarEvent[]; people: Person[] },
  opts: { contextId?: string | undefined } = {},
): VisibleOccurrence[] {
  return data.events
    .filter((e) => canSeeEvent(user, e, filters.showCancelled, opts.contextId))
    .filter((e) => filters.calendars.includes(e.category))
    .filter((e) => matchesOffice(user, e, filters.office, filters.includeBelow))
    .filter((e) => matchesSearch(user, data.people, e, filters.q))
    .flatMap((event) => expandOccurrences(event, range.start, range.end)
      // Cancelled dates show (struck through) only with "Show cancelled"; deleted personal dates never show.
      .filter((occ) => !occ.cancelled || (filters.showCancelled && !event.isPersonal))
      .map((occ) => ({ event: effectiveEvent(event, occ), occ })))
    .sort((a, b) => a.occ.startAt.localeCompare(b.occ.startAt));
}

/** Offices offered in the office filter: locations the user can see or manage, from the org tree. */
export function getOfficeOptions(user: Actor) {
  const ids = new Set([...getVisibleUnitIds(user), ...getManagedUnitIds(user)]);
  return user.org.units.filter((u) => ids.has(u.id) && u.isLocation);
}
export const hasUnitsBelow = (user: Actor, unitId: string) => getDescendants(user.org, unitId).length > 0;

/** Occurrence to show for a deep link: the requested date, else the next upcoming one, else the first. */
export function pickOccurrence(e: CalendarEvent, date: string | undefined, now: Date): Occurrence | undefined {
  const all = expandOccurrences(e, new Date(new Date(e.startAt).getTime() - 86400000), new Date(new Date(e.startAt).getTime() + 400 * 86400000))
    .filter((o) => !(o.cancelled && e.isPersonal));
  return (date && all.find((o) => o.occurrenceDate === date)) || all.find((o) => new Date(o.endAt) > now) || all[all.length - 1];
}
