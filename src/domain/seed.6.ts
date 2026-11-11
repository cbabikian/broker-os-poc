/**
 * Phase 6 seed (who can do what). Fictional data only: the association, both member-benefit brokerages, their people,
 * offices and transactions, and every name and address here are invented (.example domains). Runs after
 * enrichPhase5. Data version 12.
 *
 * What it seeds and which flow it shows:
 * - Summit's five role templates (they reproduce today's visibility, so phases 1-5 don't move) and two custom roles
 *   ("Office manager (own offices)", "Personal assistant");
 * - products per person: Jordan has Cloud CMA added, Skye has Authentisign removed: two agents, one role, different
 *   products (no "Agent 1 / Agent 2");
 * - offices: Avery Brooks has a secondary office set by Melissa (not locked), Hannah Cole one set by Melissa and locked;
 * - a team led by Rachel Nguyen, and Mia Laurent, a personal assistant Jordan named for his files;
 * - the next roster file from the Hill Country Association of REALTORS® (fictional), which disagrees with both of
 *   Melissa's office changes, moves one Summit agent, ends one membership, and moves people at two member-benefit
 *   brokerages on Broker Edition (Cedar Ridge Realty) and Broker Lite (Pinewood Realty);
 * - Cedar Ridge's upgrade to its own Broker OS client, with onboarding having already set up two people in the new
 *   client: one with the same account (matched) and one with a different account on the same work email (a conflict).
 */
import type {
  AccessData,
  AppData,
  MemberUser,
  Person,
  PlatformUser,
  RoleDef,
  RoleId,
  Src,
  UserAccess,
} from "./types";
import { DEMO_PASSWORD } from "./seed.5";

export const HCAR = "hcar";
export const CEDAR = "cedar";
export const PINEWOOD = "pinewood";

