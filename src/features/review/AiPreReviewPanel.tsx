/**
 * 4b (E): the AI's pre-review of the open document. The reviewer can accept the suggested decision in one click
 * (it goes through decideDoc, same rules, and the thread says "AI-suggested, accepted by …") or decide by hand.
 * Nothing is approved or rejected without a person. Gong calls 7, 29, 31 ask for exactly this check "before it
 * reaches reviewers"; the VRS operations lead would not give AI control, which is why it only suggests.
 */
import { aiOn } from "@/domain/aiVisibility";
import { Check, Sparkles, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Btn, Chip } from "@/components/kit";
import { acceptAiSuggestion, aiPreReviewDoc, overrideAiSuggestion } from "@/domain/actions";
import { personOf, dateTime } from "@/domain/format";
import { useData } from "@/domain/store";
import type { DocFile } from "@/domain/types";
import { REASON_LABEL } from "@/features/transaction/Phase3Panels";
import { TraceTag } from "@/trace/TraceUI";
import { AiMeter, AiPriceCard, AiTag } from "@/features/ai/AiBits";
import { PricingNotSet } from "@/components/PricingNotSet";

export function AiPreReviewPanel({ doc, canReview }: { doc: DocFile; canReview: boolean }) {
  const data = useData();
  if (!aiOn(data)) return <AiPriceCard what="Pre-review on upload" />;
  const pre = doc.aiPre;
  return (
    <div className="surface-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <p className="text-sm font-semibold">AI pre-review</p>
        <AiTag />
        <TraceTag id="ai-prereview" className="ml-auto" />
      </div>
      {!pre ? (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-muted-foreground">
            This document landed before pre-review on upload was on. One metered call reviews it
            now. <PricingNotSet />
          </p>
          <Btn
            size="sm"
            variant="outline"
            disabled={!canReview || Boolean(doc.generated)}
            onClick={() => aiPreReviewDoc(doc.id)}
          >
            <Sparkles className="size-3" /> Pre-review with AI
          </Btn>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex items-center gap-2">
            <Chip tone={pre.verdict === "clear" ? "ok" : "warn"}>
              {pre.verdict === "clear"
                ? "AI-cleared"
                : `Suggests reject · ${pre.reason ? REASON_LABEL[pre.reason] : "see findings"}`}
            </Chip>
            <span className="text-[11px] text-muted-foreground">read {dateTime(pre.at)}</span>
          </div>
          <p className="text-xs">{pre.summary}</p>
          {pre.findings.length > 0 && (
            <ul className="space-y-1.5">
              {pre.findings.map((f) => (
                <li key={f.id} className="rounded-xl border border-brand/30 bg-brand-soft/50 p-2.5">
                  <p className="text-sm font-medium">
                    {f.title}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      · page {f.page}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">{f.detail}</p>
                </li>
              ))}
            </ul>
          )}
          {pre.outcome ? (
            <p className="text-[11px] text-muted-foreground">
              {pre.outcome.how === "accepted" ? "Suggestion accepted" : "Reviewer decided by hand"}{" "}
              by {personOf(data, pre.outcome.by)?.name} · {dateTime(pre.outcome.at)}
            </p>
          ) : doc.review === "on_file" ? (
            <div className="flex flex-wrap gap-2">
              <Btn
                size="sm"
                disabled={!canReview}
                onClick={() => {
                  const ok = acceptAiSuggestion(doc.id);
                  toast(
                    ok
                      ? pre.verdict === "clear"
                        ? "Approved (AI-suggested)"
                        : "Rejected (AI-suggested); task created for the agent"
                      : "Couldn't apply: you can't review this document",
                  );
                }}
              >
                <Check className="size-3" /> Accept:{" "}
                {pre.verdict === "clear" ? "approve" : "reject"}
              </Btn>
              <Btn
                size="sm"
                variant="ghost"
                disabled={!canReview}
                onClick={() => overrideAiSuggestion(doc.id)}
              >
                <UserCheck className="size-3" /> I'll decide myself
              </Btn>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Decided before the suggestion was used.
            </p>
          )}
        </div>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">
        Suggestions only: the reviewer decides, and the thread records when a suggestion was
        accepted. Every pre-review is one metered call. <PricingNotSet />
      </p>
      <div className="mt-2">
        <AiMeter compact />
      </div>
    </div>
  );
}
