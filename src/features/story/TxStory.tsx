/** Phase 7 (Rules): the required-details banner on a file, and starting a file by hand on /transactions. */
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { MapPin, Plus } from "lucide-react";
import { toast } from "sonner";
import { Btn, Card } from "@/components/kit";
import { createTransaction, setTxAddress } from "@/domain/actions";
import { DETAIL_LABEL, missingDetails } from "@/domain/requirements";
import { useActor, useData } from "@/domain/store";
import { worksDealAs } from "@/domain/permissions";
import type { Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

/** Shown every time the file opens until the property is set (VRS p87 asked for a prompt, not a hidden field). */
/** Run 8: where the file started, when that step is a Lone Wolf product outside this prototype. Display only. */
export function StartedFrom({ tx }: { tx: Transaction }) {
  if (!tx.startedFrom) return null;
  return (
    <p className="mb-3 rounded-lg border border-border bg-secondary px-3 py-2 text-sm" data-testid="started-from">
      <b>Started from:</b> {tx.startedFrom}
    </p>
  );
}

export function RequiredDetailsBanner({ tx, strict }: { tx: Transaction; strict: boolean }) {
  const data = useData();
  const actor = useActor();
  const [addr, setAddr] = useState("");
  const missing = strict ? missingDetails(data, tx) : [];
  if (!missing.length) return null;
  const mine = worksDealAs(actor, tx);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" data-testid="required-details">
      <MapPin className="size-4" />
      <span className="min-w-0 flex-1">
        <b>Set the {missing.map((m) => DETAIL_LABEL[m]).join(", ")}.</b> Your brokerage needs it before this file can be submitted. <TraceTag id="required-details" />
      </span>
      {mine && (
        <span className="flex items-center gap-2">
          <input aria-label="Property address" placeholder="Property address" value={addr} onChange={(e) => setAddr(e.target.value)}
            className="h-8 w-64 rounded-lg border border-amber-300 bg-white px-2" />
          <Btn size="sm" onClick={() => { const r = setTxAddress(tx.id, addr); if (!r.ok) toast.error(r.error); }}>Set</Btn>
        </span>
      )}
    </div>
  );
}

export function StartTransaction() {
  const actor = useActor();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"seller" | "buyer">("seller");
  const [land, setLand] = useState(false);
  const [manufactured, setManufactured] = useState(false);
  const [address, setAddress] = useState("");
  if (actor.role !== "agent") return null;
  const start = () => {
    const r = createTransaction({ side, address, conditions: { ...(land ? { land: true } : {}), ...(manufactured ? { manufactured: true } : {}) } });
    if (!r.ok) { toast.error(r.error); return; }
    setOpen(false);
    void navigate({ to: "/transactions/$txId", params: { txId: r.id! } });
  };
  return (
    <>
      <Btn onClick={() => setOpen((v) => !v)}><Plus className="size-4" /> Start a transaction</Btn>
      {open && (
        <Card className="mt-3 w-full" title={<span className="flex items-center gap-2">Start a transaction <TraceTag id="walk-rules" /></span>}>
          <div className="flex flex-wrap items-end gap-3 text-sm" data-testid="start-transaction">
            <label className="flex flex-col gap-1">Side
              <select value={side} onChange={(e) => setSide(e.target.value as "seller" | "buyer")} className="rounded-lg border border-border bg-surface px-2 py-1.5">
                <option value="seller">Listing</option><option value="buyer">Purchase</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={land} onChange={(e) => setLand(e.target.checked)} /> Land</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={manufactured} onChange={(e) => setManufactured(e.target.checked)} /> Manufactured home</label>
            <label className="flex flex-col gap-1">Property address (can wait)
              <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-64 rounded-lg border border-border bg-surface px-2 py-1.5" />
            </label>
            <Btn onClick={start}>Start</Btn>
          </div>
        </Card>
      )}
    </>
  );
}
