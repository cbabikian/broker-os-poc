/**
 * 4c (F): the amendment read whole. Every changed term from → to with the line it was read from, what it compared
 * with, the amendment's own execution, the chain with earlier amendments, what the model could not find, and what
 * confirming would move downstream (predictions). Confirming a term uses the deal's own paths (closing check, change
 * request on a locked file, validated write otherwise); dashboards move only after that. The G answers never move
 * from here (plan critic P10). A file past payout shows the reading read-only.
 */
import { aiOn } from "@/domain/aiVisibility";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronRight, FileText, Link2, Sparkles, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Btn, Chip } from "@/components/kit";
import { acknowledgeReading, confirmTerm, dismissTerm, meterAiView, noteTerm } from "@/domain/actions";
import { worksDealAs } from "@/domain/permissions";
import { amendmentReading, amendmentsOf, TIER_LABEL } from "@/domain/ai4c";
import { dateTime, personOf, relDay } from "@/domain/format";
import { useActor, useData } from "@/domain/store";
import type { AiRegion, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { PricingNotSet } from "@/components/PricingNotSet";
import { AiPriceCard } from "./AiBits";
import { Ai4cTag, ConfidenceChip, SourceLine } from "./Ai4cBits";

/** Compact banner on the deal page: what the AI read in the latest amendment, with the way to the full reading. */
export function AmendmentReadBanner({ tx, onOpen }: { tx: Transaction; onOpen: () => void }) {
  const data = useData();
  const latest = amendmentsOf(data, tx)[0];
  const r = latest?.pkgDocId ? amendmentReading(data, tx, latest.pkgDocId) : undefined;
  if (!latest || !r) return null;
  const moved = r.terms.filter((t) => !t.decision).length;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-brand/40 bg-brand-soft/40 px-4 py-3 text-sm">
      <Sparkles className="size-5 text-brand" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          Amendment read: {r.terms.length} change{r.terms.length === 1 ? "" : "s"}
          {r.chain.length ? `, ${r.chain.length} note${r.chain.length === 1 ? "" : "s"} on the chain` : ""}
          {r.execution.length ? `, ${r.execution.length} execution issue${r.execution.length === 1 ? "" : "s"}` : ""}
          {moved ? ` · ${moved} to confirm` : " · all decided"}
        </p>
        <p className="text-xs text-muted-foreground">
          {latest.name} · uploaded {relDay(data.now, latest.uploadedAt)} ·{" "}
          {r.terms.map((t) => `${t.label}: ${t.from} → ${t.to}`).join(" · ") || "no changed terms found"}
        </p>
      </div>
      <TraceTag id="ai-amendment-depth" />
      <Btn size="sm" onClick={onOpen}>
        <FileText className="size-3.5" /> Open the reading
      </Btn>
    </div>
  );
}

