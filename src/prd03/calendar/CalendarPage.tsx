import { useTasksData } from "../tasks/store";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek,
} from "date-fns";
import { Check, Plus, Settings2, ChevronLeft, ChevronRight, Filter, Repeat, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useActingActor, useViewingContext } from "../HomeStateProvider";
import { useActiveActor, usePrd03Data } from "../store";
import { DEMO_TODAY } from "../dates";
import type { EventCategory } from "../types";
import { CALENDAR_SOURCES, CATEGORY_IDS, sourceFor } from "../events/categories";
import { locationText, type EventFilters } from "../events/visibility";
import { calendarSources, defaultCalendarSources, myCalendarItems, type CalendarItem as VisibleOccurrence } from "./projection";
import { EventDrawer } from "./EventDrawer";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { canCreateShared } from "../events/eventForm";
import { canManageEvents } from "../events/manage";
import { mayRsvp, resolveRsvp, rsvpLock } from "../events/rsvp";
import { recentlyRescheduled } from "../events/series";

export const VIEWS = ["month", "week", "day", "agenda"] as const;
type View = (typeof VIEWS)[number];
export interface CalSearch {
  view?: View | undefined; date?: string | undefined; cals?: string | undefined;
  cancelled?: boolean | undefined; q?: string | undefined; sources?: string | undefined;
  source?: string | undefined; status?: "upcoming" | "past" | "cancelled" | "drafts" | undefined;
  rsvp?: "needs_response" | "going" | "maybe" | "declined" | "not_eligible" | undefined;
  from?: string | undefined; to?: string | undefined;
}

const HOUR_START = 7, HOUR_END = 20, HOUR_PX = 48;
const fmtTime = (iso: string) => format(parseISO(iso), "h:mm a");

/** Serialized calendar view/filters so the event page can return to the same place. */
export const fromString = serializeFrom;

/** Subtle RSVP marker for the signed-in person: check when going, dot when a required RSVP is unanswered. */
function RsvpMark({ v }: { v: VisibleOccurrence }) {
  const data = usePrd03Data();
  const actor = useActingActor();
  const e = v.event;
  if (e.isPersonal || e.status !== "published") return null;
  const r = resolveRsvp(data.rsvps, e.id, actor.person.id, e.recurrence ? v.occ.occurrenceDate : null);
  if (r?.status === "going") return <Check className="size-3 shrink-0" aria-label="You're going" />;
  if (!r && e.rsvpRequired && mayRsvp(actor, e) && !rsvpLock(e, v.occ).locked) return <span className="size-1.5 shrink-0 rounded-full bg-urgent" aria-label="RSVP needed" />;
  return null;
}

export function Highlight({ text, q }: { text: string; q: string }) {
  const term = q.trim();
  if (!term) return <>{text}</>;
  const i = text.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark className="rounded-sm bg-warn-soft px-0.5 text-foreground">{text.slice(i, i + term.length)}</mark>{text.slice(i + term.length)}</>;
}

import { AspenRow } from "./AspenRow";
import { ContextLine } from "./ContextLine";
import { discoveryEvents, managedInContext } from "./schedule";
import { serializeFrom } from "./search";
import { useResourcesData } from "../resources/store";

