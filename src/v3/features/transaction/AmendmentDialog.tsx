import { useState } from "react";
import { CalendarClock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Btn } from "@/v3/components/kit";
import { confirmClosingDate, setCondition, uploadDoc } from "@/v3/domain/actions";
import { shortDate } from "@/v3/domain/format";
import type { Transaction } from "@/v3/domain/types";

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
  const close = () => {
    onOpenChange(false);
    setStage("ask");
  };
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
