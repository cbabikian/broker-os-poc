import { useState, type ReactNode } from "react";
import { format, formatDistance, parseISO } from "date-fns";
import { AlertCircle, Ban, CalendarPlus, Check, Clock, FileText, Link2, Lock, MapPin, Pencil, Repeat, Users, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { Actor, CalendarEvent, Occurrence, RsvpStatus } from "../types";
import { getUnit } from "../orgScope";
import { can, roleCan } from "../permissions";
import { Link } from "@tanstack/react-router";
import { today } from "../dates";
import { addNotification, usePrd03Data } from "../store";
import { saveRsvpWithCapacity } from "../events/rsvpActions";
import { capacityLine, capacityState, waitlistPosition } from "../events/capacity";
import { PreviewTag } from "./PreviewTag";
import { sourceFor } from "../events/categories";
import { locationText } from "../events/visibility";
import { RSVP_LABELS, deriveRoster, mayManageAttendance, mayRsvp, resolveRsvp, rosterCounts, rsvpLock, shouldNotifyHost } from "../events/rsvp";
import { buildIcs, downloadFile } from "../events/ics";
import { attachmentsFor } from "../events/seedRsvps";
import { audienceText, recurrenceSummary } from "./EventDrawer";
import { PersonAvatar } from "./PersonAvatar";
import { AuditTimeline } from "./AuditTimeline";
import { Roster } from "./Roster";
import { useResourcesData } from "../resources/store";
import { resourceItem } from "../resources/types";
import { SeriesActions } from "./SeriesActions";
import { currentOccurrence, effectiveEvent, recentlyRescheduled } from "../events/series";

const tm = (iso: string) => format(parseISO(iso), "h:mm a");

export function EventDetail({ actor, event: eventProp, occ: occProp, headerAction, from, initialTab }: { actor: Actor; event: CalendarEvent; occ: Occurrence; headerAction?: ReactNode; from?: string | undefined; initialTab?: "details" | "roster" | "activity" | undefined }) {
  const data = usePrd03Data();
  // Always show the latest saved version (a cancel or reschedule may have just happened in this view).
  const master = data.events.find((x) => x.id === eventProp.id);
  const fresh = master && (master.recurrence
    ? currentOccurrence(master, occProp.occurrenceDate)
    : { ...occProp, startAt: master.startAt, endAt: master.endAt, ...(master.rescheduledAt ? { rescheduledAt: master.rescheduledAt } : {}) });
  const occ = fresh ?? occProp;
  const e = master && fresh ? effectiveEvent(master, fresh) : eventProp;
  const src = sourceFor(e.category);
  const host = data.people.find((p) => p.id === e.hostPersonId);
  const occDate = e.recurrence ? occ.occurrenceDate : null;
  const occLabel = format(parseISO(occ.startAt), "EEE, MMM d");
  const roster = deriveRoster(data, e, occDate);
  const counts = rosterCounts(roster);
  const cap = capacityState(data, e, occDate);
  const manage = mayManageAttendance(actor, e);
  const now = today();
  const ended = new Date(occ.endAt) <= now;
  const resourcesData = useResourcesData();
  const loc = e.location;
  const officeName = loc.officeId ? getUnit(actor.org, loc.officeId)?.name : undefined;
  const linkedResource = loc.resourceId ? resourcesData.resources.find((r) => r.id === loc.resourceId) : undefined;
  const audit = data.auditLog.filter((a) => a.entityType === "event" && a.entityId === e.id);
  const statusLabel = e.status === "published" ? "Scheduled" : e.status === "draft" ? "Draft" : "Cancelled";

  const addToCalendar = () => {
    downloadFile(`${e.title.replace(/[^\w]+/g, "-").toLowerCase()}.ics`, buildIcs(e, occ, locationText(actor, e)), "text/calendar;charset=utf-8");
    toast.success("Calendar file downloaded", { description: e.recurrence ? "Includes the repeat schedule." : "Open it to add the event to your calendar." });
  };

  const details = (
    <div className="space-y-5 text-sm">
      {e.status === "cancelled" && <Banner tone="urgent" icon={<Ban className="size-4" />} title="This event was cancelled">{e.cancelReason ?? "No reason was given."}</Banner>}
      {e.status !== "cancelled" && ended && <Banner icon={<Clock className="size-4" />} title="This event has ended">Responses are closed. Attendance is shown for reference.</Banner>}
      {e.status === "draft" && <Banner tone="warn" icon={<AlertCircle className="size-4" />} title="Draft: not visible to attendees">Only the creator and admins who manage it can see this.</Banner>}

      <Row icon={<Clock className="size-4" />}>
        <p className="font-medium text-foreground">{format(parseISO(occ.startAt), "EEEE, MMMM d, yyyy")}</p>
        <p className="text-muted-foreground">{e.allDay ? "All day" : `${tm(occ.startAt)} to ${tm(occ.endAt)}`}</p>
        {e.recurrence && <p className="mt-1 text-muted-foreground"><Repeat className="mr-1 inline size-3.5" />{recurrenceSummary(e)}. Viewing <span className="font-medium text-foreground">{occLabel}</span>.</p>}
      </Row>
      <Row icon={<MapPin className="size-4" />}>
        {loc.type !== "virtual" && (linkedResource && can(actor, "view", resourceItem(linkedResource)).allowed
          ? <p className="text-foreground"><Link to="/calendar/resources/$resourceId" params={{ resourceId: linkedResource.id }} search={{ view: undefined, date: occ.startAt.slice(0, 10), from: undefined, slot: undefined, booking: undefined }} className="font-medium text-primary underline-offset-2 hover:underline">{linkedResource.name}</Link>{officeName ? `, ${officeName}` : ""}</p>
          : <p className="text-foreground">{[linkedResource?.name ?? loc.roomName, officeName].filter(Boolean).join(", ") || "In person"}</p>)}
        {loc.type !== "in_person" && (
          <Button size="sm" variant="outline" className="mt-1.5" onClick={() => toast("Opens the meeting link", { description: loc.virtualUrl ?? "Link shared closer to the event." })} disabled={e.status === "cancelled"}>
            <Video className="size-3.5" /> Join online
          </Button>
        )}
      </Row>
      <Row icon={<Users className="size-4" />}>
        <span className="flex items-center gap-2 text-foreground">
          <PersonAvatar person={host} />
          <span>Hosted by <span className="font-medium">{host?.name ?? "Unknown"}</span>{host?.title && <span className="text-muted-foreground"> · {host.title}</span>}</span>
        </span>
        <p className="mt-1 text-muted-foreground">Invited: {audienceText(actor, e)}</p>
        <p className="text-muted-foreground">Owned by <span className="text-foreground">{e.isPersonal ? "you (personal event)" : getUnit(actor.org, e.ownerUnitId)?.name ?? "Summit Realty Group"}</span></p>
      </Row>
      {e.detailLabel && <p className="inline-flex rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-foreground">{e.detailLabel}</p>}
      {e.description && <p className="leading-relaxed text-foreground">{e.description}</p>}
      {attachmentsFor(e).length > 0 && (
        <ul className="space-y-1">
          {attachmentsFor(e).map((a) => (
            <li key={a.name}>
              <button type="button" onClick={() => toast("Opens in Documents", { description: a.name })} className="inline-flex items-center gap-1.5 rounded text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {a.kind === "Link" ? <Link2 className="size-3.5" /> : <FileText className="size-3.5" />}{a.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!e.isPersonal && (
        <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm">
          {cap && <p className="mb-1 flex items-center gap-2 text-foreground"><span>{capacityLine(cap)}</span><PreviewTag /></p>}
          {manage || mayAdminCounts(actor, e)
            ? <span><b>{counts.going}</b> going, <b>{counts.maybe}</b> maybe, <b>{counts.declined}</b> can't go, <b>{counts.none}</b> no response</span>
            : <span><b>{counts.going}</b> going</span>}
        </div>
      )}
      <SeriesActions actor={actor} event={e} occ={occ} />
      <div className="space-y-3 border-t border-border pt-4">
        {!e.isPersonal && <RsvpControl key={`${e.id}:${occ.occurrenceDate}`} actor={actor} event={e} occ={occ} />}
        <Button variant="outline" size="sm" onClick={addToCalendar}><CalendarPlus className="size-3.5" /> Add to my calendar</Button>
      </div>
    </div>
  );

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className={cn("cat-pill", src.pill)}>{e.isPersonal ? "Personal" : src.label}</span>
            <span className={cn("cat-pill border border-border bg-card", e.status === "cancelled" ? "text-urgent" : "text-muted-foreground")}>{statusLabel}</span>
            {e.rsvpRequired && <span className="cat-pill bg-urgent-soft text-urgent">RSVP required</span>}
            {recentlyRescheduled(e, occ, now) && e.status !== "cancelled" && <span className="cat-pill bg-warn-soft text-warn">Updated</span>}
            {occ.modified && <span className="cat-pill border border-border bg-card text-muted-foreground">Changed for this date</span>}
            {e.recurrence && <Repeat className="size-3.5 text-muted-foreground" aria-label="Repeats" />}
          </div>
          <h2 className={cn("text-xl font-semibold leading-tight text-foreground", e.status === "cancelled" && "line-through decoration-1")}>{e.title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {can(actor, "edit", e).allowed && (ended
            ? <span title="Past dates are read-only."><Button size="sm" variant="outline" disabled aria-label="Edit (past dates are read-only)"><Pencil className="size-3.5" /> Edit</Button></span>
            : (
              <Button asChild size="sm" variant="outline">
                <Link to="/calendar/events/$eventId/edit" params={{ eventId: e.id }} search={{ from: from || undefined, date: e.recurrence ? occ.occurrenceDate : undefined }}><Pencil className="size-3.5" /> Edit</Link>
              </Button>
            ))}
          {headerAction}
        </div>
      </div>
      <div className="mt-5">
        {manage ? (
          <Tabs defaultValue={initialTab ?? "details"}>
            <TabsList className="mb-4">
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="roster">Roster</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>
            <TabsContent value="details">{details}</TabsContent>
            <TabsContent value="roster"><Roster actor={actor} event={e} rows={roster} occLabel={occLabel} /></TabsContent>
            <TabsContent value="activity"><AuditTimeline entries={audit} people={data.people} /></TabsContent>
          </Tabs>
        ) : details}
      </div>
    </div>
  );
}

/** Full breakdown requires the same rule as roster access; everyone else sees going count only. */
const mayAdminCounts = (actor: Actor, e: CalendarEvent) => mayManageAttendance(actor, e) || roleCan(actor, "administer", e.kind);

function RsvpControl({ actor, event: e, occ }: { actor: Actor; event: CalendarEvent; occ: Occurrence }) {
  const data = usePrd03Data();
  const me = actor.person;
  const [scope, setScope] = useState<"occurrence" | "series">("occurrence");
  const current = resolveRsvp(data.rsvps, e.id, me.id, e.recurrence ? occ.occurrenceDate : null);
  const [note, setNote] = useState(current?.note ?? "");
  if (!mayRsvp(actor, e)) return <p className="text-sm text-muted-foreground">You're not on the invite list for this event.</p>;
  const lock = rsvpLock(e, occ);
  const deadline = e.rsvpDeadline ? parseISO(e.rsvpDeadline) : null;
  const now = today();
  const occKey = e.recurrence ? occ.occurrenceDate : null;
  const cap = capacityState(data, e, occKey);
  const full = !!cap?.full && current?.status !== "going";
  const position = waitlistPosition(data, e, occKey, me.id);

  const save = (wanted: RsvpStatus) => {
    const occurrenceDate = e.recurrence && scope === "occurrence" ? occ.occurrenceDate : null;
    const status = saveRsvpWithCapacity(data, e, { eventId: e.id, occurrenceDate, personId: me.id, status: wanted, ...(note.trim() ? { note: note.trim() } : {}) });
    const notify = shouldNotifyHost(current, status);
    if (status === "waitlisted") { toast.success("You joined the waitlist", { description: "You'll be notified if a spot opens up." }); return; }
    const verb = status === "going" ? "is going to" : status === "maybe" ? "might attend" : "can't make";
    if (notify) addNotification({ recipientId: e.hostPersonId, type: "event_rsvp", title: `${me.name} ${verb} ${e.title}`, body: note.trim() || `${RSVP_LABELS[status]} for ${format(parseISO(occ.startAt), "EEE, MMM d")}`, link: `/calendar/events/${e.id}` });
    toast.success(`RSVP saved: ${RSVP_LABELS[status]}`, { description: occurrenceDate === null && e.recurrence ? "Applies to every event in this series." : format(parseISO(occ.startAt), "EEEE, MMM d") });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Your RSVP</p>
        {current && <span className="text-xs text-muted-foreground">You said: {RSVP_LABELS[current.status]}{current.occurrenceDate === null && e.recurrence ? " (whole series)" : ""}</span>}
      </div>
      {e.rsvpRequired && deadline && (
        lock.locked && lock.reason === "deadline"
          ? null
          : <p className={cn("text-xs", !current ? "font-medium text-urgent" : "text-muted-foreground")}>
              {!current && "Please respond. "}RSVP by {format(deadline, "EEEE, MMM d")}{deadline > now ? ` (${formatDistance(deadline, now)} left)` : ""}.
            </p>
      )}
      {lock.locked ? (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          <span>{lock.message}{lock.reason === "deadline" && deadline ? ` Deadline was ${format(deadline, "MMM d")}.` : ""}</span>
        </div>
      ) : (
        <>
          {e.recurrence && (
            <RadioGroup value={scope} onValueChange={(v) => setScope(v as typeof scope)} className="flex flex-wrap gap-4 text-xs">
              <span className="text-muted-foreground">Respond for:</span>
              <Label className="flex items-center gap-1.5 font-normal"><RadioGroupItem value="occurrence" /> This event only</Label>
              <Label className="flex items-center gap-1.5 font-normal"><RadioGroupItem value="series" /> All events in this series</Label>
            </RadioGroup>
          )}
          {position && <p className="text-sm font-medium text-foreground">You are #{position} on the waitlist</p>}
          <div role="radiogroup" aria-label="RSVP" className="inline-flex rounded-lg border border-border bg-card p-0.5">
            {(full ? (["waitlisted", "maybe", "declined"] as const) : (["going", "maybe", "declined"] as const)).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={current?.status === s} onClick={() => (s === "waitlisted" ? current?.status !== "waitlisted" && save("going") : save(s))}
                className={cn("flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  current?.status === s ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary")}>
                {current?.status === s && <Check className="size-3.5" />}{s === "waitlisted" ? (current?.status === "waitlisted" ? "On waitlist" : "Join waitlist") : RSVP_LABELS[s]}
              </button>
            ))}
          </div>
          <Textarea value={note} onChange={(ev) => setNote(ev.target.value.slice(0, 140))} placeholder="Add a short note for the host (optional)" rows={2} className="text-sm" aria-label="RSVP note" />
        </>
      )}
    </div>
  );
}

function Banner({ icon, title, children, tone }: { icon: ReactNode; title: string; children: ReactNode; tone?: "urgent" | "warn" }) {
  return (
    <div className={cn("flex gap-2.5 rounded-lg border px-3 py-2.5", tone === "urgent" ? "border-urgent/30 bg-urgent-soft" : tone === "warn" ? "border-warn/30 bg-warn-soft" : "border-border bg-secondary/60")}>
      <span className={cn("mt-0.5", tone === "urgent" ? "text-urgent" : tone === "warn" ? "text-warn" : "text-muted-foreground")}>{icon}</span>
      <div><p className="font-semibold text-foreground">{title}</p><p className="text-muted-foreground">{children}</p></div>
    </div>
  );
}

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <div className="flex gap-3"><span className="mt-0.5 text-muted-foreground">{icon}</span><div className="min-w-0 flex-1">{children}</div></div>;
}
