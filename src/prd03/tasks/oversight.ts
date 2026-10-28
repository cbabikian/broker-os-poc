import type { Actor, Person } from "../types";
import { can } from "../permissions";
import type { TasksData, Task } from "./types";
import { activeTask, assignmentOverdue, taskItem, type TaskRow, type TaskSearch } from "./selectors";

export const OVERSIGHT_BANNER = "You're viewing this as a manager. Actions belong to the sender and assignees.";
export const oversightAccess = (actor: Actor) => actor.org.units.some(unit => can(actor, "oversee", { kind: "task", ownerUnitId: unit.id, taskAccess: { senderId: "", recipientIds: [], departmentMemberIds: [], departmentManagerIds: [], status: "open" } }).allowed);
export const mayOverseeTask = (task: Task, data: TasksData, people: Person[], actor: Actor, contextId?: string) => can(actor, "oversee", taskItem(task, data, people, actor), { contextId });
export const oversightMode = (view: string, search: TaskSearch) => view === "sent" && search.scope === "oversight" || view === "department" && search.department === "all-view";
export function oversightRows(data: TasksData, actor: Actor, people: Person[], contextId: string, search: TaskSearch = {}): TaskRow[] {
  return data.tasks.filter(task => (search.view !== "department" || Boolean(task.recipients.departmentId || task.sentAs.type === "department")) && mayOverseeTask(task, data, people, actor, contextId).allowed && (!search.unit || task.ownerUnitId === search.unit) && (!search.oversightDepartment || task.recipients.departmentId === search.oversightDepartment || task.sentAs.type === "department" && task.sentAs.departmentId === search.oversightDepartment)).map(task => ({ task, assignments: data.assignments.filter(a => a.taskId === task.id), mayReview: true }));
}
export function oversightSummary(rows: TaskRow[], data: TasksData) {
  const open = rows.filter(r => activeTask(r.task));
  const overdue = open.filter(r => r.assignments.some(a => assignmentOverdue(r.task, a)));
  const assignments = rows.flatMap(r => r.assignments);
  return {
    open: open.length, overdue: overdue.length,
    response: open.filter(r => r.assignments.some(a => ["new", "in_progress", "changes_requested"].includes(a.state))).length,
    review: open.filter(r => r.assignments.some(a => a.state === "responded" && a.reviewState === "pending")).length,
    completion: assignments.length ? Math.round(assignments.filter(a => a.state === "completed").length / assignments.length * 100) : 0,
    departments: data.departments.map(d => ({ id: d.id, name: d.name, count: overdue.filter(r => r.task.recipients.departmentId === d.id || r.task.sentAs.type === "department" && r.task.sentAs.departmentId === d.id).length })).filter(d => d.count),
    units: [...new Set(overdue.map(r => r.task.ownerUnitId))].map(id => ({ id, count: overdue.filter(r => r.task.ownerUnitId === id).length })),
  };
}