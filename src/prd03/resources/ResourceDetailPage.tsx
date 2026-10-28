import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { can } from "../permissions";
import { resourceItem, type Reservation } from "./types";
import { BookingRules, ReserveButton, ReservationForm, ReservationDetail } from "./ReservationControls";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { useActingActor, useViewingContext } from "../HomeStateProvider";
import { usePrd03Data } from "../store";
import { getUnit } from "../orgScope";
import { addDays, today } from "../dates";
import { NotFound, PermissionDenied } from "../calendar/Panels";
import { ResourceAccessBadge, resourceVisuals } from "./ResourceCard";
import { RESOURCE_KIND_LABELS } from "./types";
import { useResourcesWithHolds } from "./useHolds";
import { isHold } from "./eventHolds";
import { dateKey, hubReturn, parseDate, resourceDetailAccess, slotKey, slotsOnDay, todaySnapshot } from "./availability";
import { DayAvailability, MonthAvailability, ShiftWeek, SlotDetail, clock, rangeTime } from "./AvailabilityViews";

import { ResourceActivity } from "./ResourceActivity";
import { mayConfigureResource } from "./manage";
import { ShiftAction, ShiftRulesSummary } from "./ShiftControls";
import { mayManageRoster, visibleShiftData } from "./roster";
import { RosterView } from "./RosterView";

