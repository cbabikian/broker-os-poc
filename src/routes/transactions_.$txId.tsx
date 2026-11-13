import { personalOutOfReach } from "@/domain/lwa";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Ban, CheckCircle2, FilePlus2, Lock, Send } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  FundingChip,
  LaneChip,
  PageHeader,
  PersonChip,
  StageTrack,
} from "@/components/kit";
import { advancePhase, markFellThrough } from "@/domain/actions";
import { RequiredDetailsBanner, StartedFrom } from "@/features/story/TxStory";
import { dateTime, money, officeOf, personOf, relDay, shortDate, txKind } from "@/domain/format";
import { brokerOSOn, strictFor, can } from "@/domain/permissions";
import {
  computeRequirements,
  PHASE_LABEL,
  PHASES,
  phaseIndex,
  requirementSummary,
  submissionWindowOpen,
} from "@/domain/requirements";
import { TX_STATE_DEFAULTS } from "@/domain/rules.tx";
import { useActor, useData, useSession } from "@/domain/store";
import type { AiRegion, Transaction } from "@/domain/types";
import { isAiFile } from "@/domain/ai4c";
import { AmendmentReadBanner } from "@/features/ai/AmendmentReadingPanel";
import { Deal4cDocs } from "@/features/ai/Deal4cDocs";
import { PhaseAnswersPanel } from "@/features/ai/PhaseAnswersPanel";
import { AmendmentDialog, uploadAmendment } from "@/features/transaction/AmendmentDialog";
import { RequirementList } from "@/features/transaction/RequirementList";
import { SubmissionWizard } from "@/features/transaction/SubmissionWizard";
import { NextActionCard } from "@/features/transaction/NextAction";
import {
  DealQuestions,
  FundingPanel,
  AnswerCheckBanner,
  GateBanner,
  ListingPanel,
  LockedTerms,
} from "@/features/transaction/DealPanels";
import {
  OtherDocs,
  BrokerChecklistTab,
  ClosingCheckBanner,
  FileStatusBanner,
  GeneratedDocs,
  LinkedDealCard,
  mergedHistory,
} from "@/features/transaction/Phase3Panels";
import { checklistFor } from "@/domain/requirements";
import { cn } from "@/lib/utils";
import { WhoCanSeeCard } from "@/components/access/AccessAdmin";
import { archiveFor, txAccess } from "@/domain/access";

type Tab = "overview" | "documents" | "details" | "checklist" | "history";
export const Route = createFileRoute("/transactions_/$txId")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; doc?: string } => ({
    ...(s["tab"] ? { tab: String(s["tab"]) } : {}),
    ...(s["doc"] ? { doc: String(s["doc"]) } : {}),
  }),
  head: () => ({ meta: [{ title: "Transaction | Transact" }] }),
  component: TransactionRecord,
});

