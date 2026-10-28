import type { Actor, Person } from "../types";
import { can } from "../permissions";
import { today } from "../dates";
import { addNotification, logAudit, markTaskNotificationsRead } from "../store";
import { getTasksData, updateTasks } from "./store";
import { taskItem } from "./selectors";
import { assignmentStatus, COMMENT_LIMIT, myTaskAssignment, responseAccess, threadAssignments, validateResponse } from "./detail";
import type { Task, TaskAssignment, TasksData } from "./types";
import { createTaskEffect, type TaskDraft } from "./create";
import { queueEffect, type QueueAction } from "./queue";
import { senderEffect, senderAccess, type SenderAction } from "./manage";

export function manageSentTask(taskId:string,actor:Actor,people:Person[],action:SenderAction){
  const effect=senderEffect(getTasksData(),taskId,actor,people,action);
  if(effect.allowed){
    updateTasks(()=>effect.data);
    const task=effect.data.tasks.find(t=>t.id===taskId);
    if(task){
      const titles={approve:"Task response approved",changes:"Task changes requested",remind:"Task reminder",due:"Task due date changed",close:"Task closed",recall:"Task recalled"};
      for(const recipientId of effect.recipientIds)addNotification({recipientId,type:`task_${action.type}`,title:titles[action.type],body:`${task.title}${action.note?.trim()?` · ${action.note.trim().slice(0,160)}`:""}`,link:`/tasks/${taskId}`}, effect.data.history.at(-1)?.id);
      logAudit({entityType:"task",entityId:taskId,action:action.type,actorId:actor.person.id,summary:effect.reason,details:{note:action.note??"",recipientIds:effect.recipientIds,...effect.data.history.at(-1)?.details}});
    }
  }
  return {allowed:effect.allowed,reason:effect.reason,changedCount:effect.changedCount};
}

export function sendTask(draft: TaskDraft, actor: Actor, people: Person[]) {
  const effect = createTaskEffect(getTasksData(), draft, actor, people);
  if (effect.allowed && effect.task) {
    updateTasks(() => effect.data);
    const about = effect.task.relatedRecord ? ` about ${effect.task.relatedRecord.label}` : "";
    for (const recipientId of effect.notificationIds) addNotification(effect.task.recipients.departmentId ? { recipientId, type: "task_queue_new", title: `New in ${draftDepartmentName(effect.data, effect.task.recipients.departmentId)} queue`, body: `${effect.task.title}${about}`, link: `/tasks/${effect.task.id}` } : { recipientId, type: "task_sent", title: `New task: ${effect.task.title}`, body: `${actor.person.name} sent you a task${about}.`, link: `/tasks/${effect.task.id}` }, `sent:${effect.task.id}`);
    logAudit({ entityType: "task", entityId: effect.task.id, action: "sent", actorId: actor.person.id, summary: effect.data.history.find(h => h.taskId === effect.task?.id && h.action === "sent")?.summary ?? "Task sent", details: { recipientIds: effect.notificationIds, sentAs: effect.task.sentAs, ...(effect.task.relatedRecord ? { transactionId: effect.task.relatedRecord.id } : {}) } });
  }
  return { allowed: effect.allowed, reason: effect.reason, task: effect.task };
}