const route = getRouteApi("/calendar_/resources_/$resourceId");
export function ResourceDetailPage() {
  const { resourceId } = route.useParams();
  const search = route.useSearch(), navigate = route.useNavigate();
  const actor = useActingActor(), allData = useResourcesWithHolds(), data = visibleShiftData(allData, actor), prd = usePrd03Data();
  const [contextId] = useViewingContext();
  const [activity, setActivity] = useState(false);
  const [freeStart, setFreeStart] = useState<Date | null>(null);
  const resource = data.resources.find((r) => r.id === resourceId);
  const access = resource ? resourceDetailAccess(resource, actor, contextId) : undefined;
  const back = { to: "/calendar/resources" as const, search: hubReturn(search.from) };
  const backButton = <Button variant="outline" size="sm" asChild><Link {...back}><ArrowLeft className="size-4" />Back</Link></Button>;
  const heldBooking = data.reservations.find(b => b.resourceId === resourceId && b.id === search.booking && (b.bookedByPersonId === actor.person.id || b.onBehalfOfPersonId === actor.person.id));
  const heldSlot = data.shifts.find(s => s.resourceId === resourceId && slotKey(s) === search.slot && (s.assignedPersonIds.includes(actor.person.id) || s.assignments?.some(a => a.personId === actor.person.id)));
  if (resource && !access?.allowed && (heldBooking || heldSlot)) return <div className="space-y-5">{backButton}<h1 className="text-2xl font-bold">Your existing commitment</h1><p className="text-sm text-muted-foreground">Your booking or shift remains honored. This resource is not available for new bookings.</p>{heldBooking && <ReservationDetail resource={resource} booking={heldBooking} requested onClose={() => { void navigate({ to: "/calendar/resources", search: hubReturn("mine=true") }); }} onChanged={() => {}} />}{heldSlot && <SlotDetail resource={resource} slot={heldSlot} actor={actor} people={prd.people} requested onClose={() => { void navigate({ to: "/calendar/resources", search: hubReturn("mine=true") }); }} />}</div>;
  if (!resource || !access?.allowed) return <div className="space-y-5">{backButton}{resource ? <PermissionDenied action={backButton} /> : <NotFound action={backButton} />}</div>;
  const date = parseDate(search.date), shift = resource.reservationType === "shift";
  const view = search.view === "month" ? "month" : shift ? "week" : "day";
  const visual = resourceVisuals[resource.kind], Icon = visual.icon;
  const snapshot = todaySnapshot(resource, data);
  const roster = shift && mayManageRoster(actor, resource), rosterTab = roster && search.tab === "roster";
  const slot = data.shifts.find((s) => s.resourceId === resourceId && slotKey(s) === search.slot);
  const update = (patch: { tab?: "roster" | undefined; view?: string; date?: string; slot?: string | undefined; booking?: string | undefined }) => { void navigate({ search: (prev) => ({ ...prev, ...patch }) }); };
  const openBooking = (b: Reservation) => isHold(b) && b.linkedEventId ? void navigate({ to: "/calendar/events/$eventId", params: { eventId: b.linkedEventId } }) : update({ booking: b.id, date: dateKey(new Date(b.start)), view: "day" });
  const booking = data.reservations.find((b) => !isHold(b) && b.resourceId === resourceId && b.id === search.booking);
  const daySelect = (d: Date) => {
    const slots = slotsOnDay(resource, data, d);
    update({ date: dateKey(d), view: shift ? "month" : "day", slot: undefined });
  };
  const move = (direction: number) => {
    const d = new Date(date);
    if (view === "month") { d.setDate(1); d.setMonth(d.getMonth() + direction); }
    else d.setDate(d.getDate() + direction * (shift ? 7 : 1));
    update({ date: dateKey(d), slot: undefined });
  };
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink asChild><Link {...back}>Reservations &amp; Resources</Link></BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>{resource.name}</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>{backButton}</div>
    {!access.inContext && <p className="text-sm text-muted-foreground">Resources shown for: {getUnit(actor.org, contextId)?.name ?? contextId} · This resource is shown from a link.</p>}
    <header className="space-y-4">
      <div className={`flex h-36 items-center justify-center rounded-lg ${visual.className}`}><Icon className="size-14" strokeWidth={1.5} aria-hidden="true" /></div>
      <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><p className="text-xs text-muted-foreground">{RESOURCE_KIND_LABELS[resource.kind]} · {getUnit(actor.org, resource.ownerUnitId)?.name}</p><h1 className="mt-1 text-2xl font-bold">{resource.name}</h1><p className="mt-2 text-sm text-muted-foreground">{resource.description}</p></div>{!shift && <ReserveButton resource={resource} date={date} onSaved={openBooking} />}</div>
      <dl className="grid gap-4 text-sm sm:grid-cols-3"><div><dt className="text-xs text-muted-foreground">Location</dt><dd className="mt-1">{resource.location}</dd></div>{resource.reservationType !== "shift" && <><div><dt className="text-xs text-muted-foreground">Capacity</dt><dd className="mt-1">{resource.capacity}</dd></div><div><dt className="text-xs text-muted-foreground">Amenities</dt><dd className="mt-1">{resource.amenities.join(" · ") || "None listed"}</dd></div></>}</dl>
      {resource.status === "inactive" ? <p className="font-semibold text-muted-foreground">Inactive</p> : <ResourceAccessBadge resource={resource} actor={actor} contextId={contextId} />}
    </header>
    {mayConfigureResource(actor, resource).allowed && <div className="flex gap-2"><Button asChild variant="outline" size="sm"><Link to="/calendar/resources/$resourceId/edit" params={{ resourceId }}>Edit</Link></Button><Button asChild variant="outline" size="sm"><Link to="/calendar/resources/$resourceId/edit" params={{ resourceId }} search={{ tab: "rules" }}>Rules</Link></Button><Button variant="outline" size="sm" aria-pressed={activity} onClick={() => setActivity(v => !v)}>Activity</Button></div>}
    {activity && <ResourceActivity resource={resource} />}
    <div className="border-y border-border py-4"><h2 className="text-sm font-semibold">{shift ? "Sign-up rules" : "Booking rules"}</h2>{shift ? <ShiftRulesSummary resource={resource} /> : <BookingRules resource={resource} />}</div>
    {!shift && <section aria-label="Today's snapshot" className="space-y-3"><h2 className="text-sm font-semibold">Today's snapshot</h2><div className="grid gap-3 text-sm sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Status now</p><p className="mt-1 font-medium">{snapshot.status}</p></div><div><p className="text-xs text-muted-foreground">Next booking</p><p className="mt-1 font-medium">{snapshot.next ? `${new Date(snapshot.next.start).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${clock(snapshot.next.start)}` : "No upcoming bookings"}</p></div><div><p className="text-xs text-muted-foreground">Free hours left today</p><p className="mt-1 font-medium">{snapshot.freeHours} hours</p></div></div></section>}
    {roster && <Tabs value={rosterTab ? "roster" : "availability"} onValueChange={(v) => update({ tab: v === "roster" ? "roster" : undefined, slot: undefined })}><TabsList><TabsTrigger value="availability">Availability</TabsTrigger><TabsTrigger value="roster">Roster</TabsTrigger></TabsList></Tabs>}
    {rosterTab ? <RosterView resource={resource} /> : <>
    <section className="space-y-4"><div className="flex flex-wrap items-center gap-3"><Tabs value={view} onValueChange={(v) => update({ view: v, slot: undefined })}><TabsList><TabsTrigger value={shift ? "week" : "day"}>{shift ? "Week" : "Day"}</TabsTrigger><TabsTrigger value="month">Month</TabsTrigger></TabsList></Tabs><div className="ml-auto flex flex-wrap items-center gap-2"><Button variant="outline" size="icon" aria-label="Previous date" onClick={() => move(-1)}><ChevronLeft className="size-4" /></Button><Input type="date" aria-label="Availability date" className="w-40" value={dateKey(date)} onChange={(e) => { if (e.target.value) update({ date: e.target.value, slot: undefined }); }} /><Button variant="outline" size="icon" aria-label="Next date" onClick={() => move(1)}><ChevronRight className="size-4" /></Button><Button variant="ghost" size="sm" onClick={() => update({ date: dateKey(today()), slot: undefined })}>Today</Button></div></div><h2 className="text-sm font-semibold">{view === "month" ? date.toLocaleDateString("en-US", { month: "long", year: "numeric" }) : date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</h2>
      {view === "month" ? <MonthAvailability resource={resource} data={data} actor={actor} date={date} onDay={daySelect} /> : shift ? <ShiftWeek resource={resource} data={data} actor={actor} date={date} onSlot={(s) => update({ slot: slotKey(s) })} /> : <DayAvailability resource={resource} data={data} actor={actor} people={prd.people} date={date} selectedBooking={search.booking} onBooking={openBooking} onFree={can(actor, "reserve", resourceItem(resource)).allowed ? setFreeStart : undefined} />}
    </section>
    {shift && view === "month" && <section className="space-y-3" aria-label="Selected day slots"><h2 className="text-sm font-semibold">Slots · {date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</h2>{slotsOnDay(resource, data, date).map((s) => <div key={slotKey(s)} className="flex flex-wrap items-start justify-between gap-3 border-t border-border py-3"><Button variant="outline" onClick={() => update({ slot: slotKey(s) })}>{rangeTime(s.start, s.end)}</Button><ShiftAction resource={resource} slot={s} /></div>)}{!slotsOnDay(resource, data, date).length && <p className="text-sm text-muted-foreground">No shifts on this day.</p>}</section>}
    </>}
    {shift && <SlotDetail resource={resource} slot={slot} actor={actor} people={prd.people} requested={Boolean(search.slot)} onClose={() => { void navigate({ search: (prev) => ({ ...prev, slot: undefined }), replace: true }); }} />}
    {!shift && <ReservationDetail resource={resource} booking={booking} requested={Boolean(search.booking)} onClose={() => update({ booking: undefined })} onChanged={openBooking} />}
    {freeStart && <ReservationForm resource={resource} start={freeStart} onClose={() => setFreeStart(null)} onSaved={openBooking} />}
  </div>;
}