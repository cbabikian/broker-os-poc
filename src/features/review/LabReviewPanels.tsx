/**
 * Intelligence Lab run 4a-exploratory: the two reviewer-side hypothesis panels on /reviews.
 *  H1 "Due by closing": review is due lead days before the closing date; files nobody submitted surface first.
 *  H2 "Load": who holds which pending files; the least-loaded reviewer gets the next submission; reassign.
 * Both are hypotheses (nobody asked for them): see src/trace/cards.lab.ts for the validation question.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { BellRing, Scale } from "lucide-react";
import { BrokerOSTag, Btn, Card, Chip, DealLink, EmptyState, LaneChip, PersonChip, Select, Stat } from "@/components/kit";
import { nudgeAgent, reassignReview, reassignTargets, setReviewLeadDays, setReviewPoint } from "@/domain/actions";
import { officeOf, personOf, relDay, shortDate } from "@/domain/format";
import {
  assignedReviewer,
  dueRows,
  dueSummary,
  reviewLeadDays,
  reviewerLoad,
  unassignedPending,
  type DueRow,
} from "@/domain/lab";
import { can, canIn } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import type { ReviewPoint } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

const POINT_LABEL: Record<ReviewPoint, string> = { submission: "At submission", funding: "At funding" };

const dueTone = (r: DueRow): "muted" | "warn" | "urgent" | "ok" =>
  r.late ? "urgent" : r.state === "no_closing_date" ? "warn" : r.daysLeft !== undefined && r.daysLeft <= 7 ? "warn" : "muted";
const dueLabel = (r: DueRow) =>
  r.state === "no_closing_date"
    ? "No closing date"
    : r.late
      ? `${Math.abs(r.daysLeft!)}d past due`
      : r.daysLeft === 0
        ? "Due today"
        : `Due in ${r.daysLeft}d`;

/** H1 · files ordered by the date their review must be done, unsubmitted ones flagged, with a nudge. */
export function DueByClosingPanel({ office }: { office: string }) {
  const data = useData();
  const actor = useActor();
  const rows = dueRows(data, office);
  const s = dueSummary(rows);
  const manage = can(actor, "settings.manage");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Past the review-due date" value={s.late} tone={s.late ? "urgent" : "default"} />
        <Stat label="Due within 7 days" value={s.dueSoon} tone={s.dueSoon ? "warn" : "default"} />
        <Stat label="Unsubmitted, review due ≤ 7 days" value={s.unsubmittedSoon} tone={s.unsubmittedSoon ? "warn" : "default"} hint="agents who never hit review" />
        <Stat label="No closing date on file" value={s.noClosingDate} tone={s.noClosingDate ? "warn" : "default"} hint="can't be scheduled" />
      </div>
      <Card
        pad={false}
        title={`Review due ${reviewLeadDays(data)} days before closing`}
        action={
          <span className="flex items-center gap-2">
            {manage && (
              <Select
                label="Lead"
                value={String(reviewLeadDays(data))}
                onChange={(v: string) => setReviewLeadDays(Number(v))}
                options={[1, 2, 3, 5, 7].map((n) => ({ value: String(n), label: `${n} day${n === 1 ? "" : "s"}` }))}
              />
            )}
            <TraceTag id="review-by-closing" />
            <BrokerOSTag />
          </span>
        }
      >
        <div className="border-b border-border px-4 py-2 text-xs text-muted-foreground">
          Hypothesis: nobody asked for this. The evidence shows files that reach closing unsubmitted and brokerages
          that review at payment time; the bet is that a due date derived from closing, with a nudge, gets files in
          earlier. Review point per office ("at submission": due {reviewLeadDays(data)} days before closing; "at
          funding": due on the closing date, review happens on executed documents):{" "}
          {data.offices.map((o) => (
            <span key={o.id} className="mr-2 inline-flex items-center gap-1">
              {o.code}
              {manage || (actor.role === "office_manager" && actor.officeId === o.id) ? (
                <select
                  className="rounded border border-border bg-surface px-1 py-0.5 text-xs"
                  value={data.settings.reviewPoint?.[o.id] ?? "submission"}
                  onChange={(e) => setReviewPoint(o.id, e.target.value as ReviewPoint)}
                >
                  {(Object.keys(POINT_LABEL) as ReviewPoint[]).map((p) => (
                    <option key={p} value={p}>
                      {POINT_LABEL[p]}
                    </option>
                  ))}
                </select>
              ) : (
                <Chip tone="muted">{POINT_LABEL[data.settings.reviewPoint?.[o.id] ?? "submission"]}</Chip>
              )}
            </span>
          ))}
        </div>
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState title="Nothing waiting" body="Every active file is reviewed, or there are no active files in this office." />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => {
              const canNudge = canIn(actor, "review.nudge", r.tx.officeId) && (r.state === "unsubmitted" || r.state === "no_closing_date");
              return (
                <li key={r.tx.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                  <Chip tone={dueTone(r)}>{dueLabel(r)}</Chip>
                  <span className="min-w-0 flex-1">
                    <DealLink tx={r.tx} />
                    <span className="block text-xs text-muted-foreground">
                      {officeOf(data, r.tx.officeId)?.name} · {POINT_LABEL[r.point]}
                      {r.tx.closingDate ? ` · closing ${shortDate(r.tx.closingDate)}` : ""}
                      {r.due ? ` · review by ${r.due}` : ""}
                    </span>
                  </span>
                  <PersonChip person={personOf(data, r.tx.agentId)} sub="agent" />
                  {r.state === "unsubmitted" ? <Chip tone="warn">Not submitted</Chip> : <LaneChip lane={r.tx.lane} />}
                  {r.nudged ? (
                    <Chip tone="muted">Nudged</Chip>
                  ) : canNudge ? (
                    <Btn size="sm" variant="outline" onClick={() => nudgeAgent(r.tx.id)} title="One task for the agent; it can't be ticked away, and escalates to you the day after the due date">
                      <BellRing className="size-3" /> Nudge agent
                    </Btn>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

/** H2 · open files per reviewer; the next submission goes to the lightest desk; reassign from here. */
export function ReviewLoadPanel({ office }: { office: string }) {
  const data = useData();
  const actor = useActor();
  const [who, setWho] = useState<string>("");
  const load = reviewerLoad(data, office);
  const unassigned = unassignedPending(data, office);
  const pending = data.transactions
    .filter((t) => t.lane === "pending_review" && t.status === "active" && (office === "all" || t.officeId === office))
    .filter((t) => !who || assignedReviewer(t, data)?.id === who)
    .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
  const heaviest = load[0];
  // Critic X14: the "who gets the next file" hint is per office; with every office shown it can't be stated.
  const lightest = office === "all" ? undefined : [...load].filter((r) => r.person.role !== "broker").sort((a, b) => a.open - b.open || a.person.name.localeCompare(b.person.name))[0];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Heaviest desk" value={heaviest ? heaviest.open : "—"} hint={heaviest?.person.name} tone={heaviest && heaviest.open >= 4 ? "warn" : "default"} />
        <Stat label="Lightest desk" value={lightest ? lightest.open : "—"} hint={lightest ? `${lightest.person.name} gets this office's next file` : "pick one office to see who gets the next file"} />
        <Stat label="Oldest wait" value={`${Math.max(0, ...load.map((r) => r.oldestWaitingDays))}d`} hint="since submission" />
        <Stat label="Unassigned" value={unassigned.length} tone={unassigned.length ? "urgent" : "default"} hint="nobody may review there, or a grant went away" />
      </div>
      <Card
        pad={false}
        title="Reviewer load"
        action={
          <span className="flex items-center gap-2">
            <TraceTag id="review-load" />
            <BrokerOSTag />
          </span>
        }
      >
        <div className="border-b border-border px-4 py-2 text-xs text-muted-foreground">
          Hypothesis: nobody asked for this. A few people review a lot; the bet is that assigning each submission to
          the reviewer with the fewest open files, and showing the load, shortens the wait. The assignment filters
          "Actionable for me" on the Files view; it does not stop another reviewer opening the file, and review
          notices are not routed by it (not built). Assignments are re-checked against the per-office rights every
          time, so a revoked grant makes a file unassigned.
        </div>
        <ul className="divide-y divide-border">
          {load.map((r) => (
            <li key={r.person.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
              <PersonChip person={r.person} sub={r.offices.map((o) => officeOf(data, o)?.code).join(" · ")} />
              <span className="flex-1" />
              <Chip tone={r.open >= 4 ? "warn" : r.open ? "muted" : "ok"}>{r.open} open</Chip>
              {r.open > 0 && <span className="text-xs text-muted-foreground">oldest {r.oldestWaitingDays}d</span>}
              <Btn size="sm" variant={who === r.person.id ? "primary" : "ghost"} onClick={() => setWho(who === r.person.id ? "" : r.person.id)}>
                {who === r.person.id ? "Showing" : "Show files"}
              </Btn>
            </li>
          ))}
        </ul>
      </Card>
      <Card pad={false} title={who ? `Files with ${personOf(data, who)?.name}` : "Pending files and their reviewer"}>
        {pending.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No pending files" body="Submitted files appear here with the reviewer they were assigned to." />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {pending.map((t) => {
              const r = assignedReviewer(t, data);
              const self = r?.id === actor.id;
              const mayReassign = self || canIn(actor, "review.assign", t.officeId);
              const targets = reassignTargets(data, t).filter((p) => p.id !== r?.id);
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <Link to="/reviews/$txId" params={{ txId: t.id }} search={{}} className="font-medium text-foreground hover:text-primary hover:underline">
                      {t.address}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {officeOf(data, t.officeId)?.name} · submitted {relDay(data.now, t.submittedAt)} · {personOf(data, t.agentId)?.name}
                    </span>
                  </span>
                  {r ? <PersonChip person={r} sub="reviewer" /> : <Chip tone="urgent">Unassigned</Chip>}
                  {mayReassign && targets.length > 0 && (
                    <Select
                      label="Move to"
                      value=""
                      onChange={(v: string) => v && reassignReview(t.id, v)}
                      options={[{ value: "", label: "…" }, ...targets.map((p) => ({ value: p.id, label: p.name }))]}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <Scale className="size-3" /> Assignment is least-open-files, ties by name; the broker only when nobody else may review in the office. A resubmission keeps its reviewer.
      </p>
    </div>
  );
}
