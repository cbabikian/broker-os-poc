import type { Actor, Person } from "../types";
import { can } from "../permissions";
import { POLL_CREATORS } from "../roleCapabilities";
import { getUnit } from "../orgScope";
import { addDays, atTime, startOfDay, today } from "../dates";
import { taskItem } from "./selectors";
import { mayCreateTask, resolveTargets, localDateTime, type Target } from "./create";
import { myTaskAssignment } from "./detail";
import type { Task, TaskAssignment, TasksData } from "./types";

export type PollFormat = "yes_no" | "multiple_choice";
export interface PollDraft { targets: Target[]; question: string; context: string; format: PollFormat; options: string[]; deadline: string }
export const QUESTION_LIMIT = 200, CONTEXT_LIMIT = 1000;
export const newPollDraft = (): PollDraft => ({ targets: [], question: "", context: "", format: "yes_no", options: ["", ""], deadline: localDateTime(atTime(addDays(today(), 3), 17)) });
type Result = { allowed: boolean; reason: string };

export const isPoll = (task: Task) => task.kind === "poll";
/** Polls close at their deadline (derived from the demo date) or when closed manually. */
export const pollClosed = (task: Task, now = today()) => task.status === "closed" || task.status === "recalled" || Boolean(task.dueAt && new Date(task.dueAt) <= now);
export const pollClosedAt = (task: Task) => task.closedAt ?? task.dueAt;
export const shortDate = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
export const longDate = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
export function pollDueText(task: Task, now = today()) { return pollClosed(task, now) ? "Closed" : `Closes ${shortDate(task.dueAt)}`; }
export function pollCountdown(task: Task, now = today()) {
  if (pollClosed(task, now) || !task.dueAt) return "Closed";
  const ms = new Date(task.dueAt).getTime() - now.getTime(), hours = Math.floor(ms / 3600000), days = Math.round(ms / 86400000);
  if (hours < 1) return "Closes in less than an hour";
  if (hours < 24) return `Closes in ${hours} ${hours === 1 ? "hour" : "hours"}`;
  return `Closes in ${days} ${days === 1 ? "day" : "days"}`;
}
export const pollOptions = (task: Task): { label: string; value: string | boolean }[] => task.responseFormat === "yes_no" ? [{ label: "Yes", value: true }, { label: "No", value: false }] : (task.options ?? []).map(o => ({ label: o, value: o }));

/** Create requires the role's poll capability plus can(send) for each target. */
export function mayCreatePoll(actor: Actor): Result {
  if (!POLL_CREATORS[actor.assignment.role]) return { allowed: false, reason: "Your role can answer polls but can't create them." };
  return mayCreateTask(actor);
}
export function validatePollDraft(draft: PollDraft, actor: Actor, people: Person[], data: TasksData, now = today()) {
  const errors: string[] = [];
  const access = mayCreatePoll(actor); if (!access.allowed) errors.push(access.reason);
  if (draft.targets.some(t => t.type === "department")) errors.push("Polls go to people, groups or offices, not department queues.");
  const resolved = resolveTargets(draft.targets.filter(t => t.type !== "department"), actor, people, data);
  errors.push(...resolved.errors.map(e => e.replace("per task", "per poll")));
  if (!draft.targets.length) errors.push("Choose who this poll goes to.");
  if (!draft.question.trim()) errors.push("Enter a question."); else if (draft.question.length > QUESTION_LIMIT) errors.push(`Keep the question to ${QUESTION_LIMIT} characters or fewer.`);
  if (draft.context.length > CONTEXT_LIMIT) errors.push(`Keep the context to ${CONTEXT_LIMIT} characters or fewer.`);
  if (draft.format !== "yes_no" && draft.format !== "multiple_choice") errors.push("Choose an answer type.");
  if (draft.format === "multiple_choice") {
    if (draft.options.length < 2 || draft.options.length > 10) errors.push("Add between 2 and 10 options.");
    if (draft.options.some(o => !o.trim())) errors.push("Enter every option.");
    if (new Set(draft.options.map(o => o.trim().toLowerCase())).size !== draft.options.length) errors.push("Options must be different.");
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(draft.deadline) || !Number.isFinite(Date.parse(draft.deadline))) errors.push("Choose a valid date and time.");
  else if (new Date(draft.deadline) <= now) errors.push("Choose a deadline in the future (date and time).");
  return { errors: [...new Set(errors)], resolved };
}
const uid = () => crypto.randomUUID();
const hist = (taskId: string, actorId: string, action: string, summary: string, assignmentId: string | null = null, details?: Record<string, unknown>) => ({ id: uid(), taskId, assignmentId, actorId, action, summary, at: today().toISOString(), ...(details ? { details } : {}) });

