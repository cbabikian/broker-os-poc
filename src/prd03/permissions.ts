import type { Action, Actor, ItemKind, ScopedItem } from "./types";
import { getRoot, getUnit, isInAudience, isWithin, managesUnit } from "./orgScope";
import { isOwner } from "./ownership";
import { getContextScope, isAuthorizedContext, isVisibleInContext } from "./access";
import { isEligible } from "./eligibility";
import { ROLE_LABELS, roleAllows, roleAllowsOwn, TASK_SENDING, TASK_OVERSIGHT, POLL_MANAGER_RESULTS } from "./roleCapabilities";

export interface PermissionResult { allowed: boolean; reason: string }

/** Extra rules later PRDs can register; each may veto an otherwise-allowed result. */
export type ExtraRule = (user: Actor, action: Action, item: ScopedItem, result: PermissionResult) => PermissionResult;
export const extraRules: ExtraRule[] = [];

const READ_ACTIONS: Action[] = ["view", "respond"];

function ownerLabel(user: Actor, item: ScopedItem) {
  const root = getRoot(user.org);
  if (item.ownerUnitId === root?.id) return { name: root.name, isRoot: true };
  return { name: getUnit(user.org, item.ownerUnitId)?.name ?? "another unit", isRoot: false };
}

export function isVisible(user: Actor, item: ScopedItem) {
  return isInAudience(item.audience, user) || isOwner(item, user) || managesUnit(user, item.ownerUnitId);
}

function evaluate(user: Actor, action: Action, item: ScopedItem): PermissionResult {
  const role = user.assignment.role;
  const roleName = ROLE_LABELS[role] ?? role;
  const owner = ownerLabel(user, item);

  if (READ_ACTIONS.includes(action)) {
    if (!roleAllows(role, item.kind, action)) return { allowed: false, reason: `${roleName}s can't ${action} this.` };
    return isVisible(user, item)
      ? { allowed: true, reason: "Shared with you." }
      : { allowed: false, reason: "This isn't shared with your office or team." };
  }

  if (action === "create" && !item.personal) {
    if (!roleAllows(role, item.kind, action)) return { allowed: false, reason: `${roleName}s can't publish shared ${item.kind}s.` };
    if (managesUnit(user, item.ownerUnitId)) return { allowed: true, reason: `You manage ${owner.name}.` };
    return owner.isRoot
      ? { allowed: false, reason: "Only Brokerage Admins can publish at this level." }
      : { allowed: false, reason: `Only admins who manage ${owner.name} can publish at this level.` };
  }

  if (roleAllows(role, item.kind, action) && managesUnit(user, item.ownerUnitId))
    return { allowed: true, reason: `You manage ${owner.name}.` };

  if (item.personal && isOwner(item, user) && roleAllowsOwn(role, item.kind, action))
    return { allowed: true, reason: "This is your personal item." };

  if (isOwner(item, user))
    return { allowed: false, reason: `You created this, but ${roleName}s can't ${action} shared ${item.kind}s.` };
  if (item.personal) return { allowed: false, reason: "This is someone else's personal item." };
  return owner.isRoot
    ? { allowed: false, reason: `Owned by ${owner.name}. Only Brokerage Admins can change this ${item.kind}.` }
    : { allowed: false, reason: `Owned by ${owner.name}. Only admins who manage ${owner.name} can change this ${item.kind}.` };
}

export interface CanOptions { contextId?: string | undefined }

/** View/respond in a selected context: view follows the context; respond also needs eligibility. */
function evaluateInContext(user: Actor, action: Action, item: ScopedItem, contextId: string): PermissionResult {
  const roleName = ROLE_LABELS[user.assignment.role] ?? user.assignment.role;
  if (!roleAllows(user.assignment.role, item.kind, action)) return { allowed: false, reason: `${roleName}s can't ${action} this.` };
  if (!isVisibleInContext(item, user, contextId)) return { allowed: false, reason: "This isn't part of the office or team you're viewing." };
  if (action === "respond" && !item.personal && !isEligible(user, item)) return { allowed: false, reason: "You're not on the invite list." };
  return { allowed: true, reason: action === "respond" ? "You're on the invite list." : "Shared with the office or team you're viewing." };
}

