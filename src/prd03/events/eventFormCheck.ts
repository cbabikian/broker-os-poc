import { buildActor, seedPrd03 } from "../seed";
import { applyViewingAs } from "../bridge";
import { can, canCreate } from "../permissions";
import { isInAudience } from "../orgScope";
import { today } from "../dates";
import type { Audience, CalendarEvent } from "../types";
import { audienceMembers, shouldNotifyHost } from "./rsvp";
import { describeRecurrence, expandOccurrences } from "./recurrence";
import { buildEvent, creatableUnitIds, editNotifications, findRoomConflicts, newDraft, publishNotifications, validateDraft, type EventDraft } from "./eventForm";

/** Event create/edit tests. Run: bun src/prd03/events/eventFormCheck.ts */
export function runEventFormCheck() {
  const d = seedPrd03();
  const base = buildActor(d, "melissa-davis");
  const agent = applyViewingAs(base, "Agent"), broker = applyViewingAs(base, "Broker"), admin = applyViewingAs(base, "Admin");
  const now = today();
  const cases: [string, boolean][] = [];
  const t = (n: string, ok: boolean) => cases.push([n, ok]);
  const ev = (id: string) => d.events.find((e) => e.id === id)!;

  // newAgentsOnly
  const chris = buildActor(d, "chris-boone"), michael = buildActor(d, "michael-torres");
  const na: Audience = { unitIds: ["austin-central"], includeBelow: true, newAgentsOnly: true };
  t("newAgentsOnly includes new agents", isInAudience(na, chris));
  t("newAgentsOnly excludes others", !isInAudience(na, michael));
  t("Specific people bypass newAgentsOnly", isInAudience({ ...na, personIds: ["michael-torres"] }, michael));

  // Audience size with narrowing
  const ac: Audience = { unitIds: ["austin-central"], includeBelow: true };
  const acAll = audienceMembers(d, ac).length;
  const acAgents = audienceMembers(d, { ...ac, jobRoles: ["agent"] });
  t("Narrow by Agents keeps only agents", acAgents.length > 0 && acAgents.length < acAll && acAgents.every((p) => p.jobRole === "agent"));
  t("Narrow by new agents", audienceMembers(d, na).every((p) => p.isNewAgent) && audienceMembers(d, na).some((p) => p.id === "chris-boone"));
  t("Specific people add outside the unit", audienceMembers(d, { ...ac, jobRoles: ["agent"], personIds: ["kevin-brandt"] }).length === acAgents.length + 1);
  t("Brokerage-wide audience = 19", audienceMembers(d, { unitIds: ["summit"], includeBelow: true }).length === 19);
  t("Empty audience = 0", audienceMembers(d, { unitIds: [], includeBelow: true }).length === 0);

  // Monthly recurrence modes
  const mk = (r: CalendarEvent["recurrence"], s = new Date(2026, 8, 10, 10)) => ({ id: "m", startAt: s.toISOString(), endAt: new Date(s.getTime() + 3600000).toISOString(), recurrence: r });
  const dates = (r: CalendarEvent["recurrence"], s?: Date) => expandOccurrences(mk(r, s), new Date(2026, 8, 1), new Date(2027, 0, 1)).map((o) => o.occurrenceDate).join();
  t("Monthly on day 15", dates({ freq: "monthly", byMonthDay: 15 }, new Date(2026, 8, 15, 10)) === "2026-09-15,2026-10-15,2026-11-15,2026-12-15");
  t("Monthly on the 2nd Thursday", dates({ freq: "monthly", byWeekday: [4], bySetPos: 2 }) === "2026-09-10,2026-10-08,2026-11-12,2026-12-10");
  t("Describe 2nd Thursday", describeRecurrence({ freq: "monthly", byWeekday: [4], bySetPos: 2 }, new Date(2026, 8, 10)) === "Monthly on the 2nd Thursday");
  t("Describe Mon+Wed until Oct 28", describeRecurrence({ freq: "weekly", byWeekday: [3, 1], until: new Date(2026, 9, 28, 23, 59).toISOString() }, new Date(2026, 8, 7)) === "Every Monday and Wednesday until Oct 28");

  // Validation
  const good = (): EventDraft => ({ ...newDraft(broker, { date: "2026-09-21", time: "10:00", personal: false }), title: "Q4 Tax Update Training", category: "training", audience: { ...ac, jobRoles: ["agent"] } });
  const errs = (x: EventDraft, mode: "publish" | "draft" | "personal" = "publish") => validateDraft(x, mode, d, now).errors;
  t("Valid draft publishes", Object.keys(errs(good())).length === 0);
  t("Title required", !!errs({ ...good(), title: " " })["title"]);
  t("End must be after start", !!errs({ ...good(), endTime: "09:00" })["endTime"]);
  t("Past start blocks publish", !!errs({ ...good(), date: "2026-08-01" })["date"]);
  t("Past start only warns for drafts", !errs({ ...good(), date: "2026-08-01" }, "draft")["date"] && validateDraft({ ...good(), date: "2026-08-01" }, "draft", d, now).warnings.length === 1);
  t("RSVP deadline must be before start", !!errs({ ...good(), rsvpRequired: true, rsvpDeadline: "2026-09-21" })["rsvpDeadline"] && !errs({ ...good(), rsvpRequired: true, rsvpDeadline: "2026-09-18" })["rsvpDeadline"]);
  t("Empty audience blocks publish", !!errs({ ...good(), audience: { unitIds: [], includeBelow: true } })["audience"]);
  t("Count must be 1 to 52", !!errs({ ...good(), recurrence: { freq: "weekly", byWeekday: [1], count: 60 } })["recurrence"]);
  t("Repeat end before start blocked", !!errs({ ...good(), recurrence: { freq: "weekly", byWeekday: [1], until: new Date(2026, 8, 1).toISOString() } })["recurrence"]);

  // Room conflicts
  const room = (x: Partial<EventDraft>) => buildEvent({ ...good(), officeId: "austin-central", roomName: "Training Room", ...x }, broker, "published");
  const a = room({}); // Mon Sep 21 10-11
  const weeklyB = { ...room({ date: "2026-09-07", startTime: "10:30", endTime: "11:30", recurrence: { freq: "weekly", byWeekday: [1] } }), id: "b" };
  t("Recurring overlap in same room is a conflict", findRoomConflicts(a, [weeklyB], now).length === 1);
  t("Different room is not a conflict", findRoomConflicts({ ...a, location: { ...a.location, roomName: "Main Conference Room" } }, [weeklyB], now).length === 0);
  t("Back-to-back is not a conflict", findRoomConflicts(room({ startTime: "11:30", endTime: "12:00" }), [weeklyB], now).length === 0);
  t("Drafts don't conflict", findRoomConflicts(a, [{ ...weeklyB, status: "draft" }], now).length === 0);

  // Notifications
  const pub = room({});
  t("Publish notifies every audience member", publishNotifications(d, pub).length === acAgents.length);
  const withRsvps = { ...d, rsvps: [...d.rsvps, { id: "x", eventId: pub.id, occurrenceDate: null, personId: "michael-torres", status: "going" as const, respondedAt: "" }, { id: "y", eventId: pub.id, occurrenceDate: null, personId: "jenna-morgan", status: "declined" as const, respondedAt: "" }] };
  t("Edit of description notifies no one", editNotifications(withRsvps, pub, { ...pub, description: "new" }).length === 0);
  t("Time change notifies going/maybe only", editNotifications(withRsvps, pub, { ...pub, startAt: new Date(new Date(pub.startAt).getTime() + 3600000).toISOString() }).map((n) => n.recipientId).join() === "michael-torres");
  t("Location change notifies", editNotifications(withRsvps, pub, { ...pub, location: { ...pub.location, roomName: "Main Conference Room" } }).length === 1);
  t("RSVP notify: first answer", shouldNotifyHost(null, "going"));
  t("RSVP notify: status change", shouldNotifyHost({ status: "going" }, "maybe"));
  t("RSVP notify: note-only change is silent", !shouldNotifyHost({ status: "going" }, "going"));

  // Permissions
  t("Agent can create only personal", creatableUnitIds(agent).length === 0 && canCreate(agent, "event", "austin-central", { personal: true }).allowed);
  t("Agent edits own personal, not shared", can(agent, "edit", ev("p-listing")).allowed && !can(agent, "edit", ev("monday-sales")).allowed);
  t("Broker creates only for Austin Central and its teams", creatableUnitIds(broker).sort().join() === "austin-central,hill-country-team,lakeshore-group");
  t("Broker edits Austin Central, not brokerage or Dallas", can(broker, "edit", ev("monday-sales")).allowed && !can(broker, "edit", ev("q3-town-hall")).allowed && !can(broker, "edit", ev("dn-clinic")).allowed);
  t("Admin creates for brokerage and all offices", creatableUnitIds(admin).length === 9);
  t("Admin edits any event", ["q3-town-hall", "dn-clinic", "monday-sales"].every((id) => can(admin, "edit", ev(id)).allowed));

  const failed = cases.filter(([, ok]) => !ok);
  return { total: cases.length, passed: cases.length - failed.length, failed: failed.map(([n]) => n) };
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("eventFormCheck.ts")) {
  const r = runEventFormCheck();
  console.log(JSON.stringify(r, null, 2));
  if (r.failed.length) process.exit(1);
}
