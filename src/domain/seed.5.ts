/**
 * Phase 5 seed (onboarding). Fictional Summit Realty data only: every name, address, domain and provider here is
 * invented (.example domains). Runs after enrichPhase4c. Data version 11.
 *
 * What is seeded, and which flow it shows:
 * - an account and an active membership for every existing persona (so nothing about phases 1–4c changes);
 * - Riley Chen: invited, already has a Lone Wolf Account from a former brokerage → sign in and connect;
 * - Sam Ortiz: invited, no account → straight to create;
 * - Dee Walker: invited 20 days ago → expired, shows as stuck; Noah Bennett: set up, never invited;
 * - "Northline Franchise SSO" (outside provider) with three test sign-ins: new person inside the claimed domain
 *   (auto-create), a person who already has an account (confirm before linking), an address outside the domain;
 * - a TransactionDesk migration batch: verified email (auto-create at first sign-in), existing account (confirm),
 *   unverified email (one code), one shared front-desk address (needs the admin), one duplicate merged by email;
 * - two transactions owned by Jordan's personal client (View all shows them; Summit staff never do).
 */
import { addDays } from "./lwa";
import type { AppData, IdentityProvider, Invitation, LwaAccount, LwaData, PlatformUser, SsoAssertion, Transaction } from "./types";

export const DEMO_PASSWORD = "Summit#2026";
export const IDP_TD = "idp-td";
export const IDP_ZIP = "idp-zip";
export const IDP_NORTHLINE = "idp-northline";
const BATCH = "td-2026-10";

/** Test sign-ins the simulated provider screens offer (what the provider would assert). */
export const SSO_PRESETS: Array<{ id: string; idpId: string; label: string; expect: string; assertion: SsoAssertion }> = [
  { id: "nl-new", idpId: IDP_NORTHLINE, label: "Taylor Reed · new to Lone Wolf", expect: "Account created, no form", assertion: { subject: "nl-1001", email: "taylor.reed@northline.example", emailVerified: true, firstName: "Taylor", lastName: "Reed" } },
  { id: "nl-existing", idpId: IDP_NORTHLINE, label: "Morgan Diaz · already has an account", expect: "Asked to confirm before anything is linked", assertion: { subject: "nl-1002", email: "morgan.diaz@northline.example", emailVerified: true, firstName: "Morgan", lastName: "Diaz" } },
  { id: "nl-outside", idpId: IDP_NORTHLINE, label: "Alex Park · address outside Northline's domain", expect: "Create form, email confirmed by a code", assertion: { subject: "nl-1003", email: "alex.park@mailbox.example", emailVerified: true, firstName: "Alex", lastName: "Park" } },
  { id: "td-casey", idpId: IDP_TD, label: "Casey Morgan · TransactionDesk, email verified", expect: "Account created at first sign-in", assertion: { subject: "td-501", email: "casey.morgan@mailbox.example", emailVerified: true, firstName: "Casey", lastName: "Morgan" } },
  { id: "td-harper", idpId: IDP_TD, label: "Harper Lin · TransactionDesk, already has an account", expect: "Confirms the account is hers", assertion: { subject: "td-502", email: "harper.lin@mailbox.example", emailVerified: true, firstName: "Harper", lastName: "Lin" } },
  { id: "td-jules", idpId: IDP_TD, label: "Jules Abara · TransactionDesk, email never verified", expect: "One code, then the create form", assertion: { subject: "td-503", email: "jules.abara@mailbox.example", emailVerified: false, firstName: "Jules", lastName: "Abara" } },
  { id: "td-pat", idpId: IDP_TD, label: "Pat Quinn · TransactionDesk, shared front-desk address", expect: "Stopped: the admin gives each person their own address", assertion: { subject: "td-504", email: "frontdesk@summitrealty.example", emailVerified: true, firstName: "Pat", lastName: "Quinn" } },
];

