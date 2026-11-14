/**
 * 4c (E): the first-look report for a file. One report per file, written the way a conveyance person's first pass
 * reads: two lines up top (what blocks review, what to check), then findings by level with page, lines and the
 * exact text, what it compared with, the model's confidence and a suggested fix. The reviewer accepts (the document
 * is rejected through the usual path, thread says AI-suggested), overrides or dismisses each finding. The AI approves
 * nothing. "Checked, clean" lists what the model looked at and found in order, so silence is never ambiguous.
 */
import { aiOn } from "@/domain/aiVisibility";
import { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronRight, Sparkles, ThumbsDown, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Btn, Chip } from "@/components/kit";
import { decideFirstLookFinding, meterAiView } from "@/domain/actions";
import { firstLook, TIER_LABEL, type FirstLookItem } from "@/domain/ai4c";
import { dateTime, personOf } from "@/domain/format";
import { useData } from "@/domain/store";
import type { AiRegion, FirstLookLevel, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { PricingNotSet } from "@/components/PricingNotSet";
import { AiMeter, AiPriceCard } from "./AiBits";
import { Ai4cTag, ConfidenceChip, SourceLine } from "./Ai4cBits";

const LEVEL_LABEL: Record<FirstLookLevel, string> = {
  presence: "1 · Presence: documents and blocks that should be there",
  execution: "2 · Execution: signatures, initials, strike-outs",
  consistency: "3 · Consistency across documents",
  requirements: "4 · What this deal requires",
};
const CATEGORY_LABEL: Record<string, string> = {
  missingSignature: "Missing signature",
  missingInitials: "Missing initials",
  dateError: "Date error",
  requiredFieldBlank: "Required field blank",
  checkboxNotMarked: "Checkbox not marked",
  conflictingEntries: "Conflicting entries",
  propertyTransactionDetails: "Property / transaction details",
  wrongOutdatedForm: "Wrong or outdated form",
  commissionCompensation: "Commission / compensation",
  arithmeticConsistency: "Arithmetic",
  complianceIdentity: "Compliance / identity",
  partyInformation: "Party information",
  inconsistencyBetweenDocuments: "Documents disagree",
  administrativeProcedural: "Administrative",
  unapprovedAlteration: "Unapproved alteration",
  other: "Other",
};

export function FirstLookPanel({
  tx,
  canReview,
  onFocus,
  compact,
}: {
  tx: Transaction;
  canReview: boolean;
  onFocus?: ((r: AiRegion, docId: string) => void) | undefined;
  compact?: boolean;
}) {
  const data = useData();
  const fl = firstLook(data, tx);
  const [openClean, setOpenClean] = useState(false);
  const [note, setNote] = useState<Record<string, string>>({});
  // One metered call the first time anyone opens this report on this file (then it's on the record).
  useEffect(() => {
    if (fl && aiOn(data)) meterAiView(tx.id, "E", "first_look");
  }, [tx.id, fl?.packageId, aiOn(data)]);
  if (!fl) return null;
  if (!aiOn(data)) return <AiPriceCard what="The first-look report" />;
  const levels = (Object.keys(LEVEL_LABEL) as FirstLookLevel[]).filter((l) => fl.byLevel[l]?.length);

  const decide = (f: FirstLookItem, how: "accepted" | "overridden" | "dismissed") => {
    const r = decideFirstLookFinding(tx.id, f.id, how, note[f.id]);
    toast(
      r === null
        ? "Couldn't record: you can't review this file, or the document was already decided"
        : r === "rejected"
          ? `Rejected ${f.doc?.name} (AI-suggested); the agent gets a correction task`
          : r === "task"
            ? f.subject === "record"
              ? "Task for the agent: re-check the typed answers (no document rejected)"
              : "Task for the agent: the missing document"
            : how === "accepted"
              ? "Recorded as accepted (the document was already decided)"
              : how === "overridden"
                ? "Recorded: you decided otherwise"
                : "Dismissed",
    );
  };
  const acceptLabel = (f: FirstLookItem) =>
    f.subject === "record" ? "Accept: task to re-check answers" : f.subject === "absent" ? "Accept: task for the missing document" : f.doc?.review === "on_file" ? "Accept: reject document" : "Accept";

  return (
    <div className="surface-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <p className="text-sm font-semibold">First look</p>
        <Ai4cTag />
        <TraceTag id="ai-review-depth" className="ml-auto" />
      </div>
      <p className="mt-2 text-sm">{fl.summary}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Chip tone={fl.blocks ? "urgent" : "ok"}>{fl.blocks} block review</Chip>
        <Chip tone={fl.toCheck ? "warn" : "muted"}>{fl.toCheck} to check</Chip>
        {fl.findings.length - fl.open > 0 && <Chip tone="muted">{fl.findings.length - fl.open} decided</Chip>}
      </div>

      {levels.length === 0 && (
        <p className="mt-3 rounded-xl bg-ok-soft/60 px-3 py-2 text-xs text-ok">
          Nothing to flag. What was checked is listed below; a reviewer still decides the file.
        </p>
      )}

      {levels.map((level) => (
        <div key={level} className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{LEVEL_LABEL[level]}</p>
          <ul className="mt-1.5 space-y-2">
            {fl.byLevel[level]!.map((f) => (
              <li
                key={f.id}
                className={`rounded-xl border p-2.5 ${f.decision ? "border-border bg-secondary/40" : f.blocks ? "border-urgent/40 bg-urgent-soft/30" : "border-warn/40 bg-warn-soft/30"}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip tone={f.tier <= 1 ? "urgent" : f.tier === 2 ? "warn" : "muted"}>
                    T{f.tier} · {TIER_LABEL[f.tier] ?? "—"}
                  </Chip>
                  <span className="text-[11px] text-muted-foreground">{CATEGORY_LABEL[f.category] ?? f.category}</span>
                  <ConfidenceChip value={f.confidence} />
                </div>
                <p className="mt-1 text-sm font-medium">{f.title}</p>
                {!compact && <p className="text-xs text-muted-foreground">{f.detail}</p>}
                <div className="mt-1.5 space-y-1">
                  <SourceLine
                    pkgId={fl.packageId}
                    region={f.region}
                    quote={f.quote}
                    onFocus={onFocus ? (r) => onFocus(r, f.documentId) : undefined}
                  />
                  {f.comparedWith && (
                    <SourceLine
                      pkgId={fl.packageId}
                      region={f.comparedWith}
                      quote={f.comparedWith.quote}
                      label="compared with"
                      onFocus={onFocus ? (r) => onFocus(r, f.comparedWith!.documentId) : undefined}
                    />
                  )}
                </div>
                <p className="mt-1.5 text-xs">
                  <span className="font-medium">Suggested fix:</span> {f.suggestedFix}
                </p>
                {f.decision ? (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {f.decision.how === "accepted" ? "Accepted" : f.decision.how === "overridden" ? "Reviewer decided otherwise" : "Dismissed"} by{" "}
                    {personOf(data, f.decision.by)?.name} · {dateTime(f.decision.at)}
                    {f.decision.note ? ` · “${f.decision.note}”` : ""}
                  </p>
                ) : (
                  canReview && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <input
                        value={note[f.id] ?? ""}
                        onChange={(e) => setNote({ ...note, [f.id]: e.target.value })}
                        placeholder="Note (optional)"
                        aria-label={`Note for ${f.title}`}
                        className="h-7 min-w-32 flex-1 rounded-full border border-border bg-surface px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring/30"
                      />
                      <Btn size="sm" onClick={() => decide(f, "accepted")}>
                        <Check className="size-3" /> {acceptLabel(f)}
                      </Btn>
                      <Btn size="sm" variant="ghost" onClick={() => decide(f, "overridden")}>
                        <UserCheck className="size-3" /> I disagree
                      </Btn>
                      <Btn size="sm" variant="ghost" onClick={() => decide(f, "dismissed")}>
                        <ThumbsDown className="size-3" /> Dismiss
                      </Btn>
                    </div>
                  )
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}

      <button
        type="button"
        onClick={() => setOpenClean(!openClean)}
        className="mt-3 flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        {openClean ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        Checked, clean ({fl.checkedClean.length})
      </button>
      {openClean && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          {fl.checkedClean.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        Suggestions only: nothing is approved or rejected by the AI. Every finding shows the page, the lines and the text it read;
        one without them is not shown. The report is one metered call per file; opening it again is not counted. <PricingNotSet />
      </p>
      <div className="mt-1">
        <AiMeter compact />
      </div>
    </div>
  );
}
