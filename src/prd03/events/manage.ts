import { differenceInCalendarDays, format } from "date-fns";
import type { Actor, CalendarEvent, Occurrence, Prd03Data } from "../types";
import { addDays } from "../dates";
import { can, canAdminister, canCancel, canCreate, canReschedule, type PermissionResult } from "../permissions";
import { isWithin } from "../orgScope";
import { expandOccurrences } from "./recurrence";
import { canSeeEvent } from "./visibility";
import { deriveRoster } from "./rsvp";
import { draftFromEvent, findRoomConflicts, type EventDraft } from "./eventForm";

/** Manage events: admin-only listing, attention rules, duplication and bulk eligibility. */
export type ManageTab = "upcoming" | "drafts" | "past" | "cancelled";
export const MANAGE_TABS: ManageTab[] = ["upcoming", "drafts", "past", "cancelled"];
const DAY = 86400000;

/** Broker/Admin entry point: the acting user can administer events in at least one unit. */
export const canManageEvents = (actor: Actor) =>
  actor.org.units.some((u) => canAdminister(actor, { kind: "event", ownerUnitId: u.id }).allowed);

/** Shared (non-personal) events the user can see, including drafts and cancelled ones. */
export const manageableList = (actor: Actor, events: CalendarEvent[]) =>
  events.filter((e) => !e.isPersonal && canSeeEvent(actor, e, true));

/** Row actions are available only when the user may change the event. */
export const isActionable = (actor: Actor, e: CalendarEvent) => can(actor, "edit", e).allowed;

function occurrences(e: CalendarEvent) {
  const s = new Date(e.startAt).getTime();
  return expandOccurrences(e, new Date(s - DAY), new Date(s + 800 * DAY));
}
/** Next non-cancelled date that hasn't ended; otherwise the last date. */
export function nextOccurrence(e: CalendarEvent, now: Date): Occurrence | undefined {
  const all = occurrences(e);
  return all.find((o) => !o.cancelled && new Date(o.endAt) > now) ?? all[all.length - 1];
}
export function tabOf(e: CalendarEvent, now: Date): ManageTab {
  if (e.status === "draft") return "drafts";
  if (e.status === "cancelled") return "cancelled";
  return occurrences(e).some((o) => !o.cancelled && new Date(o.endAt) > now) ? "upcoming" : "past";
}

export interface RsvpStat { invited: number; responded: number; going: number; nonResponderIds: string[] }
export function rsvpStat(data: Pick<Prd03Data, "org" | "people" | "roleAssignments" | "rsvps">, e: CalendarEvent, occ: Occurrence | undefined): RsvpStat {
  const rows = deriveRoster(data, e, e.recurrence && occ ? occ.occurrenceDate : null);
  return {
    invited: rows.length, responded: rows.filter((r) => r.status !== "none").length,
    going: rows.filter((r) => r.status === "going").length,
    nonResponderIds: rows.filter((r) => r.status === "none").map((r) => r.person.id),
  };
}

/** Mean response rate (0–1) of actionable, RSVP-required published events starting in the next 30 days. */
export function averageRsvpRate(data: Prd03Data, actor: Actor, now: Date): number | null {
  const rates = manageableList(actor, data.events)
    .filter((e) => e.status === "published" && e.rsvpRequired && isActionable(actor, e))
    .flatMap((e) => {
      const o = nextOccurrence(e, now);
      if (!o || new Date(o.startAt) < now || new Date(o.startAt) > addDays(now, 30)) return [];
      const s = rsvpStat(data, e, o);
      return s.invited ? [s.responded / s.invited] : [];
    });
  return rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
}

export type AttentionKind = "rsvp" | "draft" | "clash";
export interface AttentionItem { kind: AttentionKind; event: CalendarEvent; occ: Occurrence; why: string; otherId?: string }
const days = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

export function attentionItems(data: Prd03Data, actor: Actor, now: Date): AttentionItem[] {
  const list = manageableList(actor, data.events).filter((e) => isActionable(actor, e));
  const out: AttentionItem[] = [];
  for (const e of list) {
    const occ = nextOccurrence(e, now);
    if (!occ) continue;
    // Rule 1: RSVP deadline within 3 days and under half responded.
    if (e.status === "published" && e.rsvpRequired && e.rsvpDeadline && new Date(occ.startAt) > now) {
      const dl = new Date(e.rsvpDeadline);
      const s = rsvpStat(data, e, occ);
      if (dl >= now && dl.getTime() - now.getTime() <= 3 * DAY && s.invited > 0 && s.responded / s.invited < 0.5) {
        const n = differenceInCalendarDays(dl, now);
        out.push({ kind: "rsvp", event: e, occ, why: `Deadline ${days(n)}; ${s.responded} of ${s.invited} have responded` });
      }
    }
    // Rule 2: draft starting within 14 days.
    if (e.status === "draft") {
      const st = new Date(occ.startAt);
      if (st > now && st.getTime() - now.getTime() <= 14 * DAY)
        out.push({ kind: "draft", event: e, occ, why: `Still a draft; starts ${format(st, "EEE, MMM d")} (${days(differenceInCalendarDays(st, now))})` });
    }
  }
  // Rule 3: unresolved room clash between published events (one item per pair).
  const seen = new Set<string>();
  for (const e of list.filter((x) => x.status === "published")) {
    for (const c of findRoomConflicts(e, data.events, now)) {
      const key = [e.id, c.event.id].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ kind: "clash", event: e, occ: c.occ, otherId: c.event.id, why: `Overlaps "${c.event.title}" in ${e.location.roomName} on ${format(new Date(c.occ.startAt), "EEE, MMM d")}` });
    }
  }
  return out;
}

