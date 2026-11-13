/**
 * Run 8 seed (story v2). Fictional data only. Runs after enrichPhase7. Data version 14.
 * One more closing for Farah (the form-to-ledger walk: her plan share is more than what is left on her cap), a frozen
 * posting on every deal that was already posted (plan critic P1), and an empty corrections list.
 */
import { postingSnapshot } from "./ledger";
import type { AppData, Transaction } from "./types";

export const WALK_LEDGER = "tx-w8-l";
export const STARTED_FROM = "Residential listing agreement, signed (Lone Wolf forms and e-signature: outside this prototype)";
const hoursAgo = (now: string, h: number) => new Date(new Date(now).getTime() - h * 3_600_000).toISOString();

export function enrichPhase8(d: AppData): AppData {
  d.version = 14;
  d.ledgerCorrections ??= [];
  const now = d.now;
  const template = d.transactions.find((t) => t.id === "tx-001");
  if (template && !d.transactions.some((t) => t.id === WALK_LEDGER)) {
    const tx: Transaction = structuredClone(template);
    Object.assign(tx, {
      id: WALK_LEDGER, ref: "SAT-L8", address: "1208 Larkspur Trail", city: "San Antonio", officeId: "sat", agentId: "farah",
      price: 300_000, commissionPct: 3, phase: "pre_closing", status: "active", lane: "submission_required", locked: false,
      closingDate: now.slice(0, 10), contractDate: hoursAgo(now, 24 * 28).slice(0, 10), scenario: "One deal, entered once",
      startedFrom: STARTED_FROM,
      stages: template.stages.map((s) => ({ id: s.id, done: false })), exemptions: [], changeRequests: [],
      history: [{ at: hoursAgo(now, 24 * 28), by: "farah", text: "Transaction started from the signed listing agreement" }],
    });
    delete tx.submittedAt; delete tx.reviewStep; delete tx.reviewerId; delete tx.funding; delete tx.filedAt;
    delete tx.closingCheck; delete tx.aiAmendment; delete tx.aiAnswers; delete tx.linkedTxId;
    d.transactions.push(tx);
    let n = 0;
    for (const doc of d.documents.filter((x) => x.txId === template.id && !x.generated)) {
      d.documents.push({
        ...structuredClone(doc), id: `${WALK_LEDGER}-doc-${n++}`, txId: WALK_LEDGER, uploadedBy: "farah",
        uploadedAt: hoursAgo(now, 24 * 2), review: "approved", reviewedBy: "grace", thread: [],
      });
    }
  }
  // Deals posted before this run get the entry they would have had, from the same figures the page shows.
  for (const t of d.transactions) {
    // Build critic X3: the seed has no such deal today (deals seeded as paid carry no payout request), so the panel
    // says so; this keeps saved or later-seeded posted deals consistent, with the person who approved the stage.
    if (t.funding?.postedAt && !t.funding.posting) t.funding.posting = postingSnapshot(d, t, t.stages.find((s) => s.id === "funding")?.by ?? "grace", t.funding.postedAt);
  }
  return d;
}
