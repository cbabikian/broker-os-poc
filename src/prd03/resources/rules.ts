import type { Actor, AuditEntry, Notification } from "../types";
import { addDays, startOfDay, today } from "../dates";
import { expandRaw, describeRecurrence } from "../events/recurrence";
import { dateKey, openingWindows, slotKey } from "./availability";
import { mayConfigureResource } from "./manage";
import type { Resource, ResourcesData, ShiftSlot, ShiftTemplate } from "./types";

/** Rolling slot horizon generated from schedule templates. */
export const SLOT_HORIZON_DAYS = 56;
export const SLOT_STEPS = [15, 30, 60] as const;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const minute = (s: string) => { const [h = 0, m = 0] = s.split(":").map(Number); return h * 60 + m; };
const atClock = (d: Date, clock: string) => { const x = startOfDay(d); x.setMinutes(minute(clock)); return x; };

export const mayEditRules = (actor: Actor, r: Resource) => mayConfigureResource(actor, r);

/** Weekday hours as one row per day (0 = Sunday). Closed days have open=false. */
export interface DayHours { open: boolean; opens: string; closes: string }
export function hoursByDay(r: Resource): DayHours[] {
  const rows = r.hours ?? [{ days: [1, 2, 3, 4, 5], opens: "08:00", closes: "18:00" }];
  return WEEKDAYS.map((_, day) => { const h = rows.find((x) => x.days.includes(day)); return h ? { open: true, opens: h.opens, closes: h.closes } : { open: false, opens: "08:00", closes: "18:00" }; });
}
export function hoursFromDays(days: DayHours[]): NonNullable<Resource["hours"]> {
  const groups: NonNullable<Resource["hours"]> = [];
  days.forEach((d, day) => { if (!d.open) return; const g = groups.find((x) => x.opens === d.opens && x.closes === d.closes); if (g) g.days.push(day); else groups.push({ days: [day], opens: d.opens, closes: d.closes }); });
  return groups;
}
export const copyToWeekdays = (days: DayHours[], from: number) => days.map((d, i) => i >= 1 && i <= 5 ? { ...days[from]! } : d);
export function hoursText(r: Resource) {
  const days = hoursByDay(r);
  const open = days.map((d, i) => d.open ? `${WEEKDAYS[i]!.slice(0, 3)} ${d.opens}–${d.closes}` : null).filter(Boolean);
  return open.length ? `Open ${open.join(", ")}. Bookings in ${r.slotStep ?? 30}-minute steps.` : "Closed every day.";
}

export function validateOpenRules(r: Resource): string[] {
  const e: string[] = [], o = r.openRules, step = r.slotStep ?? 30;
  if (!o) return ["Booking rules are missing."];
  const days = hoursByDay(r);
  days.forEach((d, i) => { if (d.open && minute(d.opens) >= minute(d.closes)) e.push(`${WEEKDAYS[i]}: start time must be before end time.`); });
  if (!(SLOT_STEPS as readonly number[]).includes(step)) e.push("Slot step must be 15, 30 or 60 minutes.");
  const pos = (n: number) => Number.isInteger(n) && n > 0;
  if (!pos(o.minDurationMinutes) || !pos(o.maxDurationMinutes)) e.push("Durations must be positive whole minutes.");
  if (o.minDurationMinutes > o.maxDurationMinutes) e.push("Minimum duration can't be above the maximum.");
  if (o.minDurationMinutes % step || o.maxDurationMinutes % step) e.push(`Durations must be multiples of the ${step}-minute slot step.`);
  const longest = Math.max(0, ...days.filter((d) => d.open).map((d) => minute(d.closes) - minute(d.opens)));
  if (longest && o.maxDurationMinutes > longest) e.push("Maximum duration must fit within the day's open hours.");
  if (o.advanceBookingDays !== null && !pos(o.advanceBookingDays)) e.push("Booking window must be a positive number of days.");
  if (!pos(o.maxActivePerPerson)) e.push("Maximum active bookings must be a positive whole number.");
  if (!Number.isInteger(o.cancellationNoticeHours) || o.cancellationNoticeHours < 0) e.push("Cancellation notice must be zero or more whole hours.");
  return [...new Set(e)];
}

