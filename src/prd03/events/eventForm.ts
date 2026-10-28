import { format } from "date-fns";
import type { Actor, Audience, AuditEntry, CalendarEvent, EventCategory, Notification, Occurrence, Person, Prd03Data, Recurrence } from "../types";
import { can, canCreate } from "../permissions";
import { getManagedUnitIds, getUnit, isWithin } from "../orgScope";
import { addDays } from "../dates";
import { expandOccurrences } from "./recurrence";
import { audienceMembers } from "./rsvp";
import { capacityError } from "./capacity";

/** Sample rooms per office. Kept as config so real resource reservations can replace it later. */
export const SAMPLE_ROOMS: Record<string, string[]> = {
  "austin-central": ["Main Conference Room", "Training Room", "Collaboration Lounge"],
  "austin-downtown": ["Conference Room A", "Training Room"],
  "cedar-park": ["Conference Room"],
  "dallas-north": ["Conference Room", "Training Room"],
};

export type Reminder = "none" | "10m" | "1h" | "1d";
export const REMINDER_MINUTES: Record<Reminder, number | undefined> = { none: undefined, "10m": 10, "1h": 60, "1d": 1440 };

export interface EventDraft {
  personal: boolean;
  title: string;
  category: EventCategory | "";
  description: string;
  date: string; // yyyy-MM-dd
  startTime: string; // HH:mm
  endTime: string;
  allDay: boolean;
  recurrence: Recurrence | null;
  locType: "in_person" | "virtual" | "hybrid";
  officeId: string;
  roomName: string;
  /** Linked reservable resource; empty means "Other location" (free text). */
  resourceId?: string;
  virtualUrl: string;
  ownerUnitId: string;
  audience: Audience;
  rsvpRequired: boolean;
  rsvpDeadline: string; // yyyy-MM-dd
  hostPersonId: string;
  links: { title: string; url: string }[];
  notify: boolean;
  reminder: Reminder;
  /** Preview: attendance limit. Undefined = no limit. */
  capacity?: number | undefined;
}

export const toLocal = (date: string, time: string) => new Date(`${date}T${time || "00:00"}:00`);
export function draftTimes(d: Pick<EventDraft, "date" | "startTime" | "endTime" | "allDay">) {
  return d.allDay
    ? { start: toLocal(d.date, "00:00"), end: toLocal(d.date, "23:59") }
    : { start: toLocal(d.date, d.startTime), end: toLocal(d.date, d.endTime) };
}

/** Units where the acting user may create (publish as). Comes from canCreate, never a fixed list. */
export const creatableUnitIds = (actor: Actor) => actor.org.units.filter((u) => canCreate(actor, "event", u.id).allowed).map((u) => u.id);
/** True when the acting role can create shared events somewhere (otherwise only personal events). */
export const canCreateShared = (actor: Actor) => creatableUnitIds(actor).length > 0;
export const canCreatePersonal = (actor: Actor) => canCreate(actor, "event", actor.person.homeUnitId, { personal: true }).allowed;

/** Hosts the acting role may pick: themselves plus people based in units they manage. */
export function hostOptions(actor: Actor, people: Person[]) {
  const managed = getManagedUnitIds(actor);
  return people.filter((p) => p.id === actor.person.id || managed.some((m) => isWithin(actor.org, p.homeUnitId, m)));
}

