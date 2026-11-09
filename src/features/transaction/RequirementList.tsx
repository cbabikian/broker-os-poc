import { useState } from "react";
import { FileText, Lock, ShieldQuestion, Sparkles, Upload } from "lucide-react";
import { Btn, Chip, ReqChip } from "@/components/kit";
import { requestExemption, uploadDoc } from "@/domain/actions";
import { CONDITION_BECAUSE, CONDITION_UNLESS, PHASE_LABEL, switchedOffRules, type Requirement } from "@/domain/requirements";
import { personOf } from "@/domain/format";
import { useData } from "@/domain/store";
import type { Transaction } from "@/domain/types";
import { cn } from "@/lib/utils";

const EXEMPT_REASONS = [
  "Not applicable to this property",
  "Provided by the other side; not available",
  "Covered by another document on file",
];

/** Requirements grouped by phase, with the agent's actions (upload, request exemption). */
export function RequirementList({
  tx,
  reqs,
  strict,
  editable,
  onlyDue,
  onUploaded,
}: {
  tx: Transaction;
  reqs: Requirement[];
  strict: boolean;
  editable: boolean;
  onlyDue?: boolean;
  onUploaded?: (r: Requirement) => void;
}) {
  const shown = onlyDue
    ? reqs.filter((r) => r.status !== "required_later" && r.status !== "recommended")
    : reqs;
  const groups = Array.from(new Set(shown.map((r) => r.rule.phase)));
  const data = useData();
  const off = strict ? switchedOffRules(tx, data) : [];
  return (
    <div className="space-y-4">
      {off.length > 0 && (
        <p className="rounded-xl border border-info/40 bg-info-soft px-3 py-2 text-xs text-info">
          Switched off for this deal:{" "}
          {off.map((o) => `${o.rule.title} (${CONDITION_UNLESS[o.by]?.toLowerCase() ?? o.by})`).join(" · ")}
        </p>
      )}
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {PHASE_LABEL[g]}
          </p>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {shown
              .filter((r) => r.rule.phase === g)
              .map((r) => (
                <RequirementRow
                  key={r.rule.id}
                  tx={tx}
                  r={r}
                  strict={strict}
                  editable={editable}
                  onUploaded={onUploaded}
                />
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function RequirementRow({
  tx,
  r,
  strict,
  editable,
  onUploaded,
}: {
  tx: Transaction;
  r: Requirement;
  strict: boolean;
  editable: boolean;
  onUploaded?: ((r: Requirement) => void) | undefined;
}) {
  const [exempting, setExempting] = useState(false);
  const latest = r.docs.at(-1);
  const canAct =
    editable && !["approved", "exempt", "on_file", "exemption_requested"].includes(r.status);
  const aiOpen = latest?.ai?.findings.filter((f) => !f.resolution).length ?? 0;
  return (
    <li className="px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <FileText className="size-4 shrink-0 text-muted-foreground" />
        <span className={cn("min-w-0 flex-1 text-sm", r.blocking && "font-medium")}>
          {r.rule.title}
          {strict && r.rule.source === "state" && (
            <Lock
              aria-label="Texas default"
              className="ml-1.5 inline size-3 text-muted-foreground"
            />
          )}
          {r.rule.source === "brokerage" && (
            <span className="ml-1.5 text-[11px] font-medium text-brand">Summit addition</span>
          )}
          {r.rule.when && (
            <span className="ml-1.5 rounded-full bg-info-soft px-1.5 py-0.5 text-[11px] font-medium text-info">
              Because: {CONDITION_BECAUSE[r.rule.when] ?? "conditional"}
            </span>
          )}
        </span>
        {latest && (
          <span className="hidden max-w-[200px] truncate text-xs text-muted-foreground xl:inline">
            {latest.name}
          </span>
        )}
        {aiOpen > 0 && (
          <Chip tone="brand">
            <Sparkles className="size-3" /> {aiOpen} AI
          </Chip>
        )}
        {r.rule.level === "optional" && <Chip tone="muted">Optional</Chip>}
        {r.rule.mandatory && <Chip tone="warn">Mandatory</Chip>}
        {r.rule.source === "office" && !r.rule.mandatory && (
          <span className="text-[11px] font-medium text-brand">Office addition</span>
        )}
        <ReqChip status={r.status} />
        {canAct && (
          <>
            <Btn
              size="sm"
              variant="outline"
              onClick={() => {
                uploadDoc(tx.id, r.rule.id, r.rule.title);
                onUploaded?.(r);
              }}
            >
              <Upload className="size-3" /> Upload
            </Btn>
            {strict && r.rule.exemptible && r.rule.level === "required" && (
              <Btn size="sm" variant="ghost" onClick={() => setExempting((v) => !v)}>
                <ShieldQuestion className="size-3" /> Exemption
              </Btn>
            )}
          </>
        )}
      </div>
      {latest?.review === "denied" && latest.reviewNote && (
        <p className="ml-6 mt-1 rounded-lg bg-urgent-soft px-2 py-1 text-xs text-urgent">
          Reviewer: {latest.reviewNote}
        </p>
      )}
      {r.exemption && !r.exemption.waiver && (
        <p className="ml-6 mt-1 text-xs text-muted-foreground">
          Exemption {r.exemption.state}: “{r.exemption.reason}”
        </p>
      )}
      {r.exemption?.waiver && !r.exemption.standingId && (
        <WaiverLine waiver={r.exemption.waiver} reason={r.exemption.reason} state={r.exemption.state} />
      )}
      {r.exemption?.standingId && (
        <p className="ml-6 mt-1 text-xs text-muted-foreground">
          {r.exemption.state === "denied" ? "Standing waiver overridden on this deal" : "Waived by a standing rule"}: “{r.exemption.reason}” (lab hypothesis H4)
        </p>
      )}
      {exempting && (
        <div className="ml-6 mt-2 flex flex-wrap gap-1.5">
          {EXEMPT_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => {
                requestExemption(tx.id, r.rule.id, reason);
                setExempting(false);
              }}
              className="rounded-full border border-border px-2.5 py-1 text-xs hover:bg-secondary"
            >
              {reason}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** 4a (A): a waiver records who waived the item, who approved it and why. */
export function WaiverLine({
  waiver,
  reason,
  state,
}: {
  waiver: { by: string; approvedBy?: string; at: string };
  reason: string;
  state: "requested" | "granted" | "denied";
}) {
  const data = useData();
  const by = personOf(data, waiver.by)?.name;
  return (
    <p className="ml-6 mt-1 text-xs text-muted-foreground">
      {state === "requested"
        ? `Waiver proposed by ${by}, waiting on the managing broker`
        : state === "denied"
          ? `Waiver proposed by ${by} was declined`
          : waiver.approvedBy && waiver.approvedBy !== waiver.by
            ? `Waived by ${by}, approved by ${personOf(data, waiver.approvedBy)?.name}`
            : `Waived and approved by ${by}`}
      : “{reason}”
    </p>
  );
}
