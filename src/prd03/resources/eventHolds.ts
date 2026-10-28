import { can } from "../permissions";
import { addDays, startOfDay, today } from "../dates";
import { effectiveEvent, expandOccurrences } from "../events/recurrence";
import { canSeeEvent } from "../events/visibility";
import type { Actor, CalendarEvent, Occurrence, Prd03Data } from "../types";
import { isResourceManager, openingWindows } from "./availability";
import { resourceItem, type Reservation, type Resource, type ResourcesData } from "./types";

/** Holds are computed from events, never stored. Window covers past context and the planning horizon. */
export const HOLD_RANGE = (now = today()) => ({ start: addDays(startOfDay(now), -90), end: addDays(startOfDay(now), 370) });
export const HOLD_PREFIX = "hold:";
export const isHold = (b: Pick<Reservation, "id">) => b.id.startsWith(HOLD_PREFIX);
/** Resources an event may hold: active open rooms and equipment. */
export const holdableResource = (r: Resource) => r.reservationType === "open" && (r.kind === "room" || r.kind === "equipment");

export interface EventHold { id: string; resourceId: string; eventId: string; occurrenceDate: string; start: string; end: string; title: string; hostPersonId: string; event: CalendarEvent; occ: Occurrence }
const holdsEvent = (e: CalendarEvent) => e.status === "published" && !e.isPersonal;
export function holdsOf(e: CalendarEvent, range = HOLD_RANGE()): EventHold[] {
  if (!holdsEvent(e)) return [];
  return expandOccurrences(e, range.start, range.end).flatMap((occ) => {
    if (occ.cancelled) return [];
    const eff = effectiveEvent(e, occ), resourceId = eff.location.type !== "virtual" ? eff.location.resourceId : undefined;
    return resourceId ? [{ id: `${HOLD_PREFIX}${e.id}:${occ.occurrenceDate}`, resourceId, eventId: e.id, occurrenceDate: occ.occurrenceDate, start: occ.startAt, end: occ.endAt, title: eff.title, hostPersonId: eff.hostPersonId, event: e, occ }] : [];
  });
}
export const eventHolds = (events: CalendarEvent[], range = HOLD_RANGE()) => events.flatMap((e) => holdsOf(e, range));
const asReservation = (h: EventHold): Reservation => ({ id: h.id, resourceId: h.resourceId, start: h.start, end: h.end, bookedByPersonId: "", status: "confirmed", linkedEventId: h.eventId, purpose: h.title, eventHostId: h.hostPersonId });
/** Read-only merge for availability, conflicts and impact. Never write the result back. */
export function withEventHolds(data: ResourcesData, events: CalendarEvent[], range = HOLD_RANGE()): ResourcesData {
  const holds = eventHolds(events, range);
  return holds.length ? { ...data, reservations: [...data.reservations.filter((b) => !isHold(b)), ...holds.map(asReservation)] } : data;
}

/** Label for a hold block: event title when the viewer can see the event, otherwise "Booked". */
export function holdLabel(b: Reservation, viewer: Actor, events: CalendarEvent[]) {
  const e = events.find((x) => x.id === b.linkedEventId);
  return e && canSeeEvent(viewer, e, false) ? (b.purpose || e.title) : "Booked";
}

/** Who may select a resource for an event: eligible reservers, or managers of the owning unit. */
export function holdSelectable(r: Resource, actor: Actor) {
  if (!holdableResource(r)) return { allowed: false, reason: "Not a reservable room or equipment." };
  if (r.status !== "active") return { allowed: false, reason: "Inactive" };
  if (!can(actor, "view", resourceItem(r)).allowed && !isResourceManager(r, actor)) return { allowed: false, reason: "Not visible to you." };
  if (isResourceManager(r, actor) || can(actor, "configure", resourceItem(r)).allowed) return { allowed: true, reason: "" };
  const reserve = can(actor, "reserve", resourceItem(r));
  return reserve.allowed ? { allowed: true, reason: "" } : { allowed: false, reason: `Not eligible: ${reserve.reason}` };
}
export const locationOptions = (data: ResourcesData, actor: Actor) => data.resources
  .filter((r) => holdableResource(r) && r.status === "active" && (can(actor, "view", resourceItem(r)).allowed || isResourceManager(r, actor)))
  .map((r) => ({ resource: r, ...holdSelectable(r, actor) }))
  .sort((a, b) => a.resource.name.localeCompare(b.resource.name));

