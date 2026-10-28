import { addDays, atTime, today } from "../dates";
import type { Task, TaskAssignment, TasksData } from "./types";

export const TASKS_VERSION = 6;
/** Status of each seeded transaction when its task was sent; demo-deal-1 has since moved to Pending. */
export const SEED_SNAPSHOTS = ["Under Contract", "Under Contract", "Closing"];
const me = "melissa-davis";
const stamp = (days: number, hour = 17) => atTime(addDays(today(), days), hour).toISOString();
type Add = (id: string, title: string, creator: string, recipients: string[], extra?: Partial<Task>, states?: TaskAssignment["state"][]) => void;
export const SEED_POLL_IDS = ["poll-received", "poll-sent", "poll-closed"];
/** Seeded polls: one for Melissa to answer, one she sent with named responses, one closed with final results. */
function seedPolls(add: Add, assignments: TaskAssignment[]) {
  const poll = { kind: "poll" as const, sourceType: "poll" as const, requiresReview: false, poll: { closedBy: null, resultsNotifiedAt: null } };
  const answer = (taskId: string, answers: (string | boolean | null)[]) => answers.forEach((value, i) => { const a = assignments.find(x => x.id === `${taskId}-a${i}`); if (!a) return; a.response = value; a.state = value === null ? "new" : "completed"; a.respondedAt = value === null ? null : stamp(-1 - (i % 2), 10 + i); a.completedAt = a.respondedAt; a.reviewState = "not_required"; a.lastViewedAt = value === null ? (i % 2 ? stamp(-1, 9) : null) : a.respondedAt; });
  add("poll-received", "Choose the next training topic", "skye-patel", [me], { ...poll, description: "We're planning next month's Tuesday workshop. Pick the topic that would help you most.", responseFormat: "multiple_choice", options: ["Contracts", "Negotiation", "Marketing"], dueAt: stamp(3, 17) });
  const sent = ["michael-torres", "jenna-morgan", "emily-carter", "chris-boone", "luis-herrera"];
  add("poll-sent", "Will you attend the team breakfast?", me, sent, { ...poll, description: "Breakfast is Friday at 8:00 AM in the main conference room.", responseFormat: "yes_no", dueAt: stamp(2, 12), status: "awaiting_response" });
  answer("poll-sent", [true, true, false, null, null]);
  const closed = ["michael-torres", "jenna-morgan", "emily-carter", "chris-boone", "tara-whitmore", "luis-herrera"];
  add("poll-closed", "Which CE format do you prefer?", me, closed, { ...poll, description: "Help us plan this fall's continuing education sessions.", responseFormat: "multiple_choice", options: ["In person", "Live online", "On demand"], dueAt: stamp(-2, 17), status: "closed", closedAt: stamp(-2, 17), createdAt: stamp(-9, 10), updatedAt: stamp(-2, 17), poll: { closedBy: "deadline", resultsNotifiedAt: stamp(-2, 17) } });
  answer("poll-closed", ["In person", "Live online", "In person", null, "On demand", null]);
}
export function seedTasks(): TasksData {
  const tasks: Task[] = [], assignments: TaskAssignment[] = [];
  const add = (id: string, title: string, creator: string, recipients: string[], extra: Partial<Task> = {}, states: TaskAssignment["state"][] = []) => {
    const task: Task = { id, title, description: `Please ${title.charAt(0).toLowerCase() + title.slice(1)}. Include any relevant details for the team.`, createdById: creator, sentAs: { type: "person" }, ownerUnitId: "austin-central", kind: "request", sourceType: "manual", recipients: { people: recipients }, responseFormat: "completion", requiresReview: false, dueAt: stamp(3), dueMode: "date", status: "awaiting_response", relatedRecord: null, createdAt: stamp(-3, 10), updatedAt: stamp(-1, 14), closedAt: null, ...extra };
    tasks.push(task);
    (task.recipients.departmentId ? [null] : recipients).forEach((person, i) => {
      const state = states[i] ?? "new";
      assignments.push({ id: `${id}-a${i}`, taskId: id, assigneeId: person, departmentId: task.recipients.departmentId ?? null, claimedById: null, state, response: state === "responded" ? "Ready for review" : state === "completed" ? "Done" : null, respondedAt: ["responded", "completed"].includes(state) ? stamp(-1, 13) : null, reviewState: state === "changes_requested" ? "changes_requested" : task.requiresReview && state === "responded" ? "pending" : "not_required", completedAt: state === "completed" ? stamp(-1, 14) : null, lastViewedAt: state === "new" ? null : stamp(-2, 11) });
    });
  };
  add("personal-due", "Prepare listing presentation", me, [me], { kind: "personal", status: "open", dueAt: stamp(1) });
  add("personal-available", "Organize client follow-up notes", me, [me], { kind: "personal", status: "open", dueAt: null, dueMode: "when_available" });
  add("received-new", "Confirm your headshot selection", "dana-whitfield", [me], { responseFormat: "yes_no" });
  add("received-overdue", "Submit your updated disclosure", "jordan-ellis", [me], { dueAt: stamp(-2) }, ["in_progress"]);
  add("received-today", "Share your open house results", "michael-torres", [me], { dueAt: stamp(0), responseFormat: "short_text" });
  add("received-changes", "Revise the buyer consultation notes", "dana-whitfield", [me], { requiresReview: true, responseFormat: "long_text" }, ["changes_requested"]);
  add("received-completed", "Verify your directory details", "sam-ellis", [me], { status: "completed" }, ["completed"]);
  add("sent-multi", "Send your September availability", me, ["michael-torres", "jenna-morgan", "emily-carter"], {}, ["new", "in_progress", "responded"]);
  add("sent-review", "Review the training handout", me, ["chris-boone"], { status: "needs_review", requiresReview: true }, ["responded"]);
  add("sent-completed", "Confirm the welcome packet", me, ["sam-ellis"], { status: "completed" }, ["completed"]);
  add("sent-closed", "Collect summer event feedback", me, ["jenna-morgan"], { status: "closed", closedAt: stamp(-2) }, ["responded"]);
  add("sent-recalled", "Check the previous pricing sheet", me, ["michael-torres"], { status: "recalled", closedAt: stamp(-1) });
  ["Prepare the office welcome desk", "Update the supply inventory", "Coordinate the office tour", "Prepare the CE attendance list", "Review training registrations", "Set up the workshop materials"].forEach((title, i) => {
    const dept = i < 3 ? "office-management" : "training";
    add(`department-${i}`, title, "dana-whitfield", [], { kind: "department", status: "open", recipients: { departmentId: dept }, sentAs: { type: "department", departmentId: dept }, dueAt: stamp(i === 4 ? -1 : i + 1) });
    const assignment = assignments[assignments.length - 1];
    if (assignment && [1, 2, 4, 5].includes(i)) { if (i === 1 || i === 4) assignment.claimedById = me; else assignment.assigneeId = i === 5 ? "chris-boone" : "sam-ellis"; assignment.state = "in_progress"; assignment.lastViewedAt = stamp(-1); }
  });
  ["1234 Oak Meadow Dr", "8902 Cedar Ridge Ln", "410 Lakeshore Blvd"].forEach((address, i) => add(`transaction-${i}`, ["Review the disclosure packet", "Confirm inspection scheduling", "Verify closing instructions"][i] ?? "Review transaction", "dana-whitfield", [me], { kind: "transaction", dueAt: stamp(i), relatedRecord: { type: "transaction", id: `demo-deal-${i}`, label: address, summary: `${["Single family · Seller side · Under contract", "Condo · Buyer side · Inspection", "Single family · Buyer side · Closing"][i]} · Key date: ${addDays(today(), i + 5).toLocaleDateString("en-US")}`, deepLink: `/tasks/transact?record=demo-deal-${i}` }, transactionSnapshot: { status: SEED_SNAPSHOTS[i] ?? "Under Contract", sentAt: today().toISOString() } }));
  seedPolls(add, assignments);
  add("system-license", "License renewal window opens", "system", [me], { sourceType: "system", status: "open", dueAt: stamp(25) });
  add("system-listing", "New listing: compliance review", "system", [me], { sourceType: "system", status: "open", dueAt: stamp(7) });
  add("private-dallas", "Review Dallas office coverage", "maria-gonzalez", ["david-kim"], { ownerUnitId: "dallas-north" });
  add("department-sent-office", "Confirm office visitor arrangements", "dana-whitfield", ["michael-torres", "jenna-morgan"], { sentAs: { type: "department", departmentId: "office-management" } }, ["responded", "new"]);
  add("department-sent-training", "Share the workshop learning goals", "skye-patel", ["emily-carter", "chris-boone"], { sentAs: { type: "department", departmentId: "training" } }, ["responded", "responded"]);
  return { version: TASKS_VERSION, tasks, assignments,
    departments: [
      { id: "compliance", name: "Compliance", ownerUnitId: "summit", memberIds: ["jordan-ellis"], managerIds: ["renata-okafor"] },
      { id: "transaction-coordination", name: "Transaction Coordination", ownerUnitId: "austin-central", memberIds: ["sam-ellis"], managerIds: ["dana-whitfield"] },
      { id: "office-management", name: "Office Management", ownerUnitId: "austin-central", memberIds: [me, "sam-ellis", "dana-whitfield"], managerIds: ["dana-whitfield"] },
      { id: "broker-of-record", name: "Broker of Record", ownerUnitId: "summit", memberIds: ["renata-okafor"], managerIds: ["renata-okafor"] },
      { id: "training", name: "Training", ownerUnitId: "austin-central", memberIds: [me, "skye-patel", "chris-boone"], managerIds: ["dana-whitfield"] },
      { id: "it-support", name: "IT Support", ownerUnitId: "summit", memberIds: ["renata-okafor"], managerIds: ["renata-okafor"] },
    ], groups: [
      { id: "hill-country-team", name: "Hill Country Team", memberIds: ["michael-torres", "jenna-morgan"] },
      { id: "lakeshore-group", name: "Lakeshore Group", memberIds: ["emily-carter", "chris-boone"] },
      { id: "new-agent-cohort", name: "New Agent Cohort", memberIds: ["chris-boone", "tara-whitmore", "luis-herrera"] },
    ], comments: [{ id: "comment-1", taskId: "received-changes", assignmentId: "received-changes-a0", authorId: "dana-whitfield", body: "Please add the preferred closing timeline.", createdAt: stamp(-1, 14) }],
    history: [{ id: "history-1", taskId: "received-changes", assignmentId: "received-changes-a0", actorId: "dana-whitfield", action: "changes_requested", summary: "Requested the preferred closing timeline.", at: stamp(-1, 14) }] };
}