/** Create-form defaults for "Duplicate": next date (or a week later for a one-off), cleared history. */
export function duplicateDraft(src: CalendarEvent, now: Date): EventDraft {
  const occ = src.recurrence ? nextOccurrence(src, now) : undefined;
  const start = occ ? new Date(occ.startAt) : new Date(new Date(src.startAt).getTime() + 7 * DAY);
  const delta = start.getTime() - new Date(src.startAt).getTime();
  const dur = new Date(src.endAt).getTime() - new Date(src.startAt).getTime();
  const shifted: CalendarEvent = {
    ...src, title: `Copy of ${src.title}`, startAt: start.toISOString(), endAt: new Date(start.getTime() + dur).toISOString(),
    ...(src.rsvpDeadline ? { rsvpDeadline: new Date(new Date(src.rsvpDeadline).getTime() + delta).toISOString() } : {}),
  };
  return draftFromEvent(shifted);
}

export const canDuplicate = (actor: Actor, e: CalendarEvent) => canCreate(actor, "event", e.ownerUnitId);

/** Only drafts can be deleted; published events can only be cancelled. */
export function canDeleteDraft(actor: Actor, e: CalendarEvent): PermissionResult {
  if (e.status !== "draft") return { allowed: false, reason: "Only drafts can be deleted. Cancel a published event instead." };
  return can(actor, "delete", e);
}

export function cancelEligibility(actor: Actor, e: CalendarEvent, now: Date): PermissionResult {
  if (e.status === "draft") return { allowed: false, reason: "Drafts aren't published. Delete the draft instead." };
  if (e.status === "cancelled") return { allowed: false, reason: "This event is already cancelled." };
  const occ = nextOccurrence(e, now);
  return canCancel(actor, e, occ ?? { endAt: e.endAt }, now);
}
export const rescheduleEligibility = (actor: Actor, e: CalendarEvent, now: Date): PermissionResult => {
  if (e.status === "cancelled") return { allowed: false, reason: "Reinstate the event before changing it." };
  return canReschedule(actor, e, nextOccurrence(e, now) ?? { endAt: e.endAt }, now);
};

/** Bulk cancel is available only when every selected row is cancellable by this user. */
export function bulkCancelEligibility(actor: Actor, events: CalendarEvent[], now: Date): PermissionResult {
  if (!events.length) return { allowed: false, reason: "Select at least one event." };
  const bad = events.map((e) => ({ e, r: cancelEligibility(actor, e, now) })).find((x) => !x.r.allowed);
  return bad ? { allowed: false, reason: `"${bad.e.title}": ${bad.r.reason}` } : { allowed: true, reason: "" };
}

/** Bulk remind: non-responders across selected, actionable, published RSVP events with an upcoming date. */
export function bulkRemindTargets(data: Prd03Data, actor: Actor, events: CalendarEvent[], now: Date) {
  return events.flatMap((e) => {
    if (e.status !== "published" || !e.rsvpRequired || !isActionable(actor, e) || tabOf(e, now) !== "upcoming") return [];
    const occ = nextOccurrence(e, now)!;
    const ids = rsvpStat(data, e, occ).nonResponderIds;
    return ids.length ? [{ event: e, occ, personIds: ids }] : [];
  });
}

/** Office filter (same rule as the Calendar): owner or audience is the office, or below it. */
export function matchesOffice(actor: Actor, e: CalendarEvent, office: string, rootId: string | undefined) {
  if (!office || office === "all") return true;
  if (office === "brokerage") return e.ownerUnitId === rootId;
  return [e.ownerUnitId, ...(e.audience?.unitIds ?? [])].some((u) => u === office || isWithin(actor.org, u, office));
}

/** Bulk cancel has no scope choice: repeating events listed here lose every date. */
export const recurringInBulk = (events: CalendarEvent[]) => events.filter((e) => !!e.recurrence);
