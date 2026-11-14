/**
 * Run 8 writes: a correction after a payout was posted (simulated ledger). Permission is checked here, on the deal's office.
 * Run 9: three kinds (fee deduction, wrong plan applied, cap position was wrong). A split or cap correction also appends
 * an adjustment to the cap ledger and tells the agent and the managing broker the difference against what was approved.
 * Nobody approves or corrects their own payout.
 */
import { update } from "./store";
import { canIn } from "./permissions";
import { capAdjustmentText, centsText, DEDUCTIONS, differenceText, isFee, NOT_BUILT_COLLECT, OWN_PAYOUT, resolveCorrection, standing, type CorrectionInput } from "./ledger";

export type LedgerRes = { ok: true; id: string } | { ok: false; error: string };
export type { CorrectionInput };

export function correctPosting(txId: string, input: CorrectionInput): LedgerRes {
  let res: LedgerRes = { ok: false, error: "Not allowed." };
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const actor = s.data.people.find((p) => p.id === s.session.actorId && !p.inactive);
    // Run 9: the paid agent never corrects their own payout, whatever roles they hold.
    if (tx && actor && tx.agentId === actor.id) { res = { ok: false, error: `${OWN_PAYOUT}.` }; return; }
    if (!tx || !actor || !canIn(actor, "stage.funding", tx.officeId)) { res = { ok: false, error: "Only someone who posts payouts for this office can correct one." }; return; }
    const r = resolveCorrection(s.data, tx, input);
    if (!r.ok) { res = { ok: false, error: r.error }; return; }
    const now = s.data.now;
    const reason = input.reason.trim();
    const n = (s.data.ledgerCorrections ??= []).filter((c) => c.txId === txId).length + 1;
    const id = `corr-${txId}-${n}`;
    s.data.ledgerCorrections.push({ id, txId, at: now, by: actor.id, reason, ...r.fields });
    // The cap ledger is appended to, never edited: a correcting line, effective when the payout was first posted.
    if (r.cap) {
      (s.data.capLedger ??= []).push({
        id: `capadj-${id}`, kind: "adjustment", correctionId: id, agentId: r.cap.agentId, txId, label: `Correction: ${tx.address}`,
        at: r.cap.effectiveAt, effectiveAt: r.cap.effectiveAt, recordedAt: now, gross: r.cap.gross,
        plannedShare: r.cap.plannedCents / 100, brokerageShare: r.cap.shareDiffCents / 100, cutToRemainder: r.cap.cut,
        remainingAfter: r.cap.remainingAfterCents / 100, by: actor.id,
        ...(r.cap.positionFixCents ? { positionFix: r.cap.positionFixCents / 100 } : {}),
      });
    }
    // A correction is allowed on a filed (locked) deal on purpose: figures change after the file is closed.
    const e = standing(s.data, tx)!;
    const net = centsText(e.agentNetCents);
    if (isFee(r.fields)) {
      tx.history.push({ at: now, by: actor.id, text: `Posted payout corrected (simulated ledger): ${DEDUCTIONS[r.fields.kind]} ${centsText(Math.abs(r.fields.cents))}; entry reversed and replaced; agent net now ${net}. Reason: ${reason}` });
    } else {
      const f = r.fields;
      const what = f.kind === "split"
        ? `wrong plan applied; the brokerage's share worked out under ${f.plan} (plan on the agent's record unchanged)`
        : `cap position was wrong; cap paid before this deal ${centsText(f.wasPaidBeforeCents)} corrected to ${centsText(f.capPaidBeforeCents)}`;
      const diff = differenceText(e.vsApprovedCents!, e.netChangeCents!);
      const capText = e.capAdjustment ? ` ${capAdjustmentText(e.capAdjustment)}.` : "";
      tx.history.push({ at: now, by: actor.id, text: `Posted payout corrected (simulated ledger): ${what}; share ${centsText(f.fromShareCents)} to ${centsText(f.shareCents)}; entry reversed and replaced; agent net now ${net}. ${diff}. ${NOT_BUILT_COLLECT}.${capText} Reason: ${reason}` });
      // The same notice mechanism the cap notice uses: a task for the agent and one for the managing broker.
      const agent = s.data.people.find((p) => p.id === tx.agentId);
      const broker = s.data.people.find((p) => p.role === "broker" && !p.inactive);
      for (const to of [...new Set([agent?.id, broker?.id].filter((x): x is string => Boolean(x)))])
        s.data.tasks.push({
          id: `task-${id}-${to}`,
          title: to === agent?.id ? `Your payout on ${tx.ref} was corrected` : `${agent?.name ?? "An agent"}'s payout on ${tx.ref} was corrected`,
          detail: `${tx.address}: share ${centsText(f.fromShareCents)} to ${centsText(f.shareCents)}, net now ${net}. ${diff}. ${NOT_BUILT_COLLECT}. Simulated ledger: nothing was sent to an accounting system. Reason: ${reason}`,
          source: "notice", assigneeId: to, fromId: actor.id, txId: tx.id, due: now, done: false, createdAt: now,
        });
    }
    res = { ok: true, id };
  });
  return res;
}