/** Single composition point for all PRD-03 permission checks. Management actions never depend on the context. */
export function can(user: Actor, action: Action, item: ScopedItem, opts: CanOptions = {}): PermissionResult {
  const resourceAction = item.kind === "resource" && ["view", "reserve", "signup"].includes(action);
  const participation = action === "reserve" || action === "signup";
  const base = item.kind === "task" && item.taskAccess ? evaluateTask(user, action, item, opts)
    : resourceAction ? evaluateResource(user, action, item, opts)
    : participation ? evaluateParticipation(user, action, item, opts)
    : opts.contextId && READ_ACTIONS.includes(action)
    ? evaluateInContext(user, action, item, opts.contextId)
    : evaluate(user, action, item);
  return extraRules.reduce((res, rule) => rule(user, action, item, res), base);
}

function evaluateTask(user: Actor, action: Action, item: ScopedItem, opts: CanOptions = {}): PermissionResult {
  const access = item.taskAccess;
  if (!access) return { allowed: false, reason: "This task isn't available." };
  const id = user.person.id, sender = access.senderId === id;
  const recipient = access.recipientIds.includes(id), member = access.departmentMemberIds.includes(id);
  const manager = access.departmentManagerIds.includes(id) || managesUnit(user, item.ownerUnitId);
  const allow = (allowed: boolean, reason: string): PermissionResult => ({ allowed, reason });
  if (action === "oversee" || action === "results") {
    const configured = action === "results" ? POLL_MANAGER_RESULTS[user.assignment.role] : TASK_OVERSIGHT[user.assignment.role];
    if (!configured || !managesUnit(user, item.ownerUnitId)) return allow(false, "Only managers of this task's owning office or unit can view oversight.");
    if (opts.contextId) {
      const scope = getContextScope(user, opts.contextId);
      if (!isAuthorizedContext(user, opts.contextId) || ![opts.contextId, ...scope.rollUp].includes(item.ownerUnitId)) return allow(false, "This task is outside the managed units in your selected view.");
    }
    return allow(true, "You manage this task's owning unit. Oversight does not grant task actions.");
  }
  if (action === "view") return allow(sender || recipient || member || manager, sender ? "You sent this task." : recipient ? "Assigned to you." : member ? "Your department's queue." : manager ? "You manage the owning unit." : "This task isn't assigned or shared with you.");
  if (action === "respond") {
    const assigned = access.responderIds ? access.responderIds.includes(id) : recipient;
    return allow(assigned && !["completed", "closed", "recalled"].includes(access.status), ["completed", "closed", "recalled"].includes(access.status) ? "This task is no longer accepting responses." : !assigned ? member ? "Claim this task to respond" : "Only assigned people can respond." : "You can respond to this task.");
  }
  const senderManager = access.sendingDepartmentManagerIds?.includes(id) ?? false;
  if (action === "review" || action === "manage") return allow(sender || senderManager, sender || senderManager ? "You can manage this sent task." : "Only the sender or a manager of the sending department can manage this task.");
  if (action === "send") {
    const policy = TASK_SENDING[user.assignment.role];
    if (!policy) return allow(false, "Your role can't send tasks.");
    if (!access.sendTarget) return allow(true, "Choose recipients within your sending permissions.");
    if (access.sendTarget === "department") {
      const shared = isWithin(user.org, user.person.homeUnitId, item.ownerUnitId);
      const allowed = policy.departments === "all" || (policy.departments === "office" ? item.ownerUnitId === user.person.homeUnitId || shared : managesUnit(user, item.ownerUnitId) || shared);
      return allow(allowed, allowed ? "You can address this department." : "This department is outside your sending scope.");
    }
    if (access.sendTarget === "group" && !policy.groups) return allow(false, "Your role can't address groups.");
    const allowed = access.sendTarget === "person" && item.ownerPersonId === id || policy.individuals === "all" || (policy.individuals === "office" ? isWithin(user.org, item.ownerUnitId, user.person.homeUnitId) : managesUnit(user, item.ownerUnitId));
    return allow(allowed, allowed ? "Within your sending scope." : "You can't send tasks to this person: outside your authorized office or managed units.");
  }
  if (action === "claim") {
    const members = access.queueMemberIds;
    if (!members) return allow(false, "This isn't a department queue item.");
    return allow(members.includes(id), members.includes(id) ? "You can claim this task." : "Only department members can claim");
  }
  if (action === "assign") {
    const managers = access.queueManagerIds;
    if (!managers) return allow(false, "This isn't a department queue item.");
    return allow(managers.includes(id), managers.includes(id) ? "You manage this department queue." : "Only managers can assign");
  }
  return allow(false, "Task actions aren't available in this step.");
}

