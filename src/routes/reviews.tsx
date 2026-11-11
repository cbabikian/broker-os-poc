import { useMemo, useState } from "react";
import { aiOn } from "@/domain/aiVisibility";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardCheck, Sparkles } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Card,
  Chip,
  EmptyState,
  FundingChip,
  PageHeader,
  PersonChip,
  Segmented,
  Select,
  Stat,
  StageTrack,
} from "@/components/kit";
import { nextStage } from "@/domain/actions";
import { daysFrom, LANE_LABEL, officeOf, personOf, relDay, txKind } from "@/domain/format";
import { brokerOSOn, can } from "@/domain/permissions";
import { computeRequirements, requirementSummary } from "@/domain/requirements";
import { useActor, useData, useSession } from "@/domain/store";
import { actionableFor } from "@/domain/queue";
import { firstLook, metered } from "@/domain/ai4c";
import type { ReviewLane } from "@/domain/types";
import { NewDocsQueue, newDocRows, recentCutoff } from "@/features/review/NewDocsQueue";
import { RejectionsQueue, ReviewRightsPanel } from "@/features/review/Rejections";
import { DueByClosingPanel, ReviewLoadPanel } from "@/features/review/LabReviewPanels";
import { assignedReviewer, dueSummary, dueRows, unassignedPending } from "@/domain/lab";
import { rejectionRows } from "@/domain/queue";
import { cn } from "@/lib/utils";
import { TraceTag } from "@/trace/TraceUI";
import { AiMeter } from "@/features/ai/AiBits";

export const Route = createFileRoute("/reviews")({
  head: () => ({ meta: [{ title: "Reviews | Transact" }] }),
  component: ReviewsPage,
});

type LaneFilter = Exclude<ReviewLane, "none"> | "broker_approval";
type Kind = "all" | "listing" | "contract" | "lease";
const kindOf = (t: { type: string; side: string }): Exclude<Kind, "all"> =>
  t.type === "lease" ? "lease" : t.side === "seller" ? "listing" : "contract";

