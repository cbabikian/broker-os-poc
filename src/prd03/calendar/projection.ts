import { seedTasks } from "../tasks/seed";
import type { TasksData } from "../tasks/types";
import { taskCalendarEntries } from "../tasks/calendarProjection";
import type { Actor, CalendarEvent, Occurrence, Person, Prd03Data } from "../types";
import { buildActor } from "../seed";
import { getUnit, isInAudience } from "../orgScope";
import { CATEGORY_IDS } from "../events/categories";
import { getVisibleEvents, type EventFilters, type VisibleOccurrence } from "../events/visibility";
import { resolveRsvp } from "../events/rsvp";
import { awaitingResponse } from "./schedule";
import { today } from "../dates";
import { seedResources } from "../resources/seed";
import type { ResourcesData } from "../resources/types";
import { reservationEntries } from "../resources/reservationProjection";
import { shiftEntries } from "../resources/shiftProjection";

export type CalendarSourceType = "personal_event" | "event_rsvp" | "event_assigned" | (string & {});
export interface CalendarEntry {
  key: string;
  sourceType: CalendarSourceType;
  sourceId: string;
  occurrenceDate: string;
  startAt: string;
  endAt: string;
  title: string;
  status: "scheduled" | "cancelled";
  originLabel?: string;
  overdue?: boolean;
  originUnitId: string;
  reason: "Personal" | "You RSVP'd Going" | "You RSVP'd Maybe" | "Assigned to you" | (string & {});
  link: { to: "/tasks/$taskId"; params: { taskId: string }; search: { from: string } }
    | { to: "/calendar/events/$eventId"; params: { eventId: string }; search: { date: string } }
    | { to: "/calendar/resources/$resourceId"; params: { resourceId: string }; search: { date: string; booking: string | undefined; view: string; from: undefined; slot: string | undefined } };
  /** Read-time bridge to existing Calendar views and original-record details, never persisted. */
  event: CalendarEvent;
  occ: Occurrence;
}
type Range = { start: Date; end: Date };
interface AdapterContext { person: Person; actor: Actor; data: Prd03Data; occurrences: VisibleOccurrence[]; resources: ResourcesData; tasks: TasksData; filters: EventFilters }
export interface CalendarSourceAdapter {
  id: string;
  label: string;
  defaultOn: boolean;
  sourceType: CalendarSourceType;
  read: (context: AdapterContext, range: Range) => { item: VisibleOccurrence; reason: CalendarEntry["reason"] }[];
  readEntries?: (context: AdapterContext, range: Range) => CalendarEntry[];
}

/** Register future reservation/shift/task adapters here; My Calendar reads this registry directly. */
export const CALENDAR_ENTRY_ADAPTERS: CalendarSourceAdapter[] = [
  { id: "tasks", label: "My tasks", defaultOn: false, sourceType: "task", read: () => [], readEntries: ({ person, data, tasks, filters }, range) => taskCalendarEntries(person, data, tasks, range, filters.q) },
  { id: "shifts", label: "My shifts", defaultOn: true, sourceType: "shift", read: () => [], readEntries: ({ person, resources, filters }, range) => shiftEntries(person, resources, range, filters.showCancelled, filters.q) },
  { id: "reservations", label: "My reservations", defaultOn: true, sourceType: "reservation", read: () => [],
    readEntries: ({ person, resources, filters }, range) => reservationEntries(person, resources, range, filters.showCancelled, filters.q) },
  { id: "personal", label: "My calendar", defaultOn: true, sourceType: "personal_event",
    read: ({ person, occurrences }) => occurrences.filter(({ event }) => event.isPersonal && (event.ownerPersonId ?? event.createdBy) === person.id).map((item) => ({ item, reason: "Personal" })) },
  { id: "attending", label: "Events and training I'm attending", defaultOn: true, sourceType: "event_rsvp",
    read: ({ person, data, occurrences }) => occurrences.flatMap((item) => {
      if (item.event.isPersonal) return [];
      const status = resolveRsvp(data.rsvps, item.event.id, person.id, item.event.recurrence ? item.occ.occurrenceDate : null)?.status;
      return status === "going" || status === "maybe" ? [{ item, reason: status === "going" ? "You RSVP'd Going" : "You RSVP'd Maybe" }] : [];
    }) },
  { id: "assigned", label: "Assigned to me", defaultOn: true, sourceType: "event_assigned",
    read: ({ actor, occurrences }) => occurrences.filter(({ event }) => !event.isPersonal && event.attendanceMode === "required" && isInAudience(event.audience, actor)).map((item) => ({ item, reason: "Assigned to you" })) },
];
export const CALENDAR_OVERLAYS = [
  { id: "awaiting", label: "Invitations awaiting my response", defaultOn: false },
  { id: "context", label: "Other events and training in my current view", defaultOn: false },
] as const;
export const calendarSources = () => [...CALENDAR_ENTRY_ADAPTERS, ...CALENDAR_OVERLAYS];
export const defaultCalendarSources = () => calendarSources().filter((s) => s.defaultOn).map((s) => s.id);

