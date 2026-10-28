import type { Actor, Department, Org, Person, Prd03Data, RoleAssignment } from "./types";
import { addDays, atTime, today } from "./dates";
import { seedEvents } from "./events/seedEvents";
import { linkEventsToResources } from "./resources/eventHolds";
import { seedResources } from "./resources/seed";
import { seedEventAudit, seedRsvps } from "./events/seedRsvps";
import emilyPhoto from "@/assets/agent-emily-carter.jpg";

export const PRD03_DATA_VERSION = 11;
export const DEFAULT_PERSONA_ID = "melissa-davis";
export const ROOT_UNIT_ID = "summit";

/** Summit Realty Group: Brokerage > Region > Office > Team. Office ids are unchanged. */
export const SEED_ORG: Org = {
  levels: [
    { id: "lvl-brokerage", label: "Brokerage", rank: 0 },
    { id: "lvl-region", label: "Region", rank: 1 },
    { id: "lvl-office", label: "Office", rank: 2 },
    { id: "lvl-team", label: "Team", rank: 3 },
  ],
  units: [
    { id: ROOT_UNIT_ID, name: "Summit Realty Group", parentId: null, levelId: "lvl-brokerage", isLocation: false },
    { id: "austin-metro", name: "Austin Metro", parentId: ROOT_UNIT_ID, levelId: "lvl-region", isLocation: false },
    { id: "dallas-fort-worth", name: "Dallas-Fort Worth", parentId: ROOT_UNIT_ID, levelId: "lvl-region", isLocation: false },
    { id: "austin-central", name: "Austin Central Office", parentId: "austin-metro", levelId: "lvl-office", isLocation: true },
    { id: "austin-downtown", name: "Austin Downtown Office", parentId: "austin-metro", levelId: "lvl-office", isLocation: true },
    { id: "cedar-park", name: "Cedar Park Office", parentId: "austin-metro", levelId: "lvl-office", isLocation: true },
    { id: "dallas-north", name: "Dallas North Office", parentId: "dallas-fort-worth", levelId: "lvl-office", isLocation: true },
    { id: "hill-country-team", name: "Hill Country Team", parentId: "austin-central", levelId: "lvl-team", isLocation: false },
    { id: "lakeshore-group", name: "Lakeshore Group", parentId: "austin-central", levelId: "lvl-team", isLocation: false },
  ],
};

const MELISSA_PHOTO = "/__l5e/assets-v1/1992fc0a-cbe8-4dd8-9662-5cc77a3dbe78/melissa-avatar.png";

const p = (id: string, name: string, title: string, homeUnitId: string, jobRole: Person["jobRole"], opts: { existing?: boolean; isNew?: boolean; photo?: string } = {}): Person => ({
  id, name, title, homeUnitId, jobRole,
  email: `${id.replace("-", ".")}@summitrealty.example`,
  initials: name.split(" ").map((s) => s[0]).join("").slice(0, 2),
  ...(opts.photo ? { photo: opts.photo } : {}),
  existingDashboardPerson: !!opts.existing,
  isNewAgent: !!opts.isNew,
});

/** Additive directory. People already named on Home are linked by name; their Home data is untouched. */
export const SEED_PEOPLE: Person[] = [
  p("melissa-davis", "Melissa Davis", "Senior Agent", "austin-central", "agent", { existing: true, photo: MELISSA_PHOTO }),
  p("michael-torres", "Michael Torres", "Agent", "hill-country-team", "agent", { existing: true }),
  p("jenna-morgan", "Jenna Morgan", "Agent", "hill-country-team", "agent", { existing: true }),
  p("emily-carter", "Emily Carter", "Agent", "lakeshore-group", "agent", { existing: true, photo: emilyPhoto }),
  p("chris-boone", "Chris Boone", "Agent", "lakeshore-group", "agent", { existing: true, isNew: true }),
  p("dana-whitfield", "Dana Whitfield", "Office Manager", "austin-central", "office_manager", { existing: true }),
  p("sam-ellis", "Sam Ellis", "Front Desk Coordinator", "austin-central", "staff", { existing: true }),
  p("jessica-martinez", "Jessica Martinez", "Agent", "austin-downtown", "agent", { existing: true }),
  p("priya-nair", "Priya Nair", "Agent", "austin-downtown", "agent", { existing: true }),
  p("alicia-reyes", "Alicia Reyes", "Office Manager", "austin-downtown", "office_manager", { existing: true }),
  p("david-kim", "David Kim", "Agent", "dallas-north", "agent", { existing: true }),
  p("maria-gonzalez", "Maria Gonzalez", "Office Manager", "dallas-north", "office_manager", { existing: true }),
  p("tara-whitmore", "Tara Whitmore", "Agent", "dallas-north", "agent", { isNew: true }),
  p("kevin-brandt", "Kevin Brandt", "Agent", "dallas-north", "agent"),
  p("rachel-nguyen", "Rachel Nguyen", "Office Manager", "cedar-park", "office_manager"),
  p("luis-herrera", "Luis Herrera", "Agent", "cedar-park", "agent", { isNew: true }),
  p("renata-okafor", "Renata Okafor", "Brokerage Operations Admin", ROOT_UNIT_ID, "ops_admin"),
  p("jordan-ellis", "Jordan Ellis", "Compliance Officer", ROOT_UNIT_ID, "compliance_officer"),
  p("skye-patel", "Skye Patel", "Training Coordinator", ROOT_UNIT_ID, "staff"),
];