function personalDeals(d: AppData): Transaction[] {
  const base = d.transactions.find((t) => t.agentId === "jordan" && !t.submittedAt && t.status === "active") ?? d.transactions.find((t) => t.agentId === "jordan")!;
  const mk = (n: number, address: string, city: string, price: number): Transaction => ({
    ...structuredClone(base),
    id: `ptx-${n}`,
    ref: `P-${1000 + n}`,
    address,
    city,
    price,
    owner: "personal",
    lane: base.lane,
    locked: false,
    exemptions: [],
    history: [{ ...(base.history[0] ?? { at: d.now, by: "jordan", text: "" }), at: addDays(new Date(d.now).toISOString(), -30 * n), by: "jordan", text: "Created in Jordan's personal client (before Summit's brokerage account)" }],
  });
  const out = [mk(1, "18 Wren Hollow Ct", "Austin", 389000), mk(2, "702 Sable Creek Rd", "Round Rock", 512500)];
  for (const t of out) {
    delete t.submittedAt;
    delete t.reviewerId;
    delete (t as { brokerOSAtStart?: boolean }).brokerOSAtStart;
  }
  return out;
}

export function enrichPhase5(d: AppData): AppData {
  d.version = 11;
  const now = new Date(d.now).toISOString();
  const ago = (days: number) => addDays(now, -days);
  const accounts: LwaAccount[] = [];
  const users: PlatformUser[] = [];
  const invitations: Invitation[] = [];
  const split = (name: string) => {
    const [first, ...rest] = name.split(" ");
    return { firstName: first!, lastName: rest.join(" ") };
  };
  for (const p of d.people) {
    const acc: LwaAccount = { id: `lwa-${p.id}`, email: p.email.toLowerCase(), emailVerifiedAt: ago(200), ...split(p.name), createdAt: ago(200), createdVia: "seed", hasPassword: true, demoPassword: DEMO_PASSWORD, idpLinks: [], personId: p.id };
    // Melissa has a backup contact; Jordan (a work address, no backup) is the one the nudge is for.
    if (p.id === "melissa") acc.recovery = { phone: "512-555-0142", verifiedAt: ago(120), usableFrom: ago(113) };
    accounts.push(acc);
    users.push({ id: `usr-${p.id}`, personId: p.id, ...split(p.name), email: p.email.toLowerCase(), roleId: p.role, officeIds: [p.officeId], status: p.inactive ? "deactivated" : "active", lwaId: acc.id, source: "seed", createdAt: ago(200), createdBy: "melissa" });
  }
  const invited = (id: string, first: string, last: string, email: string, roleId: PlatformUser["roleId"], office: string, sentDaysAgo: number | null, opened?: number) => {
    users.push({ id: `usr-${id}`, firstName: first, lastName: last, email, roleId, officeIds: [office], status: sentDaysAgo === null ? "pending" : "invited", source: "admin", createdAt: ago((sentDaysAgo ?? 3) + 0), createdBy: "melissa" });
    if (sentDaysAgo !== null) invitations.push({ id: `inv-${id}`, userId: `usr-${id}`, email, createdAt: ago(sentDaysAgo), sentBy: "melissa", mailToken: `tok-${id}`, ...(opened !== undefined ? { openedAt: ago(opened) } : {}) });
  };
  // Riley already has an account (made at a former brokerage, on a personal address).
  accounts.push({ id: "lwa-riley", email: "riley.chen@mailbox.example", emailVerifiedAt: ago(400), firstName: "Riley", lastName: "Chen", createdAt: ago(400), createdVia: "seed", hasPassword: true, demoPassword: DEMO_PASSWORD, idpLinks: [], formerClients: [{ name: "Lakeside Realty", endedAt: ago(45) }] });
  invited("riley", "Riley", "Chen", "riley.chen@mailbox.example", "agent", "aus", 2);
  invited("sam", "Sam", "Ortiz", "sam.ortiz@mailbox.example", "tc", "aus", 1);
  invited("dee", "Dee", "Walker", "dee.walker@mailbox.example", "agent", "hou", 20);
  invited("ines", "Ines", "Baptiste", "ines.baptiste@mailbox.example", "agent", "sat", 6);
  invited("noah", "Noah", "Bennett", "noah.bennett@mailbox.example", "agent", "sat", null);
  // Morgan: an account on a Northline (franchise-run) address that also belongs to another client.
  accounts.push({ id: "lwa-morgan", email: "morgan.diaz@northline.example", emailVerifiedAt: ago(300), firstName: "Morgan", lastName: "Diaz", createdAt: ago(300), createdVia: "seed", hasPassword: true, demoPassword: DEMO_PASSWORD, idpLinks: [], otherClients: ["Diaz Property Team"], recovery: { email: "morgan.d@mailbox.example", verifiedAt: ago(250), usableFrom: ago(243) } });
  // Harper: a personal-address account from before the migration.
  accounts.push({ id: "lwa-harper", email: "harper.lin@mailbox.example", emailVerifiedAt: ago(500), firstName: "Harper", lastName: "Lin", createdAt: ago(500), createdVia: "seed", hasPassword: true, demoPassword: DEMO_PASSWORD, idpLinks: [] });

  const legacy = (id: string, first: string, last: string, email: string, subject: string, verified: boolean, extra: Partial<PlatformUser> = {}, mergedFrom?: string[]) =>
    users.push({ id: `usr-${id}`, firstName: first, lastName: last, email, roleId: "agent", officeIds: ["aus"], status: "pending", source: "td", createdAt: ago(9), createdBy: "sync", legacy: { product: "td", subject, emailVerifiedAtSource: verified, batchId: BATCH, ...(mergedFrom ? { mergedFrom } : {}) }, ...extra });
  legacy("casey", "Casey", "Morgan", "casey.morgan@mailbox.example", "td-501", true);
  legacy("harper", "Harper", "Lin", "harper.lin@mailbox.example", "td-502", true);
  legacy("jules", "Jules", "Abara", "jules.abara@mailbox.example", "td-503", false);
  const shared = "Shares the address frontdesk@summitrealty.example with another person. Give each their own email.";
  legacy("pat", "Pat", "Quinn", "frontdesk@summitrealty.example", "td-504", true, { needsAdmin: shared });
  legacy("lee", "Lee", "Quinn", "frontdesk@summitrealty.example", "td-505", true, { needsAdmin: shared });
  // The same person was in TransactionDesk and zipForms on one address: one user, not two (critic P13).
  legacy("remy", "Remy", "Castillo", "remy.castillo@mailbox.example", "td-506", true, {}, ["zip-7741"]);

  const idps: IdentityProvider[] = [
    { id: IDP_TD, name: "TransactionDesk", kind: "system", product: "td", domains: [], autoCreate: true, onExisting: "confirm", requireVerifiedEmail: false, defaultRoleId: "agent", defaultOfficeId: "aus" },
    { id: IDP_ZIP, name: "zipForms", kind: "system", product: "zip", domains: [], autoCreate: true, onExisting: "confirm", requireVerifiedEmail: false, defaultRoleId: "agent", defaultOfficeId: "aus" },
    { id: IDP_NORTHLINE, name: "Northline Franchise SSO", kind: "external", domains: ["northline.example"], autoCreate: true, onExisting: "confirm", requireVerifiedEmail: true, defaultRoleId: "agent", defaultOfficeId: "hou" },
  ];
  const lwa: LwaData = {
    accounts,
    users,
    invitations,
    idps,
    outbox: [
      { id: "msg-seed-1", to: "sam.ortiz@mailbox.example", channel: "email", kind: "invite", subject: "Melissa Davis invited you to Summit Realty Group", body: "Melissa Davis added you to Summit Realty Group as Transaction Coordinator. You'll create your Lone Wolf Account in one step. This link works for 14 days.", at: ago(1), link: { flow: "invite", i: "inv-sam", t: "tok-sam" } },
      { id: "msg-seed-2", to: "riley.chen@mailbox.example", channel: "email", kind: "invite", subject: "Melissa Davis invited you to Summit Realty Group", body: "Melissa Davis added you to Summit Realty Group as Agent. You already have a Lone Wolf Account on this address, so you'll sign in and connect it. Nothing new to create.", at: ago(2), link: { flow: "invite", i: "inv-riley", t: "tok-riley" } },
      { id: "msg-seed-3", to: "dee.walker@mailbox.example", channel: "email", kind: "invite", subject: "Melissa Davis invited you to Summit Realty Group", body: "Melissa Davis added you to Summit Realty Group as Agent. This link works for 14 days.", at: ago(20), link: { flow: "invite", i: "inv-dee", t: "tok-dee" } },
    ],
    codes: [],
    // The demo opens as Priya (store.ts): her account is the one signed in.
    session: { lwaId: "lwa-priya", via: "persona", at: now },
    settings: { autoInvite: true },
    managedDomains: ["summitrealty.example", "northline.example"],
    clockOffsetDays: 0,
    createdPersonIds: [],
    seq: 0,
  };
  d.lwa = lwa;
  d.personalTransactions = personalDeals(d);
  return d;
}
