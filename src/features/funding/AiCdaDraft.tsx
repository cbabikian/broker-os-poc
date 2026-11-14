/**
 * 4b (H): the AI drafts the CDA from the payout request and flags anomalies (split vs plan, cap remainder,
 * referral fee with no referral party, price mismatch, no title company). The funding admin clears each
 * blocking flag after checking it, then approves; approval posts through postCDA so every rule there applies.
 * Gong call 44 (the system creates the DA, emailed to title) is the bar; Back Office cap disputes show what
 * the flags are for.
 */
import { aiOn } from "@/domain/aiVisibility";
import { AlertTriangle, Check, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Btn, Chip } from "@/components/kit";
import { aiDraftCda, clearAiAnomaly, decideAiCda } from "@/domain/actions";
import { dateTime, personOf } from "@/domain/format";
import { centsText } from "@/domain/ledger";

/** Run 9: the draft lists lines and a net, so it is shown to the cent and foots exactly. */
const usd = (n: number) => centsText(Math.round(n * 100));
import { useData } from "@/domain/store";
import type { Transaction } from "@/domain/types";
import { AiPriceCard, AiTag } from "@/features/ai/AiBits";
import { TraceTag } from "@/trace/TraceUI";

export function AiCdaDraftPanel({ tx, canPost }: { tx: Transaction; canPost: boolean }) {
  const data = useData();
  if (!tx.funding || tx.funding.postedAt) return null;
  if (!aiOn(data)) return <AiPriceCard what="Drafting the CDA" />;
  const d = tx.aiCdaDraft;
  if (!d || d.state === "discarded")
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Btn size="sm" variant="outline" disabled={!canPost} onClick={() => aiDraftCda(tx.id)}>
          <Sparkles className="size-3" /> Draft the CDA with AI
        </Btn>
        <TraceTag id="ai-cda-draft" />
        {d?.state === "discarded" && <span className="text-[11px] text-muted-foreground">Previous draft discarded.</span>}
      </div>
    );
  const blocks = d.anomalies.filter((a) => a.severity === "block" && !a.cleared);
  return (
    <div className="rounded-xl border border-brand/30 bg-brand-soft/30 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <AiTag />
        <span className="text-[11px] text-muted-foreground">drafted {dateTime(d.at)}</span>
        <TraceTag id="ai-cda-draft" className="ml-auto" />
      </div>
      <div className="mt-2 text-xs">
        <div className="flex justify-between"><span>Gross commission</span><span className="tabular-nums">{usd(d.gross)}</span></div>
        {d.lines.map((l) => (
          <div key={l.label} className="flex justify-between text-muted-foreground">
            <span>− {l.label} → {l.to}</span>
            <span className="tabular-nums">{usd(l.amount)}</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between border-t border-border pt-1 font-medium"><span>Agent net</span><span className="tabular-nums">{usd(d.agentNet)}</span></div>
      </div>
      {d.parties.length > 0 && (
        <p className="mt-1 text-[11px] text-muted-foreground">Parties on the CDA: {d.parties.map((p) => `${p.role}: ${p.name}`).join(" · ")}</p>
      )}
      {d.anomalies.length === 0 ? (
        <p className="mt-2 flex items-center gap-1 text-xs text-ok">
          <Check className="size-3" /> No flags. Checked: split against the agent's plan, cap remainder (module), named referral payee, the file's price against the signed amendment, title company on file.
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {d.anomalies.map((a) => (
            <li key={a.id} className={a.cleared ? "rounded-lg bg-surface p-2 text-xs opacity-70" : "rounded-lg bg-surface p-2 text-xs"}>
              <div className="flex flex-wrap items-center gap-2">
                <AlertTriangle className={a.severity === "block" ? "size-3.5 text-urgent" : "size-3.5 text-warn"} />
                <span className="font-medium">{a.title}</span>
                {a.cleared ? (
                  <Chip tone="ok">Checked by {personOf(data, a.cleared.by)?.name} · {dateTime(a.cleared.at)}</Chip>
                ) : (
                  <Chip tone={a.severity === "block" ? "urgent" : "warn"}>{a.severity === "block" ? "Check before posting" : "Note"}</Chip>
                )}
                {d.state === "draft" && canPost && !a.cleared && (
                  <button type="button" onClick={() => clearAiAnomaly(tx.id, a.id)} className="ml-auto text-[11px] font-medium text-primary hover:underline">
                    Checked, clear
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-muted-foreground">{a.detail}</p>
            </li>
          ))}
        </ul>
      )}
      {d.state === "approved" ? (
        <p className="mt-2 text-[11px] text-muted-foreground">Approved by {personOf(data, d.decidedBy)?.name} and posted.</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn
            size="sm"
            disabled={!canPost || blocks.length > 0}
            onClick={() => {
              decideAiCda(tx.id, true);
              toast("CDA approved from the draft and posted");
            }}
          >
            <Check className="size-3" /> Approve draft and post
          </Btn>
          <Btn size="sm" variant="ghost" disabled={!canPost} onClick={() => decideAiCda(tx.id, false)}>
            <X className="size-3" /> Discard
          </Btn>
          {blocks.length > 0 && <span className="text-[11px] text-muted-foreground">Clear the {blocks.length} flagged item{blocks.length === 1 ? "" : "s"} first.</span>}
        </div>
      )}
      <p className="mt-1 text-[11px] text-muted-foreground">A draft is a suggestion; posting goes through the same CDA step as a hand-entered one.</p>
    </div>
  );
}
