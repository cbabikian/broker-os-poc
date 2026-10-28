import type { Actor, Person } from "../types";
import { addNotification, logAudit } from "../store";
import { getTasksData, updateTasks } from "./store";
import { answerPollEffect, createPollEffect, pollClosureEffect, pollManageEffect, type PollAction, type PollDraft } from "./polls";

// Task state persists before shared notification/audit helpers run.
export function sendPoll(draft: PollDraft, actor: Actor, people: Person[]) {
  const effect = createPollEffect(getTasksData(), draft, actor, people);
  if (effect.allowed && effect.task) {
    const task = effect.task;
    updateTasks(() => effect.data);
    for (const recipientId of effect.recipientIds) if (recipientId !== actor.person.id) addNotification({ recipientId, type: "task_poll", title: `New poll: ${task.title}`, body: `${actor.person.name} asked for your answer.`, link: `/tasks/${task.id}` }, `poll-sent:${task.id}`);
    logAudit({ entityType: "task", entityId: task.id, action: "poll_sent", actorId: actor.person.id, summary: `Sent poll to ${effect.recipientIds.length} people`, details: { recipientIds: effect.recipientIds, format: task.responseFormat, deadline: task.dueAt } });
  }
  return { allowed: effect.allowed, reason: effect.reason, task: effect.task };
}
export function answerPoll(taskId: string, actor: Actor, people: Person[], value: string | boolean) {
  const effect = answerPollEffect(getTasksData(), taskId, actor, people, value);
  if (effect.allowed && effect.changed) {
    updateTasks(() => effect.data);
    const h = effect.data.history.at(-1);
    logAudit({ entityType: "task", entityId: taskId, action: h?.action ?? "poll_answered", actorId: actor.person.id, summary: h?.summary ?? "Answered the poll" });
  }
  return { allowed: effect.allowed, reason: effect.reason };
}
export function managePoll(taskId: string, actor: Actor, people: Person[], action: PollAction) {
  const effect = pollManageEffect(getTasksData(), taskId, actor, people, action);
  if (effect.allowed) {
    updateTasks(() => effect.data);
    effect.notices.forEach(n => addNotification(n, effect.data.history.at(-1)?.id));
    const h = effect.data.history.at(-1);
    logAudit({ entityType: "task", entityId: taskId, action: h?.action ?? action.type, actorId: actor.person.id, summary: effect.reason, details: { ...h?.details, notified: effect.notices.map(n => n.recipientId) } });
  }
  return { allowed: effect.allowed, reason: effect.reason };
}
/** Persists deadline closures once; safe to call on every render of task pages. */
export function syncPollClosures() {
  const effect = pollClosureEffect(getTasksData());
  if (!effect.closedIds.length) return;
  updateTasks(() => effect.data);
  effect.notices.forEach(n => addNotification(n, `poll-closure:${n.link}`));
  effect.closedIds.forEach(id => logAudit({ entityType: "task", entityId: id, action: "poll_closed", actorId: "system", summary: "Poll closed at its deadline" }));
}