export function createPollEffect(data: TasksData, draft: PollDraft, actor: Actor, people: Person[]) {
  const { errors, resolved } = validatePollDraft(draft, actor, people, data);
  if (errors.length) return { allowed: false, reason: errors[0] ?? "Check this poll.", data, task: undefined as Task | undefined, recipientIds: [] as string[] };
  const at = today().toISOString(), id = uid();
  const task: Task = { id, title: draft.question.trim(), description: draft.context.trim(), createdById: actor.person.id, sentAs: { type: "person" }, ownerUnitId: actor.person.homeUnitId, kind: "poll", sourceType: "poll", recipients: { people: resolved.people.map(p => p.id) }, responseFormat: draft.format, ...(draft.format === "multiple_choice" ? { options: draft.options.map(o => o.trim()) } : {}), requiresReview: false, dueAt: new Date(draft.deadline).toISOString(), dueMode: "date", status: "awaiting_response", relatedRecord: null, createdAt: at, updatedAt: at, closedAt: null, poll: { closedBy: null, resultsNotifiedAt: null } };
  const assignments: TaskAssignment[] = resolved.people.map(p => ({ id: uid(), taskId: id, assigneeId: p.id, departmentId: null, claimedById: null, state: "new", response: null, respondedAt: null, reviewState: "not_required", completedAt: null, lastViewedAt: null }));
  const next: TasksData = { ...data, tasks: [...data.tasks, task], assignments: [...data.assignments, ...assignments], history: [...data.history, hist(id, actor.person.id, "sent", `Sent poll to ${resolved.people.length} ${resolved.people.length === 1 ? "person" : "people"}`, null, { recipientIds: resolved.people.map(p => p.id) })] };
  return { allowed: true, reason: "Poll sent.", data: next, task, recipientIds: resolved.people.map(p => p.id) };
}

/** Recipients may answer (and change) until the poll closes; voting completes the assignment. */
export function pollAnswerAccess(task: Task, data: TasksData, actor: Actor, people: Person[], now = today()): Result {
  if (!isPoll(task)) return { allowed: false, reason: "This isn't a poll." };
  if (!can(actor, "view", taskItem(task, data, people, actor)).allowed) return { allowed: false, reason: "This poll isn't shared with you." };
  const a = myTaskAssignment(task, data, actor);
  if (!a) return { allowed: false, reason: "Only invited people can answer this poll." };
  if (pollClosed(task, now)) return { allowed: false, reason: `This poll closed on ${shortDate(pollClosedAt(task))}` };
  return { allowed: true, reason: "You can answer this poll." };
}
export function answerPollEffect(data: TasksData, taskId: string, actor: Actor, people: Person[], value: unknown, now = today()) {
  const task = data.tasks.find(t => t.id === taskId);
  if (!task) return { allowed: false, reason: "This poll doesn't exist.", data, changed: false };
  const access = pollAnswerAccess(task, data, actor, people, now);
  if (!access.allowed) return { ...access, data, changed: false };
  if (!pollOptions(task).some(o => o.value === value)) return { allowed: false, reason: "Choose one of the available options.", data, changed: false };
  const a = myTaskAssignment(task, data, actor);
  if (!a) return { allowed: false, reason: "Only invited people can answer this poll.", data, changed: false };
  if (a.response === value) return { allowed: true, reason: "Your answer is already saved.", data, changed: false };
  const at = now.toISOString(), changed = a.response !== null;
  const answer = value as string | boolean;
  const next: TasksData = { ...data, assignments: data.assignments.map(x => x.id === a.id ? { ...x, response: answer, respondedAt: at, completedAt: at, lastViewedAt: x.lastViewedAt ?? at, state: "completed", reviewState: "not_required" } : x), tasks: data.tasks.map(t => t.id === taskId ? { ...t, updatedAt: at } : t), history: [...data.history, hist(taskId, actor.person.id, changed ? "poll_answer_changed" : "poll_answered", changed ? "Changed their poll answer" : "Answered the poll", a.id)] };
  return { allowed: true, reason: changed ? "Your answer was updated." : "Thanks — your answer was recorded.", data: next, changed: true };
}

