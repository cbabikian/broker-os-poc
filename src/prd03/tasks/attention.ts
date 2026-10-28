import { can } from "../permissions";
import { buildActor } from "../seed";
import { addDays, startOfDay, startOfWeek, today } from "../dates";
import type { Person, Prd03Data } from "../types";
import type { Task, TaskAssignment, TasksData } from "./types";
import { activeTask, assignmentOverdue, taskItem, visibleDepartments } from "./selectors";
import { seedTasks } from "./seed";

export type TaskDirectory = Pick<Prd03Data, "people" | "org" | "roleAssignments">;
export type AttentionReason = "overdue" | "changes" | "review" | "poll" | "new" | "today" | "queue";
export interface TaskAttentionItem {
  id: string; taskId: string; taskIds: string[]; title: string; reason: AttentionReason;
  reasonLabel: string; dueText: string; dueAt: string | null; origin: string; href: string;
}
export const ATTENTION_SEARCH = { summary: "attention" as const, status: "all" as const };
export const assignmentDue = (task: Task, assignment: TaskAssignment) => assignment.dueAt === undefined ? task.dueAt : assignment.dueAt;
export function myOpenTaskRecords(person: Person, directory: TaskDirectory, data: TasksData, now = today(), includePendingReview = false) {
  const actor = buildActor(directory, person.id);
  return data.tasks.flatMap(task => {
    if (!activeTask(task, now) || !can(actor, "view", taskItem(task, data, directory.people, actor)).allowed) return [];
    const assignment = data.assignments.find(a => a.taskId === task.id && (a.assigneeId === person.id || a.claimedById === person.id) && !["completed", "closed"].includes(a.state) && (includePendingReview || a.state !== "responded"));
    return assignment ? [{ task, assignment, dueAt: assignmentDue(task, assignment) }] : [];
  });
}
export const taskOrigin = (task: Task, directory: TaskDirectory, data: TasksData) => task.sentAs.type === "department"
  ? data.departments.find(d => task.sentAs.type === "department" && d.id === task.sentAs.departmentId)?.name ?? "Department"
  : directory.people.find(p => p.id === task.createdById)?.name ?? "Foundation";
const ranks: Record<AttentionReason, number> = { overdue: 0, changes: 1, review: 2, poll: 3, new: 4, today: 5, queue: 6 };
/** One read-only, identity-based attention feed shared by Home, summary filters and Aspen. */
export function actionableTasks(person: Person, directory: TaskDirectory, data: TasksData, now = today()): TaskAttentionItem[] {
  const actor = buildActor(directory, person.id), result = new Map<string, TaskAttentionItem>();
  const add = (task: Task, reason: AttentionReason, label: string, dueAt = task.dueAt) => {
    const current = result.get(task.id);
    if (current && ranks[current.reason] <= ranks[reason]) return;
    result.set(task.id, { id: task.id, taskId: task.id, taskIds: [task.id], title: task.title, reason, reasonLabel: label, dueAt,
      dueText: dueAt ? `${task.kind === "poll" ? "Closes" : "Due"} ${new Date(dueAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "When available",
      origin: taskOrigin(task, directory, data), href: `/tasks/${task.id}` });
  };
  for (const { task, assignment, dueAt } of myOpenTaskRecords(person, directory, data, now)) {
    if (assignmentOverdue(task, assignment, now)) add(task, "overdue", "Overdue", dueAt);
    if (assignment.state === "changes_requested") add(task, "changes", "Changes requested", dueAt);
    const days = dueAt ? Math.round((startOfDay(new Date(dueAt)).getTime() - startOfDay(now).getTime()) / 86400000) : Infinity;
    if (task.kind === "poll" && assignment.response === null && days <= 3) add(task, "poll", days === 0 ? "Poll closes today" : `Poll closes in ${days} ${days === 1 ? "day" : "days"}`, dueAt);
    if (assignment.state === "new" && !assignment.lastViewedAt) add(task, "new", "New", dueAt);
    if (days === 0) add(task, "today", "Due today", dueAt);
  }
  for (const task of data.tasks) {
    if (activeTask(task, now) && can(actor, "review", taskItem(task, data, directory.people, actor)).allowed && data.assignments.some(a => a.taskId === task.id && a.state === "responded" && a.reviewState === "pending")) add(task, "review", "Needs your review");
  }
  for (const department of visibleDepartments(data, actor)) {
    const queue = data.tasks.filter(t => activeTask(t, now) && t.recipients.departmentId === department.id && data.assignments.some(a => a.taskId === t.id && !a.assigneeId && !a.claimedById && !["completed", "closed"].includes(a.state)));
    const first = queue.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))[0];
    if (!first) continue;
    result.set(`queue:${department.id}`, { id: `queue:${department.id}`, taskId: first.id, taskIds: queue.map(t => t.id), title: `${queue.length} unassigned in ${department.name}`, reason: "queue", reasonLabel: `Unassigned in ${department.name}`, dueAt: null, dueText: "Unassigned", origin: department.name, href: `/tasks/${first.id}` });
  }
  return [...result.values()].sort((a, b) => ranks[a.reason] - ranks[b.reason] || (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity) || a.id.localeCompare(b.id));
}
export function homeTaskSections(person: Person, directory: TaskDirectory, data: TasksData | null | undefined, empty = false, now = today()) {
  const safe = data ?? seedTasks(), attention = empty ? [] : actionableTasks(person, directory, safe, now);
  const dueToday = empty ? [] : myOpenTaskRecords(person, directory, safe, now).filter(r => r.dueAt && startOfDay(new Date(r.dueAt)).getTime() === startOfDay(now).getTime());
  return { attention: attention.slice(0, 5), attentionCount: attention.length, dueToday, search: ATTENTION_SEARCH };
}
export function taskWeekFacts(person: Person, directory: TaskDirectory, data: TasksData, now = today()) {
  const start = startOfWeek(now), end = addDays(start, 7), records = myOpenTaskRecords(person, directory, data, now);
  return { due: records.filter(r => r.task.kind !== "poll" && r.dueAt && new Date(r.dueAt) >= start && new Date(r.dueAt) < end && new Date(r.dueAt) >= now).length,
    overdue: records.filter(r => assignmentOverdue(r.task, r.assignment, now)).length,
    changes: records.filter(r => r.assignment.state === "changes_requested").length,
    polls: records.filter(r => r.task.kind === "poll" && r.assignment.response === null && r.dueAt && new Date(r.dueAt) >= start && new Date(r.dueAt) < end).length,
    reviews: actionableTasks(person, directory, data, now).filter(r => r.reason === "review").length };
}
export function taskWeekParagraph(person: Person, directory: TaskDirectory, data: TasksData, now = today()) {
  const n = taskWeekFacts(person, directory, data, now);
  return `Tasks: ${n.due} due this week, ${n.overdue} overdue, ${n.changes} with changes requested, ${n.polls} polls closing this week, and ${n.reviews} reviews waiting. Aspen never creates, completes or changes tasks.`;
}