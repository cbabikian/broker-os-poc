import type { OfficeId } from "@/lib/offices";
import type { Role } from "@/lib/roles";
import type { Actor, PermissionRole } from "./types";
import { getRoot } from "./orgScope";

/** Existing Home OfficeId -> PRD-03 org unit id. OfficeId itself is unchanged. */
export const OFFICE_TO_UNIT: Record<OfficeId, string> = { austin: "austin-central", dallas: "dallas-north" };
export const officeIdToUnitId = (id: OfficeId) => OFFICE_TO_UNIT[id];

/** Existing "Viewing as" Role -> PRD-03 acting role and managed units. Melissa stays the signed-in person. */
export function actingAssignment(role: Role, actor: Actor): { role: PermissionRole; managedUnitIds: string[] } {
  if (role === "Broker") return { role: "office_admin", managedUnitIds: [actor.person.homeUnitId] };
  if (role === "Admin") return { role: "brokerage_admin", managedUnitIds: [getRoot(actor.org)?.id ?? ""] };
  return { role: "agent", managedUnitIds: [] };
}

export const applyViewingAs = (actor: Actor, role: Role): Actor => ({
  ...actor,
  assignment: { personId: actor.person.id, ...actingAssignment(role, actor) },
});
