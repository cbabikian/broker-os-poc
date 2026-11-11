import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarClock, Check, FileLock2, Link2, MessageSquare, Plus, Stamp, Trash2, Unlink } from "lucide-react";
import { BrokerOSTag, Btn, Card, Chip } from "@/components/kit";
import { addAgentChecklistItem, commentOnDoc, linkDeals, removeChecklistItem, toggleChecklistItem, unlinkDeals } from "@/domain/actions";
import { dateTime, personOf, relDay, shortDate } from "@/domain/format";
import { can, canIn, scopeOf } from "@/domain/permissions";
import { checklistFor, checklistLevel, CONDITION_BECAUSE, LEVEL_LABEL, licenseExpired, PHASE_LABEL, PHASES } from "@/domain/requirements";
import { useActor, useData } from "@/domain/store";
import type { DocFile, Phase, RejectReason, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";
import { cn } from "@/lib/utils";

export const REASON_LABEL: Record<RejectReason, string> = {
  missing_signature: "Missing signature",
  missing_initials: "Missing initials",
  wrong_form: "Wrong form or revision",
  incomplete: "Incomplete fields",
  wrong_property: "Wrong property or parties",
  illegible: "Illegible scan",
  other: "Other",
};

/** Amendment uploaded and the closing date not confirmed since (Melissa WS @3:30). */
export function ClosingCheckBanner({ tx, onAnswer }: { tx: Transaction; onAnswer: () => void }) {
  const actor = useActor();
  const data = useData();
  if (!tx.closingCheck) return null;
  const canAnswer =
    actor.id === tx.agentId || actor.role === "tc" || (actor.role === "broker" && !tx.locked);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
      <CalendarClock className="size-5 text-warn" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          Did the amendment change the closing date?
          {tx.aiAmendment?.state === "proposed" && tx.aiAmendment.docId === tx.closingCheck.docId && (
            <span className="ml-2 font-normal text-brand">AI read a new date ({shortDate(tx.aiAmendment.closingDate)}) · confirm it</span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          Uploaded {relDay(data.now, tx.closingCheck.at)}. Closing still shows{" "}
          {shortDate(tx.closingDate)}
          {tx.fundingType === "table"
            ? " · paid at the table: the CDA has to reach title before closing"
            : ""}
          . Reviewers see this flag in their queue until it's answered.
        </p>
      </div>
      <TraceTag id="closing-check" />
      {canAnswer ? (
        <Btn size="sm" onClick={onAnswer}>
          Answer
        </Btn>
      ) : (
        <Chip tone="warn">Waiting on the agent</Chip>
      )}
    </div>
  );
}

/** Filed, released or licence-expired files say so at the top. */
export function FileStatusBanner({ tx }: { tx: Transaction }) {
  const data = useData();
  if (tx.filedAt)
    return (
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-border bg-secondary px-4 py-3 text-sm">
        <FileLock2 className="size-5 text-muted-foreground" />
        <span className="flex-1">
          Filed {shortDate(tx.filedAt)} after post-closing review. The file is locked: no uploads,
          checklist or date changes.
        </span>
        <TraceTag id="file-lock" />
      </div>
    );
  if (tx.status === "released")
    return (
      <div className="mb-4 rounded-2xl border border-border bg-secondary px-4 py-3 text-sm">
        Released to {personOf(data, tx.releasedTo)?.name ?? "the departing agent"} at offboarding.
        Off Summit's pipeline and revenue reports; kept here for history.
      </div>
    );
  if (tx.status === "active" && licenseExpired(data, tx.agentId))
    return (
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-urgent/40 bg-urgent-soft px-4 py-3 text-sm">
        <span className="flex-1">
          {personOf(data, tx.agentId)?.name}'s licence expired{" "}
          {shortDate(personOf(data, tx.agentId)?.licenseExpires)}. Submission and payouts wait until
          staff record the renewal (Office Reports → Associates).
        </span>
        <TraceTag id="associate-reports" />
      </div>
    );
  return null;
}

/** In-house deals (M8): two files, two payout requests, revenue counted once. */
export function LinkedDealCard({ tx }: { tx: Transaction }) {
  const data = useData();
  const actor = useActor();
  const other = data.transactions.find((t) => t.id === tx.linkedTxId);
  const candidate = !other
    ? data.transactions.find(
        (t) =>
          t.id !== tx.id &&
          !t.linkedTxId &&
          t.address === tx.address &&
          t.type === tx.type &&
          t.side !== tx.side &&
          t.status === tx.status,
      )
    : undefined;
  const canLink = canIn(actor, "doc.review", tx.officeId);
  if (!other && !candidate) return null;
  return (
    <Card
      title="In-house deal"
      action={
        <span className="flex items-center gap-1">
          <BrokerOSTag />
          <TraceTag id="dual-agency" />
        </span>
      }
    >
      {other ? (
        <div className="space-y-2 text-sm">
          <p>
            Linked with{" "}
            <Link
              to="/transactions/$txId"
              params={{ txId: other.id }}
              className="font-semibold text-primary hover:underline"
            >
              {other.ref}
            </Link>{" "}
            ({other.side} side, {personOf(data, other.agentId)?.name}).
          </p>
          <p className="text-xs text-muted-foreground">
            Each agent keeps their own payout request and CDA, and neither sees the other's split.
            How the sale's volume is credited across the two sides is not decided (Back Office /
            Broker Metrics rule, to confirm); the Production tab counts each side's own file.
          </p>
          {canLink && (
            <Btn size="sm" variant="ghost" onClick={() => unlinkDeals(tx.id)}>
              <Unlink className="size-3" /> Unlink
            </Btn>
          )}
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p>
            {candidate!.ref} is the {candidate!.side} side of the same property at Summit (
            {personOf(data, candidate!.agentId)?.name}).
          </p>
          {canLink ? (
            <Btn size="sm" onClick={() => linkDeals(tx.id, candidate!.id)}>
              <Link2 className="size-3" /> Link as in-house deal
            </Btn>
          ) : (
            <p className="text-xs text-muted-foreground">
              Compliance links the two files during review.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

/** Documents Broker OS generated (no Back Office): payout request, CDA, contribution letters. */
export function GeneratedDocs({ tx }: { tx: Transaction }) {
  const data = useData();
  const actor = useActor();
  const docs = data.documents.filter((d) => d.txId === tx.id && d.generated);
  if (!docs.length) return null;
  const isAgent = actor.id === tx.agentId;
  const label = {
    funding_request: "Payout request",
    cda: "CDA",
    contribution_letter: "Contribution letter",
  };
  return (
    <Card
      title="Generated by Broker OS"
      action={
        <span className="flex items-center gap-1">
          <BrokerOSTag />
          <TraceTag id="cda-generation" />
        </span>
      }
    >
      <ul className="space-y-1.5 text-sm">
        {docs.map((d) => (
          <li key={d.id} className="flex items-center gap-2">
            <Stamp className="size-4 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <Chip tone="muted">{label[d.generated!]}</Chip>
            {d.generated === "cda" && isAgent && d.agentWatermark && (
              <Chip tone="warn">Your copy is watermarked</Chip>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Figures come from the brokerage's plan data (mocked). Summit sends the CDA to title; the
        agent's copy of this CDA is{" "}
        {docs.some((d) => d.generated === "cda" && d.agentWatermark)
          ? "watermarked"
          : "a full copy"}
        .
      </p>
    </Card>
  );
}

/** Broker checklist: things to do, not documents, growing by phase (Melissa WS @24:09). */
export function BrokerChecklistTab({
  tx,
  editable,
  locked = false,
}: {
  tx: Transaction;
  editable: boolean;
  locked?: boolean;
}) {
  const data = useData();
  const actor = useActor();
  const items = checklistFor(tx, data);
  const closing = tx.closingDate ? new Date(tx.closingDate).getTime() : undefined;
  // 4a (A): the deal's own agent (or TC) adds their own steps; office items stay the office's.
  const canAddOwn = editable && !tx.filedAt && (actor.id === tx.agentId || actor.role === "tc");
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>
          Summit's own steps for this kind of deal. Required items due by the current phase count
          toward submission, and post-closing ones toward filing.
          {locked ? " The file is submitted, so only post-closing steps can change." : ""}
        </span>
        <BrokerOSTag />
        <TraceTag id="broker-checklist" />
        <TraceTag id="checklist-rules" />
      </div>
      {!items.length && (
        <Card>
          <p className="text-sm text-muted-foreground">No checklist items for this kind of deal.</p>
        </Card>
      )}
      {PHASES.map((p) => {
        const rows = items.filter((c) => c.item.phase === p);
        if (!rows.length) return null;
        return (
          <Card key={p} title={PHASE_LABEL[p]} pad={false}>
            <ul className="divide-y divide-border">
              {rows.map(({ item, due, done }) => {
                const dueDate =
                  closing && item.dueBeforeClosing !== undefined
                    ? new Date(closing - item.dueBeforeClosing * 86_400_000).toISOString()
                    : undefined;
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "flex items-center gap-3 px-4 py-2.5 text-sm",
                      !due && "opacity-60",
                    )}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={Boolean(done)}
                      aria-label={item.title}
                      disabled={!editable || !due || (locked && item.phase !== "post_closing")}
                      onClick={() => toggleChecklistItem(tx.id, item.id)}
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded border",
                        done ? "border-ok bg-ok text-white" : "border-border bg-surface",
                      )}
                    >
                      {done && <Check className="size-3.5" />}
                    </button>
                    <span className="min-w-0 flex-1">
                      {item.title}
                      {done && (
                        <span className="block text-xs text-muted-foreground">
                          {personOf(data, done.by)?.name} · {shortDate(done.at)}
                        </span>
                      )}
                    </span>
                    {dueDate && !done && (
                      <span className="text-xs text-muted-foreground">
                        Due {shortDate(dueDate)}
                      </span>
                    )}
                    {item.when && (
                      <Chip tone="info">{CONDITION_BECAUSE[item.when] ?? item.when}</Chip>
                    )}
                    {item.mandatory && <Chip tone="warn">Mandatory</Chip>}
                    {item.source === "agent" && (
                      <Chip tone="brand">{item.addedBy === actor.id ? "My step" : "Agent's step"}</Chip>
                    )}
                    {checklistLevel(item) === "required" ? (
                      <Chip tone={due && !done ? "urgent" : "muted"}>Required</Chip>
                    ) : (
                      <Chip tone="muted">{LEVEL_LABEL[checklistLevel(item)]}</Chip>
                    )}
                    {!due && <Chip tone="muted">Later</Chip>}
                    {item.source === "agent" && item.addedBy === actor.id && !tx.filedAt && (
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() => removeChecklistItem(item.id)}
                        className="text-muted-foreground hover:text-urgent"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
      {canAddOwn && <OwnStepForm txId={tx.id} />}
    </div>
  );
}

/** 4a (A): an agent's own step on this deal only (feedback: "can't add items broker has no slot for"). */
function OwnStepForm({ txId }: { txId: string }) {
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<Phase>("contract");
  return (
    <form
      className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        addAgentChecklistItem(txId, title.trim(), phase);
        setTitle("");
      }}
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="My own step"
        placeholder="Add a step of your own for this deal (it stays off the office list)"
        className="h-8 min-w-64 flex-1 rounded-full border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
      />
      <select
        aria-label="Phase"
        value={phase}
        onChange={(e) => setPhase(e.target.value as Phase)}
        className="h-8 rounded-full border border-border bg-surface px-2 text-sm"
      >
        {PHASES.map((p) => (
          <option key={p} value={p}>
            {PHASE_LABEL[p]}
          </option>
        ))}
      </select>
      <Btn size="sm" variant="outline" type="submit" disabled={!title.trim()}>
        <Plus className="size-3" /> Add my step
      </Btn>
    </form>
  );
}

/** Review thread on one document: decisions with reasons, and the back-and-forth. */
export function DocThread({ doc, tx }: { doc: DocFile; tx: Transaction }) {
  const data = useData();
  const actor = useActor();
  const [text, setText] = useState("");
  const canComment =
    !tx.filedAt &&
    (actor.id === tx.agentId || actor.role === "tc" || canIn(actor, "doc.review", tx.officeId));
  const thread = doc.thread ?? [];
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <MessageSquare className="size-4 text-muted-foreground" />
        <p className="text-sm font-semibold">Review thread</p>
        <TraceTag id="review-thread" className="ml-auto" />
      </div>
      {thread.length === 0 ? (
        <p className="text-xs text-muted-foreground">No decisions or comments yet.</p>
      ) : (
        <ol className="space-y-2">
          {thread.map((c) => (
            <li key={c.id} className="rounded-xl bg-secondary/60 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold">{personOf(data, c.by)?.name ?? c.by}</span>
                {c.kind === "approved" && (
                  <Chip tone="ok">Approved{c.pre ? " · pre-review" : ""}</Chip>
                )}
                {c.kind === "rejected" && (
                  <Chip tone="urgent">
                    Rejected{c.reason ? `: ${REASON_LABEL[c.reason]}` : ""}
                    {c.pre ? " · pre-review" : ""}
                  </Chip>
                )}
                <span className="ml-auto text-muted-foreground">{dateTime(c.at)}</span>
              </div>
              {c.text && <p className="mt-1 text-foreground">{c.text}</p>}
            </li>
          ))}
        </ol>
      )}
      {canComment && (
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              actor.id === tx.agentId
                ? "Reply to the reviewer"
                : "Add a note for the agent and other reviewers"
            }
            aria-label="Comment on this document"
            className="h-8 min-w-0 flex-1 rounded-full border border-border bg-surface px-3 text-xs outline-none focus:ring-2 focus:ring-ring/30"
          />
          <Btn
            size="sm"
            variant="outline"
            disabled={!text.trim()}
            onClick={() => {
              commentOnDoc(doc.id, text);
              setText("");
            }}
          >
            Post
          </Btn>
        </div>
      )}
    </div>
  );
}

/** History tab: deal events plus every document decision and comment, newest first (M7). */
export function mergedHistory(tx: Transaction, docs: DocFile[]) {
  const rows = tx.history.map((h) => ({
    at: h.at,
    by: h.by,
    text: h.text,
    doc: undefined as string | undefined,
  }));
  for (const d of docs.filter((x) => x.txId === tx.id))
    for (const c of d.thread ?? [])
      if (c.kind === "comment") rows.push({ at: c.at, by: c.by, text: c.text ?? "", doc: d.name });
  return rows.sort((a, b) => (a.at < b.at ? 1 : -1));
}

export const canSeeAllOffices = (a: ReturnType<typeof useActor>) => can(a, "tx.viewAll") && scopeOf(a) === "all"; // phase 6: an office- or own-scoped role is not "all offices"

/** Documents with no checklist item: amendments uploaded loose, for example (critic N6). */
export function OtherDocs({ tx }: { tx: Transaction }) {
  const data = useData();
  const docs = data.documents.filter((d) => d.txId === tx.id && !d.ruleId && !d.generated);
  if (!docs.length) return null;
  return (
    <Card title="Other documents" className="mt-4">
      <ul className="space-y-1.5 text-sm">
        {docs.map((d) => (
          <li key={d.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="text-xs text-muted-foreground">{dateTime(d.uploadedAt)}</span>
            <Chip
              tone={d.review === "approved" ? "ok" : d.review === "denied" ? "urgent" : "muted"}
            >
              {d.review === "on_file"
                ? "On file"
                : d.review === "approved"
                  ? "Approved"
                  : "Rejected"}
            </Chip>
          </li>
        ))}
      </ul>
    </Card>
  );
}
