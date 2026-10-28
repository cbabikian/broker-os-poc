import { readFileSync } from "node:fs";
import { buildActor, seedPrd03 } from "./seed";
import { applyViewingAs } from "./bridge";
import { getAuthorizedContexts, getContextScope, homeCityForUnit, isContextScopedKind, isVisibleInContext, visibilityModeOf } from "./access";
import { can } from "./permissions";
import { isEligible } from "./eligibility";
import { mayRsvp } from "./events/rsvp";
import { getVisibleEvents } from "./events/visibility";
import { CATEGORY_IDS } from "./events/categories";
import { switchClient } from "./client";
import { addDays, today } from "./dates";
import { DIVISION_ORG, FLAT_ORG } from "./fixtures";
import type { Action, Actor, EventCategory, Org } from "./types";

/** Organizational viewing context, visibility modes and eligibility. Run: bun src/prd03/accessCheck.ts */
export function runAccessCheck() {
  const d = seedPrd03();
  const base = buildActor(d, "melissa-davis");
  const agent = applyViewingAs(base, "Agent"), broker = applyViewingAs(base, "Broker"), admin = applyViewingAs(base, "Admin");
  const cases: [string, boolean][] = [];
  const t = (name: string, ok: boolean) => cases.push([name, ok]);
  const ids = (a: Actor) => getAuthorizedContexts(a).map((c) => c.unit.id).join();
  const ev = (id: string) => d.events.find((e) => e.id === id)!;
  const range = { start: addDays(today(), -10), end: addDays(today(), 40) };
  const filters = { calendars: CATEGORY_IDS as EventCategory[], office: "all", includeBelow: false, showCancelled: false, q: "" };
  const seen = (a: Actor, ctx?: string) => new Set(getVisibleEvents(a, filters, range, d, ctx ? { contextId: ctx } : {}).map((v) => v.event.id));

  // Authorized contexts per "Viewing as" role
  const four = "austin-central,hill-country-team,lakeshore-group,dallas-north";
  t("Agent contexts", ids(agent) === four);
  t("Broker contexts", ids(broker) === four);
  t("Admin contexts = every unit", getAuthorizedContexts(admin).length === d.org.units.length && ids(admin).startsWith("summit"));
  t("Hierarchy indentation", getAuthorizedContexts(agent).find((c) => c.unit.id === "hill-country-team")?.depth === 1);
  t("Level labels from org definitions", getAuthorizedContexts(admin).find((c) => c.unit.id === "austin-metro")?.levelLabel === "Region");

  // Scope rule
  const sc = getContextScope(agent, "austin-central");
  t("Inherited = context + ancestors", sc.inherited.join() === "austin-central,austin-metro,summit");
  t("Roll-up = authorized descendants", sc.rollUp.join() === "hill-country-team,lakeshore-group");
  t("Roll-up excludes unauthorized units", getContextScope(agent, "dallas-north").rollUp.length === 0);

  // Acceptance 4: Agent in Austin Central / Dallas North
  const ac = seen(agent, "austin-central"), dn = seen(agent, "dallas-north");
  t("AC: brokerage-wide shown", ac.has("q3-town-hall"));
  t("AC: Austin Metro region event shown", ac.has("metro-tour"));
  t("AC: Austin Central event shown", ac.has("monday-sales"));
  t("AC: no Dallas events", !ac.has("dn-clinic") && !ac.has("dfw-market"));
  t("AC: restricted team huddles hidden from non-members", !ac.has("hc-huddle") && !ac.has("lg-review"));
  t("DN: Dallas North + DFW + brokerage shown", dn.has("dn-clinic") && dn.has("dfw-market") && dn.has("q3-town-hall"));
  t("DN: no Austin-only events", !dn.has("monday-sales") && !dn.has("metro-tour"));
  t("No context = unchanged behavior", !seen(agent).has("dn-clinic") && seen(agent).has("monday-sales"));

  // Inherit vs restricted
  t("Unit-only audience inherits", visibilityModeOf(ev("monday-sales")) === "inherit");
  t("Narrowed audience is restricted", visibilityModeOf(ev("new-agent-orientation")) === "restricted");
  t("Team member sees restricted team event", isVisibleInContext(ev("hc-huddle"), buildActor(d, "michael-torres"), "hill-country-team"));
  t("Office admin sees restricted team event", isVisibleInContext(ev("hc-huddle"), broker, "austin-central"));
  t("Other team member can't", !isVisibleInContext(ev("hc-huddle"), buildActor(d, "emily-carter"), "austin-central"));

  // Eligibility separate from visibility
  t("Visible but not eligible (Dallas)", can(agent, "view", ev("dn-clinic"), { contextId: "dallas-north" }).allowed && !isEligible(agent, ev("dn-clinic")));
  const resp = can(agent, "respond", ev("dn-clinic"), { contextId: "dallas-north" });
  t("Respond blocked with invite-list reason", !resp.allowed && resp.reason === "You're not on the invite list.");
  t("mayRsvp false for uninvited", !mayRsvp(agent, ev("dn-clinic")));
  t("Eligible responds in context", can(agent, "respond", ev("monday-sales"), { contextId: "austin-central" }).allowed);

  // Management identical across contexts
  const mgmt: Action[] = ["edit", "cancel", "delete", "administer", "configure", "assign", "approve"];
  const ctxs = d.org.units.map((u) => u.id);
  for (const [name, a] of [["Agent", agent], ["Broker", broker], ["Admin", admin]] as const)
    for (const id of ["monday-sales", "dn-clinic", "q3-town-hall", "hc-huddle"])
      t(`${name} ${id}: management same in every context`, mgmt.every((m) => ctxs.every((c) => can(a, m, ev(id), { contextId: c }).allowed === can(a, m, ev(id)).allowed)));
  t("Broker can't manage Dallas in Dallas context", !can(broker, "edit", ev("dn-clinic"), { contextId: "dallas-north" }).allowed);
  t("Broker manages Austin Central from Dallas context", can(broker, "edit", ev("monday-sales"), { contextId: "dallas-north" }).allowed);

  // Personal data unaffected
  const personal = d.events.filter((e) => e.isPersonal && e.ownerPersonId === "melissa-davis").map((e) => e.id);
  t("Personal events present in every context", personal.length > 0 && personal.every((id) => ctxs.every((c) => isVisibleInContext(ev(id), agent, c))));
  t("Personal kinds not context-scoped", !isContextScopedKind("rsvp") && !isContextScopedKind("notification") && isContextScopedKind("event"));

  // Client switching
  const s0 = { selectedClient: "brokerage" as const, contextId: "dallas-north", remembered: {} };
  const s1 = switchClient(s0, "personal", () => true, "austin-central");
  const s2 = switchClient({ ...s1, contextId: "austin-central" }, "brokerage", () => true, "austin-central");
  t("Switch back restores context", s1.selectedClient === "personal" && s2.contextId === "dallas-north");
  t("Unauthorized remembered context not restored", switchClient({ ...s1, contextId: "austin-central" }, "brokerage", () => false, "austin-central").contextId === "austin-central");
  t("Client switch leaves identity and permissions", buildActor(d, "melissa-davis").person.homeUnitId === "austin-central" && ids(agent) === four);

  // Office mapping
  t("Mapping: Dallas North -> dallas", homeCityForUnit(agent, "dallas-north") === "dallas");
  t("Mapping: region DFW -> dallas", homeCityForUnit(agent, "dallas-fort-worth") === "dallas");
  t("Mapping: team / root / Austin -> austin", ["hill-country-team", "summit", "austin-metro", "austin-central"].every((u) => homeCityForUnit(agent, u) === "austin"));

  // Structure-agnostic
  const probe = (org: Org, home: string): Actor => ({ org, person: { ...base.person, homeUnitId: home }, assignment: { personId: "melissa-davis", role: "agent", managedUnitIds: [] } });
  t("Flat: contexts = grants", getAuthorizedContexts(probe(FLAT_ORG, "austin-central")).map((c) => c.unit.id).join() === "austin-central,dallas-north");
  t("Division: inherited through extra level", getContextScope(probe(DIVISION_ORG, "austin-central"), "austin-central").inherited.join() === "austin-central,austin-division,summit");

  // No persona or office names in helper code
  const helpers = ["access.ts", "eligibility.ts", "client.ts"].map((f) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8")).join("\n");
  const names = [...d.people.flatMap((p) => [p.id, p.name]), ...d.org.units.flatMap((u) => [u.id, u.name])];
  t("No persona or office names in helpers", names.every((n) => !helpers.includes(`"${n}"`)));

  const failed = cases.filter(([, ok]) => !ok).map(([n]) => n);
  return { passed: cases.length - failed.length, failed };
}

console.log(JSON.stringify(runAccessCheck(), null, 2));
