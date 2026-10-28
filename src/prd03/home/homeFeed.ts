import { format } from "date-fns";
import type { Actor, CalendarEvent, Notification, Occurrence, Prd03Data, Rsvp } from "../types";
import { addDays, startOfDay, today } from "../dates";
import { isInAudience } from "../orgScope";
import { buildActor, DEFAULT_PERSONA_ID } from "../seed";
import { effectiveEvent, expandOccurrences } from "../events/recurrence";
import { locationText } from "../events/visibility";
import { mayRsvp, resolveRsvp, rsvpLock } from "../events/rsvp";
import { CATEGORY_IDS } from "../events/categories";
import { discoveryEvents } from "../calendar/schedule";
import { defaultCalendarSources, getMyCalendarEntries, myCalendarItems, type CalendarEntry } from "../calendar/projection";
import { seedResources } from "../resources/seed";
import type { ResourcesData } from "../resources/types";
import type { TasksData } from "../tasks/types";
import type { Person } from "../types";
import { homeTaskSections } from "../tasks/attention";
import { capacityState } from "../events/capacity";

/** Home always shows events for Melissa herself; "Viewing as" changes management, not what Home shows. */
export const homeActor = (d: Prd03Data): Actor => buildActor(d, DEFAULT_PERSONA_ID);

/** Invited (in audience) published events plus her own personal events. Never drafts or cancelled. */
export function homeVisible(me: Actor, e: CalendarEvent) {
  if (e.status !== "published") return false;
  if (e.isPersonal) return e.ownerPersonId === me.person.id || e.createdBy === me.person.id;
  return isInAudience(e.audience, me);
}

export interface HomeOcc { event: CalendarEvent; occ: Occurrence }
export function homeOccurrences(d: Prd03Data, start: Date, end: Date): HomeOcc[] {
  const me = homeActor(d);
  return d.events.filter((e) => homeVisible(me, e))
    .flatMap((e) => expandOccurrences(e, start, end).filter((o) => !o.cancelled).map((occ) => ({ event: effectiveEvent(e, occ), occ })))
    .sort((a, b) => a.occ.startAt.localeCompare(b.occ.startAt));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
/** "Tomorrow (Sept 3)", a weekday name within the coming week, else "Sept 10" — always derived from the date. */
export function dayLabel(date: Date, now: Date) {
  const diff = Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86400000);
  const md = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  if (diff === 0) return "Today";
  if (diff === 1) return `Tomorrow (${md})`;
  if (diff > 1 && diff < 7) return format(date, "EEEE");
  return md;
}
export const timeLabel = (iso: string) => format(new Date(iso), "h:mm a");

export interface HomeEventItem {
  id: string; eventId: string; occurrenceDate: string | null; month: string; day: string; title: string; meta: string;
  action: "rsvp" | "view"; startAt: string;
}
/** Next 5 upcoming one-off events (recurring routines stay on the mini calendar and Calendar), ordered by start; personal excluded. */
export function homeLocationText(actor: Actor, event: CalendarEvent, resources: ResourcesData) {
  const resource = resources.resources.find(r => r.id === event.location.resourceId);
  return locationText(actor, resource ? { ...event, location: { ...event.location, roomName: resource.name } } : event);
}

