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
}

/** Where an agent stands on their cap this plan year. */
export function capStatus(data: AppData, agentId: string, atIso = data.now): CapStatus | null {
  const agent = data.people.find((p) => p.id === agentId);
  if (!agent?.capPlan) return null;
  const year = new Date(atIso).getUTCFullYear();
  const entries = (data.capLedger ?? [])
    .filter((e) => e.agentId === agentId && new Date(e.at).getUTCFullYear() === year)
    .sort((a, b) => a.at.localeCompare(b.at));
  const cap = proratedCap(agent.capPlan, atIso);
  const paid = Math.min(cap, Math.round(entries.reduce((n, e) => n + e.brokerageShare, 0)));
  const remaining = Math.max(0, cap - paid);
  const hitEntry = entries.find((e) => e.remainingAfter === 0);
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
  const planned = Math.round(gross * (st.currentPct / 100));
  const taken = st.hit ? planned : Math.min(planned, st.remaining);
  const remainingAfter = Math.max(0, st.remaining - taken);
  return {
    gross,
    planned,
    taken,
    cut: taken < planned,
    remainingBefore: st.remaining,
    remainingAfter,
    hitsCap: !st.hit && remainingAfter === 0,
  };
}

/** Agents with a cap plan, with their status, for the funding team's ledger view. */
export function capRoster(data: AppData, officeId?: string) {
  return data.people
    .filter((p) => p.role === "agent" && !p.inactive && p.capPlan && (!officeId || officeId === "all" || p.officeId === officeId))
    .map((p) => ({ agent: p, status: capStatus(data, p.id)! }))
    .sort((a, b) => b.status.pct - a.status.pct);
}