export function validateShiftRules(r: Resource, data: ResourcesData, now = today()): string[] {
  const e: string[] = [], s = r.shiftRules;
  if (!s) return ["Sign-up rules are missing."];
  const pos = (n: number) => Number.isInteger(n) && n > 0;
  if (!pos(s.signUpWindowDays)) e.push("Sign-up window must be a positive number of days.");
  if (!pos(s.perPersonLimit.count)) e.push("Per-person limit must be a positive whole number.");
  if (!["week", "month"].includes(s.perPersonLimit.period)) e.push("Choose per week or per month.");
  if (s.maxHoursPerPeriod !== undefined && !(s.maxHoursPerPeriod > 0)) e.push("Maximum hours must be positive.");
  if (!Number.isInteger(s.releaseNoticeHours) || s.releaseNoticeHours < 0) e.push("Release notice must be zero or more whole hours.");
  for (const t of r.templates ?? []) {
    const n = t.name.trim() || "Template";
    if (!t.name.trim()) e.push("Each template needs a name.");
    if (minute(t.start) >= minute(t.end)) e.push(`${n}: start time must be before end time.`);
    if (!pos(t.headcount)) e.push(`${n}: headcount must be a positive whole number.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.effectiveFrom)) e.push(`${n}: choose an effective start date.`);
    if (t.effectiveUntil && t.effectiveUntil < t.effectiveFrom) e.push(`${n}: end date must be after the start date.`);
  }
  const plan = planSlots(r, data, now);
  for (const k of plan.headcountConflicts) e.push(`Headcount can't be below the ${k.assigned} people already signed up on ${new Date(k.start).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.`);
  return [...new Set(e)];
}

/** Slots a template produces between now and the horizon. */
export function templateSlots(r: Resource, t: ShiftTemplate, from: Date, to: Date): ShiftSlot[] {
  const first = atClock(new Date(`${t.effectiveFrom}T00:00:00`), t.start);
  const end = atClock(first, t.end);
  const rec = t.recurrence ? { ...t.recurrence, ...(t.effectiveUntil ? { until: new Date(`${t.effectiveUntil}T23:59:00`).toISOString() } : {}) } : null;
  return expandRaw({ id: t.id, startAt: first.toISOString(), endAt: end.toISOString(), recurrence: rec }, from, to)
    .filter((o) => new Date(o.startAt) >= from)
    .map((o) => ({ resourceId: r.id, start: o.startAt, end: o.endAt, headcount: t.headcount, assignedPersonIds: [], status: r.autoPublish === false ? "draft" as const : "active" as const, templateId: t.id }));
}
export const templateText = (t: ShiftTemplate) => `${t.start}–${t.end} · ${t.headcount} ${t.headcount === 1 ? "person" : "people"} · ${t.recurrence ? describeRecurrence(t.recurrence, new Date(`${t.effectiveFrom}T00:00:00`)) : "Once"} from ${t.effectiveFrom}${t.effectiveUntil ? ` to ${t.effectiveUntil}` : ""}`;

const held = (s: ShiftSlot) => s.assignedPersonIds.length > 0;
/**
 * Future template slots without assignments are replaced; assigned slots are kept.
 * Manual and legacy slots (no templateId) are never touched.
 */
export function planSlots(r: Resource, data: ResourcesData, now = today()) {
  const horizon = addDays(startOfDay(now), SLOT_HORIZON_DAYS);
  const generated = (r.templates ?? []).flatMap((t) => templateSlots(r, t, now, horizon));
  const mine = data.shifts.filter((s) => s.resourceId === r.id);
  const future = (s: ShiftSlot) => new Date(s.start) > now;
  const replaceable = mine.filter((s) => s.templateId && future(s) && !held(s));
  const keptTemplate = mine.filter((s) => s.templateId && future(s) && held(s));
  const headcountConflicts: { start: string; assigned: number }[] = [];
  const kept: ShiftSlot[] = [], updated: ShiftSlot[] = [];
  for (const s of keptTemplate) {
    const template = r.templates?.find((t) => t.id === s.templateId);
    const assigned = new Set(s.assignedPersonIds).size;
    if (template && template.headcount < assigned) headcountConflicts.push({ start: s.start, assigned });
    const match = generated.find((g) => g.start === s.start && g.end === s.end);
    if (!match) { kept.push(s); continue; }
    if (!template && match.headcount < assigned) headcountConflicts.push({ start: s.start, assigned });
    updated.push({ ...s, headcount: Math.max(match.headcount, new Set(s.assignedPersonIds).size), templateId: match.templateId });
  }
  const taken = new Set([...mine.filter((s) => !replaceable.includes(s)).map(slotKey)]);
  const added = generated.filter((g) => !taken.has(slotKey(g)));
  const removed = replaceable.filter((s) => !added.some((g) => slotKey(g) === slotKey(s)));
  const shifts = [...data.shifts.filter((s) => !replaceable.includes(s) && !keptTemplate.includes(s)), ...kept, ...updated, ...added];
  return { shifts, kept, added, removed, headcountConflicts };
}
export function previewWeeks(r: Resource, data: ResourcesData, now = today()) {
  const end = addDays(startOfDay(now), 28);
  const slots = planSlots(r, data, now).shifts.filter((s) => s.resourceId === r.id && s.status !== "cancelled" && new Date(s.start) >= startOfDay(now) && new Date(s.start) < end);
  return Array.from({ length: 28 }, (_, i) => { const d = addDays(startOfDay(now), i); return { date: d, slots: slots.filter((s) => dateKey(new Date(s.start)) === dateKey(d)) }; });
}

/** Existing future commitments that the new rules wouldn't allow. They always stay booked. */
export function ruleImpact(before: Resource, after: Resource, data: ResourcesData, now = today()) {
  if (after.reservationType === "open") {
    const o = after.openRules, step = after.slotStep ?? 30;
    const items = data.reservations.filter((b) => b.resourceId === after.id && b.status === "confirmed" && new Date(b.end) > now).map((b) => {
      const s = new Date(b.start), e = new Date(b.end), dur = (e.getTime() - s.getTime()) / 60000;
      const outsideHours = !openingWindows({ ...after, status: "active" }, s).some((w) => s >= w.start && e <= w.end);
      const wasInside = openingWindows({ ...before, status: "active" }, s).some((w) => s >= w.start && e <= w.end);
      const reasons = [outsideHours && "outside open hours", ((s.getHours() * 60 + s.getMinutes()) % step || (e.getHours() * 60 + e.getMinutes()) % step) && "off the slot step", o && (dur < o.minDurationMinutes || dur > o.maxDurationMinutes) && "duration out of range", o && o.advanceBookingDays !== null && startOfDay(s) > addDays(startOfDay(now), o.advanceBookingDays) && "beyond the booking window"].filter((x): x is string => !!x);
      return { id: b.id, start: b.start, end: b.end, people: [b.bookedByPersonId, ...(b.onBehalfOfPersonId ? [b.onBehalfOfPersonId] : []), ...(b.eventHostId ? [b.eventHostId] : [])].filter(Boolean), reasons, notify: outsideHours && wasInside };
    }).filter((x) => x.reasons.length);
    return items;
  }
  const plan = planSlots(after, data, now);
  const alreadyKept = new Set(planSlots(before, data, now).kept.map(slotKey));
  return plan.kept.map((s) => ({ id: slotKey(s), start: s.start, end: s.end, people: s.assignedPersonIds, reasons: ["no longer on the schedule"], notify: !alreadyKept.has(slotKey(s)) }));
}

export function rulesEffects(before: Resource, after: Resource, actor: Actor, data: ResourcesData, now = today()) {
  const keys = ["hours", "slotStep", "openRules", "shiftRules", "templates"] as const;
  const changed = keys.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  const pick = (r: Resource) => Object.fromEntries(keys.map((k) => [k, r[k] ?? null]));
  const audit: Omit<AuditEntry, "id" | "at"> = { entityType: "resource", entityId: after.id, actorId: actor.person.id, action: "rules_changed", summary: `${after.name} · rules changed`, details: { changed, before: pick(before), after: pick(after) } };
  const hoursMoved = JSON.stringify(before.hours) !== JSON.stringify(after.hours) || JSON.stringify(before.templates) !== JSON.stringify(after.templates);
  const recipients = hoursMoved ? [...new Set(ruleImpact(before, after, data, now).filter((i) => i.notify).flatMap((i) => i.people))] : [];
  const notifications: Omit<Notification, "id" | "createdAt" | "readAt">[] = recipients.map((recipientId) => ({ recipientId, type: "resource_changed", title: "Rules changed; your booking remains", body: `${after.name}. Your existing ${after.reservationType === "open" ? "booking" : "shift"} is still confirmed.`, link: "/calendar/resources?mine=true" }));
  return { audit, notifications };
}