export function CalendarPage({ search, update, mode = "schedule" }: { search: CalSearch; update: (patch: Partial<CalSearch>, replace?: boolean) => void; mode?: "schedule" | "discovery" }) {
  const actor = useActingActor();
  const signedIn = useActiveActor();
  const [contextId] = useViewingContext();
  const data = usePrd03Data();
  const discovery = mode === "discovery";
  const resources = useResourcesData();
  const tasks = useTasksData();
  const origin = discovery ? "/calendar/events" : "/calendar";
  const from = fromString(search, origin);
  const draftCount = managedInContext(actor, data.events, contextId).filter((e) => e.status === "draft").length;
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), 400); return () => clearTimeout(t); }, []);
  const [selected, setSelected] = useState<VisibleOccurrence | null>(null);
  const router = useRouter();
  // Even a sidebar click to the current URL is a fresh entry, not a retained drawer.
  useEffect(() => router.subscribe("onResolved", () => setSelected(null)), [router]);
  const navigate = useNavigate();
  const createAt = (day: Date, time?: string) =>
    navigate({ to: "/calendar/events/new", search: { date: format(day, "yyyy-MM-dd"), ...(time ? { time } : {}), personal: !discovery || undefined, from } });
  const [qDraft, setQDraft] = useState(search.q ?? "");
  useEffect(() => setQDraft(search.q ?? ""), [search.q]);

  const q = search.q ?? "";
  const view: View = q ? "agenda" : search.view ?? "month";
  const date = search.date ? parseISO(search.date) : DEMO_TODAY;
  const calendars = (search.cals === undefined ? CATEGORY_IDS : search.cals.split(",").filter(Boolean)) as EventCategory[];
  const sources = search.sources === undefined ? defaultCalendarSources() : search.sources.split(",").filter(Boolean);
  const filters: EventFilters = { calendars, office: "all", includeBelow: false, showCancelled: !!search.cancelled, q };

  const range = useMemo(() => {
    if (search.from && search.to && search.from <= search.to) return { start: parseISO(search.from), end: addDays(parseISO(search.to), 1) };
    if (q) return { start: addMonths(startOfMonth(DEMO_TODAY), -3), end: addMonths(startOfMonth(DEMO_TODAY), 5) };
    if (view === "month") return { start: startOfWeek(startOfMonth(date)), end: addDays(endOfWeek(endOfMonth(date)), 1) };
    if (view === "week") return { start: startOfWeek(date), end: addDays(startOfWeek(date), 7) };
    if (view === "day") return { start: new Date(date.getFullYear(), date.getMonth(), date.getDate()), end: addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), 1) };
    return { start: startOfMonth(date), end: addDays(endOfMonth(date), 1) };
  }, [q, view, date.getTime(), search.from, search.to]);

  const items = discovery ? discoveryEvents(actor, data, filters, range, contextId, search) : myCalendarItems(signedIn.person, data, filters, range, contextId, actor, sources, DEMO_TODAY, resources, tasks);
  const openItem = (item: VisibleOccurrence) => {
    if (item.entry?.link.to === "/calendar/resources/$resourceId" || item.entry?.link.to === "/tasks/$taskId") { void navigate(item.entry.link); return; }
    setSelected(item);
  };
  const baseFilters = { ...filters, calendars: CATEGORY_IDS, q: "" };
  const unfilteredCount = (discovery ? discoveryEvents(actor, data, baseFilters, range, contextId) : myCalendarItems(signedIn.person, data, baseFilters, range, contextId, actor, undefined, DEMO_TODAY, resources, tasks)).length;
  const filtersActive = search.cals !== undefined || search.sources !== undefined || !!(search.source || search.status || search.rsvp || search.from || search.to);

  const step = (dir: 1 | -1) => {
    const next = view === "week" ? addWeeks(date, dir) : view === "day" ? addDays(date, dir) : addMonths(date, dir);
    update({ date: format(next, "yyyy-MM-dd"), from: undefined, to: undefined });
  };
  const title = q ? `Search results for "${q}"`
    : view === "week" ? `${format(range.start, "MMM d")} – ${format(addDays(range.end, -1), "MMM d, yyyy")}`
      : view === "day" ? format(date, "EEEE, MMMM d, yyyy") : format(date, "MMMM yyyy");

  const clearFilters = () => update({ cals: undefined, sources: undefined, source: undefined, status: undefined, rsvp: undefined, from: undefined, to: undefined });
  const empty: ReactNode = items.length > 0 ? null
    : q ? <EmptyState title={`No events match "${q}"`} body="Try a different word, or clear the search." action={<Button size="sm" variant="outline" onClick={() => update({ q: undefined })}>Clear search</Button>} />
      : filtersActive && unfilteredCount > 0 ? <EmptyState title="Your filters are hiding every event" body={`${unfilteredCount} event${unfilteredCount === 1 ? "" : "s"} in this range are hidden by the selected filters.`} action={<Button size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>} />
        : <EmptyState title={discovery ? "No events in your current view" : "Nothing scheduled in this range"} body={discovery ? "No events are scheduled for this organizational view in this range." : "Try another week or month."} action={<Button size="sm" variant="outline" onClick={() => update({ date: undefined })}>Go to today</Button>} />;

  const filterPanel = (
    <FilterPanel
      calendars={calendars}
      onCalendars={(c) => update({ cals: c.length === CATEGORY_IDS.length ? undefined : c.join(",") })}
      discovery={discovery}
      sources={sources}
      onSources={(v) => update({ sources: v.join(",") })}
      search={search}
      update={update}
      levels={actor.org.levels.map((l) => ({ id: l.id, name: l.label }))}
      canManage={canManageEvents(actor)}
      cancelled={!!search.cancelled}
      onCancelled={(v) => update({ cancelled: v || undefined })}
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-foreground">{discovery ? "Events & Training" : "My Calendar"}</h1>
          {(!discovery || canCreateShared(actor)) && <Button asChild size="sm">
            <Link to="/calendar/events/new" search={{ date: format(date, "yyyy-MM-dd"), personal: !discovery || undefined, from }}>
              <Plus className="size-4" /> {discovery ? "New event" : "New personal event"}
            </Link>
          </Button>}
          {discovery && canManageEvents(actor) && (
            <Button asChild size="sm" variant="outline">
              <Link to="/calendar/manage">
                <Settings2 className="size-4" /> Manage events
                {draftCount > 0 && <span className="ml-0.5 rounded-full bg-secondary px-1.5 text-xs font-semibold text-foreground" aria-label={`${draftCount} drafts`}>{draftCount}</span>}
              </Link>
            </Button>
          )}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search events"
            placeholder="Search events"
            value={qDraft}
            onChange={(e) => { setQDraft(e.target.value); update({ q: e.target.value || undefined }, true); }}
            className="h-9 pl-8 pr-8"
          />
          {qDraft && (
            <button type="button" aria-label="Clear search" onClick={() => update({ q: undefined })} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {(discovery || sources.includes("context")) && <ContextLine />}
      {(!discovery || canCreateShared(actor)) && <AspenRow actor={actor} mode={mode} contextId={contextId} />}

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-lg font-semibold text-foreground">{title}</h2>
        {q ? (
          <span className="text-sm text-muted-foreground">{items.length} result{items.length === 1 ? "" : "s"}</span>
        ) : (
          <>
            <Button size="icon" variant="outline" className="size-8" aria-label="Previous" onClick={() => step(-1)}><ChevronLeft className="size-4" /></Button>
            <Button size="icon" variant="outline" className="size-8" aria-label="Next" onClick={() => step(1)}><ChevronRight className="size-4" /></Button>
            <Button size="sm" variant="outline" onClick={() => update({ date: undefined })}>Today</Button>
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="lg:hidden"><Filter className="mr-1 size-4" />Filters</Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64">{filterPanel}</PopoverContent>
          </Popover>
          <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(v) => v && update({ view: v as View, q: undefined })}>
            {VIEWS.map((v) => <ToggleGroupItem key={v} value={v} className="px-3 capitalize">{v}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>
      </div>

      <div className="flex gap-4">
        <aside className="hidden w-56 shrink-0 rounded-xl border border-border bg-card p-4 lg:block">{filterPanel}</aside>
        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="space-y-2"><Skeleton className="h-8 w-full" /><Skeleton className="h-[480px] w-full" /></div>
          ) : (
            <>
              {view !== "agenda" && empty && <div className="mb-3">{empty}</div>}
              {view === "month" && <MonthView date={date} range={range} items={items} onOpen={openItem} q={q} onCreate={discovery && !canCreateShared(actor) ? () => {} : createAt} />}
              {(view === "week" || view === "day") && <TimeGrid days={eachDayOfInterval({ start: range.start, end: addDays(range.end, -1) })} items={items} onOpen={openItem} q={q} onCreate={discovery && !canCreateShared(actor) ? () => {} : createAt} />}
              {view === "agenda" && (empty ?? <AgendaView items={items} onOpen={openItem} q={q} />)}
            </>
          )}
        </div>
      </div>

      <EventDrawer item={selected} originLabel={discovery ? undefined : selected?.originLabel} onClose={() => setSelected(null)} from={from} />
    </div>
  );
}

function EmptyState({ title, body, action }: { title: string; body: string; action: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/70 p-6 text-center">
      <p className="font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <div className="mt-3">{action}</div>
    </div>
  );
}

function FilterPanel(p: {
  calendars: EventCategory[]; onCalendars: (c: EventCategory[]) => void;
  discovery: boolean; sources: readonly string[]; onSources: (s: string[]) => void;
  search: CalSearch; update: (s: Partial<CalSearch>) => void; levels: { id: string; name: string }[]; canManage: boolean;
  cancelled: boolean; onCancelled: (v: boolean) => void;
}) {
  return (
    <div className="space-y-5 text-sm">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Event type</p>
        <div className="space-y-2">
          {CALENDAR_SOURCES.filter((s) => !p.discovery || s.id !== "personal").map((s) => {
            const on = p.calendars.includes(s.id);
            return (
              <label key={s.id} className="flex cursor-pointer items-center gap-2">
                <Checkbox checked={on} onCheckedChange={(v) => p.onCalendars(v ? [...p.calendars, s.id] : p.calendars.filter((c) => c !== s.id))} />
                <span className={cn("size-2.5 rounded-full", s.dot)} aria-hidden />
                <span className="text-foreground">{s.label}</span>
              </label>
            );
          })}
        </div>
      </div>
      {!p.discovery ? <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Sources</p>
        <div className="space-y-2">{calendarSources().map((s) => <label key={s.id} className="flex cursor-pointer items-start gap-2"><Checkbox aria-label={s.label} className="mt-0.5" checked={p.sources.includes(s.id)} onCheckedChange={(v) => p.onSources(v ? [...p.sources, s.id] : p.sources.filter((x) => x !== s.id))} /><span>{s.label}</span></label>)}</div>
      </div> : <>
        <DiscoverySelect label="Source" value={p.search.source} options={p.levels.map((l) => [l.id, l.name])} onChange={(source) => p.update({ source })} />
        <DiscoverySelect label="Status" value={p.search.status} options={[["upcoming", "Upcoming"], ["past", "Past"], ["cancelled", "Cancelled"], ...(p.canManage ? [["drafts", "Drafts"] as [string, string]] : [])]} onChange={(status) => p.update({ status: status as CalSearch["status"] })} />
        <DiscoverySelect label="My RSVP" value={p.search.rsvp} options={[["needs_response", "Needs response"], ["going", "Going"], ["maybe", "Maybe"], ["declined", "Declined"], ["not_eligible", "Not eligible"]]} onChange={(rsvp) => p.update({ rsvp: rsvp as CalSearch["rsvp"] })} />
        <div className="space-y-2"><Label>Date range</Label><Input aria-label="From date" type="date" value={p.search.from ?? ""} onChange={(e) => p.update({ from: e.target.value || undefined })} /><Input aria-label="To date" type="date" value={p.search.to ?? ""} onChange={(e) => p.update({ to: e.target.value || undefined })} /></div>
      </>}
      <div className="flex items-center justify-between">
        <Label htmlFor="cal-cancelled">Show cancelled</Label>
        <Switch id="cal-cancelled" checked={p.cancelled} onCheckedChange={p.onCancelled} />
      </div>
    </div>
  );
}

function DiscoverySelect({ label, value, options, onChange }: { label: string; value?: string | undefined; options: [string, string][]; onChange: (v: string | undefined) => void }) {
  return <div className="space-y-2"><Label>{label}</Label><Select value={value ?? "all"} onValueChange={(v) => onChange(v === "all" ? undefined : v)}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem>{options.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent></Select></div>;
}

function EventChip({ v, onOpen, q, compact }: { v: VisibleOccurrence; onOpen: (v: VisibleOccurrence) => void; q: string; compact?: boolean }) {
  const { event: e, occ } = v;
  const past = new Date(occ.endAt) < DEMO_TODAY;
  return (
    <button
      type="button"
      onClick={() => onOpen(v)}
      className={cn(
        "flex w-full items-center gap-1 rounded-sm px-1.5 py-0.5 text-left text-[11px] leading-tight transition hover:brightness-95",
        v.entry?.overdue ? "bg-urgent-soft text-urgent" : sourceFor(e.category).chip,
        e.status === "draft" && "border border-dashed border-foreground/40",
        v.tentative && "border border-dashed border-foreground/40",
        past && "opacity-60",
      )}
    >
      {!compact && <span className="shrink-0 font-semibold">{format(parseISO(occ.startAt), "h:mma").toLowerCase()}</span>}
      <span title={`${format(parseISO(occ.startAt), "h:mm a")} · ${e.title}`} className={cn("truncate", e.status === "cancelled" && "line-through")}><Highlight text={e.title} q={q} /></span>
      {v.entry?.sourceType === "task" && <span className="sr-only">{v.entry.reason}{v.entry.overdue ? " · Overdue" : ""}</span>}
      {e.recurrence && <Repeat className="size-3 shrink-0" aria-label="Repeats" />}
      <RsvpMark v={v} />
      {e.status !== "cancelled" && recentlyRescheduled(e, occ, DEMO_TODAY) && <span className="ml-auto shrink-0 rounded-sm bg-warn-soft px-1 text-[10px] font-bold uppercase text-warn">Updated</span>}
      {e.status === "cancelled" && <span className="ml-auto shrink-0 text-[10px] font-bold uppercase">Cancelled</span>}
      {e.status === "draft" && <span className="ml-auto shrink-0 text-[10px] font-bold uppercase">Draft</span>}
    </button>
  );
}

/** Clicks that land on a chip, "+more" or a popover don't count as an empty-slot click. */
const onEmpty = (e: React.MouseEvent) => !(e.target as HTMLElement).closest("button,[role=dialog],a");

function MonthView({ date, range, items, onOpen, q, onCreate }: { date: Date; range: { start: Date; end: Date }; items: VisibleOccurrence[]; onOpen: (v: VisibleOccurrence) => void; q: string; onCreate: (d: Date, time?: string) => void }) {
  const days = eachDayOfInterval({ start: range.start, end: addDays(range.end, -1) });
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="grid grid-cols-7 border-b border-border text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const dayItems = items.filter((v) => isSameDay(parseISO(v.occ.startAt), d));
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          const isToday = isSameDay(d, DEMO_TODAY);
          return (
            <div key={d.toISOString()} onClick={(e) => onEmpty(e) && onCreate(d)} title="Click an empty spot to add an event" className={cn("min-h-[104px] cursor-pointer border-b border-r border-border p-1", weekend && "bg-secondary/40", !isSameMonth(d, date) && "text-muted-foreground/60")}>
              <div className="mb-1 flex justify-end">
                <span className={cn("flex size-6 items-center justify-center rounded-full text-xs", isToday ? "bg-primary font-bold text-primary-foreground" : !isSameMonth(d, date) ? "opacity-60" : "text-foreground")}>{d.getDate()}</span>
              </div>
              <div className={cn("space-y-0.5", !isSameMonth(d, date) && "opacity-60")}>
                {dayItems.slice(0, 3).map((v) => <EventChip key={v.event.id + v.occ.startAt} v={v} onOpen={onOpen} q={q} compact />)}
                {dayItems.length > 3 && (
                  <Popover>
                    <PopoverTrigger className="w-full rounded px-1.5 text-left text-[11px] font-semibold text-muted-foreground hover:bg-secondary">+{dayItems.length - 3} more</PopoverTrigger>
                    <PopoverContent className="w-64 space-y-1 p-2">
                      <p className="mb-1 text-xs font-semibold text-foreground">{format(d, "EEEE, MMM d")}</p>
                      {dayItems.map((v) => <EventChip key={v.event.id + v.occ.startAt} v={v} onOpen={onOpen} q={q} />)}
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimeGrid({ days, items, onOpen, q, onCreate }: { days: Date[]; items: VisibleOccurrence[]; onOpen: (v: VisibleOccurrence) => void; q: string; onCreate: (d: Date, time?: string) => void }) {
  const slotClick = (d: Date) => (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onEmpty(e)) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const mins = Math.max(0, Math.floor((y / HOUR_PX) * 2) * 30);
    const h = Math.min(HOUR_END - 1, HOUR_START + Math.floor(mins / 60));
    onCreate(d, `${String(h).padStart(2, "0")}:${mins % 60 === 0 ? "00" : "30"}`);
  };
  const hours = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => HOUR_START + i);
  const cols = `56px repeat(${days.length}, minmax(0, 1fr))`;
  const nowTop = ((DEMO_TODAY.getHours() - HOUR_START) * 60 + DEMO_TODAY.getMinutes()) / 60 * HOUR_PX;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="grid border-b border-border" style={{ gridTemplateColumns: cols }}>
        <div />
        {days.map((d) => (
          <div key={d.toISOString()} className={cn("py-2 text-center text-xs", isSameDay(d, DEMO_TODAY) ? "font-bold text-primary" : "text-muted-foreground")}>
            {format(d, "EEE d")}
          </div>
        ))}
      </div>
      <div className="grid border-b border-border" style={{ gridTemplateColumns: cols }}>
        <div className="py-1 pr-2 text-right text-[10px] text-muted-foreground">All day</div>
        {days.map((d) => (
          <div key={d.toISOString()} className="min-h-6 space-y-0.5 border-l border-border p-0.5">
            {items.filter((v) => v.event.allDay && isSameDay(parseISO(v.occ.startAt), d)).map((v) => <EventChip key={v.occ.startAt + v.event.id} v={v} onOpen={onOpen} q={q} compact />)}
          </div>
        ))}
      </div>
      <div className="max-h-[560px] overflow-y-auto">
        <div className="relative grid" style={{ gridTemplateColumns: cols, height: hours.length * HOUR_PX }}>
          <div>
            {hours.map((h) => <div key={h} className="pr-2 text-right text-[10px] text-muted-foreground" style={{ height: HOUR_PX }}>{format(new Date(2026, 0, 1, h), "h a")}</div>)}
          </div>
          {days.map((d) => {
            const dayItems = items.filter((v) => !v.event.allDay && isSameDay(parseISO(v.occ.startAt), d));
            const lanes: number[] = []; const laneOf = new Map<VisibleOccurrence, number>();
            dayItems.forEach((v) => {
              const s = new Date(v.occ.startAt).getTime();
              let l = lanes.findIndex((end) => end <= s);
              if (l < 0) { l = lanes.length; lanes.push(0); }
              lanes[l] = new Date(v.occ.endAt).getTime(); laneOf.set(v, l);
            });
            const n = Math.max(1, lanes.length);
            return (
              <div key={d.toISOString()} onClick={slotClick(d)} className={cn("relative cursor-pointer border-l border-border", (d.getDay() === 0 || d.getDay() === 6) && "bg-secondary/40")}>
                {hours.map((h) => <div key={h} className="border-b border-border/60" style={{ height: HOUR_PX }} />)}
                {dayItems.map((v) => {
                  const s = parseISO(v.occ.startAt), e = parseISO(v.occ.endAt);
                  const top = Math.max(0, ((s.getHours() - HOUR_START) * 60 + s.getMinutes()) / 60 * HOUR_PX);
                  const h = Math.max(20, (e.getTime() - s.getTime()) / 3600000 * HOUR_PX - 2);
                  const l = laneOf.get(v) ?? 0;
                  const past = e < DEMO_TODAY;
                  return (
                    <button
                      key={v.event.id + v.occ.startAt}
                      type="button"
                      onClick={() => onOpen(v)}
                      className={cn("absolute overflow-hidden rounded-sm px-1.5 py-0.5 text-left text-[11px] leading-tight transition hover:brightness-95", v.entry?.overdue ? "bg-urgent-soft text-urgent" : sourceFor(v.event.category).chip, (v.tentative || v.event.status === "draft") && "border border-dashed border-foreground/40", past && "opacity-60")}
                      style={{ top, height: h, left: `calc(${(l / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` }}
                    >
                      <span className={cn("flex items-center gap-1 font-semibold", v.event.status === "cancelled" && "line-through")}>
                        <span className="truncate"><Highlight text={v.event.title} q={q} /></span>
                        {v.event.recurrence && <Repeat className="size-3 shrink-0" aria-label="Repeats" />}
                        <RsvpMark v={v} />
                      </span>
                      <span className="block truncate opacity-80">{fmtTime(v.occ.startAt)}{v.event.status === "cancelled" ? " · Cancelled" : v.event.status === "draft" ? " · Draft" : recentlyRescheduled(v.event, v.occ, DEMO_TODAY) ? " · Updated" : ""}</span>
                    </button>
                  );
                })}
                {isSameDay(d, DEMO_TODAY) && (
                  <div className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-urgent" style={{ top: nowTop }}>
                    <span className="absolute -left-1 -top-1.5 size-2.5 rounded-full bg-urgent" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AgendaView({ items, onOpen, q }: { items: VisibleOccurrence[]; onOpen: (v: VisibleOccurrence) => void; q: string }) {
  const actor = useActingActor();
  const groups = new Map<string, VisibleOccurrence[]>();
  items.forEach((v) => groups.set(v.occ.occurrenceDate, [...(groups.get(v.occ.occurrenceDate) ?? []), v]));
  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([day, list]) => (
        <section key={day} className="rounded-xl border border-border bg-card">
          <h3 className={cn("border-b border-border px-4 py-2 text-sm font-semibold", isSameDay(parseISO(day), DEMO_TODAY) ? "text-primary" : "text-foreground")}>
            {format(parseISO(day), "EEEE, MMMM d")}{isSameDay(parseISO(day), DEMO_TODAY) && " · Today"}
          </h3>
          <ul className="divide-y divide-border">
            {list.map((v) => {
              const src = sourceFor(v.event.category);
              const past = new Date(v.occ.endAt) < DEMO_TODAY;
              return (
                <li key={v.event.id + v.occ.startAt}>
                  <button type="button" onClick={() => onOpen(v)} className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-secondary/60", v.originLabel && "grid grid-cols-[minmax(0,1fr)_auto] gap-1.5", past && "opacity-60")}>
                    <span className={cn("w-32 shrink-0 text-xs text-muted-foreground", v.originLabel && "col-span-2 w-auto")}>{v.event.allDay ? "All day" : `${fmtTime(v.occ.startAt)} – ${fmtTime(v.occ.endAt)}`}</span>
                    <span className={cn("min-w-0 flex-1", v.originLabel && "col-span-2", (v.tentative || v.event.status === "draft") && "rounded border border-dashed border-foreground/40 px-1.5")}>
                      <span className={cn("flex items-center gap-1.5 font-semibold text-foreground", v.event.status === "cancelled" && "line-through")}>
                        <span className={cn("truncate", v.originLabel && "whitespace-normal break-words")}><Highlight text={v.event.title} q={q} /></span>
                        {v.event.recurrence && <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-label="Repeats" />}
                        <RsvpMark v={v} />
                      </span>
                      <span className={cn("block truncate text-xs text-muted-foreground", v.originLabel && "whitespace-normal break-words")}><Highlight text={locationText(actor, v.event)} q={q} /></span>
                      {v.originLabel && <span className="block text-[11px] text-muted-foreground">{v.originLabel}</span>}
                      {(v.entry?.sourceType === "reservation" || v.entry?.sourceType === "shift" || v.entry?.sourceType === "task") && <span className="block text-[11px] text-muted-foreground">{v.entry.reason}{v.entry.overdue ? " · Overdue" : ""}</span>}
                    </span>
                    {v.event.status === "published" && recentlyRescheduled(v.event, v.occ, DEMO_TODAY) && <span className="cat-pill bg-warn-soft text-warn">Updated</span>}
                    {v.event.status !== "published" && <span className="cat-pill border border-border bg-card text-muted-foreground">{v.event.status === "draft" ? "Draft" : "Cancelled"}</span>}
                    <span className={cn("cat-pill shrink-0", v.entry?.overdue ? "bg-urgent-soft text-urgent" : src.pill)}>{v.entry?.sourceType === "task" ? "Task" : v.entry?.sourceType === "shift" ? "Shift" : v.entry?.sourceType === "reservation" ? "Reservation" : src.label === "My calendar" ? "Personal" : src.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
