import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  ShieldX,
  Sparkles,
  X,
} from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Chip,
  DealLink,
  EmptyState,
  FundingChip,
  LaneChip,
  PersonChip,
  ReqChip,
  StageTrack,
} from "@/components/kit";
import {
  approvalBlockers,
  completeStage,
  decideExemption,
  nextStage,
  resolveFinding,
  returnToAgent,
  reviewDoc,
  runAIReview,
  sendToBroker,
  waiveRequirement,
} from "@/domain/actions";
import { LockedTerms } from "@/features/transaction/DealPanels";
import { TraceTag } from "@/trace/TraceUI";
import { personOf, relDay, shortDate, STAGE_LABEL, txKind } from "@/domain/format";
import { brokerOSOn, strictFor, can, canIn, holdersOf } from "@/domain/permissions";
import { computeRequirements, PHASE_LABEL, type Requirement } from "@/domain/requirements";
import { useActor, useData, useSession } from "@/domain/store";
import type { DocFile } from "@/domain/types";
import { DocThread, LinkedDealCard, REASON_LABEL } from "@/features/transaction/Phase3Panels";
import type { RejectReason } from "@/domain/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/reviews_/$txId")({
  validateSearch: (s: Record<string, unknown>): { doc?: string } =>
    s["doc"] ? { doc: String(s["doc"]) } : {},
  head: () => ({ meta: [{ title: "Review | Transact" }] }),
  component: ReviewFile,
});

