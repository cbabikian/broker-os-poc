import { nextStage } from "./actions";
import { can, canIn } from "./permissions";
import type { AppData, Notice, Person, Promo, Task, Transaction } from "./types";

/** What this person can act on next: reviewers approve/confirm, office managers fund/file. */
export function actionableFor(tx: Transaction, actor: Person) {
  if (tx.lane === "pending_review")
    return tx.reviewStep === "broker" ? can(actor, "review.final") : canIn(actor, "doc.review", tx.officeId);
  if (tx.lane === "approved") {
    const next = nextStage(tx.stages);
    return next ? can(actor, `stage.${next}`) : false;
  }
  return false;
}

/** Everyone a notice targets, by office and role. */
export const audienceOf = (data: AppData, n: Notice) =>
  data.people.filter(
    (p) =>
      (n.audience.officeIds === "all" || n.audience.officeIds.includes(p.officeId)) &&
      (n.audience.roles === "all" || n.audience.roles.includes(p.role)),
  );

/**
 * Banners this person should see on Home: in date, not paused, targeted at their office and role,
 * not hidden by them in the last 7 days, and Lone Wolf offers only if the brokerage allows them.
 * Brokerage notices come first, then vendors, then Lone Wolf.
 */
export function promosFor(
  data: AppData,
  person: Person,
  hidden: Record<string, string> = {},
): Promo[] {
  // Agents only, and not former agents or recruits still onboarding (critic P9, P15).
  if (person.role !== "agent" || person.inactive) return [];
  if (data.recruits.some((r) => r.personId === person.id && r.status === "open")) return [];
  const t = new Date(data.now).getTime();
  const week = 7 * 86400000;
  const order = { brokerage: 0, vendor: 1, lonewolf: 2 } as const;
  return data.promos
    .filter((p) => !p.paused)
    .filter((p) => p.source !== "lonewolf" || data.settings.lonewolfPromos)
    .filter((p) => p.source !== "vendor" || data.settings.vendorPromos)
    .filter((p) => new Date(p.start).getTime() <= t && new Date(p.end).getTime() >= t)
    .filter((p) => p.audience.officeIds === "all" || p.audience.officeIds.includes(person.officeId))
    .filter((p) => p.audience.roles === "all" || p.audience.roles.includes(person.role))
    .filter((p) => !hidden[p.id] || t - new Date(hidden[p.id]!).getTime() > week)
    .sort((a, b) => order[a.source] - order[b.source]);
}

// ---------- 4a (C): rejections as owned tasks ----------
export type RejectionState = "open" | "overdue" | "escalated" | "resolved";
export interface RejectionRow {
  task: Task;
  state: RejectionState;
  /** Hours from rejection to resolution (resolved) or to now (open). */
  hours: number;
}

const hoursBetween = (a: string, b: string) => Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 36e5));

/** Every rejection task (source "review" with a document), newest first, with its state and time-to-resolution. */
export function rejectionRows(data: AppData, officeId?: string): RejectionRow[] {
  const txOffice = new Map(data.transactions.map((t) => [t.id, t.officeId]));
  return data.tasks
    .filter((t) => t.source === "review" && (t.docId || t.ruleId) && !t.title.startsWith("Escalated:"))
    .filter((t) => !officeId || officeId === "all" || txOffice.get(t.txId ?? "") === officeId)
    .map((task): RejectionRow => {
      const state: RejectionState = task.done
        ? "resolved"
        : task.escalatedAt || (task.escalateAt && task.escalateAt <= data.now)
          ? "escalated"
          : task.due && task.due < data.now
            ? "overdue"
            : "open";
      return { task, state, hours: hoursBetween(task.createdAt, task.resolvedAt ?? data.now) };
    })
    .sort((a, b) => b.task.createdAt.localeCompare(a.task.createdAt));
}

/** Median hours to resolution over resolved rejections (what the reviewer queue reports). */
export function medianResolutionHours(rows: RejectionRow[]): number | null {
  const done = rows.filter((r) => r.state === "resolved").map((r) => r.hours).sort((a, b) => a - b);
  if (!done.length) return null;
  const mid = Math.floor(done.length / 2);
  return done.length % 2 ? done[mid]! : Math.round((done[mid - 1]! + done[mid]!) / 2);
}

/** 4b (E): with the AI licence on, AI-cleared documents come first so clean paper is cleared in volume. */
export function aiClearedFirst<T extends { d: { aiPre?: { verdict: string; outcome?: unknown } } }>(rows: T[], on: boolean): T[] {
  if (!on) return rows;
  // A clear verdict the reviewer set aside ("I'll decide myself") is no longer cleared (critic R17).
  const rank = (r: T) => (!r.d.aiPre ? 1 : r.d.aiPre.verdict === "clear" && !r.d.aiPre.outcome ? 0 : 2);
  return [...rows].sort((a, b) => rank(a) - rank(b));
}
