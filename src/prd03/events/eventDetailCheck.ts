import { isWithin } from "../orgScope";
import { buildActor, seedPrd03 } from "../seed";
import { applyViewingAs } from "../bridge";
import { addDays, today } from "../dates";
import type { Rsvp } from "../types";
import { deriveInvitees, deriveRoster, mayManageAttendance, mayRsvp, resolveRsvp, rosterCounts, rsvpLock } from "./rsvp";
import { buildIcs, buildRrule } from "./ics";
import { pickOccurrence } from "./visibility";

/** Event detail tests (RSVP, roster, ICS, tab visibility). Run: bun src/prd03/events/eventDetailCheck.ts */
export function runEventDetailCheck() {
  const d = seedPrd03();
  const base = buildActor(d, "melissa-davis");
  const agent = applyViewingAs(base, "Agent"), broker = applyViewingAs(base, "Broker"), admin = applyViewingAs(base, "Admin");
  const ev = (id: string) => d.events.find((e) => e.id === id)!;
  const cases: [string, boolean][] = [];
  const t = (n: string, ok: boolean) => cases.push([n, ok]);

  // RSVP resolution
  const r = (occurrenceDate: string | null, status: Rsvp["status"]): Rsvp => ({ id: `${occurrenceDate}`, eventId: "e", occurrenceDate, personId: "p", status, respondedAt: "" });
  const rs = [r(null, "going"), r("2026-09-14", "declined")];
  t("Series RSVP applies to an occurrence", resolveRsvp(rs, "e", "p", "2026-09-21")?.status === "going");
  t("Occurrence RSVP overrides series for that date", resolveRsvp(rs, "e", "p", "2026-09-14")?.status === "declined");
  t("Occurrence-only RSVP doesn't leak to other dates", resolveRsvp([r("2026-09-14", "maybe")], "e", "p", "2026-09-21") === null);
  t("No RSVP returns null", resolveRsvp([], "e", "p", null) === null);
  t("Seeded override: Michael declined Sep 14 Monday Sales only",
    resolveRsvp(d.rsvps, "monday-sales", "michael-torres", "2026-09-14")?.status === "declined" &&
    resolveRsvp(d.rsvps, "monday-sales", "michael-torres", "2026-09-21")?.status !== "declined");

  // Roster derivation
  const acCount = d.people.filter((p) => isWithin(d.org, p.homeUnitId, "austin-central")).length;
  t("Austin Central roster = Austin Central people", deriveInvitees(d, ev("monday-sales")).length === acCount);
  t("Brokerage-wide roster = all 19 people", deriveInvitees(d, ev("q3-town-hall")).length === 19);
  t("Personal events have no roster", deriveInvitees(d, ev("p-listing")).length === 0);
  const counts = rosterCounts(deriveRoster(d, ev("q3-town-hall"), null));
  t("Counts sum to invitees", counts.going + counts.maybe + counts.declined + counts.none === 19);
  t("Melissa hasn't answered the Compliance Refresher", !resolveRsvp(d.rsvps, "compliance-refresher", "melissa-davis", null));
  t("Melissa's mixer RSVP matches Home (not going)", !resolveRsvp(d.rsvps, "home-mixer", "melissa-davis", null));

  // Deadline lock
  const ref = ev("compliance-refresher"), eth = ev("ce-ethics");
  t("Compliance Refresher is open", !rsvpLock(ref, ref).locked);
  const ethLock = rsvpLock(eth, eth);
  t("Ethics CE locked by passed deadline while still upcoming", ethLock.locked && ethLock.reason === "deadline" && new Date(eth.startAt) > today());
  const past = rsvpLock(ev("q2-town-hall"), ev("q2-town-hall"));
  t("Past event locked as ended", past.locked && past.reason === "ended");
  const off = rsvpLock(ev("offsite"), ev("offsite"));
  t("Cancelled event locked", off.locked && off.reason === "cancelled");
  t("Deadline unlocks for an earlier 'now'", !rsvpLock(eth, eth, addDays(today(), -5)).locked);

  // ICS
  const single = buildIcs(ev("q3-town-hall"), undefined, "Virtual", new Date(2026, 8, 1));
  t("ICS has VEVENT, DTSTART, SUMMARY, no RRULE for single", /BEGIN:VEVENT[\s\S]*DTSTART:\d{8}T\d{6}Z[\s\S]*SUMMARY:Summit Q3 Town Hall[\s\S]*END:VCALENDAR/.test(single) && !single.includes("RRULE"));
  t("ICS uses CRLF line endings", single.split("\r\n").length > 8);
  const mon = ev("monday-sales");
  const occ = pickOccurrence(mon, "2026-09-14", today())!;
  const weekly = buildIcs(mon, occ, "Main Conference Room", new Date());
  t("Weekly RRULE with BYDAY=MO and UNTIL", /RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=\d{8}T\d{6}Z/.test(weekly));
  t("ICS DTSTART uses chosen occurrence", weekly.includes(`DTSTART:${new Date(occ.startAt).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`));
  t("Count series exports remaining sessions", buildRrule(ev("negotiation"), pickOccurrence(ev("negotiation"), undefined, addDays(today(), 15))) === "RRULE:FREQ=WEEKLY;BYDAY=TU;COUNT=2");
  t("Commas escaped in ICS text", buildIcs(ev("home-mixer"), undefined, "Rooftop Terrace, Austin", new Date()).includes("Rooftop Terrace\\, Austin"));

  // Tab visibility and RSVP eligibility
  const town = ev("q3-town-hall"), sales = ev("monday-sales"), dallas = ev("dn-clinic");
  t("Agent never sees roster tabs", !mayManageAttendance(agent, town) && !mayManageAttendance(agent, sales));
  t("Broker sees tabs on Austin Central event", mayManageAttendance(broker, sales));
  t("Broker does not see tabs on brokerage-owned Town Hall", !mayManageAttendance(broker, town));
  t("Admin sees tabs on every event", [town, sales, dallas].every((e) => mayManageAttendance(admin, e)));
  t("Admin is not on the Dallas invite list", !mayRsvp(admin, dallas) && mayRsvp(admin, town));
  t("Host sees tabs even as an agent-role person", mayManageAttendance(buildActor(d, "skye-patel"), ev("social-media")));

  const failed = cases.filter(([, ok]) => !ok);
  return { total: cases.length, passed: cases.length - failed.length, failed: failed.map(([n]) => n) };
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("eventDetailCheck.ts")) {
  const r = runEventDetailCheck();
  console.log(JSON.stringify(r, null, 2));
  if (r.failed.length) process.exit(1);
}
