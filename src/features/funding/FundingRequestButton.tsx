import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Btn } from "@/components/kit";
import { requestFunding } from "@/domain/actions";
import { requestFigures } from "@/domain/payoutRequest";
import { useData } from "@/domain/store";
import type { Contribution, Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

/**
 * Payout request (Melissa WS @6:58): the agent lists what they give back (home warranty, closing
 * costs) and adds a note for the payout reviewer. Each contribution becomes a letter to title.
 * Run 9 (B): the price, the commission and the plan are shown read-only, each with where it comes
 * from (the file, the agent's plan). Nothing the file already holds can be entered here; the only
 * inputs are what the file cannot know. tests/domain9b.test.ts scans this file for that.
 */
export function FundingRequestButton({
  tx,
  label = "Request payout",
  variant,
}: {
  tx: Transaction;
  label?: string;
  variant?: "outline";
}) {
  const data = useData();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Contribution[]>([]);
  const [note, setNote] = useState("");
  const set = (i: number, patch: Partial<Contribution>) =>
    setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const bad = rows.some((r) => !r.payee.trim() || !(r.amount > 0) || !r.reason.trim());
  return (
    <>
      <Btn size="sm" {...(variant ? { variant } : {})} onClick={() => setOpen(true)}>
        {label}
      </Btn>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Payout request <TraceTag id="cda-generation" />
            </DialogTitle>
            <DialogDescription>
              This request is made from your file: nothing below is entered again. Add only what
              the file cannot know: anything you're giving back at closing, so title gets a letter
              for it, and a note for the payout reviewer.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid gap-2 rounded-xl border border-border bg-secondary/40 p-3 sm:grid-cols-3" data-readonly-figures>
            {requestFigures(data, tx).map((f) => (
              <div key={f.key}>
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className="text-sm font-semibold tabular-nums">{f.value}</dd>
                <dd className="text-[11px] text-muted-foreground">{f.source}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[11px] text-muted-foreground">
            Read-only here. If a figure is wrong, it is corrected on the file or on your plan, once.
          </p>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_90px_1fr_auto] gap-2">
                <input
                  aria-label="Paid to"
                  placeholder="Paid to (e.g. buyer)"
                  value={r.payee}
                  onChange={(e) => set(i, { payee: e.target.value })}
                  className="h-9 rounded-xl border border-border bg-surface px-2 text-sm"
                />
                <input
                  aria-label="Amount"
                  type="number"
                  min={0}
                  value={r.amount || ""}
                  onChange={(e) => set(i, { amount: Number(e.target.value) })}
                  className="h-9 rounded-xl border border-border bg-surface px-2 text-sm"
                />
                <input
                  aria-label="Reason"
                  placeholder="Reason (home warranty…)"
                  value={r.reason}
                  onChange={(e) => set(i, { reason: e.target.value })}
                  className="h-9 rounded-xl border border-border bg-surface px-2 text-sm"
                />
                <button
                  type="button"
                  aria-label="Remove"
                  onClick={() => setRows((x) => x.filter((_, k) => k !== i))}
                  className="text-muted-foreground hover:text-urgent"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            <Btn
              size="sm"
              variant="ghost"
              onClick={() => setRows((r) => [...r, { payee: "", amount: 0, reason: "" }])}
            >
              <Plus className="size-3" /> Add a contribution
            </Btn>
            <textarea
              aria-label="Note for the payout reviewer"
              placeholder="Note for the payout reviewer (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-16 w-full rounded-xl border border-border bg-surface p-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Btn>
            <Btn
              disabled={bad}
              onClick={() => {
                requestFunding(tx.id, { contributions: rows, agentNote: note });
                setOpen(false);
              }}
            >
              Send request
            </Btn>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
