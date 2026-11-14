/**
 * 4b shared pieces: the "simulated" label every AI output carries, the usage meter (D6: a separately
 * charged function; the meter is what makes the charge real in a demo) and the price card shown when the
 * licence is off.
 */
import { aiHidden, aiOn } from "@/domain/aiVisibility";
import { Sparkles } from "lucide-react";
import { Chip } from "@/components/kit";
import { PricingNotSet } from "@/components/PricingNotSet";
import { useData } from "@/domain/store";
import type { AiKind } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

export const AI_KIND_LABEL: Record<AiKind, string> = {
  prereview: "Pre-review",
  amendment: "Amendment read",
  phase_answers: "Phase answers",
  cda_draft: "CDA draft",
  first_look: "First look (4c)",
  amendment_read: "Amendment read whole (4c)",
  reconciliation: "Payout reconciliation (4c)",
};

export function AiTag({ className }: { className?: string }) {
  if (aiHidden()) return null;
  return (
    <Chip tone="brand" {...(className ? { className } : {})}>
      <Sparkles className="size-3" /> AI suggestion · simulated
    </Chip>
  );
}

/** Calls this month by kind. */
export function useAiMeter() {
  const data = useData();
  const month = data.now.slice(0, 7);
  const calls = (data.aiCalls ?? []).filter((c) => c.at.slice(0, 7) === month);
  const byKind = Object.fromEntries(
    (Object.keys(AI_KIND_LABEL) as AiKind[]).map((k) => [
      k,
      calls.filter((c) => c.kind === k).length,
    ]),
  ) as Record<AiKind, number>;
  return { month, total: calls.length, byKind, on: aiOn(data) };
}

/** Hidden for the AI-off demo: a wrapper, so the meter's own hooks never change count between renders. */
export function AiMeter({ compact }: { compact?: boolean }) {
  return aiHidden() ? null : <AiMeterInner {...(compact !== undefined ? { compact } : {})} />;
}
function AiMeterInner({ compact }: { compact?: boolean }) {
  const m = useAiMeter();
  if (compact)
    return (
      <span className="text-[11px] text-muted-foreground">
        {m.total} metered AI call{m.total === 1 ? "" : "s"} this month <PricingNotSet />
      </span>
    );
  return (
    <div className="surface-card p-4">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <p className="text-sm font-semibold">AI usage this month</p>
        <Chip tone={m.on ? "brand" : "muted"}>
          {m.on ? "Licensed · counted per call" : "Not licensed"}
        </Chip>
        <PricingNotSet />
        <TraceTag id="ai-pay" className="ml-auto" />
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{m.total}</p>
      <ul className="mt-1 grid grid-cols-2 gap-x-4 text-xs text-muted-foreground">
        {(Object.keys(AI_KIND_LABEL) as AiKind[]).map((k) => (
          <li key={k} className="flex justify-between">
            <span>{AI_KIND_LABEL[k]}</span>
            <span className="tabular-nums">{m.byKind[k]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">
        A separate add-on on top of Broker OS, counted per call. No price has been set; the prototype
        counts calls, it doesn't bill.
      </p>
    </div>
  );
}

/** Shown wherever an AI flow would appear while the licence is off: the flow does nothing without it. */
export function AiPriceCard({ what }: { what: string }) {
  if (aiHidden()) return null;
  return (
    <div className="rounded-xl border border-dashed border-brand/40 bg-brand-soft/30 p-3 text-xs">
      <p className="flex items-center gap-1.5 font-semibold">
        <Sparkles className="size-3.5 text-brand" /> {what} is an AI add-on
      </p>
      <p className="mt-1 text-muted-foreground">
        A separate add-on, counted per call, not part of the Broker OS subscription. <PricingNotSet /> Turn on
        "AI document review" in the demo panel to see it run.
      </p>
      <TraceTag id="ai-pay" className="mt-1" />
    </div>
  );
}