export function AmendmentReadingPanel({
  tx,
  amendmentDocId,
  onFocus,
}: {
  tx: Transaction;
  amendmentDocId: string;
  onFocus?: ((r: AiRegion, docId: string) => void) | undefined;
}) {
  const data = useData();
  const actor = useActor();
  const r = amendmentReading(data, tx, amendmentDocId);
  const [showUnchanged, setShowUnchanged] = useState(false);
  useEffect(() => {
    if (r && aiOn(data)) meterAiView(tx.id, `F:${amendmentDocId}`, "amendment_read");
  }, [tx.id, amendmentDocId, aiOn(data), Boolean(r)]);
  if (!r) return null;
  if (!aiOn(data)) return <AiPriceCard what="Reading the amendment" />;
  const works = worksDealAs(actor, tx);
  const writable = !tx.filedAt && tx.status !== "released" && !r.pastFunding;

  const confirm = (term: (typeof r.terms)[number]) => {
    const ok = confirmTerm(tx.id, amendmentDocId, term.term);
    toast(
      ok
        ? term.writes && tx.locked
          ? `Change request raised for compliance: ${term.label} → ${term.to}`
          : term.writes
            ? `${term.label} updated to ${term.to}`
            : `${term.label} confirmed and recorded on the file`
        : "Couldn't confirm: you don't work this deal, the file is past payout, or the value didn't validate",
    );
  };

  return (
    <div className="surface-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <p className="text-sm font-semibold">Amendment, read whole</p>
        <Ai4cTag />
        <TraceTag id="ai-amendment-depth" className="ml-auto" />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {r.doc?.name ?? amendmentDocId}
        {r.doc ? ` · uploaded ${dateTime(r.doc.uploadedAt)}` : ""}
        {r.pastFunding ? " · file is past payout: read-only" : ""}
      </p>

      {/* Changed terms */}
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">What changed ({r.terms.length})</p>
      {r.terms.length === 0 && <p className="mt-1 text-xs text-muted-foreground">No changed term was found in this amendment.</p>}
      <ul className="mt-1.5 space-y-2">
        {r.terms.map((t) => (
          <li key={t.term} className={`rounded-xl border p-2.5 ${t.decision ? "border-border bg-secondary/40" : "border-brand/30 bg-brand-soft/30"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">{t.label}</p>
              <ConfidenceChip value={t.confidence} />
              {t.writes && !t.supersededBy && <Chip tone="info">{tx.locked ? "locked field → change request" : "writes the deal"}</Chip>}
              {!t.writes && <Chip tone="muted">no field on the deal: note only</Chip>}
              {t.supersededBy && <Chip tone="muted">superseded by a later amendment</Chip>}
            </div>
            <p className="mt-0.5 text-sm">
              <span className="text-muted-foreground line-through">{t.from}</span> <span className="mx-1">→</span>
              <span className="font-semibold">{t.to}</span>
            </p>
            <div className="mt-1.5 space-y-1">
              <SourceLine pkgId={tx.aiPackageId} region={t.region} quote={t.quote} onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined} label="amendment" />
              {t.fromSource && "documentId" in t.fromSource && (
                <SourceLine
                  pkgId={tx.aiPackageId}
                  region={t.fromSource}
                  quote={t.fromSource.quote}
                  label="before"
                  onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined}
                />
              )}
              {t.fromSource && "dealRecord" in t.fromSource && (
                <p className="text-[11px] text-muted-foreground">Before: the deal record ({String(t.fromSource.dealRecord)})</p>
              )}
            </div>
            <p className="mt-1.5 text-xs">
              <span className="font-medium">{t.writes && !t.supersededBy ? "If confirmed:" : "Note:"}</span> {t.effect}
            </p>
            {t.decision ? (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {t.decision.how === "confirmed" ? "Confirmed" : t.decision.how === "acknowledged" ? "Noted" : "Dismissed"} by {personOf(data, t.decision.by)?.name} · {dateTime(t.decision.at)}
                {t.decision.note ? ` · “${t.decision.note}”` : ""}
              </p>
            ) : (
              works &&
              writable &&
              !t.supersededBy && (
                <div className="mt-2 flex gap-1.5">
                  {t.writes ? (
                    <Btn size="sm" onClick={() => confirm(t)}>
                      <Check className="size-3" /> Confirm
                    </Btn>
                  ) : (
                    <Btn size="sm" variant="outline" onClick={() => noteTerm(tx.id, amendmentDocId, t.term)}>
                      <Check className="size-3" /> Noted
                    </Btn>
                  )}
                  <Btn size="sm" variant="ghost" onClick={() => dismissTerm(tx.id, amendmentDocId, t.term)}>
                    <X className="size-3" /> Dismiss
                  </Btn>
                </div>
              )
            )}
          </li>
        ))}
      </ul>

      {/* Chain */}
      {r.chain.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Against earlier amendments</p>
          <ul className="mt-1.5 space-y-1.5">
            {r.chain.map((c, i) => (
              <li key={i} className={`rounded-xl border p-2.5 ${c.kind === "contradiction" ? "border-urgent/40 bg-urgent-soft/30" : "border-border"}`}>
                <p className="flex items-center gap-1.5 text-xs font-medium">
                  <Link2 className="size-3.5" /> {c.kind === "contradiction" ? "Contradiction" : "Supersedes"}
                </p>
                <p className="text-xs text-muted-foreground">{c.detail}</p>
                <div className="mt-1 space-y-1">
                  <SourceLine pkgId={tx.aiPackageId} region={c.region} quote={c.quote} onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined} />
                  {c.comparedWith && (
                    <SourceLine pkgId={tx.aiPackageId} region={c.comparedWith} quote={c.comparedWith.quote} label="earlier" onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Execution of the amendment itself */}
      {r.execution.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">The amendment's own execution</p>
          <ul className="mt-1.5 space-y-1.5">
            {r.execution.map((f) => (
              <li key={f.id} className="rounded-xl border border-warn/40 bg-warn-soft/30 p-2.5">
                <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                  <AlertTriangle className="size-3.5 text-warn" /> {f.title}
                  <Chip tone="warn">
                    T{f.tier} · {TIER_LABEL[f.tier] ?? ""}
                  </Chip>
                </p>
                <p className="text-xs text-muted-foreground">{f.detail}</p>
                <div className="mt-1">
                  <SourceLine pkgId={tx.aiPackageId} region={f.region} quote={f.quote} onFocus={onFocus ? (rg) => onFocus(rg, rg.documentId) : undefined} />
                </div>
                <p className="mt-1 text-xs">
                  <span className="font-medium">Suggested fix:</span> {f.suggestedFix}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {f.decision ? `${f.decision.how} by ${personOf(data, f.decision.by)?.name}` : "Decide this on the file's review page: it is listed in the first look under execution."}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Downstream */}
      {r.downstream.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">What moves if this is confirmed (predictions)</p>
          <ul className="mt-1.5 space-y-1 text-xs">
            {r.downstream.map((d, i) => (
              <li key={i} className="flex gap-2">
                <Chip tone={d.from === "deal" ? "info" : "muted"}>{d.effect}</Chip>
                <span className="text-muted-foreground">{d.detail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Nothing on this list changes by itself. Checklist answers are re-read as proposals for the agent on the Details tab; notices are not sent automatically.
          </p>
        </div>
      )}

      {/* Checked, unchanged / not found (trust limit: unchanged ≠ not read) */}
      <button type="button" onClick={() => setShowUnchanged(!showUnchanged)} className="mt-3 flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        {showUnchanged ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        Checked, unchanged ({r.unchanged.length}) · not found ({r.notFound.length})
      </button>
      {showUnchanged && (
        <div className="mt-1 space-y-1 text-xs text-muted-foreground">
          {r.unchanged.map((u, i) => (
            <p key={i}>
              <span className="font-medium text-foreground">{u.label ?? u.term}:</span> {u.note ?? "checked, the amendment does not touch it"}
              {u.quote ? ` — “${u.quote}”` : ""}
            </p>
          ))}
          {r.notFound.length > 0 && <p>Not found in the amendment: {r.notFound.join("; ")}</p>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        {r.acknowledged ? (
          <span>
            Acknowledged by {personOf(data, r.acknowledged.by)?.name} · {dateTime(r.acknowledged.at)}
          </span>
        ) : (
          works && (
            <Btn size="sm" variant="outline" onClick={() => acknowledgeReading(tx.id, amendmentDocId)}>
              I've read this
            </Btn>
          )
        )}
        <span>Suggestions only; confirmation follows the file's own change paths. One metered call per amendment. <PricingNotSet /></span>
        {tx.lane === "pending_review" && (
          <Link to="/reviews/$txId" params={{ txId: tx.id }} className="underline">
            Open in review
          </Link>
        )}
      </div>
    </div>
  );
}
