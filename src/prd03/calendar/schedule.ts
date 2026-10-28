import type { Actor, CalendarEvent, Prd03Data } from "../types";
import { today } from "../dates";
import { getUnit } from "../orgScope";
import { canView } from "../permissions";
import { isVisibleInContext, publicationUnits } from "../access";
import { getVisibleEvents, type EventFilters, type VisibleOccurrence } from "../events/visibility";
import { mayRsvp, resolveRsvp, rsvpLock } from "../events/rsvp";
import { isActionable } from "../events/manage";

export const SCHEDULE_SOURCES = [
  { id: "personal", label: "My calendar", defaultOn: true },
  { id: "attending", label: "Events I'm attending", defaultOn: true },
  { id: "awaiting", label: "Invitations awaiting my response", defaultOn: true },
  { id: "context", label: "Events and training in my current view", defaultOn: false },
] as const;
export type ScheduleSource = typeof SCHEDULE_SOURCES[number]["id"];
export const DEFAULT_SCHEDULE_SOURCES: ScheduleSource[] = SCHEDULE_SOURCES.filter((s) => s.defaultOn).map((s) => s.id);
export const responseFor = (actor: Actor, data: Prd03Data, v: VisibleOccurrence) =>
  resolveRsvp(data.rsvps, v.event.id, actor.person.id, v.event.recurrence ? v.occ.occurrenceDate : null)?.status;
export const awaitingResponse = (actor: Actor, data: Prd03Data, v: VisibleOccurrence, now = today()) =>
  !v.event.isPersonal && v.event.status === "published" && v.event.rsvpRequired && mayRsvp(actor, v.event) && !rsvpLock(v.event, v.occ, now).locked && !responseFor(actor, data, v);

/** Personal schedule and its optional context overlay share the existing recurrence/visibility pipeline. */
export function mySchedule(actor: Actor, data: Prd03Data, filters: EventFilters, range: { start: Date; end: Date }, contextId: string,
  sources: readonly string[] = DEFAULT_SCHEDULE_SOURCES, now = today()): VisibleOccurrence[] {
  const personal = getVisibleEvents(actor, filters, range, data).filter((v) => {
    const response = responseFor(actor, data, v);
    return v.event.isPersonal ? sources.includes("personal") : v.event.status !== "draft" && (
      (sources.includes("attending") && (response === "going" || response === "maybe")) ||
      (sources.includes("awaiting") && awaitingResponse(actor, data, v, now)));
  });
  const overlay = sources.includes("context") ? getVisibleEvents(actor, filters, range, data, { contextId }).filter((v) => !v.event.isPersonal && v.event.status !== "draft") : [];
  return [...new Map([...personal, ...overlay].map((v) => [`${v.event.id}:${v.occ.occurrenceDate}`, v])).values()]
    .sort((a, b) => a.occ.startAt.localeCompare(b.occ.startAt));
}
export interface DiscoveryFilters { source?: string | undefined; status?: string | undefined; rsvp?: string | undefined; from?: string | undefined; to?: string | undefined }
export function publicationLevels(actor: Actor, e: CalendarEvent): string[] {
  return [...new Set(publicationUnits(e).flatMap((id) => { const unit = getUnit(actor.org, id); return unit ? [unit.levelId] : []; }))];
}
export function discoveryEvents(actor: Actor, data: Prd03Data, filters: EventFilters, range: { start: Date; end: Date }, contextId: string, discovery: DiscoveryFilters = {}, now = today()) {
  return getVisibleEvents(actor, { ...filters, showCancelled: filters.showCancelled || discovery.status === "cancelled" }, range, data, { contextId }).filter((v) => {
    const e = v.event;
    if (e.isPersonal || !isVisibleInContext(e, actor, contextId) || !canView(actor, e, { contextId }).allowed) return false;
    if (discovery.source && !publicationLevels(actor, e).includes(discovery.source)) return false;
    if (e.status === "draft" && !isActionable(actor, e)) return false;
    if (discovery.status === "drafts" ? e.status !== "draft" : e.status === "draft" && discovery.status !== undefined) return false;
    if (discovery.status === "cancelled" && e.status !== "cancelled") return false;
    if (discovery.status === "upcoming" && (e.status !== "published" || new Date(v.occ.endAt) <= now)) return false;
    if (discovery.status === "past" && (e.status !== "published" || new Date(v.occ.endAt) > now)) return false;
    const occurrenceDay = v.occ.startAt.slice(0, 10);
    if (discovery.from && occurrenceDay < discovery.from) return false;
    if (discovery.to && occurrenceDay > discovery.to) return false;
    if (discovery.rsvp === "needs_response" && !awaitingResponse(actor, data, v, now)) return false;
    if (discovery.rsvp === "not_eligible" && mayRsvp(actor, e)) return false;
    if (["going", "maybe", "declined"].includes(discovery.rsvp ?? "") && responseFor(actor, data, v) !== discovery.rsvp) return false;
    return true;
  });
}
/** Context constrains management listings, never the underlying permission. */
export const managedInContext = (actor: Actor, events: CalendarEvent[], contextId: string) =>
  events.filter((e) => !e.isPersonal && isActionable(actor, e) && isVisibleInContext(e, actor, contextId) && canView(actor, e, { contextId }).allowed);