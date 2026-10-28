import { buildActor, seedPrd03 } from "../seed";
import { applyViewingAs } from "../bridge";
import { can, canCancel, canCreate, canReschedule, ownershipLockNote } from "../permissions";
import { today } from "../dates";
import type { CalendarEvent, Rsvp } from "../types";
import { expandOccurrences } from "./recurrence";
import { findRoomConflicts } from "./eventForm";
import { getVisibleEvents } from "./visibility";
import { CATEGORY_IDS } from "./categories";
import {
  applySeriesEdit, cancelInSeries, cancelNotifications, currentOccurrence, deleteInSeries, rawOccurrence,
  recentlyRescheduled, reinstateInSeries, rescheduleNotifications, staleEdit,
} from "./series";

/** Recurring series, cancel, reschedule and ownership tests. Run: bun src/prd03/events/seriesCheck.ts */
export function runSeriesCheck() {
  const d = seedPrd03();
  const base = buildActor(d, "melissa-davis");
  const agent = applyViewingAs(base, "Agent"), broker = applyViewingAs(base, "Broker"), admin = applyViewingAs(base, "Admin");
  const now = today();
  const cases: [string, boolean][] = [];
  const t = (n: string, ok: boolean) => cases.push([n, ok]);
  const ev = (id: string) => d.events.find((e) => e.id === id)!;
  const range = (e: CalendarEvent) => expandOccurrences(e, new Date(2026, 6, 1), new Date(2026, 11, 31));
  const NOW = "2026-09-02T14:00:00.000Z";

  const ms = ev("monday-sales"); // weekly Mondays 9:30, Austin Central
  const occs = range(ms);
  const next = occs.find((o) => new Date(o.startAt) > now)!; // Sep 7
  const later = occs.find((o) => o.occurrenceDate > next.occurrenceDate)!; // Sep 14
  const past = occs.find((o) => new Date(o.endAt) < now)!;
  const at = (o: { startAt: string }, h: number, m = 0) => { const x = new Date(o.startAt); x.setHours(h, m, 0, 0); return x.toISOString(); };

  // Exceptions in expandOccurrences
  const edited1 = { ...ms, location: { ...ms.location, roomName: "Training Room" }, startAt: next.startAt, endAt: next.endAt };
  const one = applySeriesEdit(ms, edited1, next.occurrenceDate, "occurrence", d.rsvps, { nowIso: NOW }).upserts[0]!;
  const oneOccs = range(one);
  t("This event only: chosen date has the new room", oneOccs.find((o) => o.occurrenceDate === next.occurrenceDate)?.overrides?.location?.roomName === "Training Room");
  t("This event only: other dates unchanged", oneOccs.filter((o) => o.occurrenceDate !== next.occurrenceDate).every((o) => !o.modified));
  t("This event only: same number of occurrences", oneOccs.length === occs.length);
  const moved = applySeriesEdit(ms, { ...ms, startAt: at(next, 15), endAt: at(next, 16) }, next.occurrenceDate, "occurrence", d.rsvps, { nowIso: NOW }).upserts[0]!;
  const movedOcc = currentOccurrence(moved, next.occurrenceDate)!;
  t("Modified occurrence carries its new time", new Date(movedOcc.startAt).getHours() === 15);
  t("Events without exceptions expand as before", range(ms).every((o) => !o.cancelled && !o.modified));

  // This and following (split)
  const rs: Rsvp[] = [
    { id: "r1", eventId: ms.id, occurrenceDate: null, personId: "michael-torres", status: "going", respondedAt: NOW },
    { id: "r2", eventId: ms.id, occurrenceDate: later.occurrenceDate, personId: "jenna-morgan", status: "maybe", respondedAt: NOW },
    { id: "r3", eventId: ms.id, occurrenceDate: past.occurrenceDate, personId: "emily-carter", status: "going", respondedAt: NOW },
  ];
  const split = applySeriesEdit(ms, { ...ms, startAt: at(next, 10), endAt: at(next, 11) }, next.occurrenceDate, "following", rs, { nowIso: NOW, id: "ms-2" });
  const [oldS, newS] = split.upserts as [CalendarEvent, CalendarEvent];
  const oldOccs = range(oldS), newOccs = range(newS);
  t("Split: original series ends the day before", oldOccs.every((o) => o.occurrenceDate < next.occurrenceDate) && new Date(oldS.recurrence!.until!).getDate() === new Date(next.startAt).getDate() - 1);
  t("Split: earlier dates keep the old time", oldOccs.every((o) => new Date(o.startAt).getHours() === 9));
  t("Split: new series starts at the chosen date with the new time", newOccs[0]?.occurrenceDate === next.occurrenceDate && new Date(newOccs[0]!.startAt).getHours() === 10);
  t("Split never duplicates past dates", newOccs.every((o) => o.occurrenceDate >= next.occurrenceDate) && oldOccs.length + newOccs.length === occs.length);
  t("Split links the new series", newS.splitFromEventId === ms.id && newS.seriesId === ms.id);
  const nr = split.rsvps!;
  t("Split: series RSVP copied to the new series", nr.some((r) => r.eventId === "ms-2" && r.personId === "michael-torres" && r.occurrenceDate === null) && nr.some((r) => r.eventId === ms.id && r.personId === "michael-torres"));
  t("Split: future dated RSVP moves with its date", nr.some((r) => r.id === "r2" && r.eventId === "ms-2"));
  t("Split: past dated RSVP stays", nr.some((r) => r.id === "r3" && r.eventId === ms.id));
  const cnt = ev("negotiation"); // count: 3
  const cOcc = range(cnt);
  const cSplit = applySeriesEdit(cnt, { ...cnt, startAt: cOcc[1]!.startAt, endAt: cOcc[1]!.endAt }, cOcc[1]!.occurrenceDate, "following", [], { nowIso: NOW, id: "n2" }).upserts;
  t("Split of a counted series keeps the total", range(cSplit[0]!).length + range(cSplit[1]!).length === 3);

  // All events, keeping or resetting individual changes
  const allKeep = applySeriesEdit(one, { ...one, title: "Sales Kickoff", startAt: next.startAt, endAt: next.endAt }, next.occurrenceDate, "all", [], { nowIso: NOW }).upserts[0]!;
  t("All events: title updates everywhere", allKeep.title === "Sales Kickoff");
  t("All events: individual change kept", currentOccurrence(allKeep, next.occurrenceDate)?.overrides?.location?.roomName === "Training Room");
  const allReset = applySeriesEdit(one, { ...one, startAt: next.startAt, endAt: next.endAt }, next.occurrenceDate, "all", [], { nowIso: NOW, resetOverrides: true }).upserts[0]!;
  t("All events: reset clears individual changes", !currentOccurrence(allReset, next.occurrenceDate)?.modified);
  const allTime = applySeriesEdit(ms, { ...ms, startAt: at(next, 8), endAt: at(next, 9) }, next.occurrenceDate, "all", [], { nowIso: NOW }).upserts[0]!;
  t("All events: new time applies to every date", range(allTime).every((o) => new Date(o.startAt).getHours() === 8));

  // Cancel and reinstate per scope
  const ll = ev("lunch-learn");
  const llNext = range(ll).find((o) => new Date(o.startAt) > now)!;
  const llWeek = range(ll).find((o) => o.occurrenceDate > llNext.occurrenceDate)!;
  const c1 = cancelInSeries(ll, llWeek.occurrenceDate, "occurrence", "Speaker out sick", NOW).upserts[0]!;
  const c1o = currentOccurrence(c1, llWeek.occurrenceDate)!;
  t("Cancel one date: flagged with reason", !!c1o.cancelled && c1o.cancelReason === "Speaker out sick");
  t("Cancel one date: others untouched", range(c1).filter((o) => o.cancelled).length === 1);
  const filters = (sc: boolean) => ({ calendars: CATEGORY_IDS, office: "all", includeBelow: false, showCancelled: sc, q: "" });
  const win = { start: new Date(llWeek.startAt), end: new Date(llWeek.endAt) };
  const vis = (sc: boolean) => getVisibleEvents(broker, filters(sc), win, { ...d, events: [c1] });
  t("Cancelled date hidden unless Show cancelled", vis(false).length === 0 && vis(true)[0]?.event.status === "cancelled");
  t("Cancelling an already cancelled date is a no-op", !!cancelInSeries(c1, llWeek.occurrenceDate, "occurrence", "x", NOW).error);
  t("Empty reason is blocked", !!cancelInSeries(ll, llWeek.occurrenceDate, "occurrence", "  ", NOW).error);
  t("Reinstate one date", !currentOccurrence(reinstateInSeries(c1, llWeek.occurrenceDate, NOW).upserts[0]!, llWeek.occurrenceDate)?.cancelled);
  const c2 = cancelInSeries(ll, llWeek.occurrenceDate, "following", "Series paused", NOW).upserts[0]!;
  t("Cancel following: later dates cancelled, earlier not", range(c2).every((o) => !!o.cancelled === (o.occurrenceDate >= llWeek.occurrenceDate)));
  t("Reinstate following", range(reinstateInSeries(c2, llWeek.occurrenceDate, NOW).upserts[0]!).every((o) => !o.cancelled));
  const c3 = cancelInSeries(ll, llWeek.occurrenceDate, "all", "Program ended", NOW).upserts[0]!;
  t("Cancel all: event status cancelled", c3.status === "cancelled" && c3.cancelReason === "Program ended");
  t("Reinstate all", reinstateInSeries(c3, llWeek.occurrenceDate, NOW).upserts[0]!.status === "published");
  const oneOff = ev("photo-workshop");
  t("Cancel one-off sets status", cancelInSeries(oneOff, null, "all", "Room flooded", NOW).upserts[0]!.status === "cancelled");

  // Cancel notifications: going/maybe get the reason, the rest a short notice
  const withRsvp = { ...d, rsvps: [{ id: "x", eventId: ll.id, occurrenceDate: llWeek.occurrenceDate, personId: "michael-torres", status: "going" as const, respondedAt: NOW }] };
  const notes = cancelNotifications(withRsvp, ll, llWeek, "occurrence", "Speaker out sick");
  t("Cancel notice: responder gets reason", notes.some((n) => n.recipientId === "michael-torres" && n.title.startsWith("Cancelled: Lunch") && n.body.includes("Speaker out sick")));
  t("Cancel notice: others get a short one", notes.some((n) => n.recipientId === "jenna-morgan" && !n.body.includes("Speaker")));

  // Not-ended rule
  t("Past date can't be cancelled", !canCancel(broker, ms, past, now).allowed && canCancel(broker, ms, next, now).allowed);
  t("Past date can't be rescheduled", !canReschedule(broker, ms, past, now).allowed);
  const ended = ev("q2-town-hall");
  t("Ended event can't be cancelled, even by Admin", !canCancel(admin, ended, rawOccurrence(ended, ended.startAt.slice(0, 10)) ?? { endAt: ended.endAt }, now).allowed);

  // Reschedule: conflict re-check + targeting
  const tr = ev("home-contract"); // Training Room, Austin Central, Sep 4 10:00
  const photo = { ...oneOff, location: { type: "in_person" as const, officeId: "austin-central", roomName: "Training Room" } };
  const resched = applySeriesEdit(photo, { ...photo, startAt: tr.startAt, endAt: tr.endAt }, null, "all", [], { nowIso: NOW, rescheduled: true }).upserts[0]!;
  t("Reschedule rechecks room conflicts", findRoomConflicts(resched, d.events, now).some((c) => c.event.id === "home-contract"));
  t("Reschedule marks Updated", recentlyRescheduled(resched, { eventId: resched.id, occurrenceDate: "", startAt: resched.startAt, endAt: resched.endAt }, now));
  const rn = rescheduleNotifications([
    { id: "a", eventId: tr.id, occurrenceDate: null, personId: "michael-torres", status: "going", respondedAt: NOW },
    { id: "b", eventId: tr.id, occurrenceDate: null, personId: "jenna-morgan", status: "declined", respondedAt: NOW },
  ], tr, tr.id, null, tr.startAt);
  t("Reschedule notifies only Going/Maybe", rn.length === 1 && rn[0]!.recipientId === "michael-torres" && rn[0]!.title.startsWith("Time changed:"));
  const seededConflict = { ...photo, id: "new", startAt: tr.startAt, endAt: tr.endAt };
  t("Seeded Training Room now matches the room list (conflict found)", findRoomConflicts(seededConflict, d.events, now).length > 0);

  // Personal delete scopes
  const yoga = ev("p-yoga");
  const yNext = range(yoga).find((o) => new Date(o.startAt) > now)!;
  t("Delete one personal date hides it", !!currentOccurrence(deleteInSeries(yoga, yNext.occurrenceDate, "occurrence", NOW).upserts[0]!, yNext.occurrenceDate)?.cancelled);
  t("Delete following ends the series", range(deleteInSeries(yoga, yNext.occurrenceDate, "following", NOW).upserts[0]!).every((o) => o.occurrenceDate < yNext.occurrenceDate));
  t("Delete all removes the event", !!deleteInSeries(yoga, yNext.occurrenceDate, "all", NOW).deleteAll);

  // Ownership matrix
  const personal = ev("p-listing"), central = ms, other = ev("dn-clinic"), brokerage = ev("q3-town-hall");
  const m: [string, typeof agent, CalendarEvent, boolean][] = [
    ["Agent/personal", agent, personal, true], ["Agent/Austin Central", agent, central, false], ["Agent/other office", agent, other, false], ["Agent/brokerage", agent, brokerage, false],
    ["Broker/personal", broker, personal, true], ["Broker/Austin Central", broker, central, true], ["Broker/other office", broker, other, false], ["Broker/brokerage", broker, brokerage, false],
    ["Admin/personal", admin, personal, true], ["Admin/Austin Central", admin, central, true], ["Admin/other office", admin, other, true], ["Admin/brokerage", admin, brokerage, true],
  ];
  m.forEach(([n, u, e, ok]) => t(`Ownership ${n}: ${ok ? "can" : "can't"} edit/cancel/reschedule`, [can(u, "edit", e), canCancel(u, e), canReschedule(u, e)].every((r) => r.allowed === ok)));
  t("Broker sees brokerage lock note", ownershipLockNote(broker, brokerage) === "Owned by Summit Realty Group. Contact a Brokerage Admin to change this event.");
  t("Broker can still respond to brokerage event", can(broker, "respond", brokerage).allowed);

  // Action-specific reasons
  t("Publish reason at brokerage level", canCreate(broker, "event", "summit").reason === "Only Brokerage Admins can publish at this level.");
  t("Edit reason names owner", can(broker, "edit", brokerage).reason === "Owned by Summit Realty Group. Only Brokerage Admins can change this event.");
  t("Publish reason at another office", canCreate(broker, "event", "dallas-north").reason === "Only admins who manage Dallas North Office can publish at this level.");

  // Stale edit
  const loaded = ms.updatedAt;
  const newer = { ...ms, updatedAt: NOW };
  const st = staleEdit(loaded, newer, { auditLog: [{ id: "a", entityType: "event", entityId: ms.id, action: "updated", actorId: "dana-whitfield", at: NOW, summary: "" }], people: d.people });
  t("Stale edit detected with name", st?.name === "Dana Whitfield");
  t("No stale warning when unchanged", staleEdit(loaded, ms, d) === null);

  const failed = cases.filter(([, ok]) => !ok).map(([n]) => n);
  return { total: cases.length, failed };
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("seriesCheck.ts")) {
  const r = runSeriesCheck();
  console.log(JSON.stringify(r, null, 2));
  if (r.failed.length) process.exit(1);
}
