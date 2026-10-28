import type { Audience } from "../types";

export type TaskKind = "personal" | "request" | "department" | "transaction" | "poll";
export type TaskStatus = "open" | "awaiting_response" | "needs_review" | "completed" | "closed" | "recalled";
export interface TaskDepartment { id: string; name: string; ownerUnitId: string; memberIds: string[]; managerIds: string[] }
export interface TaskGroup { id: string; name: string; memberIds: string[] }
export interface RelatedRecord { type: string; id: string; label: string; summary: string; deepLink: string }
export interface Task {
  id: string; title: string; description: string; createdById: string;
  sentAs: { type: "person" } | { type: "department"; departmentId: string };
  ownerUnitId: string; kind: TaskKind; sourceType: "manual" | "poll" | "system";
  recipients: { people?: string[]; groups?: string[]; departmentId?: string; audience?: Audience };
  responseFormat: "completion" | "yes_no" | "short_text" | "long_text" | "multiple_choice";
  options?: string[]; requiresReview: boolean; dueAt: string | null; dueMode: "date" | "when_available";
  status: TaskStatus; relatedRecord: RelatedRecord | null; createdAt: string; updatedAt: string; closedAt: string | null;
  /** Status of the related transaction when sent, for the "status changed" note. */
  transactionSnapshot?: { status: string; sentAt: string };
  /** Poll lifecycle; the deadline is `dueAt`. */
  poll?: { closedBy?: "deadline" | "manual" | null; resultsNotifiedAt?: string | null };
}
export interface TaskAssignment {
  id: string; taskId: string; assigneeId: string | null; departmentId: string | null; claimedById: string | null;
  state: "new" | "in_progress" | "responded" | "changes_requested" | "completed" | "closed";
  response: string | string[] | boolean | null; respondedAt: string | null;
  reviewState: "not_required" | "pending" | "approved" | "changes_requested";
  completedAt: string | null; lastViewedAt: string | null;
  dueAt?: string | null;
  lastRemindedAt?: string;
}
export interface TaskComment { id: string; taskId: string; assignmentId?: string | null; authorId: string; body: string; createdAt: string }
export interface TaskHistoryEntry { id: string; taskId: string; assignmentId?: string | null; actorId: string; action: string; summary: string; at: string; note?: string; details?: Record<string, unknown> }
export interface TasksData { version: number; tasks: Task[]; assignments: TaskAssignment[]; departments: TaskDepartment[]; groups: TaskGroup[]; comments: TaskComment[]; history: TaskHistoryEntry[] }