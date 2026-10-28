import { can } from "../permissions";
import { buildActor } from "../seed";
import { isEligible } from "../eligibility";
import { today } from "../dates";
import { getManagedUnitIds, isWithin } from "../orgScope";
import type { Actor, AuditEntry, Notification, Prd03Data } from "../types";
import { resourceItem, type Resource, type ResourcesData, type ShiftSlot } from "./types";
import { dateKey, slotKey } from "./availability";
import { signupCheck } from "./shifts";

/** Roster authority comes only from administer/configure on the owning unit, never from viewing context. */
export const mayManageRoster = (actor: Actor, r: Resource) => r.reservationType === "shift" && (can(actor, "administer", resourceItem(r)).allowed || can(actor, "configure", resourceItem(r)).allowed);
export const isDraft = (s: ShiftSlot) => s.status === "draft";
export const autoPublishes = (r: Resource) => r.autoPublish !== false;
/** Drafts are visible only to roster managers. */
export const visibleShiftData = (data: ResourcesData, actor: Actor): ResourcesData => data.shifts.some(isDraft)
  ? { ...data, shifts: data.shifts.filter((s) => !isDraft(s) || mayManageRoster(actor, data.resources.find((r) => r.id === s.resourceId) ?? ({ reservationType: "open" } as Resource))) }
  : data;

export type SlotState = "draft" | "cancelled" | "past" | "full" | "partly filled" | "open" | "unfilled soon";
export function slotState(s: ShiftSlot, now = today()): SlotState {
  const filled = new Set(s.assignedPersonIds).size;
  if (isDraft(s)) return "draft";
  if (s.status === "cancelled") return "cancelled";
  if (new Date(s.end) <= now) return "past";
  if (filled >= s.headcount) return "full";
  if (new Date(s.start).getTime() - now.getTime() < 72 * 3600000) return "unfilled soon";
  return filled > 0 ? "partly filled" : "open";
}
export const rosterGaps = (r: Resource, data: ResourcesData, now = today()) => data.shifts
  .filter((s) => s.resourceId === r.id && !isDraft(s) && s.status !== "cancelled" && new Date(s.end) > now && new Set(s.assignedPersonIds).size < s.headcount)
  .sort((a, b) => a.start.localeCompare(b.start));
export type RosterFilter = "all" | "gaps" | "unit";
export function rosterSlots(r: Resource, data: ResourcesData, filter: RosterFilter, manager: Actor, prd: Pick<Prd03Data, "people" | "org" | "roleAssignments">, now = today()) {
  const units = getManagedUnitIds(manager);
  const unitPeople = new Set(prd.people.filter((p) => units.some((u) => isWithin(prd.org, p.homeUnitId, u))).map((p) => p.id));
  return data.shifts.filter((s) => s.resourceId === r.id).filter((s) => filter === "all" ? true : filter === "gaps" ? rosterGaps(r, data, now).includes(s) : s.assignedPersonIds.some((id) => unitPeople.has(id)));
}
export const eligiblePeople = (r: Resource, prd: Pick<Prd03Data, "people" | "org" | "roleAssignments">) => prd.people.filter((p) => isEligible(buildActor(prd, p.id), resourceItem(r)));

const OVERRIDABLE = [/^Opens /, /limit reached/, /^Overlaps your shift/, /^Maximum .* hours/];
/** Reuses signupCheck as if the person signed up themselves; managers may override only rule-based blocks. */
export function assignCheck(r: Resource, slot: ShiftSlot, data: ResourcesData, person: Actor, now = today()) {
  if (isDraft(slot)) return { allowed: false, overridable: false, needsHeadcount: false, reason: "Publish this slot before assigning people." };
  const result = signupCheck(r, slot, data, person, now);
  if (result.allowed) return { allowed: true, overridable: false, needsHeadcount: false, reason: "" };
  if (result.reason === "Full") return { allowed: false, overridable: false, needsHeadcount: true, reason: "This slot is full. Raise the headcount first." };
  const overridable = OVERRIDABLE.some((p) => p.test(result.reason));
  return { allowed: false, overridable, needsHeadcount: false, reason: result.reason.replace("your shift", "another of their shifts") };
}

