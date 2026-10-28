import type { Actor, Audience, CalendarEvent, Occurrence, Person, Prd03Data, Rsvp, RsvpStatus } from "../types";
import { isInAudience } from "../orgScope";
import { buildActor } from "../seed";
import { canAdminister, canRespond } from "../permissions";
import { today } from "../dates";
import { isEligible } from "../eligibility";

export type RsvpResult = RsvpStatus | "none";
export const RSVP_LABELS: Record<RsvpResult, string> = { going: "Going", maybe: "Maybe", declined: "Can't go", waitlisted: "Waitlisted", none: "No response" };

/** Occurrence-level answer overrides the series-level one for that date; otherwise series applies. */
export function resolveRsvp(rsvps: Rsvp[], eventId: string, personId: string, occurrenceDate: string | null): Rsvp | null {
  const mine = rsvps.filter((r) => r.eventId === eventId && r.personId === personId);
  return (occurrenceDate && mine.find((r) => r.occurrenceDate === occurrenceDate)) || mine.find((r) => r.occurrenceDate === null) || null;
}

/** Everyone invited: the audience helper run over the people directory. */
export function deriveInvitees(data: Pick<Prd03Data, "org" | "people" | "roleAssignments">, e: CalendarEvent): Person[] {
  if (e.isPersonal || !e.audience) return [];
  return audienceMembers(data, e.audience);
}
/** People matched by an audience (isInAudience run over the directory). */
export function audienceMembers(data: Pick<Prd03Data, "org" | "people" | "roleAssignments">, audience: Audience | undefined): Person[] {
  if (!audience) return [];
  return data.people.filter((p) => isInAudience(audience, buildActor(data, p.id)));
}
/** Host is notified on a first RSVP or a status change, not when only the note changes. */
export const shouldNotifyHost = (prev: Pick<Rsvp, "status"> | null, next: RsvpStatus) => !prev || prev.status !== next;

export interface RosterRow { person: Person; status: RsvpResult; note?: string | undefined; respondedAt?: string | undefined }
export function deriveRoster(data: Pick<Prd03Data, "org" | "people" | "roleAssignments" | "rsvps">, e: CalendarEvent, occurrenceDate: string | null): RosterRow[] {
  return deriveInvitees(data, e).map((person) => {
    const r = resolveRsvp(data.rsvps, e.id, person.id, occurrenceDate);
    return { person, status: r?.status ?? "none", note: r?.note, respondedAt: r?.respondedAt };
  });
}

export function rosterCounts(rows: RosterRow[]) {
  const c = { going: 0, maybe: 0, declined: 0, waitlisted: 0, none: 0 };
  rows.forEach((r) => c[r.status]++);
  return c;
}

export type RsvpLock = { locked: false } | { locked: true; reason: "cancelled" | "ended" | "started" | "deadline" | "draft"; message: string };
/** Whether the user can still change their answer for this occurrence. */
export function rsvpLock(e: CalendarEvent, occ: Pick<Occurrence, "startAt" | "endAt">, now: Date = today()): RsvpLock {
  if (e.status === "cancelled") return { locked: true, reason: "cancelled", message: "This event was cancelled, so responses are closed." };
  if (e.status === "draft") return { locked: true, reason: "draft", message: "Responses open once this event is published." };
  if (new Date(occ.endAt) <= now) return { locked: true, reason: "ended", message: "This event has ended, so responses are closed." };
  if (new Date(occ.startAt) <= now) return { locked: true, reason: "started", message: "This event has started, so responses are closed." };
  if (e.rsvpRequired && e.rsvpDeadline && new Date(e.rsvpDeadline) < now)
    return { locked: true, reason: "deadline", message: "The RSVP deadline has passed. Contact the host if your plans changed." };
  return { locked: false };
}

/** The user may RSVP only if they're in the audience and the permission helpers allow responding. */
export const mayRsvp = (user: Actor, e: CalendarEvent) => !e.isPersonal && isEligible(user, e) && canRespond(user, e).allowed;
/** Roster and Activity tabs: event administrators and the host. */
export const mayManageAttendance = (user: Actor, e: CalendarEvent) => !e.isPersonal && (canAdminister(user, e).allowed || e.hostPersonId === user.person.id);

export function rosterCsv(rows: RosterRow[], officeName: (id: string) => string) {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [["Name", "Email", "Office", "RSVP", "Note", "Responded"].join(",")];
  rows.forEach((r) => lines.push([r.person.name, r.person.email, officeName(r.person.homeUnitId), RSVP_LABELS[r.status], r.note ?? "", r.respondedAt ?? ""].map(esc).join(",")));
  return lines.join("\r\n") + "\r\n";
}
