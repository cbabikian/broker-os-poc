import { format } from "date-fns";
import type { AuditEntry, CalendarEvent, EventException, Notification, Occurrence, OccurrenceOverrides, Prd03Data, Recurrence, Rsvp } from "../types";
import { addDays, atTime } from "../dates";
import { effectiveEvent, expandOccurrences, expandRaw } from "./recurrence";
import { audienceMembers, resolveRsvp } from "./rsvp";

/** Scope for edits, cancels, reschedules and personal deletes on a recurring event. */
export type SeriesScope = "occurrence" | "following" | "all";
export const SCOPE_LABELS: Record<SeriesScope, string> = {
  occurrence: "This event only",
  following: "This and following events",
  all: "All events in the series",
};

type NewNotification = Omit<Notification, "id" | "createdAt" | "readAt">;
type NewAudit = Omit<AuditEntry, "id" | "at">;
export interface SeriesResult { upserts: CalendarEvent[]; rsvps?: Rsvp[]; error?: string }

const DAY = 86400000;
const parseYmd = (d: string) => { const [y, m, dd] = d.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, dd); };
const span = (e: CalendarEvent) => ({ from: new Date(new Date(e.startAt).getTime() - DAY), to: new Date(new Date(e.startAt).getTime() + 800 * DAY) });

/** The rule-only occurrence on a date (ignores exceptions). */
export function rawOccurrence(e: CalendarEvent, date: string): Occurrence | undefined {
  const d = parseYmd(date);
  return expandRaw(e, addDays(d, -1), addDays(d, 2)).find((o) => o.occurrenceDate === date);
}
/** The occurrence as it currently looks (exceptions applied). */
export function currentOccurrence(e: CalendarEvent, date: string): Occurrence | undefined {
  const { from, to } = span(e);
  return expandOccurrences(e, from, to).find((o) => o.occurrenceDate === date);
}
const firstDate = (e: CalendarEvent) => expandRaw(e, span(e).from, span(e).to)[0]?.occurrenceDate;
const countBefore = (e: CalendarEvent, date: string) => expandRaw(e, span(e).from, parseYmd(date)).filter((o) => o.occurrenceDate < date).length;
const dayBeforeIso = (date: string) => atTime(addDays(parseYmd(date), -1), 23, 59).toISOString();
const newId = () => `evt-${Math.random().toString(36).slice(2, 10)}`;
const upsertEx = (list: EventException[] | undefined, ex: EventException) => [...(list ?? []).filter((x) => x.occurrenceDate !== ex.occurrenceDate), ex];

/** Fields that differ between the occurrence as shown and the edited version. */
function occurrenceOverrides(base: Occurrence, master: CalendarEvent, edited: CalendarEvent, prev?: OccurrenceOverrides): OccurrenceOverrides {
  const o: OccurrenceOverrides = { ...(prev ?? {}) };
  const set = <K extends keyof OccurrenceOverrides>(k: K, v: OccurrenceOverrides[K], same: boolean) => { if (same) delete o[k]; else o[k] = v; };
  set("title", edited.title, edited.title === master.title);
  set("description", edited.description, edited.description === master.description);
  set("location", edited.location, JSON.stringify(edited.location) === JSON.stringify(master.location));
  set("hostPersonId", edited.hostPersonId, edited.hostPersonId === master.hostPersonId);
  const sameTime = edited.startAt === base.startAt && edited.endAt === base.endAt;
  set("startAt", edited.startAt, sameTime);
  set("endAt", edited.endAt, sameTime);
  return o;
}

/**
 * Applies an edit. `edited` is the form result positioned on the chosen occurrence (its startAt is the
 * edited start for that date). Past occurrences are never duplicated: "following" ends the original
 * series the day before and starts a new one at the chosen date.
 */
