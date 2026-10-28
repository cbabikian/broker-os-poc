import type { Person, Prd03Data } from "../types";
import type { CalendarEntry } from "../calendar/projection";
import type { TasksData } from "./types";
import { myOpenTaskRecords, taskOrigin } from "./attention";
import { assignmentOverdue } from "./selectors";
import { today } from "../dates";

/** Renderer compatibility only; original task records remain the sole source of truth. */
export function taskCalendarEntries(person: Person, directory: Prd03Data, data: TasksData, range: { start: Date; end: Date }, query = "", now = today()): CalendarEntry[] {
  return myOpenTaskRecords(person, directory, data, now, true).flatMap(({ task, assignment, dueAt }) => {
    if (!dueAt || new Date(dueAt) < range.start || new Date(dueAt) >= range.end || (task.kind === "poll" && assignment.response !== null) || (query && !task.title.toLowerCase().includes(query.trim().toLowerCase()))) return [];
    const start = new Date(dueAt), endAt = new Date(start.getTime() + 1800000).toISOString();
    const date = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`, id = `task:${task.id}`;
    const event: CalendarEntry["event"] = { id, kind: "event", title: task.title, category: "personal", description: task.description, startAt: dueAt, endAt, allDay: false, recurrence: null,
      location: { type: "in_person" }, hostPersonId: task.createdById, isPersonal: true, personal: true, ownerPersonId: person.id, ownerUnitId: task.ownerUnitId,
      status: "published", rsvpRequired: false, createdBy: task.createdById, createdAt: task.createdAt, updatedAt: task.updatedAt };
    const occ = { eventId: id, occurrenceDate: date, startAt: dueAt, endAt, cancelled: false };
    return [{ key: id, sourceType: "task", sourceId: task.id, occurrenceDate: date, startAt: dueAt, endAt, title: task.title, status: "scheduled" as const, originUnitId: task.ownerUnitId,
      originLabel: taskOrigin(task, directory, data), overdue: assignmentOverdue(task, assignment, now), reason: task.kind === "poll" ? "Poll closes" : "Task due",
      link: { to: "/tasks/$taskId" as const, params: { taskId: task.id }, search: { from: "/calendar" } }, event, occ }];
  });
}