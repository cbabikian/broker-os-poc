import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeDollarSign, Check, Database, RefreshCw } from "lucide-react";
import { FoundationShell } from "@/v1/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  FundingChip,
  PageHeader,
  PersonChip,
  Stat,
  StageTrack,
} from "@/v1/components/kit";
import { completeStage, nextStage } from "@/v1/domain/actions";
import { money, personOf, relDay, STAGE_LABEL } from "@/v1/domain/format";
import { brokerOSOn, can } from "@/v1/domain/permissions";
import { useActor, useData, useSession } from "@/v1/domain/store";
import type { Person, Transaction } from "@/v1/domain/types";

export const Route = createFileRoute("/v1/funding")({
  head: () => ({ meta: [{ title: "Funding | Broker OS" }] }),
  component: FundingPage,
});

/** Mock of the CDA Back Office would hold for this deal (Back Office is the system of record). */
function cda(tx: Transaction, agent?: Person) {
  const gross = tx.type === "lease" ? tx.price * 0.5 : tx.price * (tx.commissionPct / 100);
  const brokerPct = agent?.plan?.startsWith("70")
    ? 0.3
    : agent?.plan?.startsWith("80")
      ? 0.2
      : agent?.plan?.startsWith("90")
        ? 0.1
        : 0;
  const fee = agent?.plan?.startsWith("100") ? 395 : 0;
  const broker = gross * brokerPct + fee;
  return { gross, broker, agent: gross - broker, plan: agent?.plan ?? "—" };
}

function FundingPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  if (!brokerOSOn(data, client))
    return (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={BadgeDollarSign} title="Funding" />
        <Card>
          <EmptyState
            title="Funding comes with Broker OS"
            body="Turn on the Broker OS license in the Demo panel."
          />
        </Card>
      </FoundationShell>
    );

  const rows = data.transactions
    .filter((t) => t.lane === "approved")
    .map((t) => ({ t, next: nextStage(t.stages) }))
    .filter((r) => r.next && r.next !== "approval")
    .sort((a, b) => (a.t.closingDate ?? "9").localeCompare(b.t.closingDate ?? "9"));
  const ready = rows.filter((r) => r.next === "funding");
  const funded = data.transactions.filter((t) => t.stages.find((s) => s.id === "funding")?.done);
  const source = data.settings.backOffice ? "Lone Wolf Back Office" : "QuickBooks Online";

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={BadgeDollarSign}
        title="Funding"
        subtitle="Approved files move through Confirmation, Funding and Filing. Commission figures come from Back Office — Broker OS never calculates pay."
        actions={
          <>
            <BrokerOSTag />
            <Chip tone="info">
              {data.settings.backOffice ? (
                <Database className="size-3" />
              ) : (
                <RefreshCw className="size-3" />
              )}{" "}
              {source}
            </Chip>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Waiting on confirmation"
          value={rows.filter((r) => r.next === "confirmation").length}
        />
        <Stat label="Ready to fund" value={ready.length} tone={ready.length ? "warn" : "default"} />
        <Stat
          label="Table-funded today"
          value={
            ready.filter(
              (r) => r.t.fundingType === "table" && relDay(data.now, r.t.closingDate) === "Today",
            ).length
          }
        />
        <Stat
          label="Funded this month"
          value={funded.length}
          hint={money(funded.reduce((n, t) => n + cda(t, personOf(data, t.agentId)).gross, 0))}
        />
      </div>

      <div className="space-y-3">
        {rows.length === 0 && (
          <Card>
            <EmptyState
              title="Nothing waiting"
              body="Approve files in Reviews to send them here."
            />
          </Card>
        )}
        {rows.map(({ t, next }) => {
          const agent = personOf(data, t.agentId);
          const c = cda(t, agent);
          const title = t.parties.find((p) => p.role === "Title");
          return (
            <Card
              key={t.id}
              title={
                <Link
                  to="/v1/reviews/$txId"
                  params={{ txId: t.id }}
                  className="hover:text-primary hover:underline"
                >
                  {t.address}
                </Link>
              }
              action={
                <>
                  <FundingChip type={t.fundingType} />
                  <StageTrack stages={t.stages} compact />
                </>
              }
            >
              <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-center">
                <div className="space-y-1 text-sm">
                  <PersonChip person={agent} sub={`Plan: ${c.plan}`} />
                  <p className="text-xs text-muted-foreground">
                    Closing {relDay(data.now, t.closingDate)} ·{" "}
                    {title ? `${title.name} (${title.company})` : "No title company"}
                  </p>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-lg bg-secondary/60 py-1.5">
                    <dt className="text-[11px] text-muted-foreground">Gross commission</dt>
                    <dd className="font-semibold tabular-nums">{money(c.gross)}</dd>
                  </div>
                  <div className="rounded-lg bg-secondary/60 py-1.5">
                    <dt className="text-[11px] text-muted-foreground">Brokerage</dt>
                    <dd className="font-semibold tabular-nums">{money(c.broker)}</dd>
                  </div>
                  <div className="rounded-lg bg-secondary/60 py-1.5">
                    <dt className="text-[11px] text-muted-foreground">Agent net</dt>
                    <dd className="font-semibold tabular-nums">{money(c.agent)}</dd>
                  </div>
                </dl>
                <div className="flex flex-col items-end gap-1">
                  {next && can(actor, `stage.${next}`) ? (
                    <Btn onClick={() => completeStage(t.id, next)}>
                      <Check className="size-4" /> Complete {STAGE_LABEL[next]}
                    </Btn>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Waiting on {next ? STAGE_LABEL[next] : "—"}
                    </span>
                  )}
                  <span className="text-[11px] text-muted-foreground">
                    CDA from {source} (mock)
                  </span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </FoundationShell>
  );
}
