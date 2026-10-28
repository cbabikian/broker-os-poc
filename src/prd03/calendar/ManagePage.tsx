import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { AlertTriangle, ArrowDown, ArrowUp, Bell, CalendarClock, Copy, Lock, MoreHorizontal, Plus, Repeat, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { cn } from "@/lib/utils";
import { useActingActor, useViewingContext } from "../HomeStateProvider";
import { commitEvents, deleteEvent, usePrd03Data } from "../store";
import { today } from "../dates";
import { getUnit } from "../orgScope";
import { ownershipLockNote, type PermissionResult } from "../permissions";
import type { Actor, CalendarEvent, Occurrence, Prd03Data } from "../types";
import { CALENDAR_SOURCES, sourceFor } from "../events/categories";
import { effectiveEvent } from "../events/recurrence";
import { type VisibleOccurrence } from "../events/visibility";
import { mayManageAttendance } from "../events/rsvp";
import { cancelNotifications, seriesAudit } from "../events/series";
import {
  MANAGE_TABS, recurringInBulk, attentionItems, averageRsvpRate, bulkCancelEligibility, bulkRemindTargets, canDeleteDraft, canDuplicate,
  canManageEvents, cancelEligibility, isActionable, nextOccurrence, rescheduleEligibility,
  rsvpStat, tabOf, type AttentionItem, type ManageTab,
} from "../events/manage";
import { audienceText, EventDrawer } from "./EventDrawer";
import { AuditTimeline } from "./AuditTimeline";
import { CancelDialog, RescheduleDialog } from "./SeriesActions";
import { PermissionDenied } from "./Panels";
import { ContextLine } from "./ContextLine";
import { managedInContext } from "./schedule";
import { serializeFrom } from "./search";

export interface ManageSearch {
  tab?: ManageTab | undefined; q?: string | undefined; cat?: string | undefined; owner?: string | undefined;
  from?: string | undefined; to?: string | undefined; status?: string | undefined; sort?: string | undefined; dir?: "desc" | undefined; n?: number | undefined;
}
const PAGE = 15;
const TAB_LABEL: Record<ManageTab, string> = { upcoming: "Upcoming", drafts: "Drafts", past: "Past", cancelled: "Cancelled" };
const TAB_EMPTY: Record<ManageTab, string> = {
  upcoming: "No upcoming events. Create one to get it on the calendar.",
  drafts: "No drafts. Create one to prepare an event before publishing.",
  past: "No past events yet.",
  cancelled: "No cancelled events.",
};
const STATUS_PILL = { published: "bg-primary/10 text-primary", draft: "bg-warn-soft text-warn", cancelled: "bg-urgent-soft text-urgent" } as const;
const STATUS_LABEL = { published: "Scheduled", draft: "Draft", cancelled: "Cancelled" } as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

interface Row { event: CalendarEvent; occ: Occurrence; actionable: boolean; stat: ReturnType<typeof rsvpStat> | null; owner: string; host: string }
type Dialog =
  | { kind: "remind"; targets: ReturnType<typeof bulkRemindTargets> }
  | { kind: "bulk-cancel"; events: CalendarEvent[] }
  | { kind: "delete"; event: CalendarEvent }
  | { kind: "cancel" | "reschedule"; event: CalendarEvent; occ: Occurrence };

export function ManagePage({ search, update }: { search: ManageSearch; update: (patch: Partial<ManageSearch>) => void }) {
  const actor = useActingActor();
  const data = usePrd03Data();
  if (!canManageEvents(actor)) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <PermissionDenied body="Managing events is for office and brokerage admins." action={<Button asChild variant="outline" size="sm"><Link to="/calendar/events">Back to Events & Training</Link></Button>} />
      </div>
    );
  }
  return <ManageInner actor={actor} data={data} search={search} update={update} />;
}