export function applySeriesEdit(
  master: CalendarEvent, edited: CalendarEvent, occDate: string | null, scope: SeriesScope, rsvps: Rsvp[],
  opts: { resetOverrides?: boolean; nowIso?: string; id?: string; rescheduled?: boolean } = {},
): SeriesResult {
  const nowIso = opts.nowIso ?? new Date().toISOString();
  const stamp = opts.rescheduled ? { rescheduledAt: nowIso } : {};
  const keep = { id: master.id, createdBy: master.createdBy, createdAt: master.createdAt, seriesId: master.seriesId, splitFromEventId: master.splitFromEventId };
  /** Drops undefined keys so optional fields stay absent. */
  const clean = <T,>(x: object): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T;

  if (!master.recurrence || !occDate) return { upserts: [clean({ ...edited, ...keep, exceptions: master.exceptions, cancelledFrom: master.cancelledFrom, ...(opts.rescheduled ? stamp : { rescheduledAt: master.rescheduledAt }), updatedAt: nowIso })] };
  const base = rawOccurrence(master, occDate);
  if (!base) return { upserts: [], error: "That date isn't part of this series." };
  const delta = new Date(edited.startAt).getTime() - new Date(base.startAt).getTime();
  const duration = new Date(edited.endAt).getTime() - new Date(edited.startAt).getTime();
  const shifted = (iso: string) => { const s = new Date(new Date(iso).getTime() + delta); return { startAt: s.toISOString(), endAt: new Date(s.getTime() + duration).toISOString() }; };

  if (scope === "following" && firstDate(master) === occDate) scope = "all";

  if (scope === "occurrence") {
    const prev = master.exceptions?.find((x) => x.occurrenceDate === occDate);
    const overrides = occurrenceOverrides(base, master, edited, prev?.overrides);
    const ex: EventException = clean({ occurrenceDate: occDate, type: prev?.type === "cancelled" ? "cancelled" : "modified", overrides, reason: prev?.reason, rescheduledAt: opts.rescheduled ? nowIso : prev?.rescheduledAt, updatedAt: nowIso });
    const exceptions = !Object.keys(overrides).length && ex.type === "modified" && !ex.rescheduledAt
      ? (master.exceptions ?? []).filter((x) => x.occurrenceDate !== occDate)
      : upsertEx(master.exceptions, ex);
    return { upserts: [{ ...master, exceptions, updatedAt: nowIso }] };
  }

  const resetEx = (list: EventException[]) => (opts.resetOverrides
    ? list.filter((x) => x.type === "cancelled").map((x) => clean({ occurrenceDate: x.occurrenceDate, type: x.type, reason: x.reason, updatedAt: nowIso }))
    : list);

  if (scope === "all") {
    return { upserts: [clean({ ...edited, ...keep, ...shifted(master.startAt), exceptions: resetEx(master.exceptions ?? []), cancelledFrom: master.cancelledFrom, ...(opts.rescheduled ? stamp : { rescheduledAt: master.rescheduledAt }), updatedAt: nowIso })] };
  }

  // This and following: split into two series.
  const rule = master.recurrence;
  const n = countBefore(master, occDate);
  const oldRule: Recurrence = rule.count ? clean({ ...rule, count: n, until: undefined }) : { ...rule, until: dayBeforeIso(occDate) };
  const editedRule = edited.recurrence ?? rule;
  const newRule: Recurrence = rule.count && editedRule.count === rule.count ? { ...editedRule, count: Math.max(1, rule.count - n) } : editedRule;
  const id = opts.id ?? newId();
  const before = (master.exceptions ?? []).filter((x) => x.occurrenceDate < occDate);
  const after = resetEx((master.exceptions ?? []).filter((x) => x.occurrenceDate >= occDate));
  const cf = master.cancelledFrom;
  const next: CalendarEvent = clean({
    ...edited, ...shifted(base.startAt), id, recurrence: newRule, exceptions: after,
    cancelledFrom: cf ? { date: cf.date < occDate ? occDate : cf.date, reason: cf.reason } : undefined,
    seriesId: master.seriesId ?? master.id, splitFromEventId: master.id,
    createdBy: master.createdBy, createdAt: nowIso, updatedAt: nowIso, ...stamp,
  });
  const old: CalendarEvent = clean({ ...master, recurrence: oldRule, exceptions: before, cancelledFrom: cf && cf.date < occDate ? cf : undefined, seriesId: master.seriesId ?? master.id, updatedAt: nowIso });
  // RSVPs carry over by date: dated answers move with their date; series answers are copied.
  const moved = rsvps.flatMap((r): Rsvp[] => {
    if (r.eventId !== master.id) return [r];
    if (r.occurrenceDate === null) return [r, { ...r, id: `${r.id}-s`, eventId: id }];
    return r.occurrenceDate >= occDate ? [{ ...r, eventId: id }] : [r];
  });
  return { upserts: [old, next], rsvps: moved };
}

