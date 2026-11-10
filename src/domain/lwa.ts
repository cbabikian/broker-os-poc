/**
 * Phase 5 (onboarding): pure rules for getting people in. No writes here (those are in actions.lwa.ts).
 * The three resolvers answer "what should this person see next" from what the system can detect, so no screen
 * asks "do you already have an account?" (detect, don't ask).
 */
import type {
  AppData,
  IdentityProvider,
  Invitation,
  InvitationState,
  LwaAccount,
  LwaData,
  LwaSession,
  Person,
  PlatformUser,
  RoleId,
  SsoAssertion,
} from "./types";

export const INVITE_DAYS = 14; // as today (ExpiredInvitationScheduler)
export const RECOVERY_WAIT_DAYS = 7;
export const EMAIL_CHANGE_WAIT_DAYS = 7;
export const CODE_MINUTES = 10;
export const CODE_ATTEMPTS = 5;
export const STUCK_AFTER_DAYS = 5;
export const CLIENT_NAME = "Summit Realty Group";

export const norm = (email: string | undefined) => (email ?? "").trim().toLowerCase();
export const domainOf = (email: string | undefined) => norm(email).split("@")[1] ?? "";
export const validEmail = (email: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(norm(email));
/** Shown wherever the system must not reveal whose address it is. */
export const maskEmail = (email: string | undefined) => {
  const [u, d] = norm(email).split("@");
  if (!u || !d) return "";
  return `${u[0]}${"•".repeat(Math.max(2, Math.min(6, u.length - 1)))}@${d}`;
};
export const maskPhone = (phone: string | undefined) => (phone ? `•••-•••-${phone.replace(/\D/g, "").slice(-4)}` : "");

const DAY = 86_400_000;
export const addDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * DAY).toISOString();
export const addMinutes = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60_000).toISOString();
export const daysBetween = (a: string, b: string) => Math.floor((new Date(b).getTime() - new Date(a).getTime()) / DAY);
/** The identity flows' clock: the demo's "now" plus the days the viewer advanced (critic P17). */
export const lwaNow = (data: AppData) => addDays(new Date(data.now).toISOString(), data.lwa?.clockOffsetDays ?? 0);

export const lwaOf = (data: AppData): LwaData => data.lwa!;
export const accountByEmail = (lwa: LwaData, email: string | undefined) => {
  const e = norm(email);
  return e ? lwa.accounts.find((a) => norm(a.email) === e) : undefined;
};
export const accountById = (lwa: LwaData, id: string | undefined) => lwa.accounts.find((a) => a.id === id);
export const userOfAccount = (lwa: LwaData, lwaId: string | undefined) =>
  lwaId ? lwa.users.find((u) => u.lwaId === lwaId && u.status !== "deactivated") : undefined;
/** A mailbox an organisation runs: the client's own domains and every domain a sign-in provider is set up for. */
export const isManagedEmail = (lwa: LwaData, email: string | undefined) => {
  const d = domainOf(email);
  return Boolean(d) && (lwa.managedDomains.includes(d) || lwa.idps.some((i) => i.domains.includes(d)));
};
/**
 * A session a client's outside provider vouched for reaches that client only, until the person proves themselves
 * (password or an independent code). One definition, used by the lists, the deal page, the switcher and the writes.
 */
export const sessionScoped = (lwa: LwaData | undefined): boolean => {
  const ses = lwa?.session;
  if (!lwa || !ses || ses.via !== "idp" || ses.steppedUp) return false;
  return lwa.idps.find((i) => i.id === ses.idpId)?.kind === "external";
};
/** Is the scoped session this persona's? (Then their personal client is out of reach for now.) */
export const personalOutOfReach = (data: AppData, actor: Person): boolean => {
  const lwa = data.lwa;
  const acc = lwa?.accounts.find((a) => a.id === lwa.session?.lwaId);
  return Boolean(lwa && acc && acc.personId === actor.id && sessionScoped(lwa));
};

