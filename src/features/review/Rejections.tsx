import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ShieldCheck, UserCheck } from "lucide-react";
import { BrokerOSTag, Btn, Card, Chip, EmptyState, PersonChip, Select, Stat } from "@/components/kit";
import { escalateOverdueRejections, grantReviewRights, setRejectionDueDays } from "@/domain/actions";
import { officeOf, personOf, relDay } from "@/domain/format";
import { can, holdersOf, ROLE_LABEL } from "@/domain/permissions";
import { medianResolutionHours, rejectionRows, type RejectionState } from "@/domain/queue";
import { useActor, useData } from "@/domain/store";
import type { ReviewRight } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

const STATE_LABEL: Record<RejectionState, string> = { open: "Open", overdue: "Overdue", escalated: "Escalated", resolved: "Resolved" };
const STATE_TONE: Record<RejectionState, "muted" | "warn" | "urgent" | "ok"> = { open: "muted", overdue: "warn", escalated: "urgent", resolved: "ok" };

/** 4a (C): every rejection is an owned task; the queue shows who owns it, when it's due and how long it took. */
export function RejectionsQueue({ office }: { office: string }) {
  const data = useData();
  const [state, setState] = useState<RejectionState | "all">("all");
  // Escalation fires when the queue is opened (no scheduler in the POC).
  useEffect(() => {
    escalateOverdueRejections();
  }, []);
  const rows = rejectionRows(data, office).filter((r) => state === "all" || r.state === state);
  const all = rejectionRows(data, office);
  const median = medianResolutionHours(all);
  const open = all.filter((r) => r.state !== "resolved");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open rejections" value={open.length} tone={open.length ? "warn" : "default"} />
        <Stat label="Overdue" value={all.filter((r) => r.state === "overdue").length} tone={all.some((r) => r.state === "overdue") ? "warn" : "default"} />
        <Stat label="Escalated" value={all.filter((r) => r.state === "escalated").length} tone={all.some((r) => r.state === "escalated") ? "urgent" : "default"} />
        <Stat label="Median time to resolution" value={median === null ? "—" : `${median}h`} hint={`${all.filter((r) => r.state === "resolved").length} resolved`} />
      </div>
      <Card
        pad={false}
        title="Rejections as owned tasks"
        action={
          <span className="flex items-center gap-2">
            <Select
              label="Show"
              value={state}
              onChange={(v: RejectionState | "all") => setState(v)}
              options={[{ value: "all", label: "All" }, ...(["open", "overdue", "escalated", "resolved"] as RejectionState[]).map((s) => ({ value: s, label: STATE_LABEL[s] }))]}
            />
            <TraceTag id="reviewer-roles" />
            <BrokerOSTag />
          </span>
        }
      >
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No rejections" body="Rejected documents land here as tasks owned by the agent, with a due date and an escalation path." />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map(({ task, state: st, hours }) => {
              const tx = data.transactions.find((t) => t.id === task.txId);
              return (
                <li key={task.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                  <Chip tone={STATE_TONE[st]}>{STATE_LABEL[st]}</Chip>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{task.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {tx ? (
                        <Link to="/reviews/$txId" params={{ txId: tx.id }} search={{}} className="text-primary hover:underline">
                          {tx.address}
                        </Link>
                      ) : null}
                      {tx ? ` · ${officeOf(data, tx.officeId)?.name}` : ""} · rejected {relDay(data.now, task.createdAt)} by {personOf(data, task.fromId)?.name}
                      {task.detail ? ` · ${task.detail}` : ""}
                    </span>
                  </span>
                  <PersonChip person={personOf(data, task.assigneeId)} sub="owner" />
                  {task.due && st !== "resolved" && (
                    <span className="text-xs text-muted-foreground">due {relDay(data.now, task.due)}</span>
                  )}
                  {task.escalateTo && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground" title={st === "escalated" ? "Escalated" : `Escalates ${task.escalateAt ? relDay(data.now, task.escalateAt) : ""}`}>
                      <AlertTriangle className="size-3" /> {st === "escalated" ? "escalated to" : "escalates to"} {personOf(data, task.escalateTo)?.name}
                    </span>
                  )}
                  <Chip tone={st === "resolved" ? "ok" : "muted"}>{st === "resolved" ? `${hours}h to resolve` : `${hours}h open`}</Chip>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

const RIGHT_LABEL: Record<ReviewRight, string> = {
  approve: "Approve documents",
  waive: "Waive required items",
  mandatory: "Make items mandatory",
  notices: "Receive review notices",
};

/** 4a (C): who may approve, waive, make items mandatory and receive review notices, per office. */
export function ReviewRightsPanel() {
  const data = useData();
  const actor = useActor();
  const [officeId, setOfficeId] = useState(data.offices[0]!.id);
  const [personId, setPersonId] = useState("");
  const manage = can(actor, "settings.manage");
  const staff = data.people.filter((p) => !p.inactive && p.role !== "agent");
  const grants = (data.settings.reviewRights ?? []).filter((g) => g.officeId === officeId || g.officeId === "all");
  const toggle = (pid: string, right: ReviewRight) => {
    const g = grants.find((x) => x.personId === pid && x.officeId === officeId);
    const rights = g ? (g.rights.includes(right) ? g.rights.filter((r) => r !== right) : [...g.rights, right]) : [right];
    grantReviewRights(pid, officeId, rights);
  };
  return (
    <Card
      title="Review rights by office"
      action={
        <span className="flex items-center gap-2">
          <TraceTag id="reviewer-roles" />
          <BrokerOSTag />
        </span>
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">
        Role defaults still apply (compliance reviewers approve everywhere; office managers fund their own
        office). Grants add a right for one person in one office, so a coordinator can approve pre-review
        in Austin without becoming a super-user. Every write checks these through <code>can()</code>.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Select label="Office" value={officeId} onChange={setOfficeId} options={data.offices.map((o) => ({ value: o.id, label: o.name }))} />
        <span className="text-xs text-muted-foreground">
          Rejections are due in {data.settings.rejectionDueDays ?? 2} days and escalate a day later.
        </span>
        {manage && (
          <Select
            label="Due in"
            value={String(data.settings.rejectionDueDays ?? 2)}
            onChange={(v: string) => setRejectionDueDays(Number(v))}
            options={["1", "2", "3", "5"].map((d) => ({ value: d, label: `${d} day${d === "1" ? "" : "s"}` }))}
          />
        )}
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="py-1.5 pr-2">Right</th>
            <th className="py-1.5 pr-2">Who holds it in {officeOf(data, officeId)?.name}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {(Object.keys(RIGHT_LABEL) as ReviewRight[]).map((right) => {
            const holders = holdersOf(data.people, right, officeId);
            return (
              <tr key={right}>
                <td className="py-2 pr-2 align-top font-medium">
                  <span className="flex items-center gap-1.5">
                    {right === "approve" ? <ShieldCheck className="size-3.5" /> : <UserCheck className="size-3.5" />}
                    {RIGHT_LABEL[right]}
                  </span>
                </td>
                <td className="py-2">
                  <span className="flex flex-wrap gap-1.5">
                    {holders.map((p) => {
                      const g = grants.find((x) => x.personId === p.id && x.rights.includes(right));
                      return (
                        <span key={p.id} title={g ? `Granted by ${personOf(data, g.by)?.name}` : `${ROLE_LABEL[p.role]} default`}>
                          <Chip tone={g ? "brand" : "muted"}>
                            {p.name}
                            {g ? " · grant" : ""}
                          </Chip>
                        </span>
                      );
                    })}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {manage && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Select
            label="Grant to"
            value={personId}
            onChange={setPersonId}
            options={[{ value: "", label: "Pick a person…" }, ...staff.map((p) => ({ value: p.id, label: `${p.name} (${ROLE_LABEL[p.role]})` }))]}
          />
          {personId &&
            (Object.keys(RIGHT_LABEL) as ReviewRight[]).map((right) => {
              const on = grants.some((g) => g.personId === personId && g.rights.includes(right));
              return (
                <Btn key={right} size="sm" variant={on ? "primary" : "outline"} onClick={() => toggle(personId, right)}>
                  {on ? "✓ " : ""}
                  {RIGHT_LABEL[right]}
                </Btn>
              );
            })}
        </div>
      )}
    </Card>
  );
}
