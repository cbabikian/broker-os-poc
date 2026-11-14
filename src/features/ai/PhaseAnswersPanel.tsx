/**
 * 4c (G): the phase questions answered from the package, each with its source lines, the model's confidence, and the
 * consequence on the checklist if the agent confirms it. Conflicts are shown, not resolved; "no evidence" is its own
 * state (the agent must answer; it is not a nag). The agent confirms through setCondition like 4b; re-reading is a
 * button (manual), confirmed answers are kept.
 */
import { aiOn } from "@/domain/aiVisibility";
import { AlertTriangle, Check, HelpCircle, RefreshCw, Sparkles, X } from "lucide-react";
import { Btn, Chip } from "@/components/kit";
import { decideAnswer4c, readAnswers4c } from "@/domain/actions";
import { answerCounts, phaseAnswers } from "@/domain/ai4c";
import { dateTime, personOf } from "@/domain/format";
import { useEffect } from "react";
import { meterAiView } from "@/domain/actions";
import { worksDealAs } from "@/domain/permissions";
import { useActor, useData } from "@/domain/store";
import type { AiRegion, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { PricingNotSet } from "@/components/PricingNotSet";
import { AiPriceCard } from "./AiBits";
import { Ai4cTag, ConfidenceChip, SourceLine } from "./Ai4cBits";

export function PhaseAnswersPanel({
  tx,
  editable,
  strict,
  onFocus,
}: {
  tx: Transaction;
  editable: boolean;
  strict: boolean;
  onFocus?: ((r: AiRegion, docId: string) => void) | undefined;
}) {
  const data = useData();
  const actor = useActor();
  // Critic X1: a locked file (in review / approved) shows the recorded reading read-only; it is metered like any view.
  const readOnly = tx.locked || !editable;
  useEffect(() => {
    if (tx.aiPackageId && aiOn(data) && readOnly) meterAiView(tx.id, "G", "phase_answers");
  }, [tx.id, readOnly, aiOn(data)]);
  if (!tx.aiPackageId) return null;
  if (!aiOn(data)) return <AiPriceCard what="Answers read from your documents" />;
  const items = phaseAnswers(data, tx, strict);
  const read = Boolean(tx.aiAnswers4c) || readOnly;
  const counts = answerCounts(items);
  const works = worksDealAs(actor, tx);
  const yesNo = (v: boolean | null | undefined) => (v === null || v === undefined ? "—" : v ? "Yes" : "No");
  return (
    <div className="surface-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <p className="text-sm font-semibold">Answers read from the documents</p>
        <Ai4cTag />
        <TraceTag id="ai-phase-depth" className="ml-auto" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {read ? (
          <>
            <Chip tone={counts.proposed ? "brand" : "muted"}>{counts.proposed} to confirm</Chip>
            <Chip tone="muted">{counts.agrees} agree with the file</Chip>
            <Chip tone={counts.conflicts ? "urgent" : "muted"}>{counts.conflicts} conflict{counts.conflicts === 1 ? "" : "s"}</Chip>
            <Chip tone="muted">{counts.noEvidence} with no evidence</Chip>
            <Chip tone="ok">{counts.confirmed} confirmed</Chip>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">Not read yet on this file.</p>
        )}
        {readOnly && <Chip tone="muted">Read-only: the file is locked; the recorded reading is shown, nothing can be confirmed here</Chip>}
        {editable && works && !tx.locked && (
          <span className="ml-auto">
          <Btn size="sm" variant="outline" onClick={() => readAnswers4c(tx.id)} disabled={tx.locked}>
            <RefreshCw className="size-3" /> {read ? "Re-read the documents" : "Read the documents"}
          </Btn>
          </span>
        )}

      </div>
      {!read && (
        <p className="mt-2 text-xs text-muted-foreground">
          One metered call <PricingNotSet /> reads the whole package and proposes an answer per question with the lines it came from; where the documents disagree it shows both; where nothing speaks to a question it says so. You confirm each one.
        </p>
      )}
      {read && (
        <ul className="mt-3 divide-y divide-border">
          {items.map((a) => {
            const differs = a.state === "proposed" && a.value !== null && Boolean(a.current) !== a.value;
            return (
              <li key={a.key} className="py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="flex-1 text-sm">{a.label}</p>
                  <span className="text-[11px] text-muted-foreground">on file: {yesNo(a.current)}</span>
                  {a.state === "proposed" && (
                    <Chip tone={differs ? "brand" : "muted"}>
                      Read: {yesNo(a.value)}
                      {differs ? " · differs" : " · agrees"}
                    </Chip>
                  )}
                  {a.state === "conflict" && (
                    <Chip tone="urgent">
                      <AlertTriangle className="size-3" /> Documents disagree
                    </Chip>
                  )}
                  {a.state === "noEvidence" && (
                    <Chip tone="muted">
                      <HelpCircle className="size-3" /> Nothing in the documents
                    </Chip>
                  )}
                  {a.state === "confirmed" && <Chip tone="ok">Confirmed: {yesNo(a.value)}</Chip>}
                  {a.state === "dismissed" && <Chip tone="muted">Dismissed</Chip>}
                  {a.state !== "noEvidence" && a.state !== "dismissed" && <ConfidenceChip value={a.confidence} />}
                </div>
                {a.note && <p className="mt-1 text-xs text-muted-foreground">{a.note}</p>}
                {a.sources.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    {a.sources.map((s, i) => (
                      <SourceLine
                        key={i}
                        pkgId={tx.aiPackageId}
                        region={s}
                        quote={s.quote}
                        label={s.says === undefined ? undefined : `says ${s.says ? "yes" : "no"}`}
                        onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined}
                      />
                    ))}
                  </div>
                )}
                {(a.adds.length > 0 || a.removes.length > 0) && (
                  <p className="mt-1.5 text-xs">
                    <span className="font-medium">If confirmed:</span>
                    {a.adds.length > 0 && <span> adds {a.adds.join(", ")}.</span>}
                    {a.removes.length > 0 && <span> removes {a.removes.join(", ")}.</span>}
                  </p>
                )}
                {a.state === "noEvidence" && (
                  <p className="mt-1 text-[11px] text-muted-foreground">No document on the file speaks to this; answer it yourself (the toggle on the right of the question list).</p>
                )}
                {a.state === "conflict" && <p className="mt-1 text-[11px] text-muted-foreground">Pick the answer yourself; the AI does not resolve a conflict.</p>}
                {(a.state === "confirmed" || a.state === "dismissed") && a.decidedBy && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    by {personOf(data, a.decidedBy)?.name} · {a.decidedAt ? dateTime(a.decidedAt) : ""}
                  </p>
                )}
                {editable && works && !tx.locked && tx.aiAnswers4c && ((a.state === "proposed" && differs) || a.state === "conflict" || a.state === "noEvidence") && (
                  <div className="mt-2 flex gap-1.5">
                    {a.state === "proposed" && (
                      <Btn size="sm" onClick={() => decideAnswer4c(tx.id, a.key, true)}>
                        <Check className="size-3" /> Confirm {yesNo(a.value)}
                      </Btn>
                    )}
                    <Btn size="sm" variant="ghost" onClick={() => decideAnswer4c(tx.id, a.key, false)}>
                      <X className="size-3" /> Dismiss
                    </Btn>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        The AI never defaults an answer. Confirming applies it the same way as the toggle and the conditional checklist items follow.
      </p>
    </div>
  );
}
