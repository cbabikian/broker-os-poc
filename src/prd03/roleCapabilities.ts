import type { Action, ItemKind, PermissionRole } from "./types";

/**
 * Data-driven capability matrix. `scoped` = actions allowed on items owned inside the user's
 * management scope (view/respond also apply to anything visible). `own` = actions allowed on
 * personal items the user owns. Add kinds, actions or roles by adding entries only.
 */
export interface Capability { scoped: Action[]; own: Action[] }

const ALL: Action[] = ["view", "create", "edit", "cancel", "delete", "administer", "respond", "reserve", "signup", "configure", "assign", "approve"];
const AGENT_SCOPED: Action[] = ["view", "respond", "reserve", "signup"];
const PERSONAL_OWN: Action[] = ["create", "edit", "cancel", "delete"];

export const ROLE_LABELS: Record<string, string> = {
  agent: "Agent",
  office_admin: "Office Admin",
  brokerage_admin: "Brokerage Admin",
};

export const CAPABILITIES: Record<string, Record<string, Capability>> = {
  agent: {
    event: { scoped: AGENT_SCOPED, own: PERSONAL_OWN },
    task: { scoped: AGENT_SCOPED, own: PERSONAL_OWN },
    resource: { scoped: AGENT_SCOPED, own: [] },
    reservation: { scoped: AGENT_SCOPED, own: [] },
    shift: { scoped: AGENT_SCOPED, own: [] },
    poll: { scoped: AGENT_SCOPED, own: [] },
  },
  office_admin: Object.fromEntries(
    ["event", "task", "resource", "reservation", "shift", "poll"].map((k) => [k, { scoped: ALL, own: PERSONAL_OWN }]),
  ),
  brokerage_admin: Object.fromEntries(
    ["event", "task", "resource", "reservation", "shift", "poll"].map((k) => [k, { scoped: ALL, own: PERSONAL_OWN }]),
  ),
};

export const getCapability = (role: PermissionRole, kind: ItemKind): Capability =>
  CAPABILITIES[role]?.[kind] ?? { scoped: [], own: [] };

export const roleAllows = (role: PermissionRole, kind: ItemKind, action: Action) =>
  getCapability(role, kind).scoped.includes(action);

export const roleAllowsOwn = (role: PermissionRole, kind: ItemKind, action: Action) =>
  getCapability(role, kind).own.includes(action);

/** Addressing policy is role configuration, separate from organizational viewing context. */
export const TASK_SENDING: Record<string, { individuals: "all" | "managed" | "office"; officeStaff: boolean; groups: boolean; departments: "all" | "office" | "managed" }> = {
  agent: { individuals: "office", officeStaff: true, groups: true, departments: "office" },
  office_admin: { individuals: "managed", officeStaff: true, groups: true, departments: "managed" },
  brokerage_admin: { individuals: "all", officeStaff: true, groups: true, departments: "all" },
};

/** Poll creation is role configuration; Agents answer polls but do not create them. */
export const POLL_CREATORS: Record<string, boolean> = { agent: false, office_admin: true, brokerage_admin: true };

export const TASK_OVERSIGHT: Record<string, boolean> = { agent: false, office_admin: true, brokerage_admin: true };
export const POLL_MANAGER_RESULTS: Record<string, boolean> = { agent: false, office_admin: true, brokerage_admin: true };
