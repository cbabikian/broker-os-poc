/**
 * 4c (H), reworded in run 9 (B): before a payout, the FILE and the AGENT'S PLAN on record are checked against the signed
 * DOCUMENTS, fact by fact: price, closing date, commission rate, title company (the file); split and cap (the plan on
 * record); referral (the one thing the agent adds on the payout request). The payout request carries no price, split
 * or plan of its own, so nothing here is "what the request says" except the referral. Flags only, with the line each
 * document value came from; the payout's figures come from the file and Back Office (plan critic P9: no second source
 * of truth for money). The admin marks a disagreement checked (to be corrected) or cleared (the record is right).
 */
import { aiOn } from "@/domain/aiVisibility";
import { useEffect, useState } from "react";
import { AlertOctagon, Check, ChevronDown, ChevronRight, Scale, Sparkles } from "lucide-react";
import { Btn, Chip } from "@/components/kit";
import { decideCheck, meterAiView } from "@/domain/actions";
import { reconciliation, type CheckItem } from "@/domain/ai4c";
import { dateTime, personOf } from "@/domain/format";
import { useData } from "@/domain/store";
import type { AiRegion, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { PricingNotSet } from "@/components/PricingNotSet";
import { AiPriceCard } from "./AiBits";
import { Ai4cTag, ConfidenceChip, SourceLine } from "./Ai4cBits";

const FACT_LABEL: Record<string, string> = {
  price: "Sales price",
  closingDate: "Closing date",
  commissionRate: "Commission rate",
  split: "Agent split",
  referral: "Referral",
  titleCompany: "Title company",
  cap: "Cap",
  other: "Other",
};

export function ReconciliationPanel({ tx, canFund, onFocus }: { tx: Transaction; canFund: boolean; onFocus?: ((r: AiRegion, docId: string) => void) | undefined }) {
  const data = useData();
  const rc = reconciliation(data, tx);
  const [showAgree, setShowAgree] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [note, setNote] = useState<Record<string, string>>({});
  useEffect(() => {
    if (rc && aiOn(data)) meterAiView(tx.id, "H", "reconciliation");
  }, [tx.id, aiOn(data), Boolean(rc)]);
  if (!rc || !tx.funding) return null;
  if (!aiOn(data)) return <AiPriceCard what="Checking the file and the plan against the documents before a payout" />;
  const key = (c: CheckItem) => `${c.fact}:${c.source.documentId}:${c.source.lineStart}`;
  const row = (c: CheckItem) => (
    <li key={key(c)} className={`rounded-xl border p-2.5 ${c.decision ? "border-border bg-secondary/40" : c.blocks ? "border-urgent/40 bg-urgent-soft/30" : "border-warn/40 bg-warn-soft/30"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{FACT_LABEL[c.fact] ?? c.fact}</p>
        <Chip tone={c.blocks ? "urgent" : c.severity === "check" ? "warn" : "muted"}>{c.severity === "blocks" ? "Blocks the payout" : c.severity === "check" ? "Check" : "Info"}</Chip>
        <ConfidenceChip value={c.confidence} />
      </div>
      <div className="mt-1 grid gap-1 text-xs sm:grid-cols-2">
        <p>
          <span className="text-muted-foreground">Documents say:</span> <span className="font-semibold">{c.documentValue}</span>
        </p>
        <p>
          <span className="text-muted-foreground">{c.sideLabel}:</span> <span className="font-semibold">{/^\d{4,}(\.\d+)?$/.test(c.requestValue) ? `$${Number(c.requestValue).toLocaleString("en-US")}` : c.requestValue}</span>
        </p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{c.detail}</p>
      <div className="mt-1.5">
        <SourceLine pkgId={tx.aiPackageId} region={c.source} quote={c.source.quote} onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined} />
      </div>
      <p className="mt-1.5 text-xs">
        <span className="font-medium">Suggested fix:</span> {c.suggestedFix}
      </p>
      {c.decision ? (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {c.decision.how === "checked" ? "Checked: to be corrected" : "Cleared: the record stands"} by {personOf(data, c.decision.by)?.name} · {dateTime(c.decision.at)}
          {c.decision.note ? ` · “${c.decision.note}”` : ""}
        </p>
      ) : (
        canFund && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <input
              value={note[key(c)] ?? ""}
              onChange={(e) => setNote({ ...note, [key(c)]: e.target.value })}
              placeholder="Note (optional)"
              aria-label={`Note for ${FACT_LABEL[c.fact] ?? c.fact}`}
              className="h-7 min-w-32 flex-1 rounded-full border border-border bg-surface px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring/30"
            />
            <Btn size="sm" onClick={() => decideCheck(tx.id, c.fact, c.source.documentId, c.source.lineStart, "checked", note[key(c)])}>
              <AlertOctagon className="size-3" /> Checked · needs correcting
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => decideCheck(tx.id, c.fact, c.source.documentId, c.source.lineStart, "cleared", note[key(c)])}>
              <Check className="size-3" /> Record is right
            </Btn>
          </div>
        )
      )}
    </li>
  );
  return (
    <div className="surface-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Scale className="size-4 text-brand" />
        <p className="text-sm font-semibold">Before the payout: the file and the plan against the documents</p>
        <Ai4cTag />
        <TraceTag id="ai-cda-depth" className="ml-auto" />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Chip tone={rc.openBlocks ? "urgent" : "ok"}>{rc.openBlocks} block the payout</Chip>
        <Chip tone={rc.disagree.length - rc.disagree.filter((c) => c.blocks).length ? "warn" : "muted"}>{rc.disagree.length - rc.disagree.filter((c) => c.blocks).length} to check</Chip>
        <Chip tone="ok">{rc.agree.length} agree</Chip>
        {rc.notFound.length > 0 && <Chip tone="muted">{rc.notFound.length} not in the documents</Chip>}
      </div>
      {rc.disagree.length === 0 && <p className="mt-3 rounded-xl bg-ok-soft/60 px-3 py-2 text-xs text-ok">Every fact the documents state agrees with the file and the plan on record.</p>}
      {rc.disagree.length > 0 && <ul className="mt-3 space-y-2">{rc.disagree.map(row)}</ul>}

      <button type="button" onClick={() => setShowAgree(!showAgree)} className="mt-3 flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        {showAgree ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        Agrees ({rc.agree.length}) · not in the documents ({rc.notFound.length})
      </button>
      {showAgree && (
        <div className="mt-1 space-y-1.5">
          {rc.agree.map((c) => (
            <div key={key(c)} className="rounded-lg border border-border/70 p-2 text-xs">
              <p>
                <span className="font-medium">{FACT_LABEL[c.fact] ?? c.fact}:</span> {c.documentValue} <span className="text-muted-foreground">· {c.sideLabel.toLowerCase()}: {c.requestValue}</span>
              </p>
              <div className="mt-1">
                <SourceLine pkgId={tx.aiPackageId} region={c.source} quote={c.source.quote} onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined} />
              </div>
            </div>
          ))}
          {rc.notFound.length > 0 && <p className="text-xs text-muted-foreground">Not stated by any document: {rc.notFound.join("; ")}</p>}
        </div>
      )}
      {rc.other.length > 0 && (
        <>
          <button type="button" onClick={() => setShowOther(!showOther)} className="mt-2 flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
            {showOther ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
            Other things the model noticed ({rc.other.length}) · outside the payout facts
          </button>
          {showOther && <ul className="mt-1 space-y-1.5">{rc.other.map(row)}</ul>}
        </>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        Flags only: the payout's figures come from the file and the agent's plan, calculated by Back Office. Each flag shows the line it was read from. One metered call per file. <PricingNotSet />
      </p>
    </div>
  );
}
