import type { Actor } from "../types";
import { addNotification, logAudit } from "../store";
import { getResourcesData, updateResources } from "./store";
import { slotKey } from "./availability";
import { assignSelf, releaseSelf, signupCheck, releaseCheck, shiftEffects } from "./shifts";

export function changeMyShift(key: string, actor: Actor, action: "signed_up" | "released") {
  const data = getResourcesData(), slot = data.shifts.find((s) => slotKey(s) === key);
  const resource = data.resources.find((r) => r.id === slot?.resourceId);
  if (!slot || !resource) throw Error("This slot is unavailable.");
  const result = action === "signed_up" ? signupCheck(resource, slot, data, actor) : releaseCheck(resource, slot, actor);
  if (!result.allowed) throw Error(result.reason);
  const updated = action === "signed_up" ? assignSelf(slot, actor) : releaseSelf(slot, actor);
  updateResources((d) => ({ ...d, shifts: d.shifts.map((s) => slotKey(s) === key ? updated : s) }));
  const effects = shiftEffects(resource, updated, actor, action);
  addNotification(effects.note); logAudit(effects.audit);
  return updated;
}