import { format } from "date-fns";
import type { Actor, CalendarEvent, Prd03Data } from "../types";
import { addDays, startOfWeek } from "../dates";
import { getVisibleEvents } from "../events/visibility";
import { CATEGORY_IDS, sourceFor } from "../events/categories";
import { mayRsvp, resolveRsvp, rsvpLock } from "../events/rsvp";
import { attentionItems, canManageEvents } from "../events/manage";
import { getMyCalendarEntries } from "../calendar/projection";
import { seedResources } from "../resources/seed";
import type { ResourcesData } from "../resources/types";
import { creatableUnitIds, newDraft, type EventDraft } from "../events/eventForm";

/**
 * Aspen summaries (preview). Deterministic, read-only: these functions never write data.
 * Every input comes through the same visibility helpers the acting role already uses.
 */
export const ASPEN_DISCLAIMER = "Aspen summarizes only. It does not RSVP or change your calendar.";

export interface WeekSummary {
  start: Date; end: Date; total: number;
  byCategory: { label: string; count: number }[];
  busiest: { day: Date; count: number } | null;
  needsRsvp: { title: string; when: string; eventId: string }[];
  /** Only for roles that manage events; null otherwise. */
  clashes: string[] | null;
  lines: string[];
}

export function weekSummary(actor: Actor, data: Prd03Data, now: Date, _contextId = actor.person.homeUnitId, resources: ResourcesData = seedResources()): WeekSummary {
  const start = startOfWeek(now), end = addDays(start, 7);
  const items = getMyCalendarEntries(actor.person, { start, end }, { data, resources }).filter(x => x.status === "scheduled");
  const cat = new Map<string, number>();
  const perDay = new Map<string, { day: Date; count: number }>();
  for (const { event: e, occ, sourceType } of items) {
    const label = sourceType === "reservation" ? "Reservations" : sourceType === "shift" ? "Shifts" : e.isPersonal ? "Personal" : sourceFor(e.category).label;
    cat.set(label, (cat.get(label) ?? 0) + 1);
    const day = new Date(occ.startAt), k = format(day, "yyyy-MM-dd");
    perDay.set(k, { day, count: (perDay.get(k)?.count ?? 0) + 1 });
  }
  const byCategory = [...cat].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const busiest = [...perDay.values()].sort((a, b) => b.count - a.count || a.day.getTime() - b.day.getTime())[0] ?? null;
  const seen = new Set<string>();
  const needsRsvp = items.filter(({ event: e, occ }) => {
    if (seen.has(e.id) || !e.rsvpRequired || e.isPersonal || !mayRsvp(actor, e) || rsvpLock(e, occ, now).locked) return false;
    seen.add(e.id);
    return !resolveRsvp(data.rsvps, e.id, actor.person.id, e.recurrence ? occ.occurrenceDate : null);
  }).map(({ event: e, occ }) => ({ title: e.title, when: format(new Date(occ.startAt), "EEE, MMM d"), eventId: e.id }));
  const clashes = canManageEvents(actor)
    ? attentionItems(data, actor, now).filter((a) => a.kind === "clash" && new Date(a.occ.startAt) >= start && new Date(a.occ.startAt) < end).map((a) => `${a.event.title}: ${a.why}`)
    : null;

  const n = items.length;
  const lines: string[] = [];
  lines.push(n === 0 ? "You have nothing scheduled this week." : `You have ${n} ${n === 1 ? "event" : "events"} this week: ${byCategory.map((c) => `${c.count} ${c.label.toLowerCase()}`).join(", ")}.`);
  if (busiest && busiest.count > 1) lines.push(`${format(busiest.day, "EEEE")} is your busiest day, with ${busiest.count} events.`);
  lines.push(needsRsvp.length ? `${needsRsvp.length} ${needsRsvp.length === 1 ? "event needs" : "events need"} your RSVP.` : "No events need your RSVP this week.");
  if (clashes) lines.push(clashes.length ? `${clashes.length} room ${clashes.length === 1 ? "clash" : "clashes"} in your offices this week.` : "No room clashes in your offices this week.");
  return { start, end, total: n, byCategory, busiest, needsRsvp, clashes, lines };
}

/** Suggestion source: the most recent past training the acting role can see. */
export function latestPastTraining(actor: Actor, data: Prd03Data, now: Date): { event: CalendarEvent; startAt: string } | null {
  const past = getVisibleEvents(actor, { calendars: ["training"], office: "all", includeBelow: false, showCancelled: false, q: "" }, { start: addDays(now, -90), end: now }, data)
    .filter((x) => x.event.status === "published" && new Date(x.occ.endAt) <= now);
  const last = past.at(-1);
  return last ? { event: last.event, startAt: last.occ.startAt } : null;
}

/** Unsaved form prefill for "Draft an event". Only offered to roles that manage events. */
export function aspenDraft(actor: Actor, data: Prd03Data, now: Date): EventDraft {
  const base = newDraft(actor, { date: format(addDays(now, 14), "yyyy-MM-dd"), time: "10:00", personal: false });
  const found = latestPastTraining(actor, data, now);
  const src = found?.event;
  const units = creatableUnitIds(actor);
  if (!src) return { ...base, title: "Follow-up training", category: "training", description: "A short follow-up session. Add the topic and agenda." };
  const keepLoc = !src.location.officeId || units.includes(src.location.officeId);
  return {
    ...base,
    title: `Follow-up: ${src.title.replace(/^Follow-up: /, "")}`,
    category: "training",
    description: `A follow-up to "${src.title}" on ${format(new Date(found!.startAt), "MMM d")}. Review questions that came up and go one step further.`,
    ...(keepLoc && src.location.type !== "virtual" && src.location.officeId ? { officeId: src.location.officeId, roomName: src.location.roomName ?? "" } : {}),
  };
}