function ReviewsPage() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = brokerOSOn(data, client);
  const [lane, setLane] = useState<LaneFilter>(
    actor.role === "broker" && data.settings.reviewTiers === 2
      ? "broker_approval"
      : "pending_review",
  );
  const [mine, setMine] = useState(true);
  const [view, setView] = useState<"files" | "docs" | "rejections" | "rights" | "due" | "load">("files");
  const [office, setOffice] = useState("all");
  const [funding, setFunding] = useState<"all" | "table" | "standard">("all");
  const [kind, setKind] = useState<Kind>("all");
  const tiers = data.settings.reviewTiers;
  const inLane = (t: (typeof data.transactions)[number], l: LaneFilter) =>
    l === "broker_approval"
      ? t.lane === "pending_review" && t.reviewStep === "broker"
      : l === "pending_review"
        ? t.lane === "pending_review" && t.reviewStep !== "broker"
        : t.lane === l;

  const all = data.transactions.filter((t) => t.lane !== "none" && t.status !== "released");
  const counts = Object.fromEntries(
    (
      [
        "pending_review",
        "broker_approval",
        "needs_correction",
        "submission_required",
        "approved",
      ] as LaneFilter[]
    ).map((l) => [
      l,
      all.filter((t) => inLane(t, l) && (l !== "approved" || nextStage(t.stages))).length,
    ]),
  ) as Record<LaneFilter, number>;

  const rows = useMemo(
    () =>
      all
        .filter((t) => inLane(t, lane))
        .filter((t) => lane !== "approved" || nextStage(t.stages))
        .filter((t) => kind === "all" || kindOf(t) === kind)
        .filter((t) => office === "all" || t.officeId === office)
        .filter((t) => funding === "all" || t.fundingType === funding)
        .filter(
          (t) =>
            !strict ||
            !mine ||
            lane === "needs_correction" ||
            lane === "submission_required" ||
            // Lab H2 (critic X2): a file assigned to someone else is theirs, not "mine", unless I do final review.
            (actionableFor(t, actor) &&
              (t.lane !== "pending_review" || !assignedReviewer(t, data) || assignedReviewer(t, data)!.id === actor.id || can(actor, "review.final"))),
        )
        .sort((a, b) => (a.closingDate ?? "9").localeCompare(b.closingDate ?? "9")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, lane, office, funding, kind, mine, actor, data, strict],
  );

  if (!can(actor, "queue.view") || client === "personal")
    return (
      <FoundationShell>
        <PageHeader eyebrow="Transact" icon={ClipboardCheck} title="Reviews" />
        <Card>
          <EmptyState
            title="Reviews are for brokerage staff"
            body="Switch persona to Priya (Compliance) or Marcus (Office Manager) in the Demo panel."
          />
        </Card>
      </FoundationShell>
    );

  const inReview = all.filter((t) => t.lane === "pending_review");
  const urgentTable = inReview.filter(
    (t) => t.fundingType === "table" && (daysFrom(data.now, t.closingDate) ?? 99) <= 2,
  ).length;
  const exemptions = inReview.reduce(
    (n, t) => n + t.exemptions.filter((e) => e.state === "requested").length,
    0,
  );
  const oldest = inReview.reduce(
    (m, t) => Math.max(m, -(daysFrom(data.now, t.submittedAt) ?? 0)),
    0,
  );

  return (
    <FoundationShell wide>
      <PageHeader
        eyebrow="Transact"
        icon={ClipboardCheck}
        title="Reviews"
        subtitle={
          strict
            ? "Every office's files in one queue, ordered by closing date."
            : "Files sent for review in this office."
        }
        actions={
          strict ? (
            <>
              <TraceTag id="two-tier-review" />
              {tiers === 2 && <Chip tone="info">Two-tier review</Chip>}
              <BrokerOSTag />
            </>
          ) : (
            <Chip>Light Transact review</Chip>
          )
        }
      />

      {strict && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="In review" value={inReview.length} />
          <Stat
            label="Paid at the table, closing ≤ 2 days"
            value={urgentTable}
            tone={urgentTable ? "urgent" : "default"}
          />
          <Stat
            label="Exemptions waiting"
            value={exemptions}
            tone={exemptions ? "warn" : "default"}
          />
          <Stat label="Oldest submission" value={`${oldest}d`} hint="days in the queue" />
        </div>
      )}

      {strict && can(actor, "doc.review") && (
        <div className="mb-3">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "files", label: "Files" },
              {
                value: "docs",
                label: "New documents",
                count: newDocRows(data, actor, office).filter(
                  ({ d }) => d.uploadedAt >= recentCutoff(data.now),
                ).length,
              },
              {
                value: "rejections",
                label: "Rejections",
                count: rejectionRows(data, office).filter((r) => r.state !== "resolved").length,
              },
              { value: "rights", label: "Review rights" },
              // Lab 4a-exploratory hypotheses H1 and H2.
              { value: "due", label: "Due by closing", count: dueSummary(dueRows(data, office)).late },
              { value: "load", label: "Load", count: unassignedPending(data, office).length },
            ]}
          />
        </div>
      )}
      {view === "docs" && strict && can(actor, "doc.review") ? (
        <div className="space-y-4">
          <NewDocsQueue office={office} onOffice={setOffice} />
          {/* 4b: the D6 meter sits with the queue the AI feeds. */}
          <div className="max-w-md"><AiMeter /></div>
        </div>
      ) : view === "rejections" && strict && can(actor, "doc.review") ? (
        <RejectionsQueue office={office} />
      ) : view === "rights" && strict && can(actor, "doc.review") ? (
        <ReviewRightsPanel />
      ) : view === "due" && strict && can(actor, "doc.review") ? (
        <DueByClosingPanel office={office} />
      ) : view === "load" && strict && can(actor, "doc.review") ? (
        <ReviewLoadPanel office={office} />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented
              value={lane}
              onChange={setLane}
              options={(strict
                ? ([
                    "pending_review",
                    ...(tiers === 2 ? (["broker_approval"] as const) : []),
                    "needs_correction",
                    "submission_required",
                    "approved",
                  ] as LaneFilter[])
                : (["pending_review", "needs_correction"] as LaneFilter[])
              ).map((l) => ({
                value: l,
                label:
                  l === "approved"
                    ? "Payouts & filing"
                    : l === "broker_approval"
                      ? "Broker approval"
                      : l === "pending_review" && strict && tiers === 2
                        ? "Preliminary review"
                        : LANE_LABEL[l],
                count: counts[l],
              }))}
            />
            {strict && (
              <>
                <label className="ml-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={mine}
                    onChange={(e) => setMine(e.target.checked)}
                    className="size-4 accent-[var(--primary)]"
                  />
                  Actionable for me
                </label>
                <Select
                  label="Office"
                  value={office}
                  onChange={setOffice}
                  options={[
                    { value: "all", label: "All offices" },
                    ...data.offices.map((o) => ({ value: o.id, label: o.name })),
                  ]}
                />
                <Select
                  label="File type"
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: "all", label: "All files" },
                    { value: "listing", label: "Listings" },
                    { value: "contract", label: "Contracts & offers" },
                    { value: "lease", label: "Leases" },
                  ]}
                />
                <TraceTag id="queue-split" />
                <Select
                  label="Payouts"
                  value={funding}
                  onChange={setFunding}
                  options={[
                    { value: "all", label: "Any payout timing" },
                    { value: "table", label: "Paid at the table" },
                    { value: "standard", label: "Standard" },
                  ]}
                />
              </>
            )}
            <span className="ml-auto text-sm text-muted-foreground">{rows.length} files</span>
          </div>

          <Card pad={false}>
            {rows.length === 0 ? (
              <EmptyState
                title="Queue clear"
                body={
                  mine
                    ? "Nothing waiting on you in this lane. Untick “Actionable for me” to see everything."
                    : "Nothing in this lane."
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Closing</th>
                      <th className="px-4 py-2.5">File</th>
                      <th className="px-4 py-2.5">Agent</th>
                      <th className="px-4 py-2.5">To review</th>
                      {strict && <th className="px-4 py-2.5">Flags</th>}
                      {strict && <th className="px-4 py-2.5">Stages</th>}
                      <th className="px-4 py-2.5">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((t) => {
                      const reqs = computeRequirements(t, data, strict);
                      const s = requirementSummary(reqs);
                      const d = daysFrom(data.now, t.closingDate);
                      const ai = data.documents
                        .filter((x) => x.txId === t.id && x.review === "on_file")
                        .reduce(
                          (n, x) => n + (x.ai?.findings.filter((f) => !f.resolution).length ?? 0),
                          0,
                        );
                      const ex = t.exemptions.filter((e) => e.state === "requested").length;
                      return (
                        <tr key={t.id} className="hover:bg-secondary/40">
                          <td className="px-4 py-2.5">
                            <span
                              className={cn(
                                "font-semibold",
                                d !== null && d <= 1
                                  ? "text-urgent"
                                  : d !== null && d <= 3
                                    ? "text-warn"
                                    : "",
                              )}
                            >
                              {relDay(data.now, t.closingDate)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <Link
                              to="/reviews/$txId"
                              params={{ txId: t.id }}
                              className="font-medium hover:text-primary hover:underline"
                            >
                              {t.address}
                            </Link>
                            <p className="text-xs text-muted-foreground">
                              {txKind(t)} · {officeOf(data, t.officeId)?.code}
                            </p>
                          </td>
                          <td className="px-4 py-2.5">
                            <PersonChip person={personOf(data, t.agentId)} />
                          </td>
                          <td className="px-4 py-2.5">
                            {s.toReview > 0 ? (
                              <Chip tone="info">{s.toReview} items</Chip>
                            ) : s.requiredNow > 0 ? (
                              <Chip tone="urgent">{s.requiredNow} missing</Chip>
                            ) : (
                              <Chip tone="ok">None</Chip>
                            )}
                          </td>
                          {strict && (
                            <td className="px-4 py-2.5">
                              <div className="flex flex-wrap gap-1">
                                <FundingChip type={t.fundingType} />
                                {ex > 0 && <Chip tone="warn">{ex} exemption</Chip>}
                                {t.changeRequests.some((c) => c.state === "requested") && (
                                  <Chip tone="warn">Change request</Chip>
                                )}
                                {ai > 0 && aiOn(data) && (
                                  <Chip tone="brand">
                                    <Sparkles className="size-3" /> {ai}
                                  </Chip>
                                )}
                                {/* 4c: the first look's open findings, where the reviewer picks the next file. */}
                                {aiOn(data) && (() => {
                                  const fl = firstLook(data, t);
                                  if (!fl) return null;
                                  // Critic X9: counts only once the report has been opened (metered); before that, "available".
                                  if (!metered(t, "E"))
                                    return (
                                      <Chip tone="brand">
                                        <Sparkles className="size-3" /> First look available
                                      </Chip>
                                    );
                                  return fl.open > 0 ? (
                                    <Chip tone={fl.blocks ? "urgent" : "brand"}>
                                      <Sparkles className="size-3" /> First look: {fl.blocks} block · {fl.toCheck} check
                                    </Chip>
                                  ) : (
                                    <Chip tone="ok">
                                      <Sparkles className="size-3" /> First look clean
                                    </Chip>
                                  );
                                })()}
                                {t.status === "fell_through" && (
                                  <Chip tone="urgent">Fell through</Chip>
                                )}
                                {t.closingCheck && (
                                  <Chip tone="warn">Closing date unconfirmed</Chip>
                                )}
                                {t.linkedTxId && <Chip tone="info">In-house</Chip>}
                              </div>
                            </td>
                          )}
                          {strict && (
                            <td className="px-4 py-2.5">
                              <StageTrack stages={t.stages} compact />
                            </td>
                          )}
                          <td className="px-4 py-2.5 text-muted-foreground">
                            {t.submittedAt ? relDay(data.now, t.submittedAt) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </FoundationShell>
  );
}
