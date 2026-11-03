import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeDollarSign, Check, Database, RefreshCw } from "lucide-react";
import { FoundationShell } from "@/v2/components/foundation/FoundationShell";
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
} from "@/v2/components/kit";
import { completeStage, nextStage, postCDA, requestFunding } from "@/v2/domain/actions";
import { TraceTag } from "@/v2/trace/TraceUI";
import { daysFrom, money, personOf, relDay, STAGE_LABEL } from "@/v2/domain/format";
import { brokerOSOn, can, canIn, coversOffice } from "@/v2/domain/permissions";
import { useActor, useData, useSession } from "@/v2/domain/store";
import type { Person, Transaction } from "@/v2/domain/types";

export const Route = createFileRoute("/v2/funding")({
  head: () => ({ meta: [{ title: "Funding | Broker OS" }] }),
  component: FundingPage,
});

/**
 * Mock of the CDA Back Office would hold for this deal. Back Office is the system of record:
 * splits, caps and fees are computed there and only displayed here (BHHS @5:34 asks for
 * tier/cap automation; that stays Back Office's job). Fee lines follow JLA @29:22, @11:01.
 */
function cda(tx: Transaction, agent?: Person) {
  const gross = tx.type === "lease" ? tx.price * 0.5 : tx.price * (tx.commissionPct / 100);
  const brokerPct = agent?.plan?.startsWith("70")
    ? 0.3
    : agent?.plan?.startsWith("80")
      ? 0.2
      : agent?.plan?.startsWith("90")
        ? 0.1
        : 0;
  const n = Number(tx.id.slice(3));
  const lines: Array<{ label: string; amount: number; to: string }> = [
    {
      label: `Brokerage split (${agent?.plan ?? "—"})`,
      amount: gross * brokerPct,
      to: "Summit Realty",
    },
    {
      label: "Transaction fee",
      amount: agent?.plan?.startsWith("100") ? 395 : 150,
      to: "Summit Realty",
    },
    { label: "E&O fee", amount: 45, to: "Summit Realty" },
    ...(n % 2 === 1
      ? [{ label: "Recruiter referral (5%)", amount: gross * 0.05, to: "Referral agent" }]
      : []),
    ...(n % 3 === 0 ? [{ label: "Charity donation", amount: 100, to: "Summit Cares" }] : []),
  ];
  const deductions = lines.reduce((t, l) => t + l.amount, 0);
  const cap = agent?.plan?.includes("cap") ? { paid: 11250 + (n % 5) * 900, of: 18000 } : null;
  // These figures stand in for Back Office's CDA (api/trade lw21 CDA); Broker OS doesn't compute them.
  return { gross, lines, agent: gross - deductions, plan: agent?.plan ?? "—", cap };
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

  // Critic K4: office managers see their own office; the broker sees all.
  const rows = data.transactions
    .filter((t) => t.lane === "approved" && coversOffice(actor, t.officeId))
    .map((t) => ({ t, next: nextStage(t.stages) }))
    .filter((r) => r.next && r.next !== "approval")
    .sort((a, b) => (a.t.closingDate ?? "9").localeCompare(b.t.closingDate ?? "9"));
  const ready = rows.filter((r) => r.next === "funding");
  const funded = data.transactions.filter(
    (t) => coversOffice(actor, t.officeId) && t.stages.find((s) => s.id === "funding")?.done,
  );
  const source = data.settings.backOffice ? "Lone Wolf Back Office" : "QuickBooks Online";

  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={BadgeDollarSign}
        title="Funding"
        subtitle={
          data.settings.backOffice
            ? "Approved files move through Confirmation, Funding and Filing. The CDA posts to Back Office, which calculates splits, caps and fees; Broker OS never calculates pay."
            : "Approved files move through Confirmation, Funding and Filing. This brokerage keeps its books in QuickBooks: the CDA posts there as a journal entry (sync not built yet)."
        }
        actions={
          <>
            <TraceTag id="funding-cda" />
            <TraceTag id="qbo-sync" />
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
          hint={`${money(funded.reduce((n, t) => n + cda(t, personOf(data, t.agentId)).gross, 0))} gross`}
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
                  to="/v2/reviews/$txId"
                  params={{ txId: t.id }}
                  className="hover:text-primary hover:underline"
                >
                  {t.address}
                </Link>
              }
              action={
                <>
                  {t.fundingType === "table" &&
                    next === "funding" &&
                    (daysFrom(data.now, t.closingDate) ?? 1) < 0 && (
                      <Chip tone="urgent">Closed unfunded: table funding is late</Chip>
                    )}
                  <FundingChip type={t.fundingType} />
                  <StageTrack stages={t.stages} compact />
                </>
              }
            >
              <div className="grid gap-4 md:grid-cols-[1fr_1.2fr_auto] md:items-center">
                <div className="space-y-1 text-sm">
                  <PersonChip person={agent} sub={`Plan: ${c.plan}`} />
                  <p className="text-xs text-muted-foreground">
                    Closing {relDay(data.now, t.closingDate)} ·{" "}
                    {title ? `${title.name} (${title.company})` : "No title company"}
                  </p>
                </div>
                <div className="text-sm">
                  <div className="flex items-baseline justify-between">
                    <span className="text-muted-foreground">Gross commission</span>
                    <span className="font-semibold tabular-nums">{money(c.gross)}</span>
                  </div>
                  {c.lines.map((l) => (
                    <div key={l.label} className="flex items-baseline justify-between text-xs">
                      <span className="text-muted-foreground">
                        − {l.label} <span className="opacity-70">→ {l.to}</span>
                      </span>
                      <span className="tabular-nums">{money(l.amount)}</span>
                    </div>
                  ))}
                  <div className="mt-1 flex items-baseline justify-between border-t border-border pt-1">
                    <span className="font-medium">Agent net</span>
                    <span className="font-semibold tabular-nums">{money(c.agent)}</span>
                  </div>
                  {c.cap && data.settings.backOffice && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Cap: {money(c.cap.paid)} of {money(c.cap.of)} paid this year (Back Office)
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {next === "funding" && !t.funding ? (
                    <>
                      <span className="text-xs text-muted-foreground">
                        Waiting on funding request
                      </span>
                      {canIn(actor, "funding.request", t.officeId) && (
                        <Btn size="sm" variant="outline" onClick={() => requestFunding(t.id)}>
                          Request for agent
                        </Btn>
                      )}
                    </>
                  ) : next === "funding" && t.funding ? (
                    <>
                      <Chip tone="info">
                        {t.funding.recipe === "table"
                          ? "Table: CDA to title before closing"
                          : "Standard: CDA after closing"}
                      </Chip>
                      {canIn(actor, "stage.funding", t.officeId) ? (
                        <Btn onClick={() => postCDA(t.id)}>
                          <Check className="size-4" />{" "}
                          {data.settings.backOffice
                            ? "Send to Back Office to finalize"
                            : "Post to QuickBooks (not built)"}
                        </Btn>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Office manager posts the CDA
                        </span>
                      )}
                    </>
                  ) : next && canIn(actor, `stage.${next}`, t.officeId) ? (
                    <Btn onClick={() => completeStage(t.id, next)}>
                      <Check className="size-4" /> Complete {STAGE_LABEL[next]}
                    </Btn>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Waiting on {next ? STAGE_LABEL[next] : "—"}
                    </span>
                  )}
                  <span className="text-[11px] text-muted-foreground">
                    {data.settings.backOffice
                      ? "CDA figures calculated by Back Office (mocked here)"
                      : "Splits typed by the bookkeeper; no QuickBooks sync yet (mocked)"}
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