export function enrichPhase6(d: AppData): AppData {
  d.version = 12;
  const at = new Date(d.now).toISOString();
  const ago = (days: number) =>
    new Date(new Date(d.now).getTime() - days * 86_400_000).toISOString();
  const seed: Src = { by: "seed", at: ago(200) };
  const feedSrc: Src = { by: "feed", at: ago(30) };
  const lwa = d.lwa!;

  // A personal assistant (new persona): Jordan names her for his files.
  const mia: Person = {
    id: "mia",
    name: "Mia Laurent",
    initials: "ML",
    role: "agent",
    title: "Personal assistant",
    officeId: "aus",
    email: "mia.laurent@summitrealty.example",
  };
  d.people = [
    ...d.people.map((p) => (p.id === "agent-6" ? { ...p, title: "Agent · Nguyen Team lead" } : p)),
    mia,
  ]; // never mutate the shared seed array: buildSeed runs again on every reset
  lwa.accounts.push({
    id: "lwa-mia",
    email: mia.email,
    emailVerifiedAt: ago(60),
    firstName: "Mia",
    lastName: "Laurent",
    createdAt: ago(60),
    createdVia: "seed",
    hasPassword: true,
    demoPassword: DEMO_PASSWORD,
    idpLinks: [],
    personId: "mia",
  });
  lwa.users.push({
    id: "usr-mia",
    personId: "mia",
    firstName: "Mia",
    lastName: "Laurent",
    email: mia.email,
    roleId: "agent",
    officeIds: ["aus"],
    status: "active",
    lwaId: "lwa-mia",
    source: "admin",
    createdAt: ago(60),
    createdBy: "melissa",
  });

  const tpl = (
    base: RoleId,
    name: string,
    scope: RoleDef["scope"],
    defaults: RoleDef["defaults"],
  ): RoleDef => ({
    id: `role-${base}`,
    clientId: "summit",
    name,
    base,
    scope,
    defaults,
    locked: true,
    src: seed,
  });
  const roles: RoleDef[] = [
    tpl("agent", "Agent", "own", ["transact", "authentisign"]),
    tpl("tc", "Transaction Coordinator", "all", ["transact", "authentisign", "brokeros"]),
    tpl("reviewer", "Compliance Reviewer", "all", ["transact", "brokeros"]),
    tpl("office_manager", "Office Manager", "all", [
      "transact",
      "authentisign",
      "brokeros",
      "backoffice",
    ]),
    tpl("broker", "Managing Broker", "all", ["transact", "authentisign", "brokeros", "backoffice"]),
    {
      id: "role-om-offices",
      clientId: "summit",
      name: "Office manager (own offices)",
      base: "office_manager",
      scope: "offices",
      defaults: ["transact", "authentisign", "brokeros"],
      locked: false,
      src: { by: "person", who: "Melissa Davis", at: ago(20) },
    },
    {
      id: "role-assistant",
      clientId: "summit",
      name: "Personal assistant",
      base: "agent",
      scope: "own",
      defaults: ["transact"],
      locked: false,
      src: { by: "person", who: "Melissa Davis", at: ago(20) },
    },
  ];

  const users: Record<string, UserAccess> = {};
  for (const u of lwa.users) {
    if (u.status === "deactivated" && !u.personId) continue;
    const officeSrc: Record<string, Src> = {};
    for (const o of u.officeIds) officeSrc[o] = u.roleId === "agent" ? feedSrc : seed;
    users[u.id] = {
      userId: u.id,
      roleId: `role-${u.roleId}`,
      roleSrc: seed,
      officeSrc,
      adds: [],
      removes: [],
    };
  }
  users["usr-mia"]!.roleId = "role-assistant";
  users["usr-mia"]!.roleSrc = { by: "person", who: "Melissa Davis", at: ago(20) };
  const byMelissa = (days: number, locked = false): Src => ({
    by: "person",
    who: "Melissa Davis",
    at: ago(days),
    ...(locked ? { locked } : {}),
  });
  users["usr-jordan"]!.adds.push({ product: "cloudcma", src: byMelissa(14) });
  users["usr-agent-1"]!.removes.push({ product: "authentisign", src: byMelissa(10) });
  // Two secondary offices set by Melissa: one unlocked (the feed will replace it), one locked (the feed must not).
  const addSecondary = (uid: string, office: string, src: Src) => {
    const u = lwa.users.find((x) => x.id === uid)!;
    u.officeIds.push(office);
    users[uid]!.officeSrc[office] = src;
  };
  addSecondary("usr-agent-3", "hou", byMelissa(12));
  addSecondary("usr-agent-4", "aus", byMelissa(9, true));

  // Feed: the next roster file. One Summit agent with live files in their office moves; one membership ends.
  const mover =
    ["agent-5", "agent-11", "agent-14"].find((id) =>
      d.transactions.some(
        (t) =>
          t.agentId === id &&
          t.status === "active" &&
          t.officeId === d.people.find((p) => p.id === id)?.officeId,
      ),
    ) ?? "agent-5";
  const moverUser = lwa.users.find((u) => u.personId === mover)!;
  const moveTo = moverUser.officeIds[0] === "aus" ? "sat" : "aus";

  const A = (
    id: string,
    clientId: string,
    first: string,
    last: string,
    role: RoleId,
    officeIds: string[],
    lwaId: string | undefined,
    signIn: MemberUser["signIn"],
    extra: Partial<MemberUser> = {},
  ): MemberUser => ({
    id,
    clientId,
    firstName: first,
    lastName: last,
    email:
      `${first}.${last}@${clientId === PINEWOOD ? "pinewoodrealty" : "cedarridge"}.example`.toLowerCase(),
    ...(lwaId ? { lwaId } : {}),
    role,
    officeIds,
    status: "active",
    signIn,
    src: feedSrc,
    ...extra,
  });
  const memberUsers: MemberUser[] = [
    A("mu-pat", CEDAR, "Pat", "Morales", "broker", ["ced-main"], "lwa-pat", "association SSO"),
    A("mu-lena", CEDAR, "Lena", "Brooks", "agent", ["ced-main"], "lwa-lena", "association SSO"),
    A("mu-omar", CEDAR, "Omar", "Shah", "agent", ["ced-lake"], "lwa-omar", "MLS SSO"),
    A("mu-nina", CEDAR, "Nina", "Patel", "agent", ["ced-main"], "lwa-nina", "password"),
    A("mu-theo", CEDAR, "Theo", "Grant", "agent", ["ced-lake"], undefined, "association SSO"),
    A("mu-sam-c", CEDAR, "Sam", "Ruiz", "agent", ["ced-lake"], "lwa-sam", "association SSO"),
    A("mu-dev", PINEWOOD, "Dev", "Okafor", "broker", ["pin-dt"], "lwa-dev", "association SSO"),
    A("mu-ivy", PINEWOOD, "Ivy", "Chen", "agent", ["pin-dt"], "lwa-ivy", "association SSO"),
    A("mu-sam-p", PINEWOOD, "Sam", "Ruiz", "agent", ["pin-n"], "lwa-sam", "association SSO"),
    // Set up ahead of the upgrade by onboarding in the target client.
    {
      ...A(
        "pre-pat",
        "cedar-os",
        "Pat",
        "Morales",
        "broker",
        ["ced-main"],
        "lwa-pat",
        "association SSO",
      ),
      preCreatedBy: "Lone Wolf onboarding",
      src: { by: "person", who: "Lone Wolf onboarding", at: ago(3) },
    },
    {
      ...A(
        "pre-nina",
        "cedar-os",
        "Nina",
        "Patel",
        "agent",
        ["ced-main"],
        "lwa-nina-dup",
        "password",
      ),
      preCreatedBy: "Lone Wolf onboarding",
      src: { by: "person", who: "Lone Wolf onboarding", at: ago(3) },
    },
  ];
  // Their Lone Wolf Accounts (phase 5 model). Nina's own account is on a personal address; onboarding's duplicate is on her work email.
  const acct = (id: string, email: string, first: string, last: string, days: number) =>
    lwa.accounts.push({
      id,
      email,
      emailVerifiedAt: ago(days),
      firstName: first,
      lastName: last,
      createdAt: ago(days),
      createdVia: "seed",
      hasPassword: true,
      demoPassword: DEMO_PASSWORD,
      idpLinks: [],
    });
  acct("lwa-pat", "pat.morales@cedarridge.example", "Pat", "Morales", 400);
  acct("lwa-lena", "lena.brooks@cedarridge.example", "Lena", "Brooks", 300);
  acct("lwa-omar", "omar.shah@cedarridge.example", "Omar", "Shah", 280);
  acct("lwa-nina", "nina.patel@mailbox.example", "Nina", "Patel", 500);
  acct("lwa-nina-dup", "nina.patel@cedarridge.example", "Nina", "Patel", 3);
  acct("lwa-sam", "sam.ruiz@mailbox.example", "Sam", "Ruiz", 350);
  acct("lwa-dev", "dev.okafor@pinewoodrealty.example", "Dev", "Okafor", 420);
  acct("lwa-ivy", "ivy.chen@pinewoodrealty.example", "Ivy", "Chen", 210);

  const tx = (
    id: string,
    clientId: string,
    officeId: string,
    agentId: string,
    address: string,
    n: number,
  ) => ({
    id,
    clientId,
    officeId,
    agentId,
    address,
    ref: `${clientId === PINEWOOD ? "PW" : "CR"}-${2600 + n}`,
    status: "active" as const,
    docs: [
      "Residential Contract",
      "Seller's Disclosure Notice",
      n % 2 ? "Third Party Financing Addendum" : "Lead-Based Paint Addendum",
    ],
  });

  const access: AccessData = {
    clients: [
      { id: "summit", name: "Summit Realty Group", kind: "brokerage", edition: "pro" },
      {
        id: HCAR,
        name: "Hill Country Association of REALTORS®",
        kind: "association",
        edition: "agent",
      },
      {
        id: CEDAR,
        name: "Cedar Ridge Realty",
        kind: "brokerage",
        benefitOf: HCAR,
        edition: "edition",
      },
      {
        id: PINEWOOD,
        name: "Pinewood Realty",
        kind: "brokerage",
        benefitOf: HCAR,
        edition: "lite",
      },
    ],
    roles,
    users,
    licences: [
      { clientId: "summit", product: "transact", seats: null },
      { clientId: "summit", product: "brokeros", seats: null },
      { clientId: "summit", product: "authentisign", seats: 40 },
      { clientId: "summit", product: "backoffice", seats: 8 },
      { clientId: "summit", product: "cloudcma", seats: 3 },
    ],
    teams: [
      {
        id: "team-nguyen",
        clientId: "summit",
        name: "Nguyen Team",
        leadId: "usr-agent-6",
        memberIds: ["usr-agent-6", "usr-agent-9", "usr-agent-12"],
        label: "Austin",
      },
    ],
    delegations: [
      {
        id: "del-1",
        clientId: "summit",
        agentId: "usr-jordan",
        assistantId: "usr-mia",
        grantedBy: "usr-jordan",
        at: ago(7),
      },
    ],
    archives: [],
    memberOffices: [
      {
        id: "ced-main",
        clientId: CEDAR,
        name: "Cedar Ridge · Main Street",
        city: "Georgetown",
        code: "CRM",
        active: true,
      },
      {
        id: "ced-lake",
        clientId: CEDAR,
        name: "Cedar Ridge · Lakeway",
        city: "Lakeway",
        code: "CRL",
        active: true,
      },
      {
        id: "pin-dt",
        clientId: PINEWOOD,
        name: "Pinewood · Downtown",
        city: "San Marcos",
        code: "PWD",
        active: true,
      },
      {
        id: "pin-n",
        clientId: PINEWOOD,
        name: "Pinewood · North",
        city: "Kyle",
        code: "PWN",
        active: true,
      },
    ],
    memberTx: [
      tx("mtx-1", CEDAR, "ced-main", "mu-lena", "41 Juniper Hollow Dr", 1),
      tx("mtx-2", CEDAR, "ced-lake", "mu-omar", "9 Quarry Bluff Ct", 2),
      tx("mtx-3", CEDAR, "ced-lake", "mu-omar", "220 Mesa Verde Trl", 3),
      tx("mtx-4", CEDAR, "ced-main", "mu-pat", "1800 Live Oak Pkwy", 4),
      tx("mtx-5", PINEWOOD, "pin-dt", "mu-ivy", "77 Riverbend Ln", 5),
      tx("mtx-6", PINEWOOD, "pin-dt", "mu-ivy", "315 Cypress Mill Rd", 6),
      tx("mtx-7", PINEWOOD, "pin-n", "mu-sam-p", "12 Plum Creek Ct", 7),
    ],
    memberUsers,
    feed: [
      { userId: "usr-agent-3", status: "active", officeIds: ["aus"] },
      { userId: "usr-agent-4", status: "active", officeIds: ["sat"] },
      { userId: moverUser.id, status: "active", officeIds: [moveTo] },
      { userId: "usr-agent-13", status: "inactive", officeIds: ["sat"] },
      { userId: "mu-omar", status: "active", officeIds: ["ced-main"] },
      { userId: "mu-lena", status: "active", officeIds: ["ced-main"], role: "broker" },
      { userId: "mu-ivy", status: "active", officeIds: ["pin-n"] },
    ],
    syncLog: [],
    upgrades: [],
    seq: 0,
  };
  d.access = access;
  return d;
}
