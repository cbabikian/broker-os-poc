import type { Actor, Person } from "../types";
import { can } from "../permissions";
import { today } from "../dates";
import type { Task, TaskAssignment, TaskDepartment, TasksData } from "./types";
import { activeTask, assignmentOverdue, taskItem, type TaskRow } from "./selectors";

/** Department queue rules: claim, release, assign, reassign, unassign. Membership comes from department configuration only. */
export type QueueAction = { type: "claim" } | { type: "release" } | { type: "assign"; personId: string; note?: string } | { type: "unassign"; note?: string };
export interface QueueNotice { recipientId: string; type: string; title: string; body: string; link: string }
export interface QueueEffect { allowed: boolean; reason: string; data: TasksData; conflict?: boolean; notices: QueueNotice[]; historyAction?: string }

export const queueDepartment = (task: Task, data: TasksData) => data.departments.find(d => d.id === task.recipients.departmentId);
export const queueAssignment = (task: Task, data: TasksData) => task.recipients.departmentId ? data.assignments.find(a => a.taskId === task.id && a.departmentId === task.recipients.departmentId) : undefined;
export const queueOwnerId = (a: TaskAssignment | undefined) => a?.assigneeId ?? a?.claimedById ?? null;
export const isDepartmentManager = (department: TaskDepartment | undefined, actor: Actor) => Boolean(department?.managerIds.includes(actor.person.id));
export const isDepartmentMember = (department: TaskDepartment | undefined, actor: Actor) => Boolean(department?.memberIds.includes(actor.person.id));
export const assignableMembers = (department: TaskDepartment | undefined, people: Person[]) => (department?.memberIds ?? []).flatMap(id => people.filter(p => p.id === id));

export function queueAccess(task: Task, data: TasksData, actor: Actor, people: Person[], type: QueueAction["type"]) {
  const assignment = queueAssignment(task, data);
  if (!assignment) return { allowed: false, reason: "This isn't a department queue item." };
  if (!activeTask(task) || ["completed", "closed"].includes(assignment.state)) return { allowed: false, reason: "This task is no longer open." };
  const item = taskItem(task, data, people, actor);
  if (type === "claim") {
    const base = can(actor, "claim", item);
    if (!base.allowed) return base;
    if (queueOwnerId(assignment)) return { allowed: false, reason: queueOwnerId(assignment) === actor.person.id ? "You're already handling this task." : "Someone else is already handling this task." };
    return base;
  }
  if (type === "release") {
    if (assignment.claimedById !== actor.person.id) return { allowed: false, reason: "Only the person who claimed this task can release it." };
    if (assignment.respondedAt) return { allowed: false, reason: "You've already submitted a response, so this task can't be released." };
    return { allowed: true, reason: "You can release this task." };
  }
  const base = can(actor, "assign", item);
  if (!base.allowed) return base;
  if (type === "unassign" && !queueOwnerId(assignment)) return { allowed: false, reason: "This task is already unassigned." };
  return base;
}