export function upcomingForHome(d: Prd03Data, now: Date, limit = 5, contextId?: string, viewingActor?: Actor, resources = seedResources()): HomeEventItem[] {
  const me = homeActor(d);
  const seen = new Set<string>();
  const out: HomeEventItem[] = [];
  const occurrences = contextId ? discoveryEvents(viewingActor ?? me, d, { calendars: CATEGORY_IDS, office: "all", includeBelow: false, showCancelled: false, q: "" }, { start: now, end: addDays(now, 120) }, contextId).filter((v) => v.event.status === "published") : homeOccurrences(d, now, addDays(now, 120));
  for (const { event: e, occ } of occurrences) {
    if (e.isPersonal || e.recurrence || seen.has(e.id) || new Date(occ.endAt) <= now) continue;
    seen.add(e.id);
    const start = new Date(occ.startAt);
    const loc = homeLocationText(me, e, resources);
    out.push({
      id: `${e.id}:${occ.occurrenceDate}`, eventId: e.id, occurrenceDate: e.recurrence ? occ.occurrenceDate : null,
      month: format(start, "MMM"), day: String(start.getDate()), title: e.title,
      meta: [dayLabel(start, now), timeLabel(occ.startAt), loc, e.detailLabel].filter(Boolean).join(" · "),
      action: mayRsvp(me, e) && !rsvpLock(e, occ, now).locked && !fullForMe(d, e, me.person.id) ? "rsvp" : "view", startAt: occ.startAt,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** Full capacity events open the detail (waitlist) instead of a Home RSVP toggle. */
function fullForMe(d: Prd03Data, e: CalendarEvent, personId: string) {
  const c = capacityState(d, e, null);
  return !!c?.full && resolveRsvp(d.rsvps, e.id, personId, null)?.status !== "going";
}

/** Mini calendar: "YYYY-M-D" → events (name, time, id) for one month view. */
export interface MiniDayEvent { name: string; time: string; eventId: string; occurrenceDate: string; location: string }
export function miniCalendarDays(d: Prd03Data, year: number, month: number, contextId = homeActor(d).person.homeUnitId, viewingActor = homeActor(d), resources = seedResources(), tasks?: TasksData): Record<string, MiniDayEvent[]> {
  const start = new Date(year, month - 1, 1), end = new Date(year, month, 1);
  const out: Record<string, MiniDayEvent[]> = {};
  const me = homeActor(d);
  const occurrences = myCalendarItems(me.person, d, { calendars: CATEGORY_IDS, office: "all", includeBelow: false, showCancelled: false, q: "" }, { start: addDays(start, -7), end: addDays(end, 7) }, contextId, viewingActor, [...defaultCalendarSources(), "context"], undefined, resources, tasks).filter((v) => v.event.status === "published");
  for (const { event: e, occ } of occurrences) {
    const s = new Date(occ.startAt);
    const key = `${s.getFullYear()}-${s.getMonth() + 1}-${s.getDate()}`;
    (out[key] ??= []).push({ name: e.title, time: e.allDay ? "All day" : timeLabel(occ.startAt), eventId: e.id, occurrenceDate: occ.occurrenceDate, location: homeLocationText(me, e, resources) });
  }
  return out;
}

export interface TodayItem { key: string; title: string; startAt: string; taskId?: string; entry?: CalendarEntry }
/** Same personal projection as Calendar; tasks retain the attention adapter's due-today rules. */
export function todayItems(person: Person, data: Prd03Data, tasks: TasksData, resources: ResourcesData, empty = false, now = today()) : TodayItem[] {
  if (empty) return [];
  const start = startOfDay(now), end = addDays(start, 1);
  const commitments = getMyCalendarEntries(person, { start, end }, { data, resources, tasks, sources: ["reservations", "shifts"] });
  const due = homeTaskSections(person, data, tasks, false, now).dueToday;
  return [
    ...due.map(r => ({ key: `task:${r.task.id}`, taskId: r.task.id, title: r.task.title, startAt: r.dueAt ?? end.toISOString() })),
    ...commitments.map(entry => ({ key: entry.key, entry, startAt: entry.startAt, title: `${entry.sourceType === "shift" ? `${entry.title} shift` : resources.resources.find(r => entry.link.to === "/calendar/resources/$resourceId" && r.id === entry.link.params.resourceId)?.name ?? entry.title}, ${timeLabel(entry.startAt)}` })),
  ].sort((a, b) => a.startAt.localeCompare(b.startAt) || a.key.localeCompare(b.key));
}

/** Home's "Going" toggle: true only when the shared answer for that date is Going. */
export const isGoing = (rsvps: Rsvp[], eventId: string, occurrenceDate: string | null, personId = DEFAULT_PERSONA_ID) =>
  resolveRsvp(rsvps, eventId, personId, occurrenceDate)?.status === "going";

// ----- Notifications (bell) -----
export const myNotifications = (d: Pick<Prd03Data, "notifications">, personId = DEFAULT_PERSONA_ID) =>
  d.notifications.filter((n) => n.recipientId === personId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const unreadCount = (list: Notification[]) => list.filter((n) => !n.readAt).length;
/** "Today" = on or after the start of DEMO_TODAY (new ones created now land here too). */
export function groupNotifications(list: Notification[], now: Date) {
  const cut = startOfDay(now).toISOString();
  return { today: list.filter((n) => n.createdAt >= cut), earlier: list.filter((n) => n.createdAt < cut) };
}
export type NotifKind = "new" | "updated" | "cancelled" | "reminder" | "rsvp";
export function notifKind(type: string): NotifKind {
  if (type.includes("cancel")) return "cancelled";
  if (type.includes("reminder")) return "reminder";
  if (type === "event_rsvp") return "rsvp";
  if (type.includes("changed") || type.includes("resched") || type.includes("reinstated")) return "updated";
  return "new";
}

// ----- Calendar nav dot -----
/** RSVP-required, invited, deadline not passed, not over, and Melissa hasn't answered. */
export function unansweredRsvps(d: Prd03Data, now: Date): CalendarEvent[] {
  const me = homeActor(d);
  const out: CalendarEvent[] = [];
  const seen = new Set<string>();
  for (const { event: e, occ } of homeOccurrences(d, now, addDays(now, 120))) {
    if (seen.has(e.id) || e.isPersonal || !e.rsvpRequired) continue;
    seen.add(e.id);
    if (!mayRsvp(me, e) || rsvpLock(e, occ, now).locked) continue;
    if (!resolveRsvp(d.rsvps, e.id, me.person.id, e.recurrence ? occ.occurrenceDate : null)) out.push(e);
  }
  return out;
}
