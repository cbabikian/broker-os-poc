import { useState } from "react";
import { AlertTriangle, Check, CircleSlash, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Btn, Chip } from "@/v1/components/kit";
import { setFundingType, submitForReview } from "@/v1/domain/actions";
import { money, shortDate } from "@/v1/domain/format";
import { canSubmit, type Requirement } from "@/v1/domain/requirements";
import type { AppData, Transaction } from "@/v1/domain/types";
import { cn } from "@/lib/utils";
import { RequirementList } from "./RequirementList";

const STEPS = ["Paperwork", "Parties", "Details"] as const;

/** TurboTax-style submission: Paperwork → Parties → Details, gated by the brokerage's block/warn setting. */
export function SubmissionWizard({
  open,
  onOpenChange,
  tx,
  reqs,
  data,
  strict,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  tx: Transaction;
  reqs: Requirement[];
  data: AppData;
  strict: boolean;
}) {
  const [step, setStep] = useState(0);
  const gate = canSubmit(tx, reqs, data, strict);
  const missing = reqs.filter((r) => r.blocking);
  const needsTitle = tx.type === "sale" && tx.status !== "fell_through";
  const partiesOk = !needsTitle || tx.parties.some((p) => p.role === "Title");
  const detailsOk = Boolean(tx.fundingType) || tx.status === "fell_through";
  const block = data.settings.submitMode === "block";

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) setStep(0);
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Submit for review</DialogTitle>
          <DialogDescription>
            {tx.address} ·{" "}
            {strict
              ? block
                ? "Brokerage requires every item due now before submitting."
                : "Brokerage allows submitting with missing items (flagged)."
              : "Light Transact: no required items."}
          </DialogDescription>
        </DialogHeader>

        <ol className="flex items-center gap-2 text-sm">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              {i > 0 && <span className="h-px w-6 bg-border" />}
              <button
                type="button"
                onClick={() => setStep(i)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1",
                  i === step
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-background/20 text-xs">
                  {i + 1}
                </span>{" "}
                {s}
              </button>
            </li>
          ))}
          {strict && (
            <li className="ml-auto">
              {missing.length > 0 ? (
                <Chip tone="urgent">{missing.length} required now</Chip>
              ) : (
                <Chip tone="ok">All required items in</Chip>
              )}
            </li>
          )}
        </ol>

        <div className="max-h-[55vh] overflow-y-auto pr-1">
          {step === 0 && (
            <>
              <h3 className="mb-2 text-sm font-semibold">Paperwork for compliance</h3>
              <RequirementList tx={tx} reqs={reqs} strict={strict} editable onlyDue />
              {strict && !block && missing.length > 0 && (
                <div className="mt-3 space-y-1">
                  {missing.map((m) => (
                    <p
                      key={m.rule.id}
                      className="rounded-lg bg-urgent-soft px-3 py-1.5 text-xs font-medium text-urgent"
                    >
                      Submitting without {m.rule.title}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
          {step === 1 && (
            <>
              <h3 className="mb-2 text-sm font-semibold">Transaction parties</h3>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {tx.parties.map((p) => (
                  <li key={p.role + p.name} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <Users className="size-4 text-muted-foreground" />
                    <span className="w-28 text-muted-foreground">{p.role}</span>
                    <span className="flex-1 font-medium">{p.name}</span>
                    {p.company && (
                      <span className="text-xs text-muted-foreground">{p.company}</span>
                    )}
                    <Check className="size-4 text-ok" />
                  </li>
                ))}
                {!partiesOk && (
                  <li className="flex items-center gap-2 px-3 py-2.5 text-sm text-urgent">
                    <CircleSlash className="size-4" /> Title company is required for a sale.
                  </li>
                )}
              </ul>
            </>
          )}
          {step === 2 && (
            <>
              <h3 className="mb-2 text-sm font-semibold">Details</h3>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Field label={tx.type === "lease" ? "Monthly rent" : "Sale price"}>
                  {money(tx.price)}
                </Field>
                <Field label="Closing date">{shortDate(tx.closingDate)}</Field>
                <Field label="Funding type (required)">
                  <div className="flex gap-2">
                    {(["table", "standard"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFundingType(tx.id, f)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium",
                          tx.fundingType === f
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border",
                        )}
                      >
                        {f === "table" ? "Table funded" : "Standard funding"}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Commission">{tx.commissionPct}%</Field>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">
                Funding type drives the reviewer's queue and the review email (table-funded files go
                first).
              </p>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-border pt-3">
          {!gate.ok && (
            <span className="flex items-center gap-1.5 text-sm text-urgent">
              <AlertTriangle className="size-4" /> {gate.reason}
            </span>
          )}
          {gate.ok && gate.reason && <span className="text-sm text-warn">{gate.reason}</span>}
          <div className="ml-auto flex gap-2">
            {step > 0 && (
              <Btn variant="ghost" onClick={() => setStep(step - 1)}>
                Back
              </Btn>
            )}
            {step < 2 ? (
              <Btn onClick={() => setStep(step + 1)}>Next</Btn>
            ) : (
              <Btn
                disabled={!gate.ok || !partiesOk || !detailsOk}
                title={!detailsOk ? "Choose a funding type" : gate.reason}
                onClick={() => {
                  submitForReview(tx.id);
                  onOpenChange(false);
                  setStep(0);
                }}
              >
                Submit for review
              </Btn>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium">{children}</dd>
    </div>
  );
}