// ---------- invitations ----------
export function invitationState(inv: Invitation, now: string): InvitationState {
  if (inv.acceptedAt) return "accepted";
  if (inv.supersededBy) return "superseded";
  if (inv.revokedAt) return "revoked";
  return daysBetween(inv.createdAt, now) >= INVITE_DAYS ? "expired" : "open";
}
export const invitationExpiresAt = (inv: Invitation) => addDays(inv.createdAt, INVITE_DAYS);
/** The newest invitation for a user (re-send supersedes the older ones). */
export const currentInvitation = (lwa: LwaData, userId: string) =>
  lwa.invitations.filter((i) => i.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

// ---------- proof (critic P5) ----------
export interface ProofOptions {
  password: boolean;
  /** A code to the primary email. Not offered when a client controls that mailbox and the account reaches other clients. */
  emailCode: boolean;
  /** A code to the verified backup contact (never the primary's own domain when that is client-managed). */
  backupCode: boolean;
  why?: string;
}
/**
 * How a person can prove an existing account is theirs. A password always counts. A code to the primary mailbox
 * counts unless a client runs that mailbox AND the account has other clients behind it: whoever controls the
 * mailbox could otherwise read the code and take the person's other clients with it.
 */
export function proofOptions(data: AppData, account: LwaAccount, now: string): ProofOptions {
  const lwa = lwaOf(data);
  const managed = isManagedEmail(lwa, account.email);
  // "More than that organisation" includes the person's own client: their personal deals count (critic X14).
  const personal = Boolean(account.personId) && (data.personalTransactions ?? []).some((t) => t.agentId === account.personId);
  const others = (account.otherClients ?? []).length > 0 || personal;
  const emailCode = Boolean(account.email) && !(managed && others);
  const backupCode = Boolean(backupContact(account, now));
  return {
    password: account.hasPassword,
    emailCode,
    backupCode,
    ...(emailCode
      ? {}
      : { why: "This mailbox is run by an organisation and the account reaches more than that organisation, so a code sent there is not enough on its own." }),
  };
}
/** The backup contact that works right now: the current one once it has matured, else the one it replaced. */
export function backupContact(account: LwaAccount, now: string): string | undefined {
  const r = account.recovery;
  if (!r) return undefined;
  if (r.usableFrom <= now) return r.email ?? r.phone;
  return r.previous?.email ?? r.previous?.phone;
}
export const hasAnyProof = (o: ProofOptions) => o.password || o.emailCode || o.backupCode;

// ---------- resolver 1: the invitation link ----------
export type InviteBranch =
  | { kind: "not-found" }
  | { kind: "revoked" | "superseded" | "expired"; inv: Invitation; user: PlatformUser; canAskForNew: boolean }
  | { kind: "accepted"; inv: Invitation; user: PlatformUser }
  | { kind: "deactivated"; inv: Invitation; user: PlatformUser }
  /** Signed in as the invited account: one step, accept. */
  | { kind: "accept"; inv: Invitation; user: PlatformUser; account: LwaAccount }
  /** Signed in as someone else: never silently signed out (today's behaviour). */
  | { kind: "signed-in-other"; inv: Invitation; user: PlatformUser; account: LwaAccount; invitedHasAccount: boolean }
  /** An account exists on the invited email: explain, then sign in. */
  | { kind: "sign-in"; inv: Invitation; user: PlatformUser; account: LwaAccount; proof: ProofOptions; emailProven: boolean }
  /** That account is already a member here under another user row: nothing to accept. */
  | { kind: "already-member"; inv: Invitation; user: PlatformUser; account: LwaAccount }
  /** No account: straight to create. emailProven = the emailed link carried its token (a copied link does not). */
  | { kind: "create"; inv: Invitation; user: PlatformUser; emailProven: boolean };

export function resolveInvite(data: AppData, invId: string | undefined, mailToken: string | undefined, session: LwaSession | null): InviteBranch {
  const lwa = lwaOf(data);
  const inv = lwa.invitations.find((i) => i.id === invId);
  const user = inv && lwa.users.find((u) => u.id === inv.userId);
  if (!inv || !user) return { kind: "not-found" };
  const now = lwaNow(data);
  const state = invitationState(inv, now);
  if (state === "accepted") return { kind: "accepted", inv, user };
  if (user.status === "deactivated") return { kind: "deactivated", inv, user };
  if (state !== "open") return { kind: state, inv, user, canAskForNew: state !== "superseded" && !inv.newOneRequestedAt };
  // Only the emailed link proves the inbox. Without it the screens must not reveal whether the address has an
  // account (critic X7): the flow asks for a code to the invited address first, then shows the right branch.
  const tokenOk = Boolean(mailToken) && mailToken === inv.mailToken;
  const invited = accountByEmail(lwa, inv.email);
  const current = session ? accountById(lwa, session.lwaId) : undefined;
  if (current) {
    const member = userOfAccount(lwa, current.id);
    if (member && member.id !== user.id) return { kind: "already-member", inv, user, account: current };
    if (invited && invited.id === current.id) return { kind: "accept", inv, user, account: current };
    return { kind: "signed-in-other", inv, user, account: current, invitedHasAccount: Boolean(invited) };
  }
  if (invited) {
    const member = userOfAccount(lwa, invited.id);
    if (member && member.id !== user.id) return { kind: "already-member", inv, user, account: invited };
    return { kind: "sign-in", inv, user, account: invited, proof: proofOptions(data, invited, now), emailProven: tokenOk };
  }
  return { kind: "create", inv, user, emailProven: tokenOk };
}

// ---------- resolver 2: a sign-in arriving from an identity provider (SSO, or a legacy product) ----------
export type SsoBranch =
  | { kind: "unknown-provider" }
  /** Already linked: straight in. */
  | { kind: "signed-in"; account: LwaAccount; user?: PlatformUser }
  | { kind: "blocked"; reason: "no-email" | "email-unverified" | "deactivated" | "needs-admin"; detail: string; user?: PlatformUser }
  /** No Lone Wolf Account on this email and the provider may create one: no form, no password, no invitation. */
  | { kind: "auto-create"; user?: PlatformUser }
  /** No account, but the provider may not create one for this address: the create form, email locked. */
  | { kind: "create-form"; user?: PlatformUser; emailProven: boolean; why: string }
  /** An account already exists on the asserted email: the person proves it is theirs before anything is linked. */
  | { kind: "confirm-link"; account: LwaAccount; user?: PlatformUser; proof: ProofOptions; canRelease: boolean }
  /** System provider, legacy email verified at source, and the client chose to link without asking. */
  | { kind: "auto-link"; account: LwaAccount; user?: PlatformUser };

/** The client-side user rows a provider assertion could be: by legacy subject first, then by email. */
export function usersForAssertion(lwa: LwaData, idp: IdentityProvider, a: SsoAssertion): PlatformUser[] {
  const live = (rows: PlatformUser[]) => {
    // A deactivated row never shadows a live one on the same address (critic X12).
    const on = rows.filter((u) => u.status !== "deactivated");
    return on.length ? on : rows;
  };
  const bySubject = lwa.users.filter((u) => u.legacy && u.legacy.product === idp.product && u.legacy.subject === a.subject);
  if (bySubject.length) return live(bySubject);
  const e = norm(a.email);
  return e ? live(lwa.users.filter((u) => norm(u.email) === e)) : [];
}

export function resolveSso(data: AppData, idpId: string, a: SsoAssertion): SsoBranch {
  const lwa = lwaOf(data);
  const idp = lwa.idps.find((i) => i.id === idpId);
  if (!idp) return { kind: "unknown-provider" };
  const now = lwaNow(data);
  const linked = lwa.accounts.find((acc) => acc.idpLinks.some((l) => l.idpId === idp.id && l.subject === a.subject));
  if (linked) {
    // Already linked: the membership is the account's own row (or the legacy row with this very subject), never a
    // row that merely matches whatever email the provider asserts this time (critic X3).
    const own = lwa.users.filter((u) => u.lwaId === linked.id || (u.legacy && u.legacy.product === idp.product && u.legacy.subject === a.subject));
    const member = own.find((u) => u.status !== "deactivated");
    if (!member && own.length) return { kind: "blocked", reason: "deactivated", detail: `${CLIENT_NAME} turned this membership off.`, user: own[0]! };
    return { kind: "signed-in", account: linked, ...(member ? { user: member } : {}) };
  }
  const candidates = usersForAssertion(lwa, idp, a);
  const user = candidates[0];
  if (user?.status === "deactivated") return { kind: "blocked", reason: "deactivated", detail: `${CLIENT_NAME} turned this membership off.`, user };
  if (user?.needsAdmin) return { kind: "blocked", reason: "needs-admin", detail: user.needsAdmin, user };
  if (!validEmail(a.email ?? "")) return { kind: "blocked", reason: "no-email", detail: `${idp.name} did not send an email address for you.`, ...(user ? { user } : {}) };
  // A shared legacy email (one address, several people) can't become one account: an admin gives each person their own.
  const sameEmail = lwa.users.filter((u) => norm(u.email) === norm(a.email) && u.status !== "deactivated");
  if (sameEmail.length > 1) return { kind: "blocked", reason: "needs-admin", detail: "More than one person here uses this email address.", ...(user ? { user } : {}) };
  const verified = a.emailVerified || Boolean(user?.legacy?.emailVerifiedAtSource);
  const existing = accountByEmail(lwa, a.email);
  if (existing) {
    const member = userOfAccount(lwa, existing.id);
    if (member && user && member.id !== user.id) return { kind: "blocked", reason: "needs-admin", detail: "That Lone Wolf Account is already a member here under another user.", user };
    if (idp.kind === "system" && idp.onExisting === "auto-verified" && verified) return { kind: "auto-link", account: existing, ...(user ? { user } : {}) };
    return {
      kind: "confirm-link",
      account: existing,
      ...(user ? { user } : {}),
      proof: proofOptions(data, existing, now),
      // Only a verified address inside the provider's own claimed domains can be released to a new holder
      // (critic P5, X5), and never for a subject that is already linked somewhere.
      canRelease: idp.kind === "external" && verified && idp.domains.includes(domainOf(a.email)),
    };
  }
  if (idp.requireVerifiedEmail && !verified) return { kind: "blocked", reason: "email-unverified", detail: `${idp.name} has not verified this email address.`, ...(user ? { user } : {}) };
  // System provider: only people the client sync brought over (critic X17). Outside provider: its claimed domains.
  const inScope = idp.kind === "system" ? Boolean(user?.legacy) : idp.domains.includes(domainOf(a.email));
  if (idp.autoCreate && inScope && verified) return { kind: "auto-create", ...(user ? { user } : {}) };
  const why = !idp.autoCreate
    ? `${CLIENT_NAME} has not turned on automatic account creation for ${idp.name}.`
    : !verified
      ? "This email address was never verified where it came from."
      : idp.kind === "system"
        ? `${CLIENT_NAME} has no user for this ${idp.name} sign-in yet.`
        : `This email address is outside the domains ${CLIENT_NAME} set for ${idp.name}.`;
  return { kind: "create-form", ...(user ? { user } : {}), emailProven: verified && inScope, why };
}

// ---------- resolver 3: self sign-up (after the email is verified by a code) ----------
export function resolveSignup(data: AppData, email: string) {
  const lwa = lwaOf(data);
  const now = lwaNow(data);
  const account = accountByEmail(lwa, email);
  const pending = lwa.invitations.filter((i) => norm(i.email) === norm(email) && invitationState(i, now) === "open");
  return { account, pendingInvitations: pending };
}

// ---------- clients (the switcher) ----------
export interface ClientRow {
  id: "all" | "brokerage" | "personal";
  label: string;
  sub: string;
}
/** What the person can switch between. "View all" is first and the default; a membership never silently disappears. */
export function clientsFor(data: AppData, actor: Person): { rows: ClientRow[]; former: Array<{ name: string; endedAt: string }> } {
  const account = data.lwa?.accounts.find((a) => a.personId === actor.id);
  const personalCount = (data.personalTransactions ?? []).filter((t) => t.agentId === actor.id).length;
  const locked = personalOutOfReach(data, actor);
  return {
    rows: [
      { id: "all", label: "View all", sub: "Everything you can see, whoever owns it" },
      { id: "brokerage", label: CLIENT_NAME, sub: data.licenses.brokerOS ? "Brokerage · Broker OS" : "Brokerage · Transact" },
      { id: "personal", label: actor.name, sub: locked ? "Personal · confirm it's you to open" : `Personal · ${personalCount} ${personalCount === 1 ? "transaction" : "transactions"}` },
    ],
    former: account?.formerClients ?? [],
  };
}
/** Whose transaction is this? Personal ones live in their own array (another client's data). */
export const ownerOfTx = (data: AppData, txId: string): "brokerage" | "personal" | undefined =>
  data.transactions.some((t) => t.id === txId) ? "brokerage" : (data.personalTransactions ?? []).some((t) => t.id === txId) ? "personal" : undefined;

// ---------- admin: who may set up whom (critic P6) ----------
export const ROLE_RANK: Record<RoleId, number> = { agent: 0, tc: 1, reviewer: 2, office_manager: 3, broker: 4 };
export const ROLES: RoleId[] = ["agent", "tc", "reviewer", "office_manager", "broker"];
const managesUsers = (actor: Person) => !actor.inactive && (actor.role === "broker" || actor.role === "office_manager");
/** A role no higher than your own. */
export const grantableRoles = (actor: Person): RoleId[] => (managesUsers(actor) ? ROLES.filter((r) => ROLE_RANK[r] <= ROLE_RANK[actor.role]) : []);
/** The broker sets up every office; an office manager only their own. */
export const manageableOffices = (data: AppData, actor: Person): string[] =>
  !managesUsers(actor) ? [] : actor.role === "broker" ? data.offices.map((o) => o.id) : [actor.officeId];
export function canManageUser(data: AppData, actor: Person, user: PlatformUser) {
  if (!managesUsers(actor)) return false;
  if (ROLE_RANK[user.roleId] > ROLE_RANK[actor.role]) return false;
  const mine = manageableOffices(data, actor);
  return user.officeIds.every((o) => mine.includes(o));
}
export const activeBrokers = (lwa: LwaData) => lwa.users.filter((u) => u.roleId === "broker" && u.status === "active");
export const isLastBroker = (lwa: LwaData, user: PlatformUser) => user.roleId === "broker" && user.status === "active" && activeBrokers(lwa).length === 1;

// ---------- admin: the funnel (who is stuck, and why) ----------
export type UserStage = "pending" | "invited" | "opened" | "expired" | "active" | "deactivated" | "waiting-first-sign-in" | "needs-admin";
export function userStage(data: AppData, user: PlatformUser): UserStage {
  const lwa = lwaOf(data);
  if (user.status === "deactivated") return "deactivated";
  if (user.status === "active") return "active";
  if (user.needsAdmin) return "needs-admin";
  const inv = currentInvitation(lwa, user.id);
  // A brought-over person the admin chose to invite follows the invitation from then on (critic X18).
  if (user.legacy && !inv) return "waiting-first-sign-in";
  if (!inv || user.status === "pending") return "pending";
  const st = invitationState(inv, lwaNow(data));
  if (st === "expired" || st === "revoked") return "expired";
  return inv.openedAt ? "opened" : "invited";
}
export const STAGE_LABEL: Record<UserStage, string> = {
  pending: "Not invited yet",
  invited: "Invited · not opened",
  opened: "Opened · not finished",
  expired: "Invitation expired",
  active: "Active",
  deactivated: "Deactivated",
  "waiting-first-sign-in": "Ready · no invitation needed",
  "needs-admin": "Needs you",
};
/** Stuck = someone has to do something for this person to get in. */
export function stuckReason(data: AppData, user: PlatformUser): string | undefined {
  const stage = userStage(data, user);
  const inv = currentInvitation(lwaOf(data), user.id);
  const now = lwaNow(data);
  if (stage === "needs-admin") return user.needsAdmin;
  if (stage === "expired") return inv?.newOneRequestedAt ? "Invitation expired and they asked for a new one" : "Invitation expired before they used it";
  if (stage === "pending") return "Set up but never invited";
  if (stage === "invited" && inv && daysBetween(inv.createdAt, now) >= STUCK_AFTER_DAYS) return `Invited ${daysBetween(inv.createdAt, now)} days ago and never opened`;
  if (stage === "opened" && inv?.openedAt && daysBetween(inv.openedAt, now) >= 2) return "Opened the invitation but did not finish";
  return undefined;
}
export function funnel(data: AppData) {
  const users = lwaOf(data).users;
  const count = (s: UserStage[]) => users.filter((u) => s.includes(userStage(data, u))).length;
  return {
    total: users.length,
    active: count(["active"]),
    onTheWay: count(["invited", "opened", "waiting-first-sign-in"]),
    stuck: users.filter((u) => stuckReason(data, u)).length,
    deactivated: count(["deactivated"]),
  };
}

// ---------- recovery contact (critic P4, P15) ----------
export const recoveryUsable = (account: LwaAccount, now: string) => Boolean(backupContact(account, now));
export function backupWarnings(lwa: LwaData, account: LwaAccount, contact: { email?: string; phone?: string }): string[] {
  const out: string[] = [];
  if (contact.email) {
    if (norm(contact.email) === norm(account.email)) out.push("That is the address you already sign in with.");
    else if (domainOf(contact.email) === domainOf(account.email)) out.push("This address is at the same organisation as your sign-in email. If that organisation switches one off, it will likely switch off both.");
    else if (isManagedEmail(lwa, contact.email)) out.push("This looks like a work address. A personal one keeps working when you change brokerages.");
  }
  return out;
}
/** Should the shell nudge this person to add a way back in? Only when losing the mailbox would lock them out. */
export function recoveryNudge(lwa: LwaData, account: LwaAccount | undefined, now: string): "none" | "work-email" | "no-backup" {
  if (!account || account.recovery) return "none";
  if (account.recoverySnoozedUntil && account.recoverySnoozedUntil > now) return "none";
  return isManagedEmail(lwa, account.email) ? "work-email" : "no-backup";
}

// ---------- migration (legacy product users brought over by the client sync) ----------
export interface MigrationRow {
  user: PlatformUser;
  /** "will-confirm" and "ready-auto-create" are told apart for tests only; the admin sees one "Ready". */
  state: "signed-in" | "ready-auto-create" | "will-confirm" | "needs-code" | "needs-admin" | "invited";
  note: string;
}
export function migrationRows(data: AppData): MigrationRow[] {
  const lwa = lwaOf(data);
  return lwa.users
    .filter((u) => u.legacy)
    .map((user): MigrationRow => {
      const merged = user.legacy!.mergedFrom?.length ? ` Merged ${user.legacy!.mergedFrom.length + 1} legacy records on one email.` : "";
      if (user.status === "active") return { user, state: "signed-in", note: `Signed in and connected.${merged}` };
      if (user.needsAdmin) return { user, state: "needs-admin", note: user.needsAdmin };
      if (currentInvitation(lwa, user.id) && user.status === "invited") return { user, state: "invited", note: `You sent an invitation to their own address.${merged}` };
      if (!user.legacy!.emailVerifiedAtSource) return { user, state: "needs-code", note: `Email never verified in the legacy product: one code at first sign-in.${merged}` };
      // Whether the address already has an account is not the admin's to know (critic X7): same row either way.
      const existing = accountByEmail(lwa, user.email);
      return { user, state: existing ? "will-confirm" : "ready-auto-create", note: `Ready. Their account is set up, or confirmed if they already have one, at first sign-in. No invitation.${merged}` };
    });
}

/** Invariant (critic P10): every active user has an account and a persona whose role and office match. */
export function identityProblems(data: AppData): string[] {
  const lwa = lwaOf(data);
  const out: string[] = [];
  for (const u of lwa.users) {
    if (u.status !== "active") continue;
    if (!u.lwaId || !accountById(lwa, u.lwaId)) out.push(`${u.id}: active without an account`);
    const p = data.people.find((x) => x.id === u.personId);
    if (!p) out.push(`${u.id}: active without a persona`);
    else if (p.role !== u.roleId || !u.officeIds.includes(p.officeId) || p.inactive) out.push(`${u.id}: persona out of sync`);
  }
  const rows = lwa.users.filter((u) => u.status === "active" && u.lwaId).map((u) => u.lwaId);
  if (new Set(rows).size !== rows.length) out.push("one account holds two active memberships");
  const persons = lwa.accounts.map((a) => a.personId).filter(Boolean);
  if (new Set(persons).size !== persons.length) out.push("two accounts act as one persona");
  const emails = lwa.accounts.map((a) => norm(a.email)).filter(Boolean);
  if (new Set(emails).size !== emails.length) out.push("two accounts share an email");
  const links = lwa.accounts.flatMap((a) => a.idpLinks.map((l) => `${l.idpId}:${l.subject}`));
  if (new Set(links).size !== links.length) out.push("one provider identity is linked to two accounts");
  return out;
}
