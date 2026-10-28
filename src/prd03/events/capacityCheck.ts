import { seedPrd03 } from "../seed";
import type { Prd03Data } from "../types";
import { getPrd03Data, updateData, upsertRsvp } from "../store";
import { capacityError, capacityState, waitlistPosition } from "./capacity";
import { saveRsvpWithCapacity } from "./rsvpActions";
import { buildActor } from "../seed";
import { applyViewingAs } from "../bridge";
import { ASPEN_DISCLAIMER, aspenDraft, weekSummary } from "../aspen/aspen";
import { today } from "../dates";

/** Capacity/waitlist and Aspen preview tests. Run: bun src/prd03/events/capacityCheck.ts */
export function runCapacityCheck() {
  const cases: [string, boolean][] = [];
  const t = (n: string, ok: boolean) => cases.push([n, ok]);
  const d = seedPrd03();
  const ev = (id: string, x: Prd03Data = getPrd03Data()) => x.events.find((e) => e.id === id)!;
  const lux = capacityState(d, ev("luxury-workshop", d), null)!;
  t("Luxury: 11 of 12, not full", lux.going === 11 && lux.capacity === 12 && !lux.full);
  const ph = capacityState(d, ev("photo-masterclass", d), null)!;
  t("Photography: 10 of 10, full, 3 waitlisted", ph.going === 10 && ph.full && ph.waitlisted === 3);
  t("Melissa has no answer on either", !d.rsvps.some((r) => r.personId === "melissa-davis" && ["luxury-workshop", "photo-masterclass"].includes(r.eventId)));
  t("CE credits labels seeded", ev("home-ce", d).detailLabel === "3 CE Credits" && ev("ce-ethics", d).detailLabel === "4 CE Credits");

  updateData(() => seedPrd03());
  const st = saveRsvpWithCapacity(getPrd03Data(), ev("photo-masterclass"), { eventId: "photo-masterclass", occurrenceDate: null, personId: "melissa-davis", status: "going" });
  t("Going on full event joins waitlist", st === "waitlisted");
  t("Melissa is #4 on the waitlist", waitlistPosition(getPrd03Data(), ev("photo-masterclass"), null, "melissa-davis") === 4);
  const first = capacityState(getPrd03Data(), ev("photo-masterclass"), null)!.list[0]!.person.id;
  const leaver = getPrd03Data().rsvps.find((r) => r.eventId === "photo-masterclass" && r.status === "going")!.personId;
  saveRsvpWithCapacity(getPrd03Data(), ev("photo-masterclass"), { eventId: "photo-masterclass", occurrenceDate: null, personId: leaver, status: "declined" });
  const after = capacityState(getPrd03Data(), ev("photo-masterclass"), null)!;
  t("Going → Can't go promotes first waitlisted", getPrd03Data().rsvps.some((r) => r.eventId === "photo-masterclass" && r.personId === first && r.status === "going") && after.going === 10);
  t("Promoted person notified", getPrd03Data().notifications.some((n) => n.recipientId === first && n.title === "A spot opened up: you're now going to Real Estate Photography Masterclass"));
  t("Melissa moves to #3", waitlistPosition(getPrd03Data(), ev("photo-masterclass"), null, "melissa-davis") === 3);
  upsertRsvp({ eventId: "photo-masterclass", occurrenceDate: null, personId: "melissa-davis", status: "maybe" });
  t("Maybe still works when full", getPrd03Data().rsvps.some((r) => r.personId === "melissa-davis" && r.eventId === "photo-masterclass" && r.status === "maybe"));
  const ok = saveRsvpWithCapacity(getPrd03Data(), ev("luxury-workshop"), { eventId: "luxury-workshop", occurrenceDate: null, personId: "melissa-davis", status: "going" });
  t("Last spot: Going is saved as Going", ok === "going");

  t("Capacity below Going is blocked", !!capacityError(10, 11));
  t("Capacity 0 and 501 rejected; 1 and 500 allowed", !!capacityError(0, 0) && !!capacityError(501, 0) && !capacityError(1, 0) && !capacityError(500, 0));

  // Aspen: read-only
  updateData(() => seedPrd03());
  const before = JSON.stringify(getPrd03Data());
  const base = buildActor(getPrd03Data(), "melissa-davis");
  const agent = applyViewingAs(base, "Agent"), broker = applyViewingAs(base, "Broker");
  const sa = weekSummary(agent, getPrd03Data(), today()), sb = weekSummary(broker, getPrd03Data(), today());
  t("Aspen agent summary hides clashes", sa.clashes === null && sa.total > 0);
  t("Aspen broker summary includes clash list", Array.isArray(sb.clashes));
  aspenDraft(broker, getPrd03Data(), today());
  t("Aspen draft is a training follow-up", aspenDraft(broker, getPrd03Data(), today()).category === "training");
  t("Aspen never writes data", JSON.stringify(getPrd03Data()) === before);
  t("Disclaimer text", ASPEN_DISCLAIMER === "Aspen summarizes only. It does not RSVP or change your calendar.");

  return { total: cases.length, failed: cases.filter(([, ok]) => !ok).map(([n]) => n) };
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("capacityCheck.ts")) {
  const r = runCapacityCheck();
  console.log(JSON.stringify(r, null, 2));
  if (r.failed.length) process.exit(1);
}
