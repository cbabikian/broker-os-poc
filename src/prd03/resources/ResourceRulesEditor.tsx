import { useEffect, useMemo, useState } from "react";
import { Link, useBlocker } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useActingActor } from "../HomeStateProvider";
import { usePrd03Data } from "../store";
import { RecurrenceEditor } from "../calendar/RecurrenceEditor";
import { today } from "../dates";
import { useResourcesData } from "./store";
import { useResourcesWithHolds } from "./useHolds";
import type { Resource, ShiftSlot, ShiftTemplate } from "./types";
import { BookingRules } from "./ReservationControls";
import { ShiftRulesSummary } from "./ShiftControls";
import { dateKey, detailSearch, slotKey } from "./availability";
import { copyToWeekdays, hoursByDay, hoursFromDays, hoursText, planSlots, previewWeeks, ruleImpact, SLOT_STEPS, templateText, validateOpenRules, validateShiftRules, WEEKDAYS, type DayHours } from "./rules";
import { saveRules } from "./rulesActions";
import { withOpenRules, withShiftRules } from "./seed";

const Help = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;
const num = (v: string) => (v === "" ? NaN : Number(v));
const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function ResourceRulesEditor({ resource }: { resource: Resource }) {
  const actor = useActingActor(), data = useResourcesWithHolds(), prd = usePrd03Data();
  const initial = useMemo(() => withShiftRules(withOpenRules({ ...resource, templates: resource.templates ?? [] })), [resource]);
  const [value, setValue] = useState<Resource>(initial), [days, setDays] = useState<DayHours[]>(() => hoursByDay(initial));
  const [oneOffs, setOneOffs] = useState<ShiftSlot[]>([]), [errors, setErrors] = useState<string[]>([]), [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState<ShiftTemplate | null>(null), [oneOff, setOneOff] = useState({ date: dateKey(today()), start: "09:00", end: "12:00", headcount: 1 });
  const reset = () => { setValue(initial); setDays(hoursByDay(initial)); setOneOffs([]); setErrors([]); };
  useEffect(reset, [initial]);
  const open = resource.reservationType === "open";
  const draft: Resource = open ? { ...value, hours: hoursFromDays(days) } : value;
  const dirty = JSON.stringify(draft) !== JSON.stringify({ ...initial, ...(open ? { hours: hoursFromDays(hoursByDay(initial)) } : {}) }) || oneOffs.length > 0;
  useBlocker({ shouldBlockFn: () => dirty && !window.confirm("Discard unsaved rule changes?"), enableBeforeUnload: dirty });
  const withOneOffs = { ...data, shifts: [...data.shifts, ...oneOffs] };
  const impact = ruleImpact(resource, draft, withOneOffs);
  const plan = open ? null : planSlots(draft, withOneOffs);
  const person = (id: string) => prd.people.find((p) => p.id === id)?.name ?? id;
  const o = draft.openRules!, s = draft.shiftRules!;
  const setOpen = (p: Partial<typeof o>) => setValue((v) => ({ ...v, openRules: { ...v.openRules!, ...p } }));
  const setShift = (p: Partial<typeof s>) => setValue((v) => ({ ...v, shiftRules: { ...v.shiftRules!, ...p } }));
  const setDay = (i: number, p: Partial<DayHours>) => setDays((ds) => ds.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const review = () => { const e = open ? validateOpenRules(draft) : validateShiftRules(draft, withOneOffs); setErrors(e); if (!e.length) setConfirm(true); };
  const save = () => { try { saveRules(draft, actor, oneOffs); setOneOffs([]); setConfirm(false); toast.success("Rules saved"); } catch (e) { setConfirm(false); setErrors([e instanceof Error ? e.message : "Unable to save rules."]); } };
  const field = (id: string, label: string, help: string, val: number | string, on: (v: string) => void, extra: Record<string, unknown> = {}) => <div className="space-y-1"><Label htmlFor={id}>{label}</Label><Input id={id} type="number" min={0} value={Number.isNaN(val) ? "" : val} onChange={(e) => on(e.target.value)} {...extra} /><Help>{help}</Help></div>;
  const templates = draft.templates ?? [];
  const saveTemplate = (t: ShiftTemplate) => { setValue((v) => ({ ...v, templates: (v.templates ?? []).some((x) => x.id === t.id) ? v.templates!.map((x) => (x.id === t.id ? t : x)) : [...(v.templates ?? []), t] })); setEditing(null); };

  return <section className="space-y-6" aria-label="Resource rules">
    {open ? <>
      <div className="space-y-3"><h2 className="font-semibold">Available hours</h2><Help>When people can book. Closed days can't be booked.</Help>
        {days.map((d, i) => <div key={i} className="flex flex-wrap items-center gap-3"><label className="flex w-32 items-center gap-2 text-sm"><Checkbox checked={d.open} onCheckedChange={(c) => setDay(i, { open: !!c })} aria-label={`${WEEKDAYS[i]} open`} />{WEEKDAYS[i]}</label>{d.open ? <><Input type="time" className="w-32" aria-label={`${WEEKDAYS[i]} start`} value={d.opens} onChange={(e) => setDay(i, { opens: e.target.value })} /><span className="text-sm text-muted-foreground">to</span><Input type="time" className="w-32" aria-label={`${WEEKDAYS[i]} end`} value={d.closes} onChange={(e) => setDay(i, { closes: e.target.value })} />{i === 1 && <Button type="button" variant="ghost" size="sm" onClick={() => setDays((ds) => copyToWeekdays(ds, 1))}>Copy to all weekdays</Button>}</> : <span className="text-sm text-muted-foreground">Closed</span>}</div>)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1"><Label>Slot step</Label><Select value={String(draft.slotStep ?? 30)} onValueChange={(v) => setValue((x) => ({ ...x, slotStep: Number(v) }))}><SelectTrigger aria-label="Slot step"><SelectValue /></SelectTrigger><SelectContent>{SLOT_STEPS.map((n) => <SelectItem key={n} value={String(n)}>{n} minutes</SelectItem>)}</SelectContent></Select><Help>Bookings start and end on these steps.</Help></div>
        <div className="space-y-1"><Label htmlFor="rule-window">How far ahead can people book</Label><div className="flex items-center gap-3"><Input id="rule-window" type="number" min={1} className="w-28" disabled={o.advanceBookingDays === null} value={o.advanceBookingDays ?? ""} onChange={(e) => setOpen({ advanceBookingDays: num(e.target.value) })} /><span className="text-sm">days</span><label className="flex items-center gap-2 text-sm"><Checkbox checked={o.advanceBookingDays === null} onCheckedChange={(c) => setOpen({ advanceBookingDays: c ? null : 14 })} />No limit</label></div></div>
        {field("rule-min", "Minimum duration (minutes)", "Shortest booking allowed.", o.minDurationMinutes, (v) => setOpen({ minDurationMinutes: num(v) }))}
        {field("rule-max", "Maximum duration (minutes)", "Longest booking allowed; must fit in a day's hours.", o.maxDurationMinutes, (v) => setOpen({ maxDurationMinutes: num(v) }))}
        {field("rule-active", "Maximum active bookings per person", "Upcoming bookings one person may hold at once.", o.maxActivePerPerson, (v) => setOpen({ maxActivePerPerson: num(v) }))}
        {field("rule-notice", "Cancellation notice (hours)", "Bookers must cancel this far ahead. Managers may always override.", o.cancellationNoticeHours, (v) => setOpen({ cancellationNoticeHours: num(v) }))}
      </div>
      <div className="rounded-md border border-border bg-secondary/40 p-4"><h3 className="text-sm font-semibold">How people will see it</h3><BookingRules resource={draft} /><p className="mt-1 text-sm text-muted-foreground">{hoursText(draft)}</p></div>
    </> : <>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("rule-signup", "How far ahead slots open (days)", "People can sign up this many days before a shift.", s.signUpWindowDays, (v) => setShift({ signUpWindowDays: num(v) }))}
        <div className="space-y-1"><Label htmlFor="rule-limit">Per-person limit</Label><div className="flex gap-2"><Input id="rule-limit" type="number" min={1} className="w-24" value={Number.isNaN(s.perPersonLimit.count) ? "" : s.perPersonLimit.count} onChange={(e) => setShift({ perPersonLimit: { ...s.perPersonLimit, count: num(e.target.value) } })} /><Select value={s.perPersonLimit.period} onValueChange={(p) => setShift({ perPersonLimit: { ...s.perPersonLimit, period: p as "week" | "month" } })}><SelectTrigger aria-label="Limit period" className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="week">per week</SelectItem><SelectItem value="month">per month</SelectItem></SelectContent></Select></div><Help>Shifts one person may hold in the period.</Help></div>
        {field("rule-hours", "Maximum hours per period (optional)", "Leave blank for no hour cap.", s.maxHoursPerPeriod ?? NaN, (v) => setValue((x) => { const { maxHoursPerPeriod: _m, ...rest } = x.shiftRules!; return { ...x, shiftRules: v === "" ? rest : { ...rest, maxHoursPerPeriod: Number(v) } }; }))}
        {field("rule-release", "Release notice (hours)", "People must release a shift this far ahead.", s.releaseNoticeHours, (v) => setShift({ releaseNoticeHours: num(v) }))}
      </div>
      <div className="rounded-md border border-border bg-secondary/40 p-4"><h3 className="text-sm font-semibold">How people will see it</h3><ShiftRulesSummary resource={draft} /></div>
      <div className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Schedule templates</h2><Button type="button" size="sm" variant="outline" onClick={() => setEditing({ id: crypto.randomUUID(), name: "", start: "09:00", end: "12:00", headcount: 2, recurrence: { freq: "weekly", byWeekday: [1, 2, 3, 4, 5] }, effectiveFrom: dateKey(today()) })}><Plus className="size-4" />Add template</Button></div>
        <Help>Slots are generated 8 weeks ahead. Editing or removing a template only changes future slots nobody has signed up for.</Help>
        {templates.length ? <ul className="divide-y divide-border border-y border-border">{templates.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><div><p className="text-sm font-medium">{t.name || "Untitled"}</p><p className="text-xs text-muted-foreground">{templateText(t)}</p></div><div className="flex gap-1"><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(t)}>Edit</Button><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${t.name}`} onClick={() => setValue((v) => ({ ...v, templates: v.templates!.filter((x) => x.id !== t.id) }))}><Trash2 className="size-4" /></Button></div></li>)}</ul> : <p className="text-sm text-muted-foreground">No templates yet. Existing slots stay as they are.</p>}
      </div>
      <div className="space-y-2"><h2 className="font-semibold">Add a one-off slot</h2><div className="flex flex-wrap items-end gap-2"><Input type="date" aria-label="One-off date" className="w-40" value={oneOff.date} onChange={(e) => setOneOff({ ...oneOff, date: e.target.value })} /><Input type="time" aria-label="One-off start" className="w-32" value={oneOff.start} onChange={(e) => setOneOff({ ...oneOff, start: e.target.value })} /><Input type="time" aria-label="One-off end" className="w-32" value={oneOff.end} onChange={(e) => setOneOff({ ...oneOff, end: e.target.value })} /><Input type="number" min={1} aria-label="One-off headcount" className="w-20" value={oneOff.headcount} onChange={(e) => setOneOff({ ...oneOff, headcount: Number(e.target.value) })} /><Button type="button" variant="outline" onClick={() => { const st = new Date(`${oneOff.date}T${oneOff.start}:00`), en = new Date(`${oneOff.date}T${oneOff.end}:00`); if (!(en > st) || st < today() || !(oneOff.headcount >= 1)) { setErrors(["One-off slot needs a future date, start before end and a headcount of at least 1."]); return; } setErrors([]); setOneOffs((xs) => [...xs, { resourceId: resource.id, start: st.toISOString(), end: en.toISOString(), headcount: oneOff.headcount, assignedPersonIds: [], status: "active", manual: true }]); }}>Add slot</Button></div>{oneOffs.map((x) => <p key={x.start} className="text-xs text-muted-foreground">New one-off: {fmt(x.start)} · {x.headcount} people</p>)}</div>
      <div className="space-y-2"><h2 className="font-semibold">Next four weeks</h2><div className="grid grid-cols-7 gap-1 text-xs">{previewWeeks(draft, withOneOffs).map(({ date, slots }) => <div key={dateKey(date)} className="min-h-14 rounded border border-border p-1"><p className="text-muted-foreground">{date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })}</p>{slots.map((x) => <p key={slotKey(x)} className="truncate">{new Date(x.start).toLocaleTimeString("en-US", { hour: "numeric" })} · {new Set(x.assignedPersonIds).size}/{x.headcount}</p>)}</div>)}</div></div>
      {plan && plan.kept.length > 0 && <div className="space-y-1 border-l-2 border-warn pl-3"><h3 className="text-sm font-semibold">Kept because people are signed up</h3>{plan.kept.map((k) => <Link key={slotKey(k)} className="block text-sm underline" to="/calendar/resources/$resourceId" params={{ resourceId: resource.id }} search={detailSearch({ slot: slotKey(k), date: dateKey(new Date(k.start)), view: "week" })}>{fmt(k.start)} · {k.assignedPersonIds.map(person).join(", ")}</Link>)}</div>}
    </>}
    {errors.map((e) => <p key={e} role="alert" className="text-sm text-urgent">{e}</p>)}
    <div className="flex justify-end gap-3 border-t border-border pt-5"><Button type="button" variant="outline" disabled={!dirty} onClick={reset}>Cancel</Button><Button type="button" disabled={!dirty} onClick={review}>Save rules</Button></div>
    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent><DialogHeader><DialogTitle>Save rules?</DialogTitle><DialogDescription>{impact.length ? `${impact.length} existing ${impact.length === 1 ? "reservation or shift no longer meets" : "reservations or shifts no longer meet"} these rules. They stay as booked.` : "No existing reservations or shifts are affected."} New rules apply immediately to new bookings and sign-ups.</DialogDescription></DialogHeader>{impact.slice(0, 5).map((i) => <p key={i.id} className="text-sm">{fmt(i.start)} · {i.people.map(person).join(", ")} · <span className="text-muted-foreground">{i.reasons.join(", ")}</span></p>)}<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirm(false)}>Back</Button><Button onClick={save}>Save rules</Button></div></DialogContent></Dialog>
    {editing && <TemplateDialog template={editing} onClose={() => setEditing(null)} onSave={saveTemplate} />}
  </section>;
}

function TemplateDialog({ template, onClose, onSave }: { template: ShiftTemplate; onClose: () => void; onSave: (t: ShiftTemplate) => void }) {
  const [t, setT] = useState(template);
  const start = new Date(`${t.effectiveFrom || dateKey(today())}T00:00:00`);
  return <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Schedule template</DialogTitle><DialogDescription>Slots are created from this pattern.</DialogDescription></DialogHeader>
    <div className="space-y-3"><div className="space-y-1"><Label htmlFor="tpl-name">Name</Label><Input id="tpl-name" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></div>
      <div className="flex flex-wrap gap-2"><div className="space-y-1"><Label htmlFor="tpl-start">Start</Label><Input id="tpl-start" type="time" value={t.start} onChange={(e) => setT({ ...t, start: e.target.value })} /></div><div className="space-y-1"><Label htmlFor="tpl-end">End</Label><Input id="tpl-end" type="time" value={t.end} onChange={(e) => setT({ ...t, end: e.target.value })} /></div><div className="space-y-1"><Label htmlFor="tpl-head">Headcount</Label><Input id="tpl-head" type="number" min={1} className="w-24" value={t.headcount} onChange={(e) => setT({ ...t, headcount: Number(e.target.value) })} /></div></div>
      <div className="flex flex-wrap gap-2"><div className="space-y-1"><Label htmlFor="tpl-from">Effective from</Label><Input id="tpl-from" type="date" value={t.effectiveFrom} onChange={(e) => setT({ ...t, effectiveFrom: e.target.value })} /></div><div className="space-y-1"><Label htmlFor="tpl-until">Until (optional)</Label><Input id="tpl-until" type="date" value={t.effectiveUntil ?? ""} onChange={(e) => setT({ ...t, effectiveUntil: e.target.value || undefined })} /></div></div>
      <RecurrenceEditor value={t.recurrence} start={start} onChange={(recurrence) => setT({ ...t, recurrence })} />
    </div>
    <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onSave({ ...t, name: t.name.trim() })}>Done</Button></div></DialogContent></Dialog>;
}
