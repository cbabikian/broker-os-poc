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
import { PayoutTarget } from "@/features/story/PayoutTarget";
import { CapEffect, CapLedgerView } from "@/features/funding/CapLedger";
import { LedgerPanel } from "@/features/funding/LedgerPanel";
import { AiCdaDraftPanel } from "@/features/funding/AiCdaDraft";
import { ReconciliationPanel } from "@/features/ai/ReconciliationPanel";
import { isAiFile } from "@/domain/ai4c";
import { useNavigate } from "@tanstack/react-router";
import { cda } from "@/domain/cda";
import { needsCorrection, OWN_PAYOUT, payoutCard, reviewedApproved } from "@/domain/ledger";
import { daysFrom, money, personOf, relDay, STAGE_LABEL } from "@/domain/format";
import { brokerOSOn, can, canIn, coversOffice, ROLE_LABEL } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import type { AppData, Person, Transaction } from "@/domain/types";

export const Route = createFileRoute("/payouts")({
  head: () => ({ meta: [{ title: "Payouts | Broker OS" }] }),
  component: FundingPage,
});

function FundingPage() {
  const data = useData();
  const actor = useActor();
  const navigate = useNavigate();
  const { client } = useSession();
  const [view, setView] = useState<"pipeline" | "cap">("pipeline");
  if (!brokerOSOn(data, client))
    return (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={BadgeDollarSign} title="Payouts" />
        <Card>
          <EmptyState
            title="Payouts come with Broker OS"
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
        title="Payouts"
        subtitle={
          data.settings.backOffice
            ? (data.settings.capTracking ? "Approved files move through Confirmation, Payouts and Filing. The CDA posts to Back Office, which calculates splits and fees; with cap tracking on, the last split is cut to what is left on the agent's cap before it posts." : "Approved files move through Confirmation, Payouts and Filing. The CDA posts to Back Office, which calculates splits, caps and fees; Broker OS never calculates pay.")
            : "Approved files move through Confirmation, Payouts and Filing. QuickBooks doesn't make a disbursement, so Broker OS generates the CDA and contribution letters for title; the journal entry posts to QuickBooks (sync not built yet)."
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
      <PayoutTarget />
      {data.settings.capTracking && (
        <div className="mb-4">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "pipeline", label: "Pipeline" },
              { value: "cap", label: "Cap ledger" },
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
        <Stat label="Ready to pay out" value={ready.length} tone={ready.length ? "warn" : "default"} />
        <Stat
          label="Paid at the table today"
          value={
            ready.filter(
              (r) => r.t.fundingType === "table" && relDay(data.now, r.t.closingDate) === "Today",
            ).length
          }
        />
        <Stat
          label="Paid out this month"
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
          // Run 9: figures in cents; once a posting exists they are the standing ledger entry's, not a second sum.
          const card = payoutCard(data, t);
          const flag = needsCorrection(data, t);
          const ra = reviewedApproved(t);
          const named = (id?: string) => { const p = id ? personOf(data, id) : undefined; return p ? `${p.name}, ${ROLE_LABEL[p.role]}` : null; };
          const title = t.parties.find((p) => p.role === "Title");
          return (
            <Card
              key={t.id}
              title={
                <Link
                  data-walk-anchor={t.id}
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
                      <Chip tone="urgent">Closed, not paid: the table payout is late</Chip>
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
                    <span className="font-semibold tabular-nums">{card.shown.gross}</span>
                  </div>
                  {card.lines.map((l, i) => (
                    <div key={i} className="flex items-baseline justify-between text-xs">
                      <span className="text-muted-foreground">
                        − {l.label} <span className="opacity-70">→ {l.to}</span>
                      </span>
                      <span className="tabular-nums">{card.shown.lines[i]}</span>
                    </div>
                  ))}
                  <div className="mt-1 flex items-baseline justify-between border-t border-border pt-1">
                    <span className="font-medium">Agent net</span>
                    <span className="font-semibold tabular-nums" data-card-net>{card.shown.net}</span>
                  </div>
                  {card.source === "entry" && (
                    <p className="mt-1 text-[11px] text-muted-foreground" data-card-source>
                      {card.corrected ? <a href={`#ledger-${t.id}`} className="font-medium text-foreground underline">Corrected: see the entries below</a> : "These are the figures on the entry below."}
                    </p>
                  )}
                  {flag && <p className="mt-1 rounded-lg bg-warn-soft/50 px-2 py-1 text-[11px] font-medium" data-needs-correction>{flag.text}</p>}
                  <p className="mt-1 text-[11px] text-muted-foreground" data-reviewed-approved>
                    {named(ra.reviewedBy) ? `Reviewed by ${named(ra.reviewedBy)}` : "Review: nobody on record"} · {named(ra.approvedBy) ? `Approved by ${named(ra.approvedBy)}` : "Approval: not yet"}
                    {ra.same && <><br />Same person reviewed and approved (your roles allow it)</>}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Approval records the payout in the simulated ledger. Releasing payment: Not built.</p>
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
                      In-house deal: this side has its own CDA. How the sale's volume is credited across the two sides is not decided here.
                    </p>
                  )}
                  {c.cap && data.settings.backOffice && !data.settings.capTracking && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Cap: {money(c.cap.paid)} of {money(c.cap.of)} paid this year (Back Office)
                    </p>
                  )}
                  {next === "funding" && <CapEffect tx={t} agent={agent} />}
                  {next === "funding" && t.funding && isAiFile(t) && (
                    <div className="mt-2" id={t.id}>
                      <ReconciliationPanel
                        tx={t}
                        canFund={canIn(actor, "stage.funding", t.officeId)}
                        onFocus={(_r, pkgDocId) => navigate({ to: "/transactions/$txId", params: { txId: t.id }, search: { tab: "documents", doc: pkgDocId } })}
                      />
                    </div>
                  )}
                  {next === "funding" && t.funding && !isAiFile(t) && (
                    <div className="mt-2">
                      <AiCdaDraftPanel tx={t} canPost={canIn(actor, "stage.funding", t.officeId)} />
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {next === "funding" && !t.funding ? (
                    <>
                      <span className="text-xs text-muted-foreground">
                        Waiting on payout request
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
                      {t.agentId === actor.id ? (
                        <span className="text-xs text-muted-foreground">{OWN_PAYOUT}</span>
                      ) : canIn(actor, "stage.funding", t.officeId) ? (
                        <Btn onClick={() => postCDA(t.id)}>
                          <Check className="size-4" />{" "}
                          {data.settings.backOffice
                            ? "Approve payout: send to Back Office"
                            : "Approve payout: generate CDA and letters"}
                        </Btn>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Office manager approves the payout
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
                      ? "Back Office target: figures stand in for Back Office's calculation; once approved, the entry below is what would be sent; no connection yet (stand-in data)"
                      : "QuickBooks target: once approved, the entry below is what would be sent; no connection yet (stand-in data)"}
                  </span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      <LedgerPanel />
      </>
      )}
    </FoundationShell>
  );
}