/** Cancels one date, this-and-following, or the whole event. Never touches past dates' data. */
export function cancelInSeries(master: CalendarEvent, occDate: string | null, scope: SeriesScope, reason: string, nowIso = new Date().toISOString()): SeriesResult {
  if (!reason.trim()) return { upserts: [], error: "Add a reason. Attendees will see it." };
  if (master.status === "cancelled") return { upserts: [], error: "This event is already cancelled." };
  const r = reason.trim();
  if (master.recurrence && occDate && scope === "following" && firstDate(master) === occDate) scope = "all";
  if (!master.recurrence || !occDate || scope === "all") return { upserts: [{ ...master, status: "cancelled", cancelReason: r, updatedAt: nowIso }] };
  const cur = currentOccurrence(master, occDate);
  if (!cur) return { upserts: [], error: "That date isn't part of this series." };
  if (cur.cancelled) return { upserts: [], error: "This date is already cancelled. Nothing changed." };
  if (scope === "following") return { upserts: [{ ...master, cancelledFrom: { date: occDate, reason: r }, updatedAt: nowIso }] };
  const prev = master.exceptions?.find((x) => x.occurrenceDate === occDate);
  return { upserts: [{ ...master, exceptions: upsertEx(master.exceptions, { ...(prev ?? {}), occurrenceDate: occDate, type: "cancelled", reason: r, updatedAt: nowIso }), updatedAt: nowIso }] };
}

/** The scope that was used to cancel this date: whole event, this-and-following, or one date. */
export function cancelScopeOf(master: CalendarEvent, occDate: string | null): SeriesScope {
  if (master.status === "cancelled" || !master.recurrence || !occDate) return "all";
  if (master.exceptions?.some((x) => x.occurrenceDate === occDate && x.type === "cancelled")) return "occurrence";
  return master.cancelledFrom && occDate >= master.cancelledFrom.date ? "following" : "occurrence";
}

/**
 * Reinstates by scope (defaults to the scope used to cancel). "This date only" and "This and following"
 * keep the other cancelled dates cancelled by writing them as per-date exceptions.
 */