type Note = Omit<Notification, "id" | "createdAt" | "readAt">;
type Audit = Omit<AuditEntry, "id" | "at">;
const when = (s: ShiftSlot) => `${new Date(s.start).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${new Date(s.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
const link = (r: Resource, s: ShiftSlot) => `/calendar/resources/${encodeURIComponent(r.id)}?date=${dateKey(new Date(s.start))}&slot=${encodeURIComponent(slotKey(s))}`;
export type RosterAction = "roster_assigned" | "roster_override" | "roster_removed" | "roster_cancelled" | "roster_headcount" | "roster_published" | "roster_unpublished" | "roster_added";
export const ROSTER_ACTIONS: RosterAction[] = ["roster_assigned", "roster_override", "roster_removed", "roster_cancelled", "roster_headcount", "roster_published", "roster_unpublished", "roster_added"];
export const rosterAudit = (r: Resource, s: ShiftSlot, actor: Actor, action: RosterAction, summary: string, details: Record<string, unknown> = {}): Audit =>
  ({ entityType: "resource", entityId: r.id, actorId: actor.person.id, action, summary: `${r.name} · ${when(s)}: ${summary}`, details: { slot: slotKey(s), ...details } });
export const rosterNote = (r: Resource, s: ShiftSlot, recipientId: string, type: string, title: string): Note => ({ recipientId, type, title, body: `${r.name} · ${when(s)}`, link: link(r, s) });

export function assignPerson(r: Resource, slot: ShiftSlot, data: ResourcesData, person: Actor, manager: Actor, overrideReason = "", now = today()) {
  if (!mayManageRoster(manager, r)) throw Error("You cannot manage this roster.");
  const check = assignCheck(r, slot, data, person, now);
  if (!check.allowed) {
    if (!check.overridable) throw Error(check.reason);
    if (!overrideReason.trim()) throw Error("Enter a reason to override.");
  }
  const updated: ShiftSlot = { ...slot, assignedPersonIds: [...new Set([...slot.assignedPersonIds, person.person.id])], assignments: [...(slot.assignments ?? []), { personId: person.person.id, signedUpAt: now.toISOString(), actorId: manager.person.id, ...(check.allowed ? {} : { overrideReason: overrideReason.trim() }) }] };
  const audits = [rosterAudit(r, slot, manager, "roster_assigned", `assigned ${person.person.name}`, { personId: person.person.id })];
  if (!check.allowed) audits.push(rosterAudit(r, slot, manager, "roster_override", `override for ${person.person.name} (${check.reason}) — ${overrideReason.trim()}`, { personId: person.person.id, blocked: check.reason, reason: overrideReason.trim() }));
  return { slot: updated, audits, notes: [rosterNote(r, slot, person.person.id, "shift_assigned", "Assigned to you")] };
}
export function removePerson(r: Resource, slot: ShiftSlot, personId: string, personName: string, manager: Actor, reason = "", now = today()) {
  if (!mayManageRoster(manager, r)) throw Error("You cannot manage this roster.");
  if (!slot.assignedPersonIds.includes(personId)) throw Error("This person is not on the slot.");
  const updated: ShiftSlot = { ...slot, assignedPersonIds: slot.assignedPersonIds.filter((id) => id !== personId), assignments: (slot.assignments ?? []).map((a) => a.personId === personId && !a.releasedAt ? { ...a, releasedAt: now.toISOString() } : a) };
  return { slot: updated, audits: [rosterAudit(r, slot, manager, "roster_removed", `removed ${personName}${reason.trim() ? ` — ${reason.trim()}` : ""}`, { personId, reason: reason.trim() })], notes: [rosterNote(r, slot, personId, "shift_removed", "Removed from shift")] };
}
export function cancelSlot(r: Resource, slot: ShiftSlot, manager: Actor, reason: string) {
  if (!mayManageRoster(manager, r)) throw Error("You cannot manage this roster.");
  if (!reason.trim()) throw Error("Enter a reason to cancel.");
  if (slot.status === "cancelled") throw Error("This slot is already cancelled.");
  return { slot: { ...slot, status: "cancelled" as const }, audits: [rosterAudit(r, slot, manager, "roster_cancelled", `cancelled — ${reason.trim()}`, { reason: reason.trim() })], notes: slot.assignedPersonIds.map((id) => rosterNote(r, slot, id, "shift_cancelled", "Shift cancelled")) };
}
export function setHeadcount(r: Resource, slot: ShiftSlot, headcount: number, manager: Actor) {
  if (!mayManageRoster(manager, r)) throw Error("You cannot manage this roster.");
  const assigned = new Set(slot.assignedPersonIds).size;
  if (!Number.isInteger(headcount) || headcount < 1) throw Error("Headcount must be at least 1.");
  if (headcount < assigned) throw Error(`Headcount can't be below the ${assigned} people already assigned.`);
  return { slot: { ...slot, headcount }, audits: [rosterAudit(r, slot, manager, "roster_headcount", `headcount ${slot.headcount} → ${headcount}`, { before: slot.headcount, after: headcount })], notes: [] as Note[] };
}
export function publishSlot(r: Resource, slot: ShiftSlot, manager: Actor) {
  if (!mayManageRoster(manager, r)) throw Error("You cannot manage this roster.");
  if (!isDraft(slot)) throw Error("This slot is already published.");
  return { slot: { ...slot, status: "active" as const }, audits: [rosterAudit(r, slot, manager, "roster_published", "published")], notes: [] as Note[] };
}
export function unpublishSlot(r: Resource, slot: ShiftSlot, manager: Actor) {
  if (!mayManageRoster(manager, r)) throw Error("You cannot manage this roster.");
  if (isDraft(slot) || slot.status === "cancelled") throw Error("Only published slots can be unpublished.");
  if (slot.assignedPersonIds.length) throw Error("Unpublish is blocked: people are assigned.");
  return { slot: { ...slot, status: "draft" as const }, audits: [rosterAudit(r, slot, manager, "roster_unpublished", "unpublished")], notes: [] as Note[] };
}
/** One short note per eligible person, only when the manager opts in. */
export const publishNotes = (r: Resource, count: number, prd: Pick<Prd03Data, "people" | "org" | "roleAssignments">): Note[] => eligiblePeople(r, prd).map((p) => ({ recipientId: p.id, type: "shifts_open", title: "New shifts are open", body: `${r.name} · ${count} new ${count === 1 ? "slot" : "slots"}`, link: `/calendar/resources/${encodeURIComponent(r.id)}` }));
