import { useState } from "react";
import { toast } from "sonner";
import { CalendarClock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Btn } from "@/components/kit";
import { confirmClosingDate, decideAiAmendment, setCondition, uploadDoc } from "@/domain/actions";
import { money } from "@/domain/format";
import { useData } from "@/domain/store";
import { AiTag } from "@/features/ai/AiBits";
import { TraceTag } from "@/trace/TraceUI";
import { shortDate } from "@/domain/format";
import type { Transaction } from "@/domain/types";

/**
 * Customer ask (Eric, Oct 21): when an amendment is uploaded, ask whether it changed
 * the closing date and update Dates in place, so the review queue never shows a stale date.
 */
export function AmendmentDialog({
  tx,
  open,
  onOpenChange,
}: {
  tx: Transaction;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [stage, setStage] = useState<"ask" | "date">("ask");
  const [date, setDate] = useState(tx.closingDate?.slice(0, 10) ?? "");
  const data = useData();
  const close = () => {
    onOpenChange(false);
    setStage("ask");
  };
  // 4b (F): the AI read the amendment; the agent confirms what it read instead of retyping the date (LKV asks
  // for extraction from amendments; the PUC customer's yes/no prompt is the floor, this is the ceiling).
  const ai = tx.aiAmendment?.state === "proposed" && tx.aiAmendment.docId === tx.closingCheck?.docId ? tx.aiAmendment : undefined;
  const amendDoc = ai && data.documents.find((d) => d.id === ai.docId);
  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="size-5 text-primary" /> Amendment uploaded
          </DialogTitle>
          <DialogDescription>
            {stage === "ask"
              ? `Did this amendment change the closing date? It's currently ${shortDate(tx.closingDate)}.`
              : tx.locked
                ? "The file is locked for review, so the new date goes to compliance as a change request. Reviewers see it flagged until it's decided."
                : "Enter the new closing date. Dates, the calendar and the review queue update immediately."}
          </DialogDescription>
        </DialogHeader>
        {stage === "ask" && ai && (
          <div className="rounded-xl border border-brand/30 bg-brand-soft/40 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <AiTag />
              <TraceTag id="ai-amendment" />
            </div>
            <p className="mt-2">
              Read from <span className="font-medium">{amendDoc?.name ?? "the amendment"}</span>, page {ai.page}:
            </p>
            <p className="mt-1 rounded-lg bg-surface px-2 py-1.5 font-mono text-xs">{ai.sourceLine}</p>
            <ul className="mt-2 space-y-0.5 text-xs">
              {ai.closingDate && (
                <li>
                  Closing date: {shortDate(tx.closingDate)} → <span className="font-semibold">{shortDate(ai.closingDate)}</span>
                </li>
              )}
              {ai.price !== undefined && (
                <li>
                  Sales price: {money(tx.price)} → <span className="font-semibold">{money(ai.price)}</span>
                  {tx.locked ? " (locked: goes to compliance as a change request)" : ""}
                </li>
              )}
            </ul>
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn
                size="sm"
                onClick={() => {
                  if (decideAiAmendment(tx.id, true)) {
                    toast(tx.locked ? "Sent to compliance as a change request" : "Closing date updated from the amendment");
                    close();
                  } else
                    toast(
                      tx.locked
                        ? "Only the agent or a TC can raise the change on a locked file; the broker decides it in Reviews"
                        : "Couldn't apply: you don't work this file",
                    );
                }}
              >
                Confirm what it read
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => decideAiAmendment(tx.id, false)}>
                Not right, I'll answer
              </Btn>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Nothing changes until you confirm; dashboards update after.</p>
          </div>
        )}
        {stage === "date" && (
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm"
          />
        )}
        <div className="flex justify-end gap-2">
          {stage === "ask" ? (
            <>
              <Btn
                variant="ghost"
                onClick={() => {
                  confirmClosingDate(tx.id, null);
                  close();
                }}
              >
                No, same date
              </Btn>
              <Btn onClick={() => setStage("date")}>Yes, update the date</Btn>
            </>
          ) : (
            <Btn
              disabled={!date}
              onClick={() => {
                confirmClosingDate(
                  tx.id,
                  new Date(`${date}T10:00:00`).toISOString(),
                  "Amendment changed the closing date",
                );
                close();
              }}
            >
              {tx.locked ? "Request the change" : "Save closing date"}
            </Btn>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Uploads an amendment against the matching rule (if the deal has one) and opens the prompt. */
export function uploadAmendment(tx: Transaction, ruleId: string | null) {
  setCondition(tx.id, "closingExtended", true);
  uploadDoc(tx.id, ruleId, "Amendment to Extend Closing Date");
}