export function reinstateInSeries(master: CalendarEvent, occDate: string | null, nowIso = new Date().toISOString(), scopeIn?: SeriesScope): SeriesResult {
  const scope = scopeIn ?? cancelScopeOf(master, occDate);
  const cancelReason = master.cancelReason;
  const published = (x: CalendarEvent): CalendarEvent => { const { cancelReason: _r, ...r } = x; return x.status === "cancelled" ? { ...r, status: "published" } : x; };
  const strip = (x: object): CalendarEvent => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as CalendarEvent;
  if (!master.recurrence || !occDate || scope === "all") {
    const anyCancelled = master.status === "cancelled" || !!master.cancelledFrom || !!master.exceptions?.some((x) => x.type === "cancelled");
    if (!anyCancelled) return { upserts: [], error: "This event isn't cancelled." };
    const exceptions = (master.exceptions ?? []).flatMap((x): EventException[] => x.type !== "cancelled" ? [x] : x.overrides && Object.keys(x.overrides).length ? [{ occurrenceDate: x.occurrenceDate, type: "modified", overrides: x.overrides, ...(x.rescheduledAt ? { rescheduledAt: x.rescheduledAt } : {}), updatedAt: nowIso }] : []);
    const { cancelledFrom: _c, ...rest } = published(master);
    return { upserts: [strip({ ...rest, exceptions, updatedAt: nowIso })] };
  }
  if (master.status !== "cancelled" && !currentOccurrence(master, occDate)?.cancelled) return { upserts: [], error: "This date isn't cancelled." };
  const inR = (date: string) => (scope === "occurrence" ? date === occDate : date >= occDate);
  // Per-date cancellations inside the reinstated range are undone (kept as edits when the date had changes).
  let exceptions = (master.exceptions ?? []).flatMap((x): EventException[] => {
    if (x.type !== "cancelled" || !inR(x.occurrenceDate)) return [x];
    return x.overrides && Object.keys(x.overrides).length ? [{ occurrenceDate: x.occurrenceDate, type: "modified", overrides: x.overrides, ...(x.rescheduledAt ? { rescheduledAt: x.rescheduledAt } : {}), updatedAt: nowIso }] : [];
  });
  // Range cancellations (whole event or this-and-following) become explicit dates outside the range.
  const rangeStart = master.status === "cancelled" ? firstDate(master) : master.cancelledFrom?.date;
  const reason = master.status === "cancelled" ? cancelReason ?? "" : master.cancelledFrom?.reason ?? "";
  let cancelledFrom: CalendarEvent["cancelledFrom"] | undefined;
  if (rangeStart) {
    const raw = expandRaw(master, span(master).from, span(master).to).map((o) => o.occurrenceDate).filter((dt) => dt >= rangeStart);
    raw.filter((dt) => dt < occDate).forEach((dt) => {
      const prev = exceptions.find((x) => x.occurrenceDate === dt);
      if (prev?.type !== "cancelled") exceptions = upsertEx(exceptions, { ...(prev ?? {}), occurrenceDate: dt, type: "cancelled", reason, updatedAt: nowIso });
    });
    const after = raw.find((dt) => dt > occDate);
    if (scope === "occurrence" && after) cancelledFrom = { date: after, reason };
  }
  const { cancelledFrom: _c, ...rest } = published(master);
  return { upserts: [strip({ ...rest, exceptions, cancelledFrom, updatedAt: nowIso })] };
}

/** Personal delete: one date (hidden), this and following (series ends), or everything. */
export function deleteInSeries(master: CalendarEvent, occDate: string | null, scope: SeriesScope, nowIso = new Date().toISOString()): SeriesResult & { deleteAll?: boolean } {
  if (!master.recurrence || !occDate || scope === "all" || (scope === "following" && firstDate(master) === occDate)) return { upserts: [], deleteAll: true };
  if (scope === "following") {
    const rule = master.recurrence;
    const n = countBefore(master, occDate);
    const r: Recurrence = rule.count ? { ...rule, count: n } : { ...rule, until: dayBeforeIso(occDate) };
    return { upserts: [{ ...master, recurrence: r, exceptions: (master.exceptions ?? []).filter((x) => x.occurrenceDate < occDate), updatedAt: nowIso }] };
  }
  return { upserts: [{ ...master, exceptions: upsertEx(master.exceptions, { occurrenceDate: occDate, type: "cancelled", reason: "Deleted", updatedAt: nowIso }), updatedAt: nowIso }] };
}

/** People whose answer for the date (or any date, when null) is Going or Maybe. */
export function goingOrMaybe(rsvps: Rsvp[], eventId: string, occDate: string | null): string[] {
  const people = [...new Set(rsvps.filter((r) => r.eventId === eventId).map((r) => r.personId))];
  return people.filter((p) => {
    if (occDate === null) return rsvps.some((r) => r.eventId === eventId && r.personId === p && (r.status === "going" || r.status === "maybe"));
    const r = resolveRsvp(rsvps, eventId, p, occDate);
    return r?.status === "going" || r?.status === "maybe";
  });
}

const when = (iso: string) => format(new Date(iso), "EEE, MMM d");
const whenTime = (iso: string) => format(new Date(iso), "EEE, MMM d 'at' h:mm a");

