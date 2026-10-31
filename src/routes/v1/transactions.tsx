import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight, Search } from "lucide-react";
import { FoundationShell } from "@/v1/components/foundation/FoundationShell";
import {
  Card,
  Chip,
  DealLink,
  EmptyState,
  FundingChip,
  LaneChip,
  PageHeader,
  PersonChip,
  Select,
} from "@/v1/components/kit";
import { officeOf, personOf, relDay, txKind } from "@/v1/domain/format";
import { brokerOSOn, can, visibleTransactions } from "@/v1/domain/permissions";
import { computeRequirements, PHASE_LABEL, requirementSummary } from "@/v1/domain/requirements";
import { useActor, useData, useSession } from "@/v1/domain/store";
import type { Phase } from "@/v1/domain/types";

export const Route = createFileRoute("/v1/transactions")({
  head: () => ({ meta: [{ title: "Transactions | Transact" }] }),
  component: TransactionsPage,
});

function TransactionsPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = brokerOSOn(data, client);
  const [q, setQ] = useState("");
  const [office, setOffice] = useState("all");
  const [phase, setPhase] = useState<Phase | "all" | "fell_through">("all");

  const rows = useMemo(() => {
    return visibleTransactions(data, actor, client)
      .filter((t) => office === "all" || t.officeId === office)
      .filter((t) =>
        phase === "all"
          ? true
          : phase === "fell_through"
            ? t.status === "fell_through"
            : t.phase === phase && t.status !== "fell_through",
      )
      .filter(
        (t) =>
          !q ||
          `${t.address} ${t.ref} ${t.parties.map((p) => p.name).join(" ")}`
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .map((t) => ({ t, s: requirementSummary(computeRequirements(t, data, strict)) }))
      .sort((a, b) => (a.t.closingDate ?? "9").localeCompare(b.t.closingDate ?? "9"));
  }, [data, actor, client, office, phase, q, strict]);

  const staff = client === "brokerage" && can(actor, "tx.viewAll");

  return (
    <FoundationShell wide>
      <PageHeader
        eyebrow="Transact"
        icon={ArrowLeftRight}
        title="Transactions"
        subtitle={staff ? "Every deal across Summit Realty Group's offices." : "Your deals."}
        actions={
          <Chip tone={strict ? "brand" : "muted"}>
            {strict ? "Broker OS compliance rules on" : "Light Transact"}
          </Chip>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Address, ref or client"
            className="h-9 w-full rounded-full border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
          />
        </div>
        {staff && (
          <Select
            label="Office"
            value={office}
            onChange={setOffice}
            options={[
              { value: "all", label: "All offices" },
              ...data.offices.map((o) => ({ value: o.id, label: o.name })),
            ]}
          />
        )}
        <Select
          label="Phase"
          value={phase}
          onChange={setPhase}
          options={[
            { value: "all", label: "All phases" },
            ...(["start", "contract", "pre_closing", "post_closing"] as Phase[]).map((p) => ({
              value: p,
              label: PHASE_LABEL[p],
            })),
            { value: "fell_through", label: "Fell through" },
          ]}
        />
        <span className="ml-auto text-sm text-muted-foreground">{rows.length} deals</span>
      </div>

      <Card pad={false}>
        {rows.length === 0 ? (
          <EmptyState title="No deals match" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Property</th>
                  {staff && <th className="px-4 py-2.5">Agent</th>}
                  <th className="px-4 py-2.5">Phase</th>
                  <th className="px-4 py-2.5">Closing</th>
                  {strict && <th className="px-4 py-2.5">Required now</th>}
                  <th className="px-4 py-2.5">Review</th>
                  <th className="px-4 py-2.5">Funding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map(({ t, s }) => (
                  <tr key={t.id} className="hover:bg-secondary/40">
                    <td className="px-4 py-2.5">
                      <DealLink tx={t} />
                      <p className="text-xs text-muted-foreground">
                        {txKind(t)} · {t.ref}
                      </p>
                    </td>
                    {staff && (
                      <td className="px-4 py-2.5">
                        <PersonChip
                          person={personOf(data, t.agentId)}
                          sub={officeOf(data, t.officeId)?.name}
                        />
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      {t.status === "fell_through" ? (
                        <Chip tone="urgent">Fell through</Chip>
                      ) : (
                        <span>{PHASE_LABEL[t.phase]}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {t.closingDate ? relDay(data.now, t.closingDate) : "—"}
                    </td>
                    {strict && (
                      <td className="px-4 py-2.5">
                        {s.requiredNow > 0 ? (
                          <Chip tone="urgent">{s.requiredNow} missing</Chip>
                        ) : (
                          <Chip tone="ok">Complete</Chip>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <LaneChip lane={t.lane} />
                    </td>
                    <td className="px-4 py-2.5">
                      <FundingChip type={t.fundingType} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </FoundationShell>
  );
}
