/**
 * Intelligence Lab run 4a-exploratory (2026-11-07): the four HYPOTHESIS features. Pure functions, no I/O; writes
 * live in actions.ts. Each answers a problem the evidence shows that no customer or stakeholder asked for; each
 * is tagged "hypothesis" in the trace with its validation question (src/trace/cards.lab.ts).
 *
 *  H1 review-by-closing  review is due by the closing date; files nobody submitted surface first; a nudge task.
 *  H2 review-load        a submission is assigned to the least-loaded reviewer in its office; load is visible.
 *  H3 next-action        the agent sees one next thing per deal instead of a list.
 *  H4 standing-waivers   a broker-set waiver that applies to every matching deal, with a record and an expiry.
 */
import { canIn } from "./permissions";
import {
  activeWaivers,
  checklistFor,
  checklistLevel,
  CONDITION_BECAUSE,
  computeRequirements,
  PHASE_LABEL,
  submissionWindowOpen,
  type Requirement,
} from "./requirements";
import type { AppData, ConditionKey, Person, ReviewPoint, RuleItem, Transaction } from "./types";

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY);
const addDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * DAY).toISOString();

// ---------------------------------------------------------------- H1 · review by closing
export type DueState = "no_closing_date" | "unsubmitted" | "in_review" | "ok" | "done";

export interface DueRow {
  tx: Transaction;
  point: ReviewPoint;
  /** ISO date review must be complete by (closing − lead days); undefined when the deal has no closing date. */
  due?: string;
  /** Days from now to the due date (negative = past). */
  daysLeft?: number;
  state: DueState;
  /** Past the due date and the review isn't done. */
  late: boolean;
  /** An open nudge task exists for this deal. */
  nudged: boolean;
}

export const DEFAULT_REVIEW_LEAD_DAYS = 3;
export const reviewPointOf = (data: AppData, officeId: string): ReviewPoint => data.settings.reviewPoint?.[officeId] ?? "submission";
export const reviewLeadDays = (data: AppData) => data.settings.reviewLeadDays ?? DEFAULT_REVIEW_LEAD_DAYS;

/**
 * The date review must be done by. Office point "submission": the lead days before closing (the file is reviewed
 * once submitted, and the submission has to leave time). Office point "funding": the closing date itself (review
 * happens on executed documents when the file pays out, Gong call 35), so a file is late only once it has closed
 * unreviewed. Critic X1: the point changes the date and the late rule, not just a label.
 */
export function reviewDueDate(tx: Transaction, data: AppData): string | undefined {
  if (!tx.closingDate) return undefined;
  const point = reviewPointOf(data, tx.officeId);
  return (point === "funding" ? tx.closingDate : addDays(tx.closingDate, -reviewLeadDays(data))).slice(0, 10);
}

const reviewDone = (tx: Transaction) =>
  tx.lane === "approved" || Boolean(tx.filedAt) || tx.status === "closed";

/** One row per active deal that still needs review, with where it stands against its due date. */
export function dueRow(tx: Transaction, data: AppData): DueRow {
  const point = reviewPointOf(data, tx.officeId);
  const due = reviewDueDate(tx, data);
  const daysLeft = due ? daysBetween(data.now.slice(0, 10), due) : undefined;
  // Critic X4: a nudge counts whatever its done state (one per deal), so the button never reappears.
  const nudged = data.tasks.some((t) => t.nudge && t.txId === tx.id);
  let state: DueState;
  if (reviewDone(tx)) state = "done";
  else if (!tx.closingDate) state = "no_closing_date";
  else if (tx.lane === "none" || tx.lane === "submission_required" || tx.lane === "needs_correction") state = "unsubmitted";
  else if (tx.lane === "pending_review") state = "in_review";
  else state = "ok";
  const late = state !== "done" && daysLeft !== undefined && daysLeft < 0;
  return { tx, point, ...(due ? { due } : {}), ...(daysLeft !== undefined ? { daysLeft } : {}), state, late, nudged };
}

