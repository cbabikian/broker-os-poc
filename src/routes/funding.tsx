import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeDollarSign, Check, Database, RefreshCw } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Segmented,
  Chip,
  EmptyState,
  FundingChip,
  PageHeader,
  PersonChip,
  Stat,
  StageTrack,
} from "@/components/kit";
import { completeStage, nextStage, postCDA, setCdaAgentCopy } from "@/domain/actions";
import { FundingRequestButton } from "@/features/funding/FundingRequestButton";
import { TraceTag } from "@/trace/TraceUI";
import { CapEffect, CapLedgerView } from "@/features/funding/CapLedger";
import { splitForDeal } from "@/domain/cap";
import { daysFrom, money, personOf, relDay, STAGE_LABEL } from "@/domain/format";
import { brokerOSOn, can, canIn, coversOffice } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import type { AppData, Person, Transaction } from "@/domain/types";

export const Route = createFileRoute("/funding")({
  head: () => ({ meta: [{ title: "Funding | Broker OS" }] }),
  component: FundingPage,
});

/**
 * Mock of the CDA Back Office would hold for this deal. Back Office is the system of record:
 * splits, caps and fees are computed there and only displayed here (BHHS @5:34 asks for
 * tier/cap automation; that stays Back Office's job). Fee lines follow JLA @29:22, @11:01.
 */
function cda(tx: Transaction, agent?: Person, data?: AppData) {
  const gross = tx.type === "lease" ? tx.price * 0.5 : tx.price * (tx.commissionPct / 100);
  const brokerPct = agent?.plan?.startsWith("70")
    ? 0.3
    : agent?.plan?.startsWith("80")
      ? 0.2
      : agent?.plan?.startsWith("90")
        ? 0.1
        : 0;
  const n = Number(tx.id.slice(3));
  // 4a (D, critic Q5): with the cap module on, the split line is the module's figure (cut to the remainder).
  const split = data ? splitForDeal(data, tx, agent) : null;
  const lines: Array<{ label: string; amount: number; to: string }> = [
    {
      label: split
        ? `Brokerage split (${agent?.plan ?? "—"}; cap module${split.cut ? ", cut to the remainder" : ""})`
        : `Brokerage split (${agent?.plan ?? "—"})`,
      amount: split ? split.taken : gross * brokerPct,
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
  const [view, setView] = useState<"pipeline" | "cap">("pipeline");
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
            : "Approved files move through Confirmation, Funding and Filing. QuickBooks doesn't make a disbursement, so Broker OS generates the CDA and contribution letters for title; the journal entry posts to QuickBooks (sync not built yet)."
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
      {data.settings.capTracking && (
        <div className="mb-4">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "pipeline", label: "Pipeline" },
              { value: "cap", label: "Cap ledger (proposed)" },
            ]}
          />
        </div>
      )}
      {view === "cap" && data.settings.capTracking ? (
        <CapLedgerView />
      ) : (
      <>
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

      {!data.settings.backOffice && (
        <Card className="mb-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="flex-1">
              <span className="font-semibold">Agent's copy of the CDA</span>
              <span className="block text-xs text-muted-foreground">
                Summit sends the CDA to title. Agents get a watermarked copy by default; some
                brokerages give agents the full copy.
              </span>
            </span>
            {can(actor, "settings.manage") ? (
              <Segmented
                value={data.settings.cdaAgentCopy}
                onChange={setCdaAgentCopy}
                options={[
                  { value: "watermarked", label: "Watermarked" },
                  { value: "full", label: "Full copy" },
                ]}
              />
            ) : (
              <Chip>
                {data.settings.cdaAgentCopy === "watermarked" ? "Watermarked" : "Full copy"}
              </Chip>
            )}
            <TraceTag id="cda-generation" />
          </div>
        </Card>
      )}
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
          const c = cda(t, agent, data);
          const title = t.parties.find((p) => p.role === "Title");
          return (
            <Card
              key={t.id}
              title={
                <Link
                  to="/reviews/$txId"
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
                  {(t.funding?.contributions ?? []).map((x, i) => (
                    <div
                      key={i}
                      className="flex items-baseline justify-between text-xs text-muted-foreground"
                    >
                      <span>
                        Contribution → {x.payee} ({x.reason})
                      </span>
                      <span className="tabular-nums">{money(x.amount)}</span>
                    </div>
                  ))}
                  {t.funding?.agentNote && (
                    <p className="mt-1 rounded-lg bg-secondary px-2 py-1 text-xs">
                      Agent's note: {t.funding.agentNote}
                    </p>
                  )}
                  {t.linkedTxId && (
                    <p className="mt-1 text-[11px] text-info">
                      In-house deal: this side has its own CDA; volume counts once in reports.
                    </p>
                  )}
                  {c.cap && data.settings.backOffice && !data.settings.capTracking && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Cap: {money(c.cap.paid)} of {money(c.cap.of)} paid this year (Back Office)
                    </p>
                  )}
                  {next === "funding" && <CapEffect tx={t} agent={agent} />}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {next === "funding" && !t.funding ? (
                    <>
                      <span className="text-xs text-muted-foreground">
                        Waiting on funding request
                      </span>
                      {canIn(actor, "funding.request", t.officeId) && (
                        <FundingRequestButton tx={t} label="Request for agent" variant="outline" />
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
                            : "Generate CDA and letters"}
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
      </>
      )}
    </FoundationShell>
  );
}