export const pollManageAccess = (task: Task, data: TasksData, actor: Actor, people: Person[]): Result => isPoll(task) && can(actor, "manage", taskItem(task, data, people, actor)).allowed ? { allowed: true, reason: "You can manage this poll." } : { allowed: false, reason: "Only the sender can see results and manage this poll." };
export const pollResultsAccess = (task: Task, data: TasksData, actor: Actor, people: Person[]): Result => pollManageAccess(task, data, actor, people).allowed || isPoll(task) && can(actor, "results", taskItem(task, data, people, actor)).allowed ? { allowed: true, reason: "You can view poll results." } : { allowed: false, reason: "Only the sender, sending department managers or managers of the owning unit can view results." };
export const nonRespondents = (task: Task, data: TasksData) => data.assignments.filter(a => a.taskId === task.id && a.response === null);
export const dayKey = (d: Date) => startOfDay(d).toISOString();
export const remindedToday = (a: TaskAssignment, now = today()) => Boolean(a.lastRemindedAt && dayKey(new Date(a.lastRemindedAt)) === dayKey(now));

export type PollAction = { type: "extend"; deadline: string } | { type: "close" } | { type: "remind"; assignmentIds?: string[] };
export interface PollNotice { recipientId: string; type: string; title: string; body: string; link: string }
export function pollManageEffect(data: TasksData, taskId: string, actor: Actor, people: Person[], action: PollAction, now = today()) {
  const task = data.tasks.find(t => t.id === taskId), none = { data, notices: [] as PollNotice[], changedCount: 0 };
  if (!task) return { allowed: false, reason: "This poll doesn't exist.", ...none };
  const access = pollManageAccess(task, data, actor, people); if (!access.allowed) return { ...access, ...none };
  if (task.status === "recalled") return { allowed: false, reason: "This poll was recalled.", ...none };
  const at = now.toISOString(), link = `/tasks/${taskId}`, pending = nonRespondents(task, data);
  const notify = (ids: string[], type: string, title: string, body: string) => ids.filter(id => id !== actor.person.id).map(recipientId => ({ recipientId, type, title, body, link }));
  if (action.type === "extend") {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(action.deadline) || !Number.isFinite(Date.parse(action.deadline))) return { allowed: false, reason: "Choose a valid date and time.", ...none };
    const deadline = new Date(action.deadline);
    if (deadline <= now) return { allowed: false, reason: "Choose a deadline in the future (date and time).", ...none };
    const wasClosed = pollClosed(task, now);
    const updated: Task = { ...task, dueAt: deadline.toISOString(), status: "awaiting_response", closedAt: null, updatedAt: at, poll: { ...task.poll, closedBy: null } };
    const ids = pending.flatMap(a => a.assigneeId ? [a.assigneeId] : []);
    return { allowed: true, reason: wasClosed ? "Poll reopened with a new deadline." : "Deadline extended.", changedCount: 1, data: { ...data, tasks: data.tasks.map(t => t.id === taskId ? updated : t), history: [...data.history, hist(taskId, actor.person.id, wasClosed ? "poll_reopened" : "poll_extended", `${wasClosed ? "Reopened the poll" : "Extended the deadline"} to ${longDate(updated.dueAt)}`, null, { from: task.dueAt, to: updated.dueAt })] }, notices: notify(ids, "task_poll_extended", wasClosed ? "Poll reopened" : "Poll deadline extended", `${task.title} · now closes ${longDate(updated.dueAt)}`) };
  }
  if (action.type === "close") {
    if (pollClosed(task, now)) return { allowed: false, reason: "This poll is already closed.", ...none };
    const updated: Task = { ...task, status: "closed", closedAt: at, updatedAt: at, poll: { closedBy: "manual", resultsNotifiedAt: task.poll?.resultsNotifiedAt ?? at } };
    const ids = pending.flatMap(a => a.assigneeId ? [a.assigneeId] : []);
    const results = task.poll?.resultsNotifiedAt ? [] : [{ recipientId: task.createdById, type: "task_poll_results", title: "Poll closed: results are ready", body: task.title, link }];
    return { allowed: true, reason: "Poll closed.", changedCount: 1, data: { ...data, tasks: data.tasks.map(t => t.id === taskId ? updated : t), history: [...data.history, hist(taskId, actor.person.id, "poll_closed", "Closed the poll early", null, { nonRespondentIds: ids })] }, notices: [...notify(ids, "task_poll_closed", "Poll closed", `${task.title} closed before you responded.`), ...results] };
  }
  if (pollClosed(task, now)) return { allowed: false, reason: "This poll is closed.", ...none };
  const targets = pending.filter(a => !action.assignmentIds || action.assignmentIds.includes(a.id));
  const eligible = targets.filter(a => !remindedToday(a, now));
  if (!eligible.length) return { allowed: false, reason: targets.length ? "Already reminded today. You can remind each person once per day." : "Everyone has responded.", ...none };
  const ids = eligible.map(a => a.id);
  return { allowed: true, reason: `Reminder sent to ${eligible.length} ${eligible.length === 1 ? "person" : "people"}.`, changedCount: eligible.length, data: { ...data, assignments: data.assignments.map(a => ids.includes(a.id) ? { ...a, lastRemindedAt: at } : a), history: [...data.history, hist(taskId, actor.person.id, "poll_reminded", `Reminded ${eligible.length} non-respondent${eligible.length === 1 ? "" : "s"}`, null, { assignmentIds: ids })] }, notices: notify(eligible.flatMap(a => a.assigneeId ? [a.assigneeId] : []), "task_poll_reminder", "Poll reminder", `${task.title} · closes ${longDate(task.dueAt)}`) };
}

