import { can } from "../permissions";
import { buildActor } from "../seed";
import { addDays, startOfDay, today } from "../dates";
import type { Actor, AuditEntry, Notification, Prd03Data } from "../types";
import { dateKey, isResourceManager, openingWindows } from "./availability";
import { withOpenRules } from "./seed";
import { resourceItem, type Resource, type Reservation, type ResourcesData } from "./types";

export interface BookingInput { start: string; end: string; purpose: string; attendees: string[]; onBehalfOfPersonId: string | null; reason?: string }
export const rulesFor = (r: Resource) => withOpenRules(r).openRules;
export function bookingRulesText(r: Resource) {
  const rules = rulesFor(r);
  if (!rules) return "Shift signup rules are not configured.";
  return `${rules.advanceBookingDays === null ? "No advance booking limit" : `Book up to ${rules.advanceBookingDays} days ahead`}. ${rules.minDurationMinutes}–${rules.maxDurationMinutes} minutes per booking. Up to ${rules.maxActivePerPerson} active bookings per person for this resource. Cancel at least ${rules.cancellationNoticeHours} hours before the start.`;
}
export const belongsTo = (b: Reservation, personId: string) => b.bookedByPersonId === personId || b.onBehalfOfPersonId === personId;
export const myReservations = (data: ResourcesData, personId: string) => data.reservations.filter((b) => belongsTo(b, personId) && data.resources.some((r) => r.id === b.resourceId && r.reservationType === "open")).sort((a, b) => a.start.localeCompare(b.start));
export const canManageBooking = (r: Resource, b: Reservation, actor: Actor) => b.bookedByPersonId === actor.person.id || isResourceManager(r, actor);
export function validateBooking(r: Resource, data: ResourcesData, actor: Actor, input: BookingInput, people: Prd03Data, existing?: Reservation, now = today()) {
  const errors: string[] = [];
  if (r.reservationType !== "open") errors.push("Shift signup is not available yet.");
  const permission = can(actor, "reserve", resourceItem(r));
  if (!permission.allowed) errors.push(permission.reason);
  if (existing && (!canManageBooking(r, existing, actor) || existing.status !== "confirmed")) errors.push("You can't change this reservation.");
  const beneficiary = input.onBehalfOfPersonId;
  if (beneficiary && (!existing || beneficiary !== existing.onBehalfOfPersonId) && !isResourceManager(r, actor)) errors.push("Only a manager of this resource's owning unit can book on behalf of someone.");
  if (beneficiary) {
    const person = people.people.find((p) => p.id === beneficiary);
    if (!person || !can(buildActor(people, beneficiary), "reserve", resourceItem(r)).allowed) errors.push("The selected person isn't eligible to reserve this resource.");
  }
  if (input.attendees.some((id) => !people.people.some((p) => p.id === id))) errors.push("Choose attendees from the people list.");
  if (!input.purpose.trim() || input.purpose.trim().length > 120) errors.push("Add a purpose (up to 120 characters).");
  const start = new Date(input.start), end = new Date(input.end), duration = (end.getTime() - start.getTime()) / 60000;
  const rules = rulesFor(r);
  if (!Number.isFinite(duration) || duration <= 0) errors.push("Choose an end time after the start time.");
  if (start < now) errors.push("Choose a time that isn't in the past.");
  if (!openingWindows(r, start).some((w) => start >= w.start && end <= w.end && end > start)) errors.push("The resource is closed at that time. Choose a time within opening hours.");
  const step = r.slotStep ?? 30;
  if ((start.getHours() * 60 + start.getMinutes()) % step || (end.getHours() * 60 + end.getMinutes()) % step || start.getSeconds() || end.getSeconds()) errors.push(`Choose times in ${step}-minute steps.`);
  if (rules) {
    if (duration < rules.minDurationMinutes) errors.push(`Book at least ${rules.minDurationMinutes} minutes.`);
    if (duration > rules.maxDurationMinutes) errors.push(`Book no more than ${rules.maxDurationMinutes} minutes.`);
    if (rules.advanceBookingDays !== null && startOfDay(start) > addDays(startOfDay(now), rules.advanceBookingDays)) errors.push(`Book no more than ${rules.advanceBookingDays} days ahead.`);
    for (const id of new Set([existing?.bookedByPersonId ?? actor.person.id, ...(beneficiary ? [beneficiary] : [])])) {
      const count = data.reservations.filter((b) => b.id !== existing?.id && b.resourceId === r.id && b.status === "confirmed" && new Date(b.end) > now && belongsTo(b, id)).length;
      if (count >= rules.maxActivePerPerson) errors.push(`The active-booking limit of ${rules.maxActivePerPerson} for this resource has been reached.`);
    }
  }
  const conflicts = data.reservations.filter((b) => b.id !== existing?.id && b.resourceId === r.id && b.status === "confirmed" && new Date(b.start) < end && new Date(b.end) > start);
  if (conflicts.length) errors.push(`This time overlaps an existing booking or event: ${conflicts.map((b) => `${new Date(b.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}–${new Date(b.end).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`).join(", ")}. Choose a free time.`);
  return { valid: errors.length === 0, errors: [...new Set(errors)], conflicts };
}
export function freeSuggestions(r: Resource, data: ResourcesData, actor: Actor, input: BookingInput, people: Prd03Data, existing?: Reservation) {
  const start = new Date(input.start), duration = Math.max(rulesFor(r)?.minDurationMinutes ?? 30, (new Date(input.end).getTime() - start.getTime()) / 60000);
  if (!Number.isFinite(duration)) return [];
  const candidates: BookingInput[] = [];
  for (const w of openingWindows(r, start)) for (let at = w.start.getTime(); at + duration * 60000 <= w.end.getTime(); at += (r.slotStep ?? 30) * 60000) {
    const candidate = { ...input, start: new Date(at).toISOString(), end: new Date(at + duration * 60000).toISOString() };
    if (validateBooking(r, data, actor, { ...candidate, purpose: input.purpose || "Reservation" }, people, existing).valid) candidates.push(candidate);
  }
  return candidates.sort((a, b) => Math.abs(new Date(a.start).getTime() - start.getTime()) - Math.abs(new Date(b.start).getTime() - start.getTime())).slice(0, 3);
}
export function cancellationCheck(r: Resource, b: Reservation, actor: Actor, reason: string, now = today()) {
  if (b.status !== "confirmed" || new Date(b.end) <= now) return { allowed: false, reason: "This reservation is no longer active." };
  if (!canManageBooking(r, b, actor)) return { allowed: false, reason: "Only the booker or an owning-unit manager can cancel this reservation." };
  const hours = rulesFor(r)?.cancellationNoticeHours ?? 0;
  if (new Date(b.start).getTime() - now.getTime() < hours * 3600000) {
    if (!isResourceManager(r, actor)) return { allowed: false, reason: `Cancel at least ${hours} hours before the start. Contact a resource manager.` };
    if (!reason.trim()) return { allowed: false, reason: "Enter a reason to override the cancellation notice rule." };
  }
  return { allowed: true, reason: "" };
}
export function reservationEffects(r: Resource, b: Reservation, actor: Actor, action: "created" | "changed" | "cancelled", reason = "") {
  const recipients = new Set([b.bookedByPersonId, ...(b.onBehalfOfPersonId ? [b.onBehalfOfPersonId] : []), ...(action === "created" ? [] : b.attendees ?? [])]);
  const link = `/calendar/resources/${encodeURIComponent(r.id)}?date=${dateKey(new Date(b.start))}&booking=${encodeURIComponent(b.id)}`;
  const notes: Omit<Notification, "id" | "createdAt" | "readAt">[] = [...recipients].map((recipientId) => ({ recipientId, type: `reservation_${action}`, title: `Reservation ${action}`, body: `${r.name} · ${b.purpose ?? "Reservation"}${reason ? ` · ${reason}` : ""}`, link }));
  const audit: Omit<AuditEntry, "id" | "at"> = { entityType: "reservation", entityId: b.id, action, actorId: actor.person.id, summary: `${r.name}: reservation ${action}${reason ? ` · ${reason}` : ""}`, details: { start: b.start, end: b.end, bookedByPersonId: b.bookedByPersonId, onBehalfOfPersonId: b.onBehalfOfPersonId ?? null } };
  return { notes, audit };
}