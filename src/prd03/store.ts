import { useSyncExternalStore } from "react";
import type { AuditEntry, CalendarEvent, Notification, Prd03Data, Rsvp, RsvpStatus } from "./types";
import { DEFAULT_PERSONA_ID, PRD03_DATA_VERSION, buildActor, seedPrd03 } from "./seed";
import { readResources, resetResources } from "./resources/store";
import { linkEventsToResources } from "./resources/eventHolds";
import { resetTasks } from "./tasks/store";

/** All PRD-03 storage lives under the "bos.prd03." prefix. Nothing else is read or written. */
export const KEYS = {
  data: "bos.prd03.data",
} as const;

const hasLS = () => typeof window !== "undefined" && !!window.localStorage;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

let data: Prd03Data | null = null;
let loaded = false;

/** v10 -> v11: link room names to matching resources. Events, RSVPs and everything else are kept as-is. */
export function migrateV10(p: Prd03Data, resources = readResources(localStorage)): Prd03Data {
  const next = { ...p, version: PRD03_DATA_VERSION, events: linkEventsToResources(p.events, resources).events };
  if (typeof localStorage !== "undefined") localStorage.setItem(KEYS.data, JSON.stringify(next));
  return next;
}
function load() {
  if (loaded || !hasLS()) return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEYS.data);
    const parsed = raw ? (JSON.parse(raw) as Prd03Data) : null;
    data = parsed && parsed.version === PRD03_DATA_VERSION ? parsed : parsed && parsed.version === 10 ? migrateV10(parsed) : null;
  } catch { data = null; }
  if (!data) { data = seedPrd03(); localStorage.setItem(KEYS.data, JSON.stringify(data)); }
  // Another tab saved PRD-03 data: pick it up so stale-edit checks see the newer version.
  window.addEventListener("storage", (ev) => {
    if (ev.key !== KEYS.data || !ev.newValue) return;
    try { const p = JSON.parse(ev.newValue) as Prd03Data; if (p.version === PRD03_DATA_VERSION) { data = p; emit(); } } catch { /* ignore */ }
  });
  // ?resetPrd03=1 reseeds only bos.prd03.* data, then removes the parameter.
  const url = new URL(window.location.href);
  if (url.searchParams.get("resetPrd03") === "1") {
    url.searchParams.delete("resetPrd03");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    resetPrd03();
  }
}

const SERVER_DATA = seedPrd03();
const getData = () => { load(); return data ?? SERVER_DATA; };
const save = () => { if (hasLS() && data) localStorage.setItem(KEYS.data, JSON.stringify(data)); emit(); };

/** Current data snapshot (for actions that read after writing). */
export const getPrd03Data = () => getData();

export function updateData(fn: (d: Prd03Data) => Prd03Data) { data = fn(getData()); save(); }


