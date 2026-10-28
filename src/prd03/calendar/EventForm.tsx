import { cloneElement, isValidElement, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { format } from "date-fns";
import { CircleAlert, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { cn } from "@/lib/utils";
import { useActingActor, useHomeRole } from "../HomeStateProvider";
import { commitEvent, commitEvents, deleteEvent, getPrd03Data, usePrd03Data } from "../store";
import { canCreate } from "../permissions";
import { getRoot, getUnit } from "../orgScope";
import { today } from "../dates";
import type { Actor, CalendarEvent, EventCategory, Prd03Data } from "../types";
import { CALENDAR_SOURCES, sourceFor } from "../events/categories";
import { audienceMembers } from "../events/rsvp";
import {
  auditFor, buildEvent, canCreatePersonal, canCreateShared, creatableUnitIds, diffEvent, draftFromEvent, draftTimes,
  editNotifications, findRoomConflicts, hostOptions, mayEdit, newDraft, publishNotifications, validateDraft,
  type EventDraft, type Reminder,
} from "../events/eventForm";
import { audienceText } from "./EventDrawer";
import { backOptions } from "./search";
import { AudiencePicker } from "./AudiencePicker";
import { RecurrenceEditor } from "./RecurrenceEditor";
import { RoomSelect } from "./RoomSelect";
import { getResourcesData, useResourcesData } from "../resources/store";
import { checkEventHolds, locationOptions, publishHoldCheck } from "../resources/eventHolds";
import { ConflictBanner } from "./ConflictBanner";
import { NotFound, PermissionDenied } from "./Panels";
import { Checkbox } from "@/components/ui/checkbox";
import type { Occurrence } from "../types";
import { effectiveEvent } from "../events/recurrence";
import { canSeeEvent, pickOccurrence } from "../events/visibility";
import { canDuplicate, duplicateDraft } from "../events/manage";
import { SCOPE_LABELS, applySeriesEdit, deleteInSeries, goingOrMaybe, rawOccurrence, seriesAudit, staleEdit, type SeriesScope } from "../events/series";
import { ScopeChoice } from "./SeriesActions";
import { PreviewTag } from "./PreviewTag";
import { CAPACITY_MAX, CAPACITY_MIN, goingCount } from "../events/capacity";
import { aspenDraft } from "../aspen/aspen";
import { canManageEvents } from "../events/manage";
import { Sparkles } from "lucide-react";

export function EventFormPage({ eventId, date, time, from, duplicateOf, aspen, personal: forcePersonal }: { eventId?: string | undefined; date?: string | undefined; time?: string | undefined; from?: string | undefined; duplicateOf?: string | undefined; aspen?: boolean | undefined; personal?: boolean | undefined }) {
  const actor = useActingActor();
  const [role] = useHomeRole();
  const data = usePrd03Data();
  const existing = eventId ? data.events.find((e) => e.id === eventId) : undefined;
  const back = backOptions(from);
  const backBtn = <Button asChild variant="outline" size="sm"><Link {...back}>Back to Calendar</Link></Button>;
  const title = eventId ? (existing && mayEdit(actor, existing) ? `Edit ${existing.title}` : "Edit event") : "New event";
  const [reload, setReload] = useState(0);
  // Recurring events are edited from one date; past dates are read-only.
  const occ = existing ? pickOccurrence(existing, existing.recurrence ? date : undefined, today()) : undefined;
  const pastOcc = !!existing && !!occ && new Date(occ.endAt) <= today();

  let body: ReactNode;
  if (eventId && !existing) body = <NotFound title="We couldn't find that event" action={backBtn} />;
  else if (existing && !mayEdit(actor, existing)) body = <PermissionDenied body="You don't have permission to edit this event." action={backBtn} />;
  else if (!existing && !canCreateShared(actor) && !canCreatePersonal(actor)) body = <PermissionDenied action={backBtn} />;
  else if (pastOcc) body = <PermissionDenied body="This date has already passed, so it's read-only. Open an upcoming date to make changes." action={backBtn} />;
  else {
    // Duplicate: prefill from a source the user can see and may create at its owner level.
    const src = !eventId && duplicateOf ? data.events.find((x) => x.id === duplicateOf) : undefined;
    const dup = src && !src.isPersonal && canSeeEvent(actor, src, true) && canDuplicate(actor, src).allowed ? duplicateDraft(src, today()) : undefined;
    // Aspen suggestion: unsaved prefill, only for roles that manage events.
    const fromAspen = !eventId && !dup && !!aspen && canManageEvents(actor) && canCreateShared(actor);
    const seed = dup ?? (fromAspen ? aspenDraft(actor, data, today()) : undefined);
    const personal = existing ? existing.isPersonal : seed ? false : !!forcePersonal || !canCreateShared(actor);
    body = <EventForm key={`${role}:${eventId ?? "new"}:${duplicateOf ?? ""}:${fromAspen ? "aspen" : ""}:${reload}`} seed={seed} fromAspen={fromAspen} actor={actor} data={data} existing={existing} occ={existing?.recurrence ? occ : undefined} personal={personal} date={date} time={time} from={from} onReload={() => setReload((n) => n + 1)} />;
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6">
      <Breadcrumb className="mb-4">
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link {...back}>Calendar</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{title}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {body}
    </div>
  );
}

function EventForm({ actor, data, existing, occ, personal, date, time, from, onReload, seed, fromAspen }: {
  seed?: EventDraft | undefined; fromAspen?: boolean; actor: Actor; data: Prd03Data; existing: CalendarEvent | undefined; occ: Occurrence | undefined; personal: boolean;
  date?: string | undefined; time?: string | undefined; from?: string | undefined; onReload: () => void;
}) {
  const navigate = useNavigate();
  const now = today();
  const initial = useMemo(() => (existing ? draftFromEvent(occ ? { ...effectiveEvent(existing, occ), startAt: occ.startAt, endAt: occ.endAt } : existing) : seed ?? newDraft(actor, { date: date ?? format(now, "yyyy-MM-dd"), time, personal })), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [d, setD] = useState<EventDraft>(initial);
  const set = <K extends keyof EventDraft>(k: K, v: EventDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const [showErrors, setShowErrors] = useState(false);
  const [override, setOverride] = useState(false);
  const [confirm, setConfirm] = useState<null | "publish" | "override" | "delete" | "scope-save" | "scope-delete">(null);
  const [scope, setScope] = useState<SeriesScope>("occurrence");
  const [resetOverrides, setResetOverrides] = useState(false);
  const occDate = existing?.recurrence && occ ? occ.occurrenceDate : null;
  // Stale-edit check: compare with the version loaded when the page opened (another tab may have saved since).
  const loadedAt = useRef(existing?.updatedAt);
  const [stale, setStale] = useState<null | { name: string; time: string; run: () => void }>(null);
  const guard = (run: () => void) => {
    const st = existing ? staleEdit(loadedAt.current, data.events.find((x) => x.id === existing.id), data) : null;
    if (st) { setStale({ ...st, run }); return; }
    run();
  };
  const leaving = useRef(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  const dirtyRef = useRef(dirty); dirtyRef.current = dirty && !leaving.current;
  const blocker = useBlocker({ shouldBlockFn: () => dirtyRef.current, enableBeforeUnload: () => dirtyRef.current, withResolver: true });

  const isPublished = existing?.status === "published" && !existing.isPersonal;
  const mode = personal ? "personal" : "publish";
  const currentGoing = existing ? goingCount(data, existing, occDate) : 0;
  const v = validateDraft(d, mode, data, now, currentGoing);
  const candidate = buildEvent(d, actor, "published", existing);
  const resData = useResourcesData();
  const linked = !personal && !!candidate.location.resourceId;
  // Linked resources get a hard check; free-text rooms keep the advisory banner.
  const conflicts = personal || linked ? [] : findRoomConflicts(candidate, data.events, now);
  const holdCheck = linked ? checkEventHolds([candidate], data.events, resData, actor, existing ? [existing.id] : [], now) : null;
  const holdBlocked = !!holdCheck?.errors.length;
  const members = personal ? [] : audienceMembers(data, d.audience);
  const err = (k: string) => (showErrors ? v.errors[k] : undefined);
  const { start } = draftTimes(d);
  const units = creatableUnitIds(actor);
  const root = getRoot(actor.org);
  const offices = actor.org.units.filter((u) => u.isLocation && units.includes(u.id));

  const leave = (dateStr: string) => {
    leaving.current = true; dirtyRef.current = false;
    const back = backOptions(from);
    navigate(back.to === "/calendar" || back.to === "/calendar/events" ? { ...back, search: { ...back.search, date: dateStr } } : back);
  };
  const conflictAudit = () => (override && conflicts.length ? [auditFor("conflict", candidate, actor.person.id, conflicts.map((c) => c.event.title).join(", "))] : []);

  const saveDraft = () => guard(saveDraftNow);
  const saveDraftNow = () => {
    const vd = validateDraft(d, "draft", data, now, currentGoing);
    if (Object.keys(vd.errors).length) { setShowErrors(true); return; }
    const ev = buildEvent(d, actor, "draft", existing);
    const audits = existing ? [auditFor("updated", ev, actor.person.id, diffEvent(existing, ev).join(", ") || "details"), auditFor("draft", ev, actor.person.id)] : [auditFor("created", ev, actor.person.id), auditFor("draft", ev, actor.person.id)];
    commitEvent(ev, audits);
    toast.success("Draft saved", { description: "Only you and admins who manage it can see it." });
    leave(d.date);
  };
  const tryPublish = () => {
    setShowErrors(true);
    if (Object.keys(v.errors).length || holdBlocked || (conflicts.length && !override)) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (isPublished) return guard(() => (occDate ? setConfirm("scope-save") : saveChanges()));
    guard(() => setConfirm("publish"));
  };
  const doPublish = () => {
    const ev = buildEvent(d, actor, "published", existing);
    // Re-check at the moment of publishing: a draft may have come to conflict since it was saved.
    if (!personal && ev.location.resourceId && publishHoldCheck(ev, getPrd03Data().events, getResourcesData(), actor, now).errors.length) { setConfirm(null); setShowErrors(true); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const audits = [...(existing ? [auditFor("updated", ev, actor.person.id, diffEvent(existing, ev).join(", ") || "details")] : [auditFor("created", ev, actor.person.id)]), auditFor("published", ev, actor.person.id), ...conflictAudit()];
    commitEvent(ev, audits, d.notify ? publishNotifications(data, ev) : []);
    toast.success(`Published "${ev.title}"`, { description: d.notify ? `${members.length} ${members.length === 1 ? "person" : "people"} notified.` : "No one was notified." });
    leave(d.date);
  };
  const saveChanges = () => {
    if (!existing) return;
    const ev = buildEvent(d, actor, existing.status, existing);
    const changes = diffEvent(existing, ev);
    const notes = editNotifications(data, existing, ev);
    commitEvent(ev, [auditFor("updated", ev, actor.person.id, changes.join(", ") || "details"), ...conflictAudit()], notes);
    toast.success("Changes saved", { description: notes.length ? `${notes.length} ${notes.length === 1 ? "person who RSVP'd was" : "people who RSVP'd were"} notified.` : undefined });
    leave(d.date);
  };
  /** Saves an edit to a recurring event with the chosen scope (one date, this and following, or all). */
  const saveScoped = () => {
    if (!existing || !occDate || !occ) return;
    const master = draftFromEvent(existing);
    const keys = ["title", "description", "locType", "officeId", "roomName", "resourceId", "virtualUrl", "hostPersonId"] as const;
    // For series scopes, fields left untouched keep the series value (not this date's own change).
    const merged: EventDraft = scope === "occurrence" ? d : { ...d, ...Object.fromEntries(keys.filter((k) => d[k] === initial[k]).map((k) => [k, master[k]])) };
    let edited = buildEvent(merged, actor, existing.status, existing);
    const timeSame = d.date === initial.date && d.startTime === initial.startTime && d.endTime === initial.endTime && d.allDay === initial.allDay;
    const base = rawOccurrence(existing, occDate);
    if (timeSame && scope !== "occurrence" && base) edited = { ...edited, startAt: base.startAt, endAt: base.endAt };
    const res = applySeriesEdit(existing, edited, occDate, scope, data.rsvps, { resetOverrides });
    if (res.error || !res.upserts.length) { toast(res.error ?? "Nothing changed."); return; }
    if (existing.status === "published" && !personal) {
      const hc = checkEventHolds(res.upserts, data.events, resData, actor, [existing.id], now);
      if (hc.errors.length) { toast.error("This resource isn't available", { description: [...hc.errors, ...hc.conflicts.map((c) => `${c.label} · ${format(new Date(c.start), "EEE, MMM d, h:mm a")}`)].join(" ") }); setConfirm(null); return; }
    }
    const target = res.upserts[res.upserts.length - 1]!;
    const shown = { ...effectiveEvent(existing, occ), startAt: occ.startAt, endAt: occ.endAt };
    const changes = diffEvent(shown, edited).filter((c) => scope !== "occurrence" || !["repeat", "audience", "category", "RSVP", "links"].includes(c));
    const label = SCOPE_LABELS[scope].toLowerCase();
    let notes: ReturnType<typeof editNotifications> = [];
    if (!personal && existing.status === "published") {
      if (scope === "occurrence") {
        if (changes.some((c) => c === "date" || c === "time" || c === "location"))
          notes = goingOrMaybe(data.rsvps, existing.id, occDate).map((id) => ({ recipientId: id, type: "event_changed", title: `Updated: ${edited.title}`, body: `The ${changes.filter((c) => ["date", "time", "location"].includes(c)).join(" and ")} changed for ${format(new Date(occ.startAt), "EEE, MMM d")}. Now ${format(new Date(edited.startAt), "EEE, MMM d 'at' h:mm a")}.`, link: `/calendar/events/${existing.id}` }));
      } else notes = editNotifications({ rsvps: res.rsvps ?? data.rsvps }, { ...existing, id: target.id }, target);
    }
    const audits = [seriesAudit("updated", existing, actor.person.id, `${changes.join(", ") || "details"} (${label}, from ${format(new Date(occ.startAt), "MMM d")})`), ...conflictAudit()];
    if (target.id !== existing.id) audits.push(seriesAudit("split", target, actor.person.id, `continues "${existing.title}" from ${format(new Date(occ.startAt), "MMM d")}`));
    commitEvents(res.upserts, audits, notes, res.rsvps);
    toast.success("Changes saved", { description: `${SCOPE_LABELS[scope]}.${notes.length ? ` ${notes.length} ${notes.length === 1 ? "person who RSVP'd was" : "people who RSVP'd were"} notified.` : ""}` });
    leave(d.date);
  };
  const deleteScoped = () => {
    if (!existing || !occDate) return;
    const res = deleteInSeries(existing, occDate, scope);
    if (res.deleteAll) return doDelete();
    commitEvents(res.upserts, [seriesAudit("deleted", existing, actor.person.id, SCOPE_LABELS[scope].toLowerCase())]);
    toast.success("Event deleted", { description: SCOPE_LABELS[scope] });
    leave(d.date);
  };
  const savePersonal = () => {
    setShowErrors(true);
    if (Object.keys(v.errors).length) return;
    if (existing && occDate) return guard(() => setConfirm("scope-save"));
    guard(savePersonalNow);
  };
  const savePersonalNow = () => {
    const ev = buildEvent(d, actor, "published", existing);
    commitEvent({ ...ev, ...(existing?.exceptions ? { exceptions: existing.exceptions } : {}) }, [existing ? auditFor("updated", ev, actor.person.id, diffEvent(existing, ev).join(", ") || "details") : auditFor("created", ev, actor.person.id)]);
    toast.success(existing ? "Event updated" : "Added to your calendar");
    leave(d.date);
  };
  const doDelete = () => {
    if (!existing) return;
    deleteEvent(existing.id, auditFor("deleted", existing, actor.person.id));
    toast.success("Event deleted");
    leave(format(new Date(existing.startAt), "yyyy-MM-dd"));
  };

  const errorList = Object.values(v.errors).filter(Boolean) as string[];
  const src = sourceFor((d.category || "personal") as EventCategory);

  const whenFields = (
    <>
      <div className="grid gap-3 @lg:grid-cols-3">
        <Field label="Date" error={err("date")}><Input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} /></Field>
        {!d.allDay && <Field label="Start time"><Input type="time" value={d.startTime} onChange={(e) => set("startTime", e.target.value)} /></Field>}
        {!d.allDay && <Field label="End time" error={err("endTime")}><Input type="time" value={d.endTime} onChange={(e) => set("endTime", e.target.value)} /></Field>}
      </div>
      <div className="flex items-center gap-2">
        <Switch id="allday" checked={d.allDay} onCheckedChange={(x) => set("allDay", x)} />
        <Label htmlFor="allday" className="font-normal">All day</Label>
      </div>
      {v.warnings.map((w) => <p key={w} className="text-xs text-warn">{w} You can still save it.</p>)}
      {d.date && <RecurrenceEditor value={d.recurrence} onChange={(r) => set("recurrence", r)} start={start} error={err("recurrence")} />}
    </>
  );

  return (
    <div className="@container pb-4">
      <h1 className="mb-4 text-2xl font-bold text-foreground">{existing ? "Edit event" : personal ? "New personal event" : "New event"}</h1>
      {fromAspen && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-secondary/60 px-3 py-2.5 text-sm">
          <Sparkles className="size-4 shrink-0 text-primary" />
          <span className="font-medium text-foreground">Prepared by Aspen. Review before publishing.</span>
          <span className="text-muted-foreground">Nothing is saved until you save or publish it.</span>
        </div>
      )}
      {showErrors && errorList.length > 0 && (
        <div role="alert" className="mb-4 flex gap-2.5 rounded-lg border border-urgent/30 bg-urgent-soft px-3 py-2.5 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-urgent" />
          <div><p className="font-semibold text-foreground">{personal ? "Please fix these before saving" : "This event can't be published yet"}</p>
            <ul className="mt-0.5 list-disc pl-4 text-muted-foreground">{errorList.map((m) => <li key={m}>{m}</li>)}</ul></div>
        </div>
      )}
      {holdCheck && holdBlocked && (
        <div className="mb-4">
          <ConflictBanner
            title={existing?.status === "draft" ? "This draft can't be published: the resource isn't available" : "This resource isn't available"}
            items={[...holdCheck.errors, ...holdCheck.conflicts.map((c) => `${c.label} · ${format(new Date(c.start), "EEE, MMM d, h:mm a")} to ${format(new Date(c.end), "h:mm a")}`)]}
            actions={holdCheck.suggestions.length ? <>{holdCheck.suggestions.map((s) => <Button key={s.start} size="sm" variant="outline" onClick={() => setD((p) => ({ ...p, date: format(new Date(s.start), "yyyy-MM-dd"), startTime: format(new Date(s.start), "HH:mm"), endTime: format(new Date(s.end), "HH:mm") }))}>Free {format(new Date(s.start), "h:mm a")} to {format(new Date(s.end), "h:mm a")}</Button>)}</> : undefined}
          />
        </div>
      )}
      {conflicts.length > 0 && (
        <div className="mb-4">
          <ConflictBanner
            title={override ? "Scheduling over a room conflict" : "This room is already booked"}
            items={conflicts.map((c) => `${c.event.title} · ${format(new Date(c.occ.startAt), "EEE, MMM d, h:mm a")} to ${format(new Date(c.occ.endAt), "h:mm a")}`)}
            actions={override ? <Button size="sm" variant="outline" onClick={() => setOverride(false)}>Undo</Button> : <>
              <Button size="sm" variant="outline" onClick={() => document.getElementById("sec-when")?.scrollIntoView({ behavior: "smooth" })}>Choose another time or room</Button>
              <Button size="sm" variant="outline" onClick={() => setConfirm("override")}>Schedule anyway</Button>
            </>}
          />
        </div>
      )}

      <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-6">
          {personal ? (
            <>
              <Section title="Basics">
                <Field label="Title" error={err("title")}><Input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Listing appointment" autoFocus /></Field>
              </Section>
              <div id="sec-when"><Section title="When">{whenFields}</Section></div>
              <Section title="Details">
                <Field label="Location"><Input value={d.roomName} onChange={(e) => set("roomName", e.target.value)} placeholder="Address or place" /></Field>
                <Field label="Notes"><Textarea value={d.description} onChange={(e) => set("description", e.target.value)} rows={3} /></Field>
                <Field label="Reminder">
                  <Select value={d.reminder} onValueChange={(x) => set("reminder", x as Reminder)}>
                    <SelectTrigger className="@lg:w-1/2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem><SelectItem value="10m">10 minutes before</SelectItem>
                      <SelectItem value="1h">1 hour before</SelectItem><SelectItem value="1d">1 day before</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </Section>
            </>
          ) : (
            <>
              <Section title="1. Basics">
                <Field label="Title" error={err("title")}><Input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Q4 Tax Update Training" autoFocus /></Field>
                <Field label="Category" error={err("category")}>
                  <Select value={d.category} onValueChange={(x) => set("category", x as EventCategory)}>
                    <SelectTrigger className="@lg:w-1/2" aria-label="Category"><SelectValue placeholder="Choose a category" /></SelectTrigger>
                    <SelectContent>
                      {CALENDAR_SOURCES.filter((c) => c.id !== "personal").map((c) => (
                        <SelectItem key={c.id} value={c.id}><span className="flex items-center gap-2"><span className={cn("size-2.5 rounded-full", c.dot)} />{c.label}</span></SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Description"><Textarea value={d.description} onChange={(e) => set("description", e.target.value)} rows={3} /></Field>
              </Section>
              <div id="sec-when"><Section title="2. When">{whenFields}</Section></div>
              <Section title="3. Where">
                <ToggleGroup type="single" value={d.locType} onValueChange={(x) => x && set("locType", x as EventDraft["locType"])} className="justify-start" variant="outline">
                  <ToggleGroupItem value="in_person">In person</ToggleGroupItem>
                  <ToggleGroupItem value="virtual">Virtual</ToggleGroupItem>
                  <ToggleGroupItem value="hybrid">Hybrid</ToggleGroupItem>
                </ToggleGroup>
                {d.locType !== "virtual" && (
                  <div className="grid gap-3 @lg:grid-cols-2">
                    <Field label="Location">
                      <Select value={d.resourceId || "other"} onValueChange={(x) => { const r = resData.resources.find((y) => y.id === x); setD((p) => r ? { ...p, resourceId: r.id, roomName: r.name, officeId: actor.org.units.find((u) => u.id === r.ownerUnitId)?.isLocation ? r.ownerUnitId : p.officeId } : { ...p, resourceId: "", roomName: "" }); }}>
                        <SelectTrigger aria-label="Location"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="other">Other location</SelectItem>
                          {locationOptions(resData, actor).map((o) => <SelectItem key={o.resource.id} value={o.resource.id} disabled={!o.allowed}>{o.resource.name} · {getUnit(actor.org, o.resource.ownerUnitId)?.name}{o.allowed ? "" : ` (${o.reason})`}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Office" error={err("officeId")}>
                      <Select value={d.officeId} onValueChange={(x) => setD((p) => ({ ...p, officeId: x, ...(p.resourceId ? {} : { roomName: "" }) }))}>
                        <SelectTrigger aria-label="Office"><SelectValue placeholder="Choose an office" /></SelectTrigger>
                        <SelectContent>{offices.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    {!d.resourceId && <Field label="Place or room (free text)"><RoomSelect officeId={d.officeId} value={d.roomName} onChange={(x) => set("roomName", x)} /></Field>}
                  </div>
                )}
                {d.locType !== "in_person" && <Field label="Meeting link" error={err("virtualUrl")}><Input value={d.virtualUrl} onChange={(e) => set("virtualUrl", e.target.value)} placeholder="https://" /></Field>}
              </Section>
              <Section title="4. Who">
                <Field label="Publish as">
                  <Select value={d.ownerUnitId} onValueChange={(x) => set("ownerUnitId", x)}>
                    <SelectTrigger className="@lg:w-1/2" aria-label="Publish as"><SelectValue /></SelectTrigger>
                    <SelectContent>{units.map((u) => <SelectItem key={u} value={u}>{u === root?.id ? `${getUnit(actor.org, u)?.name} (brokerage)` : getUnit(actor.org, u)?.name}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <AudiencePicker value={d.audience} onChange={(a) => set("audience", a)} data={data} error={err("audience")}
                  selectable={(id) => { const r = canCreate(actor, "event", id); return r.allowed ? null : r.reason; }} />
              </Section>
              <Section title="5. RSVP">
                <div className="flex items-center gap-2">
                  <Switch id="rsvp" checked={d.rsvpRequired} onCheckedChange={(x) => set("rsvpRequired", x)} />
                  <Label htmlFor="rsvp" className="font-normal">Require RSVP</Label>
                </div>
                {d.rsvpRequired && <Field label="RSVP deadline" error={err("rsvpDeadline")}><Input type="date" className="@lg:w-1/2" value={d.rsvpDeadline} onChange={(e) => set("rsvpDeadline", e.target.value)} /></Field>}
                <div className="flex items-center gap-2">
                  <Switch id="limit" checked={d.capacity !== undefined} onCheckedChange={(x) => set("capacity", x ? Math.max(currentGoing, 20) : undefined)} />
                  <Label htmlFor="limit" className="font-normal">Limit attendance</Label>
                  <PreviewTag />
                </div>
                {d.capacity !== undefined && (
                  <Field label="Capacity" error={v.errors["capacity"]}>
                    <Input type="number" min={CAPACITY_MIN} max={CAPACITY_MAX} step={1} className="@lg:w-1/4" aria-label="Capacity"
                      value={Number.isFinite(d.capacity) ? d.capacity : ""} onChange={(e) => set("capacity", e.target.value === "" ? NaN : Number(e.target.value))} />
                  </Field>
                )}
                {d.capacity !== undefined && !v.errors["capacity"] && <p className="text-xs text-muted-foreground">When {d.capacity} people are going, others can join a waitlist. {currentGoing ? `${currentGoing} going now.` : ""}</p>}
              </Section>
              <Section title="6. Details">
                <Field label="Host">
                  <Select value={d.hostPersonId} onValueChange={(x) => set("hostPersonId", x)}>
                    <SelectTrigger className="@lg:w-1/2" aria-label="Host"><SelectValue /></SelectTrigger>
                    <SelectContent>{hostOptions(actor, data.people).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.id === actor.person.id ? " (you)" : ""}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <div className="space-y-2">
                  <Label>Links</Label>
                  {d.links.map((l, i) => (
                    <div key={i} className="space-y-1">
                      <div className="flex gap-2">
                        <Input value={l.title} placeholder="Title" aria-label={`Link ${i + 1} title`} onChange={(e) => set("links", d.links.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                        <Input value={l.url} placeholder="https://" aria-label={`Link ${i + 1} URL`} onChange={(e) => set("links", d.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
                        <Button type="button" size="icon" variant="ghost" aria-label="Remove link" onClick={() => set("links", d.links.filter((_, j) => j !== i))}><X className="size-4" /></Button>
                      </div>
                      {err(`link${i}`) && <p className="text-xs font-medium text-urgent">{err(`link${i}`)}</p>}
                    </div>
                  ))}
                  {d.links.length < 5 && <Button type="button" size="sm" variant="outline" onClick={() => set("links", [...d.links, { title: "", url: "" }])}><Plus className="size-3.5" /> Add link</Button>}
                </div>
              </Section>
              <Section title="7. Notifications">
                <div className="flex items-center gap-2">
                  <Switch id="notify" checked={d.notify} onCheckedChange={(x) => set("notify", x)} disabled={isPublished} />
                  <Label htmlFor="notify" className="font-normal">{isPublished ? "Already published. People who RSVP'd are told if the date, time or location changes." : "Notify audience when published"}</Label>
                </div>
              </Section>
            </>
          )}
        </div>

        <aside className="order-first @3xl:order-none @3xl:sticky @3xl:top-4 @3xl:self-start">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Preview</p>
            <div className={cn("rounded-sm px-2 py-1 text-xs font-medium", src.chip)}>{d.title.trim() || "Untitled event"}</div>
            <p className="mt-3 text-sm font-medium text-foreground">{d.date ? format(start, "EEEE, MMMM d") : "No date"}</p>
            <p className="text-sm text-muted-foreground">{d.allDay ? "All day" : `${fmt(d.startTime)} to ${fmt(d.endTime)}`}</p>
            {d.recurrence && <p className="text-xs text-muted-foreground">Repeats</p>}
            <p className="mt-3 text-sm text-foreground">{personal ? "Only you" : audienceText(actor, candidate)}</p>
            {!personal && <p className="text-sm text-muted-foreground">Estimated audience: {members.length} {members.length === 1 ? "person" : "people"}</p>}
            {!personal && existing?.status === "draft" && <p className="mt-3 text-xs text-warn">Draft: not visible to attendees</p>}
          </div>
        </aside>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-wrap items-center gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        {personal && existing && <Button variant="ghost" className="text-urgent hover:text-urgent" onClick={() => setConfirm(occDate ? "scope-delete" : "delete")}><Trash2 className="size-4" /> Delete</Button>}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" asChild><Link {...backOptions(from)}>Cancel</Link></Button>
          {personal ? <Button onClick={savePersonal}>Save</Button>
            : isPublished ? <Button onClick={tryPublish}>Save changes</Button>
              : <><Button variant="outline" onClick={saveDraft}>Save draft</Button><Button onClick={tryPublish}>Publish</Button></>}
        </div>
      </div>

      <AlertDialog open={confirm === "publish"} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish "{d.title.trim()}"?</AlertDialogTitle>
            <AlertDialogDescription>
              It will be visible to {members.length} {members.length === 1 ? "person" : "people"}. {d.notify ? "Each of them will get a notification." : "No one will be notified."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={doPublish}>Publish</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirm === "override"} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Schedule over the room conflict?</AlertDialogTitle>
            <AlertDialogDescription>Both events will use the same room at the same time. This will be recorded in the event's activity history.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => setOverride(true)}>Schedule anyway</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirm === "delete"} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this event?</AlertDialogTitle>
            <AlertDialogDescription>{existing?.recurrence ? "This deletes every date in the series." : "This removes it from your calendar."} You can't undo this.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={doDelete}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirm === "scope-save" || confirm === "scope-delete"} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "scope-delete" ? "Delete which events?" : "Save changes to which events?"}</AlertDialogTitle>
            <AlertDialogDescription>This is a repeating event. You're working on {occ ? format(new Date(occ.startAt), "EEEE, MMM d") : "this date"}. Earlier dates are never changed by "This and following".</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3 text-sm">
            <ScopeChoice value={scope} onChange={setScope} />
            {confirm === "scope-save" && scope === "occurrence" && JSON.stringify([d.recurrence, d.audience, d.category]) !== JSON.stringify([initial.recurrence, initial.audience, initial.category]) && (
              <p className="text-xs text-warn">Repeat, audience and category changes only apply to the whole series or following events.</p>
            )}
            {confirm === "scope-save" && scope === "all" && existing?.exceptions?.some((x) => x.overrides && Object.keys(x.overrides).length) && (
              <Label className="flex items-center gap-2 font-normal"><Checkbox checked={resetOverrides} onCheckedChange={(x) => setResetOverrides(x === true)} /> Also reset individual changes</Label>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={confirm === "scope-delete" ? deleteScoped : saveScoped}>{confirm === "scope-delete" ? "Delete" : "Save"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!stale} onOpenChange={(o) => !o && setStale(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>This event was updated by {stale?.name} at {stale?.time}</AlertDialogTitle>
            <AlertDialogDescription>Review the changes before saving. Reload shows the latest version (your unsaved edits are dropped). Overwrite saves your version over theirs.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { leaving.current = true; dirtyRef.current = false; setStale(null); onReload(); }}>Reload</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const run = stale?.run; loadedAt.current = data.events.find((x) => x.id === existing?.id)?.updatedAt; setStale(null); run?.(); }}>Overwrite</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={blocker.status === "blocked"}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your changes to this event will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>Stay</AlertDialogCancel>
            <AlertDialogAction onClick={() => blocker.proceed?.()}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const fmt = (t: string) => (t ? format(new Date(`2026-01-01T${t}:00`), "h:mm a") : "");

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}
function Field({ label, error, children }: { label: string; error?: string | undefined; children: ReactNode }) {
  const id = useId(), errId = `${id}-err`;
  // Associate the visible label (and error) with a single input child; Select triggers carry their own aria-label.
  const field = isValidElement(children) && (children.type === Input || children.type === Textarea) ? (children as ReactElement<{ id?: string }>) : null;
  const child = field ? cloneElement(field, { id: field.props.id ?? id, ...(error ? { "aria-invalid": true, "aria-describedby": errId } : {}) } as Record<string, unknown>) : children;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={field ? (field.props.id ?? id) : undefined}>{label}</Label>
      {child}
      {error && <p id={errId} className="text-xs font-medium text-urgent">{error}</p>}
    </div>
  );
}
