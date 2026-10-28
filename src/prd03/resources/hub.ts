import type { Actor } from "../types";
import { today } from "../dates";
import { can } from "../permissions";
import { resourceItem, RESOURCE_KIND_LABELS, type Resource, type ResourcesData } from "./types";

export function resourceSearch(raw: Record<string, unknown>) {
  return {
    q: typeof raw['q'] === "string" && raw['q'] ? raw['q'] : undefined,
    chip: typeof raw['chip'] === "string" && raw['chip'] !== "all" ? raw['chip'] : undefined,
    type: typeof raw['type'] === "string" && raw['type'] !== "all" ? raw['type'] : undefined,
    owner: typeof raw['owner'] === "string" && raw['owner'] !== "all" ? raw['owner'] : undefined,
    available: raw['available'] === true || raw['available'] === "true" ? true : undefined,
    eligible: raw['eligible'] === true || raw['eligible'] === "true" ? true : undefined,
    resource: typeof raw['resource'] === "string" && raw['resource'] ? raw['resource'] : undefined,
    mine: raw['mine'] === true || raw['mine'] === "true" ? true : undefined,
  };
}
export type ResourceSearch = ReturnType<typeof resourceSearch>;
export const emptyResourceSearch = () => resourceSearch({});
export const visibleResources = (data: ResourcesData, actor: Actor, contextId: string) =>
  data.resources.filter((r) => can(actor, "view", resourceItem(r), { contextId }).allowed);
export function resourceCounts(resources: Resource[]) {
  return { all: resources.length, open: resources.filter((r) => r.reservationType === "open").length,
    shift: resources.filter((r) => r.reservationType === "shift").length };
}
const time = (date: Date) => date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export function openStatus(resource: Resource, data: ResourcesData, now = today()) {
  if (resource.status === "inactive") return { available: false, label: "Inactive" };
  if (resource.reservationType !== "open") return { available: false, label: "Shift-based" };
  if (resource.hours) {
    const minutes = now.getHours() * 60 + now.getMinutes();
    const toMinutes = (s: string) => { const [h = NaN, m = NaN] = s.split(":").map(Number); return h * 60 + m; };
    const withinHours = resource.hours.some((h) => h.days.includes(now.getDay()) && minutes >= toMinutes(h.opens) && minutes < toMinutes(h.closes));
    if (!withinHours) return { available: false, label: "Outside opening hours" };
  }
  const bookings = data.reservations.filter((r) => r.resourceId === resource.id && r.status === "confirmed")
    .map((r) => ({ start: new Date(r.start).getTime(), end: new Date(r.end).getTime() }))
    .sort((a, b) => a.start - b.start);
  let until = now.getTime();
  for (const booking of bookings) if (booking.start <= until && booking.end > until) until = booking.end;
  return until > now.getTime() ? { available: false, label: `Booked until ${time(new Date(until))}` }
    : { available: true, label: "Available now" };
}
export function shiftStatus(resource: Resource, data: ResourcesData, now = today()) {
  const slot = data.shifts.filter((s) => s.resourceId === resource.id && s.status !== "cancelled" && new Date(s.end) > now)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())[0];
  if (!slot) return { label: "No upcoming shifts", spots: 0 };
  const start = new Date(slot.start);
  return { label: `${start <= now ? "Current shift" : "Next shift"}: ${start.toLocaleDateString("en-US", { weekday: "short" })} ${time(start)}`,
    spots: Math.max(0, slot.headcount - new Set(slot.assignedPersonIds).size) };
}
/** Presentation alias only; shared permission results and role configuration remain unchanged. */
const accessReason = (reason: string) => reason === "Reserved for Office Admins or Brokerage Admins." ? "Reserved for brokers" : reason;
export function resourceAccess(resource: Resource, actor: Actor, contextId: string) {
  const result = can(actor, resource.reservationType === "shift" ? "signup" : "reserve", resourceItem(resource), { contextId });
  return { allowed: result.allowed, label: result.allowed ? resource.reservationType === "shift" ? "You can sign up" : "You can reserve" : "View only",
    reason: result.allowed ? "" : accessReason(result.reason), inactive: resource.status === "inactive" };
}
export function filterResources(resources: Resource[], data: ResourcesData, actor: Actor, contextId: string, search: ResourceSearch) {
  const query = (search.q ?? "").trim().toLowerCase();
  const chip = search.chip === "open" || search.chip === "shift" ? search.chip : "all";
  const type = search.type && search.type in RESOURCE_KIND_LABELS ? search.type : undefined;
  return resources.filter((r) => (!query || `${r.name} ${r.description}`.toLowerCase().includes(query))
    && (chip === "all" || r.reservationType === chip) && (!type || r.kind === type)
    && (!search.owner || r.ownerUnitId === search.owner)
    && (!search.available || openStatus(r, data).available)
    && (!search.eligible || resourceAccess(r, actor, contextId).allowed));
}