const draftDepartmentName = (data: TasksData, id: string) => data.departments.find(d => d.id === id)?.name ?? "department";
export function runQueueAction(taskId: string, actor: Actor, people: Person[], action: QueueAction) {
  const effect = queueEffect(getTasksData(), taskId, actor, people, action);
  if (effect.allowed) {
    updateTasks(() => effect.data);
    for (const n of effect.notices) addNotification(n, effect.data.history.at(-1)?.id);
    logAudit({ entityType: "task", entityId: taskId, action: effect.historyAction ?? action.type, actorId: actor.person.id, summary: effect.reason, details: { ...effect.data.history.at(-1)?.details } });
  }
  return { allowed: effect.allowed, reason: effect.reason, conflict: effect.conflict ?? false };
}
const uid = () => crypto.randomUUID();
type Result = { allowed: boolean; reason: string };
function record(data: TasksData, task: Task, actor: Actor, assignmentId: string | null, action: string, summary: string): TasksData {
  return { ...data, history: [...data.history, { id: uid(), taskId: task.id, assignmentId, actorId: actor.person.id, action, summary, at: today().toISOString() }] };
}
export function markTaskViewed(taskId: string, actor: Actor, people: Person[]): Result {
  const data = getTasksData(), task = data.tasks.find(t => t.id === taskId);
  if (!task || !can(actor, "view", taskItem(task, data, people, actor)).allowed) return { allowed: false, reason: "This task isn't assigned or shared with you." };
  markTaskNotificationsRead(taskId, actor.person.id);
  const assignment = myTaskAssignment(task, data, actor);
  if (!assignment || assignment.lastViewedAt) return { allowed: true, reason: "Viewed." };
  updateTasks(d => record({ ...d, assignments: d.assignments.map(a => a.id === assignment.id ? { ...a, lastViewedAt: today().toISOString() } : a) }, task, actor, assignment.id, "viewed", "Viewed for the first time"));
  return { allowed: true, reason: "Viewed." };
}
export function responseEffect(data: TasksData, taskId: string, actor: Actor, people: Person[], response: unknown): { result: Result; data: TasksData; action?: string } {
  const task = data.tasks.find(t => t.id === taskId);
  if (!task) return { result: { allowed: false, reason: "This task doesn't exist." }, data };
  const access = responseAccess(task, data, actor, people), error = validateResponse(task, response);
  const assignment = myTaskAssignment(task, data, actor);
  if (!access.allowed || error || !assignment) return { result: { allowed: false, reason: !access.allowed ? access.reason : error ?? "This task isn't assigned to you." }, data };
  const answer = typeof response === "string" ? response.trim() : response as boolean;
  if (assignment.response === answer && assignment.state !== "changes_requested") return { result: { allowed: true, reason: "Response already saved." }, data };
  const at = today().toISOString(), action = assignment.respondedAt ? "response_changed" : task.requiresReview ? "responded" : "completed";
  const nextAssignment: TaskAssignment = { ...assignment, response: answer, respondedAt: at, lastViewedAt: at, state: task.requiresReview ? "responded" : "completed", reviewState: task.requiresReview ? "pending" : "not_required", completedAt: task.requiresReview ? null : at };
  const assignments = data.assignments.map(a => a.id === assignment.id ? nextAssignment : a);
  const updated = { ...task, status: assignmentStatus(task, assignments.filter(a => a.taskId === task.id)), updatedAt: at };
  return { result: { allowed: true, reason: task.requiresReview ? "Waiting for the sender to review" : "Your assignment is completed." }, action, data: record({ ...data, assignments, tasks: data.tasks.map(t => t.id === task.id ? updated : t) }, updated, actor, assignment.id, action, action === "response_changed" ? "Changed their response" : task.requiresReview ? "Submitted a response for review" : "Completed their assignment") };
}
function notify(task: Task, actor: Actor, recipientId: string, action: string) {
  if (recipientId !== actor.person.id && recipientId !== "system") addNotification({ recipientId, type: `task_${action}`, title: action === "comment_added" ? "New task comment" : "Task response updated", body: `${actor.person.name}: ${task.title}`, link: `/tasks/${task.id}` }, getTasksData().history.at(-1)?.id);
  logAudit({ entityType: "task", entityId: task.id, action, actorId: actor.person.id, summary: `${actor.person.name} ${action.replaceAll("_", " ")}` });
}
export function submitTaskResponse(taskId: string, actor: Actor, people: Person[], response: unknown): Result {
  const current = getTasksData(), effect = responseEffect(current, taskId, actor, people, response);
  if (effect.result.allowed && effect.action) { updateTasks(() => effect.data); const task = effect.data.tasks.find(t => t.id === taskId); if (task) notify(task, actor, task.createdById, effect.action); }
  return effect.result;
}
export function reopenPersonal(taskId: string, actor: Actor, people: Person[]): Result {
  const data = getTasksData(), task = data.tasks.find(t => t.id === taskId);
  if (!task || task.kind !== "personal" || task.createdById !== actor.person.id || task.status !== "completed" || !can(actor, "manage", taskItem(task, data, people, actor)).allowed) return { allowed: false, reason: "Only your completed personal tasks can be reopened." };
  const a = myTaskAssignment(task, data, actor);
  if (!a) return { allowed: false, reason: "This task isn't assigned to you." };
  updateTasks(d => record({ ...d, tasks: d.tasks.map(t => t.id === taskId ? { ...t, status: "awaiting_response", updatedAt: today().toISOString() } : t), assignments: d.assignments.map(x => x.id === a.id ? { ...x, state: "in_progress", reviewState: "not_required", response: null, respondedAt: null, completedAt: null } : x) }, task, actor, a.id, "reopened", "Reopened their personal task"));
  notify(task, actor, actor.person.id, "reopened"); return { allowed: true, reason: "Task reopened." };
}
export function commentEffect(data: TasksData, taskId: string, assignmentId: string, actor: Actor, people: Person[], body: string) {
  const task = data.tasks.find(t => t.id === taskId), thread = task ? threadAssignments(task, data, actor).find(a => a.id === assignmentId) : undefined;
  if (!task || !thread || !can(actor, "view", taskItem(task, data, people, actor)).allowed) return { result: { allowed: false, reason: "This comment thread isn't shared with you." }, data };
  if (["completed", "closed", "recalled"].includes(task.status)) return { result: { allowed: false, reason: "This task is read-only." }, data };
  if (!body.trim() || body.length > COMMENT_LIMIT) return { result: { allowed: false, reason: !body.trim() ? "Enter a comment." : `Keep your comment to ${COMMENT_LIMIT} characters or fewer.` }, data };
  const next = record({ ...data, comments: [...data.comments, { id: uid(), taskId, assignmentId, authorId: actor.person.id, body: body.trim(), createdAt: today().toISOString() }], tasks: data.tasks.map(t => t.id === taskId ? { ...t, updatedAt: today().toISOString() } : t) }, task, actor, assignmentId, "comment_added", "Added a comment");
  return { result: { allowed: true, reason: "Comment added." }, data: next, recipientId: senderAccess(task,data,actor,people).allowed ? thread.assigneeId ?? thread.claimedById : task.createdById };
}
export function addTaskComment(taskId: string, assignmentId: string, actor: Actor, people: Person[], body: string): Result {
  const effect = commentEffect(getTasksData(), taskId, assignmentId, actor, people, body);
  if (effect.result.allowed) { updateTasks(() => effect.data); const task = effect.data.tasks.find(t => t.id === taskId); if (task) notify(task, actor, effect.recipientId ?? actor.person.id, "comment_added"); }
  return effect.result;
}