/**
 * Run 8: the ledger entry each posted payout would create, and corrections after posting. SIMULATED: nothing is sent
 * to QuickBooks or Back Office from this prototype; figures are the mocked CDA's, frozen when the payout was posted.
 * A correction never edits an entry: it reverses it and posts a replacement, with who, when and why.
 */
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Btn, Card, Chip, PersonChip } from "@/components/kit";
import { correctPosting } from "@/domain/actions";
import { personOf, relDay } from "@/domain/format";
import { centsText, DEDUCTIONS, ledgerDeals, ledgerFor, TARGET_LABEL, type LedgerEntry } from "@/domain/ledger";
import { canIn, visibleTransactions } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import type { DeductionKind, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

/** Build critic X1: ledger amounts are cents and are shown to the cent, so the net always matches the lines. */
const dollars = centsText;
const KIND_LABEL: Record<LedgerEntry["kind"], string> = { posting: "Posted", reversal: "Reversal", replacement: "Replacement" };

function Entry({ e }: { e: LedgerEntry }) {
  const data = useData();
  return (
    <div className={`rounded-lg border border-border p-3 text-sm ${e.superseded ? "opacity-60" : ""}`} data-ledger-entry={e.kind} data-superseded={e.superseded ? "yes" : "no"}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={e.kind === "reversal" ? "warn" : e.superseded ? "muted" : "ok"}>{KIND_LABEL[e.kind]}{e.superseded ? " · reversed" : ""}</Chip>
        <span className="text-xs text-muted-foreground">would post to {TARGET_LABEL[e.target]} · {relDay(data.now, e.at)} · by {personOf(data, e.by)?.name ?? e.by}</span>
      </div>
      {e.correction && <p className="mt-1 text-xs">Why: {e.correction.reason}</p>}
      <table className="mt-2 w-full text-[13px]">
        <tbody>
          <tr><td>Gross commission</td><td className="text-right tabular-nums">{dollars(e.grossCents)}</td></tr>
          {e.lines.map((l, i) => <tr key={i}><td className="text-muted-foreground">{e.kind === "reversal" ? "" : "− "}{l.label} → {l.to}</td><td className="text-right tabular-nums">{dollars(l.cents)}</td></tr>)}
          <tr className="border-t border-border font-semibold"><td>Agent net</td><td className="text-right tabular-nums" data-ledger-net>{dollars(e.agentNetCents)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function CorrectForm({ tx }: { tx: Transaction }) {
  const [kind, setKind] = useState<DeductionKind>("courier");
  const [amount, setAmount] = useState("50.00");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const n = Math.round(Number(amount) * 100);
    const r = correctPosting(tx.id, { kind, cents: kind === "returned" ? -Math.abs(n) : Math.abs(n), reason });
    setError(r.ok ? null : r.error);
    if (r.ok) setReason("");
  };
  return (
    <div className="mt-3 rounded-lg bg-secondary p-3 text-sm" data-testid={`correct-${tx.id}`}>
      <p className="font-semibold">Correct this posting</p>
      <p className="text-xs text-muted-foreground">Deductions that change the agent's net only. Split and cap corrections: <b>Not built</b>. A second person's approval: <b>Not built</b>.</p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="text-xs">Deduction<br />
          <select className="rounded border border-border bg-surface px-2 py-1 text-sm" value={kind} onChange={(e) => setKind(e.target.value as DeductionKind)}>
            {(Object.keys(DEDUCTIONS) as DeductionKind[]).map((k) => <option key={k} value={k}>{DEDUCTIONS[k]}</option>)}
          </select>
        </label>
        <label className="text-xs">Amount ($)<br />
          <input className="w-24 rounded border border-border bg-surface px-2 py-1 text-sm" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="min-w-[14rem] flex-1 text-xs">Why<br />
          <input className="w-full rounded border border-border bg-surface px-2 py-1 text-sm" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What changed, and where it says so" />
        </label>
        <Btn size="sm" onClick={save}>Reverse and replace</Btn>
      </div>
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
          return (
            <div key={t.id} id={`ledger-${t.id}`} data-walk-anchor={`ledger-${t.id}`}>
              <Card title={t.address} action={<PersonChip person={personOf(data, t.agentId)} />}>
                <div className="space-y-2">{entries.map((e) => <Entry key={e.id} e={e} />)}</div>
                {canIn(actor, "stage.funding", t.officeId) ? <CorrectForm tx={t} /> : <p className="mt-2 text-xs text-muted-foreground">Corrections are made by the staff who approve payouts for this office.</p>}
              </Card>
            </div>
          );
        })}
      </div>
    </section>
  );
}
