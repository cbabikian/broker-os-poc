/**
 * Run 8: the ledger entry each posted payout would create, and corrections after posting. SIMULATED: nothing is sent
 * to QuickBooks or Back Office from this prototype; figures are the mocked CDA's, frozen when the payout was posted.
 * A correction never edits an entry: it reverses it and posts a replacement, with who, when and why.
 * Run 9: a correction is a fee deduction, the plan that should have applied, or the corrected cap position; the
 * replacement shows which line changed, the cap-ledger adjustment and the difference against what was approved.
 */
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Btn, Card, Chip, PersonChip } from "@/components/kit";
import { correctPosting } from "@/domain/actions";
import { paidBeforeCents } from "@/domain/cap";
import { personOf, relDay } from "@/domain/format";
import {
  capAdjustmentText, centsText, CORRECTION_KINDS, DEDUCTIONS, differenceText, ledgerDeals, ledgerFor, needsCorrection, NOT_BUILT_COLLECT, NOT_BUILT_FEE, splitPlanChoices,
  OWN_PAYOUT, resolveCorrection, TARGET_LABEL, type CorrectionInput, type LedgerEntry,
} from "@/domain/ledger";
import { canIn, visibleTransactions } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import type { DeductionKind, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

/** Build critic X1: ledger amounts are cents and are shown to the cent, so the net always matches the lines. */
const dollars = centsText;
const KIND_LABEL: Record<LedgerEntry["kind"], string> = { posting: "Posted", reversal: "Reversal", replacement: "Replacement" };
type Kind = keyof typeof CORRECTION_KINDS;
const field = "rounded border border-border bg-surface px-2 py-1 text-sm";

function Entry({ e }: { e: LedgerEntry }) {
  const data = useData();
  const c = e.correction;
  const moved = e.kind === "replacement" && c && (c.kind === "split" || c.kind === "cap") ? c : null;
  return (
    <div className={`rounded-lg border border-border p-3 text-sm ${e.superseded ? "opacity-60" : ""}`} data-ledger-entry={e.kind} data-superseded={e.superseded ? "yes" : "no"}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={e.kind === "reversal" ? "warn" : e.superseded ? "muted" : "ok"}>{KIND_LABEL[e.kind]}{e.superseded ? " · reversed" : ""}</Chip>
        <span className="text-xs text-muted-foreground">would post to {TARGET_LABEL[e.target]} · {relDay(data.now, e.at)} · by {personOf(data, e.by)?.name ?? e.by}</span>
      </div>
      {c && <p className="mt-1 text-xs">Why: {c.reason}</p>}
      <table className="mt-2 w-full text-[13px]">
        <tbody>
          <tr><td>Gross commission</td><td className="text-right tabular-nums">{dollars(e.grossCents)}</td></tr>
          {e.lines.map((l, i) => (
            <tr key={i} className={l.changed ? "bg-warn-soft/50 font-medium" : ""} data-line-changed={l.changed ? "yes" : undefined}>
              <td className="text-muted-foreground">{e.kind === "reversal" ? "" : "− "}{l.label} → {l.to}{l.changed && <> <Chip tone="warn">Changed</Chip></>}</td>
              <td className="text-right tabular-nums">{dollars(l.cents)}</td>
            </tr>
          ))}
          <tr className="border-t border-border font-semibold"><td>Agent net</td><td className="text-right tabular-nums" data-ledger-net>{dollars(e.agentNetCents)}</td></tr>
        </tbody>
      </table>
      {moved && (
        <div className="mt-2 space-y-0.5 text-xs" data-correction-kind={moved.kind}>
          <p>
            {moved.kind === "split"
              ? <>Share worked out under <b>{moved.plan}</b>: {dollars(moved.fromShareCents)} to {dollars(moved.shareCents)}. Plan on the agent's record unchanged.</>
              : <>Cap paid before this deal: {dollars(moved.wasPaidBeforeCents)} corrected to {dollars(moved.capPaidBeforeCents)}. Share taken: {dollars(moved.fromShareCents)} to {dollars(moved.shareCents)}.</>}
          </p>
          {e.capAdjustment
            ? <p data-cap-adjustment>{capAdjustmentText(e.capAdjustment)}. Recorded {relDay(data.now, e.capAdjustment.recordedAt ?? e.at)}; no earlier line was edited.</p>
            : <p className="text-muted-foreground">Cap ledger: no adjustment. This payout was not posted against a cap.</p>}
          <p className="font-medium" data-difference>{differenceText(e.vsApprovedCents ?? 0, e.netChangeCents ?? 0)}</p>
          <p className="text-muted-foreground">{NOT_BUILT_COLLECT.replace(": Not built", ":")} <b>Not built</b>. The agent and the managing broker each got a task with this amount.</p>
        </div>
      )}
    </div>
  );
}

function CorrectForm({ tx }: { tx: Transaction }) {
  const data = useData();
  // Build critic X2 (run 9): plans with another transaction fee are left out; one line below says why.
  const { offered: plans, leftOut } = splitPlanChoices(data, tx);
  const paidBefore = paidBeforeCents(data, tx.id);
  const [kind, setKind] = useState<Kind>("fee");
  const [fee, setFee] = useState<DeductionKind>("courier");
  const [amount, setAmount] = useState("50.00");
  const [plan, setPlan] = useState(plans[0]?.name ?? "");
  const [paid, setPaid] = useState(paidBefore === null ? "" : (paidBefore / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const toCents = (v: string) => Math.round(Number(v) * 100);
  const input = (): CorrectionInput =>
    kind === "fee" ? { kind: fee, cents: fee === "returned" ? -Math.abs(toCents(amount)) : Math.abs(toCents(amount)), reason }
      : kind === "split" ? { kind: "split", plan, reason }
        : { kind: "cap", capPaidBeforeCents: toCents(paid), reason };
  // What the correction would do, worked out by the same function that records it (a reason is not needed to preview).
  const preview = kind === "fee" ? null : resolveCorrection(data, tx, { ...input(), reason: reason.trim().length >= 5 ? reason : "preview only" });
  const save = () => {
    const r = correctPosting(tx.id, input());
    setError(r.ok ? null : r.error);
    if (r.ok) setReason("");
  };
  return (
    <div className="mt-3 rounded-lg bg-secondary p-3 text-sm" data-testid={`correct-${tx.id}`}>
      <p className="font-semibold">Correct this posting</p>
      <p className="text-xs text-muted-foreground">
        A fee, the plan that should have applied, or the cap position before this deal. The share is worked out, never typed.
        A second person's approval: <b>Not built</b>. Collecting from or paying the agent: <b>Not built</b>.
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="text-xs">What was wrong<br />
          <select className={field} value={kind} onChange={(e) => { setKind(e.target.value as Kind); setError(null); }} data-testid={`correct-kind-${tx.id}`}>
            {(Object.keys(CORRECTION_KINDS) as Kind[]).map((k) => <option key={k} value={k}>{CORRECTION_KINDS[k]}</option>)}
          </select>
        </label>
        {kind === "fee" && <>
          <label className="text-xs">Deduction<br />
            <select className={field} value={fee} onChange={(e) => setFee(e.target.value as DeductionKind)}>
              {(Object.keys(DEDUCTIONS) as DeductionKind[]).map((k) => <option key={k} value={k}>{DEDUCTIONS[k]}</option>)}
            </select>
          </label>
          <label className="text-xs">Amount ($)<br />
            <input className={`w-24 ${field}`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
        </>}
        {kind === "split" && (
          <label className="text-xs">Plan that should have applied<br />
            <select className={field} value={plan} onChange={(e) => setPlan(e.target.value)}>
              {plans.map((p) => <option key={p.name} value={p.name}>{p.name}{p.cap ? ` (${p.cap.label})` : ` (${p.brokeragePct}% to the brokerage, no cap)`}</option>)}
            </select>
          </label>
        )}
        {kind === "cap" && (
          <label className="text-xs">Cap paid before this deal ($)<br />
            <input className={`w-28 ${field}`} inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} disabled={paidBefore === null} />
          </label>
        )}
        <label className="min-w-[14rem] flex-1 text-xs">Why<br />
          <input className={`w-full ${field}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What changed, and where it says so" />
        </label>
        <Btn size="sm" onClick={save}>Reverse and replace</Btn>
      </div>
      {kind === "split" && <p className="mt-1 text-xs text-muted-foreground">Applies to this deal only. Plan on the agent's record unchanged.{leftOut.length ? ` ${NOT_BUILT_FEE} (${leftOut.map((p) => p.name).join(", ")}).` : ""}</p>}
      {kind === "cap" && <p className="mt-1 text-xs text-muted-foreground">{paidBefore === null ? "This payout was not posted against a cap." : `The cap ledger has ${dollars(paidBefore)} paid before this deal. Enter what it should have been, for example when an earlier closing was not counted.`}</p>}
      {preview && (preview.ok
        ? <p className="mt-1 text-xs" data-preview>Would change the brokerage's share from {dollars(preview.fields.kind === "split" || preview.fields.kind === "cap" ? preview.fields.fromShareCents : 0)} to {dollars(preview.fields.kind === "split" || preview.fields.kind === "cap" ? preview.fields.shareCents : 0)}.</p>
        : <p className="mt-1 text-xs text-muted-foreground" data-preview>{preview.error}</p>)}
      {error && <p className="mt-1 text-xs text-red-700" role="alert">{error}</p>}
    </div>
  );
}

export function LedgerPanel() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const deals = ledgerDeals(visibleTransactions(data, actor, client), actor);
  return (
    <section className="mt-6" data-testid="ledger-panel">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <BookOpen className="size-4" />
        <h2 className="text-base font-semibold">Entries for the books</h2>
        <Chip tone="warn">Simulated</Chip>
        <TraceTag id="ledger-posting" />
      </div>
      <p className="mb-3 max-w-3xl text-sm text-muted-foreground">
        What each approved payout would post to the brokerage's ledger. Nothing is sent to QuickBooks or Back Office from this prototype, and the figures are stand-ins for the accounting system's. The connection is in development.
      </p>
      {deals.length === 0 && <p className="text-sm text-muted-foreground">No entries yet. An entry appears here when a payout is approved in this demo; deals seeded as already paid have none.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {deals.map((t) => {
          const entries = ledgerFor(data, t);
          const flag = needsCorrection(data, t);
          return (
            <div key={t.id} id={`ledger-${t.id}`} data-walk-anchor={`ledger-${t.id}`}>
              <Card title={t.address} action={<PersonChip person={personOf(data, t.agentId)} />}>
                {flag && <p className="mb-2 rounded-lg bg-warn-soft/50 px-2 py-1 text-xs font-medium" data-needs-correction>{flag.text}. An earlier payout of this agent was corrected; nothing here was changed for you.</p>}
                <div className="space-y-2">{entries.map((e) => <Entry key={e.id} e={e} />)}</div>
                {t.agentId === actor.id
                  ? <p className="mt-2 text-xs text-muted-foreground">{OWN_PAYOUT}.</p>
                  : canIn(actor, "stage.funding", t.officeId) ? <CorrectForm key={`${t.id}:${entries.length}:${paidBeforeCents(data, t.id)}`} tx={t} /> : <p className="mt-2 text-xs text-muted-foreground">Corrections are made by the staff who approve payouts for this office.</p>}
              </Card>
            </div>
          );
        })}
      </div>
    </section>
  );
}