function TransactionRecord() {
  const { txId } = Route.useParams();
  const search = Route.useSearch();
  const data = useData();
  const actor = useActor();
  const session = useSession();
  const { client } = session;
  // Phase 5: a deal the person's own client owns opens for its owner only (another client's data).
  const personal = personalOutOfReach(data, actor)
    ? undefined
    : (data.personalTransactions ?? []).find((t) => t.id === txId && t.agentId === actor.id);
  const tx = data.transactions.find((t) => t.id === txId);
  const [tab, setTab] = useState<Tab>((search.tab as Tab) ?? "overview");
  const [wizard, setWizard] = useState(false);
  // 4c: which fixture document the Documents tab shows, and the line range to scroll to.
  const [doc4c, setDoc4c] = useState<string | undefined>(search.doc);
  const [focus4c, setFocus4c] = useState<AiRegion | undefined>(undefined);
  const focusOn4c = (r: AiRegion, pkgDocId: string) => {
    setDoc4c(pkgDocId);
    setFocus4c(r);
    setTab("documents");
  };
  const [amend, setAmend] = useState(false);
  // Lab H3: for the deal's agent the full requirement list is one click away, not the first thing on the page.
  const [showList, setShowListState] = useState(() => {
    try {
      return localStorage.getItem("brokeros-poc-lab-showlist") === "1";
    } catch {
      return false;
    }
  });
  const setShowList = (v: boolean) => {
    setShowListState(v);
    try {
      localStorage.setItem("brokeros-poc-lab-showlist", v ? "1" : "0");
    } catch {
      /* per-viewer convenience only */
    }
  };

  if (!tx && personal)
    return (
      <FoundationShell>
        <PageHeader
          eyebrow="Transact · Personal"
          title={personal.address}
          subtitle={`${personal.city} · ${personal.ref}`}
          actions={<Chip tone="info">Personal</Chip>}
        />
        <Card title="This transaction belongs to your personal client">
          <p className="text-sm text-muted-foreground">
            You created it under your own account, so Summit Realty Group can't see it and its
            checklists and reviews don't apply. It shows under <b>View all</b> and <b>Personal</b>.
            Working inside a personal deal is plain Transact and is not rebuilt in this prototype.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Price</dt>
              <dd className="font-medium">${personal.price.toLocaleString("en-US")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Phase</dt>
              <dd className="font-medium">{PHASE_LABEL[personal.phase]}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Closing</dt>
              <dd className="font-medium">{personal.closingDate ?? "Not set"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Owner</dt>
              <dd className="font-medium">{actor.name} (Personal)</dd>
            </div>
          </dl>
        </Card>
      </FoundationShell>
    );
  if (!tx)
    return (
      <FoundationShell>
        <EmptyState title="Transaction not found" />
      </FoundationShell>
    );
  // Phase 6 (critic X6): the record follows the same rule as the list; a file left with an office shows its archive copy.
  const access = data.access ? txAccess(data, actor, tx, client === "personal" ? "all" : client) : undefined;
  if (access && !access.can) {
    const arc = archiveFor(data, tx.id, actor.id);
    return (
      <FoundationShell>
        <PageHeader
          eyebrow="Transact"
          title={arc ? arc.snapshot.address : "You can't open this file"}
          subtitle={arc ? `Archive copy · ${arc.snapshot.ref} · read only` : undefined}
          actions={arc ? <Chip tone="muted">Archive</Chip> : undefined}
        />
        <Card title={arc ? "This file stayed with the office" : "Why not"}>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {access.reasons.map((r) => (
              <li key={r.code + r.text}>{r.text}</li>
            ))}
          </ul>
          {arc && (
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
              <div>
                <dt className="text-xs text-muted-foreground">Phase at the time</dt>
                <dd className="font-medium">{PHASE_LABEL[arc.snapshot.phase as keyof typeof PHASE_LABEL] ?? arc.snapshot.phase}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Price</dt>
                <dd className="font-medium">${arc.snapshot.price.toLocaleString("en-US")}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Documents</dt>
                <dd className="font-medium">{arc.snapshot.docs.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Copied</dt>
                <dd className="font-medium">{arc.at.slice(0, 10)}</dd>
              </div>
            </dl>
          )}
        </Card>
      </FoundationShell>
    );
  }

  const strict = strictFor(data, client, tx);
  const grandfathered = strict && !brokerOSOn(data, client);
  const reqs = computeRequirements(tx, data, strict);
  const sum = requirementSummary(reqs);
  const checklistTodo = strict
    ? checklistFor(tx, data).filter((c) => c.due && c.item.required && !c.done).length
    : 0;
  const agent = personOf(data, tx.agentId);
  const isAgent = actor.id === tx.agentId;
  const editable =
    (isAgent || actor.role === "tc" || actor.role === "broker") &&
    !tx.locked &&
    !tx.filedAt &&
    tx.status !== "released";
  // Critic N2: after approval, post-closing documents still have to be uploaded before filing.
  const postClosingOpen =
    (isAgent || actor.role === "tc") &&
    tx.lane === "approved" &&
    tx.phase === "post_closing" &&
    !tx.filedAt;
  const staff = can(actor, "queue.view") && client !== "personal";
  const amendmentRule = TX_STATE_DEFAULTS.find(
    (r) =>
      r.title === "Amendment to Extend Closing Date" && r.side === tx.side && r.txType === tx.type,
  );
  const phaseTasks = data.tasks.filter(
    (t) =>
      t.txId === tx.id && !t.done && (t.assigneeId === actor.id || t.assigneeId === tx.agentId),
  );
  const nextSteps = [
    ...reqs
      .filter((r) => r.blocking)
      .map((r) => ({
        key: r.rule.id,
        text:
          r.status === "denied" ? `Re-upload ${r.rule.title} (denied)` : `Upload ${r.rule.title}`,
        urgent: true,
      })),
    ...phaseTasks.map((t) => ({ key: t.id, text: t.title, urgent: t.source === "review" })),
  ];

  return (
    <FoundationShell>
      <Link
        to="/transactions"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Transactions
      </Link>

      <StartedFrom tx={tx} />
      <RequiredDetailsBanner tx={tx} strict={strictFor(data, client, tx)} />
      {/* Header */}
      <div className="surface-card mb-4 p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              {txKind(tx)}{tx.conditions.land ? " · Land" : ""}{tx.conditions.manufactured ? " · Manufactured home" : ""} · {tx.ref} · {officeOf(data, tx.officeId)?.name}
            </p>
            <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">{tx.address || "Property not set"}</h1>
            <p className="text-sm text-muted-foreground">{tx.city}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {tx.status === "fell_through" && <Chip tone="urgent">Fell through</Chip>}
              <LaneChip lane={tx.lane} />
              <FundingChip type={tx.fundingType} />
              {tx.locked && (
                <Chip tone="muted">
                  <Lock className="size-3" /> Locked for review
                </Chip>
              )}
              {tx.scenario && <Chip tone="brand">Demo: {tx.scenario}</Chip>}
              {grandfathered && (
                <Chip tone="info">Finishing under Broker OS rules (licence ended)</Chip>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <PersonChip person={agent} sub="Agent" />
            <div className="flex gap-2">
              {staff && tx.lane !== "none" && tx.lane !== "submission_required" && (
                <Link
                  to="/reviews/$txId"
                  params={{ txId: tx.id }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-accent"
                >
                  Open in review <ArrowRight className="size-4" />
                </Link>
              )}
              {(isAgent || actor.role === "tc") &&
                !tx.locked &&
                (strict ? submissionWindowOpen(tx) : true) && (
                  <Btn onClick={() => setWizard(true)}>
                    <Send className="size-4" />{" "}
                    {tx.lane === "needs_correction" ? "Re-submit for review" : "Submit for review"}
                  </Btn>
                )}
            </div>
          </div>
        </div>

        {/* Phase timeline */}
        <div className="mt-5 flex items-start">
          {PHASES.map((p, i) => {
            const done = phaseIndex(p) < phaseIndex(tx.phase);
            const current = p === tx.phase;
            const reached = done || current;
            const nextReached = phaseIndex(p) < phaseIndex(tx.phase);
            return (
              <div key={p} className="relative flex flex-1 justify-center">
                {i > 0 && (
                  <span
                    className={cn(
                      "absolute left-0 right-1/2 top-3.5 h-0.5",
                      reached ? "bg-primary" : "bg-border",
                    )}
                  />
                )}
                {i < PHASES.length - 1 && (
                  <span
                    className={cn(
                      "absolute left-1/2 right-0 top-3.5 h-0.5",
                      nextReached ? "bg-primary" : "bg-border",
                    )}
                  />
                )}
                <div className="relative flex flex-col items-center gap-1 px-1">
                  <span
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full border-2 text-xs font-bold",
                      done
                        ? "border-primary bg-primary text-primary-foreground"
                        : current
                          ? "border-primary bg-surface text-primary"
                          : "border-border bg-surface text-muted-foreground",
                    )}
                  >
                    {done ? <CheckCircle2 className="size-4" /> : i + 1}
                  </span>
                  <span
                    className={cn("text-xs", current ? "font-semibold" : "text-muted-foreground")}
                  >
                    {PHASE_LABEL[p]}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <FileStatusBanner tx={tx} />
      {strict && !isAiFile(tx) && <ClosingCheckBanner tx={tx} onAnswer={() => setAmend(true)} />}
      {strict && isAiFile(tx) && <AmendmentReadBanner tx={tx} onOpen={() => setTab("documents")} />}
      {strict && tx.status === "active" && <GateBanner tx={tx} />}
      {strict && <AnswerCheckBanner tx={tx} />}
      <NextActionCard
        tx={tx}
        onSubmit={() => setWizard(true)}
        onShowList={() => {
          setShowList(true);
          setTab("documents");
        }}
      />

      {/* Tabs */}
      <div className="mb-4 flex gap-1 border-b border-border">
        {(
          (strict
            ? ["overview", "documents", "details", "checklist", "history"]
            : ["overview", "documents", "details", "history"]) as Tab[]
        ).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm capitalize",
              tab === t
                ? "border-primary font-semibold text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
            {t === "documents" && strict && sum.requiredNow > 0 && (
              <span className="ml-1.5 rounded-full bg-urgent px-1.5 text-[10px] font-bold text-urgent-foreground">
                {sum.requiredNow}
              </span>
            )}
            {t === "checklist" && checklistTodo > 0 && (
              <span className="ml-1.5 rounded-full bg-urgent px-1.5 text-[10px] font-bold text-urgent-foreground">
                {checklistTodo}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <Card
              title={`Next steps · ${tx.status === "fell_through" ? "Termination" : PHASE_LABEL[tx.phase]}`}
            >
              {nextSteps.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing due in this phase.{" "}
                  {tx.phase === "pre_closing" && tx.lane === "submission_required"
                    ? "Submit the file for review."
                    : ""}
                </p>
              ) : (
                <ol className="space-y-2">
                  {nextSteps.map((s, i) => (
                    <li key={s.key} className="flex items-center gap-2 text-sm">
                      <span
                        className={cn(
                          "flex size-5 items-center justify-center rounded-full text-[11px] font-bold",
                          s.urgent ? "bg-urgent-soft text-urgent" : "bg-secondary",
                        )}
                      >
                        {i + 1}
                      </span>
                      {s.text}
                    </li>
                  ))}
                </ol>
              )}
              {editable && tx.status === "active" && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                  {tx.phase !== "post_closing" && (
                    <Btn variant="outline" size="sm" onClick={() => advancePhase(tx.id)}>
                      Move to {PHASE_LABEL[PHASES[phaseIndex(tx.phase) + 1]!]}{" "}
                      <ArrowRight className="size-3" />
                    </Btn>
                  )}
                  {(tx.phase === "contract" || tx.phase === "pre_closing") && (
                    <Btn variant="danger" size="sm" onClick={() => markFellThrough(tx.id)}>
                      <Ban className="size-3" /> Deal fell through
                    </Btn>
                  )}
                </div>
              )}
            </Card>
            {strict && (
              <Card title="Compliance" action={<BrokerOSTag />}>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <Metric
                    label="Required now"
                    value={sum.requiredNow}
                    tone={sum.requiredNow ? "text-urgent" : "text-ok"}
                  />
                  <Metric label="Required later" value={sum.requiredLater} />
                  <Metric label="On file / approved" value={`${sum.onFile}/${sum.total}`} />
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Texas defaults (locked) plus Summit additions, for a {txKind(tx).toLowerCase()}.
                  Answers in "About this deal" switch conditional items on.
                </p>
              </Card>
            )}
            {strict && (
              <Card title="About this deal">
                <p className="text-sm text-muted-foreground">
                  The questions that switch documents on now live on the{" "}
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => setTab("details")}
                  >
                    Details tab
                  </button>
                  , next to the dates and parties they change.
                </p>
              </Card>
            )}
          </div>
          <div className="space-y-4">
            <LinkedDealCard tx={tx} />
            <GeneratedDocs tx={tx} />
            <Card title="Key dates">
              <dl className="space-y-2 text-sm">
                <DateRow label="Listed" v={shortDate(tx.listDate)} />
                <DateRow label="Contract" v={shortDate(tx.contractDate)} />
                <DateRow
                  label="Closing"
                  v={
                    tx.closingDate
                      ? `${shortDate(tx.closingDate)} · ${relDay(data.now, tx.closingDate)}`
                      : "—"
                  }
                />
                <DateRow label="Submitted" v={tx.submittedAt ? dateTime(tx.submittedAt) : "—"} />
              </dl>
            </Card>
            {can(actor, "users.manage") && tx.owner !== "personal" && <WhoCanSeeCard tx={tx} />}
            {strict &&
              tx.side === "seller" &&
              tx.type === "sale" &&
              tx.phase !== "post_closing" && <ListingPanel tx={tx} />}
            {strict && <LockedTerms tx={tx} />}
            {strict && tx.type === "sale" && <FundingPanel tx={tx} />}
            {strict && (
              <Card title="Review stages" action={<BrokerOSTag />}>
                <StageTrack stages={tx.stages} />
                <p className="mt-2 text-xs text-muted-foreground">
                  Approval and Confirmation by Compliance; Payouts and Filing by the office manager.
                </p>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === "documents" && isAiFile(tx) && strict && (
        <div className="mb-4">
          <Deal4cDocs
            tx={tx}
            selected={doc4c}
            onSelect={setDoc4c}
            focus={focus4c}
            onFocus={focusOn4c}
          />
        </div>
      )}
      {tab === "documents" && (
        <Card
          title={
            strict
              ? `Paperwork for compliance · ${sum.requiredNow} required now`
              : "Office checklist"
          }
          action={
            tx.type === "sale" &&
            editable && (
              <Btn
                size="sm"
                variant="outline"
                onClick={() => {
                  uploadAmendment(tx, amendmentRule?.id ?? null);
                  setAmend(true);
                }}
              >
                <FilePlus2 className="size-3" /> Upload amendment
              </Btn>
            )
          }
        >
          {!strict && (
            <p className="mb-3 rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">
              Light Transact: the checklist guides but doesn't require or block. Broker OS turns on
              Texas rules, phase timing, exemptions and the submit gate.
            </p>
          )}
          {strict && isAgent && !showList && !session.walk ? (
            <div className="mb-3 flex items-center justify-between rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">
              <span>
                The full list is collapsed (lab hypothesis H3: one next thing instead of a task
                list). {sum.requiredNow} required now · {sum.onFile} on file · {sum.total} items.
              </span>
              <Btn size="sm" variant="ghost" onClick={() => setShowList(true)}>
                Show all {sum.total} items
              </Btn>
            </div>
          ) : (
            <RequirementList
              tx={tx}
              reqs={reqs}
              strict={strict}
              editable={editable || postClosingOpen}
            />
          )}
          <OtherDocs tx={tx} />
        </Card>
      )}

      {tab === "details" && strict && (
        <div className="mb-4 space-y-4">
          {isAiFile(tx) && (
            <PhaseAnswersPanel tx={tx} editable={editable} strict={strict} onFocus={focusOn4c} />
          )}
          <DealQuestions tx={tx} editable={editable} ai4c={isAiFile(tx)} />
        </div>
      )}
      {tab === "details" && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Deal">
            <dl className="space-y-2 text-sm">
              <DateRow label={tx.type === "lease" ? "Monthly rent" : "Price"} v={money(tx.price)} />
              <DateRow label="Commission" v={`${tx.commissionPct}%`} />
              <DateRow
                label="Payouts"
                v={
                  tx.fundingType
                    ? tx.fundingType === "table"
                      ? "Paid at the table"
                      : "Standard"
                    : "Not set"
                }
              />
              <DateRow label="Agent plan" v={agent?.plan ?? "—"} />
            </dl>
          </Card>
          <Card title="People">
            <ul className="space-y-2 text-sm">
              {tx.parties.map((p) => (
                <li key={p.role + p.name} className="flex justify-between gap-2">
                  <span className="text-muted-foreground">{p.role}</span>
                  <span className="text-right font-medium">
                    {p.name}
                    {p.company && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {p.company}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === "checklist" && strict && (
        <BrokerChecklistTab
          tx={tx}
          editable={
            !tx.filedAt &&
            tx.status !== "released" &&
            (isAgent || actor.role === "tc" || actor.role === "broker")
          }
          locked={tx.locked}
        />
      )}
      {tab === "history" && <History tx={tx} />}

      <SubmissionWizard
        open={wizard}
        onOpenChange={setWizard}
        tx={tx}
        reqs={reqs}
        data={data}
        strict={strict}
      />
      <AmendmentDialog tx={tx} open={amend} onOpenChange={setAmend} />
    </FoundationShell>
  );
}

function Metric({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-xl bg-secondary/60 py-2">
      <p className={cn("text-xl font-semibold tabular-nums", tone)}>{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}
function DateRow({ label, v }: { label: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}
function History({ tx }: { tx: Transaction }) {
  const data = useData();
  return (
    <Card pad={false}>
      <ul className="divide-y divide-border">
        {mergedHistory(tx, data.documents).map((h, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span className="w-32 shrink-0 text-xs text-muted-foreground">{dateTime(h.at)}</span>
            <span className="flex-1">
              {h.doc && <span className="mr-1.5 text-xs text-muted-foreground">On {h.doc}:</span>}
              {h.text}
            </span>
            <span className="text-xs text-muted-foreground">{personOf(data, h.by)?.name}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
