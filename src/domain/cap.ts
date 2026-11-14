/**
 * 4a (D): commission cap tracking, an optional module (D11 is proposed, not decided; off by default).
 *
 * A cap ledger per agent, prorated by join date; each CDA recalculates the remaining cap and cuts the last
 * split to the remainder; the broker and agent are told when the cap is hit; agents see their own progress.
 * Money still lives in Back Office or QuickBooks: this is the rule and its explanation (Back Office support:
 * cap / fee-target disputes are about explainability). Evidence: VRS (600+ agents, hired a person to pull
 * reports; wants recalculation to the remainder and a notification), Gong call 41 (agents constantly ask where
 * they are on their cap), call 37 (graduated split with a cap a competitor couldn't configure), Melissa M3.
 */
import { seesPayoutLedger } from "./permissions";
import type { AppData, CapEntry, CapPlan, Person, Transaction } from "./types";

/** Gross commission on a deal (same mock the funding page uses). */
export const grossFor = (tx: Transaction) =>
  tx.type === "lease" ? tx.price * 0.5 : tx.price * (tx.commissionPct / 100);

/** Plan year = calendar year. A join-year cap is prorated by the months left in the year, join month included. */
export function proratedCap(plan: CapPlan, atIso: string): number {
  const year = new Date(atIso).getUTCFullYear();
  const joined = new Date(plan.joinedAt);
  if (joined.getUTCFullYear() !== year) return plan.cap;
  const monthsLeft = 12 - joined.getUTCMonth();
  return Math.round((plan.cap * monthsLeft) / 12);
}

const toCents = (n: number) => Math.round(n * 100);
/** Run 9: when a cap line counts. An adjustment counts at the original posting's time, not when it was written. */
export const effectiveAt = (e: CapEntry) => e.effectiveAt ?? e.at;
const yearOf = (iso: string) => new Date(iso).getUTCFullYear();
/** What one line adds to the cap paid, in cents: the share taken (or its correction) plus any position fix. */
export const capLineCents = (e: CapEntry) => toCents(e.brokerageShare) + toCents(e.positionFix ?? 0);

/** Brokerage percentage a plan name stands for (the mock CDA's rule): "70/30 split" takes 30. */
export const planPct = (plan?: string) => (plan?.startsWith("70") ? 30 : plan?.startsWith("80") ? 20 : plan?.startsWith("90") ? 10 : 0);