/**
 * Deals whose review is still open, nearest due date first; deals with no closing date last (they can't be
 * placed, which is itself the finding: the agent never built the file). Closed, released, filed and approved
 * files are out.
 */
export function dueRows(data: AppData, officeId?: string | "all"): DueRow[] {
  return data.transactions
    .filter((t) => t.status === "active" && !t.filedAt && (!officeId || officeId === "all" || t.officeId === officeId))
    .map((t) => dueRow(t, data))
    .filter((r) => r.state !== "done")
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.tx.address.localeCompare(b.tx.address));
}

export function dueSummary(rows: DueRow[], withinDays = 7) {
  return {
    late: rows.filter((r) => r.late).length,
    dueSoon: rows.filter((r) => !r.late && r.daysLeft !== undefined && r.daysLeft <= withinDays).length,
    unsubmittedSoon: rows.filter((r) => r.state === "unsubmitted" && r.daysLeft !== undefined && r.daysLeft <= withinDays).length,
    noClosingDate: rows.filter((r) => r.state === "no_closing_date").length,
  };
}

// ---------------------------------------------------------------- H2 · reviewer load
/** People who may review documents in this office (role default or per-office approve grant). */
export const reviewersFor = (data: AppData, officeId: string): Person[] =>
  data.people.filter((p) => !p.inactive && p.role !== "agent" && canIn(p, "doc.review", officeId));

/**
 * The reviewer a pending file is assigned to, if the assignment is still valid (critic P1: the stored id is
 * re-checked against the grants every time; a revoked grant or an offboarded person makes the file unassigned).
 */
export function assignedReviewer(tx: Transaction, data: AppData): Person | undefined {
  if (!tx.reviewerId) return undefined;
  const p = data.people.find((x) => x.id === tx.reviewerId && !x.inactive);
  return p && canIn(p, "doc.review", tx.officeId) ? p : undefined;
}

const pendingFiles = (data: AppData) => data.transactions.filter((t) => t.lane === "pending_review" && t.status === "active");

export interface LoadRow {
  person: Person;
  /** Pending files assigned to this person. */
  open: number;
  /** Days the oldest of them has waited since submission. */
  oldestWaitingDays: number;
  offices: string[];
}

/** Open files per reviewer, heaviest first. Offices filter which reviewers and which files count. */
export function reviewerLoad(data: AppData, officeId?: string | "all"): LoadRow[] {
  const offices = officeId && officeId !== "all" ? [officeId] : data.offices.map((o) => o.id);
  const people = data.people.filter((p) => !p.inactive && p.role !== "agent" && offices.some((o) => canIn(p, "doc.review", o)));
  const files = pendingFiles(data).filter((t) => offices.includes(t.officeId));
  return people
    .map((person): LoadRow => {
      const mine = files.filter((t) => assignedReviewer(t, data)?.id === person.id);
      const oldest = mine.reduce((m, t) => Math.max(m, t.submittedAt ? daysBetween(t.submittedAt, data.now) : 0), 0);
      return { person, open: mine.length, oldestWaitingDays: oldest, offices: offices.filter((o) => canIn(person, "doc.review", o)) };
    })
    .sort((a, b) => b.open - a.open || b.oldestWaitingDays - a.oldestWaitingDays || a.person.name.localeCompare(b.person.name));
}

/** Pending files with no valid assignee (nobody may review in that office, or the grant went away). */
export const unassignedPending = (data: AppData, officeId?: string | "all") =>
  pendingFiles(data).filter((t) => (!officeId || officeId === "all" || t.officeId === officeId) && !assignedReviewer(t, data));

/**
 * Who gets the next submission in an office: the reviewer with the fewest open files (counted across offices),
 * ties by name. Candidates are the people canIn(doc.review) says may review in that office: role defaults
 * (compliance reviewers cover every office) plus per-office approve grants (critic P8). Never the deal's own
 * agent, and never anyone who uploaded into the file (they can't approve their own work; critic X13).
 */
