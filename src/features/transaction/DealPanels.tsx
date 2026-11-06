import { FundingRequestButton } from "@/features/funding/FundingRequestButton";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { BadgeDollarSign, Check, GraduationCap, Lock, Pencil, Sparkles, X } from "lucide-react";
import { BrokerOSTag, Btn, Card, Chip } from "@/components/kit";
import {
  aiProposeAnswers,
  changeError,
  decideAiAnswer,
  decideChange,
  LOCKED_FIELD_LABEL,
  publishListing,
  requestChange,
  resolveAnswerCheck,
  setCondition,
} from "@/domain/actions";
import { dateTime, money, personOf, shortDate } from "@/domain/format";
import { can } from "@/domain/permissions";
import { DEAL_QUESTIONS, gateBlocks } from "@/domain/requirements";
import { useActor, useData } from "@/domain/store";
import type { LockedField, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { AiPriceCard, AiTag } from "@/features/ai/AiBits";
import { cn } from "@/lib/utils";

/** Workspace-style guided intake: yes/no answers switch conditional requirements on. */
export function DealQuestions({ tx, editable }: { tx: Transaction; editable: boolean }) {
  const qs = DEAL_QUESTIONS.filter(
    (q) =>
      tx.type === "sale" ||
      !["financed", "shortSale", "sellerFinanced", "manufactured"].includes(q.key),
  );
  const data = useData();
  const open = (tx.aiAnswers ?? []).filter((p) => p.state === "proposed");
  const docsOnFile = data.documents.some((d) => d.txId === tx.id && !d.generated);
  return (
    <Card
      title="About this deal"
      action={
        <>
          <TraceTag id="guided-intake" />
          <BrokerOSTag />
        </>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Your answers decide which paperwork applies. Each conditional item on the Documents tab says
        which answer added it.
      </p>
      {/* 4b (G): answers proposed from the documents on the file; the agent confirms each one. */}
      {editable && !data.licenses.aiReview && (
        <div className="mb-3">
          <AiPriceCard what="Answers read from your documents" />
        </div>
      )}
      {editable && data.licenses.aiReview && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Btn size="sm" variant="outline" disabled={!docsOnFile} onClick={() => aiProposeAnswers(tx.id)}>
            <Sparkles className="size-3" /> Read answers from the documents (1 call)
          </Btn>
          <TraceTag id="ai-phase-answers" />
          {open.length > 0 && <AiTag />}
          {!docsOnFile && <span className="text-[11px] text-muted-foreground">Upload a document first.</span>}
        </div>
      )}
      <ul className="divide-y divide-border">
        {qs.map((q) => {
          const v = Boolean(tx.conditions[q.key]);
          const p = open.find((x) => x.key === q.key);
          return (
            <li key={q.key} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="flex-1">
                {q.q}
                {p && (
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand">
                      Proposed: {p.value ? "Yes" : "No"} · from {p.docName} p.{p.page}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">{p.sourceLine}</span>
                    {editable && (
                      <span className="flex gap-1">
                        <button type="button" aria-label={`Confirm ${q.q}`} onClick={() => decideAiAnswer(tx.id, q.key, true)} className="rounded-full border border-border p-0.5 hover:bg-secondary">
                          <Check className="size-3" />
                        </button>
                        <button type="button" aria-label={`Dismiss proposal for ${q.q}`} onClick={() => decideAiAnswer(tx.id, q.key, false)} className="rounded-full border border-border p-0.5 hover:bg-secondary">
                          <X className="size-3" />
                        </button>
                      </span>
                    )}
                  </span>
                )}
              </span>
              <div
                className="flex rounded-full border border-border p-0.5"
                role="group"
                aria-label={q.q}
              >
                {[true, false].map((ans) => (
                  <button
                    key={String(ans)}
                    type="button"
                    disabled={!editable}
                    aria-pressed={v === ans}
                    onClick={() => setCondition(tx.id, q.key, ans)}
                    className={cn(
                      "rounded-full px-3 py-0.5 text-xs font-medium disabled:cursor-not-allowed",
                      v === ans ? "bg-foreground text-background" : "text-muted-foreground",
                    )}
                  >
                    {ans ? "Yes" : "No"}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {!editable && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Locked while the file is in review. Ask compliance to change an answer.
        </p>
      )}
    </Card>
  );
}

/** Training gate from Broker OS onboarding, enforced at listing and at submit. */
export function GateBanner({ tx }: { tx: Transaction }) {
  const data = useData();
  const atSubmit = tx.lane === "submission_required" || tx.lane === "needs_correction";
  const hits = gateBlocks(tx, data, atSubmit ? "submit" : "listing");
  if (hits.length === 0) return null;
  const agent = personOf(data, tx.agentId);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-urgent/30 bg-urgent-soft px-4 py-3 text-sm">
      <GraduationCap className="size-5 text-urgent" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-urgent">
          {agent?.name.split(" ")[0]} can't {atSubmit ? "submit this file" : "publish this listing"}{" "}
          yet
        </p>
        <p className="text-foreground/80">
          {hits.map((h) => `${h.label} needs ${h.via}`).join(" · ")}. Set during onboarding; Broker
          OS enforces it in Transact. It can't stop an agent listing directly in the MLS.
        </p>
      </div>
      <TraceTag id="training-gates" />
      <Link
        to="/onboarding"
        className="rounded-full border border-urgent/40 bg-surface px-3 py-1.5 text-xs font-semibold text-urgent"
      >
        Open training
      </Link>
    </div>
  );
}

const FIELDS: LockedField[] = ["price", "closingDate", "commissionPct"];
const show = (f: LockedField, v: string) =>
  f === "price" ? money(Number(v)) : f === "commissionPct" ? `${v}%` : shortDate(v);

/** Critical fields lock on submission; changes are requested and decided, never edited in place. */
export function LockedTerms({ tx }: { tx: Transaction }) {
  const data = useData();
  const actor = useActor();
  const [field, setField] = useState<LockedField | null>(null);
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const locked = tx.locked || tx.lane === "approved";
  const mayAsk = actor.id === tx.agentId || actor.role === "tc";
  const decide = can(actor, "change.decide");
  const open = tx.changeRequests.filter((c) => c.state === "requested");
  const toIso = (f: LockedField, v: string) =>
    f === "closingDate" && v ? new Date(`${v}T10:00:00`).toISOString() : v;
  const err = field ? changeError(field, toIso(field, to), data.now) : null;
  const value = (f: LockedField) =>
    f === "price"
      ? String(tx.price)
      : f === "commissionPct"
        ? String(tx.commissionPct)
        : (tx.closingDate ?? "");

  return (
    <Card
      title="Deal terms"
      action={
        <>
          <TraceTag id="field-locks" />
          {locked && (
            <Chip>
              <Lock className="size-3" /> Locked
            </Chip>
          )}
        </>
      }
    >
      <dl className="space-y-2 text-sm">
        {FIELDS.map((f) => (
          <div key={f} className="flex items-center gap-2">
            <dt className="flex-1 text-muted-foreground">{LOCKED_FIELD_LABEL[f]}</dt>
            <dd className="font-medium">{value(f) ? show(f, value(f)) : "—"}</dd>
            {locked && mayAsk && (
              <button
                type="button"
                aria-label={`Request a change to ${LOCKED_FIELD_LABEL[f]}`}
                onClick={() => {
                  setField(f);
                  setTo(f === "closingDate" ? value(f).slice(0, 10) : value(f));
                  setReason("");
                }}
                className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Pencil className="size-3.5" />
              </button>
            )}
          </div>
        ))}
      </dl>
      {field && (
        <form
          className="mt-3 space-y-2 rounded-xl border border-border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim() || !to || err) return;
            requestChange(
              tx.id,
              field,
              field === "closingDate" ? new Date(`${to}T10:00:00`).toISOString() : to,
              reason.trim(),
            );
            setField(null);
          }}
        >
          <p className="text-xs font-semibold">Request a change: {LOCKED_FIELD_LABEL[field]}</p>
          <input
            type={field === "closingDate" ? "date" : "number"}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="New value"
            className="h-8 w-full rounded-full border border-border bg-surface px-3 text-sm"
          />
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why (e.g. amendment signed)"
            aria-label="Reason"
            className="h-8 w-full rounded-full border border-border bg-surface px-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Btn size="sm" variant="ghost" onClick={() => setField(null)}>
              Cancel
            </Btn>
            {err && to && <span className="mr-auto self-center text-xs text-urgent">{err}</span>}
            <Btn size="sm" type="submit" disabled={!reason.trim() || !to || Boolean(err)}>
              Send to compliance
            </Btn>
          </div>
        </form>
      )}
      {open.length > 0 && (
        <ul className="mt-3 space-y-2">
          {open.map((c) => (
            <li key={c.id} className="rounded-xl border border-warn/40 bg-warn-soft/50 p-3 text-sm">
              <p className="font-medium">
                {LOCKED_FIELD_LABEL[c.field]}: {show(c.field, c.from)} → {show(c.field, c.to)}
              </p>
              <p className="text-xs text-muted-foreground">
                {c.reason} · {personOf(data, c.by)?.name} · {dateTime(c.at)}
              </p>
              {decide ? (
                <div className="mt-2 flex gap-2">
                  <Btn size="sm" variant="danger" onClick={() => decideChange(tx.id, c.id, false)}>
                    Deny
                  </Btn>
                  <Btn size="sm" onClick={() => decideChange(tx.id, c.id, true)}>
                    Approve change
                  </Btn>
                </div>
              ) : (
                <p className="mt-1 text-xs font-medium text-warn">Waiting on compliance</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {locked && !mayAsk && !decide && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Agents request changes; compliance decides.
        </p>
      )}
    </Card>
  );
}

/** Funding request on the deal itself (Workspace: request funding → CDA). */
export function FundingPanel({ tx }: { tx: Transaction }) {
  const actor = useActor();
  const data = useData();
  const approved = Boolean(tx.stages.find((s) => s.id === "approval")?.done);
  const funded = Boolean(tx.stages.find((s) => s.id === "funding")?.done);
  const mine = actor.id === tx.agentId || actor.role === "tc" || can(actor, "stage.funding");
  return (
    <Card
      title="Funding"
      action={
        <>
          <TraceTag id="funding-cda" />
          <BrokerOSTag />
        </>
      }
    >
      {funded ? (
        <p className="text-sm">
          <Chip tone="ok">Funded</Chip>{" "}
          <span className="text-muted-foreground">
            {tx.funding?.postedTo === "quickbooks"
              ? "Posted to QuickBooks (simulated; sync not built)"
              : "Finalized in Back Office; CDA issued (simulated)"}{" "}
            {tx.funding?.postedAt ? dateTime(tx.funding.postedAt) : ""}
          </span>
        </p>
      ) : tx.funding ? (
        <p className="text-sm">
          <Chip tone="info">Requested</Chip>{" "}
          <span className="text-muted-foreground">
            {tx.funding.recipe === "table"
              ? "Table funded: CDA to title before closing"
              : "Standard: CDA after closing"}{" "}
            · {personOf(data, tx.funding.by)?.name}, {dateTime(tx.funding.requestedAt)}
          </span>
        </p>
      ) : approved ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="flex-1 text-sm text-muted-foreground">
            File approved. Request funding to send the CDA for{" "}
            {tx.fundingType === "table" ? "table funding" : "standard funding"}.
          </p>
          {mine && can(actor, "funding.request") && <FundingRequestButton tx={tx} />}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Funding opens once the file is approved. Nobody gets paid on an unapproved file.
        </p>
      )}
    </Card>
  );
}

/** A gated answer turned to No waits for compliance before listing or submitting (critic P1). */
export function AnswerCheckBanner({ tx }: { tx: Transaction }) {
  const actor = useActor();
  if (!tx.answerCheck) return null;
  const decide = can(actor, "change.decide");
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
      <p className="min-w-0 flex-1">
        <b>Answer changed to No while training is open.</b> Listing and submission wait for
        compliance to confirm the change.
      </p>
      <TraceTag id="training-gates" />
      {decide ? (
        <>
          <Btn size="sm" variant="danger" onClick={() => resolveAnswerCheck(tx.id, false)}>
            Reverse to Yes
          </Btn>
          <Btn size="sm" onClick={() => resolveAnswerCheck(tx.id, true)}>
            Confirm No
          </Btn>
        </>
      ) : (
        <Chip tone="warn">Waiting on compliance</Chip>
      )}
    </div>
  );
}

/** Seller side: publishing the listing is the first place a listing gate bites (critic K2c). */
export function ListingPanel({ tx }: { tx: Transaction }) {
  const data = useData();
  const actor = useActor();
  const hits = gateBlocks(tx, data, "listing");
  const mine = actor.id === tx.agentId || actor.role === "tc" || actor.role === "broker";
  return (
    <Card
      title="Listing"
      action={
        <>
          <TraceTag id="training-gates" />
          <BrokerOSTag />
        </>
      }
    >
      {tx.listingPublishedAt ? (
        <p className="text-sm">
          <Chip tone="ok">Published</Chip>{" "}
          <span className="text-muted-foreground">
            {dateTime(tx.listingPublishedAt)} · sent to MLS (simulated)
          </span>
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="flex-1 text-sm text-muted-foreground">
            {hits.length
              ? `Blocked: ${hits.map((h) => h.via).join(", ")} isn't done.`
              : tx.answerCheck
                ? "Waiting on compliance to confirm a changed answer."
                : "Ready to publish to the MLS."}
          </p>
          {mine && (
            <Btn
              size="sm"
              disabled={hits.length > 0 || Boolean(tx.answerCheck)}
              title={hits.length ? "Training required first" : ""}
              onClick={() => publishListing(tx.id)}
            >
              Publish listing
            </Btn>
          )}
        </div>
      )}
    </Card>
  );
}