export interface PlanDef { name: string; brokeragePct: number; cap?: { cap: number; postCapPct: number; label: string } }
/** Run 9: the plans that exist in the data (the ones agents are on), for "the wrong plan was applied". */
export function plansIn(data: AppData): PlanDef[] {
  const out = new Map<string, PlanDef>();
  for (const p of data.people) {
    if (p.role !== "agent" || !p.plan) continue;
    const cur = out.get(p.plan) ?? { name: p.plan, brokeragePct: planPct(p.plan) };
    if (p.capPlan && !cur.cap) { cur.brokeragePct = p.capPlan.brokeragePct; cur.cap = { cap: p.capPlan.cap, postCapPct: p.capPlan.postCapPct, label: p.capPlan.label }; }
    out.set(p.plan, cur);
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The one place a share is worked out against a cap (run 9): used when a payout is approved, when a posted one is
 * corrected, and when later payouts are replayed. `cap` null means the plan has no cap. With a cap, the plan share
 * is rounded to the dollar (as the module always has) and cut to what is left; once the cap is met the post-cap
 * share applies.
 */
export function takeFor(plan: { brokeragePct: number; postCapPct: number; cap: number | null }, gross: number, paidBeforeCents: number) {
  if (plan.cap === null) {
    const plannedCents = Math.round((toCents(gross) * plan.brokeragePct) / 100);
    return { plannedCents, takenCents: plannedCents, cut: false, remainingBeforeCents: 0, remainingAfterCents: 0, hit: false };
  }
  const remainingBeforeCents = Math.max(0, toCents(plan.cap) - paidBeforeCents);
  const hit = remainingBeforeCents === 0;
  const plannedCents = Math.round(gross * ((hit ? plan.postCapPct : plan.brokeragePct) / 100)) * 100;
  const takenCents = hit ? plannedCents : Math.min(plannedCents, remainingBeforeCents);
  return { plannedCents, takenCents, cut: takenCents < plannedCents, remainingBeforeCents, remainingAfterCents: Math.max(0, remainingBeforeCents - takenCents), hit };
}

/** The agent's lines for one cap year, in the order they count: by effective time, then the order written. */
function yearLines(data: AppData, agentId: string, year: number): CapEntry[] {
  return (data.capLedger ?? [])
    .filter((e) => e.agentId === agentId && yearOf(effectiveAt(e)) === year)
    .sort((a, b) => effectiveAt(a).localeCompare(effectiveAt(b)));
}
/** The line a payout wrote when it was approved (never an adjustment). */
export const postedLine = (data: AppData, txId: string) => (data.capLedger ?? []).find((e) => e.txId === txId && e.kind !== "adjustment");
/** Every cap-ledger line for one deal: the posted line, then its adjustments. */
export const dealLines = (data: AppData, txId: string) => (data.capLedger ?? []).filter((e) => e.txId === txId);
/** What the cap ledger says was taken on a deal, in cents: the sum of its lines. Equals the split on its standing entry. */
export const dealShareCents = (data: AppData, txId: string) => dealLines(data, txId).reduce((n, e) => n + toCents(e.brokerageShare), 0);

/** The agent's deals in the cap year a deal was posted in, in posting order (time, then the order approved). */
export function postingOrder(data: AppData, agentId: string, year: number): string[] {
  return yearLines(data, agentId, year).filter((e) => e.kind !== "adjustment").map((e) => e.txId);
}

/**
 * Cap paid BEFORE a deal, as of its posting, in cents: every line of the deals posted earlier in the same cap year,
 * plus position fixes recorded on this deal. Null when the payout was not posted against a cap.
 */
export function paidBeforeCents(data: AppData, txId: string): number | null {
  const own = postedLine(data, txId);
  if (!own) return null;
  const year = yearOf(effectiveAt(own));
  const order = postingOrder(data, own.agentId, year);
  const before = new Set(order.slice(0, order.indexOf(txId)));
  return yearLines(data, own.agentId, year).reduce(
    (n, e) => n + (before.has(e.txId) ? capLineCents(e) : e.txId === txId ? toCents(e.positionFix ?? 0) : 0), 0);
}

export interface CapStatus {
  plan: CapPlan;
  cap: number;
  paid: number;
  remaining: number;
  /** 0–100 */
  pct: number;
  hit: boolean;
  hitAt?: string;
  entries: CapEntry[];
  /** Brokerage share that applies to the next dollar: the plan's pre-cap share, or the post-cap share once hit. */
  currentPct: number;
  /** Run 9: taken beyond the cap this year (after a correction; the later deals are flagged, never auto-corrected). */
  over: number;
}

/** Where an agent stands on their cap this plan year. Lines count by their effective time (run 9). */
export function capStatus(data: AppData, agentId: string, atIso = data.now): CapStatus | null {
  const agent = data.people.find((p) => p.id === agentId);
  if (!agent?.capPlan) return null;
  const entries = yearLines(data, agentId, yearOf(atIso));
  const cap = proratedCap(agent.capPlan, atIso);
  const total = entries.reduce((n, e) => n + capLineCents(e), 0) / 100;
  const paid = Math.min(cap, total);
  const remaining = Math.max(0, cap - paid);
  const hitEntry = remaining === 0 ? (entries.find((e) => e.remainingAfter === 0) ?? entries.at(-1)) : undefined;
  return {
    plan: agent.capPlan,
    cap,
    paid,
    remaining,
    pct: cap ? Math.min(100, Math.round((paid / cap) * 100)) : 100,
    hit: remaining === 0,
    ...(hitEntry ? { hitAt: hitEntry.at } : {}),
    entries,
    currentPct: remaining === 0 ? agent.capPlan.postCapPct : agent.capPlan.brokeragePct,
    over: Math.max(0, total - cap),
  };
}

export interface SplitPreview {
  gross: number;
  /** Share the plan would take without the cap. */
  planned: number;
  /** Share actually taken (cut to the remainder when the cap is close). */
  taken: number;
  cut: boolean;
  remainingBefore: number;
  remainingAfter: number;
  hitsCap: boolean;
}

/** What a CDA for this deal does to the agent's cap: the last split is cut to the remainder. */
export function splitForDeal(data: AppData, tx: Transaction, agent: Person | undefined): SplitPreview | null {
  if (!data.settings.capTracking || !agent?.capPlan) return null;
  const st = capStatus(data, agent.id);
  if (!st) return null;
  const gross = grossFor(tx);
  const t = takeFor({ ...agent.capPlan, cap: st.cap }, gross, toCents(st.paid));
  return {
    gross,
    planned: t.plannedCents / 100,
    taken: t.takenCents / 100,
    cut: t.cut,
    remainingBefore: st.remaining,
    remainingAfter: t.remainingAfterCents / 100,
    hitsCap: !st.hit && t.remainingAfterCents === 0,
  };
}

/** The offices a viewer may pick on the cap ledger page: the ones whose payout ledger they may see. */
export const capOffices = (data: AppData, viewer: Person) => data.offices.filter((o) => seesPayoutLedger(viewer, o.id));
/** Agents with a cap plan, with their status, for the funding team's ledger view. */
/**
 * Run 9 (build critic X11): with a viewer, the roster is scoped the way the payout ledger is: an agent sees only
 * their own cap, staff only the agents of offices whose payout ledger they may see.
 */
export function capRoster(data: AppData, officeId?: string, viewer?: Person) {
  return data.people
    .filter((p) => p.role === "agent" && !p.inactive && p.capPlan && (!officeId || officeId === "all" || p.officeId === officeId))
    .filter((p) => !viewer || p.id === viewer.id || seesPayoutLedger(viewer, p.officeId))
    .map((p) => ({ agent: p, status: capStatus(data, p.id)! }))
    .sort((a, b) => b.status.pct - a.status.pct);
}