export function pickReviewer(data: AppData, tx: Transaction): Person | undefined {
  const open = new Map<string, number>();
  for (const t of pendingFiles(data)) {
    const r = assignedReviewer(t, data);
    if (r) open.set(r.id, (open.get(r.id) ?? 0) + 1);
  }
  const uploaders = new Set(data.documents.filter((d) => d.txId === tx.id).map((d) => d.uploadedBy));
  const candidates = reviewersFor(data, tx.officeId).filter((p) => p.id !== tx.agentId && !uploaders.has(p.id));
  // The broker is the last resort: with two-tier review they do the final step, and with one tier the point of
  // the assignment is to keep files off the broker's desk (decided explicitly per critic P8).
  const staff = candidates.filter((p) => p.role !== "broker");
  return (staff.length ? staff : candidates).sort((a, b) => (open.get(a.id) ?? 0) - (open.get(b.id) ?? 0) || a.name.localeCompare(b.name))[0];
}

// ---------------------------------------------------------------- H3 · next action
export type NextKind = "correct" | "wait" | "document" | "step" | "answer" | "submit";
export interface NextAction {
  kind: NextKind;
  title: string;
  /** Why this applies (the condition or phase that switched it on, the reviewer's note). */
  because: string;
  ruleId?: string;
  itemId?: string;
  docId?: string;
  /** How many other open items sit behind this one. */
  remaining: number;
}

const becauseOf = (rule: RuleItem) =>
  rule.when ? (CONDITION_BECAUSE[rule.when] ?? rule.when) : rule.source === "agent" ? "Your own item" : `${PHASE_LABEL[rule.phase]} item`;

/**
 * The one thing the agent should do next on this deal. Order (critic P11): clear a rejection → wait on a pending
 * exemption → the first required document due now → the first required step due now → set the closing date →
 * submit. Null when nothing is open. Pure: upload / tick / submit go through the existing actions.
 */
export function nextAction(tx: Transaction, data: AppData, strict: boolean): NextAction | null {
  if (tx.status !== "active" || tx.filedAt) return null;
  const reqs = computeRequirements(tx, data, strict);
  const steps = checklistFor(tx, data).filter((c) => c.due && checklistLevel(c.item) === "required" && !c.done);
  const denied = reqs.filter((r) => r.status === "denied");
  const waiting = reqs.filter((r) => r.status === "exemption_requested");
  const docs = reqs.filter((r) => r.status === "required_now");
  const open = denied.length + docs.length + steps.length;
  const remaining = (n: number) => Math.max(0, open - n);
  if (denied[0]) {
    const d = denied[0].docs.at(-1);
    return {
      kind: "correct",
      title: `Fix and re-upload: ${denied[0].rule.title}`,
      because: d?.reviewNote ? `Reviewer: ${d.reviewNote}` : "A reviewer rejected it",
      ruleId: denied[0].rule.id,
      ...(d ? { docId: d.id } : {}),
      remaining: remaining(1),
    };
  }
  if (!docs.length && !steps.length && waiting[0])
    return { kind: "wait", title: `Waiting on compliance: exemption for ${waiting[0].rule.title}`, because: waiting[0].exemption?.reason ?? "", ruleId: waiting[0].rule.id, remaining: 0 };
  if (docs[0])
    return { kind: "document", title: `Upload: ${docs[0].rule.title}`, because: becauseOf(docs[0].rule), ruleId: docs[0].rule.id, remaining: remaining(1) };
  if (steps[0])
    return { kind: "step", title: `Do: ${steps[0].item.title}`, because: steps[0].item.when ? (CONDITION_BECAUSE[steps[0].item.when] ?? "") : `${PHASE_LABEL[steps[0].item.phase]} step`, itemId: steps[0].item.id, remaining: remaining(1) };
  if (!tx.closingDate && tx.phase !== "start")
    return { kind: "answer", title: "Set the closing date", because: "Review is scheduled from it", remaining: 0 };
  if (strict && !tx.locked && tx.lane !== "pending_review" && submissionWindowOpen(tx) && !tx.answerCheck)
    return { kind: "submit", title: "Submit the file for review", because: "Everything required now is on file", remaining: 0 };
  return null;
}