function evaluateParticipation(user: Actor, action: Action, item: ScopedItem, opts: CanOptions): PermissionResult {
  const visible = opts.contextId ? evaluateInContext(user, "view", item, opts.contextId) : evaluate(user, "view", item);
  if (!visible.allowed) return { allowed: false, reason: "Not available in this view." };
  if (!roleAllows(user.assignment.role, item.kind, action)) return { allowed: false, reason: `${ROLE_LABELS[user.assignment.role] ?? user.assignment.role}s can't ${action} this.` };
  if (!isEligible(user, item)) {
    const roles = (item.eligibility ?? item.audience)?.permissionRoles;
    return { allowed: false, reason: roles?.length ? `Reserved for ${roles.map((r) => `${ROLE_LABELS[r] ?? r}s`).join(" or ")}.` : "You're not eligible to reserve or sign up for this." };
  }
  if (item.personal && !isOwner(item, user)) return { allowed: false, reason: "This is someone else's personal item." };
  return { allowed: true, reason: "Available to you." };
}

function evaluateResource(user: Actor, action: Action, item: ScopedItem, opts: CanOptions): PermissionResult {
  if (opts.contextId && !isAuthorizedContext(user, opts.contextId)) return { allowed: false, reason: "Not available in this view." };
  const visible = opts.contextId ? evaluateInContext(user, "view", item, opts.contextId) : evaluate(user, "view", item);
  if (!visible.allowed) return { allowed: false, reason: "Not available in this view." };
  if (item.resourceState === "inactive") {
    if (!evaluate(user, "administer", item).allowed) return { allowed: false, reason: "Only resource managers can view inactive resources." };
    if (action !== "view") return { allowed: false, reason: "This resource is inactive." };
  }
  if (action === "view") return visible;
  if (action === "reserve" && item.reservationType === "shift") return { allowed: false, reason: "This resource uses shift sign-up." };
  if (action === "signup" && item.reservationType === "open") return { allowed: false, reason: "This resource uses open reservations." };
  return evaluateParticipation(user, action, item, opts);
}

export const canView = (u: Actor, i: ScopedItem, opts?: CanOptions) => can(u, "view", i, opts);
export const canEdit = (u: Actor, i: ScopedItem) => can(u, "edit", i);
/** Occurrence-aware checks add the "not ended" rule: past dates are read-only. */
export const hasEnded = (occ: { endAt: string }, now: Date) => new Date(occ.endAt) <= now;
const notEnded = (r: PermissionResult, occ: { endAt: string } | undefined, now: Date | undefined, verb: string): PermissionResult =>
  r.allowed && occ && now && hasEnded(occ, now) ? { allowed: false, reason: `This date has already passed, so it can't be ${verb}.` } : r;
export const canCancel = (u: Actor, i: ScopedItem, occ?: { endAt: string }, now?: Date) => notEnded(can(u, "cancel", i), occ, now, "cancelled");
export const canReschedule = (u: Actor, i: ScopedItem, occ?: { endAt: string }, now?: Date) => notEnded(can(u, "edit", i), occ, now, "changed");
/** Plain note for people who can see an item but not change it. */
export function ownershipLockNote(u: Actor, i: ScopedItem) {
  const root = getRoot(u.org);
  const name = getUnit(u.org, i.ownerUnitId)?.name ?? "another office";
  return i.ownerUnitId === root?.id
    ? `Owned by ${name}. Contact a Brokerage Admin to change this ${i.kind}.`
    : `Owned by ${name}. Contact an admin who manages ${name} to change this ${i.kind}.`;
}
export const canDelete = (u: Actor, i: ScopedItem) => can(u, "delete", i);
export const canAdminister = (u: Actor, i: ScopedItem) => can(u, "administer", i);
export const canRespond = (u: Actor, i: ScopedItem) => can(u, "respond", i);
export const canCreate = (u: Actor, kind: ItemKind, targetUnitId: string, opts: { personal?: boolean } = {}) =>
  can(u, "create", { kind, ownerUnitId: targetUnitId, ownerPersonId: u.person.id, personal: opts.personal });
/** Role-level capability (ignores scope). Used for "can this role ever administer events" display decisions. */
export const roleCan = (u: Actor, action: Action, kind: ItemKind) => roleAllows(u.assignment.role, kind, action);
