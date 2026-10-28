import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Ban, CalendarClock, Lock, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Actor, CalendarEvent, Occurrence } from "../types";
import { can, canCancel, canReschedule, ownershipLockNote } from "../permissions";
import { today } from "../dates";
import { commitEvents, usePrd03Data } from "../store";
import { findRoomConflicts } from "../events/eventForm";
import {
  SCOPE_LABELS, applySeriesEdit, cancelScopeOf, cancelInSeries, cancelNotifications, reinstateInSeries, reinstateNotifications,
  rescheduleNotifications, scopeText, seriesAudit, type SeriesScope,
} from "../events/series";
import { ConflictBanner } from "./ConflictBanner";
import { useResourcesData } from "../resources/store";
import { checkEventHolds, reinstateHoldCheck, type HoldCheck } from "../resources/eventHolds";

/** Shared three-way scope picker for recurring events. */
export function ScopeChoice({ value, onChange, disabled }: { value: SeriesScope; onChange: (s: SeriesScope) => void; disabled?: Partial<Record<SeriesScope, string>> }) {
  return (
    <RadioGroup value={value} onValueChange={(v) => onChange(v as SeriesScope)} className="space-y-1.5" aria-label="Which events">
      {(Object.keys(SCOPE_LABELS) as SeriesScope[]).map((s) => (
        <Label key={s} className="flex items-start gap-2 font-normal">
          <RadioGroupItem value={s} disabled={!!disabled?.[s]} className="mt-0.5" />
          <span>{SCOPE_LABELS[s]}{disabled?.[s] && <span className="block text-xs text-muted-foreground">{disabled[s]}</span>}</span>
        </Label>
      ))}
    </RadioGroup>
  );
}

/** Cancel, Reschedule, Reinstate and the ownership lock note for one occurrence. */
export function SeriesActions({ actor, event: e, occ }: { actor: Actor; event: CalendarEvent; occ: Occurrence }) {
  const data = usePrd03Data();
  const master = data.events.find((x) => x.id === e.id) ?? e;
  const now = today();
  const [open, setOpen] = useState<null | "cancel" | "reschedule" | "reinstate">(null);
  const ended = new Date(occ.endAt) <= now;
  const cancelled = e.status === "cancelled";
  const mayCancel = !e.isPersonal && canCancel(actor, master, occ, now);
  const mayResched = canReschedule(actor, master, occ, now);
  const manages = can(actor, "edit", master).allowed || can(actor, "cancel", master).allowed;
  const occDate = master.recurrence ? occ.occurrenceDate : null;

  const resData = useResourcesData();
  const reinstate = () => {
    if (master.recurrence) { setOpen("reinstate"); return; }
    // A blocked reinstate opens the dialog so the conflict and free times stay visible.
    if (typeof doReinstate(actor, master, e, occ, data, resData, null, "all") === "object") setOpen("reinstate");
  };

  if (!manages && !e.isPersonal) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" /><span>{ownershipLockNote(actor, master)}</span>
      </div>
    );
  }
  if (!manages) return null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {cancelled ? (
          !ended && can(actor, "cancel", master).allowed && <Button size="sm" variant="outline" onClick={reinstate}><RotateCcw className="size-3.5" /> Reinstate</Button>
        ) : (
          <>
            {mayResched.allowed && <Button size="sm" variant="outline" onClick={() => setOpen("reschedule")}><CalendarClock className="size-3.5" /> Reschedule</Button>}
            {mayCancel && mayCancel.allowed && <Button size="sm" variant="outline" className="text-urgent hover:text-urgent" onClick={() => setOpen("cancel")}><Ban className="size-3.5" /> Cancel event</Button>}
            {ended && <span className="text-xs text-muted-foreground">This date has passed, so it can't be changed or cancelled.</span>}
          </>
        )}
      </div>
      {open === "cancel" && <CancelDialog actor={actor} master={master} event={e} occ={occ} onClose={() => setOpen(null)} />}
      {open === "reinstate" && <ReinstateDialog actor={actor} master={master} event={e} occ={occ} occDate={occDate} onClose={() => setOpen(null)} />}
      {open === "reschedule" && <RescheduleDialog actor={actor} master={master} event={e} occ={occ} onClose={() => setOpen(null)} />}
    </>
  );
}

