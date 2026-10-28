import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Bell, Download, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import type { Actor, CalendarEvent, Org } from "../types";
import { getUnit } from "../orgScope";
import { addNotification, logAudit } from "../store";
import { RSVP_LABELS, rosterCounts, rosterCsv, type RosterRow, type RsvpResult } from "../events/rsvp";
import { downloadFile } from "../events/ics";
import { PersonAvatar } from "./PersonAvatar";

export const STATUS_PILL: Record<RsvpResult, string> = {
  going: "bg-primary/10 text-primary",
  maybe: "bg-warn-soft text-warn",
  declined: "bg-urgent-soft text-urgent",
  waitlisted: "bg-accent text-accent-foreground",
  none: "bg-secondary text-muted-foreground",
};
const officeName = (org: Org, id: string) => getUnit(org, id)?.name.replace(/ Office$/, "") ?? "Brokerage";

export function Roster({ actor, event, rows, occLabel }: { actor: Actor; event: CalendarEvent; rows: RosterRow[]; occLabel: string }) {
  const [status, setStatus] = useState<"all" | RsvpResult>("all");
  const [office, setOffice] = useState("all");
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState(false);
  const counts = rosterCounts(rows);
  const offices = useMemo(() => [...new Set(rows.map((r) => r.person.homeUnitId))], [rows]);
  const filtered = rows.filter((r) =>
    (status === "all" || r.status === status) && (office === "all" || r.person.homeUnitId === office) &&
    (!q.trim() || r.person.name.toLowerCase().includes(q.trim().toLowerCase())));
  const nonResponders = rows.filter((r) => r.status === "none");
  const statuses = (["going", "maybe", "declined", ...(event.capacity || counts.waitlisted ? ["waitlisted"] as const : []), "none"] as const) as readonly RsvpResult[];
  // Waitlist position = order of response time.
  const positions = new Map(rows.filter((r) => r.status === "waitlisted").sort((a, b) => (a.respondedAt ?? "").localeCompare(b.respondedAt ?? "")).map((r, i) => [r.person.id, i + 1]));

  const remind = () => {
    nonResponders.forEach((r) => addNotification({
      recipientId: r.person.id, type: "event_rsvp_reminder", title: `Please RSVP: ${event.title}`,
      body: `${actor.person.name} is asking you to respond for ${occLabel}.`, link: `/calendar/events/${event.id}`,
    }));
    logAudit({ entityType: "event", entityId: event.id, action: "reminder_sent", actorId: actor.person.id, summary: `Reminder sent to ${nonResponders.length} ${nonResponders.length === 1 ? "person" : "people"}` });
    toast.success(`Reminder sent to ${nonResponders.length} ${nonResponders.length === 1 ? "person" : "people"}`);
  };
  const exportCsv = () => {
    downloadFile(`${event.id}-roster.csv`, rosterCsv(filtered, (id) => officeName(actor.org, id)), "text/csv;charset=utf-8");
    toast.success(`Exported ${filtered.length} ${filtered.length === 1 ? "row" : "rows"}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5 text-xs">
        {event.capacity ? <span className="cat-pill border border-border bg-card text-foreground">{counts.going} of {event.capacity} spots filled</span> : null}
        {statuses.map((s) => (
          <span key={s} className={cn("cat-pill", STATUS_PILL[s])}>{counts[s]} {RSVP_LABELS[s].toLowerCase()}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[140px] flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names" className="h-8 pl-8 text-sm" aria-label="Search roster by name" />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="h-8 w-[130px] text-sm" aria-label="Filter by RSVP"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All responses</SelectItem>
            {statuses.map((s) => <SelectItem key={s} value={s}>{RSVP_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={office} onValueChange={setOffice}>
          <SelectTrigger className="h-8 w-[140px] text-sm" aria-label="Filter by office"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All offices</SelectItem>
            {offices.map((o) => <SelectItem key={o} value={o}>{officeName(actor.org, o)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setConfirm(true)} disabled={!nonResponders.length}>
          <Bell className="size-3.5" /> Remind non-responders
        </Button>
        <Button size="sm" variant="outline" onClick={exportCsv}><Download className="size-3.5" /> Export CSV</Button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Name</TableHead><TableHead>Office</TableHead><TableHead>RSVP</TableHead><TableHead>Note</TableHead><TableHead>Responded</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <TableRow><TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">No one matches these filters.</TableCell></TableRow>}
            {filtered.map((r) => (
              <TableRow key={r.person.id}>
                <TableCell><span className="flex items-center gap-2 whitespace-nowrap"><PersonAvatar person={r.person} className="size-6" />{r.person.name}</span></TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{officeName(actor.org, r.person.homeUnitId)}</TableCell>
                <TableCell><span className={cn("cat-pill whitespace-nowrap", STATUS_PILL[r.status])}>{RSVP_LABELS[r.status]}{positions.has(r.person.id) ? ` #${positions.get(r.person.id)}` : ""}</span></TableCell>
                <TableCell className="max-w-[160px] truncate text-muted-foreground">{r.note ?? ""}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{r.respondedAt ? format(parseISO(r.respondedAt), "MMM d, h:mm a") : ""}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remind {nonResponders.length} {nonResponders.length === 1 ? "person" : "people"}?</AlertDialogTitle>
            <AlertDialogDescription>Everyone who hasn't responded will get this notification:</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="rounded-lg border border-border bg-secondary/50 p-3 text-sm">
            <p className="font-semibold text-foreground">Please RSVP: {event.title}</p>
            <p className="text-muted-foreground">{actor.person.name} is asking you to respond for {occLabel}.</p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remind}>Send reminder</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