const OFFICE_ADMINS: Record<string, string[]> = {
  "dana-whitfield": ["austin-central"],
  "alicia-reyes": ["austin-downtown"],
  "maria-gonzalez": ["dallas-north"],
  "rachel-nguyen": ["cedar-park"],
};

export const SEED_ROLES: RoleAssignment[] = SEED_PEOPLE.map((x) =>
  x.id === "renata-okafor"
    ? { personId: x.id, role: "brokerage_admin", managedUnitIds: [ROOT_UNIT_ID] }
    : OFFICE_ADMINS[x.id]
      ? { personId: x.id, role: "office_admin", managedUnitIds: OFFICE_ADMINS[x.id] ?? [] }
      : { personId: x.id, role: "agent", managedUnitIds: [] },
);

export const SEED_DEPARTMENTS: Department[] = [
  { id: "dept-ops", name: "Operations", memberIds: ["renata-okafor"] },
  { id: "dept-compliance", name: "Compliance", memberIds: ["jordan-ellis"] },
  { id: "dept-funding", name: "Funding & Transactions", memberIds: [] },
  { id: "dept-marketing", name: "Marketing", memberIds: [] },
  { id: "dept-training", name: "Training", memberIds: ["skye-patel"] },
];

/** All dates derive from DEMO_TODAY via today(). */
export function seedPrd03(): Prd03Data {
  const base = seedBase();
  const rsvps = seedRsvps(base);
  return { ...base, rsvps, auditLog: [...seedEventAudit(base.events), ...base.auditLog] };
}

function seedBase(): Prd03Data {
  return {
    version: PRD03_DATA_VERSION,
    org: SEED_ORG,
    departments: SEED_DEPARTMENTS,
    people: SEED_PEOPLE,
    roleAssignments: SEED_ROLES,
    notifications: seedNotifications(),
    auditLog: [{
      id: "audit-seed", entityType: "system", entityId: "prd03", action: "seed", actorId: "system",
      at: atTime(today(), 8).toISOString(), summary: "PRD-03 demo data seeded",
    }],
    events: linkEventsToResources(seedEvents(), seedResources()).events,
    rsvps: [],
    collections: {},
  };
}

export function buildActor(data: Pick<Prd03Data, "org" | "people" | "roleAssignments">, personId: string): Actor {
  const person = (data.people.find((x) => x.id === personId) ?? data.people[0])!;
  const assignment = data.roleAssignments.find((r) => r.personId === person.id) ?? { personId: person.id, role: "agent", managedUnitIds: [] };
  return { org: data.org, person, assignment };
}

/** Three starting notifications for Melissa so the bell isn't empty. */
function seedNotifications(): Prd03Data["notifications"] {
  const at = (dayOffset: number, h: number) => atTime(addDays(today(), dayOffset), h).toISOString();
  const r = "melissa-davis";
  return [
    { id: "ntf-seed-townhall", recipientId: r, type: "event_published", title: "New event: Summit Q3 Town Hall", body: "Fri, Sep 11 at 11:00 AM", link: "/calendar/events/q3-town-hall", createdAt: at(0, 8), readAt: null },
    { id: "ntf-seed-compliance", recipientId: r, type: "event_rsvp_reminder", title: "Please RSVP: Annual Compliance Refresher", body: "Responses are required before the deadline.", link: "/calendar/events/compliance-refresher", createdAt: at(-1, 16), readAt: null },
    { id: "ntf-seed-sales", recipientId: r, type: "event_changed", title: "Updated: Sales Meeting", body: "The time changed. Now Thu, Sep 3 at 9:00 AM.", link: "/calendar/events/home-sales", createdAt: at(-2, 10), readAt: null },
  ];
}