export interface CalendarEntryOptions { data: Prd03Data; tasks?: TasksData | undefined; resources?: ResourcesData | undefined; filters?: EventFilters | undefined; sources?: readonly string[] | undefined }
/** Signed-in identity only. No viewing-role or organizational-context argument exists. */
export function getMyCalendarEntries(person: Person, range: Range, options: CalendarEntryOptions): CalendarEntry[] {
  const { data } = options;
  const actor = buildActor(data, person.id);
  const filters = options.filters ?? { calendars: CATEGORY_IDS, office: "all", includeBelow: false, showCancelled: false, q: "" };
  const occurrences = getVisibleEvents(actor, filters, range, data).filter(({ event }) => event.status !== "draft");
  const sources = options.sources ?? defaultCalendarSources();
  const entries = new Map<string, CalendarEntry>();
  for (const adapter of CALENDAR_ENTRY_ADAPTERS) {
    if (!sources.includes(adapter.id)) continue;
    const context = { person, actor, data, occurrences, filters, tasks: options.tasks ?? seedTasks(), resources: options.resources ?? seedResources() };
    for (const entry of adapter.readEntries?.(context, range) ?? []) entries.set(entry.key, entry);
    for (const { item: { event, occ }, reason } of adapter.read(context, range)) {
      // Different reasons for the same source/date never create duplicate occurrences.
      const identity = `${event.id}:${occ.occurrenceDate}`;
      if (entries.has(identity)) continue;
      entries.set(identity, {
        key: `${adapter.sourceType}:${event.id}:${occ.occurrenceDate}`, sourceType: adapter.sourceType,
        sourceId: event.id, occurrenceDate: occ.occurrenceDate, startAt: occ.startAt, endAt: occ.endAt,
        title: event.title, status: event.status === "cancelled" ? "cancelled" : "scheduled",
        originUnitId: event.ownerUnitId, reason,
        link: { to: "/calendar/events/$eventId", params: { eventId: event.id }, search: { date: occ.occurrenceDate } }, event, occ,
      });
    }
  }
  return [...entries.values()].sort((a, b) => a.startAt.localeCompare(b.startAt) || a.key.localeCompare(b.key));
}

export type CalendarItem = VisibleOccurrence & { entry?: CalendarEntry; originLabel?: string; tentative?: boolean };
/** Only optional in-view items use the viewing actor; commitments and invitations use true identity. */
export function myCalendarItems(person: Person, data: Prd03Data, filters: EventFilters, range: Range,
  contextId: string, viewingActor: Actor, sources: readonly string[] = defaultCalendarSources(), now = today(), resources?: ResourcesData, tasks?: TasksData): CalendarItem[] {
  const actor = buildActor(data, person.id);
  const entries = getMyCalendarEntries(person, range, { data, filters, sources, resources, tasks });
  // Exclude all commitments from overlays, even if their source checkbox is switched off.
  const committed = new Set(getMyCalendarEntries(person, range, { data, filters, resources, tasks }).map((e) => `${e.event.id}:${e.occurrenceDate}`));
  const awaiting = sources.includes("awaiting") ? getVisibleEvents(actor, filters, range, data).filter((v) => awaitingResponse(actor, data, v, now) && v.event.attendanceMode !== "required") : [];
  const context = sources.includes("context") ? getVisibleEvents(viewingActor, filters, range, data, { contextId }).filter((v) => !v.event.isPersonal && v.event.status !== "draft") : [];
  const items = new Map<string, CalendarItem>();
  entries.forEach((entry) => items.set(`${entry.event.id}:${entry.occurrenceDate}`, { event: entry.event, occ: entry.occ, entry }));
  for (const [list, tentative] of [[awaiting, true], [context, false]] as const) {
    list.forEach((v) => {
      const key = `${v.event.id}:${v.occ.occurrenceDate}`;
      if (!committed.has(key) && !items.has(key)) items.set(key, { ...v, tentative });
    });
  }
  return [...items.values()].map((v) => ({ ...v, originLabel: v.entry?.originLabel ?? getUnit(data.org, v.event.ownerUnitId)?.name ?? v.event.ownerUnitId }))
    .sort((a, b) => a.occ.startAt.localeCompare(b.occ.startAt));
}