function ManageInner({ actor, data, search, update }: { actor: Actor; data: Prd03Data; search: ManageSearch; update: (patch: Partial<ManageSearch>) => void }) {
  const navigate = useNavigate();
  const now = today();
  const tab: ManageTab = search.tab ?? "upcoming";
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drawer, setDrawer] = useState<{ item: VisibleOccurrence; tab?: "roster" } | null>(null);
  const [activity, setActivity] = useState<CalendarEvent | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [contextId] = useViewingContext();
  const from = serializeFrom(search, "/calendar/manage");
  const unitName = (id: string) => getUnit(actor.org, id)?.name.replace(/ Office$/, "") ?? id;

  const all = useMemo(() => managedInContext(actor, data.events, contextId), [actor, data.events, contextId]);
  const rows: Row[] = useMemo(() => all.map((e) => {
    const occ = nextOccurrence(e, now) ?? { eventId: e.id, occurrenceDate: e.startAt.slice(0, 10), startAt: e.startAt, endAt: e.endAt };
    return {
      event: e, occ, actionable: isActionable(actor, e),
      stat: e.rsvpRequired && e.status !== "draft" ? rsvpStat(data, e, occ) : null,
      owner: unitName(e.ownerUnitId), host: data.people.find((p) => p.id === e.hostPersonId)?.name ?? "",
    };
  }), [all, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const ownerOptions = [...new Set(all.map((e) => e.ownerUnitId))];
  const q = (search.q ?? "").trim().toLowerCase();
  const filtered = rows.filter((r) => {
    const e = r.event;
    if (q && !`${e.title} ${r.host}`.toLowerCase().includes(q)) return false;
    if (search.cat && e.category !== search.cat) return false;
    if (search.owner && e.ownerUnitId !== search.owner) return false;
    if (search.status && e.status !== search.status) return false;
    const day = r.occ.startAt.slice(0, 10) && format(parseISO(r.occ.startAt), "yyyy-MM-dd");
    if (search.from && day < search.from) return false;
    if (search.to && day > search.to) return false;
    return true;
  });
  const tabCounts = Object.fromEntries(MANAGE_TABS.map((t) => [t, filtered.filter((r) => tabOf(r.event, now) === t).length])) as Record<ManageTab, number>;
  const sortKey = search.sort ?? "date";
  const dir = search.dir === "desc" ? -1 : 1;
  const sortVal = (r: Row): string | number => sortKey === "title" ? r.event.title.toLowerCase() : sortKey === "owner" ? r.owner : sortKey === "status" ? r.event.status
    : sortKey === "rsvp" ? (r.stat && r.stat.invited ? r.stat.going / r.stat.invited : -1) : r.occ.startAt;
  const inTab = filtered.filter((r) => tabOf(r.event, now) === tab)
    .sort((a, b) => { const x = sortVal(a), y = sortVal(b); return (x < y ? -1 : x > y ? 1 : 0) * dir * (sortKey === "date" && tab === "past" ? -1 : 1); });
  const limit = search.n ?? PAGE;
  const shown = inTab.slice(0, limit);
  const filtersActive = !!(search.q || search.cat || search.owner || search.status || search.from || search.to);
  const clearFilters = () => update({ q: undefined, cat: undefined, owner: undefined, status: undefined, from: undefined, to: undefined, n: undefined });

  // Summary cards count only events this user may act on.
  const mine = rows.filter((r) => r.actionable);
  const scopedData = { ...data, events: all };
  const attention = attentionItems(scopedData, actor, now);
  const avg = averageRsvpRate(scopedData, actor, now);
  const selectedRows = rows.filter((r) => selected.has(r.event.id));
  const selEvents = selectedRows.map((r) => r.event);
  const bulkCancel = bulkCancelEligibility(actor, selEvents, now);
  const remindTargets = bulkRemindTargets(data, actor, selEvents, now);
  const remindCount = remindTargets.reduce((n, t) => n + t.personIds.length, 0);
  const dupOk: PermissionResult = !selEvents[0] || selEvents.length !== 1 ? { allowed: false, reason: "Select exactly one event to duplicate." } : canDuplicate(actor, selEvents[0]);

  const openDrawer = (r: { event: CalendarEvent; occ: Occurrence }, t?: "roster") => setDrawer({ item: { event: effectiveEvent(r.event, r.occ), occ: r.occ }, ...(t ? { tab: t } : {}) });
  const duplicate = (e: CalendarEvent) => navigate({ to: "/calendar/events/new", search: { duplicate: e.id, from } });
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allShownSelected = shown.length > 0 && shown.every((r) => selected.has(r.event.id));

  const sendReminders = (targets: ReturnType<typeof bulkRemindTargets>) => {
    const notes = targets.flatMap((t) => t.personIds.map((id) => ({
      recipientId: id, type: "event_rsvp_reminder", title: `Please RSVP: ${t.event.title}`,
      body: `${actor.person.name} is asking you to respond for ${format(parseISO(t.occ.startAt), "EEE, MMM d")}.`, link: `/calendar/events/${t.event.id}`,
    })));
    const audits = targets.map((t) => ({ entityType: "event", entityId: t.event.id, action: "reminder_sent", actorId: actor.person.id, summary: `Reminder sent to ${plural(t.personIds.length, "person", "people")}` }));
    commitEvents([], audits, notes);
    toast.success(`Reminder sent to ${plural(notes.length, "person", "people")}`);
  };
  const doBulkCancel = (events: CalendarEvent[], reason: string) => {
    const upserts: CalendarEvent[] = [], audits: ReturnType<typeof seriesAudit>[] = [], notes: ReturnType<typeof cancelNotifications> = [];
    for (const e of events) {
      const occ = nextOccurrence(e, now);
      if (!occ) continue;
      upserts.push({ ...e, status: "cancelled", cancelReason: reason.trim(), updatedAt: new Date().toISOString() });
      audits.push(seriesAudit("cancelled", e, actor.person.id, `${e.recurrence ? "all dates in the series" : "the event"}. Reason: ${reason.trim()}`));
      notes.push(...cancelNotifications(data, e, occ, "all", reason));
    }
    commitEvents(upserts, audits, notes);
    setSelected(new Set());
    toast.success(`${plural(events.length, "event")} cancelled`, { description: `${plural(notes.length, "person was", "people were")} notified.` });
  };

  const attAction = (a: AttentionItem) => {
    if (a.kind === "rsvp") return <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "remind", targets: bulkRemindTargets(data, actor, [a.event], now) })}><Bell className="size-3.5" /> Remind non-responders</Button>;
    if (a.kind === "draft") return <Button asChild size="sm" variant="outline"><Link to="/calendar/events/$eventId/edit" params={{ eventId: a.event.id }} search={{ from }}>Review and publish</Link></Button>;
    return <Button size="sm" variant="outline" onClick={() => openDrawer({ event: a.event, occ: a.occ })}>Open event</Button>;
  };

  const sortHead = (key: string, label: string, className?: string) => (
    <TableHead className={className}>
      <button type="button" className="inline-flex items-center gap-1 font-medium hover:text-foreground" onClick={() => update({ sort: key === "date" ? undefined : key, dir: sortKey === key && dir === 1 ? "desc" : undefined })} aria-label={`Sort by ${label}`}>
        {label}{sortKey === key && (dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </TableHead>
  );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem><BreadcrumbLink asChild><Link to="/calendar/events">Events & Training</Link></BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem><BreadcrumbPage>Manage events</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground">Manage events</h1>
            <Button asChild size="sm"><Link to="/calendar/events/new" search={{ from }}><Plus className="size-4" /> New event</Link></Button>
          </div>

        </div>

        <ContextLine />
        <p className="-mb-2 text-xs font-medium text-muted-foreground">Events you manage</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Events you manage">
          <Stat label="Upcoming events" value={mine.filter((r) => tabOf(r.event, now) === "upcoming").length} />
          <Stat label="Average RSVP rate" value={avg === null ? "—" : `${Math.round(avg * 100)}%`} hint="RSVP events in the next 30 days" />
          <Stat label="Needs attention" value={attention.length} tone={attention.length ? "warn" : undefined} />
          <Stat label="Drafts" value={mine.filter((r) => r.event.status === "draft").length} />
        </div>

        <section className="rounded-xl border border-border bg-card p-4" aria-label="Needs attention">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground"><AlertTriangle className="size-4 text-warn" /> Needs attention</h2>
          {attention.length === 0 ? <p className="text-sm text-muted-foreground">Nothing needs attention right now.</p> : (
            <ul className="divide-y divide-border">
              {attention.slice(0, 5).map((a) => (
                <li key={`${a.kind}:${a.event.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{a.event.title}</p>
                    <p className="text-xs text-muted-foreground">{a.why}</p>
                  </div>
                  {attAction(a)}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="rounded-xl border border-border bg-card">
          <div className="space-y-3 border-b border-border p-3">
            <Tabs value={tab} onValueChange={(v) => { update({ tab: v === "upcoming" ? undefined : (v as ManageTab), n: undefined }); setSelected(new Set()); }}>
              <TabsList>{MANAGE_TABS.map((t) => <TabsTrigger key={t} value={t}>{TAB_LABEL[t]} <span className="ml-1 text-xs text-muted-foreground">{tabCounts[t]}</span></TabsTrigger>)}</TabsList>
            </Tabs>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={search.q ?? ""} onChange={(e) => update({ q: e.target.value || undefined, n: undefined })} placeholder="Search title or host" className="h-8 pl-8 text-sm" aria-label="Search title or host" />
              </div>
              <FilterSelect label="Category" value={search.cat} onChange={(v) => update({ cat: v, n: undefined })} options={CALENDAR_SOURCES.filter((c) => c.id !== "personal").map((c) => [c.id, c.label])} all="All categories" />
              <FilterSelect label="Owner" value={search.owner} onChange={(v) => update({ owner: v, n: undefined })} options={ownerOptions.map((id) => [id, unitName(id)])} all="All owners" />
              <FilterSelect label="Status" value={search.status} onChange={(v) => update({ status: v, n: undefined })} options={[["published", "Scheduled"], ["draft", "Draft"], ["cancelled", "Cancelled"]]} all="Any status" />
              <Input type="date" value={search.from ?? ""} onChange={(e) => update({ from: e.target.value || undefined, n: undefined })} className="h-8 w-[140px] text-sm" aria-label="From date" />
              <span className="text-xs text-muted-foreground">to</span>
              <Input type="date" value={search.to ?? ""} onChange={(e) => update({ to: e.target.value || undefined, n: undefined })} className="h-8 w-[140px] text-sm" aria-label="To date" />
              {filtersActive && <Button size="sm" variant="ghost" onClick={clearFilters}><X className="size-3.5" /> Clear</Button>}
            </div>
          </div>

          {selected.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border bg-secondary/50 px-3 py-2 text-sm">
              <span className="font-medium text-foreground">{selected.size} selected</span>
              <Gate r={remindCount ? { allowed: true, reason: "" } : { allowed: false, reason: "No one to remind: none of the selected events you manage need RSVPs from non-responders." }}>
                <Button size="sm" variant="outline" disabled={!remindCount} onClick={() => setDialog({ kind: "remind", targets: remindTargets })}><Bell className="size-3.5" /> Remind non-responders</Button>
              </Gate>
              <Gate r={dupOk}><Button size="sm" variant="outline" disabled={!dupOk.allowed} onClick={() => { const e = selEvents[0]; if (e) duplicate(e); }}><Copy className="size-3.5" /> Duplicate</Button></Gate>
              <Gate r={bulkCancel}><Button size="sm" variant="outline" className="text-urgent hover:text-urgent" disabled={!bulkCancel.allowed} onClick={() => setDialog({ kind: "bulk-cancel", events: selEvents })}>Cancel selected</Button></Gate>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear selection</Button>
            </div>
          )}

          {inTab.length === 0 ? (
            <div className="px-6 py-12 text-center">
              {filtersActive ? (
                <><p className="text-sm font-medium text-foreground">No events match your filters</p><Button className="mt-3" size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button></>
              ) : (
                <><p className="text-sm text-muted-foreground">{TAB_EMPTY[tab]}</p>{(tab === "drafts" || tab === "upcoming") && <Button asChild className="mt-3" size="sm" variant="outline"><Link to="/calendar/events/new" search={{ from }}><Plus className="size-3.5" /> New event</Link></Button>}</>
              )}
            </div>
          ) : (
            <>
              <div className="@container">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8"><Checkbox aria-label="Select all shown" checked={allShownSelected} onCheckedChange={(c) => setSelected(c ? new Set([...selected, ...shown.map((r) => r.event.id)]) : new Set([...selected].filter((id) => !shown.some((r) => r.event.id === id))))} /></TableHead>
                    {sortHead("title", "Title")}
                    <TableHead>Category</TableHead>
                    {sortHead("date", tab === "past" ? "Last date" : "Next date")}
                    {sortHead("owner", "Owner", "hidden @4xl:table-cell")}
                    <TableHead className="hidden @5xl:table-cell">Audience</TableHead>
                    {sortHead("rsvp", "RSVP")}
                    {sortHead("status", "Status")}
                    <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((r) => {
                    const e = r.event, src = sourceFor(e.category);
                    return (
                      <TableRow key={e.id} className="cursor-pointer text-sm" onClick={() => openDrawer(r)} data-state={selected.has(e.id) ? "selected" : undefined}>
                        <TableCell onClick={(x) => x.stopPropagation()}><Checkbox aria-label={`Select ${e.title}`} checked={selected.has(e.id)} onCheckedChange={() => toggle(e.id)} /></TableCell>
                        <TableCell className="max-w-[260px]">
                          <div className="flex items-center gap-1.5">
                            {!r.actionable && (
                              <Tooltip><TooltipTrigger asChild><Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Read-only" /></TooltipTrigger><TooltipContent className="max-w-xs">{ownershipLockNote(actor, e)}</TooltipContent></Tooltip>
                            )}
                            <span className="truncate font-medium text-foreground">{e.title}</span>
                            {e.recurrence && <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-label="Repeats" />}
                          </div>
                          {r.host && <p className="truncate text-xs text-muted-foreground">{r.host}</p>}
                          <p className="truncate text-xs text-muted-foreground @5xl:hidden"><span className="@4xl:hidden">{r.owner} · </span>{audienceText(actor, e)}</p>
                        </TableCell>
                        <TableCell><span className={cn("cat-pill whitespace-nowrap", src.pill)}>{src.label}</span></TableCell>
                        <TableCell className="whitespace-nowrap">{format(parseISO(r.occ.startAt), "EEE, MMM d · h:mm a")}</TableCell>
                        <TableCell className="hidden whitespace-nowrap @4xl:table-cell">{r.owner}</TableCell>
                        <TableCell className="hidden max-w-[200px] truncate text-muted-foreground @5xl:table-cell">{audienceText(actor, e)}</TableCell>
                        <TableCell>
                          {r.stat ? (
                            <div className="w-24" aria-label={`${r.stat.going} going of ${r.stat.invited} invited`}>
                              <div className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${r.stat.invited ? (r.stat.going / r.stat.invited) * 100 : 0}%` }} /></div>
                              <p className="mt-0.5 text-xs text-muted-foreground">{r.stat.going} / {r.stat.invited}</p>
                            </div>
                          ) : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell><span className={cn("cat-pill", STATUS_PILL[e.status])}>{STATUS_LABEL[e.status]}</span></TableCell>
                        <TableCell onClick={(x) => x.stopPropagation()}>
                          <RowMenu actor={actor} row={r} now={now}
                            onView={() => openDrawer(r)} onRoster={() => openDrawer(r, "roster")} onActivity={() => setActivity(e)}
                            onEdit={() => navigate({ to: "/calendar/events/$eventId/edit", params: { eventId: e.id }, search: e.recurrence ? { date: r.occ.occurrenceDate, from } : { from } })}
                            onDuplicate={() => duplicate(e)}
                            onReschedule={() => setDialog({ kind: "reschedule", event: e, occ: r.occ })}
                            onCancel={() => setDialog({ kind: "cancel", event: e, occ: r.occ })}
                            onDelete={() => setDialog({ kind: "delete", event: e })} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
              <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs text-muted-foreground">
                <span>Showing {shown.length} of {inTab.length}</span>
                {inTab.length > shown.length && <Button size="sm" variant="outline" onClick={() => update({ n: limit + PAGE })}>Load more</Button>}
              </div>
            </>
          )}
        </div>
      </div>

      <EventDrawer item={drawer?.item ?? null} initialTab={drawer?.tab} onClose={() => setDrawer(null)} from={from} />

      <Sheet open={!!activity} onOpenChange={(o) => !o && setActivity(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>Activity</SheetTitle><SheetDescription>{activity?.title}</SheetDescription></SheetHeader>
          {activity && <div className="mt-4"><AuditTimeline entries={data.auditLog.filter((a) => a.entityType === "event" && a.entityId === activity.id)} people={data.people} /></div>}
        </SheetContent>
      </Sheet>

      {dialog?.kind === "remind" && (
        <Confirm title="Remind non-responders?" confirm="Send reminders" onClose={() => setDialog(null)} onConfirm={() => sendReminders(dialog.targets)}
          body={`${plural(dialog.targets.reduce((n, t) => n + t.personIds.length, 0), "person", "people")} who haven't responded to ${dialog.targets.length === 1 ? `"${dialog.targets[0]!.event.title}"` : plural(dialog.targets.length, "event")} will get a reminder.`} />
      )}
      {dialog?.kind === "delete" && (
        <Confirm title={`Delete draft "${dialog.event.title}"?`} confirm="Delete draft" destructive onClose={() => setDialog(null)} body="The draft is removed for good. No one was invited, so no one is notified."
          onConfirm={() => { deleteEvent(dialog.event.id, { entityType: "event", entityId: dialog.event.id, action: "deleted", actorId: actor.person.id, summary: `Deleted draft "${dialog.event.title}"` }); toast.success("Draft deleted"); }} />
      )}
      {dialog?.kind === "bulk-cancel" && <BulkCancel events={dialog.events} onClose={() => setDialog(null)} onConfirm={(reason) => doBulkCancel(dialog.events, reason)} />}
      {dialog?.kind === "cancel" && <CancelDialog actor={actor} master={dialog.event} event={effectiveEvent(dialog.event, dialog.occ)} occ={dialog.occ} onClose={() => setDialog(null)} />}
      {dialog?.kind === "reschedule" && <RescheduleDialog actor={actor} master={dialog.event} event={effectiveEvent(dialog.event, dialog.occ)} occ={dialog.occ} onClose={() => setDialog(null)} />}
    </TooltipProvider>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "warn" | undefined }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-2xl font-bold text-foreground", tone === "warn" && "text-warn")}>{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, all }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void; options: [string, string][]; all: string }) {
  return (
    <Select value={value ?? "all"} onValueChange={(v) => onChange(v === "all" ? undefined : v)}>
      <SelectTrigger className="h-8 w-[150px] text-sm" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {options.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Wraps a control so a blocked action shows its permission reason on hover. */
function Gate({ r, children }: { r: PermissionResult; children: ReactNode }) {
  if (r.allowed) return <>{children}</>;
  return <Tooltip><TooltipTrigger asChild><span tabIndex={0}>{children}</span></TooltipTrigger><TooltipContent className="max-w-xs">{r.reason}</TooltipContent></Tooltip>;
}

function RowMenu({ actor, row, now, ...h }: {
  actor: Actor; row: Row; now: Date; onView: () => void; onEdit: () => void; onDuplicate: () => void; onReschedule: () => void;
  onCancel: () => void; onRoster: () => void; onActivity: () => void; onDelete: () => void;
}) {
  const e = row.event;
  const resched = rescheduleEligibility(actor, e, now);
  const items: [string, () => void, PermissionResult, ReactNode?][] = [
    ["View", h.onView, { allowed: true, reason: "" }],
    ["Edit", h.onEdit, resched],
    ["Duplicate", h.onDuplicate, canDuplicate(actor, e), <Copy key="i" className="size-3.5" />],
    ["Reschedule", h.onReschedule, e.status === "draft" ? { allowed: false, reason: "Edit the draft to change its date." } : resched, <CalendarClock key="i" className="size-3.5" />],
    ["Cancel", h.onCancel, cancelEligibility(actor, e, now)],
    ["Roster", h.onRoster, e.status === "draft" ? { allowed: false, reason: "Drafts have no roster until they're published." } : mayManageAttendance(actor, e) ? { allowed: true, reason: "" } : { allowed: false, reason: ownershipLockNote(actor, e) }],
    ["Activity", h.onActivity, { allowed: true, reason: "" }],
    ["Delete draft", h.onDelete, canDeleteDraft(actor, e)],
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-7" aria-label={`Actions for ${e.title}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {items.map(([label, fn, r, icon], i) => (
          <div key={label}>
            {(i === 4 || i === 7) && <DropdownMenuSeparator />}
            {r.allowed ? (
              <DropdownMenuItem onSelect={fn} className={cn(label.startsWith("Cancel") || label.startsWith("Delete") ? "text-urgent" : undefined)}>{icon}{label}</DropdownMenuItem>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild><div><DropdownMenuItem disabled>{icon}{label}</DropdownMenuItem></div></TooltipTrigger>
                <TooltipContent side="left" className="max-w-xs">{r.reason}</TooltipContent>
              </Tooltip>
            )}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Confirm({ title, body, confirm, destructive, onConfirm, onClose }: { title: string; body: string; confirm: string; destructive?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <AlertDialog open onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{body}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Close</AlertDialogCancel>
          <AlertDialogAction className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined} onClick={() => { onConfirm(); onClose(); }}>{confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function BulkCancel({ events, onConfirm, onClose }: { events: CalendarEvent[]; onConfirm: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState(false);
  return (
    <AlertDialog open onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel {plural(events.length, "event")}?</AlertDialogTitle>
          <AlertDialogDescription>Invited people are notified with this reason.</AlertDialogDescription>
        </AlertDialogHeader>
        {recurringInBulk(events).length > 0 && (
          <div className="rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-foreground">
            <p className="font-semibold">All dates will be cancelled for these repeating events:</p>
            <ul className="mt-1 list-disc pl-4">{recurringInBulk(events).map((e) => <li key={e.id}>{e.title}</li>)}</ul>
            <p className="mt-1 text-muted-foreground">To cancel only some dates, cancel the event on its own.</p>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="bulk-reason">Reason (shown to attendees)</Label>
          <Textarea id="bulk-reason" rows={2} value={reason} onChange={(x) => { setReason(x.target.value.slice(0, 200)); setErr(false); }} />
          {err && <p className="text-xs font-medium text-urgent">Add a reason. Attendees will see it.</p>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep events</AlertDialogCancel>
          <Button variant="destructive" onClick={() => { if (!reason.trim()) { setErr(true); return; } onConfirm(reason); onClose(); }}>Cancel selected</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
