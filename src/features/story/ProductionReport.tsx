/**
 * Phase 7 (Pay): production counted once. The closing agent gets the sale volume and the closing; the referring agent
 * gets the referral fee, never the volume (VRS p51-p63). Whether a referral should also count as a closing for the
 * referrer is Dan's open question (D23: left to the evidence), so that column says "Not decided".
 */
import { Card, Chip } from "@/components/kit";
import { money, officeOf, personOf } from "@/domain/format";
import { canIn } from "@/domain/permissions";
import { productionFor } from "@/domain/story";
import { useActor, useData } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

export function ProductionReport() {
  const data = useData();
  const actor = useActor();
  const rows = productionFor(data).filter((r) => canIn(actor, "reports.view", r.agent.officeId));
  const year = data.now.slice(0, 4);
  return (
    <Card pad={false} title={<span className="flex items-center gap-2">Production {year}, counted once <TraceTag id="referral-production" /></span>}
      action={<Chip tone="muted">Closed deals · sale volume to the closing agent</Chip>}>
      <table className="w-full text-sm" data-testid="production-report">
        <thead className="bg-secondary/50 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2">Agent</th><th className="px-4 py-2">Office</th><th className="px-4 py-2 text-right">Volume</th>
            <th className="px-4 py-2 text-right">Closings</th><th className="px-4 py-2 text-right">Referral fees</th>
            <th className="px-4 py-2" title="Dan's open question: should a referral also count as a closing for the referring agent?">Referrals as closings</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.agent.id} data-agent={r.agent.id}>
              <td className="px-4 py-2 font-medium">{r.agent.name}</td>
              <td className="px-4 py-2 text-muted-foreground">{officeOf(data, r.agent.officeId)?.name}</td>
              <td className="px-4 py-2 text-right tabular-nums">{money(r.volume)}</td>
              <td className="px-4 py-2 text-right tabular-nums">{r.units}{r.referrals.length ? <span className="block text-[11px] text-muted-foreground">+ {r.referrals.length} referral{r.referrals.length === 1 ? "" : "s"}: not decided</span> : null}</td>
              <td className="px-4 py-2 text-right tabular-nums">{r.referralFees ? money(r.referralFees) : "–"}</td>
              <td className="px-4 py-2 text-xs text-muted-foreground">
                {r.referrals.length
                  ? r.referrals.map((x) => `${x.address} (closed by ${personOf(data, data.transactions.find((t) => t.id === x.referralOf)?.agentId)?.name ?? "another agent"})`).join("; ") + ": not decided"
                  : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
