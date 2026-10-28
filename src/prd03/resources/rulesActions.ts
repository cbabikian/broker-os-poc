import type { Actor } from "../types";
import { addNotification, getPrd03Data, logAudit } from "../store";
import { withEventHolds } from "./eventHolds";
import { today } from "../dates";
import { getResourcesData, updateResources } from "./store";
import type { Resource, ShiftSlot } from "./types";
import { mayEditRules, planSlots, rulesEffects, validateOpenRules, validateShiftRules } from "./rules";

/** Saves rules/hours/templates only; existing bookings and assigned slots are never changed or removed. */
export function saveRules(next: Resource, actor: Actor, oneOffs: ShiftSlot[] = [], now = today()) {
  const data = getResourcesData(), old = data.resources.find((r) => r.id === next.id);
  if (!old) throw Error("This resource is unavailable.");
  if (!mayEditRules(actor, old).allowed) throw Error("You cannot manage this resource.");
  const saved: Resource = { ...old, hours: next.hours, slotStep: next.slotStep, openRules: next.openRules, shiftRules: next.shiftRules, templates: next.templates };
  const withManual = { ...data, shifts: [...data.shifts, ...oneOffs.map((s) => ({ ...s, resourceId: old.id, manual: true, status: "active" as const }))] };
  const errors = old.reservationType === "open" ? validateOpenRules(saved) : validateShiftRules(saved, withManual, now);
  if (errors.length) throw Error(errors.join(" "));
  const effects = rulesEffects(old, saved, actor, withEventHolds(withManual, getPrd03Data().events), now);
  const shifts = old.reservationType === "shift" ? planSlots(saved, withManual, now).shifts : data.shifts;
  updateResources((d) => ({ ...d, resources: d.resources.map((r) => r.id === saved.id ? saved : r), shifts }));
  logAudit(effects.audit); effects.notifications.forEach(addNotification);
  return saved;
}