const ownerName = (id: string | null, people: Person[]) => people.find(p => p.id === id)?.name ?? "Unknown person";
export function queueEffect(data: TasksData, taskId: string, actor: Actor, people: Person[], action: QueueAction): QueueEffect {
  const task = data.tasks.find(t => t.id === taskId);
  if (!task) return { allowed: false, reason: "This task doesn't exist.", data, notices: [] };
  const assignment = queueAssignment(task, data);
  const access = queueAccess(task, data, actor, people, action.type);
  if (!access.allowed || !assignment) {
    const conflict = action.type === "claim" && Boolean(queueOwnerId(assignment)) && queueOwnerId(assignment) !== actor.person.id;
    return { allowed: false, reason: conflict ? `${ownerName(queueOwnerId(assignment), people)} just claimed this task. The list has been refreshed.` : access.reason, data, conflict, notices: [] };
  }
  const department = queueDepartment(task, data), at = today().toISOString(), link = `/tasks/${task.id}`, previous = queueOwnerId(assignment);
  let next: TaskAssignment = assignment, historyAction = "", summary = "", note = "", notices: QueueNotice[] = [];
  const notice = (recipientId: string | null, type: string, title: string): void => { if (recipientId && recipientId !== actor.person.id) notices.push({ recipientId, type, title, body: task.title, link }); };
  if (action.type === "claim") {
    next = { ...assignment, claimedById: actor.person.id, assigneeId: null };
    historyAction = "claimed"; summary = "Claimed this task";
    const claimedBefore = data.history.some(h => h.taskId === task.id && h.action === "claimed" && h.actorId === actor.person.id);
    if (!claimedBefore) notice(task.createdById, "task_claimed", `${actor.person.name} is handling your task`);
  } else if (action.type === "release") {
    next = { ...assignment, claimedById: null, state: assignment.state === "in_progress" ? "new" : assignment.state };
    historyAction = "released"; summary = "Released this task to the queue";
  } else if (action.type === "assign") {
    if (!department?.memberIds.includes(action.personId)) return { allowed: false, reason: `Choose a member of ${department?.name ?? "this department"}.`, data, notices: [] };
    if (previous === action.personId) return { allowed: false, reason: `${ownerName(previous, people)} already owns this task.`, data, notices: [] };
    next = { ...assignment, assigneeId: action.personId, claimedById: null };
    historyAction = previous ? "reassigned" : "assigned";
    summary = previous ? `Reassigned from ${ownerName(previous, people)} to ${ownerName(action.personId, people)}` : `Assigned to ${ownerName(action.personId, people)}`;
    note = action.note?.trim().slice(0, 500) ?? "";
    notice(action.personId, "task_assigned", "A task was assigned to you");
    if (previous) notice(previous, "task_reassigned", "A task you owned was reassigned");
  } else {
    next = { ...assignment, assigneeId: null, claimedById: null };
    historyAction = "unassigned"; summary = `Returned to Unassigned from ${ownerName(previous, people)}`;
    note = action.note?.trim().slice(0, 500) ?? "";
  }
  const nextData: TasksData = {
    ...data,
    assignments: data.assignments.map(a => a.id === assignment.id ? next : a),
    tasks: data.tasks.map(t => t.id === task.id ? { ...t, updatedAt: at } : t),
    history: [...data.history, { id: crypto.randomUUID(), taskId: task.id, assignmentId: assignment.id, actorId: actor.person.id, action: historyAction, summary, at, ...(note ? { note } : {}), details: { previousOwnerId: previous, ownerId: queueOwnerId(next) } }],
  };
  return { allowed: true, reason: summary, data: nextData, notices, historyAction };
}

/** Sender-facing ownership wording. */
export function handledByText(task: Task, data: TasksData, people: Person[]) {
  const a = queueAssignment(task, data);
  if (!a) return null;
  const owner = queueOwnerId(a);
  return owner ? `Handled by ${ownerName(owner, people)}` : "Waiting for someone to claim it";
}

export const queueAgeDays = (task: Task, now = today()) => Math.max(0, Math.floor((now.getTime() - Date.parse(task.createdAt)) / 86400000));
export const queueAgeText = (task: Task, now = today()) => { const d = queueAgeDays(task, now); return d === 0 ? "In queue today" : `In queue ${d}d`; };

export type OwnerFilter = "unassigned" | "mine" | "others";
export function ownerMatches(row: TaskRow, filter: string | undefined, actor: Actor) {
  if (!filter) return true;
  const owners = row.assignments.map(queueOwnerId);
  if (filter === "unassigned") return owners.some(o => o === null);
  if (filter === "mine") return owners.includes(actor.person.id);
  if (filter === "others") return owners.some(o => o !== null && o !== actor.person.id);
  return owners.includes(filter.replace(/^member:/, ""));
}

export interface QueueMetrics { manager: boolean; open: number; unassigned: number; overdue: number; mine: number; averageAgeDays: number | null; perMember: { personId: string; count: number; manager: boolean }[]; recentlyCompleted: number }
export function queueMetrics(rows: TaskRow[], department: TaskDepartment, actor: Actor, now = today()): QueueMetrics {
  const open = rows.filter(r => activeTask(r.task));
  const manager = isDepartmentManager(department, actor);
  const recent = (date: string | null) => Boolean(date && new Date(date) <= now && now.getTime() - Date.parse(date) <= 7 * 86400000);
  const completed = rows.filter(r => r.assignments.some(a => recent(a.completedAt) && (manager || queueOwnerId(a) === actor.person.id)));
  return {
    manager,
    open: open.length,
    unassigned: open.filter(r => ownerMatches(r, "unassigned", actor)).length,
    overdue: open.filter(r => r.assignments.some(a => assignmentOverdue(r.task, a, now)) && (manager || ownerMatches(r, "mine", actor) || ownerMatches(r, "unassigned", actor))).length,
    mine: open.filter(r => ownerMatches(r, "mine", actor)).length,
    averageAgeDays: manager && open.length ? Math.round(open.reduce((s, r) => s + queueAgeDays(r.task, now), 0) / open.length * 10) / 10 : null,
    perMember: manager ? department.memberIds.map(personId => ({ personId, count: open.filter(r => r.assignments.some(a => queueOwnerId(a) === personId)).length, manager: department.managerIds.includes(personId) })) : [],
    recentlyCompleted: completed.length,
  };
}