function ReviewFile() {
  const { txId } = Route.useParams();
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const tx = data.transactions.find((t) => t.id === txId);
  const strict = tx ? strictFor(data, client, tx) : brokerOSOn(data, client);
  const reqs = tx ? computeRequirements(tx, data, strict) : [];
  const firstToReview =
    reqs.find((r) => r.status === "on_file" || r.status === "exemption_requested") ?? reqs[0];
  const { doc: docParam } = Route.useSearch();
  const linked = docParam ? data.documents.find((d) => d.id === docParam) : undefined;
  const [selected, setSelected] = useState<string | undefined>(
    linked ? (linked.ruleId ?? `doc:${linked.id}`) : firstToReview?.rule.id,
  );
  const [note, setNote] = useState("");
  const [reason, setReason] = useState<RejectReason | "">("");

  if (!tx)
    return (
      <FoundationShell>
        <EmptyState title="File not found" />
      </FoundationShell>
    );

  // Critic N6: documents with no checklist item (a loose amendment) can be opened and decided.
  const orphans = data.documents.filter((d) => d.txId === tx.id && !d.ruleId && !d.generated);
  const orphan = orphans.find((d) => `doc:${d.id}` === selected);
  const current = orphan ? undefined : (reqs.find((r) => r.rule.id === selected) ?? firstToReview);
  const doc = orphan ?? current?.docs.at(-1);
  // 4a (C, critic Q3): review rights are checked for this file's office, so a per-office grant lights up here only.
  const canReview = canIn(actor, "doc.review", tx.officeId) && tx.lane === "pending_review";
  // Phase 3 (M4): documents can be reviewed as they arrive, before the file is submitted.
  const preReview =
    canIn(actor, "doc.review", tx.officeId) &&
    tx.lane !== "pending_review" &&
    tx.status === "active" &&
    !tx.filedAt;
  const canDecideDoc = (canReview || preReview) && tx.agentId !== actor.id;
  const step = tx.reviewStep;
  const blockers = strict ? approvalBlockers(tx.id) : [];
  const next = nextStage(tx.stages);
  const goNext = () => {
    const i = reqs.findIndex((r) => r.rule.id === current?.rule.id);
    const after = reqs
      .slice(i + 1)
      .find((r) => r.status === "on_file" || r.status === "exemption_requested");
    if (after) setSelected(after.rule.id);
    setNote("");
    setReason("");
  };

  return (
    <FoundationShell wide>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Link
          to="/reviews"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Reviews
        </Link>
        <span className="text-muted-foreground">/</span>
        <DealLink tx={tx} />
        <span className="text-xs text-muted-foreground">{txKind(tx)}</span>
        <LaneChip lane={tx.lane} />
        <FundingChip type={tx.fundingType} />
        <span className="text-xs text-muted-foreground">
          Closing {shortDate(tx.closingDate)} · {relDay(data.now, tx.closingDate)}
        </span>
        {preReview && (
          <Chip tone="info">
            {tx.lane === "needs_correction"
              ? "Returned to agent · review new copies as they arrive"
              : "Pre-review · not submitted yet"}{" "}
            <TraceTag id="pre-review" />
          </Chip>
        )}
        {tx.closingCheck && <Chip tone="warn">Amendment: closing date unconfirmed</Chip>}
        <div className="ml-auto flex items-center gap-2">
          {strict && <StageTrack stages={tx.stages} />}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_300px]">
        {/* Checklist */}
        <aside className="surface-card max-h-[calc(100vh-170px)] overflow-y-auto p-2">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <PersonChip person={personOf(data, tx.agentId)} sub="Agent" />
          </div>
          {Array.from(new Set(reqs.map((r) => r.rule.phase))).map((p) => (
            <div key={p} className="mt-2">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {PHASE_LABEL[p]}
              </p>
              <ul className="mt-1 space-y-0.5">
                {reqs
                  .filter((r) => r.rule.phase === p)
                  .map((r) => (
                    <li key={r.rule.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(r.rule.id)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs",
                          current?.rule.id === r.rule.id ? "bg-accent" : "hover:bg-secondary",
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate" title={r.rule.title}>
                          {r.rule.title}
                        </span>
                        <ReqChip status={r.status} />
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          {orphans.length > 0 && (
            <div className="mt-2">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Other documents
              </p>
              <ul className="mt-1 space-y-0.5">
                {orphans.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(`doc:${d.id}`)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs",
                        orphan?.id === d.id ? "bg-accent" : "hover:bg-secondary",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{d.name}</span>
                      <Chip
                        tone={
                          d.review === "on_file"
                            ? "info"
                            : d.review === "approved"
                              ? "ok"
                              : "urgent"
                        }
                      >
                        {d.review === "on_file"
                          ? "To review"
                          : d.review === "approved"
                            ? "Approved"
                            : "Rejected"}
                      </Chip>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        {/* Document */}
        <section className="surface-card flex min-h-[600px] flex-col">
          <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {orphan ? "Other document" : (current?.rule.title ?? "—")}
            </p>
            {doc && <span className="text-xs text-muted-foreground">{doc.name}</span>}
            {current && <ReqChip status={current.status} />}
          </div>
          <div className="flex-1 overflow-y-auto bg-secondary/50 p-6">
            {doc ? (
              <DocPreview doc={doc} />
            ) : current?.exemption ? (
              <EmptyState
                title="Exemption requested"
                body={`“${current.exemption.reason}” — ${personOf(data, current.exemption.requestedBy)?.name}`}
              />
            ) : (
              <EmptyState
                title="No document on file"
                body="The agent hasn't uploaded this item yet."
              />
            )}
          </div>
          {/* 4a (A): waive a required item outright, with the reason and approver recorded */}
          {current &&
            !orphan &&
            current.rule.level === "required" &&
            ["required_now", "required_later", "denied", "exemption_requested"].includes(current.status) &&
            canIn(actor, "review.waive", tx.officeId) &&
            tx.agentId !== actor.id &&
            !tx.filedAt && (
              <WaiveBar
                title={current.rule.title}
                exemptible={current.rule.exemptible}
                mandatory={Boolean(current.rule.mandatory)}
                canMandatory={canIn(actor, "review.mandatory", tx.officeId)}
                onWaive={(reason) => waiveRequirement(tx.id, current.rule.id, reason)}
              />
            )}
          {/* Decision bar */}
          {((canDecideDoc &&
            doc?.review === "on_file" &&
            (orphan || current?.status === "on_file")) ||
            (canReview && current?.status === "exemption_requested")) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
              {doc && doc.review === "on_file" && (orphan || current?.status === "on_file") ? (
                <>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value as RejectReason | "")}
                    aria-label="Reason for rejecting"
                    className="h-9 rounded-full border border-border bg-surface px-3 text-sm"
                  >
                    <option value="">Reason (required to reject)</option>
                    {(Object.keys(REASON_LABEL) as RejectReason[]).map((r) => (
                      <option key={r} value={r}>
                        {REASON_LABEL[r]}
                      </option>
                    ))}
                  </select>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="What to fix (the agent and the next reviewer see this)"
                    aria-label="Correction note"
                    className="h-9 min-w-56 flex-1 rounded-full border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                  />
                  <Btn
                    variant="danger"
                    disabled={!note.trim() || !reason}
                    title={!reason || !note.trim() ? "Pick a reason and say what to fix" : ""}
                    onClick={() => {
                      reviewDoc(doc.id, false, note.trim(), reason as RejectReason);
                      goNext();
                    }}
                  >
                    <X className="size-4" /> Reject
                  </Btn>
                  <Btn
                    onClick={() => {
                      reviewDoc(doc.id, true);
                      goNext();
                    }}
                  >
                    <Check className="size-4" /> Approve
                  </Btn>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm">Decide exemption for {current!.rule.title}</span>
                  <Btn
                    variant="danger"
                    onClick={() => decideExemption(tx.id, current!.rule.id, false)}
                  >
                    <ShieldX className="size-4" /> Deny
                  </Btn>
                  <Btn onClick={() => decideExemption(tx.id, current!.rule.id, true)}>
                    <ShieldCheck className="size-4" /> Grant exemption
                  </Btn>
                </>
              )}
            </div>
          )}
        </section>

        {/* Right rail: AI + file decision */}
        <aside className="space-y-4">
          {doc && (
            <div className="surface-card p-4">
              <DocThread doc={doc} tx={tx} />
            </div>
          )}
          <LinkedDealCard tx={tx} />
          {strict && (
            <p className="text-xs text-muted-foreground">
              Review notices for {data.offices.find((o) => o.id === tx.officeId)?.name} go to{" "}
              {holdersOf(data.people, "notices", tx.officeId).map((p) => p.name).join(", ") || "nobody yet"}.{" "}
              <TraceTag id="reviewer-roles" />
            </p>
          )}
          {data.licenses.aiReview && doc && <AIPanel doc={doc} />}
          <FileDecision
            reqs={reqs}
            canReview={canReview}
            blockersCount={blockers.length}
            txId={tx.id}
            step={step}
            canFinal={can(actor, "review.final")}
            brokerName={data.people.find((p) => p.role === "broker")?.name ?? "the broker"}
          />
          {strict && (tx.changeRequests.length > 0 || tx.locked) && <LockedTerms tx={tx} />}
          {strict && tx.lane === "approved" && next && (
            <div className="surface-card p-4">
              <div className="mb-2 flex items-center gap-2">
                <p className="text-sm font-semibold">Next stage: {STAGE_LABEL[next]}</p>
                <BrokerOSTag />
              </div>
              {can(actor, `stage.${next}`) ? (
                next === "funding" ? (
                  <Link
                    to="/funding"
                    className="inline-flex rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                  >
                    Open funding
                  </Link>
                ) : (
                  <Btn onClick={() => completeStage(tx.id, next)}>Complete {STAGE_LABEL[next]}</Btn>
                )
              ) : (
                <p className="text-xs text-muted-foreground">
                  {next === "funding" || next === "filing"
                    ? "Office manager or broker completes this stage."
                    : "Compliance completes this stage."}
                </p>
              )}
            </div>
          )}
        </aside>
      </div>
    </FoundationShell>
  );
}

function FileDecision({
  reqs,
  canReview,
  blockersCount,
  txId,
  step,
  canFinal,
  brokerName,
}: {
  reqs: Requirement[];
  canReview: boolean;
  blockersCount: number;
  txId: string;
  step: "preliminary" | "broker" | undefined;
  canFinal: boolean;
  brokerName: string;
}) {
  const denied = reqs.filter((r) => r.status === "denied").length;
  const toReview = reqs.filter(
    (r) => r.status === "on_file" || r.status === "exemption_requested",
  ).length;
  if (!canReview) return null;
  return (
    <div className="surface-card p-4">
      <p className="text-sm font-semibold">File decision</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {toReview} to review · {denied} denied · {blockersCount} blocking approval
      </p>
      {step && (
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          <Chip tone={step === "broker" ? "info" : "muted"}>
            {step === "broker"
              ? "Step 2 of 2 · Broker approval"
              : "Step 1 of 2 · Preliminary review"}
          </Chip>
          <TraceTag id="two-tier-review" />
        </div>
      )}
      <div className="mt-3 flex flex-col gap-2">
        {step === "preliminary" ? (
          <Btn
            disabled={blockersCount > 0}
            title={blockersCount ? "Every required item must be approved or exempt" : ""}
            onClick={() => sendToBroker(txId)}
          >
            <Check className="size-4" /> Send to {brokerName.split(" ")[0]} for approval
          </Btn>
        ) : step === "broker" && !canFinal ? (
          <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
            Waiting on {brokerName} for final approval.
          </p>
        ) : (
          <Btn
            disabled={blockersCount > 0}
            title={blockersCount ? "Every required item must be approved or exempt" : ""}
            onClick={() => completeStage(txId, "approval")}
          >
            <Check className="size-4" />{" "}
            {step === "broker" ? "Give final approval" : "Approve file"}
          </Btn>
        )}
        <Btn variant="outline" disabled={denied === 0} onClick={() => returnToAgent(txId)}>
          <Send className="size-4" /> Return to agent with summary
        </Btn>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Rejected items become tasks for the agent with your reason and note; the thread stays on the
        document.
      </p>
    </div>
  );
}

/** Mock rendering of a PDF page with AI highlights. */
function DocPreview({ doc }: { doc: DocFile }) {
  const findings = doc.ai?.findings.filter((f) => !f.resolution) ?? [];
  return (
    <div className="mx-auto max-w-[560px] space-y-6">
      {Array.from({ length: Math.min(doc.pages, 3) }, (_, i) => i + 1).map((page) => (
        <div key={page} className="relative aspect-[8.5/11] rounded-sm bg-white p-8 shadow-md">
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
            {doc.name} · page {page}
          </p>
          <div className="space-y-2">
            {Array.from({ length: 18 }, (_, j) => (
              <div
                key={j}
                className="h-1.5 rounded bg-neutral-200"
                style={{ width: `${55 + ((j * 37 + page * 13) % 40)}%` }}
              />
            ))}
          </div>
          <div className="absolute bottom-10 left-8 right-8 flex justify-between text-[9px] text-neutral-400">
            <span>Buyer initials ____</span>
            <span>Seller initials ____</span>
          </div>
          {findings
            .filter((f) => f.page === page)
            .map((f) => (
              <div
                key={f.id}
                title={f.title}
                className="absolute rounded border-2 border-brand bg-brand/10"
                style={{
                  left: `${f.box.x}%`,
                  top: `${f.box.y}%`,
                  width: `${f.box.w}%`,
                  height: `${f.box.h}%`,
                }}
              />
            ))}
        </div>
      ))}
    </div>
  );
}

function AIPanel({ doc }: { doc: DocFile }) {
  const used = useData().aiReviewsUsed;
  const open = doc.ai?.findings.filter((f) => !f.resolution) ?? [];
  return (
    <div className="surface-card p-4">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <p className="text-sm font-semibold">AI review</p>
        <Chip tone="brand">Paid add-on</Chip>
        <TraceTag id="ai-metering" className="ml-auto" />
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Billed per file · {used} files reviewed this month · metering is not built yet
      </p>
      {!doc.ai ? (
        <div className="mt-2">
          <Btn size="sm" variant="outline" onClick={() => runAIReview(doc.id)}>
            <Sparkles className="size-3" /> Review with AI (1 file)
          </Btn>
        </div>
      ) : open.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">Reviewed by AI · no open suggestions.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {open.map((f) => (
            <li key={f.id} className="rounded-xl border border-brand/30 bg-brand-soft/50 p-3">
              <p className="text-sm font-medium">
                {f.title}{" "}
                <span className="text-xs font-normal text-muted-foreground">· page {f.page}</span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{f.detail}</p>
              <div className="mt-2 flex gap-2">
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => resolveFinding(doc.id, f.id, "commented")}
                >
                  <MessageSquarePlus className="size-3" /> Add as comment
                </Btn>
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => resolveFinding(doc.id, f.id, "ignored")}
                >
                  Ignore
                </Btn>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">
        Suggestions only. The reviewer decides; AI never approves.
      </p>
    </div>
  );
}

/** 4a (A): reviewer waiver with a required reason (Gong call 31: "does the reviewer have the authority to waive"). */
function WaiveBar({
  title,
  exemptible,
  mandatory,
  canMandatory,
  onWaive,
}: {
  title: string;
  exemptible: boolean;
  mandatory: boolean;
  canMandatory: boolean;
  onWaive: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  // Exemptible items: the reviewer waives and is the approver. Mandatory or non-exemptible items: the reviewer
  // proposes and the managing broker approves (critic Q6/Q7).
  const needsBroker = mandatory || !exemptible;
  const propose = needsBroker && !canMandatory;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border bg-warn-soft/40 px-4 py-2">
      <span className="text-xs text-muted-foreground">
        {propose
          ? `${title} is ${mandatory ? "office-mandatory" : "not exemptible"}: you can propose a waiver; the managing broker approves it.`
          : `Waive ${title} for this deal? The reason and your name go on the file as the approver.`}
      </span>
      {(
        <>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason for waiving"
            placeholder="Reason (required)"
            className="h-8 min-w-56 flex-1 rounded-full border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
          />
          <Btn
            size="sm"
            variant="outline"
            disabled={!reason.trim()}
            onClick={() => {
              onWaive(reason.trim());
              setReason("");
            }}
          >
            {propose ? "Propose waiver" : "Waive"}
          </Btn>
        </>
      )}
      <TraceTag id="checklist-rules" />
    </div>
  );
}
