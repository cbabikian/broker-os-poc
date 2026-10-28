import { usePrd03Data } from "../store";
import { holdLabel, isHold } from "./eventHolds";
import { Button } from "@/components/ui/button";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { addDays, startOfWeek, today } from "../dates";
import type { Actor } from "../types";
import type { Prd03Data } from "../types";
import type { Resource, Reservation, ResourcesData, ShiftSlot } from "./types";
import { dateKey, dayTimeline, maySeePeople, monthDayState, shiftDayFacts, slotFacts, slotKey, slotsOnDay } from "./availability";

import { ShiftAction } from "./ShiftControls";

export const clock = (d: Date | string) => new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export const rangeTime = (start: Date | string, end: Date | string) => `${clock(start)} – ${clock(end)}`;
export const personName = (people: Prd03Data['people'], id: string) => people.find((p) => p.id === id)?.name ?? "Team member";
type Props = { resource: Resource; data: ResourcesData; actor: Actor; people: Prd03Data['people']; date: Date };
export function DayAvailability({ resource, data, actor, people, date, onFree, onBooking, selectedBooking }: Props & { onFree?: ((d: Date) => void) | undefined; onBooking?: (b: Reservation) => void; selectedBooking?: string | undefined }) {
  const blocks = dayTimeline(resource, data, date), events = usePrd03Data().events;
  return <div className="divide-y divide-border overflow-hidden rounded-lg border border-border" aria-label="Day availability timeline">{blocks.map((b) => <div key={b.start.toISOString()} className={`relative grid grid-cols-[120px_1fr] gap-3 px-3 py-2 text-xs sm:grid-cols-[155px_1fr] ${b.state === "closed" ? "bg-muted text-muted-foreground" : b.state === "booked" ? "bg-info-soft text-foreground" : "bg-card text-foreground"}`}>
    {b.now && dateKey(date) === dateKey(today()) && <span className="absolute inset-x-0 top-0 border-t-2 border-primary"><span className="absolute right-2 -top-2.5 bg-primary px-1 text-[10px] text-primary-foreground">Now · {clock(today())}</span></span>}
    <span className="tabular-nums">{rangeTime(b.start, b.end)}</span><div>{b.state === "free" && onFree ? <Button variant="ghost" size="sm" className="h-auto p-0 text-xs" onClick={() => onFree(b.start)} aria-label={`Reserve from ${clock(b.start)}`}>Free</Button> : <span className="font-semibold">{b.state === "closed" ? "Closed" : b.state === "free" ? "Free" : "Booked"}</span>}{b.bookings.map((booking) => <Button key={booking.id} variant="ghost" size="sm" className={`mt-0.5 block h-auto whitespace-normal px-1 text-left text-xs ${selectedBooking === booking.id ? "ring-2 ring-primary" : ""}`} onClick={() => onBooking?.(booking)} aria-label={`${isHold(booking) ? "Open event" : "Open reservation"} ${rangeTime(booking.start, booking.end)}`}>{isHold(booking) ? holdLabel(booking, actor, events) : maySeePeople(resource, actor, [booking.bookedByPersonId, ...(booking.onBehalfOfPersonId ? [booking.onBehalfOfPersonId] : [])]) ? personName(people, booking.bookedByPersonId) : "Booked"} · {rangeTime(booking.start, booking.end)}</Button>)}</div>
  </div>)}</div>;
}
export function MonthAvailability({ resource, data, actor, date, onDay }: Omit<Props, 'people'> & { onDay: (d: Date) => void }) {
  const shift = resource.reservationType === "shift";
  return <Calendar mode="single" selected={date} month={date} today={today()} hideNavigation onSelect={(d) => { if (d) onDay(d); }} className="w-full rounded-lg border border-border bg-card [--cell-size:3rem]" classNames={{ month: "w-full min-w-0", table: "w-full table-fixed border-collapse", weekdays: "grid grid-cols-7", weekday: "min-w-0 text-center text-xs text-muted-foreground", day: "relative w-full min-w-0 p-0 text-center", week: "mt-1 grid w-full grid-cols-7", outside: "text-muted-foreground opacity-40" }} components={{ DayButton: (props) => {
    const day = props.day.date;
    const state = monthDayState(resource, data, day), facts = shiftDayFacts(resource, data, day, actor.person.id);
    const label = shift ? `${facts.openSlots} open ${facts.openSlots === 1 ? "slot" : "slots"}` : state;
    return <CalendarDayButton {...props} aria-label={`${dateKey(day)} ${label}${facts.you && shift ? ", You're on shift" : ""}`} className={`h-auto! min-h-28 aspect-auto! w-full min-w-0! flex-col justify-start gap-1 whitespace-normal! rounded-sm px-0.5 py-2 ${!shift && state === "Closed" ? "bg-muted" : !shift && state === "Fully booked" ? "bg-info-soft" : ""}`}><span>{day.getDate()}</span><span className={`w-full break-words text-[10px] leading-tight ${props.modifiers['selected'] ? "text-primary-foreground" : !shift && state === "Open" ? "text-ok" : "text-muted-foreground"}`}>{label}</span>{shift && facts.you && <span className={`w-full break-words text-[10px] font-semibold leading-tight ${props.modifiers['selected'] ? "text-primary-foreground" : "text-primary"}`}>You're on shift</span>}</CalendarDayButton>;
  } }} />;
}
export function ShiftWeek({ resource, data, actor, date, onSlot }: Omit<Props, 'people'> & { onSlot: (s: ShiftSlot) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i));
  return <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-7">{days.map((day) => <div key={dateKey(day)} className="min-w-0 border-t border-border py-3"><h3 className={`mb-3 text-xs font-semibold ${dateKey(day) === dateKey(today()) ? "text-primary" : "text-foreground"}`}>{day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</h3><div className="space-y-2">{slotsOnDay(resource, data, day).map((slot) => { const facts = slotFacts(slot, actor.person.id); return <div key={slotKey(slot)} className="space-y-2"><Button variant="outline" onClick={() => onSlot(slot)} className={`h-auto w-full flex-col items-start gap-2 whitespace-normal p-2 text-left text-xs ${facts.open ? "bg-ok-soft" : "bg-muted"}`}><span>{rangeTime(slot.start, slot.end)}</span><span>Filled {facts.filled} of {slot.headcount}</span>{facts.you && <span className="font-semibold text-primary">You</span>}<span className="text-muted-foreground">{facts.open} open spots</span></Button><ShiftAction resource={resource} slot={slot} /></div>; })}{slotsOnDay(resource, data, day).length === 0 && <p className="text-xs text-muted-foreground">No shifts</p>}</div></div>)}</div>;
}
export function SlotDetail({ resource, slot, actor, people, requested, onClose }: { resource: Resource; slot: ShiftSlot | undefined; actor: Actor; people: Prd03Data['people']; requested: boolean; onClose: () => void }) {
  const facts = slot ? slotFacts(slot, actor.person.id) : undefined;
  return <Sheet open={requested} onOpenChange={(open) => { if (!open) onClose(); }}><SheetContent className="w-full overflow-y-auto sm:max-w-md"><SheetHeader className="text-left"><SheetTitle>Shift details</SheetTitle><SheetDescription>{slot ? new Date(slot.start).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "This shift is unavailable."}</SheetDescription></SheetHeader>{slot && facts && <div className="mt-6 space-y-5 text-sm"><p className="font-semibold">{rangeTime(slot.start, slot.end)}</p><p>Filled {facts.filled} of {slot.headcount} · Open spots: {facts.open}</p>{facts.you && <p className="font-semibold text-primary">You're on shift</p>}<div><h3 className="mb-2 font-semibold">Assigned people</h3>{maySeePeople(resource, actor, slot.assignedPersonIds) ? <ul>{slot.assignedPersonIds.map((id) => <li key={id}>{personName(people, id)}{id === actor.person.id ? " · You" : ""}</li>)}</ul> : <p className="text-muted-foreground">Booked · {rangeTime(slot.start, slot.end)}</p>}</div><ShiftAction resource={resource} slot={slot} /></div>}</SheetContent></Sheet>;
}