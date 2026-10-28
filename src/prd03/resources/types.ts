import type { Audience, ScopedItem } from "../types";

export type ResourceKind = "room" | "desk" | "equipment" | "floor_time" | "desk_duty" | "phone_duty";
export interface ShiftRules {
  signUpWindowDays: number;
  perPersonLimit: { count: number; period: "week" | "month" };
  releaseNoticeHours: number;
  maxHoursPerPeriod?: number;
}
export interface OpenRules {
  advanceBookingDays: number | null; minDurationMinutes: number; maxDurationMinutes: number;
  maxActivePerPerson: number; cancellationNoticeHours: number;
}
export interface Resource {
  id: string; name: string; kind: ResourceKind; reservationType: "open" | "shift";
  ownerUnitId: string; publicationUnitId: string; audience: Audience;
  visibilityMode: "inherit" | "restricted"; eligibility?: Audience | undefined;
  description: string; capacity: number; amenities: string[]; location: string;
  status: "active" | "inactive";
  hours?: { days: number[]; opens: string; closes: string }[] | undefined;
  slotStep?: number | undefined;
  shiftRules?: ShiftRules | undefined;
  openRules?: OpenRules | undefined;
  templates?: ShiftTemplate[] | undefined;
  /** When false, template-generated slots start as Draft. Undefined means on. */
  autoPublish?: boolean | undefined;
}
export interface ShiftTemplate {
  id: string; name: string; start: string; end: string; headcount: number;
  recurrence: import("../types").Recurrence | null; effectiveFrom: string; effectiveUntil?: string | undefined;
}
export interface Reservation {
  id: string; resourceId: string; start: string; end: string; bookedByPersonId: string;
  status: "confirmed" | "cancelled";
  onBehalfOfPersonId?: string | null; attendees?: string[]; purpose?: string;
  createdAt?: string; linkedEventId?: string | null;
  /** Set only on computed event holds (never stored). */ eventHostId?: string;
}
export interface ShiftSlot {
  resourceId: string; start: string; end: string; headcount: number; assignedPersonIds: string[];
  status?: "active" | "cancelled" | "draft";
  templateId?: string | undefined; manual?: boolean | undefined;
  assignments?: { personId: string; signedUpAt: string; actorId: string; releasedAt?: string; overrideReason?: string }[];
}
export interface ResourcesData { version: number; resources: Resource[]; reservations: Reservation[]; shifts: ShiftSlot[] }
/** Resource kind is its physical/duty type; the shared permission kind remains resource. */
export const resourceItem = (r: Resource): ScopedItem => ({
  id: r.id, kind: "resource", ownerUnitId: r.ownerUnitId, publicationUnitId: r.publicationUnitId,
  audience: r.audience, eligibility: r.eligibility, visibilityMode: r.visibilityMode,
  resourceState: r.status, reservationType: r.reservationType,
});
export const RESOURCE_KIND_LABELS: Record<ResourceKind, string> = {
  room: "Room", desk: "Desk", equipment: "Equipment", floor_time: "Floor time", desk_duty: "Desk duty", phone_duty: "Phone duty",
};