function doReinstate(actor: Actor, master: CalendarEvent, e: CalendarEvent, occ: Occurrence, data: ReturnType<typeof usePrd03Data>, resData: ReturnType<typeof useResourcesData>, occDate: string | null, scope: SeriesScope): true | false | HoldCheck {
  const res = reinstateInSeries(master, occDate, undefined, scope);
  if (res.error) { toast(res.error); return false; }
  if (!e.isPersonal) {
    const hc = reinstateHoldCheck(master, res.upserts, data.events, resData, actor, today());
    if (hc.errors.length) return hc;
  }
  commitEvents(res.upserts, [seriesAudit("reinstated", master, actor.person.id, scopeText(scope, occ, !!master.recurrence))], reinstateNotifications(data, e, occ));
  toast.success("Event reinstated", { description: e.isPersonal ? undefined : "Invited people were notified." });
  return true;
}

/** Reinstate asks the scope, defaulting to the scope that was used to cancel. */
function ReinstateDialog({ actor, master, event: e, occ, occDate, onClose }: { actor: Actor; master: CalendarEvent; event: CalendarEvent; occ: Occurrence; occDate: string | null; onClose: () => void }) {
  const data = usePrd03Data();
  const resData = useResourcesData();
  const [scope, setScope] = useState<SeriesScope>(cancelScopeOf(master, occDate));
  const [blocked, setBlocked] = useState<HoldCheck | null>(() => {
    if (master.recurrence) return null;
    const res = reinstateInSeries(master, null, undefined, "all");
    const hc = res.error ? null : reinstateHoldCheck(master, res.upserts, data.events, resData, actor, today());
    return hc?.errors.length ? hc : null;
  });
  const run = () => { const r = doReinstate(actor, master, e, occ, data, resData, occDate, master.recurrence ? scope : "all"); if (r === true) onClose(); else if (r) setBlocked(r); };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reinstate "{e.title}"?</DialogTitle>
          <DialogDescription>{master.recurrence ? "Choose which cancelled dates to bring back. Other cancelled dates stay cancelled." : "The room or equipment must still be free at the original time."}</DialogDescription>
        </DialogHeader>
        {master.recurrence && <ScopeChoice value={scope} onChange={(s) => { setScope(s); setBlocked(null); }} />}
        {blocked && (
          <ConflictBanner
            title="This resource isn't available, so the event can't be reinstated"
            items={[...blocked.errors, ...blocked.conflicts.map((c) => `${c.label} · ${format(new Date(c.start), "EEE, MMM d, h:mm a")} to ${format(new Date(c.end), "h:mm a")}`)]}
            actions={blocked.suggestions.length ? <p className="text-xs text-muted-foreground">Free times that day: {blocked.suggestions.map((x) => `${format(new Date(x.start), "h:mm a")} to ${format(new Date(x.end), "h:mm a")}`).join(", ")}. Reinstate is only possible at the original time; create a new event at a free time instead.</p> : undefined}
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep cancelled</Button>
          <Button onClick={run} disabled={!!blocked}>Reinstate</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CancelDialog({ actor, master, event: e, occ, onClose }: { actor: Actor; master: CalendarEvent; event: CalendarEvent; occ: Occurrence; onClose: () => void }) {
  const data = usePrd03Data();
  const [scope, setScope] = useState<SeriesScope>("occurrence");
  const [reason, setReason] = useState("");
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const recurring = !!master.recurrence;
  const s: SeriesScope = recurring ? scope : "all";
  const dateLabel = format(parseISO(occ.startAt), "EEE, MMM d");

  const confirm = () => {
    if (!canCancel(actor, master, occ, today()).allowed) { setError("This date has already passed, so it can't be cancelled."); return; }
    const res = cancelInSeries(master, recurring ? occ.occurrenceDate : null, s, reason);
    if (res.error) { setError(res.error); if (res.error.includes("already")) toast(res.error); return; }
    const notes = notify ? cancelNotifications(data, e, occ, s, reason) : [];
    commitEvents(res.upserts, [seriesAudit("cancelled", master, actor.person.id, `${scopeText(s, occ, recurring)}. Reason: ${reason.trim()}`)], notes);
    toast.success("Event cancelled", { description: notes.length ? `${notes.length} ${notes.length === 1 ? "person was" : "people were"} notified.` : "No one was notified." });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel "{e.title}"?</DialogTitle>
          <DialogDescription>{recurring ? "Choose which dates to cancel." : dateLabel}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          {recurring && <ScopeChoice value={scope} onChange={setScope} />}
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">Reason (shown to attendees)</Label>
            <Textarea id="cancel-reason" value={reason} onChange={(x) => { setReason(x.target.value.slice(0, 200)); setError(null); }} rows={2} placeholder="e.g. The speaker is unavailable" />
            {error && <p className="text-xs font-medium text-urgent">{error}</p>}
          </div>
          {!e.isPersonal && (
            <div className="flex items-center gap-2">
              <Switch id="cancel-notify" checked={notify} onCheckedChange={setNotify} />
              <Label htmlFor="cancel-notify" className="font-normal">Notify people</Label>
            </div>
          )}
          {notify && !e.isPersonal && (
            <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
              <p className="font-semibold text-foreground">Cancelled: {e.title} on {recurring && s !== "occurrence" ? `${dateLabel}${s === "following" ? " and later dates" : " (whole series)"}` : dateLabel}</p>
              <p className="text-muted-foreground">Reason: {reason.trim() || "…"}</p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep event</Button>
          <Button variant="destructive" onClick={confirm}>Cancel event</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function RescheduleDialog({ actor, master, event: e, occ, onClose }: { actor: Actor; master: CalendarEvent; event: CalendarEvent; occ: Occurrence; onClose: () => void }) {
  const data = usePrd03Data();
  const s0 = parseISO(occ.startAt), e0 = parseISO(occ.endAt);
  const [date, setDate] = useState(format(s0, "yyyy-MM-dd"));
  const [start, setStart] = useState(hm(s0));
  const [end, setEnd] = useState(hm(e0));
  const [note, setNote] = useState("");
  const [scope, setScope] = useState<SeriesScope>("occurrence");
  const [override, setOverride] = useState(false);
  const recurring = !!master.recurrence;
  const s: SeriesScope = recurring ? scope : "all";
  const now = today();
  const ns = new Date(`${date}T${start}:00`), ne = new Date(`${date}T${end}:00`);
  const valid = !isNaN(ns.getTime()) && ne > ns && ns > now;
  const occDate = recurring ? occ.occurrenceDate : null;
  // One date keeps that date's own changes; series scopes start from the series itself.
  const edited: CalendarEvent = { ...(s === "occurrence" ? e : master), status: master.status, startAt: valid ? ns.toISOString() : occ.startAt, endAt: valid ? ne.toISOString() : occ.endAt };
  const res = valid ? applySeriesEdit(master, edited, occDate, s, data.rsvps, { rescheduled: true }) : null;
  const others = data.events.filter((x) => !res?.upserts.some((u) => u.id === x.id));
  const resData = useResourcesData();
  const linked = !!res?.upserts.some((u) => u.location.resourceId || master.location.resourceId);
  const conflicts = res && !linked ? res.upserts.flatMap((u) => findRoomConflicts(u, others, now)) : [];
  const holdCheck = res && linked && master.status === "published" ? checkEventHolds(res.upserts, data.events, resData, actor, [master.id], now) : null;
  const holdBlocked = !!holdCheck?.errors.length;

  const confirm = () => {
    if (!res || res.error) return;
    if (!canReschedule(actor, master, occ, now).allowed) { toast("This date has already passed, so it can't be changed."); return; }
    if (holdBlocked || (conflicts.length && !override)) return;
    const target = res.upserts[res.upserts.length - 1]!;
    const notes = rescheduleNotifications(res.rsvps ?? data.rsvps, e, target.id, s === "occurrence" ? occDate : null, ns.toISOString(), note);
    const when = format(ns, "EEE, MMM d 'at' h:mm a");
    const audits = [seriesAudit("rescheduled", master, actor.person.id, `${scopeText(s, occ, recurring)} to ${when}${note.trim() ? `. Note: ${note.trim()}` : ""}`)];
    if (target.id !== master.id) audits.push(seriesAudit("split", target, actor.person.id, `continues "${master.title}" from ${format(s0, "MMM d")}`));
    if (conflicts.length) audits.push({ entityType: "event", entityId: target.id, action: "conflict_override", actorId: actor.person.id, summary: `Scheduled over a room conflict with ${conflicts.map((c) => c.event.title).join(", ")}` });
    commitEvents(res.upserts, audits, notes, res.rsvps);
    toast.success("Event rescheduled", { description: notes.length ? `${notes.length} ${notes.length === 1 ? "person who RSVP'd was" : "people who RSVP'd were"} notified. RSVPs were kept.` : "RSVPs were kept." });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reschedule "{e.title}"</DialogTitle>
          <DialogDescription>Currently {format(s0, "EEE, MMM d 'at' h:mm a")}.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1.5"><Label htmlFor="rs-date">New date</Label><Input id="rs-date" type="date" value={date} onChange={(x) => setDate(x.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="rs-start">Start</Label><Input id="rs-start" type="time" value={start} onChange={(x) => setStart(x.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="rs-end">End</Label><Input id="rs-end" type="time" value={end} onChange={(x) => setEnd(x.target.value)} /></div>
          </div>
          {!valid && <p className="text-xs font-medium text-urgent">{ns <= now ? "Choose a future date and time." : "End time must be after the start time."}</p>}
          {recurring && <ScopeChoice value={scope} onChange={setScope} />}
          <div className="space-y-1.5"><Label htmlFor="rs-note">Note (optional)</Label><Textarea id="rs-note" rows={2} value={note} onChange={(x) => setNote(x.target.value.slice(0, 200))} /></div>
          {holdCheck && holdBlocked && <ConflictBanner title="This resource isn't available" items={[...holdCheck.errors, ...holdCheck.conflicts.map((c) => `${c.label} · ${format(new Date(c.start), "EEE, MMM d, h:mm a")} to ${format(new Date(c.end), "h:mm a")}`)]} actions={holdCheck.suggestions.length ? <>{holdCheck.suggestions.map((x) => <Button key={x.start} size="sm" variant="outline" onClick={() => { setDate(format(new Date(x.start), "yyyy-MM-dd")); setStart(format(new Date(x.start), "HH:mm")); setEnd(format(new Date(x.end), "HH:mm")); }}>Free {format(new Date(x.start), "h:mm a")}</Button>)}</> : undefined} />}
          {conflicts.length > 0 && (
            <ConflictBanner
              title={override ? "Scheduling over a room conflict" : "This room is already booked"}
              items={conflicts.map((c) => `${c.event.title} · ${format(new Date(c.occ.startAt), "EEE, MMM d, h:mm a")} to ${format(new Date(c.occ.endAt), "h:mm a")}`)}
              actions={<Button size="sm" variant="outline" onClick={() => setOverride((v) => !v)}>{override ? "Undo" : "Schedule anyway"}</Button>}
            />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={confirm} disabled={!valid || holdBlocked || (conflicts.length > 0 && !override)}>Reschedule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