/** Going/Maybe get the full notice with the reason; the rest of the audience gets a short one. */
export function cancelNotifications(data: Pick<Prd03Data, "org" | "people" | "roleAssignments" | "rsvps">, e: CalendarEvent, occ: Occurrence, scope: SeriesScope, reason: string): NewNotification[] {
  if (e.isPersonal) return [];
  const series = !!e.recurrence && scope !== "occurrence";
  const responders = new Set(goingOrMaybe(data.rsvps, e.id, series ? null : occ.occurrenceDate));
  const dateText = series ? `${when(occ.startAt)}${scope === "following" ? " and later dates" : " (whole series)"}` : when(occ.startAt);
  const link = `/calendar/events/${e.id}`;
  return audienceMembers(data, e.audience).map((p) => responders.has(p.id)
    ? { recipientId: p.id, type: "event_cancelled", title: `Cancelled: ${e.title} on ${dateText}`, body: `Reason: ${reason.trim()}`, link }
    : { recipientId: p.id, type: "event_cancelled", title: `Cancelled: ${e.title}`, body: dateText, link });
}

export function reinstateNotifications(data: Pick<Prd03Data, "org" | "people" | "roleAssignments">, e: CalendarEvent, occ: Occurrence): NewNotification[] {
  if (e.isPersonal) return [];
  return audienceMembers(data, e.audience).map((p) => ({ recipientId: p.id, type: "event_reinstated", title: `Back on: ${e.title}`, body: `${whenTime(occ.startAt)} is happening as planned.`, link: `/calendar/events/${e.id}` }));
}

export function rescheduleNotifications(rsvps: Rsvp[], e: CalendarEvent, eventId: string, occDate: string | null, newStartIso: string, note?: string): NewNotification[] {
  if (e.isPersonal) return [];
  return goingOrMaybe(rsvps, eventId, occDate).map((id) => ({
    recipientId: id, type: "event_rescheduled", title: `Time changed: ${e.title} is now ${whenTime(newStartIso)}`,
    body: note?.trim() || "Your RSVP was kept.", link: `/calendar/events/${eventId}`,
  }));
}

export function seriesAudit(kind: "cancelled" | "reinstated" | "rescheduled" | "updated" | "split" | "deleted", e: CalendarEvent, actorId: string, detail: string): NewAudit {
  const summary = {
    cancelled: `Cancelled ${detail}`, reinstated: `Reinstated ${detail}`, rescheduled: `Rescheduled ${detail}`,
    updated: `Updated ${detail}`, split: `Split the series: ${detail}`, deleted: `Deleted ${detail}`,
  }[kind];
  return { entityType: "event", entityId: e.id, action: kind, actorId, summary };
}

export const scopeText = (scope: SeriesScope, occ: Occurrence, recurring: boolean) =>
  !recurring ? "the event" : scope === "occurrence" ? when(occ.startAt) : scope === "following" ? `${when(occ.startAt)} and following` : "all dates in the series";

/** "Updated" pill: the time was changed within the last 7 days of the demo date. */
export function recentlyRescheduled(e: CalendarEvent, occ: Occurrence, now: Date) {
  const at = occ.rescheduledAt ?? e.rescheduledAt;
  if (!at) return false;
  const diff = now.getTime() - new Date(at).getTime();
  return diff > -7 * DAY && diff < 7 * DAY;
}

/** Stale-edit check: the event changed since the form loaded. Returns who changed it and when. */
export function staleEdit(loadedUpdatedAt: string | undefined, latest: CalendarEvent | undefined, data: Pick<Prd03Data, "auditLog" | "people">) {
  if (!latest || !loadedUpdatedAt || latest.updatedAt === loadedUpdatedAt) return null;
  const a = data.auditLog.find((x) => x.entityType === "event" && x.entityId === latest.id);
  const name = data.people.find((p) => p.id === a?.actorId)?.name ?? "someone";
  return { name, time: format(new Date(latest.updatedAt), "h:mm a") };
}

export { effectiveEvent };
