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
export const isManagedEmail = (lwa: LwaData, email: string | undefined) => lwa.managedDomains.includes(domainOf(email));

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
export function proofOptions(lwa: LwaData, account: LwaAccount, now: string): ProofOptions {
  const managed = isManagedEmail(lwa, account.email);
  const others = (account.otherClients ?? []).length > 0;
  const emailCode = Boolean(account.email) && !(managed && others);
  const backupCode = Boolean(account.recovery && account.recovery.usableFrom <= now);
  return {
    password: account.hasPassword,
    emailCode,
    backupCode,
    ...(emailCode
      ? {}
      : { why: `This mailbox is run by an organisation and the account also belongs to ${(account.otherClients ?? []).join(", ") || "other clients"}, so a code sent there is not enough on its own.` }),
  };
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
  | { kind: "sign-in"; inv: Invitation; user: PlatformUser; account: LwaAccount; proof: ProofOptions }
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
    return { kind: "sign-in", inv, user, account: invited, proof: proofOptions(lwa, invited, now) };
  }
  return { kind: "create", inv, user, emailProven: Boolean(mailToken) && mailToken === inv.mailToken };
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
  const bySubject = lwa.users.filter((u) => u.legacy && u.legacy.product === idp.product && u.legacy.subject === a.subject);
  if (bySubject.length) return bySubject;
  const e = norm(a.email);
  return e ? lwa.users.filter((u) => norm(u.email) === e) : [];
}

export function resolveSso(data: AppData, idpId: string, a: SsoAssertion): SsoBranch {
  const lwa = lwaOf(data);
  const idp = lwa.idps.find((i) => i.id === idpId);
  if (!idp) return { kind: "unknown-provider" };
  const now = lwaNow(data);
  const linked = lwa.accounts.find((acc) => acc.idpLinks.some((l) => l.idpId === idp.id && l.subject === a.subject));
  const candidates = usersForAssertion(lwa, idp, a);
  const user = candidates[0];
  if (user?.status === "deactivated") return { kind: "blocked", reason: "deactivated", detail: `${CLIENT_NAME} turned this membership off.`, user };
  if (linked) return { kind: "signed-in", account: linked, ...(user ? { user } : {}) };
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
      proof: proofOptions(lwa, existing, now),
      // Only an address inside the provider's own claimed domains can be released to a new holder (critic P5).
      canRelease: idp.kind === "external" && idp.domains.includes(domainOf(a.email)),
    };
  }
  if (idp.requireVerifiedEmail && !verified) return { kind: "blocked", reason: "email-unverified", detail: `${idp.name} has not verified this email address.`, ...(user ? { user } : {}) };
  const inScope = idp.kind === "system" ? Boolean(user) : idp.domains.includes(domainOf(a.email));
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
  return {
    rows: [
      { id: "all", label: "View all", sub: "Everything you can see, whoever owns it" },
      { id: "brokerage", label: CLIENT_NAME, sub: data.licenses.brokerOS ? "Brokerage · Broker OS" : "Brokerage · Transact" },
      { id: "personal", label: actor.name, sub: `Personal · ${personalCount} ${personalCount === 1 ? "transaction" : "transactions"}` },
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
  if (user.legacy) return "waiting-first-sign-in";
  const inv = currentInvitation(lwa, user.id);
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
export const recoveryUsable = (account: LwaAccount, now: string) => Boolean(account.recovery && account.recovery.usableFrom <= now);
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
  state: "signed-in" | "ready-auto-create" | "will-confirm" | "needs-code" | "needs-admin";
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
      const existing = accountByEmail(lwa, user.email);
      if (existing) return { user, state: "will-confirm", note: `Already has a Lone Wolf Account: they confirm it is theirs at first sign-in.${merged}` };
      if (!user.legacy!.emailVerifiedAtSource) return { user, state: "needs-code", note: `Email never verified in the legacy product: one code at first sign-in.${merged}` };
      return { user, state: "ready-auto-create", note: `Account is created at first sign-in. No invitation, no password.${merged}` };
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
  const emails = lwa.accounts.map((a) => norm(a.email)).filter(Boolean);
  if (new Set(emails).size !== emails.length) out.push("two accounts share an email");
  const links = lwa.accounts.flatMap((a) => a.idpLinks.map((l) => `${l.idpId}:${l.subject}`));
  if (new Set(links).size !== links.length) out.push("one provider identity is linked to two accounts");
  return out;
}
