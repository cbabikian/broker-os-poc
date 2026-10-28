import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, FileText, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePrd03Data } from "../store";
import { getUnit } from "../orgScope";
import type { Task } from "./types";
import { fmtDate, getTransaction, statusChangedNote, type TransactionStatus } from "./transactions";

const tone: Record<TransactionStatus, string> = { Active: "border-info/30 bg-info-soft text-info", "Under Contract": "border-warn/30 bg-warn-soft text-warn", Pending: "border-warn/30 bg-warn-soft text-warn", Closing: "border-primary/30 bg-accent text-primary", Closed: "border-ok/30 bg-ok-soft text-ok" };
/** Safe in-app return path (path + query) for Transact's back link. */
export const safeReturn = (value: string | undefined) => value && value.startsWith("/") && !value.startsWith("//") ? value : undefined;

/** Read-only context for participants of a transaction task; review itself stays in Transact. */
export function TransactionCard({ task }: { task: Task }) {
  const directory = usePrd03Data(), href = useRouterState({ select: s => s.location.href });
  const record = task.relatedRecord, t = getTransaction(record?.id);
  if (!record) return null;
  const review = <Button asChild size="sm"><Link to="/tasks/transact" search={{ record: record.id, returnTo: href }}>Review in Transact<ArrowUpRight className="size-3.5" /></Link></Button>;
  if (!t) return <section aria-label="Related transaction" className="space-y-3 rounded-lg border border-border p-4"><h3 className="font-semibold">{record.label}</h3><p className="text-xs text-muted-foreground">{record.summary}</p>{review}</section>;
  const agent = directory.people.find(p => p.id === t.agentId)?.name ?? "Unknown agent", office = getUnit(directory.org, t.officeId)?.name ?? t.officeId, note = statusChangedNote(task);
  const field = (label: string, value: string) => <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words text-sm font-medium">{value}</dd></div>;
  return <section aria-label="Related transaction" className="space-y-3 rounded-lg border border-border bg-card p-4">
    <div className="flex flex-wrap items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-primary"><FileText className="size-4" /></span><div className="min-w-0 flex-1"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Related transaction</p><h3 className="font-semibold leading-tight">{t.address}</h3><p className="text-xs text-muted-foreground">{t.city} · {t.type} · {t.clientSide} side</p></div><Badge variant="outline" className={tone[t.status]}>{t.status}</Badge></div>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">{field("Contract", fmtDate(t.contractDate))}{field("Closing", fmtDate(t.closingDate))}{field(t.nextDeadline?.label ?? "Next deadline", t.nextDeadline ? fmtDate(t.nextDeadline.date) : "None")}{field("Client", t.clientName)}{field("Agent", agent)}{field("Office", office)}</dl>
    {note && <p className="flex items-center gap-1.5 text-xs text-warn"><Info className="size-3.5 shrink-0" />{note}</p>}
    {review}
  </section>;
}