export interface HoldConflict { label: string; start: string; end: string; kind: "event" | "reservation" }
export interface HoldCheck { errors: string[]; conflicts: HoldConflict[]; suggestions: { start: string; end: string }[] }
const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) => new Date(a.start) < new Date(b.end) && new Date(a.end) > new Date(b.start);
/**
 * Hard check for an event linked to a resource, across every occurrence (exceptions applied).
 * Blocking: conflicts with other events/reservations, closed hours, eligibility. Booking duration,
 * advance window and per-person limits are reservation rules and do not apply to events.
 * `replacing` lists event ids whose current holds are superseded by `candidates` (edits, splits).
 */
export function checkEventHolds(candidates: CalendarEvent[], allEvents: CalendarEvent[], data: ResourcesData, actor: Actor, replacing: string[] = [], now = today()): HoldCheck {
  const ids = new Set([...replacing, ...candidates.map((c) => c.id)]);
  const mine = candidates.flatMap((c) => holdsOf({ ...c, status: "published", isPersonal: false }, { start: now, end: HOLD_RANGE(now).end }));
  const errors = new Set<string>(), conflicts: HoldConflict[] = [];
  const others = eventHolds(allEvents.filter((e) => !ids.has(e.id)));
  for (const h of mine) {
    const r = data.resources.find((x) => x.id === h.resourceId);
    if (!r) { errors.add("The selected resource is unavailable."); continue; }
    const sel = holdSelectable(r, actor);
    if (!sel.allowed) errors.add(`${r.name}: ${sel.reason}`);
    const s = new Date(h.start), e = new Date(h.end);
    if (!openingWindows(r, s).some((w) => s >= w.start && e <= w.end)) errors.add(`${r.name} is closed at ${s.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${s.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.`);
    for (const o of others) if (o.resourceId === r.id && overlaps(h, o)) conflicts.push({ kind: "event", label: o.title, start: o.start, end: o.end });
    for (const b of data.reservations) if (!isHold(b) && b.resourceId === r.id && b.status === "confirmed" && overlaps(h, b)) conflicts.push({ kind: "reservation", label: b.purpose ? `Reservation: ${b.purpose}` : "Reservation", start: b.start, end: b.end });
  }
  if (conflicts.length) errors.add(`${conflicts.length === 1 ? "A conflict" : `${conflicts.length} conflicts`} with existing bookings.`);
  const unique = conflicts.filter((c, i) => conflicts.findIndex((x) => x.start === c.start && x.label === c.label) === i);
  const first = mine.find((h) => unique.some((c) => overlaps(h, c)));
  return { errors: [...errors], conflicts: unique, suggestions: first ? freeTimes(first, data, others, now) : [] };
}
/** Nearest free windows of the same duration on the first conflicting day, in the resource's step. */
function freeTimes(h: EventHold, data: ResourcesData, others: EventHold[], now: Date) {
  const r = data.resources.find((x) => x.id === h.resourceId);
  if (!r) return [];
  const start = new Date(h.start), dur = new Date(h.end).getTime() - start.getTime(), step = (r.slotStep ?? 30) * 60000;
  const busy = [...others.filter((o) => o.resourceId === r.id), ...data.reservations.filter((b) => !isHold(b) && b.resourceId === r.id && b.status === "confirmed")];
  const out: { start: string; end: string }[] = [];
  for (const w of openingWindows(r, start)) for (let at = w.start.getTime(); at + dur <= w.end.getTime(); at += step) {
    const c = { start: new Date(at).toISOString(), end: new Date(at + dur).toISOString() };
    if (new Date(at) > now && !busy.some((b) => overlaps(c, b))) out.push(c);
  }
  return out.sort((a, b) => Math.abs(new Date(a.start).getTime() - start.getTime()) - Math.abs(new Date(b.start).getTime() - start.getTime())).slice(0, 3);
}