/** For the agent's Home: the next action on each of their active deals, soonest closing first. */
export function nextActions(data: AppData, agentId: string, strict: boolean, limit = 3) {
  return data.transactions
    .filter((t) => t.agentId === agentId && t.status === "active" && !t.filedAt)
    .sort((a, b) => (a.closingDate ?? "9").localeCompare(b.closingDate ?? "9"))
    .map((tx) => ({ tx, next: nextAction(tx, data, strict) }))
    .filter((x): x is { tx: Transaction; next: NextAction } => Boolean(x.next))
    .slice(0, limit);
}

// ---------------------------------------------------------------- H4 · standing waivers
export { activeWaivers, derivedExemption, standingWaiverFor } from "./requirements";

export interface WaiverSuggestion {
  ruleId: string;
  when: ConditionKey;
  officeId: string;
  /** Distinct deals on which the item was exempted under this condition. */
  deals: number;
  /** Distinct people who asked. */
  requesters: number;
}

/**
 * Where the same item keeps getting exempted on deals sharing a condition (critic P13: at least two deals and
 * two requesters, or three deals; pairs already covered by an active waiver are left out).
 */
export function suggestStandingWaivers(data: AppData): WaiverSuggestion[] {
  const acc = new Map<string, { deals: Set<string>; requesters: Set<string> }>();
  // Critic X5: a condition explains the exemptions only if it is not simply true of most deals in that office
  // (financing is near-universal; an HOA or land is not). Share of the office's deals of the same type and side.
  const rare = (officeId: string, k: string, type: string, side: string) => {
    const peers = data.transactions.filter((t) => t.officeId === officeId && t.type === type && t.side === side);
    const withIt = peers.filter((t) => (t.linkedTxId ? { ...t.conditions, inHouse: true } : t.conditions)[k as ConditionKey]).length;
    return peers.length > 0 && withIt / peers.length <= 0.5;
  };
  for (const tx of data.transactions) {
    for (const e of tx.exemptions) {
      if (e.state !== "granted" || e.standingId || !e.requestedBy) continue;
      const cond = tx.linkedTxId ? { ...tx.conditions, inHouse: true } : tx.conditions;
      for (const [k, on] of Object.entries(cond)) {
        if (!on || !rare(tx.officeId, k, tx.type, tx.side)) continue;
        const key = `${e.ruleId}|${k}|${tx.officeId}`;
        const a = acc.get(key) ?? { deals: new Set(), requesters: new Set() };
        a.deals.add(tx.id);
        a.requesters.add(e.requestedBy);
        acc.set(key, a);
      }
    }
  }
  const covered = new Set(activeWaivers(data).flatMap((w) => [`${w.ruleId}|${w.when}|${w.officeId}`, ...(w.officeId === "all" ? data.offices.map((o) => `${w.ruleId}|${w.when}|${o.id}`) : [])]));
  return [...acc.entries()]
    .filter(([key, a]) => !covered.has(key) && ((a.deals.size >= 2 && a.requesters.size >= 2) || a.deals.size >= 3))
    .map(([key, a]) => {
      const [ruleId, when, officeId] = key.split("|") as [string, ConditionKey, string];
      return { ruleId, when, officeId, deals: a.deals.size, requesters: a.requesters.size };
    })
    .sort((a, b) => b.deals - a.deals);
}

/** Requirements on a deal that a standing waiver currently covers (for the deal page chip and the tests). */
export const standingOn = (reqs: Requirement[]) => reqs.filter((r) => r.status === "exempt" && r.exemption?.standingId);
