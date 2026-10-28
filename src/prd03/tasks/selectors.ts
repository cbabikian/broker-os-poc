import { actionableTasks } from "./attention";
import type { Actor, Person, ScopedItem } from "../types";
import { can } from "../permissions";
import { isInAudience, managesUnit } from "../orgScope";
import { sendTargetItem } from "./sendingAccess";
import { addDays, startOfDay, startOfWeek, today } from "../dates";
import type { Task, TaskAssignment, TasksData, TaskDepartment } from "./types";

export function taskItem(task: Task, data: TasksData, people: Person[], actor: Actor): ScopedItem {
  const departmentIds = new Set([task.recipients.departmentId, ...data.assignments.filter(a => a.taskId === task.id).map(a => a.departmentId)].filter(Boolean));
  const departments = data.departments.filter(d => departmentIds.has(d.id) || task.sentAs.type === "department" && task.sentAs.departmentId === d.id);
  const recipientIds = new Set([...task.recipients.people ?? [], ...data.assignments.filter(a => a.taskId === task.id).flatMap(a => [a.assigneeId, a.claimedById].filter((v): v is string => Boolean(v))), ...data.groups.filter(g => task.recipients.groups?.includes(g.id)).flatMap(g => g.memberIds)]);
  if (task.recipients.audience && isInAudience(task.recipients.audience, actor)) recipientIds.add(actor.person.id);
  return { id: task.id, kind: "task", ownerUnitId: task.ownerUnitId, ownerPersonId: task.createdById, taskAccess: { senderId: task.createdById, recipientIds: [...recipientIds].filter(id => people.some(p => p.id === id)), responderIds: data.assignments.filter(a => a.taskId === task.id && !["completed","closed"].includes(a.state)).flatMap(a => [a.assigneeId, a.claimedById].filter((id): id is string => Boolean(id))), departmentMemberIds: departments.flatMap(d => d.memberIds), departmentManagerIds: departments.flatMap(d => d.managerIds), sendingDepartmentManagerIds: data.departments.filter(d=>task.sentAs.type==="department"&&task.sentAs.departmentId===d.id).flatMap(d=>d.managerIds), ...(task.recipients.departmentId ? { queueMemberIds: data.departments.find(d => d.id === task.recipients.departmentId)?.memberIds ?? [], queueManagerIds: data.departments.find(d => d.id === task.recipients.departmentId)?.managerIds ?? [] } : {}), status: task.status } };
}
export const departmentAccess = (department: TaskDepartment, actor: Actor) => can(actor, "view", { kind: "task", ownerUnitId: department.ownerUnitId, taskAccess: { senderId: "", recipientIds: [], departmentMemberIds: department.memberIds, departmentManagerIds: department.managerIds, status: "open" } }).allowed;
export const visibleDepartments = (data: TasksData, actor: Actor) => data.departments.filter(d => departmentAccess(d, actor));
export function resolveTaskAddresses(actor: Actor, people: Person[], data: TasksData) {
  const recipients = people.filter(p => can(actor, "send", sendTargetItem(actor, "person", p.homeUnitId, p.id)).allowed);
  return { people: recipients, staff: recipients.filter(p => p.homeUnitId === actor.person.homeUnitId && p.jobRole !== "agent"), groups: data.groups.filter(g => g.memberIds.every(id => recipients.some(p => p.id === id)) && can(actor, "send", sendTargetItem(actor, "group", actor.person.homeUnitId)).allowed), departments: data.departments.filter(d => can(actor, "send", sendTargetItem(actor, "department", d.ownerUnitId)).allowed), units: actor.org.units.filter(u => can(actor, "send", sendTargetItem(actor, "unit", u.id)).allowed), reason: "Recipients follow your sending permissions, not your viewing context." };
}
export type TaskView = "my" | "department" | "sent";
export const SUMMARY_LABELS = { attention: "Needs attention", active: "Active", new: "New", overdue: "Overdue", response: "Awaiting my response", review: "Awaiting my review", updated: "Recently updated", today: "Due today", week: "Due this week", month: "Due next 30 days", undated: "Without due date", responded: "Recently responded", completed: "Recently completed" };
export type SummaryKey = keyof typeof SUMMARY_LABELS;
export interface TaskSearch { scope?: "oversight" | undefined; unit?: string | undefined; oversightDepartment?: string | undefined; view?: TaskView | undefined; department?: string | undefined; sent?: "department" | undefined; queue?: "sent" | undefined; status?: "active" | "all" | "completed" | "closed" | "needs_review" | undefined; kind?: Task["kind"] | undefined; source?: Task["sourceType"] | undefined; transaction?: string | undefined; sort?: "created" | "due" | "updated" | "oldest" | undefined; from?: string | undefined; until?: string | undefined; q?: string | undefined; summary?: SummaryKey | undefined; task?: string | undefined; limit?: number | undefined; owner?: string | undefined; overdue?: "1" | undefined }
export function taskSearch(raw: Record<string, unknown>): TaskSearch {
  const result: Record<string, unknown> = {};
  const choices: Record<string, string[]> = { scope: ["oversight"], view: ["my", "department", "sent"], sent: ["department"], status: ["active", "all", "completed", "closed", "needs_review"], kind: ["personal", "request", "department", "transaction", "poll"], source: ["manual", "poll", "system"], sort: ["created", "due", "updated", "oldest"], overdue: ["1"], summary: Object.keys(SUMMARY_LABELS) };
  for (const [key, list] of Object.entries(choices)) if (typeof raw[key] === "string" && list.includes(raw[key])) result[key] = raw[key];
  for (const key of ["department", "transaction", "q", "task", "owner", "unit", "oversightDepartment"]) if (typeof raw[key] === "string" && raw[key]) result[key] = raw[key].slice(0, 200);
  for (const key of ["from", "until"]) if (typeof raw[key] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw[key]) && !Number.isNaN(Date.parse(raw[key]))) result[key] = raw[key];
  if (Number.isFinite(Number(raw['limit'])) && Number(raw['limit']) >= 24) result['limit'] = Math.min(240, Math.floor(Number(raw['limit'])));
  return result;
}
/** The path, not obsolete query tabs, selects a destination. */
export function taskPageSearch(raw: Record<string, unknown>): TaskSearch {
  const { view: _v, sent: _s, ...search } = taskSearch(raw);
  return { ...search, ...(raw['queue'] === "sent" ? { queue: "sent" as const } : {}) };
}
export const TASK_DESTINATIONS = [{ label: "My Tasks", to: "/tasks" }, { label: "Sent by Me", to: "/tasks/sent" }, { label: "Department Tasks", to: "/tasks/department" }] as const;
export const taskNavItems = (data: TasksData, actor: Actor) => TASK_DESTINATIONS.filter(item => item.to !== "/tasks/department" || visibleDepartments(data, actor).length > 0);
export const departmentPageAccess = (data: TasksData, actor: Actor) => ({ allowed: visibleDepartments(data, actor).length > 0, reason: "Department Tasks is only available to department members or managers." });
export const recipientProgress = (assignments: TaskAssignment[]) => `${assignments.filter(a => a.respondedAt || ["responded", "completed"].includes(a.state)).length} of ${assignments.length} responded${assignments.some(a=>a.reviewState==="pending"&&a.state==="responded")?` · ${assignments.filter(a=>a.reviewState==="pending"&&a.state==="responded").length} awaiting review`:""}`;
export const assignmentOverdue = (task: Task, a: TaskAssignment, now=today()) => task.kind!=="poll"&&activeTask(task,now)&&!["completed","closed"].includes(a.state)&&Boolean((a.dueAt===undefined?task.dueAt:a.dueAt)&&new Date(a.dueAt===undefined?task.dueAt??"":a.dueAt??"")<now);
export function assignmentOwnership(assignments: TaskAssignment[], people: Person[]) {
  const names = (ids: string[]) => ids.map(id => people.find(p => p.id === id)?.name ?? "Unknown person").join(", ");
  const assigned = assignments.flatMap(a => a.assigneeId ? [a.assigneeId] : []), claimed = assignments.flatMap(a => a.claimedById ? [a.claimedById] : []);
  return assigned.length ? `Assigned to ${names(assigned)}` : claimed.length ? `Claimed by ${names(claimed)}` : "Unassigned";
}
export const pageSummaryKeys = (view: TaskView) => (Object.keys(SUMMARY_LABELS) as SummaryKey[]).filter(k => view === "sent" ? k !== "response" && k !== "new" : k !== "review");
/** Polls close at their deadline; they are never overdue. */
export const pollPastDeadline = (task: Task, now = today()) => task.kind === "poll" && Boolean(task.dueAt && new Date(task.dueAt) <= now);
export const activeTask = (task: Task, now = today()) => ["open", "awaiting_response", "needs_review"].includes(task.status) && !pollPastDeadline(task, now);
export const overdueTask = (task: Task, now = today()) => task.kind !== "poll" && activeTask(task, now) && Boolean(task.dueAt && new Date(task.dueAt) < now);
export interface TaskRow { task: Task; assignments: TaskAssignment[]; mayReview?: boolean; attentionRank?: number | undefined }
export function tasksForView(data: TasksData, actor: Actor, people: Person[], search: TaskSearch): TaskRow[] {
  const attentionOrder = actionableTasks(actor.person, { people, org: actor.org, roleAssignments: [actor.assignment] }, data).flatMap(i => i.taskIds);
  const attentionIds = search.summary === "attention" ? new Set(attentionOrder) : null;
  const departments = visibleDepartments(data, actor);
  const selected = departments.find(d => d.id === search.department) ?? departments[0];
  return data.tasks.filter(task => {
    if (!can(actor, "view", taskItem(task, data, people, actor)).allowed) return false;
    const assignments = data.assignments.filter(a => a.taskId === task.id);
    if (attentionIds && (!search.view || search.view === "my")) return attentionIds.has(task.id);
    if (search.view === "department") return Boolean(selected && (search.queue === "sent" ? task.sentAs.type === "department" && task.sentAs.departmentId === selected.id : task.recipients.departmentId === selected.id || assignments.some(a => a.departmentId === selected.id)));
    if (search.view === "sent") return search.sent === "department" ? task.sentAs.type === "department" && departments.some(d => task.sentAs.type === "department" && d.id === task.sentAs.departmentId) : task.createdById === actor.person.id && task.kind !== "personal";
    return assignments.some(a => a.assigneeId === actor.person.id || a.claimedById === actor.person.id) || taskItem(task, data, people, actor).taskAccess?.recipientIds.includes(actor.person.id);
  }).map(task => ({ task, attentionRank: attentionOrder.includes(task.id) ? attentionOrder.indexOf(task.id) : undefined, mayReview:can(actor,"review",taskItem(task,data,people,actor)).allowed, assignments: data.assignments.filter(a => a.taskId === task.id && (search.view === "my" || !search.view ? a.assigneeId === actor.person.id || a.claimedById === actor.person.id : true)) }));
}
export function summaryMatches(row: TaskRow, key: SummaryKey, actor: Actor, now = today()) {
  const { task, assignments } = row;
  const due = task.dueAt ? new Date(task.dueAt) : null;
  const recent = (date: string | null) => Boolean(date && new Date(date) >= addDays(now, -7) && new Date(date) <= now);
  const mine = assignments.filter(a => a.assigneeId === actor.person.id || a.claimedById === actor.person.id);
  switch (key) {
    case "attention": return activeTask(task, now) && row.attentionRank !== undefined;
    case "active": return activeTask(task);
    case "new": return activeTask(task) && assignments.some(a => a.lastViewedAt === null && a.state === "new");
    case "overdue": return assignments.some(a=>assignmentOverdue(task,a,now));
    case "response": return activeTask(task) && mine.some(a => ["new", "in_progress", "changes_requested"].includes(a.state));
    case "review": return activeTask(task) && (row.mayReview ?? task.createdById===actor.person.id) && assignments.some(a => a.reviewState === "pending"&&a.state==="responded");
    case "updated": return recent(task.updatedAt);
    case "today": return activeTask(task, now) && assignments.some(a => !["completed", "closed", "responded"].includes(a.state) && (a.dueAt === undefined ? task.dueAt : a.dueAt) && startOfDay(new Date((a.dueAt === undefined ? task.dueAt : a.dueAt) ?? "")).getTime() === startOfDay(now).getTime());
    case "week": return activeTask(task) && due !== null && due >= startOfWeek(now) && due < addDays(startOfWeek(now), 7);
    case "month": return activeTask(task) && due !== null && due >= startOfDay(now) && due < addDays(startOfDay(now), 31);
    case "undated": return activeTask(task) && due === null;
    case "responded": return assignments.some(a => recent(a.respondedAt));
    case "completed": return assignments.some(a => recent(a.completedAt));
  }
}
export const taskSummary = (rows: TaskRow[], actor: Actor) => Object.fromEntries(Object.keys(SUMMARY_LABELS).map(key => [key, rows.filter(r => summaryMatches(r, key as SummaryKey, actor)).length])) as Record<SummaryKey, number>;
export function filterTasks(rows: TaskRow[], search: TaskSearch, actor: Actor) {
  return rows.filter(row => {
    const task = row.task;
    if (search.summary ? !summaryMatches(row, search.summary, actor) : (search.status ?? "active") === "active" && !activeTask(task)) return false;
    if (search.status === "completed" && task.status !== "completed") return false;
    if (search.status === "closed" && !["closed", "recalled"].includes(task.status) && !pollPastDeadline(task)) return false;
    if (search.status === "needs_review" && !summaryMatches(row,"review",actor)) return false;
    if (search.kind && task.kind !== search.kind || search.source && task.sourceType !== search.source || search.transaction && (search.transaction === "with" ? task.relatedRecord?.type !== "transaction" : task.relatedRecord?.id !== search.transaction)) return false;
    if (search.owner && !row.assignments.some(a => { const o = a.assigneeId ?? a.claimedById; return search.owner === "unassigned" ? o === null : search.owner === "mine" ? o === actor.person.id : search.owner === "others" ? o !== null && o !== actor.person.id : o === search.owner; })) return false;
    if (search.overdue && !row.assignments.some(a => assignmentOverdue(task, a))) return false;
    if (search.q && !`${task.title} ${task.description} ${task.relatedRecord?.label ?? ""}`.toLowerCase().includes(search.q.toLowerCase())) return false;
    if (search.from && new Date(task.createdAt) < new Date(`${search.from}T00:00:00`)) return false;
    if (search.until && new Date(task.createdAt) >= addDays(new Date(`${search.until}T00:00:00`), 1)) return false;
    return true;
  }).sort((a, b) => search.summary === "attention" ? (a.attentionRank ?? Infinity) - (b.attentionRank ?? Infinity) : search.sort === "oldest" ? Date.parse(a.task.createdAt) - Date.parse(b.task.createdAt) : search.sort === "due" ? (a.task.dueAt ? Date.parse(a.task.dueAt) : Infinity) - (b.task.dueAt ? Date.parse(b.task.dueAt) : Infinity) : Date.parse(search.sort === "updated" ? b.task.updatedAt : b.task.createdAt) - Date.parse(search.sort === "updated" ? a.task.updatedAt : a.task.createdAt));
}
export const taskStatus = (row: TaskRow) => pollPastDeadline(row.task) && row.task.status !== "recalled" ? "closed" : row.task.status === "completed" || row.task.status === "closed" || row.task.status === "recalled" ? row.task.status : row.assignments.some(a => a.state === "changes_requested") ? "changes_requested" : row.task.status;
export const dueText = (task: Task) => task.kind === "poll" ? (task.status === "closed" || task.status === "recalled" || pollPastDeadline(task) ? "Closed" : `Closes ${new Date(task.dueAt ?? "").toLocaleDateString("en-US", { month: "short", day: "numeric" })}`) : task.dueAt ? `${overdueTask(task) ? "Overdue · " : "Due "}${new Date(task.dueAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "When available";
export const timeAgo = (date: string) => { const hours = Math.max(0, Math.floor((today().getTime() - Date.parse(date)) / 3600000)); return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`; };