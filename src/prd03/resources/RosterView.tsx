import { useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useActingActor } from "../HomeStateProvider";
import { usePrd03Data } from "../store";
import { buildActor } from "../seed";
import { addDays, startOfWeek, today } from "../dates";
import type { Resource, ShiftSlot } from "./types";
import { useResourcesData } from "./store";
import { dateKey, slotKey } from "./availability";
import { rangeTime } from "./AvailabilityViews";
import { assignCheck, autoPublishes, eligiblePeople, isDraft, rosterGaps, rosterSlots, slotState, type RosterFilter, type SlotState } from "./roster";
import { rosterAddSlot, rosterAssign, rosterCancel, rosterHeadcount, rosterPublish, rosterRemove, rosterUnpublish, setAutoPublish } from "./rosterActions";

const stateClass: Record<SlotState, string> = {
  draft: "border-dashed border-border bg-muted text-muted-foreground", cancelled: "border-border bg-muted text-muted-foreground line-through",
  past: "border-border bg-card text-muted-foreground", full: "border-ok bg-ok-soft text-foreground", "partly filled": "border-info bg-info-soft text-foreground",
  open: "border-border bg-card text-foreground", "unfilled soon": "border-urgent bg-urgent-soft text-foreground",
};
const fmtDay = (s: string) => new Date(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Unable to update roster.");

export function RosterView({ resource }: { resource: Resource }) {
  const actor = useActingActor(), data = useResourcesData(), prd = usePrd03Data();
  const [view, setView] = useState<"week" | "month">("week"), [date, setDate] = useState(today());
  const [filter, setFilter] = useState<RosterFilter>("all"), [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]), [notify, setNotify] = useState(false);
  const [oneOff, setOneOff] = useState({ date: dateKey(addDays(today(), 1)), start: "09:00", end: "12:00", headcount: 1 });
  const slots = rosterSlots(resource, data, filter, actor, prd), gaps = rosterGaps(resource, data);
  const drafts = data.shifts.filter((s) => s.resourceId === resource.id && isDraft(s));
  const name = (id: string) => prd.people.find((p) => p.id === id)?.name ?? id;
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i)) : (() => { const first = new Date(date.getFullYear(), date.getMonth(), 1); return Array.from({ length: new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() }, (_, i) => addDays(first, i)); })();
  const move = (dir: number) => { const d = new Date(date); if (view === "month") { d.setDate(1); d.setMonth(d.getMonth() + dir); } else d.setDate(d.getDate() + 7 * dir); setDate(d); };
  const publish = (keys: string[]) => { try { const n = rosterPublish(keys, actor, notify, prd); setPicked([]); toast.success(`${n} ${n === 1 ? "slot" : "slots"} published`); } catch (e) { err(e); } };
  const chip = (s: ShiftSlot) => { const st = slotState(s), filled = new Set(s.assignedPersonIds).size, key = slotKey(s);
    return <div key={key} className={`rounded-md border p-2 text-xs ${stateClass[st]}`}>
      <div className="flex items-start gap-1.5">{isDraft(s) && <Checkbox aria-label={`Select draft ${fmtDay(s.start)} ${rangeTime(s.start, s.end)}`} checked={picked.includes(key)} onCheckedChange={(v) => setPicked((p) => v ? [...p, key] : p.filter((k) => k !== key))} />}
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(key)} aria-label={`Open roster ${fmtDay(s.start)} ${rangeTime(s.start, s.end)}`}>
          <span className="block font-semibold">{rangeTime(s.start, s.end)}</span>
          <span className="block">{filled} filled · {Math.max(0, s.headcount - filled)} needed</span>
          <span className="block capitalize text-muted-foreground">{st}</span>
          {view === "week" && s.assignedPersonIds.map((id) => <span key={id} className="block truncate">{name(id)}</span>)}
        </button></div></div>; };
  return <section aria-label="Roster" className="space-y-5">
    <div className="flex flex-wrap items-center gap-4 border-y border-border py-3">
      <div className="flex items-center gap-2"><Switch id="auto-publish" checked={autoPublishes(resource)} onCheckedChange={(v) => { try { setAutoPublish(resource.id, v, actor); } catch (e) { err(e); } }} /><Label htmlFor="auto-publish">New schedule slots are published automatically</Label></div>
      <div className="ml-auto flex flex-wrap items-center gap-2"><div className="flex items-center gap-2"><Checkbox id="notify-open" checked={notify} onCheckedChange={(v) => setNotify(v === true)} /><Label htmlFor="notify-open" className="text-xs">Notify eligible people that new shifts are open</Label></div>
        <Button size="sm" variant="outline" disabled={!picked.length} onClick={() => publish(picked)}>Publish selected ({picked.length})</Button>
        <Button size="sm" disabled={!drafts.length} onClick={() => publish(drafts.map(slotKey))}>Publish all drafts ({drafts.length})</Button></div>
    </div>
    <section aria-label="Coverage gaps" className="space-y-2"><h2 className="text-sm font-semibold">Coverage gaps</h2>
      {gaps.length ? <ul className="divide-y divide-border">{gaps.map((s) => <li key={slotKey(s)} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{fmtDay(s.start)} · {rangeTime(s.start, s.end)} · {s.headcount - new Set(s.assignedPersonIds).size} of {s.headcount} needed</span><Button size="sm" variant="outline" onClick={() => { setDate(new Date(s.start)); setSelected(slotKey(s)); }}>Fill</Button></li>)}</ul> : <p className="text-xs text-muted-foreground">No upcoming coverage gaps</p>}
    </section>
    <div className="flex flex-wrap items-center gap-3">
      <Tabs value={view} onValueChange={(v) => setView(v === "month" ? "month" : "week")}><TabsList><TabsTrigger value="week">Week</TabsTrigger><TabsTrigger value="month">Month</TabsTrigger></TabsList></Tabs>
      <Select value={filter} onValueChange={(v) => setFilter(v as RosterFilter)}><SelectTrigger className="w-48" aria-label="Roster filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All slots</SelectItem><SelectItem value="gaps">Needs coverage</SelectItem><SelectItem value="unit">My unit's people</SelectItem></SelectContent></Select>
      <div className="ml-auto flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Previous roster period" onClick={() => move(-1)}><ChevronLeft className="size-4" /></Button><span className="text-sm font-semibold">{view === "month" ? date.toLocaleDateString("en-US", { month: "long", year: "numeric" }) : `Week of ${startOfWeek(date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}</span><Button variant="outline" size="icon" aria-label="Next roster period" onClick={() => move(1)}><ChevronRight className="size-4" /></Button><Button variant="ghost" size="sm" onClick={() => setDate(today())}>Today</Button></div>
    </div>
    <div className={`grid gap-2 ${view === "week" ? "sm:grid-cols-2 xl:grid-cols-7" : "grid-cols-2 sm:grid-cols-4 xl:grid-cols-7"}`}>
      {days.map((d) => { const list = slots.filter((s) => dateKey(new Date(s.start)) === dateKey(d)).sort((a, b) => a.start.localeCompare(b.start));
        return <div key={dateKey(d)} className="min-w-0 border-t border-border py-2"><h3 className={`mb-2 text-xs font-semibold ${dateKey(d) === dateKey(today()) ? "text-primary" : ""}`}>{d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</h3><div className="space-y-2">{list.map(chip)}{!list.length && <p className="text-xs text-muted-foreground">No slots</p>}</div></div>; })}
    </div>
    <section aria-label="Add a one-off slot" className="space-y-2 border-t border-border pt-4"><h2 className="text-sm font-semibold">Add a one-off slot</h2>
      <div className="flex flex-wrap items-end gap-2"><Input type="date" aria-label="One-off date" className="w-40" value={oneOff.date} onChange={(e) => setOneOff({ ...oneOff, date: e.target.value })} /><Input type="time" aria-label="One-off start" className="w-28" value={oneOff.start} onChange={(e) => setOneOff({ ...oneOff, start: e.target.value })} /><Input type="time" aria-label="One-off end" className="w-28" value={oneOff.end} onChange={(e) => setOneOff({ ...oneOff, end: e.target.value })} /><Input type="number" min={1} aria-label="One-off headcount" className="w-20" value={oneOff.headcount} onChange={(e) => setOneOff({ ...oneOff, headcount: Number(e.target.value) })} />
        <Button variant="outline" onClick={() => { try { rosterAddSlot(resource.id, new Date(`${oneOff.date}T${oneOff.start}:00`).toISOString(), new Date(`${oneOff.date}T${oneOff.end}:00`).toISOString(), oneOff.headcount, actor); toast.success("Slot added"); } catch (e) { err(e); } }}>Add slot</Button></div>
    </section>
    <RosterPanel resource={resource} slotId={selected} onClose={() => setSelected(null)} />
  </section>;
}

function RosterPanel({ resource, slotId, onClose }: { resource: Resource; slotId: string | null; onClose: () => void }) {
  const actor = useActingActor(), data = useResourcesData(), prd = usePrd03Data();
  const slot = data.shifts.find((s) => slotKey(s) === slotId);
  const [personId, setPersonId] = useState(""), [override, setOverride] = useState(""), [headcount, setHeadcountValue] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<null | { kind: "remove"; personId: string } | { kind: "cancel" }>(null), [reason, setReason] = useState("");
  const name = (id: string) => prd.people.find((p) => p.id === id)?.name ?? id;
  const candidates = eligiblePeople(resource, prd).filter((p) => !slot?.assignedPersonIds.includes(p.id));
  const check = slot && personId ? assignCheck(resource, slot, data, buildActor(prd, personId)) : null;
  const key = slot ? slotKey(slot) : "";
  const done = (msg: string) => { toast.success(msg); setOverride(""); setReason(""); setConfirm(null); };
  const active = (slot?.assignments ?? []).filter((a) => !a.releasedAt);
  return <Sheet open={!!slotId} onOpenChange={(o) => { if (!o) { onClose(); setPersonId(""); setHeadcountValue(null); } }}><SheetContent className="w-full overflow-y-auto sm:max-w-md"><SheetHeader className="text-left"><SheetTitle>Roster</SheetTitle><SheetDescription>{slot ? `${fmtDay(slot.start)} · ${rangeTime(slot.start, slot.end)}` : "This slot is unavailable."}</SheetDescription></SheetHeader>
    {slot && <div className="mt-6 space-y-5 text-sm">
      <p><span className="font-semibold capitalize">{slotState(slot)}</span> · {new Set(slot.assignedPersonIds).size} of {slot.headcount} filled</p>
      <div><h3 className="mb-2 font-semibold">Assigned people</h3>{slot.assignedPersonIds.length ? <ul className="space-y-2">{slot.assignedPersonIds.map((id) => { const a = active.find((x) => x.personId === id); return <li key={id} className="flex items-start justify-between gap-2"><div><p className="font-medium">{name(id)}</p><p className="text-xs text-muted-foreground">{a ? `Signed up ${new Date(a.signedUpAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${a.actorId === id ? "self sign-up" : `added by ${name(a.actorId)}`}${a.overrideReason ? ` · override: ${a.overrideReason}` : ""}` : "Existing assignment"}</p></div>{slot.status !== "cancelled" && <Button size="sm" variant="outline" onClick={() => { setReason(""); setConfirm({ kind: "remove", personId: id }); }}>Remove</Button>}</li>; })}</ul> : <p className="text-muted-foreground">No one assigned.</p>}</div>
      {slot.status !== "cancelled" && !isDraft(slot) && <div className="space-y-2 border-t border-border pt-4"><h3 className="font-semibold">Assign a person</h3>
        <Select value={personId} onValueChange={(v) => { setPersonId(v); setOverride(""); }}><SelectTrigger aria-label="Person to assign"><SelectValue placeholder="Choose an eligible person" /></SelectTrigger><SelectContent>{candidates.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
        {check && !check.allowed && <p role="status" className="text-xs text-warn">{check.reason}</p>}
        {check?.needsHeadcount && <Button size="sm" variant="outline" onClick={() => { try { rosterHeadcount(key, slot.headcount + 1, actor); done("Headcount raised"); } catch (e) { err(e); } }}>Raise headcount to {slot.headcount + 1}</Button>}
        {check?.overridable && <Textarea aria-label="Override reason" placeholder="Reason for override (required)" value={override} onChange={(e) => setOverride(e.target.value)} />}
        {check && (check.allowed || check.overridable) && <Button size="sm" disabled={!check.allowed && !override.trim()} onClick={() => { try { rosterAssign(key, buildActor(prd, personId), actor, override); setPersonId(""); done("Person assigned"); } catch (e) { err(e); } }}>{check.allowed ? "Assign" : "Override and assign"}</Button>}
      </div>}
      {slot.status !== "cancelled" && <div className="flex flex-wrap items-end gap-2 border-t border-border pt-4"><div><Label htmlFor="slot-headcount" className="text-xs">Headcount (this slot)</Label><Input id="slot-headcount" type="number" min={Math.max(1, new Set(slot.assignedPersonIds).size)} className="w-24" value={headcount ?? slot.headcount} onChange={(e) => setHeadcountValue(Number(e.target.value))} /></div><Button size="sm" variant="outline" disabled={headcount === null || headcount === slot.headcount} onClick={() => { try { rosterHeadcount(key, headcount ?? slot.headcount, actor); setHeadcountValue(null); done("Headcount updated"); } catch (e) { err(e); } }}>Save headcount</Button></div>}
      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        {isDraft(slot) && <Button size="sm" onClick={() => { try { rosterPublish([key], actor, false, prd); done("Slot published"); } catch (e) { err(e); } }}>Publish</Button>}
        {!isDraft(slot) && slot.status !== "cancelled" && <Button size="sm" variant="outline" disabled={slot.assignedPersonIds.length > 0} title={slot.assignedPersonIds.length ? "Unpublish is blocked: people are assigned." : undefined} onClick={() => { try { rosterUnpublish(key, actor); done("Slot unpublished"); } catch (e) { err(e); } }}>Unpublish</Button>}
        {slot.status !== "cancelled" && <Button size="sm" variant="destructive" onClick={() => { setReason(""); setConfirm({ kind: "cancel" }); }}>Cancel slot</Button>}
      </div>
      {!isDraft(slot) && slot.assignedPersonIds.length > 0 && slot.status !== "cancelled" && <p className="text-xs text-muted-foreground">Unpublish is blocked while people are assigned.</p>}
    </div>}
    <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}><DialogContent><DialogHeader><DialogTitle>{confirm?.kind === "cancel" ? "Cancel this slot?" : `Remove ${confirm?.kind === "remove" ? name(confirm.personId) : ""}?`}</DialogTitle><DialogDescription>{confirm?.kind === "cancel" ? "Assigned people are notified and the slot closes for sign-up." : "They are notified and the spot reopens."}</DialogDescription></DialogHeader>
      <Textarea aria-label={confirm?.kind === "cancel" ? "Cancellation reason" : "Removal reason"} placeholder={confirm?.kind === "cancel" ? "Reason (required)" : "Reason (optional)"} value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirm(null)}>Back</Button><Button variant="destructive" disabled={confirm?.kind === "cancel" && !reason.trim()} onClick={() => { try { if (confirm?.kind === "cancel") { rosterCancel(key, actor, reason); done("Slot cancelled"); } else if (confirm?.kind === "remove") { rosterRemove(key, confirm.personId, name(confirm.personId), actor, reason); done("Person removed"); } } catch (e) { err(e); } }}>{confirm?.kind === "cancel" ? "Cancel slot" : "Remove"}</Button></div>
    </DialogContent></Dialog>
  </SheetContent></Sheet>;
}
