import { useState } from "react";
import { FileText, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Actor, Person } from "../types";
import { fmtDate, getTransaction, searchTransactions } from "./transactions";

/** Optional single related transaction for a new task; removable until sent. */
export function TransactionPicker({ actor, people, value, onChange }: { actor: Actor; people: Person[]; value: string | null; onChange: (id: string | null) => void }) {
  const [query, setQuery] = useState(""), [open, setOpen] = useState(false);
  const selected = getTransaction(value), results = searchTransactions(query, actor, people);
  const agent = (id: string) => people.find(p => p.id === id)?.name ?? "Unknown agent";
  return <section className="space-y-2" aria-labelledby="transaction-label">
    <Label id="transaction-label" htmlFor="task-transaction">Related transaction <span className="font-normal text-muted-foreground">(optional)</span></Label>
    {selected ? <div className="flex flex-wrap items-start gap-3 rounded-md border border-border bg-muted/30 p-3" aria-label="Transaction preview">
      <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 basis-40 flex-1 break-words text-sm"><p className="font-medium">{selected.address}, {selected.city}</p><p className="text-xs text-muted-foreground">{selected.type} · {selected.clientSide} side · Client {selected.clientName} · Agent {agent(selected.agentId)}</p><p className="text-xs text-muted-foreground">Closing {fmtDate(selected.closingDate)}{selected.nextDeadline ? ` · ${selected.nextDeadline.label} ${fmtDate(selected.nextDeadline.date)}` : ""}</p></div>
      <Badge variant="outline">{selected.status}</Badge>
      <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Remove related transaction" onClick={() => onChange(null)}><X className="size-3.5" /></Button>
    </div> : <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
      <Input id="task-transaction" role="combobox" aria-expanded={open} aria-controls="task-transaction-results" autoComplete="off" placeholder="Search by address, client or status" className="pl-9" value={query} onFocus={() => setOpen(true)} onChange={e => { setQuery(e.target.value); setOpen(true); }} onKeyDown={e => { if (e.key === "Escape") setOpen(false); if (e.key === "ArrowDown") { e.preventDefault(); document.querySelector<HTMLButtonElement>("#task-transaction-results [role=option]")?.focus(); } }} />
      {open && <div id="task-transaction-results" role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-md">
        <div className="flex items-center justify-between px-2 py-1 text-xs text-muted-foreground"><span>Transactions you can attach</span><Button type="button" variant="ghost" size="icon" className="size-6" aria-label="Close transactions" onClick={() => setOpen(false)}><X className="size-3" /></Button></div>
        {results.matches.map(t => <Button variant="ghost" type="button" role="option" aria-selected={false} key={t.id} className="h-auto w-full flex-wrap justify-start gap-2 rounded-sm px-2 py-2 text-left text-sm whitespace-normal" onKeyDown={e => { if (e.key === "Escape") { setOpen(false); document.getElementById("task-transaction")?.focus(); } if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const el = e.key === "ArrowDown" ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling; if (el instanceof HTMLButtonElement) el.focus(); } }} onClick={() => { onChange(t.id); setOpen(false); setQuery(""); }}><FileText className="size-4 shrink-0 text-primary" /><span className="min-w-0 flex-1"><span className="block font-medium">{t.address}</span><span className="block text-xs text-muted-foreground">{t.clientName} · {agent(t.agentId)}</span></span><Badge variant="outline">{t.status}</Badge></Button>)}
        {!results.matches.length && <p className="px-2 py-2 text-sm text-muted-foreground">No transactions you can attach match.</p>}
        {results.denied.map(d => <p key={d.id} className="px-2 py-1.5 text-xs text-muted-foreground"><span className="font-medium text-foreground">{d.address}</span> isn't available: {d.reason}</p>)}
      </div>}
    </div>}
  </section>;
}