/** Deadline closures persist once and send the sender a single "results are ready" notice. */
export function pollClosureEffect(data: TasksData, now = today()) {
  const due = data.tasks.filter(t => isPoll(t) && t.status !== "recalled" && pollClosed(t, now) && !t.poll?.resultsNotifiedAt);
  if (!due.length) return { data, notices: [] as PollNotice[], closedIds: [] as string[] };
  const at = now.toISOString(), ids = due.map(t => t.id);
  const next: TasksData = { ...data, tasks: data.tasks.map(t => ids.includes(t.id) ? { ...t, status: "closed", closedAt: t.closedAt ?? t.dueAt, poll: { closedBy: t.poll?.closedBy ?? "deadline", resultsNotifiedAt: at } } : t), history: [...data.history, ...due.map(t => hist(t.id, "system", "poll_closed", "Poll closed at its deadline"))] };
  return { data: next, closedIds: ids, notices: due.map(t => ({ recipientId: t.createdById, type: "task_poll_results", title: "Poll closed: results are ready", body: t.title, link: `/tasks/${t.id}` })) };
}

export interface PollResponseRow { assignmentId: string; personId: string; name: string; unitId: string; unit: string; answer: string | null; answeredAt: string | null }
export function pollResults(task: Task, data: TasksData, actor: Actor, people: Person[]) {
  if (!pollResultsAccess(task, data, actor, people).allowed) return null;
  const assignments = data.assignments.filter(a => a.taskId === task.id);
  const label = (v: TaskAssignment["response"]) => v === null ? null : pollOptions(task).find(o => o.value === v)?.label ?? String(v);
  const rows: PollResponseRow[] = assignments.map(a => { const p = people.find(x => x.id === a.assigneeId); return { assignmentId: a.id, personId: a.assigneeId ?? "", name: p?.name ?? "Unknown person", unitId: p?.homeUnitId ?? "", unit: (p && getUnit(actor.org, p.homeUnitId)?.name) ?? "Unknown unit", answer: label(a.response), answeredAt: a.respondedAt }; }).sort((x, y) => x.name.localeCompare(y.name));
  const responded = rows.filter(r => r.answer !== null), invited = rows.length;
  const pct = (n: number, d: number) => d ? Math.round(n / d * 100) : 0;
  const options = pollOptions(task).map(o => { const count = responded.filter(r => r.answer === o.label).length; return { label: o.label, count, percent: pct(count, responded.length) }; });
  const unitIds = [...new Set(rows.map(r => r.unitId))];
  const units = unitIds.map(id => { const inUnit = rows.filter(r => r.unitId === id); return { unitId: id, unit: inUnit[0]?.unit ?? id, invited: inUnit.length, responded: inUnit.filter(r => r.answer !== null).length }; }).sort((a, b) => a.unit.localeCompare(b.unit));
  return { invited, responded: responded.length, rate: pct(responded.length, invited), options, rows, noResponse: rows.filter(r => r.answer === null), units };
}
export const filterPollRows = (rows: PollResponseRow[], answer: string, unitId: string) => rows.filter(r => (answer === "all" || (answer === "none" ? r.answer === null : r.answer === answer)) && (unitId === "all" || r.unitId === unitId));
const csvCell = (v: string) => /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
export const pollCsv = (rows: PollResponseRow[]) => ["Name,Unit,Answer,Answered at", ...rows.map(r => [r.name, r.unit, r.answer ?? "No response", r.answeredAt ? new Date(r.answeredAt).toISOString() : ""].map(csvCell).join(","))].join("\n");
