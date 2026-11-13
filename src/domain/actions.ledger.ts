/** Run 8 writes: a correction after a payout was posted (simulated ledger). Permission is checked here, on the deal's office. */
import { update } from "./store";
import { canIn } from "./permissions";
import { centsText, correctionProblem, DEDUCTIONS, standing } from "./ledger";
import type { DeductionKind } from "./types";

export type LedgerRes = { ok: true; id: string } | { ok: false; error: string };

export function correctPosting(txId: string, input: { kind: DeductionKind; cents: number; reason: string }): LedgerRes {
  let res: LedgerRes = { ok: false, error: "Not allowed." };
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const actor = s.data.people.find((p) => p.id === s.session.actorId && !p.inactive);
    if (!tx || !actor || !canIn(actor, "stage.funding", tx.officeId)) { res = { ok: false, error: "Only someone who posts payouts for this office can correct one." }; return; }
    const problem = correctionProblem(s.data, tx, input.kind, input.cents, input.reason);
    if (problem) { res = { ok: false, error: problem }; return; }
    const n = (s.data.ledgerCorrections ??= []).filter((c) => c.txId === txId).length + 1;
    const id = `corr-${txId}-${n}`;
    s.data.ledgerCorrections.push({ id, txId, at: s.data.now, by: actor.id, kind: input.kind, cents: input.cents, reason: input.reason.trim() });
    // A correction is allowed on a filed (locked) deal on purpose: figures change after the file is closed.
    const net = standing(s.data, tx)!.agentNetCents;
    tx.history.push({ at: s.data.now, by: actor.id, text: `Posted payout corrected (simulated ledger): ${DEDUCTIONS[input.kind]} ${centsText(Math.abs(input.cents))}; entry reversed and replaced; agent net now ${centsText(net)}. Reason: ${input.reason.trim()}` });
    res = { ok: true, id };
  });
  return res;
}