/** Clears and reseeds ONLY bos.prd03.* data. */
export function resetPrd03() {
  if (hasLS()) Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  resetResources();
  resetTasks();
  data = seedPrd03(); save();
}

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}`;

export function addNotification(n: Omit<Notification, "id" | "createdAt" | "readAt">, eventKey?: string | number) {
  const id = typeof eventKey === "string" && eventKey ? `ntf-task:${eventKey}:${n.recipientId}:${n.type}` : uid("ntf");
  const existing = getData().notifications.find(item => item.id === id);
  if (existing) return existing;
  const item: Notification = { ...n, id, createdAt: new Date().toISOString(), readAt: null };
  updateData((d) => ({ ...d, notifications: [item, ...d.notifications] }));
  return item;
}
export function markRead(id: string) {
  updateData((d) => ({ ...d, notifications: d.notifications.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)) }));
}
export function logAudit(e: Omit<AuditEntry, "id" | "at">) {
  const item: AuditEntry = { ...e, id: uid("aud"), at: new Date().toISOString() };
  updateData((d) => ({ ...d, auditLog: [item, ...d.auditLog] }));
  return item;
}

/** Saves the user's RSVP. A series answer clears that person's per-occurrence overrides. */
export function upsertRsvp(r: { eventId: string; occurrenceDate: string | null; personId: string; status: RsvpStatus; note?: string }) {
  const { note, ...rest } = r;
  const item: Rsvp = { id: uid("rsvp"), respondedAt: new Date().toISOString(), ...rest, ...(note ? { note } : {}) };
  updateData((d) => ({
    ...d,
    rsvps: [...d.rsvps.filter((x) => !(x.eventId === r.eventId && x.personId === r.personId && (r.occurrenceDate === null || x.occurrenceDate === r.occurrenceDate))), item],
  }));
  return item;
}

/** Removes a person's answer for that event/date (series answer when occurrenceDate is null). */
export function removeRsvp(eventId: string, personId: string, occurrenceDate: string | null) {
  updateData((d) => ({ ...d, rsvps: d.rsvps.filter((x) => !(x.eventId === eventId && x.personId === personId && (x.occurrenceDate === occurrenceDate || x.occurrenceDate === null))) }));
}
export function markTaskNotificationsRead(taskId: string, personId: string) {
  const href = `/tasks/${taskId}`;
  if (!getData().notifications.some(n => n.recipientId === personId && n.type.startsWith("task_") && n.link.split(/[?#]/)[0] === href && !n.readAt)) return;
  const at = new Date().toISOString();
  updateData(d => ({ ...d, notifications: d.notifications.map(n => n.recipientId === personId && n.type.startsWith("task_") && n.link.split(/[?#]/)[0] === href && !n.readAt ? { ...n, readAt: at } : n) }));
}
export function markAllRead(personId: string) {
  const at = new Date().toISOString();
  updateData((d) => ({ ...d, notifications: d.notifications.map((n) => (n.recipientId === personId && !n.readAt ? { ...n, readAt: at } : n)) }));
}

/** Saves (insert or replace) an event with its audit entries and notifications in one write. */
export function commitEvent(event: CalendarEvent, audits: Omit<AuditEntry, "id" | "at">[] = [], notes: Omit<Notification, "id" | "createdAt" | "readAt">[] = []) {
  const at = new Date().toISOString();
  updateData((d) => ({
    ...d,
    events: d.events.some((e) => e.id === event.id) ? d.events.map((e) => (e.id === event.id ? event : e)) : [...d.events, event],
    auditLog: [...audits.map((a) => ({ ...a, id: uid("aud"), at })).reverse(), ...d.auditLog],
    notifications: [...notes.map((n) => ({ ...n, id: uid("ntf"), createdAt: at, readAt: null })), ...d.notifications],
  }));
}
/** Saves several events (e.g. a split series), optional replacement RSVPs, audits and notifications in one write. */
export function commitEvents(events: CalendarEvent[], audits: Omit<AuditEntry, "id" | "at">[] = [], notes: Omit<Notification, "id" | "createdAt" | "readAt">[] = [], rsvps?: Rsvp[]) {
  const at = new Date().toISOString();
  updateData((d) => {
    let list = d.events;
    events.forEach((ev) => { list = list.some((e) => e.id === ev.id) ? list.map((e) => (e.id === ev.id ? ev : e)) : [...list, ev]; });
    return {
      ...d, events: list, rsvps: rsvps ?? d.rsvps,
      auditLog: [...audits.map((a) => ({ ...a, id: uid("aud"), at })).reverse(), ...d.auditLog],
      notifications: [...notes.map((n) => ({ ...n, id: uid("ntf"), createdAt: at, readAt: null })), ...d.notifications],
    };
  });
}
export function deleteEvent(id: string, audit?: Omit<AuditEntry, "id" | "at">) {
  updateData((d) => ({
    ...d,
    events: d.events.filter((e) => e.id !== id),
    rsvps: d.rsvps.filter((r) => r.eventId !== id),
    auditLog: audit ? [{ ...audit, id: uid("aud"), at: new Date().toISOString() }, ...d.auditLog] : d.auditLog,
  }));
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export function usePrd03Data() { return useSyncExternalStore(subscribe, getData, () => SERVER_DATA); }
/** Signed-in PRD-03 person (always Melissa). The acting role comes from "Viewing as" via HomeStateProvider. */
export function useActiveActor() { const d = usePrd03Data(); return buildActor(d, DEFAULT_PERSONA_ID); }
