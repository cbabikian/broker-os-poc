import type { Actor } from "../types";
import { can } from "../permissions";
import { addDays, startOfDay, today } from "../dates";
import { openStatus, resourceSearch } from "./hub";
import { resourceItem, type Resource, type Reservation, type ResourcesData, type ShiftSlot } from "./types";

export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseDate = (value?: string) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today();
  const d = new Date(`${value}T09:00:00`);
  return Number.isFinite(d.getTime()) && dateKey(d) === value ? d : today();
};
export const detailSearch = (s: Record<string, unknown>) => ({
  view: typeof s['view'] === "string" ? s['view'] : undefined,
  date: typeof s['date'] === "string" ? s['date'] : undefined,
  from: typeof s['from'] === "string" ? s['from'] : undefined,
  slot: typeof s['slot'] === "string" ? s['slot'] : undefined,
  booking: typeof s['booking'] === "string" ? s['booking'] : undefined,
  ...(s['tab'] === "roster" ? { tab: "roster" as const } : {}),
}) as { view: string | undefined; date: string | undefined; from: string | undefined; slot: string | undefined; booking: string | undefined; tab?: "roster" | undefined };
export const hubReturn = (from?: string) => resourceSearch(Object.fromEntries(new URLSearchParams(from ?? "")));
export const serializeHub = (search: object) => new URLSearchParams(Object.entries(search).filter(([k, v]) => k !== "resource" && v !== undefined).map(([k, v]) => [k, String(v)])).toString();
export const resourceDetailAccess = (r: Resource, actor: Actor, contextId: string) => ({
  inContext: can(actor, "view", resourceItem(r), { contextId }).allowed,
  allowed: can(actor, "view", resourceItem(r), { contextId }).allowed || can(actor, "view", resourceItem(r)).allowed,
});
export const isResourceManager = (r: Resource, actor: Actor) => can(actor, "administer", resourceItem(r)).allowed;
export const maySeePeople = (r: Resource, actor: Actor, personIds: string[]) => personIds.includes(actor.person.id)
  || isResourceManager(r, actor) || can(actor, r.reservationType === "shift" ? "signup" : "reserve", resourceItem(r)).allowed;
const minute = (s: string) => { const [h = 0, m = 0] = s.split(":").map(Number); return h * 60 + m; };
const atMinute = (d: Date, m: number) => { const x = startOfDay(d); x.setMinutes(m); return x; };
export function openingWindows(r: Resource, day: Date) {
  if (r.status === "inactive") return [];
  return (r.hours ?? [{ days: [1, 2, 3, 4, 5], opens: "08:00", closes: "18:00" }])
    .filter((h) => h.days.includes(day.getDay())).map((h) => ({ start: atMinute(day, minute(h.opens)), end: atMinute(day, minute(h.closes)) }))
    .filter((w) => w.end > w.start).sort((a, b) => a.start.getTime() - b.start.getTime());
}
export function dayBookings(r: Resource, data: ResourcesData, day: Date) {
  const start = startOfDay(day), end = addDays(start, 1);
  return data.reservations.filter((b) => b.resourceId === r.id && b.status === "confirmed" && new Date(b.start) < end && new Date(b.end) > start)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}
