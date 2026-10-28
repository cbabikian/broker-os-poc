import { buildActor, seedPrd03 } from "../seed";
import { applyViewingAs } from "../bridge";
import { addDays, atTime, today } from "../dates";
import type { CalendarEvent, Rsvp } from "../types";
import { expandOccurrences } from "./recurrence";
import { cancelInSeries, cancelScopeOf, currentOccurrence, reinstateInSeries } from "./series";
import {
  attentionItems, averageRsvpRate, bulkCancelEligibility, bulkRemindTargets, canDeleteDraft, canManageEvents,
  duplicateDraft, isActionable, manageableList, recurringInBulk, tabOf,
} from "./manage";

/** Manage events tests. Run: bun src/prd03/events/manageCheck.ts */
export function runManageCheck() {
  const d = seedPrd03();
  const base = buildActor(d, "melissa-davis");
  const agent = applyViewingAs(base, "Agent"), broker = applyViewingAs(base, "Broker"), admin = applyViewingAs(base, "Admin");
  const now = today();
  const cases: [string, boolean][] = [];
  const t = (n: string, ok: boolean) => cases.push([n, ok]);
  const ev = (id: string) => d.events.find((e) => e.id === id)!;
  const NOW = "2026-09-02T14:00:00.000Z";

  // Access
  t("Agent has no access", !canManageEvents(agent));
  t("Broker has access", canManageEvents(broker));
  t("Admin has access", canManageEvents(admin));

  // Seeded attention cases
  const items = attentionItems(d, broker, now);
  const rsvpItem = items.find((i) => i.kind === "rsvp" && i.event.id === "fair-housing-metro");
  t("Seed: low-response deadline flagged", !!rsvpItem && /^Deadline in 2 days; \d+ of \d+ have responded$/.test(rsvpItem.why));
  t("Seed: upcoming draft flagged", items.some((i) => i.kind === "draft" && i.event.id === "q4-tax"));
  t("Seed: room clash flagged once", items.filter((i) => i.kind === "clash" && [i.event.id, i.otherId].sort().join() === "lunch-learn,mortgage-lunch").length === 1);
  t("Broker never sees brokerage-owned attention", items.every((i) => isActionable(broker, i.event)));
  t("Admin sees brokerage draft is not within 14 days", !attentionItems(d, admin, now).some((i) => i.event.id === "awards-dinner"));

  // Rule 1 boundaries
  const mk = (over: Partial<CalendarEvent>): CalendarEvent => ({ ...ev("fair-housing-metro"), id: "x-test", ...over });
  const att = (e: CalendarEvent, rsvps: Rsvp[] = []) => attentionItems({ ...d, events: [e], rsvps }, broker, now).filter((i) => i.kind === "rsvp");
  const start = atTime(addDays(now, 8), 13).toISOString(), end = atTime(addDays(now, 8), 14).toISOString();
  t("RSVP: deadline 3 days away counts", att(mk({ startAt: start, endAt: end, rsvpDeadline: new Date(now.getTime() + 3 * 86400000).toISOString() })).length === 1);
  t("RSVP: deadline just over 3 days does not", att(mk({ startAt: start, endAt: end, rsvpDeadline: new Date(now.getTime() + 3 * 86400000 + 60000).toISOString() })).length === 0);
  t("RSVP: passed deadline does not", att(mk({ startAt: start, endAt: end, rsvpDeadline: new Date(now.getTime() - 60000).toISOString() })).length === 0);
  const inv = ["melissa-davis", "michael-torres", "jenna-morgan", "emily-carter", "chris-boone", "dana-whitfield", "sam-ellis", "jessica-martinez", "priya-nair", "alicia-reyes", "rachel-nguyen", "luis-herrera"];
  const ans = (n: number): Rsvp[] => inv.slice(0, n).map((p) => ({ id: p, eventId: "x-test", occurrenceDate: null, personId: p, status: "going", respondedAt: NOW }));
  const e1 = mk({ startAt: start, endAt: end, rsvpDeadline: atTime(addDays(now, 2), 23, 59).toISOString() });
  t("RSVP: exactly 50% responded is not flagged", att(e1, ans(6)).length === 0);
  t("RSVP: under 50% is flagged", att(e1, ans(5)).length === 1);

  // Rule 2 boundaries
  const dr = (dayOff: number) => attentionItems({ ...d, events: [{ ...ev("q4-tax"), startAt: atTime(addDays(now, dayOff), 9).toISOString(), endAt: atTime(addDays(now, dayOff), 10).toISOString() }] }, broker, now).filter((i) => i.kind === "draft").length;
  t("Draft: starting in 14 days counts", dr(14) === 1);
  t("Draft: starting in 15 days does not", dr(15) === 0);
  t("Draft: already started does not", dr(-1) === 0);

  // Rule 3 boundaries
  const lunch = ev("mortgage-lunch");
  const clash = (over: Partial<CalendarEvent>) => attentionItems({ ...d, events: [ev("lunch-learn"), { ...lunch, ...over }] }, broker, now).filter((i) => i.kind === "clash").length;
  t("Clash: touching end/start is not a clash", clash({ startAt: atTime(addDays(now, 7), 13).toISOString(), endAt: atTime(addDays(now, 7), 14).toISOString() }) === 0);
  t("Clash: different room is not a clash", clash({ location: { type: "in_person", officeId: "austin-central", roomName: "Training Room" } }) === 0);
  t("Clash: draft is not a clash", clash({ status: "draft" }) === 0);

  // Average RSVP rate
  const avgOne = averageRsvpRate({ ...d, events: [e1], rsvps: ans(3) }, broker, now);
  t("Average RSVP rate of one event = 3/12", avgOne !== null && Math.abs(avgOne - 3 / 12) < 1e-9);
  const e2 = { ...e1, id: "y-test" };
  const avgTwo = averageRsvpRate({ ...d, events: [e1, e2], rsvps: [...ans(3), ...ans(9).map((r) => ({ ...r, id: `${r.id}-y`, eventId: "y-test" }))] }, broker, now);
  t("Average RSVP rate is the mean of events", avgTwo !== null && Math.abs(avgTwo - 0.5) < 1e-9);
  t("Average RSVP rate ignores events beyond 30 days", averageRsvpRate({ ...d, events: [{ ...e1, startAt: atTime(addDays(now, 31), 13).toISOString(), endAt: atTime(addDays(now, 31), 14).toISOString() }] }, broker, now) === null);

  // Tabs
  t("Tab: upcoming", tabOf(ev("home-mixer"), now) === "upcoming");
  t("Tab: drafts", tabOf(ev("q4-tax"), now) === "drafts");
  t("Tab: past", tabOf(ev("q2-town-hall"), now) === "past");
  t("Tab: cancelled", tabOf(ev("offsite"), now) === "cancelled");
  t("Tab: recurring with future dates is upcoming", tabOf(ev("monday-sales"), now) === "upcoming");

  // Actionability
  t("Broker: Austin Central row actionable", isActionable(broker, ev("monday-sales")));
  t("Broker: brokerage row read-only", !isActionable(broker, ev("q3-town-hall")));
  t("Admin: brokerage row actionable", isActionable(admin, ev("q3-town-hall")));
  t("Broker: no Dallas North rows", !manageableList(broker, d.events).some((e) => e.ownerUnitId === "dallas-north"));
  t("Admin: sees Dallas North rows", manageableList(admin, d.events).some((e) => e.ownerUnitId === "dallas-north"));
  t("Personal events never listed", manageableList(admin, d.events).every((e) => !e.isPersonal));

  // Duplicate
  const dup1 = duplicateDraft(ev("photo-workshop"), now);
  t("Duplicate: title prefixed", dup1.title === "Copy of Listing Photography Workshop");
  t("Duplicate one-off: one week later", dup1.date === "2026-09-17" && dup1.startTime === "14:00");
  const dup2 = duplicateDraft(ev("monday-sales"), now);
  t("Duplicate recurring: next date", dup2.date === "2026-09-07" && !!dup2.recurrence);
  const dup3 = duplicateDraft(ev("compliance-refresher"), now);
  t("Duplicate: RSVP deadline moves with date", dup3.rsvpDeadline === "2026-09-23");

  // Delete
  t("Delete: draft allowed for its office admin", canDeleteDraft(broker, ev("q4-tax")).allowed);
  t("Delete: published blocked with reason", !canDeleteDraft(admin, ev("monday-sales")).allowed && /Only drafts/.test(canDeleteDraft(admin, ev("monday-sales")).reason));

  // Reinstate scope
  const ll = ev("lunch-learn");
  const occs = expandOccurrences(ll, now, addDays(now, 40)).filter((o) => new Date(o.startAt) > now);
  const [a, b, c] = [occs[0]!.occurrenceDate, occs[1]!.occurrenceDate, occs[2]!.occurrenceDate];
  const cf = cancelInSeries(ll, a, "following", "Paused", NOW).upserts[0]!;
  t("Reinstate default scope = cancel scope", cancelScopeOf(cf, b) === "following" && cancelScopeOf(ev("offsite"), null) === "all");
  const one = reinstateInSeries(cf, b, NOW, "occurrence").upserts[0]!;
  t("Reinstate this date only: just that date back", !currentOccurrence(one, b)?.cancelled && !!currentOccurrence(one, a)?.cancelled && !!currentOccurrence(one, c)?.cancelled);
  const fol = reinstateInSeries(cf, b, NOW, "following").upserts[0]!;
  t("Reinstate this and following: earlier stays cancelled", !!currentOccurrence(fol, a)?.cancelled && !currentOccurrence(fol, b)?.cancelled && !currentOccurrence(fol, c)?.cancelled);
  const all = reinstateInSeries(cf, b, NOW, "all").upserts[0]!;
  t("Reinstate all: nothing cancelled", [a, b, c].every((x) => !currentOccurrence(all, x)?.cancelled));
  const whole = cancelInSeries(ll, a, "all", "Ended", NOW).upserts[0]!;
  const w1 = reinstateInSeries(whole, b, NOW, "occurrence").upserts[0]!;
  t("Reinstate one date of a cancelled series", w1.status === "published" && !currentOccurrence(w1, b)?.cancelled && !!currentOccurrence(w1, a)?.cancelled && !!currentOccurrence(w1, c)?.cancelled);

  // Bulk
  t("Bulk cancel: all cancellable", bulkCancelEligibility(broker, [ev("monday-sales"), ev("mortgage-lunch")], now).allowed);
  const mixed = bulkCancelEligibility(broker, [ev("monday-sales"), ev("q3-town-hall")], now);
  t("Bulk cancel: blocked with reason when one isn't", !mixed.allowed && mixed.reason.includes("Summit Q3 Town Hall"));
  t("Bulk cancel: drafts block", !bulkCancelEligibility(admin, [ev("q4-tax")], now).allowed);
  const targets = bulkRemindTargets(d, broker, [ev("fair-housing-metro"), ev("q3-town-hall"), ev("mortgage-lunch")], now);
  t("Bulk remind: only actionable RSVP events", targets.length === 1 && targets[0]!.event.id === "fair-housing-metro");
  t("Bulk remind: targets are the non-responders", targets[0]!.personIds.every((p) => !d.rsvps.some((r) => r.eventId === "fair-housing-metro" && r.personId === p)));

  const failed = cases.filter(([, ok]) => !ok).map(([n]) => n);
  t("Bulk cancel lists only repeating events", (() => { const r = recurringInBulk(d.events); return r.length > 0 && r.every((e) => !!e.recurrence) && !r.some((e) => e.id === "home-mixer"); })());
  return { total: cases.length, failed };
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("manageCheck.ts")) {
  const r = runManageCheck();
  console.log(JSON.stringify(r, null, 2));
  if (r.failed.length) process.exit(1);
}