/** Seeded room names map to resources; the legacy "Training Room" at Austin Central is Training Room A. */
export const ROOM_NAME_MAP: Record<string, string> = { "austin-central|training room": "Training Room A", "cedar-park|conference room": "Cedar Park Conference Room" };
export function matchResource(officeId: string | undefined, roomName: string | undefined, data: ResourcesData) {
  if (!officeId || !roomName?.trim()) return undefined;
  const name = (ROOM_NAME_MAP[`${officeId}|${roomName.trim().toLowerCase()}`] ?? roomName.trim()).toLowerCase();
  return data.resources.find((r) => holdableResource(r) && r.ownerUnitId === officeId && r.name.toLowerCase() === name);
}
/** Links events to matching resources in order; an event whose hold would overlap an existing hold or reservation stays free text and is reported. */
export function linkEventsToResources(events: CalendarEvent[], data: ResourcesData) {
  const linked: string[] = [], conflicts: { eventId: string; with: string }[] = [];
  const out: CalendarEvent[] = [];
  for (const e of events) {
    const r = e.location.type !== "virtual" && !e.location.resourceId && !e.isPersonal ? matchResource(e.location.officeId, e.location.roomName, data) : undefined;
    if (!r) { out.push(e); continue; }
    const next = { ...e, location: { ...e.location, resourceId: r.id } };
    const mine = holdsOf(next), held = eventHolds(out);
    const clash = mine.flatMap((h) => [...held.filter((o) => o.resourceId === r.id && overlaps(h, o)).map((o) => o.eventId), ...data.reservations.filter((b) => !isHold(b) && b.resourceId === r.id && b.status === "confirmed" && overlaps(h, b)).map((b) => b.id)])[0];
    if (clash) { conflicts.push({ eventId: e.id, with: clash }); out.push(e); continue; }
    linked.push(e.id); out.push(next);
  }
  return { events: out, linked, conflicts };
}
/** Hosts whose upcoming holds become ineligible after a resource change: one short informational notice each; holds are kept. */
export function eligibilityHostNotices(before: Resource, after: Resource, events: CalendarEvent[], prd: Pick<Prd03Data, "org" | "people" | "roleAssignments">, buildActor: (p: Pick<Prd03Data, "org" | "people" | "roleAssignments">, id: string) => Actor, now = today()) {
  const hosts = new Set(eventHolds(events).filter((h) => h.resourceId === after.id && new Date(h.end) > now).map((h) => h.hostPersonId));
  return [...hosts].filter((id) => holdSelectable(before, buildActor(prd, id)).allowed && !holdSelectable({ ...after, status: "active" }, buildActor(prd, id)).allowed)
    .map((recipientId) => ({ recipientId, type: "resource_changed", title: "Rules changed; your booking remains", body: `${after.name}. Your existing booking is still confirmed.`, link: "/calendar/resources?mine=true" }));
}
export type { Prd03Data };

/** Reinstating cancelled dates re-runs the same hard checks against the event's reinstated holds. */
export const reinstateHoldCheck = (master: CalendarEvent, upserts: CalendarEvent[], allEvents: CalendarEvent[], data: ResourcesData, actor: Actor, now = today()) =>
  checkEventHolds(upserts.map((u) => ({ ...u, status: "published" as const })), allEvents, data, actor, [master.id], now);
/** Publishing a draft checks the holds it would create; drafts hold nothing until published. */
export const publishHoldCheck = (draft: CalendarEvent, allEvents: CalendarEvent[], data: ResourcesData, actor: Actor, now = today()) =>
  checkEventHolds([{ ...draft, status: "published" }], allEvents, data, actor, [draft.id], now);