export function newDraft(actor: Actor, opts: { date: string; time?: string | undefined; personal: boolean }): EventDraft {
  const units = creatableUnitIds(actor);
  const owner = units.includes(actor.person.homeUnitId) ? actor.person.homeUnitId : units[0] ?? actor.person.homeUnitId;
  const loc = actor.org.units.find((u) => u.isLocation && units.includes(u.id))?.id ?? "";
  const officeId = getUnit(actor.org, owner)?.isLocation ? owner : loc;
  const [h, m] = (opts.time ?? "10:00").split(":").map(Number) as [number, number];
  const end = `${String(Math.min(23, h + 1)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return {
    personal: opts.personal, title: "", category: opts.personal ? "personal" : "", description: "",
    date: opts.date, startTime: opts.time ?? "10:00", endTime: end, allDay: false, recurrence: null,
    locType: "in_person", officeId, roomName: "", virtualUrl: "", ownerUnitId: owner,
    audience: { unitIds: officeId ? [officeId] : [], includeBelow: true },
    rsvpRequired: false, rsvpDeadline: "", hostPersonId: actor.person.id, links: [], notify: true, reminder: "none",
  };
}

export function draftFromEvent(e: CalendarEvent): EventDraft {
  const s = new Date(e.startAt), en = new Date(e.endAt);
  const reminder = (Object.entries(REMINDER_MINUTES).find(([, v]) => v === e.reminderMinutes)?.[0] ?? "none") as Reminder;
  return {
    personal: e.isPersonal, title: e.title, category: e.category, description: e.description,
    date: format(s, "yyyy-MM-dd"), startTime: format(s, "HH:mm"), endTime: format(en, "HH:mm"), allDay: e.allDay,
    recurrence: e.recurrence, locType: e.location.type, officeId: e.location.officeId ?? "", roomName: e.location.roomName ?? "", resourceId: e.location.resourceId ?? "",
    virtualUrl: e.location.virtualUrl ?? "", ownerUnitId: e.ownerUnitId, audience: e.audience ?? { unitIds: [], includeBelow: true },
    rsvpRequired: e.rsvpRequired, rsvpDeadline: e.rsvpDeadline ? format(new Date(e.rsvpDeadline), "yyyy-MM-dd") : "",
    hostPersonId: e.hostPersonId, links: e.links ?? [], notify: true, reminder,
    ...(e.capacity ? { capacity: e.capacity } : {}),
  };
}

export function buildEvent(d: EventDraft, actor: Actor, status: CalendarEvent["status"], base?: CalendarEvent, nowIso = new Date().toISOString()): CalendarEvent {
  const { start, end } = draftTimes(d);
  const location: CalendarEvent["location"] = d.personal
    ? { type: "in_person", ...(d.roomName.trim() ? { roomName: d.roomName.trim() } : {}) }
    : {
        type: d.locType,
        ...(d.locType !== "virtual" && d.officeId ? { officeId: d.officeId } : {}),
        ...(d.locType !== "virtual" && d.roomName.trim() ? { roomName: d.roomName.trim() } : {}),
        ...(d.locType !== "virtual" && d.resourceId ? { resourceId: d.resourceId } : {}),
        ...(d.locType !== "in_person" && d.virtualUrl.trim() ? { virtualUrl: d.virtualUrl.trim() } : {}),
      };
  const links = d.links.filter((l) => l.url.trim()).slice(0, 5);
  const reminderMinutes = REMINDER_MINUTES[d.reminder];
  const id = base?.id ?? `evt-${Math.random().toString(36).slice(2, 10)}`;
  return {
    id, kind: "event", title: d.title.trim(), category: (d.personal ? "personal" : d.category) as EventCategory,
    description: d.description, startAt: start.toISOString(), endAt: end.toISOString(), allDay: d.allDay,
    recurrence: d.recurrence, location,
    hostPersonId: d.personal ? actor.person.id : d.hostPersonId,
    ownerUnitId: d.personal ? actor.person.homeUnitId : d.ownerUnitId,
    ...(d.personal ? { ownerPersonId: actor.person.id } : {}),
    ...(!d.personal ? { audience: d.audience } : {}),
    isPersonal: d.personal, personal: d.personal,
    status: d.personal ? "published" : status,
    rsvpRequired: !d.personal && d.rsvpRequired,
    ...(!d.personal && d.rsvpRequired && d.rsvpDeadline ? { rsvpDeadline: toLocal(d.rsvpDeadline, "23:59").toISOString() } : {}),
    ...(links.length ? { links } : base?.links ? { links: [] } : {}),
    ...(d.personal && reminderMinutes ? { reminderMinutes } : {}),
    ...(!d.personal && d.capacity !== undefined ? { capacity: d.capacity } : {}),
    ...(base?.detailLabel ? { detailLabel: base.detailLabel } : {}),
    // Series data (per-date changes, split links, reschedule marker) survives ordinary edits.
    ...(base?.exceptions ? { exceptions: base.exceptions } : {}),
    ...(base?.cancelledFrom ? { cancelledFrom: base.cancelledFrom } : {}),
    ...(base?.rescheduledAt ? { rescheduledAt: base.rescheduledAt } : {}),
    ...(base?.seriesId ? { seriesId: base.seriesId } : {}),
    ...(base?.splitFromEventId ? { splitFromEventId: base.splitFromEventId } : {}),
    createdBy: base?.createdBy ?? actor.person.id,
    createdAt: base?.createdAt ?? nowIso, updatedAt: nowIso,
  };
}

export type Errors = Partial<Record<string, string>>;
export interface Validation { errors: Errors; warnings: string[] }

const isUrl = (u: string) => /^https?:\/\/\S+\.\S+/.test(u.trim());

/** mode: "publish" (shared, going live), "draft" (shared, saved privately) or "personal". */
export function validateDraft(d: EventDraft, mode: "publish" | "draft" | "personal", data: Pick<Prd03Data, "org" | "people" | "roleAssignments">, now: Date, currentGoing = 0): Validation {
  const errors: Errors = {}, warnings: string[] = [];
  if (!d.title.trim()) errors["title"] = "Add a title.";
  if (!d.personal && !d.category) errors["category"] = "Choose a category.";
  if (!d.date) errors["date"] = "Choose a date.";
  const { start, end } = draftTimes(d);
  if (!d.allDay && !(end > start)) errors["endTime"] = "End time must be after the start time.";
  if (d.date && start < now) {
    if (mode === "publish") errors["date"] = "This event starts in the past. Choose a future date to publish.";
    else warnings.push("This event starts in the past.");
  }
  const r = d.recurrence;
  if (r?.until && new Date(r.until) < start) errors["recurrence"] = "The repeat end date must be after the start.";
  if (r?.count !== undefined && (r.count < 1 || r.count > 52 || !Number.isInteger(r.count))) errors["recurrence"] = "Number of times must be between 1 and 52.";
  if (r && (r.freq === "weekly" || r.freq === "biweekly") && !r.byWeekday?.length) errors["recurrence"] = "Pick at least one day.";
  if (!d.personal) {
    if (d.locType !== "virtual" && !d.officeId) errors["officeId"] = "Choose an office.";
    if (d.locType !== "in_person" && d.virtualUrl.trim() && !isUrl(d.virtualUrl)) errors["virtualUrl"] = "Enter a full link starting with https://";
    if (d.locType !== "in_person" && !d.virtualUrl.trim() && mode === "publish") errors["virtualUrl"] = "Add the meeting link.";
    if (d.capacity !== undefined) { const ce = capacityError(d.capacity, currentGoing); if (ce) errors["capacity"] = ce; }
    if (d.rsvpRequired) {
      if (!d.rsvpDeadline) errors["rsvpDeadline"] = "Choose an RSVP deadline.";
      else if (!(toLocal(d.rsvpDeadline, "23:59") < start)) errors["rsvpDeadline"] = "The RSVP deadline must be before the event starts.";
    }
    if (mode === "publish" && audienceMembers(data, d.audience).length === 0) errors["audience"] = "No one is in this audience yet. Choose at least one office or person.";
    d.links.forEach((l, i) => { if (l.url.trim() && !isUrl(l.url)) errors[`link${i}`] = "Enter a full link starting with https://"; });
  }
  return { errors, warnings };
}

export interface RoomConflict { event: CalendarEvent; occ: Occurrence }
const roomKey = (officeId?: string, room?: string) => (officeId && room?.trim() ? `${officeId}|${room.trim().toLowerCase()}` : null);

/** Another published event in the same office and room at an overlapping time, over the next 8 weeks. */
export function findRoomConflicts(candidate: CalendarEvent, events: CalendarEvent[], now: Date): RoomConflict[] {
  const key = roomKey(candidate.location.officeId, candidate.location.roomName);
  if (!key || candidate.location.type === "virtual" || candidate.isPersonal || candidate.status === "cancelled") return [];
  const from = new Date(Math.max(now.getTime(), new Date(candidate.startAt).getTime()) - 86400000);
  const to = addDays(from, 57);
  const mine = expandOccurrences(candidate, from, to);
  const out: RoomConflict[] = [];
  for (const e of events) {
    if (e.id === candidate.id || e.status !== "published" || e.isPersonal || e.location.type === "virtual") continue;
    if (roomKey(e.location.officeId, e.location.roomName) !== key) continue;
    const theirs = expandOccurrences(e, from, to).filter((o) => !o.cancelled);
    const hit = theirs.find((o) => mine.some((m) => !m.cancelled && m.startAt < o.endAt && o.startAt < m.endAt));
    if (hit) out.push({ event: e, occ: hit });
  }
  return out;
}

type NewNotification = Omit<Notification, "id" | "createdAt" | "readAt">;

export function publishNotifications(data: Pick<Prd03Data, "org" | "people" | "roleAssignments">, e: CalendarEvent): NewNotification[] {
  return audienceMembers(data, e.audience).map((p) => ({
    recipientId: p.id, type: "event_published", title: `New event: ${e.title}`,
    body: format(new Date(e.startAt), "EEE, MMM d 'at' h:mm a"), link: `/calendar/events/${e.id}`,
  }));
}

const locSig = (e: CalendarEvent) => [e.location.type, e.location.officeId ?? "", (e.location.roomName ?? "").trim().toLowerCase(), e.location.virtualUrl ?? ""].join("|");

/** Human list of changed fields between two versions. */
export function diffEvent(a: CalendarEvent, b: CalendarEvent): string[] {
  const out: string[] = [];
  if (a.title !== b.title) out.push("title");
  if (format(new Date(a.startAt), "yyyy-MM-dd") !== format(new Date(b.startAt), "yyyy-MM-dd")) out.push("date");
  if (a.startAt.slice(11) !== b.startAt.slice(11) || a.endAt !== b.endAt || a.allDay !== b.allDay) out.push("time");
  if (JSON.stringify(a.recurrence) !== JSON.stringify(b.recurrence)) out.push("repeat");
  if (locSig(a) !== locSig(b)) out.push("location");
  if (a.description !== b.description) out.push("description");
  if (a.category !== b.category) out.push("category");
  if (JSON.stringify(a.audience) !== JSON.stringify(b.audience)) out.push("audience");
  if (a.rsvpRequired !== b.rsvpRequired || a.rsvpDeadline !== b.rsvpDeadline) out.push("RSVP");
  if (a.hostPersonId !== b.hostPersonId) out.push("host");
  if (JSON.stringify(a.links ?? []) !== JSON.stringify(b.links ?? [])) out.push("links");
  return [...new Set(out)];
}

/** On edit of a published event: notify going/maybe responders only when date, time or location changed. */
export function editNotifications(data: Pick<Prd03Data, "rsvps">, before: CalendarEvent, after: CalendarEvent): NewNotification[] {
  const changed = diffEvent(before, after).filter((c) => c === "date" || c === "time" || c === "location" || c === "repeat");
  if (!changed.length || after.status !== "published") return [];
  const ids = [...new Set(data.rsvps.filter((r) => r.eventId === after.id && (r.status === "going" || r.status === "maybe")).map((r) => r.personId))];
  return ids.map((id) => ({
    recipientId: id, type: "event_changed", title: `Updated: ${after.title}`,
    body: `The ${changed.join(" and ")} changed. Now ${format(new Date(after.startAt), "EEE, MMM d 'at' h:mm a")}.`, link: `/calendar/events/${after.id}`,
  }));
}

type NewAudit = Omit<AuditEntry, "id" | "at">;
export function auditFor(kind: "created" | "draft" | "published" | "updated" | "conflict" | "deleted", e: CalendarEvent, actorId: string, extra?: string): NewAudit {
  const summary = {
    created: `Created "${e.title}"`, draft: "Saved as draft", published: "Published to the invite list",
    updated: `Updated ${extra ?? "details"}`, conflict: `Scheduled over a room conflict with ${extra ?? "another event"}`, deleted: `Deleted "${e.title}"`,
  }[kind];
  return { entityType: "event", entityId: e.id, action: kind === "draft" ? "saved_draft" : kind === "conflict" ? "conflict_override" : kind, actorId, summary };
}

export const mayEdit = (actor: Actor, e: CalendarEvent) => can(actor, "edit", e).allowed;
