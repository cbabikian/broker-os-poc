import type { Actor, Prd03Data } from "../types";
import { addNotification, logAudit } from "../store";
import { getResourcesData, updateResources } from "./store";
import { slotKey } from "./availability";
import type { ShiftSlot } from "./types";
import * as R from "./roster";

type Result = { slot: ShiftSlot; audits: Parameters<typeof logAudit>[0][]; notes: Parameters<typeof addNotification>[0][] };
function find(key: string) {
  const data = getResourcesData(), slot = data.shifts.find((s) => slotKey(s) === key);
  const resource = data.resources.find((r) => r.id === slot?.resourceId);
  if (!slot || !resource) throw Error("This slot is unavailable.");
  return { data, slot, resource };
}
function commit(key: string, result: Result) {
  updateResources((d) => ({ ...d, shifts: d.shifts.map((s) => slotKey(s) === key ? result.slot : s) }));
  result.audits.forEach(logAudit); result.notes.forEach(addNotification);
  return result.slot;
}
export const rosterAssign = (key: string, person: Actor, manager: Actor, overrideReason = "") => { const { data, slot, resource } = find(key); return commit(key, R.assignPerson(resource, slot, data, person, manager, overrideReason)); };
export const rosterRemove = (key: string, personId: string, personName: string, manager: Actor, reason = "") => { const { slot, resource } = find(key); return commit(key, R.removePerson(resource, slot, personId, personName, manager, reason)); };
export const rosterCancel = (key: string, manager: Actor, reason: string) => { const { slot, resource } = find(key); return commit(key, R.cancelSlot(resource, slot, manager, reason)); };
export const rosterHeadcount = (key: string, headcount: number, manager: Actor) => { const { slot, resource } = find(key); return commit(key, R.setHeadcount(resource, slot, headcount, manager)); };
export const rosterUnpublish = (key: string, manager: Actor) => { const { slot, resource } = find(key); return commit(key, R.unpublishSlot(resource, slot, manager)); };
/** Publishes the given drafts; notifies nobody unless `notify` is set, then one short note per eligible person. */
export function rosterPublish(keys: string[], manager: Actor, notify: boolean, prd: Pick<Prd03Data, "people" | "org" | "roleAssignments">) {
  const published = keys.map((k) => { const { slot } = find(k); return slot; }).filter(R.isDraft);
  if (!published.length) return 0;
  const resource = find(slotKey(published[0]!)).resource;
  published.forEach((s) => commit(slotKey(s), R.publishSlot(resource, s, manager)));
  if (notify) R.publishNotes(resource, published.length, prd).forEach(addNotification);
  return published.length;
}
export function rosterAddSlot(resourceId: string, start: string, end: string, headcount: number, manager: Actor) {
  const data = getResourcesData(), resource = data.resources.find((r) => r.id === resourceId);
  if (!resource || !R.mayManageRoster(manager, resource)) throw Error("You cannot manage this roster.");
  if (!(new Date(end) > new Date(start))) throw Error("End time must be after start time.");
  if (!Number.isInteger(headcount) || headcount < 1) throw Error("Headcount must be at least 1.");
  const slot: ShiftSlot = { resourceId, start, end, headcount, assignedPersonIds: [], manual: true, status: "active" };
  if (data.shifts.some((s) => slotKey(s) === slotKey(slot))) throw Error("A slot already starts at this time.");
  updateResources((d) => ({ ...d, shifts: [...d.shifts, slot] }));
  logAudit(R.rosterAudit(resource, slot, manager, "roster_added", "one-off slot added", { headcount }));
  return slot;
}
export function setAutoPublish(resourceId: string, on: boolean, manager: Actor) {
  const resource = getResourcesData().resources.find((r) => r.id === resourceId);
  if (!resource || !R.mayManageRoster(manager, resource)) throw Error("You cannot manage this roster.");
  updateResources((d) => ({ ...d, resources: d.resources.map((r) => r.id === resourceId ? { ...r, autoPublish: on } : r) }));
  logAudit({ entityType: "resource", entityId: resourceId, actorId: manager.person.id, action: "roster_setting", summary: `${resource.name} · automatic publishing ${on ? "on" : "off"}`, details: { autoPublish: on } });
}
