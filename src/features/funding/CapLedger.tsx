import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { PiggyBank } from "lucide-react";
import { BrokerOSTag, Card, Chip, EmptyState, PersonChip, Select, Stat } from "@/components/kit";
import { capOffices, capRoster, capStatus, splitForDeal } from "@/domain/cap";
import { capLineNote, overCapText } from "@/domain/ledger";
import { money, officeOf, personOf, relDay, shortDate } from "@/domain/format";
import { useActor, useData } from "@/domain/store";
import type { Person, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { cn } from "@/lib/utils";

/** 4a (D): cap tracking. Phase 7 (D23): on by default in Broker OS, so the chip says that instead of "proposed".
 *  Run 9 (B): the decision id stays in this comment and in the trace; it is not shown on the product screen. */
export function ProposedTag() {
  return (
    <span className="inline-flex items-center gap-1">
      <Chip tone="muted">On by default</Chip>
      <TraceTag id="cap-tracking" />
    </span>
  );
}

export function CapBar({ pct, hit }: { pct: number; hit: boolean }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full", hit ? "bg-ok" : pct >= 80 ? "bg-warn" : "bg-brand")} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Funding team: every agent on a cap plan, where they stand, and the ledger behind it. */
export function CapLedgerView() {
  const data = useData();
  const actor = useActor();
  // Run 9 (build critic X11): only the offices whose payout ledger this person may see, and only their agents.
  const offices = capOffices(data, actor);
  const [office, setOffice] = useState<string>(offices.length === 1 ? offices[0]!.id : "all");
  const [open, setOpen] = useState<string | null>(null);
  const roster = capRoster(data, office, actor);
  const near = roster.filter((r) => !r.status.hit && r.status.pct >= 80).length;
  const capped = roster.filter((r) => r.status.hit).length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Agents on a cap plan" value={roster.length} />
        <Stat label="Within 20% of cap" value={near} tone={near ? "warn" : "default"} hint="next CDA may be cut to the remainder" />
        <Stat label="Capped this year" value={capped} tone={capped ? "ok" : "default"} hint="paying the post-cap share" />
        <Stat label="Taken toward caps" value={money(roster.reduce((n, r) => n + r.status.paid, 0))} hint="this plan year" />
      </div>
      <Card
        pad={false}
        title="Cap ledger"
        action={
          <span className="flex items-center gap-2">
            <Select label="Office" value={office} onChange={setOffice} options={[...(offices.length === 1 ? [] : [{ value: "all", label: offices.length === data.offices.length ? "All offices" : "All my offices" }]), ...offices.map((o) => ({ value: o.id, label: o.name }))]} />
            <ProposedTag />
            <BrokerOSTag />
          </span>
        }
      >
        <p className="border-b border-border px-4 py-2 text-xs text-muted-foreground">
          Each CDA recalculates the remaining cap and cuts the last split to the remainder; the broker and the
          agent are told when the cap is hit. A join-year cap is prorated by the months left in the year.
          Figures are the rule and its explanation, computed here from mocked CDA amounts; the money itself
          stays in Back Office or QuickBooks (simulated).
        </p>
        {roster.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No cap plans in this office" body="Cap plans come from Back Office; the demo gives five agents one." />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {roster.map(({ agent, status }) => (
              <li key={agent.id}>
                <button type="button" onClick={() => setOpen(open === agent.id ? null : agent.id)} className="flex w-full flex-wrap items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-secondary/40">
                  <PersonChip person={agent} sub={`${officeOf(data, agent.officeId)?.name} · ${status.plan.label}`} />
                  <span className="min-w-40 flex-1">
                    <CapBar pct={status.pct} hit={status.hit} />
                  </span>
                  <span className="w-44 text-right tabular-nums">
                    {money(status.paid)} of {money(status.cap)}
                  </span>
                  <Chip tone={status.hit ? "ok" : status.pct >= 80 ? "warn" : "muted"}>
                    {status.hit ? `Capped ${status.hitAt ? shortDate(status.hitAt) : ""}` : `${money(status.remaining)} to go`}
                  </Chip>
                  {status.cap !== status.plan.cap && <Chip tone="info">prorated (joined {shortDate(status.plan.joinedAt)})</Chip>}
                </button>
                {open === agent.id && (
                  <ul className="divide-y divide-border bg-secondary/20 text-xs">
                    {status.entries.length === 0 && <li className="px-6 py-2 text-muted-foreground">No CDA has posted for this agent this year.</li>}
                    {overCapText(status.over) && (
                      <li className="px-6 py-2 font-medium text-warn" data-testid="cap-over">{overCapText(status.over)}</li>
                    )}
                    {status.entries.map((e) => {
                      const tx = data.transactions.find((t) => t.id === e.txId);
                      const adj = capLineNote(data, e);
                      // Run 9 (merge): an adjustment is a correcting line, not a closing. It says so, with both dates.
                      if (adj) return (
                        <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-6 py-1.5" data-testid="cap-adjustment">
                          <Chip tone="info">{adj.chip}</Chip>
                          <span className="text-muted-foreground">{adj.dates}</span>
                          <span className="min-w-0 flex-1">
                            {tx ? (
                              <Link to="/transactions/$txId" params={{ txId: tx.id }} search={{}} className="text-primary hover:underline">
                                {tx.address}
                              </Link>
                            ) : (
                              <span>{e.label ?? e.txId}</span>
                            )}
                          </span>
                          <span className="tabular-nums">{adj.share}</span>
                          <span className="w-32 text-right text-muted-foreground">{money(e.remainingAfter)} left</span>
                          <span className="text-muted-foreground">by {personOf(data, e.by)?.name}</span>
                          {(adj.positionFix || adj.reason) && (
                            <span className="w-full text-muted-foreground">
                              {adj.positionFix ? `${adj.positionFix}. ` : ""}
                              {adj.reason ? `Reason: ${adj.reason}` : ""}
                            </span>
                          )}
                        </li>
                      );
                      return (
                        <li key={e.id} className="flex flex-wrap items-center gap-3 px-6 py-1.5">
                          <span className="w-24 text-muted-foreground">{shortDate(e.at)}</span>
                          <span className="min-w-0 flex-1">
                            {tx ? (
                              <Link to="/transactions/$txId" params={{ txId: tx.id }} search={{}} className="text-primary hover:underline">
                                {tx.address}
                              </Link>
                            ) : (
                              <span>{e.label ?? e.txId}</span>
                            )}{" "}
                            · gross {money(e.gross)}
                          </span>
                          <span className="tabular-nums">
                            brokerage {money(e.brokerageShare)}
                            {e.cutToRemainder ? ` (cut from ${money(e.plannedShare)})` : ""}
                          </span>
                          <span className="w-32 text-right text-muted-foreground">{money(e.remainingAfter)} left</span>
                          {e.remainingAfter === 0 && <Chip tone="ok">Cap met</Chip>}
                          <span className="text-muted-foreground">by {personOf(data, e.by)?.name}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/** On a funding card: what this CDA does to the agent's cap. */
export function CapEffect({ tx, agent }: { tx: Transaction; agent: Person | undefined }) {
  const data = useData();
  const split = splitForDeal(data, tx, agent);
  if (!split) return null;
  return (
    <p className="mt-1 rounded-lg bg-warn-soft/50 px-2 py-1 text-[11px]">
      <span className="font-medium">Cap:</span> {money(split.remainingBefore)} left before this CDA.{" "}
      {split.cut
        ? `Brokerage share cut to ${money(split.taken)} (plan share ${money(split.planned)}); the cap is met with this deal.`
        : split.hitsCap
          ? `Brokerage share ${money(split.taken)}; the cap is met exactly with this deal.`
          : split.remainingBefore === 0
            ? `Capped: post-cap share ${money(split.taken)}.`
            : `Brokerage share ${money(split.taken)}; ${money(split.remainingAfter)} left after.`}{" "}
      <ProposedTag />
    </p>
  );
}

/** Agent's Home: where they are on their cap (Gong call 41: the question they get a lot). */
export function CapProgressCard() {
  const data = useData();
  const actor = useActor();
  if (!data.settings.capTracking || actor.role !== "agent") return null;
  const st = capStatus(data, actor.id);
  if (!st) return null;
  return (
    <Card title="Your cap" action={<ProposedTag />}>
      <div className="flex items-center gap-3 text-sm">
        <PiggyBank className="size-5 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {st.hit ? "You've met your cap this year" : `${money(st.remaining)} to go on your ${st.plan.label}`}
          </span>
          <span className="block text-xs text-muted-foreground">
            {money(st.paid)} of {money(st.cap)} taken this year
            {st.cap !== st.plan.cap ? ` (prorated: you joined ${relDay(data.now, st.plan.joinedAt)})` : ""}.{" "}
            {st.hit ? `Your deals now pay at ${100 - st.plan.postCapPct}%.` : `When the cap is reached, the last split is cut to the remainder and you'll be told.`}
          </span>
        </span>
        <span className="w-40">
          <CapBar pct={st.pct} hit={st.hit} />
        </span>
      </div>
    </Card>
  );
}
