import type { Actor } from "../types";
import { addNotification, getPrd03Data, logAudit } from "../store";
import { today } from "../dates";
import { getResourcesData, updateResources } from "./store";
import { cancellationCheck, reservationEffects, validateBooking, type BookingInput } from "./reservations";
import type { Reservation } from "./types";
import { withEventHolds } from "./eventHolds";

export function saveReservation(resourceId: string, actor: Actor, input: BookingInput, id?: string) {
  const stored = getResourcesData(), data = withEventHolds(stored, getPrd03Data().events), resource = data.resources.find((r) => r.id === resourceId);
  const existing = id ? data.reservations.find((b) => b.id === id && b.resourceId === resourceId) : undefined;
  if (!resource || (id && !existing)) throw Error("This reservation is unavailable.");
  const result = validateBooking(resource, data, actor, input, getPrd03Data(), existing);
  if (!result.valid) throw Error(result.errors.join(" "));
  const reservation: Reservation = { ...existing, id: existing?.id ?? `reservation-${crypto.randomUUID()}`, resourceId, start: input.start, end: input.end,
    bookedByPersonId: existing?.bookedByPersonId ?? actor.person.id, onBehalfOfPersonId: input.onBehalfOfPersonId,
    attendees: [...new Set(input.attendees)], purpose: input.purpose.trim(), status: "confirmed", createdAt: existing?.createdAt ?? today().toISOString(), linkedEventId: existing?.linkedEventId ?? null };
  updateResources((d) => ({ ...d, reservations: existing ? d.reservations.map((b) => b.id === existing.id ? reservation : b) : [...d.reservations, reservation] }));
  const effects = reservationEffects(resource, reservation, actor, existing ? "changed" : "created", input.reason);
  effects.notes.forEach(addNotification); logAudit(effects.audit);
  return reservation;
}
export function cancelReservation(id: string, actor: Actor, reason: string) {
  const data = getResourcesData(), booking = data.reservations.find((b) => b.id === id);
  const resource = data.resources.find((r) => r.id === booking?.resourceId);
  if (!booking || !resource) throw Error("This reservation is unavailable.");
  const check = cancellationCheck(resource, booking, actor, reason);
  if (!check.allowed) throw Error(check.reason);
  const cancelled: Reservation = { ...booking, status: "cancelled" };
  updateResources((d) => ({ ...d, reservations: d.reservations.map((b) => b.id === id ? cancelled : b) }));
  const effects = reservationEffects(resource, cancelled, actor, "cancelled", reason);
  effects.notes.forEach(addNotification); logAudit(effects.audit);
  return cancelled;
}