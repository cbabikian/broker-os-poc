import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { usePrd03Data } from "../store";
import { useActingActor } from "../HomeStateProvider";
import { can } from "../permissions";
import { today } from "../dates";
import { useResourcesData } from "./store";
import { useResourcesWithHolds } from "./useHolds";
import { dateKey, isResourceManager, maySeePeople } from "./availability";
import { resourceItem, type Resource, type Reservation } from "./types";
import { bookingRulesText, cancellationCheck, canManageBooking, freeSuggestions, validateBooking, type BookingInput } from "./reservations";
import { cancelReservation, saveReservation } from "./reservationActions";
import { personName, rangeTime } from "./AvailabilityViews";

const timeValue = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export function BookingRules({ resource }: { resource: Resource }) {
  return <p className="text-sm text-muted-foreground">{resource.reservationType === "open" ? bookingRulesText(resource) : "Booking rules appear here once configured"}</p>;
}
export function ReserveButton({ resource, date, start, onSaved }: { resource: Resource; date?: Date; start?: Date; onSaved?: (b: Reservation) => void }) {
  const actor = useActingActor();
  const [open, setOpen] = useState(false);
  const permission = can(actor, "reserve", resourceItem(resource));
  if (resource.reservationType === "shift") return <Button disabled>Sign up (coming next)</Button>;
  return <div><Button disabled={!permission.allowed} onClick={() => setOpen(true)}>Reserve</Button>{!permission.allowed && <p className="mt-1 text-xs text-muted-foreground">{permission.reason}</p>}{open && <ReservationForm resource={resource} date={date} start={start} onClose={() => setOpen(false)} onSaved={onSaved} />}</div>;
}
export function ReservationForm({ resource, booking, date = today(), start, onClose, onSaved }: { resource: Resource; booking?: Reservation | undefined; date?: Date | undefined; start?: Date | undefined; onClose: () => void; onSaved?: ((b: Reservation) => void) | undefined }) {
  const actor = useActingActor(), people = usePrd03Data(), data = useResourcesWithHolds();
  const initial = booking ? new Date(booking.start) : start ?? new Date(date.getFullYear(), date.getMonth(), date.getDate(), 10);
  const [day, setDay] = useState(dateKey(initial));
  const [from, setFrom] = useState(timeValue(initial.toISOString())), [to, setTo] = useState(timeValue(booking?.end ?? new Date(initial.getTime() + 60 * 60000).toISOString()));
  const [purpose, setPurpose] = useState(booking?.purpose ?? ""), [attendees, setAttendees] = useState(booking?.attendees ?? []);
  const [behalf, setBehalf] = useState(booking?.onBehalfOfPersonId ?? ""), [reason, setReason] = useState("");
  const [failure, setFailure] = useState("");
  const iso = (time: string) => { const d = new Date(`${day}T${time || "00:00"}:00`); return Number.isFinite(d.getTime()) ? d.toISOString() : ""; };
  const input: BookingInput = { start: iso(from), end: iso(to), purpose, attendees, onBehalfOfPersonId: behalf || null, reason };
  const check = validateBooking(resource, data, actor, input, people, booking);
  const suggestions = check.conflicts.length ? freeSuggestions(resource, data, actor, input, people, booking) : [];
  const manager = isResourceManager(resource, actor);
  const submit = () => {
    try { const b = saveReservation(resource.id, actor, input, booking?.id); toast.success(booking ? "Reservation updated" : "Reservation confirmed"); onSaved?.(b); onClose(); }
    catch (e) { setFailure(e instanceof Error ? e.message : "Unable to save reservation."); }
  };
  return <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{booking ? "Change reservation" : "Reserve"} · {resource.name}</DialogTitle><DialogDescription>{bookingRulesText(resource)}</DialogDescription></DialogHeader>
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (check.valid) submit(); }}>
      <label className="block space-y-1 text-sm">Date<Input aria-label="Reservation date" type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-3"><label className="space-y-1 text-sm">Start<Input aria-label="Start time" type="time" step={(resource.slotStep ?? 30) * 60} value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="space-y-1 text-sm">End<Input aria-label="End time" type="time" step={(resource.slotStep ?? 30) * 60} value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
      <label className="block space-y-1 text-sm">Purpose<Input aria-label="Purpose" maxLength={120} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></label>
      <fieldset><legend className="mb-2 text-sm font-medium">Attendees (optional)</legend><div className="max-h-36 space-y-2 overflow-y-auto rounded-md border border-border p-3">{people.people.map((p) => <label key={p.id} className="flex items-center gap-2 text-sm"><Checkbox checked={attendees.includes(p.id)} onCheckedChange={(v) => setAttendees((ids) => v ? [...ids, p.id] : ids.filter((id) => id !== p.id))} />{p.name}</label>)}</div></fieldset>
      {manager && <label className="block space-y-1 text-sm">Book on behalf of<select aria-label="Book on behalf of" className="h-9 w-full rounded-md border border-input bg-background px-3" value={behalf} onChange={(e) => setBehalf(e.target.value)}><option value="">Myself</option>{people.people.filter((p) => p.id !== actor.person.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {manager && booking && <label className="block space-y-1 text-sm">Reason (optional)<Input aria-label="Change reason" value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
      {(check.errors.length > 0 || failure) && <ul role="alert" className="space-y-1 text-sm text-urgent">{check.errors.map((error) => <li key={error}>{error}</li>)}{failure && <li>{failure}</li>}</ul>}
      {suggestions.length > 0 && <div className="space-y-2"><p className="text-sm font-medium">Nearest free times</p><div className="flex flex-wrap gap-2">{suggestions.map((s) => <Button key={s.start} type="button" size="sm" variant="outline" onClick={() => { setFrom(timeValue(s.start)); setTo(timeValue(s.end)); }}>{rangeTime(s.start, s.end)}</Button>)}</div></div>}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Back</Button><Button type="submit" disabled={!check.valid}>{booking ? "Save changes" : "Confirm reservation"}</Button></div>
    </form>
  </DialogContent></Dialog>;
}
export function ReservationDetail({ resource, booking, requested, onClose, onChanged }: { resource: Resource; booking?: Reservation | undefined; requested: boolean; onClose: () => void; onChanged: (b: Reservation) => void }) {
  const actor = useActingActor(), people = usePrd03Data();
  const [change, setChange] = useState(false), [cancel, setCancel] = useState(false), [reason, setReason] = useState(""), [failure, setFailure] = useState("");
  const manage = booking && canManageBooking(resource, booking, actor) && booking.status === "confirmed" && new Date(booking.end) > today();
  const cancellation = booking ? cancellationCheck(resource, booking, actor, reason) : undefined;
  const names = booking && maySeePeople(resource, actor, [booking.bookedByPersonId, ...(booking.onBehalfOfPersonId ? [booking.onBehalfOfPersonId] : [])]);
  return <><Sheet open={requested} onOpenChange={(v) => { if (!v) onClose(); }}><SheetContent className="w-full overflow-y-auto sm:max-w-md"><SheetHeader><SheetTitle>Reservation details</SheetTitle><SheetDescription>{resource.name}</SheetDescription></SheetHeader>{booking ? <div className="mt-6 space-y-4 text-sm"><p className="font-semibold">{new Date(booking.start).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · {rangeTime(booking.start, booking.end)}</p><p className="capitalize">{booking.status}</p>{names && <><p>{booking.purpose ?? "Reservation"}</p><p>Booked by {personName(people.people, booking.bookedByPersonId)}</p>{booking.onBehalfOfPersonId && <p>Booked for {personName(people.people, booking.onBehalfOfPersonId)}</p>}<p>Attendees: {(booking.attendees ?? []).map((id) => personName(people.people, id)).join(", ") || "None"}</p></>}{manage && <div className="flex gap-2"><Button variant="outline" onClick={() => setChange(true)}>Change time</Button><Button variant="outline" onClick={() => setCancel(true)}>Cancel reservation</Button></div>}</div> : <p className="mt-6 text-sm text-muted-foreground">This reservation no longer exists or isn't visible to you.</p>}</SheetContent></Sheet>
    {change && booking && <ReservationForm resource={resource} booking={booking} onClose={() => setChange(false)} onSaved={onChanged} />}
    {cancel && booking && <Dialog open onOpenChange={(v) => setCancel(v)}><DialogContent><DialogHeader><DialogTitle>Cancel reservation?</DialogTitle><DialogDescription>{resource.name} · {rangeTime(booking.start, booking.end)}</DialogDescription></DialogHeader>{isResourceManager(resource, actor) && <label className="space-y-1 text-sm">Reason<Input aria-label="Cancellation reason" value={reason} onChange={(e) => setReason(e.target.value)} /></label>}{!cancellation?.allowed && <p role="alert" className="text-sm text-urgent">{cancellation?.reason}</p>}{failure && <p role="alert" className="text-sm text-urgent">{failure}</p>}<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setCancel(false)}>Keep reservation</Button><Button disabled={!cancellation?.allowed} onClick={() => { try { onChanged(cancelReservation(booking.id, actor, reason)); toast.success("Reservation cancelled"); setCancel(false); } catch (e) { setFailure(e instanceof Error ? e.message : "Unable to cancel."); } }}>Confirm cancellation</Button></div></DialogContent></Dialog>}
  </>;
}