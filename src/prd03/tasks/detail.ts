import type { Actor, Person } from "../types";
import { can } from "../permissions";
import type { Task, TaskAssignment, TasksData } from "./types";
import { taskItem, taskPageSearch, type TaskSearch } from "./selectors";

export const COMMENT_LIMIT = 2000;
export const ownedAssignment = (a: TaskAssignment, actor: Actor) => a.assigneeId === actor.person.id || a.claimedById === actor.person.id;
export const myTaskAssignment = (task: Task, data: TasksData, actor: Actor) => data.assignments.find(a => a.taskId === task.id && ownedAssignment(a, actor));
export function responseAccess(task: Task, data: TasksData, actor: Actor, people: Person[]) {
  const base = can(actor, "respond", taskItem(task, data, people, actor));
  if (!base.allowed) return base;
  const assignment = myTaskAssignment(task, data, actor);
  if (!assignment) return { allowed: false, reason: task.recipients.departmentId ? "Claim this task to respond" : "This task isn't assigned to you." };
  if (assignment.state === "completed") return { allowed: false, reason: "Your assignment is completed." };
  return { allowed: true, reason: "You can respond to this task." };
}
export function validateResponse(task: Task, response: unknown): string | null {
  if (task.responseFormat === "completion") return response === true ? null : "Mark this task complete.";
  if (task.responseFormat === "yes_no") return typeof response === "boolean" ? null : "Choose Yes or No.";
  if (task.responseFormat === "multiple_choice") return typeof response === "string" && task.options?.includes(response) ? null : "Choose one of the available options.";
  const limit = task.responseFormat === "short_text" ? 200 : 2000;
  if (typeof response !== "string" || !response.trim()) return "Enter a response.";
  return response.length > limit ? `Keep your response to ${limit} characters or fewer.` : null;
}
export function assignmentStatus(task: Task, assignments: TaskAssignment[]): Task["status"] {
  if (["closed", "recalled"].includes(task.status)) return task.status;
  if (!assignments.length) return task.status;
  if (assignments.some(a => a.reviewState === "pending")) return "needs_review";
  if (assignments.every(a => a.state === "completed")) return "completed";
  return "awaiting_response";
}
export function threadAssignments(task: Task, data: TasksData, actor: Actor) {
  const queue = data.departments.find(d => d.id === task.recipients.departmentId);
  const team = Boolean(queue && (queue.memberIds.includes(actor.person.id) || queue.managerIds.includes(actor.person.id)));
  return data.assignments.filter(a => a.taskId === task.id && (can(actor,"review",taskItem(task,data,[],actor)).allowed || ownedAssignment(a, actor) || team && a.departmentId === queue?.id));
}
export function threadComments(task: Task, data: TasksData, actor: Actor, assignmentId: string) {
  return threadAssignments(task, data, actor).some(a => a.id === assignmentId) ? data.comments.filter(c => c.taskId === task.id && c.assignmentId === assignmentId) : [];
}
export const privateHistory = (task: Task, data: TasksData, actor: Actor) => data.history.filter(h => h.taskId === task.id && (!h.assignmentId || threadAssignments(task, data, actor).some(a => a.id === h.assignmentId)));
export const answerText = (answer: TaskAssignment["response"]) => answer === true ? "Yes" : answer === false ? "No" : Array.isArray(answer) ? answer.join(", ") : answer ?? "";
export function taskReturn(raw: unknown): { path: "/tasks" | "/tasks/sent" | "/tasks/department" | "/tasks/transact"; search: TaskSearch & { record?: string | undefined; returnTo?: string | undefined } } {
  if (typeof raw === "string") {
    const url = new URL(raw, "https://foundation.invalid");
    if (url.origin === "https://foundation.invalid" && url.pathname === "/tasks/transact") return { path: "/tasks/transact" as const, search: { record: url.searchParams.get("record") ?? undefined, task: url.searchParams.get("task") ?? undefined, returnTo: url.searchParams.get("returnTo") ?? undefined } };
  }
  if (typeof raw !== "string") return { path: "/tasks" as const, search: {} };
  const url = new URL(raw, "https://foundation.invalid");
  const path = url.pathname === "/tasks/sent" ? "/tasks/sent" : url.pathname === "/tasks/department" ? "/tasks/department" : "/tasks";
  const { task: _t, ...search } = taskPageSearch(Object.fromEntries(url.searchParams));
  return { path, search };
}
export const serializeTaskReturn = (path: string, search: Record<string, unknown>) => `${path}?${new URLSearchParams(Object.entries(search).filter(([k,v]) => k !== "task" && v !== undefined).map(([k,v]) => [k,String(v)]))}`;