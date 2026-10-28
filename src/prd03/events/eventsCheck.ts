import { buildActor, seedPrd03 } from "../seed";
import { applyViewingAs } from "../bridge";
import { addDays, today } from "../dates";
import { expandOccurrences } from "./recurrence";
import { getVisibleEvents, type EventFilters } from "./visibility";
import { CATEGORY_IDS } from "./categories";

/** Calendar event tests. Run: bun src/prd03/events/eventsCheck.ts */
export function runEventsCheck() {
  const d = seedPrd03();
  const base = buildActor(d, "melissa-davis");
  const agent = applyViewingAs(base, "Agent"), broker = applyViewingAs(base, "Broker"), admin = applyViewingAs(base, "Admin");
  const range = { start: addDays(today(), -70), end: addDays(today(), 110) };
  const f = (x: Partial<EventFilters> = {}): EventFilters => ({ calendars: CATEGORY_IDS, office: "all", includeBelow: false, showCancelled: false, q: "", ...x });
  const ids = (u: typeof agent, x?: Partial<EventFilters>) => new Set(getVisibleEvents(u, f(x), range, d).map((v) => v.event.id));
  const cases: [string, boolean][] = [];
  const t = (n: string, ok: boolean) => cases.push([n, ok]);

  // expandOccurrences
  const base0 = new Date(2026, 8, 7, 9, 30); // Monday
  const mk = (recurrence: Parameters<typeof expandOccurrences>[0]["recurrence"]) => ({ id: "x", startAt: base0.toISOString(), endAt: new Date(base0.getTime() + 3600000).toISOString(), recurrence });
  const sep = [new Date(2026, 8, 1), new Date(2026, 9, 1)] as const;
  const wk = expandOccurrences(mk({ freq: "weekly", byWeekday: [1, 3] }), ...sep);
  t("Weekly Mon+Wed in Sept from Sep 7", wk.map((o) => o.occurrenceDate).join() === "2026-09-07,2026-09-09,2026-09-14,2026-09-16,2026-09-21,2026-09-23,2026-09-28,2026-09-30");
  const bi = expandOccurrences(mk({ freq: "biweekly" }), ...sep);
  t("Biweekly Mondays", bi.map((o) => o.occurrenceDate).join() === "2026-09-07,2026-09-21");
  const mo = expandOccurrences({ ...mk({ freq: "monthly", byWeekday: [5] }), startAt: new Date(2026, 7, 7, 16).toISOString(), endAt: new Date(2026, 7, 7, 17).toISOString() }, new Date(2026, 7, 1), new Date(2026, 11, 1));
  t("Monthly first Friday", mo.map((o) => o.occurrenceDate).join() === "2026-08-07,2026-09-04,2026-10-02,2026-11-06");
  const md = expandOccurrences(mk({ freq: "monthly" }), base0, new Date(2026, 11, 31));
  t("Monthly same day of month", md.map((o) => o.occurrenceDate).join() === "2026-09-07,2026-10-07,2026-11-07,2026-12-07");
  t("Until is inclusive and stops", expandOccurrences(mk({ freq: "weekly", until: new Date(2026, 8, 21, 23).toISOString() }), ...sep).length === 3);
  t("Count limits total even when range starts later", expandOccurrences(mk({ freq: "weekly", count: 3 }), new Date(2026, 8, 15), new Date(2026, 11, 1)).length === 1);
  t("Daily", expandOccurrences(mk({ freq: "daily", count: 5 }), ...sep).length === 5);
  t("Non-recurring outside range is empty", expandOccurrences(mk(null), new Date(2026, 9, 1), new Date(2026, 9, 2)).length === 0);
  const neg = getVisibleEvents(agent, f({ q: "Negotiation" }), range, d);
  t("Negotiation Skills Series has exactly 3 sessions", neg.length === 3);
  const mon = getVisibleEvents(agent, f({ q: "Monday Sales" }), { start: new Date(2026, 8, 1), end: new Date(2026, 9, 1) }, d);
  t("Monday Sales Meeting every Monday in Sept", mon.map((v) => v.occ.occurrenceDate).join() === "2026-09-07,2026-09-14,2026-09-21,2026-09-28" && mon.every((v) => new Date(v.occ.startAt).getDay() === 1));

  // getVisibleEvents
  const a = ids(agent), b = ids(broker), ad = ids(admin), adC = ids(admin, { showCancelled: true });
  t("Agent sees brokerage-wide, training, Austin Central, Austin Metro", ["q3-town-hall", "social-media", "monday-sales", "metro-tour"].every((x) => a.has(x)));
  t("Agent does not see Dallas, Downtown-only, Cedar Park-only", ["dn-clinic", "dn-tour", "downtown-tour", "photo-workshop", "cp-huddle"].every((x) => !a.has(x)));
  t("Agent does not see drafts", !a.has("q4-tax") && !a.has("awards-dinner"));
  t("Agent sees own personal events", ["p-listing", "p-pickup", "p-amy", "p-yoga"].every((x) => a.has(x)));
  t("Broker sees Austin Central draft but not brokerage draft", b.has("q4-tax") && !b.has("awards-dinner"));
  t("Broker still does not see Dallas", !b.has("dn-clinic"));
  t("Admin sees every office and all drafts", ["dn-clinic", "downtown-tour", "cp-huddle", "q4-tax", "awards-dinner"].every((x) => ad.has(x)));
  t("Cancelled hidden by default, shown when enabled for Admin and Agent", !ad.has("offsite") && adC.has("offsite") && ids(agent, { showCancelled: true }).has("offsite"));
  const dana = buildActor(d, "dana-whitfield");
  t("Personal events private: Dana and Admin-acting others can't see Melissa's", !ids(dana).has("p-listing") && !ids(applyViewingAs(buildActor(d, "renata-okafor"), "Admin")).has("p-yoga"));
  t("Dana sees her own draft", ids(dana).has("q4-tax"));
  t("Calendar filter hides personal", !ids(agent, { calendars: CATEGORY_IDS.filter((c) => c !== "personal") }).has("p-listing"));
  t("Office filter brokerage-only", [...ids(agent, { office: "brokerage" })].every((x) => d.events.find((e) => e.id === x)!.ownerUnitId === "summit"));
  t("Search by host name", ids(agent, { q: "Skye" }).has("social-media") && !ids(agent, { q: "Skye" }).has("monday-sales"));

  const failed = cases.filter(([, ok]) => !ok);
  return { total: cases.length, passed: cases.length - failed.length, failed: failed.map(([n]) => n) };
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("eventsCheck.ts")) {
  const r = runEventsCheck();
  console.log(JSON.stringify(r, null, 2));
  if (r.failed.length) process.exit(1);
}
