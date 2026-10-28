import { can } from "../permissions";
import { addDays, startOfDay, startOfWeek, today } from "../dates";
import type { Actor, AuditEntry, Notification } from "../types";
import { resourceItem, type Resource, type ResourcesData, type ShiftSlot } from "./types";
import { withShiftRules } from "./seed";
import { dateKey, slotKey } from "./availability";
import { belongsTo } from "./reservations";

export const shiftRulesFor = (r: Resource) => withShiftRules(r).shiftRules;
export function shiftRulesText(r: Resource) {
  const rule = shiftRulesFor(r);
  return rule ? `Sign up up to ${rule.signUpWindowDays} days ahead. Up to ${rule.perPersonLimit.count} shifts per ${rule.perPersonLimit.period} for this resource${rule.maxHoursPerPeriod ? `, maximum ${rule.maxHoursPerPeriod} hours` : ""}. Release at least ${rule.releaseNoticeHours} hours before the start.` : "Sign-up rules are not configured.";
}
export const myShifts = (data: ResourcesData, personId: string) => data.shifts.filter((s) => s.assignedPersonIds.includes(personId) || s.assignments?.some((a) => a.personId === personId && a.releasedAt)).sort((a, b) => a.start.localeCompare(b.start));
export const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) => new Date(a.start) < new Date(b.end) && new Date(a.end) > new Date(b.start);
export function signupCheck(r: Resource, slot: ShiftSlot, data: ResourcesData, actor: Actor, now = today()) {
  const rule = shiftRulesFor(r), permission = can(actor, "signup", resourceItem(r));
  const warnings = data.reservations.some((b) => b.status === "confirmed" && belongsTo(b, actor.person.id) && data.resources.some((item) => item.id === b.resourceId && item.reservationType === "open") && overlaps(slot, b)) ? ["This overlaps your reservation. You can still sign up."] : [];
  let reason = "";
  if (!permission.allowed) reason = `Not eligible: ${permission.reason}`;
  else if (!rule || r.reservationType !== "shift") reason = "This isn't a shift resource.";
  else if (slot.status === "cancelled") reason = "Cancelled";
  else if (slot.status === "draft") reason = "Not published yet.";
  else if (new Date(slot.start) <= now) reason = "This slot has started or is in the past.";
  else if (slot.assignedPersonIds.includes(actor.person.id)) reason = "You're already on this slot.";
  else if (new Set(slot.assignedPersonIds).size >= slot.headcount) reason = "Full";
  else if (startOfDay(new Date(slot.start)) > addDays(startOfDay(now), rule.signUpWindowDays)) reason = `Opens ${addDays(startOfDay(new Date(slot.start)), -rule.signUpWindowDays).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  else {
    const start = new Date(slot.start);
    const periodStart = rule.perPersonLimit.period === "week" ? startOfWeek(start) : new Date(start.getFullYear(), start.getMonth(), 1);
    const periodEnd = rule.perPersonLimit.period === "week" ? addDays(periodStart, 7) : new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const assigned = data.shifts.filter((s) => s.status !== "cancelled" && s.assignedPersonIds.includes(actor.person.id));
    const period = assigned.filter((s) => s.resourceId === r.id && new Date(s.start) >= periodStart && new Date(s.start) < periodEnd);
    if (period.length >= rule.perPersonLimit.count) reason = `${rule.perPersonLimit.period === "week" ? "Weekly" : "Monthly"} limit reached (${rule.perPersonLimit.count}).`;
    else if (assigned.some((s) => slotKey(s) !== slotKey(slot) && overlaps(slot, s))) reason = "Overlaps your shift. Choose another slot.";
    else if (rule.maxHoursPerPeriod && period.reduce((sum, s) => sum + (new Date(s.end).getTime() - new Date(s.start).getTime()) / 3600000, (new Date(slot.end).getTime() - start.getTime()) / 3600000) > rule.maxHoursPerPeriod) reason = `Maximum ${rule.maxHoursPerPeriod} hours per ${rule.perPersonLimit.period} reached.`;
  }
  return { allowed: !reason, reason, warnings };
}
export function releaseCheck(r: Resource, slot: ShiftSlot, actor: Actor, now = today()) {
  if (!slot.assignedPersonIds.includes(actor.person.id)) return { allowed: false, reason: "You can only release your own shift." };
  if (slot.status === "cancelled" || new Date(slot.start) <= now) return { allowed: false, reason: "This slot has started or is no longer active." };
  const notice = shiftRulesFor(r)?.releaseNoticeHours ?? 24;
  if (new Date(slot.start).getTime() - now.getTime() < notice * 3600000) return { allowed: false, reason: `Release at least ${notice} hours before the start.` };
  return { allowed: true, reason: "" };
}
export function shiftEffects(r: Resource, slot: ShiftSlot, actor: Actor, action: "signed_up" | "released") {
  const link = `/calendar/resources/${encodeURIComponent(r.id)}?date=${dateKey(new Date(slot.start))}&slot=${encodeURIComponent(slotKey(slot))}`;
  const note: Omit<Notification, "id" | "createdAt" | "readAt"> = { recipientId: actor.person.id, type: `shift_${action}`, title: action === "signed_up" ? "Shift confirmed" : "Shift released", body: `${r.name} · ${dateKey(new Date(slot.start))}`, link };
  const audit: Omit<AuditEntry, "id" | "at"> = { entityType: "shift", entityId: slotKey(slot), actorId: actor.person.id, action, summary: `${r.name}: shift ${action === "signed_up" ? "sign-up" : "release"}`, details: { start: slot.start, end: slot.end, personId: actor.person.id } };
  return { note, audit };
}
export function assignSelf(slot: ShiftSlot, actor: Actor, now = today()): ShiftSlot {
  return { ...slot, assignedPersonIds: [...new Set([...slot.assignedPersonIds, actor.person.id])], assignments: [...(slot.assignments ?? []), { personId: actor.person.id, signedUpAt: now.toISOString(), actorId: actor.person.id }] };
}
export function releaseSelf(slot: ShiftSlot, actor: Actor, now = today()): ShiftSlot {
  const history = slot.assignments ?? [];
  const active = history.some((a) => a.personId === actor.person.id && !a.releasedAt);
  return { ...slot, assignedPersonIds: slot.assignedPersonIds.filter((id) => id !== actor.person.id), assignments: active ? history.map((a) => a.personId === actor.person.id && !a.releasedAt ? { ...a, releasedAt: now.toISOString() } : a) : [...history, { personId: actor.person.id, actorId: actor.person.id, signedUpAt: slot.start, releasedAt: now.toISOString() }] };
}