const bookedDuring = (bookings: Reservation[], start: Date, end: Date) => bookings.filter((b) => new Date(b.start) < end && new Date(b.end) > start);
export function dayTimeline(r: Resource, data: ResourcesData, day: Date, now = today()) {
  const windows = openingWindows(r, day), bookings = dayBookings(r, data, day);
  const step = Math.max(1, Math.min(120, r.slotStep ?? 30));
  const blocks: { start: Date; end: Date; state: "closed" | "booked" | "free"; bookings: Reservation[]; now: boolean }[] = [];
  const start = startOfDay(day), end = addDays(start, 1);
  let cursor = start;
  const push = (a: Date, b: Date, state: "closed" | "booked" | "free", reservations: Reservation[] = []) => blocks.push({ start: a, end: b, state, bookings: reservations, now: now >= a && now < b });
  // Bookings kept after hours changed stay visible inside closed time as booked blocks.
  const closed = (a: Date, b: Date) => {
    let at = a;
    for (const bk of bookedDuring(bookings, a, b)) {
      const s = new Date(Math.max(at.getTime(), new Date(bk.start).getTime())), e = new Date(Math.min(b.getTime(), new Date(bk.end).getTime()));
      if (e <= at) continue;
      if (s > at) push(at, s, "closed");
      push(s, e, "booked", bookedDuring(bookings, s, e)); at = e;
    }
    if (at < b) push(at, b, "closed");
  };
  for (const window of windows) {
    if (window.start > cursor) closed(cursor, window.start);
    for (let a = window.start; a < window.end;) {
      const b = new Date(Math.min(window.end.getTime(), a.getTime() + step * 60000));
      const occupied = bookedDuring(bookings, a, b);
      push(a, b, occupied.length ? "booked" : "free", occupied); a = b;
    }
    cursor = window.end;
  }
  if (cursor < end) closed(cursor, end);
  return blocks;
}
function bookedMinutes(bookings: Reservation[], start: Date, end: Date) {
  const ranges = bookings.map((b) => [Math.max(start.getTime(), new Date(b.start).getTime()), Math.min(end.getTime(), new Date(b.end).getTime())])
    .filter(([a = 0, b = 0]) => b > a).sort(([a = 0], [b = 0]) => a - b);
  let cursor = start.getTime(), occupied = 0;
  for (const [a = 0, b = 0] of ranges) { occupied += Math.max(0, b - Math.max(a, cursor)); cursor = Math.max(cursor, b); }
  return occupied / 60000;
}
export function monthDayState(r: Resource, data: ResourcesData, day: Date) {
  const windows = openingWindows(r, day), bookings = dayBookings(r, data, day);
  const total = windows.reduce((sum, w) => sum + (w.end.getTime() - w.start.getTime()) / 60000, 0);
  const booked = windows.reduce((sum, w) => sum + bookedMinutes(bookings, w.start, w.end), 0);
  return total === 0 ? "Closed" : booked === 0 ? "Open" : booked >= total ? "Fully booked" : "Partly booked";
}
export function todaySnapshot(r: Resource, data: ResourcesData, now = today()) {
  const bookings = dayBookings(r, data, now);
  const remaining = openingWindows(r, now).reduce((sum, w) => {
    const start = new Date(Math.max(now.getTime(), w.start.getTime()));
    return sum + Math.max(0, (w.end.getTime() - start.getTime()) / 60000 - bookedMinutes(bookings, start, w.end));
  }, 0);
  const next = data.reservations.filter((b) => b.resourceId === r.id && b.status === "confirmed" && new Date(b.start) > now)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())[0];
  return { status: openStatus(r, data, now).label, next, freeHours: Math.round(remaining / 60 * 100) / 100 };
}
export const slotKey = (s: ShiftSlot) => `${s.resourceId}|${s.start}`;
export const slotsOnDay = (r: Resource, data: ResourcesData, day: Date) => data.shifts.filter((s) => s.resourceId === r.id && dateKey(new Date(s.start)) === dateKey(day)).sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
export const slotFacts = (s: ShiftSlot, personId: string) => ({ filled: new Set(s.assignedPersonIds).size, open: Math.max(0, s.headcount - new Set(s.assignedPersonIds).size), you: s.assignedPersonIds.includes(personId) });
export const shiftDayFacts = (r: Resource, data: ResourcesData, day: Date, personId: string) => {
  const slots = slotsOnDay(r, data, day);
  return { openSlots: slots.filter((s) => s.status !== "cancelled" && slotFacts(s, personId).open > 0).length, you: slots.some((s) => slotFacts(s, personId).you), total: slots.length };
};
export const coverageGaps = (r: Resource, data: ResourcesData, actor: Actor) => isResourceManager(r, actor) ? data.shifts.filter((s) => s.resourceId === r.id && s.status !== "cancelled" && new Date(s.end) > today() && slotFacts(s, actor.person.id).open > 0).sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()) : [];