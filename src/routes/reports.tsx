import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { BrokerOSTag, Card, EmptyState, PageHeader, Segmented, Stat } from "@/components/kit";
import { AssociatesReport } from "@/features/people/AssociatesReport";
import { ProductionReport } from "@/features/story/ProductionReport";
import { daysFrom } from "@/domain/format";
import { brokerOSOn, can } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

export const Route = createFileRoute("/reports")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  head: () => ({ meta: [{ title: "Office Reports | Broker OS" }] }),
  component: ReportsPage,
});

/**
 * The four operating measures from the implementation deck. Production metrics
 * (volume, GCI, leaderboards) stay in Broker Metrics.
 */
function ReportsPage() {
  const search = Route.useSearch();
  const [tab, setTab] = useState<"deals" | "associates" | "production">((search.tab as "production") ?? "deals");
  useEffect(() => { if (search.tab) setTab(search.tab as "production"); }, [search.tab]);
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  if (!brokerOSOn(data, client) || !(can(actor, "reports.view") || can(actor, "queue.view")))
    return (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={Building2} title="Office Reports" />
        <Card>
          <EmptyState title="Office Reports come with Broker OS for brokerage staff" />
        </Card>
      </FoundationShell>
    );

  const approved = data.transactions.filter(
    (t) => t.stages.find((s) => s.id === "approval")?.done && t.submittedAt,
  );
  const turnaround =
    approved.reduce(
      (n, t) =>
        n +
        Math.max(0, daysFrom(t.submittedAt!, t.stages.find((s) => s.id === "approval")?.at) ?? 0),
      0,
    ) / Math.max(1, approved.length);
  const ackNotices = data.notices.filter((n) => n.requireAck);
  const ackRate =
    ackNotices.reduce((n, x) => n + Object.keys(x.acks).length, 0) /
    Math.max(
      1,
      ackNotices.reduce(
        (n, x) =>
          n +
          data.people.filter(
            (p) =>
              (x.audience.officeIds === "all" || x.audience.officeIds.includes(p.officeId)) &&
              (x.audience.roles === "all" || x.audience.roles.includes(p.role)),
          ).length,
        0,
      ),
    );
  const staff = data.people.filter((p) => p.role !== "agent").length;
  const active = data.transactions.filter((t) => t.status === "active").length;
  const corrections = data.tasks.filter((t) => t.source === "review");
  const openCorrections = corrections.filter((t) => !t.done).length;

  const byOffice = data.offices.map((o) => {
    const txs = data.transactions.filter((t) => t.officeId === o.id);
    const inReview = txs.filter((t) => t.lane === "pending_review");
    const age =
      inReview.reduce((n, t) => n + -(daysFrom(data.now, t.submittedAt) ?? 0), 0) /
      Math.max(1, inReview.length);
    return {
      o,
      active: txs.filter((t) => t.status === "active").length,
      inReview: inReview.length,
      age,
      corrections: txs.filter((t) => t.lane === "needs_correction").length,
    };
  });
  const maxActive = Math.max(...byOffice.map((b) => b.active), 1);

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={Building2}
        title="Office Reports"
        subtitle="How the back office is running. Baselines get set across the alpha cohort before migration."
        actions={
          <>
            <TraceTag id="office-reports" />
            <BrokerOSTag />
          </>
        }
      />
      <div className="mb-4">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "deals", label: "Deals & review" },
            { value: "associates", label: "Associates" },
            { value: "production", label: "Production" },
          ]}
        />
      </div>
      {tab === "production" ? (
        <ProductionReport />
      ) : tab === "associates" ? (
        <AssociatesReport />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Review turnaround"
              value={`${turnaround.toFixed(1)}d`}
              hint="submission → approval"
            />
            <Stat
              label="Open corrections"
              value={openCorrections}
              hint={`${corrections.length - openCorrections} resolved`}
              tone={openCorrections ? "warn" : "default"}
            />
            <Stat
              label="Acknowledged without chasing"
              value={`${Math.round(ackRate * 100)}%`}
              hint="notices requiring acknowledgement"
            />
            <Stat
              label="Active deals per ops staff"
              value={(active / Math.max(1, staff)).toFixed(1)}
              hint={`${active} deals · ${staff} staff · proxy for staff hours`}
            />
          </div>
          <Card title="By office" pad={false}>
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Office</th>
                  <th className="px-4 py-2.5">Active deals</th>
                  <th className="px-4 py-2.5">In review</th>
                  <th className="px-4 py-2.5">Avg days in queue</th>
                  <th className="px-4 py-2.5">Needs correction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {byOffice.map((b) => (
                  <tr key={b.o.id}>
                    <td className="px-4 py-2.5 font-medium">{b.o.name}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-32 overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${(b.active / maxActive) * 100}%` }}
                          />
                        </div>
                        <span className="tabular-nums">{b.active}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">{b.inReview}</td>
                    <td className="px-4 py-2.5 tabular-nums">{b.age.toFixed(1)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{b.corrections}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="mt-3 text-xs text-muted-foreground">
            The Production tab counts each agent's own closed files, and a referral as a fee, not volume; leaderboards and GCI stay in Broker Metrics.
          </p>
        </>
      )}
    </FoundationShell>
  );
}
