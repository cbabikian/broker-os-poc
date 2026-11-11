/**
 * Phase 5 (onboarding) writes. Every write that happens before sign-in takes a proof (a password, a verified
 * one-time code, or the token only the emailed link carries) and checks it here, not in the screen (critic P11).
 * Every admin write checks who is asking, what role they may grant and which offices they run (critic P6).
 * Nothing leaves the browser: messages go to a simulated outbox that the prototype inbox shows.
 */
import { getState, update, type State } from "./store";
import { can, ROLE_LABEL } from "./permissions";
import { buildSeed } from "./seed";
import { seatViolations } from "./access";
import {
  accountByEmail,
  accountById,
  addDays,
  addMinutes,
  backupContact,
  canManageUser,
  CLIENT_NAME,
  CODE_ATTEMPTS,
  CODE_MINUTES,
  currentInvitation,
  domainOf,
  EMAIL_CHANGE_WAIT_DAYS,
  grantableRoles,
  invitationState,
  isLastBroker,
  isManagedEmail,
  lwaNow,
  manageableOffices,
  maskEmail,
  maskPhone,
  norm,
  proofOptions,
  RECOVERY_WAIT_DAYS,
  resolveInvite,
  resolveSso,
  sessionScoped as scopedSession,
  userOfAccount,
  usersForAssertion,
  validEmail,
  type SsoBranch,
} from "./lwa";
import type {
  CodePurpose,
  IdentityProvider,
  LwaAccount,
  LwaCode,
  LwaCreatedVia,
  LwaData,
  OutboxMessage,
  Person,
  PlatformUser,
  RoleId,
  SsoAssertion,
} from "./types";

export type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
/** Run a write and hand back its result. Checks come before changes, so a refusal leaves the data as it was. */
function run<T>(fn: (s: State, lwa: LwaData, now: string) => Res<T>): Res<T> {
  let r: Res<T> = fail("Nothing happened");
  update((s) => {
    if (!s.data.lwa) {
      r = fail("Onboarding data is not loaded");
      return;
    }
    const before = s.data.access ? structuredClone(s.data) : undefined;
    r = fn(s, s.data.lwa, lwaNow(s.data));
    // Phase 6 (critic P13): invitations, auto-create and reactivation add people with products; seats hold on every path.
    if (r.ok && before && seatViolations(s.data).length) {
      const why = seatViolations(s.data).join("; ");
      s.data = before;
      r = fail(`Not enough seats: ${why}. Free a seat or give this person a role with fewer products.`);
    }
  });
  return r;
}
const next = (lwa: LwaData, p: string) => `${p}-${(++lwa.seq).toString(36)}`;
const actorOf = (s: State) => s.data.people.find((p) => p.id === s.session.actorId && !p.inactive);
const initials = (n: string) => n.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();

export type Proof = { kind: "password"; password: string } | { kind: "code"; codeId: string };

// ---------- outbox and one-time codes (critic P12) ----------
function send(lwa: LwaData, now: string, m: Omit<OutboxMessage, "id" | "at">) {
  lwa.outbox.unshift({ ...m, id: next(lwa, "msg"), at: now });
}
function issue(lwa: LwaData, now: string, purpose: CodePurpose, subject: string, to: string | undefined, channel: "email" | "sms", what: string): LwaCode {
  // Prototype only: the value is derived from a counter so tests can read it. A real code is random (critic X16).
  // One live code per purpose and subject: asking again retires the earlier one.
  for (const c of lwa.codes) if (c.purpose === purpose && c.subject === subject && !c.usedAt) c.usedAt = now;
  const code: LwaCode = {
    id: next(lwa, "code"),
    purpose,
    subject,
    sentTo: to ?? "",
    code: String(100000 + ((lwa.seq * 7919 + 104729) % 900000)),
    expiresAt: addMinutes(now, CODE_MINUTES),
    attemptsLeft: CODE_ATTEMPTS,
  };
  lwa.codes.push(code);
  // No recipient = nobody to send to (unknown address): the caller still gets the same answer (critic P18).
  if (to) send(lwa, now, { to, channel, kind: "code", subject: `Your Lone Wolf code: ${code.code}`, body: `${what} This code works for ${CODE_MINUTES} minutes and only for this.`, code: code.code });
  return code;
}
/** A code counts once: right purpose, right subject, entered correctly, in time, not used before. */
function consume(lwa: LwaData, now: string, codeId: string | undefined, purpose: CodePurpose, subject: string): boolean {
  const c = lwa.codes.find((x) => x.id === codeId);
  if (!c || c.purpose !== purpose || c.subject !== subject || !c.verifiedAt || c.usedAt || c.expiresAt < now) return false;
  c.usedAt = now;
  return true;
}
const destination = (to: string) => (to.includes("@") ? maskEmail(to) : maskPhone(to));

/**
 * Ask for a code. Where it goes is decided here, never by the caller: the account's primary email (when a mailbox
 * code is acceptable proof for that account), or its backup contact.
 */
export function lwaRequestCode(purpose: CodePurpose, subject: string, via: "primary" | "backup" = "primary"): Res<{ codeId: string; sentTo: string }> {
  return run((s, lwa, now) => {
    if (purpose === "verify-email") {
      if (!validEmail(subject)) return fail("Enter a valid email address");
      const c = issue(lwa, now, purpose, norm(subject), norm(subject), "email", "Enter this code to confirm this is your email address.");
      return { ok: true, codeId: c.id, sentTo: maskEmail(subject) };
    }
    if (purpose === "accept-as-other") {
      const inv = lwa.invitations.find((i) => i.id === subject);
      if (!inv || invitationState(inv, now) !== "open" || !lwa.session) return fail("That invitation can't be used");
      // Bound to the invitation AND the account that asked: another account can't spend it (critic X16).
      const c = issue(lwa, now, purpose, `${inv.id}|${lwa.session.lwaId}`, inv.email, "email", `Enter this code to accept the invitation to ${CLIENT_NAME} with the account you are signed in to.`);
      return { ok: true, codeId: c.id, sentTo: maskEmail(inv.email) };
    }
    if (purpose === "verify-backup" || purpose === "verify-new-email") {
      const [accountId, contact] = subject.split("|");
      const acc = accountById(lwa, accountId);
      if (!acc || lwa.session?.lwaId !== acc.id || !contact) return fail("Sign in first");
      const c = issue(lwa, now, purpose, subject, contact, contact.includes("@") ? "email" : "sms", "Enter this code to confirm we can reach you here.");
      return { ok: true, codeId: c.id, sentTo: destination(contact) };
    }
    // signin, confirm-sso-link, step-up, change-backup, recover: the subject is an account.
    const acc = accountById(lwa, subject);
    const opts = acc ? proofOptions(s.data, acc, now) : undefined;
    const backup = acc ? backupContact(acc, now) : undefined;
    // Stepping up out of a provider-vouched session needs proof the provider's organisation can't supply: never a
    // code to a mailbox it runs (critic X14).
    const primaryOk = Boolean(opts?.emailCode) && !(purpose === "step-up" && isManagedEmail(lwa, acc?.email));
    const to = !acc || !opts ? undefined : via === "backup" || purpose === "recover" ? backup : primaryOk ? acc.email : undefined;
    const c = issue(lwa, now, purpose, subject, to, to && !to.includes("@") ? "sms" : "email", "Enter this code to confirm it is you.");
    return { ok: true, codeId: c.id, sentTo: to ? destination(to) : via === "backup" ? "your backup contact" : "your email" };
  });
}
/** Sign-in by email code: the same answer whether or not the address has an account (critic P18). */
export function lwaRequestSignInCode(email: string): Res<{ codeId: string; sentTo: string }> {
  const acc = accountByEmail(getState().data.lwa!, email);
  const r = lwaRequestCode("signin", acc?.id ?? `none:${norm(email)}`);
  return r.ok ? { ...r, sentTo: maskEmail(email) } : r;
}
export function lwaVerifyCode(codeId: string, entered: string): Res {
  return run((s, lwa, now) => {
    const c = lwa.codes.find((x) => x.id === codeId);
    if (!c || c.usedAt || c.expiresAt < now) return fail("That code has expired. Ask for a new one.");
    if (c.attemptsLeft <= 0) return fail("Too many tries. Ask for a new code.");
    if (!c.sentTo || c.code !== entered.trim()) {
      c.attemptsLeft -= 1;
      return fail(c.attemptsLeft > 0 ? "That code doesn't match." : "Too many tries. Ask for a new code.");
    }
    c.verifiedAt = now;
    return { ok: true };
  });
}

function checkProof(lwa: LwaData, now: string, acc: LwaAccount, proof: Proof, purpose: CodePurpose): boolean {
  if (proof.kind === "password") return acc.hasPassword && Boolean(acc.demoPassword) && proof.password === acc.demoPassword;
  return consume(lwa, now, proof.codeId, purpose, acc.id);
}

// ---------- session ----------
function applyDue(lwa: LwaData, now: string) {
  for (const a of lwa.accounts) {
    const p = a.pendingEmailChange;
    if (p && p.effectiveAt <= now && accountByEmail(lwa, p.to)) {
      // The address was taken while the change waited: drop it and say so (critic X20).
      delete a.pendingEmailChange;
      if (a.email) send(lwa, now, { to: a.email, channel: "email", kind: "notice", subject: "Your sign-in email did not change", body: "The new address could not be used. Your sign-in email is unchanged." });
    } else if (p && p.effectiveAt <= now) {
      (a.emailHistory ??= []).push({ ...(a.email ? { from: a.email } : {}), to: p.to, at: now, via: "recovery" });
      a.email = p.to;
      a.emailVerifiedAt = now;
      delete a.needsEmail;
      delete a.pendingEmailChange;
    }
  }
}
function startSession(s: State, lwa: LwaData, now: string, acc: LwaAccount, via: "password" | "code" | "idp" | "created" | "persona", idpId?: string) {
  applyDue(lwa, now);
  lwa.session = { lwaId: acc.id, via, at: now, ...(idpId ? { idpId } : {}) };
  // The demo persona follows the account when it is a member here (critic P10).
  const member = userOfAccount(lwa, acc.id);
  if (member?.status === "active" && member.personId) s.session.actorId = member.personId;
}
/** Called by the persona switcher: the signed-in account always matches the persona being viewed. */
export function syncLwaSession(s: State) {
  const lwa = s.data.lwa;
  if (!lwa) return;
  const acc = lwa.accounts.find((a) => a.personId === s.session.actorId);
  lwa.session = acc ? { lwaId: acc.id, via: "persona", at: lwaNow(s.data) } : null;
}
const BAD_SIGN_IN = "That email and password don't match.";
export function lwaSignInPassword(email: string, password: string): Res {
  return run((s, lwa, now) => {
    // An address that was released to a new holder still opens the earlier holder's account with THEIR password,
    // so they are never locked out; they land on "add a sign-in email" (critic X6).
    const released = lwa.accounts.filter((a) => a.needsEmail && norm(a.emailHistory?.[a.emailHistory.length - 1]?.from) === norm(email));
    const acc = [accountByEmail(lwa, email), ...released].find((a) => a && checkProof(lwa, now, a, { kind: "password", password }, "signin"));
    if (!acc) return fail(BAD_SIGN_IN);
    startSession(s, lwa, now, acc, "password");
    return { ok: true };
  });
}
export function lwaSignInWithCode(codeId: string): Res {
  return run((s, lwa, now) => {
    const c = lwa.codes.find((x) => x.id === codeId);
    const acc = accountById(lwa, c?.subject);
    if (!c || !acc || !consume(lwa, now, codeId, c.purpose === "recover" ? "recover" : "signin", acc.id)) return fail("That code can't be used.");
    startSession(s, lwa, now, acc, "code");
    return { ok: true };
  });
}
/**
 * Sign-up starts with the address alone. The answer is the same for every address (critic P18): a code is on its
 * way. Which code (sign in to the account that exists, or confirm a new address) is decided here.
 */
export function lwaStartSignup(email: string): Res<{ codeId: string; sentTo: string }> {
  if (!validEmail(email)) return fail("Enter a valid email address");
  const acc = accountByEmail(getState().data.lwa!, email);
  const r = acc ? lwaRequestCode("signin", acc.id) : lwaRequestCode("verify-email", norm(email));
  return r.ok ? { ...r, sentTo: maskEmail(email) } : r;
}
/** The code was right: an existing account is signed in; a new address goes on to create (the code stays as its proof). */
export function lwaContinueSignup(codeId: string): Res<{ exists: boolean }> {
  const c = getState().data.lwa!.codes.find((x) => x.id === codeId);
  if (!c?.verifiedAt) return fail("Enter the code first.");
  if (c.purpose !== "signin") return { ok: true, exists: false };
  const r = lwaSignInWithCode(codeId);
  return r.ok ? { ok: true, exists: true } : r;
}
export const lwaSignOut = () => run((s, lwa) => ((lwa.session = null), { ok: true }));
export const sessionScoped = scopedSession;
export function lwaStepUp(proof: Proof): Res {
  return run((s, lwa, now) => {
    const acc = accountById(lwa, lwa.session?.lwaId);
    if (!acc || !lwa.session) return fail("Sign in first");
    if (!checkProof(lwa, now, acc, proof, "step-up")) return fail(proof.kind === "password" ? "That password doesn't match." : "That code can't be used.");
    lwa.session.steppedUp = true;
    return { ok: true };
  });
}
/** Security settings need a session the person proved themselves, not one a provider vouched for. */
const secureSession = (lwa: LwaData) => Boolean(lwa.session) && !sessionScoped(lwa);

// ---------- joining the client ----------
function ensurePerson(s: State, lwa: LwaData, user: PlatformUser): Person {
  let p = s.data.people.find((x) => x.id === user.personId);
  if (!p) {
    const name = `${user.firstName} ${user.lastName}`.trim();
    p = { id: `p-${user.id}`, name, initials: initials(name), role: user.roleId, title: ROLE_LABEL[user.roleId], officeId: user.officeIds[0]!, email: norm(user.email) };
    s.data.people.push(p);
    lwa.createdPersonIds.push(p.id);
    user.personId = p.id;
  }
  p.role = user.roleId;
  p.title = p.title.includes("·") ? p.title : ROLE_LABEL[user.roleId];
  if (!user.officeIds.includes(p.officeId)) p.officeId = user.officeIds[0]!;
  delete p.inactive;
  return p;
}
function activate(s: State, lwa: LwaData, now: string, user: PlatformUser, acc: LwaAccount) {
  user.lwaId = acc.id;
  user.status = "active";
  delete user.needsAdmin;
  const p = ensurePerson(s, lwa, user);
  acc.personId = p.id;
  acc.formerClients = (acc.formerClients ?? []).filter((f) => f.name !== CLIENT_NAME);
  if (!acc.formerClients.length) delete acc.formerClients;
  p.lastLogin = now;
}
function newAccount(lwa: LwaData, now: string, a: { email: string; firstName: string; lastName: string; via: LwaCreatedVia; password?: string }): LwaAccount {
  const acc: LwaAccount = {
    id: next(lwa, "lwa"),
    email: norm(a.email),
    emailVerifiedAt: now,
    firstName: a.firstName.trim(),
    lastName: a.lastName.trim(),
    createdAt: now,
    createdVia: a.via,
    hasPassword: Boolean(a.password),
    ...(a.password ? { demoPassword: a.password } : {}),
    idpLinks: [],
  };
  lwa.accounts.push(acc);
  return acc;
}

export const lwaOpenInvite = (invId: string) =>
  run((s, lwa, now) => {
    const inv = lwa.invitations.find((i) => i.id === invId);
    if (inv && !inv.openedAt && invitationState(inv, now) === "open") inv.openedAt = now;
    return { ok: true };
  });

/**
 * Accept an invitation with the signed-in account. Signed in as the invited address: one step. Signed in as a
 * different account: only with a code that went to the invited address (critic P7), and the record says which
 * account accepted.
 */
export function lwaAcceptInvitation(invId: string, codeId?: string): Res {
  return run((s, lwa, now) => {
    const b = resolveInvite(s.data, invId, undefined, lwa.session);
    if (b.kind === "signed-in-other") {
      if (!consume(lwa, now, codeId, "accept-as-other", `${b.inv.id}|${b.account.id}`)) return fail(`Enter the code we sent to ${maskEmail(b.inv.email)} first.`);
    } else if (b.kind !== "accept") return fail("This invitation can't be accepted from here.");
    const { inv, user, account } = b;
    inv.acceptedAt = now;
    inv.acceptedByLwaId = account.id;
    inv.acceptedByEmail = account.email ?? "";
    activate(s, lwa, now, user, account);
    // The session stays exactly as it was (scope and all); only the persona follows the new membership.
    if (user.personId) s.session.actorId = user.personId;
    return { ok: true };
  });
}
export function lwaRequestNewInvitation(invId: string): Res {
  return run((s, lwa, now) => {
    const inv = lwa.invitations.find((i) => i.id === invId);
    const st = inv && invitationState(inv, now);
    // Same answer whatever the state, and one request per invitation (critic P14, P18).
    if (inv && !inv.newOneRequestedAt && (st === "expired" || st === "revoked")) {
      inv.newOneRequestedAt = now;
      const sender = s.data.people.find((p) => p.id === inv.sentBy);
      if (sender) send(lwa, now, { to: sender.email, channel: "email", kind: "notice", subject: "Someone asked for a new invitation", body: `The invitation to ${maskEmail(inv.email)} ran out before it was used and they asked for a new one. Re-send it from Users.` });
    }
    return { ok: true };
  });
}

export interface CreateAccountInput {
  email: string;
  firstName: string;
  lastName: string;
  password?: string;
  /** How the email was proven: the token from the emailed invitation, a verified code, or a provider's assertion. */
  proof: { kind: "mail-token"; inviteId: string; token: string } | { kind: "code"; codeId: string } | { kind: "idp"; idpId: string; assertion: SsoAssertion };
  /** Accept this invitation as part of creating the account. */
  inviteId?: string;
  /** The person arrived through a provider and proved the address by a code: join the client through that provider. */
  idpJoin?: { idpId: string; assertion: SsoAssertion };
}
export function lwaCreateAccount(input: CreateAccountInput): Res<{ lwaId: string }> {
  return run((s, lwa, now) => {
    const email = norm(input.email);
    if (!validEmail(email)) return fail("Enter a valid email address");
    if (!input.firstName.trim() || !input.lastName.trim()) return fail("Enter your first and last name");
    const inv = input.inviteId ? lwa.invitations.find((i) => i.id === input.inviteId) : undefined;
    if (input.inviteId && (!inv || invitationState(inv, now) !== "open" || norm(inv.email) !== email)) return fail("That invitation can't be used.");
    let via: LwaCreatedVia = inv ? "invite" : "signup";
    let idp: IdentityProvider | undefined;
    const p = input.proof;
    if (p.kind === "mail-token") {
      if (!inv || p.inviteId !== inv.id || p.token !== inv.mailToken) return fail("Confirm your email address first.");
    } else if (p.kind === "code") {
      if (!consume(lwa, now, p.codeId, "verify-email", email)) return fail("Confirm your email address first.");
    } else {
      idp = lwa.idps.find((i) => i.id === p.idpId);
      const b = resolveSso(s.data, p.idpId, p.assertion);
      if (!idp || b.kind !== "create-form" || !b.emailProven || norm(p.assertion.email) !== email) return fail("Confirm your email address first.");
      via = "sso-form";
    }
    // Arrived through a provider but proved the address by a code: only for the address that provider asserted.
    let join: IdentityProvider | undefined;
    if (input.idpJoin) {
      join = lwa.idps.find((i) => i.id === input.idpJoin!.idpId);
      const b = resolveSso(s.data, input.idpJoin.idpId, input.idpJoin.assertion);
      if (!join || b.kind !== "create-form" || norm(input.idpJoin.assertion.email) !== email) return fail("That sign-in can't be used here.");
    }
    // A provider sign-in needs no password (as today: auto-created accounts have one nobody knows).
    if (p.kind !== "idp" && !join && (input.password ?? "").length < 8) return fail("Choose a password of at least 8 characters");
    // Only someone who just proved the address learns that it already has an account (critic X8).
    if (accountByEmail(lwa, email)) return fail("Sign in instead: this address already has a Lone Wolf Account.");
    const acc = newAccount(lwa, now, { email, firstName: input.firstName, lastName: input.lastName, via, ...(input.password ? { password: input.password } : {}) });
    if (inv) {
      const user = lwa.users.find((u) => u.id === inv.userId)!;
      inv.acceptedAt = now;
      inv.acceptedByLwaId = acc.id;
      inv.acceptedByEmail = email;
      activate(s, lwa, now, user, acc);
    }
    if (idp && p.kind === "idp") joinThroughIdp(s, lwa, now, idp, p.assertion, acc, "confirmed");
    if (p.kind === "code" && input.idpJoin && join) {
      idp = join;
      joinThroughIdp(s, lwa, now, join, input.idpJoin.assertion, acc, "confirmed");
    }
    startSession(s, lwa, now, acc, idp ? "idp" : "created", idp?.id);
    lwa.session!.duringCreation = true;
    return { ok: true, lwaId: acc.id };
  });
}

// ---------- SSO and legacy sign-ins ----------
function joinThroughIdp(s: State, lwa: LwaData, now: string, idp: IdentityProvider, a: SsoAssertion, acc: LwaAccount, how: "auto-created" | "confirmed" | "auto-linked") {
  if (!acc.idpLinks.some((l) => l.idpId === idp.id && l.subject === a.subject)) acc.idpLinks.push({ idpId: idp.id, subject: a.subject, at: now, how });
  // A row already tied to another account is that person's, whatever address it carries (critic X4).
  let user = userOfAccount(lwa, acc.id) ?? usersForAssertion(lwa, idp, a).find((u) => !u.lwaId || u.lwaId === acc.id);
  if (!user) {
    user = {
      id: next(lwa, "usr"),
      firstName: a.firstName,
      lastName: a.lastName,
      email: norm(a.email),
      roleId: idp.defaultRoleId,
      officeIds: [idp.defaultOfficeId],
      status: "pending",
      source: "sso",
      createdAt: now,
      createdBy: idp.id,
    };
    lwa.users.push(user);
  }
  if (user.status !== "deactivated") activate(s, lwa, now, user, acc);
}
/**
 * A sign-in arrives from a provider. Linked already → in. No account and the provider may create one → created and
 * in, with no form. An account exists → nothing is linked here: the screen asks the person to confirm
 * (lwaConfirmSsoLink). The result names the branch so the screen can show the right thing.
 */
export function lwaSso(idpId: string, a: SsoAssertion): Res<{ branch: SsoBranch["kind"]; created?: boolean }> {
  return run((s, lwa, now) => {
    const b = resolveSso(s.data, idpId, a);
    const idp = lwa.idps.find((i) => i.id === idpId);
    if (!idp || b.kind === "unknown-provider") return fail("Unknown sign-in provider");
    if (b.kind === "signed-in") {
      const acc = accountById(lwa, b.account.id)!;
      const row = b.user && lwa.users.find((u) => u.id === b.user!.id);
      if (row && row.status !== "active") activate(s, lwa, now, row, acc);
      startSession(s, lwa, now, acc, "idp", idp.id);
      return { ok: true, branch: b.kind };
    }
    if (b.kind === "blocked" && b.reason === "needs-admin" && b.user) {
      // The admin's list has to show what the person was just told (critic X13).
      const row = lwa.users.find((u) => u.id === b.user!.id);
      if (row && !row.needsAdmin) row.needsAdmin = b.detail;
      return { ok: true, branch: b.kind };
    }
    if (b.kind === "auto-create") {
      const acc = newAccount(lwa, now, { email: a.email!, firstName: a.firstName, lastName: a.lastName, via: idp.kind === "system" ? "migration-auto" : "sso-auto" });
      joinThroughIdp(s, lwa, now, idp, a, acc, "auto-created");
      startSession(s, lwa, now, acc, "idp", idp.id);
      lwa.session!.duringCreation = true;
      send(lwa, now, { to: acc.email!, channel: "email", kind: "notice", subject: "Your Lone Wolf Account is ready", body: `We set up a Lone Wolf Account for you when you signed in through ${idp.name}. It is yours, not ${CLIENT_NAME}'s: add a personal email or phone so you can still get in if this address is switched off.` });
      return { ok: true, branch: b.kind, created: true };
    }
    if (b.kind === "auto-link") {
      const acc = accountById(lwa, b.account.id)!;
      joinThroughIdp(s, lwa, now, idp, a, acc, "auto-linked");
      startSession(s, lwa, now, acc, "idp", idp.id);
      send(lwa, now, { to: acc.email!, channel: "email", kind: "notice", subject: `${idp.name} was connected to your Lone Wolf Account`, body: `If this wasn't you, remove it under Account → Ways to sign in.` });
      return { ok: true, branch: b.kind };
    }
    return { ok: true, branch: b.kind };
  });
}
/** The person proved the existing account is theirs: now, and only now, the provider is connected to it. */
export function lwaConfirmSsoLink(idpId: string, a: SsoAssertion, proof: Proof): Res {
  return run((s, lwa, now) => {
    const b = resolveSso(s.data, idpId, a);
    const idp = lwa.idps.find((i) => i.id === idpId);
    if (!idp || b.kind !== "confirm-link") return fail("There is nothing to confirm.");
    const acc = accountById(lwa, b.account.id)!;
    if (proof.kind === "code") {
      const c = lwa.codes.find((x) => x.id === proof.codeId);
      // A code to the primary mailbox only counts where proofOptions allows it; a code to the backup always does.
      const toBackup = c && c.sentTo === backupContact(acc, now);
      if (!toBackup && !b.proof.emailCode) return fail("A code to this mailbox is not enough for this account. Use your password or your backup contact.");
    }
    if (!checkProof(lwa, now, acc, proof, "confirm-sso-link")) return fail(proof.kind === "password" ? "That password doesn't match." : "That code can't be used.");
    joinThroughIdp(s, lwa, now, idp, a, acc, "confirmed");
    startSession(s, lwa, now, acc, "idp", idp.id);
    lwa.session!.steppedUp = true; // they just proved the account itself
    send(lwa, now, { to: acc.email!, channel: "email", kind: "notice", subject: `${idp.name} was connected to your Lone Wolf Account`, body: "You confirmed this connection. You can remove it under Account → Ways to sign in." });
    return { ok: true };
  });
}
/**
 * "This isn't my account": the address now belongs to someone new (the organisation reassigned the mailbox). Only for
 * an address inside the provider's own domains. The earlier holder keeps their account and everything in it; their
 * sign-in email moves to their verified backup address, or the account asks for a new one at next sign-in.
 */
export function lwaReleaseEmail(idpId: string, a: SsoAssertion): Res {
  return run((s, lwa, now) => {
    const b = resolveSso(s.data, idpId, a);
    if (b.kind !== "confirm-link" || !b.canRelease) return fail("This address can't be released here. Contact support.");
    const acc = accountById(lwa, b.account.id)!;
    const old = acc.email!;
    // Only a matured backup address becomes the sign-in email (critic X20).
    const backup = acc.recovery?.email && acc.recovery.usableFrom <= now && !accountByEmail(lwa, acc.recovery.email) ? acc.recovery.email : undefined;
    // The earlier holder's membership keeps its role and stays theirs: its address follows them, so the new holder
    // of the mailbox starts from a fresh default-role row (critic X4).
    for (const u of lwa.users.filter((x) => x.lwaId === acc.id)) {
      if (backup) u.email = backup;
      else {
        delete u.email;
        u.needsAdmin = "Their work address was given to someone else. Add their new email.";
      }
    }
    (acc.emailHistory ??= []).push({ from: old, ...(backup ? { to: backup } : {}), at: now, via: "released" });
    if (backup) {
      acc.email = backup;
      send(lwa, now, { to: backup, channel: "email", kind: "notice", subject: "Your sign-in email changed", body: `${maskEmail(old)} now belongs to someone else at its organisation. Your Lone Wolf Account and everything in it is still yours: sign in with this address from now on.` });
    } else {
      delete acc.email;
      acc.needsEmail = true;
    }
    if (acc.recovery?.phone) send(lwa, now, { to: acc.recovery.phone, channel: "sms", kind: "notice", subject: "Lone Wolf: your sign-in email changed", body: "Your work address was reassigned. Your account is still yours." });
    return { ok: true };
  });
}

// ---------- a way back in (critic P4, P15) ----------
/**
 * Add or change the backup contact. The contact itself is verified by a code. While the account is being created
 * it works straight away; later it needs a session the person proved themselves, the primary address is told, and
 * the new contact can't be used to recover for 7 days (so a stolen session can't swap it and walk in).
 */
export function lwaSetRecovery(contact: { email?: string; phone?: string }, verifyCodeId: string): Res<{ usableFrom: string }> {
  return run((s, lwa, now) => {
    const acc = accountById(lwa, lwa.session?.lwaId);
    if (!acc || !lwa.session) return fail("Sign in first");
    const value = contact.email ? norm(contact.email) : (contact.phone ?? "").trim();
    if (!value) return fail("Enter a personal email or a mobile number");
    if (contact.email && (!validEmail(value) || value === norm(acc.email))) return fail("Use an address different from the one you sign in with");
    if (contact.phone && value.replace(/\D/g, "").length < 10) return fail("Enter a full mobile number");
    const during = Boolean(lwa.session.duringCreation) && !acc.recovery;
    if (!during && !secureSession(lwa)) return fail("Confirm it's you first.");
    if (!consume(lwa, now, verifyCodeId, "verify-backup", `${acc.id}|${value}`)) return fail("Enter the code we sent there first.");
    const usableFrom = during ? now : addDays(now, RECOVERY_WAIT_DAYS);
    // The contact being replaced stays the way back in until the new one matures, and is told (critic X10).
    const old = backupContact(acc, now);
    const prev = old ? (old.includes("@") ? { email: old } : { phone: old }) : undefined;
    acc.recovery = { ...(contact.email ? { email: value } : { phone: value }), verifiedAt: now, usableFrom, ...(prev && !during ? { previous: prev } : {}) };
    delete acc.recoverySnoozedUntil;
    if (old && !during) send(lwa, now, { to: old, channel: old.includes("@") ? "email" : "sms", kind: "notice", subject: "Your Lone Wolf backup contact is being replaced", body: `A new backup contact was added. This one keeps working until ${usableFrom.slice(0, 10)}. If this wasn't you, sign in and change your password.` });
    if (!during && acc.email) send(lwa, now, { to: acc.email, channel: "email", kind: "notice", subject: "Your backup contact changed", body: `A new backup contact (${destination(value)}) was added to your Lone Wolf Account. It can be used to get back in from ${usableFrom.slice(0, 10)}. If this wasn't you, change your password now.` });
    return { ok: true, usableFrom };
  });
}
export const lwaSnoozeRecovery = (days = 14) =>
  run((s, lwa, now) => {
    const acc = accountById(lwa, lwa.session?.lwaId);
    if (!acc) return fail("Sign in first");
    acc.recoverySnoozedUntil = addDays(now, days);
    return { ok: true };
  });
/** "I can't get into my email": the same answer for every address; a code goes to the backup contact if one is usable. */
export function lwaStartRecovery(email: string): Res<{ codeId: string }> {
  const acc = accountByEmail(getState().data.lwa!, email) ?? getState().data.lwa!.accounts.find((a) => a.emailHistory?.some((h) => norm(h.from) === norm(email)) && a.needsEmail);
  const r = lwaRequestCode("recover", acc?.id ?? `none:${norm(email)}`, "backup");
  return r.ok ? { ok: true, codeId: r.codeId } : r;
}
/** Signed in (by recovery or otherwise): move the sign-in email. The new address is verified; the old one can cancel for 7 days. */
export function lwaRequestEmailChange(newEmail: string, verifyCodeId: string): Res<{ effectiveAt: string }> {
  return run((s, lwa, now) => {
    const acc = accountById(lwa, lwa.session?.lwaId);
    if (!acc || !secureSession(lwa)) return fail("Confirm it's you first.");
    const to = norm(newEmail);
    if (!validEmail(to)) return fail("Enter a valid email address");
    if (!consume(lwa, now, verifyCodeId, "verify-new-email", `${acc.id}|${to}`)) return fail("Enter the code we sent there first.");
    if (accountByEmail(lwa, to)) return fail("That address can't be used.");
    // Nobody is on the old address any more (released): nothing to wait for.
    const effectiveAt = acc.needsEmail || !acc.email ? now : addDays(now, EMAIL_CHANGE_WAIT_DAYS);
    acc.pendingEmailChange = { to, requestedAt: now, effectiveAt, cancelToken: next(lwa, "cancel") };
    if (acc.email) send(lwa, now, { to: acc.email, channel: "email", kind: "notice", subject: "Your sign-in email is about to change", body: `Your Lone Wolf Account will switch to ${maskEmail(to)} on ${effectiveAt.slice(0, 10)}. If this wasn't you, cancel it with the link in this message.`, link: { flow: "cancel-email-change", t: acc.pendingEmailChange.cancelToken } });
    applyDue(lwa, now);
    return { ok: true, effectiveAt };
  });
}
export const lwaCancelEmailChange = (token: string) =>
  run((s, lwa) => {
    const acc = lwa.accounts.find((a) => a.pendingEmailChange?.cancelToken === token);
    if (!acc) return fail("That change was already cancelled or has taken effect.");
    delete acc.pendingEmailChange;
    return { ok: true };
  });
/**
 * The first password can be set in the session that created the account, or in one the person proved. Changing an
 * existing password always needs the current one, and the sign-in address is told (critic X1, X10).
 */
export function lwaSetPassword(password: string, current?: string): Res {
  return run((s, lwa, now) => {
    const acc = accountById(lwa, lwa.session?.lwaId);
    if (!acc || !lwa.session) return fail("Sign in first");
    if (acc.hasPassword) {
      if (!secureSession(lwa) || !current || current !== acc.demoPassword) return fail("Enter your current password to change it.");
    } else if (!lwa.session.duringCreation && !secureSession(lwa)) return fail("Confirm it's you first.");
    if (password.length < 8) return fail("Choose a password of at least 8 characters");
    const changed = acc.hasPassword;
    acc.hasPassword = true;
    acc.demoPassword = password;
    if (acc.email) send(lwa, now, { to: acc.email, channel: "email", kind: "notice", subject: changed ? "Your Lone Wolf password changed" : "A password was added to your Lone Wolf Account", body: "If this wasn't you, use 'Can't get in' on the sign-in page." });
    return { ok: true };
  });
}
export function lwaRemoveIdpLink(idpId: string): Res {
  return run((s, lwa, now) => {
    const acc = accountById(lwa, lwa.session?.lwaId);
    if (!acc || !secureSession(lwa)) return fail("Confirm it's you first.");
    const o = proofOptions(s.data, acc, now);
    if (!o.password && !o.backupCode && acc.idpLinks.length <= 1) return fail("Set a password or add a backup contact first, or you would have no way in.");
    acc.idpLinks = acc.idpLinks.filter((l) => l.idpId !== idpId);
    return { ok: true };
  });
}
/** Demo control: move the identity clock (expiry, the 7-day waits). */
export const lwaAdvanceClock = (days: number) =>
  run((s, lwa) => {
    lwa.clockOffsetDays = Math.max(0, lwa.clockOffsetDays + days);
    applyDue(lwa, lwaNow(s.data));
    return { ok: true };
  });

// ---------- admin: users, roles, invitations ----------
/** The acting persona, only while the signed-in account is theirs: admin rights follow the session (critic X9). */
function signedInActor(s: State): Person | undefined {
  const a = actorOf(s);
  const acc = s.data.lwa?.accounts.find((x) => x.id === s.data.lwa?.session?.lwaId);
  return a && acc?.personId === a.id ? a : undefined;
}
function admin(s: State): Person | undefined {
  const a = signedInActor(s);
  return a && can(a, "users.manage") ? a : undefined;
}
function mayGrant(s: State, a: Person, roleId: RoleId, officeIds: string[]): string | undefined {
  if (!grantableRoles(a).includes(roleId)) return `You can't give the ${ROLE_LABEL[roleId]} role: it is above your own.`;
  const mine = manageableOffices(s.data, a);
  if (!officeIds.length) return "Pick at least one office";
  if (!officeIds.every((o) => mine.includes(o))) return "You can only set people up in the offices you manage.";
  return undefined;
}
function invite(s: State, lwa: LwaData, now: string, user: PlatformUser, by: Person) {
  const prev = currentInvitation(lwa, user.id);
  const id = next(lwa, "inv");
  if (prev && !prev.acceptedAt) {
    prev.supersededBy = id;
    prev.revokedAt ??= now;
  }
  const inv = { id, userId: user.id, email: norm(user.email), createdAt: now, sentBy: by.id, mailToken: next(lwa, "tok") };
  lwa.invitations.push(inv);
  user.status = "invited";
  const has = Boolean(accountByEmail(lwa, inv.email));
  send(lwa, now, {
    to: inv.email,
    channel: "email",
    kind: "invite",
    subject: `${by.name} invited you to ${CLIENT_NAME}`,
    body: has
      ? `${by.name} added you to ${CLIENT_NAME} as ${ROLE_LABEL[user.roleId]}. You already have a Lone Wolf Account on this address, so you'll sign in and connect it. Nothing new to create.`
      : `${by.name} added you to ${CLIENT_NAME} as ${ROLE_LABEL[user.roleId]}. You'll create your Lone Wolf Account in one step. This link works for 14 days.`,
    link: { flow: "invite", i: id, t: inv.mailToken },
  });
  return inv;
}
export interface NewUserInput {
  firstName: string;
  lastName: string;
  email: string;
  roleId: RoleId;
  officeIds: string[];
  /** Overrides the client's auto-invite setting for this one user. */
  sendInvite?: boolean;
}
export function createUser(input: NewUserInput): Res<{ userId: string; invited: boolean }> {
  return run((s, lwa, now) => {
    const a = admin(s);
    if (!a) return fail("You can't set up users.");
    const email = norm(input.email);
    if (!input.firstName.trim() || !input.lastName.trim()) return fail("Enter a first and last name");
    if (!validEmail(email)) return fail("Enter a valid email address");
    const no = mayGrant(s, a, input.roleId, input.officeIds);
    if (no) return fail(no);
    if (lwa.users.some((u) => norm(u.email) === email && u.status !== "deactivated")) return fail("Someone here already uses that email address.");
    const user: PlatformUser = { id: next(lwa, "usr"), firstName: input.firstName.trim(), lastName: input.lastName.trim(), email, roleId: input.roleId, officeIds: [...input.officeIds], status: "pending", source: "admin", createdAt: now, createdBy: a.id };
    lwa.users.push(user);
    const invited = input.sendInvite ?? lwa.settings.autoInvite;
    if (invited) invite(s, lwa, now, user, a);
    return { ok: true, userId: user.id, invited };
  });
}
function managed(s: State, lwa: LwaData, userId: string): { a: Person; user: PlatformUser } | string {
  const a = admin(s);
  const user = lwa.users.find((u) => u.id === userId);
  if (!a || !user) return "You can't change this user.";
  if (!canManageUser(s.data, a, user)) return "This person is outside the roles or offices you manage.";
  return { a, user };
}
/** Send, or send again. A re-send makes a new invitation and the old link says so (critic P14). */
export function sendInvitation(userId: string, newEmail?: string): Res<{ invId: string }> {
  return run((s, lwa, now) => {
    const m = managed(s, lwa, userId);
    if (typeof m === "string") return fail(m);
    const { a, user } = m;
    if (user.status === "active" || user.status === "deactivated") return fail("Only someone who hasn't joined yet can be invited.");
    if (user.legacy && !newEmail && !user.needsAdmin) return fail("This person needs no invitation: their account is set up when they first sign in.");
    if (newEmail !== undefined) {
      const e = norm(newEmail);
      if (!validEmail(e)) return fail("Enter a valid email address");
      if (lwa.users.some((u) => u.id !== user.id && norm(u.email) === e && u.status !== "deactivated")) return fail("Someone here already uses that email address.");
      const before = norm(user.email);
      user.email = e;
      delete user.needsAdmin;
      // The other person on the shared address is no longer sharing it (critic X18).
      const left = lwa.users.filter((u) => u.status !== "deactivated" && norm(u.email) === before);
      if (before && left.length === 1 && /^Shares the address/.test(left[0]!.needsAdmin ?? "")) delete left[0]!.needsAdmin;
    }
    if (!validEmail(user.email ?? "")) return fail("Add an email address first.");
    return { ok: true, invId: invite(s, lwa, now, user, a).id };
  });
}
export function revokeInvitation(userId: string): Res {
  return run((s, lwa, now) => {
    const m = managed(s, lwa, userId);
    if (typeof m === "string") return fail(m);
    const inv = currentInvitation(lwa, userId);
    if (!inv || invitationState(inv, now) !== "open") return fail("There is no open invitation.");
    inv.revokedAt = now;
    m.user.status = "pending";
    return { ok: true };
  });
}
/** Role and offices, in one write that keeps the membership and the persona the same (critic P10). */
export function setUserAccess(userId: string, roleId: RoleId, officeIds: string[]): Res {
  return run((s, lwa) => {
    const m = managed(s, lwa, userId);
    if (typeof m === "string") return fail(m);
    const { a, user } = m;
    const no = mayGrant(s, a, roleId, officeIds);
    if (no) return fail(no);
    if (isLastBroker(lwa, user) && roleId !== "broker") return fail("This is the only managing broker. Make someone else a managing broker first.");
    user.roleId = roleId;
    user.officeIds = [...officeIds];
    if (user.status === "active") ensurePerson(s, lwa, user);
    return { ok: true };
  });
}
export function deactivateUser(userId: string): Res {
  return run((s, lwa, now) => {
    const m = managed(s, lwa, userId);
    if (typeof m === "string") return fail(m);
    const { a, user } = m;
    if (user.personId === a.id) return fail("You can't deactivate yourself.");
    if (isLastBroker(lwa, user)) return fail("This is the only managing broker.");
    if (user.status === "deactivated") return fail("Already deactivated.");
    const acc = accountById(lwa, user.lwaId);
    const inv = currentInvitation(lwa, user.id);
    if (inv && !inv.acceptedAt) inv.revokedAt ??= now;
    user.status = "deactivated";
    user.deactivatedAt = now;
    const p = s.data.people.find((x) => x.id === user.personId);
    if (p) p.inactive = true;
    if (acc) {
      (acc.formerClients ??= []).push({ name: CLIENT_NAME, endedAt: now });
      if (lwa.session?.lwaId === acc.id) lwa.session = null;
      // Last chance (critic P5): the membership ends, the account doesn't. Tell them while the work mailbox still works.
      const risky = isManagedEmail(lwa, acc.email) && !acc.recovery;
      if (acc.email) send(lwa, now, { to: acc.email, channel: "email", kind: "notice", subject: `Your access to ${CLIENT_NAME} ended`, body: `Your Lone Wolf Account is still yours, with your personal transactions.${risky ? " You sign in with a work address and have no backup contact: add a personal email or phone now, before this mailbox is switched off." : ""}` });
    }
    return { ok: true };
  });
}
export function reactivateUser(userId: string): Res {
  return run((s, lwa, now) => {
    const m = managed(s, lwa, userId);
    if (typeof m === "string") return fail(m);
    const { user } = m;
    if (user.status !== "deactivated") return fail("Not deactivated.");
    const acc = accountById(lwa, user.lwaId);
    const clash = lwa.users.some((u) => u.id !== user.id && u.status !== "deactivated" && ((user.email && norm(u.email) === norm(user.email)) || (acc && u.lwaId === acc.id)));
    if (clash) return fail("This person was added again since. Use that entry instead.");
    delete user.deactivatedAt;
    if (acc) activate(s, lwa, now, user, acc);
    else user.status = "pending";
    return { ok: true };
  });
}
export const setAutoInvite = (on: boolean) =>
  run((s, lwa) => {
    if (!admin(s)) return fail("You can't change this.");
    lwa.settings.autoInvite = on;
    return { ok: true };
  });
export function updateIdp(idpId: string, patch: Partial<Pick<IdentityProvider, "autoCreate" | "onExisting" | "requireVerifiedEmail">>): Res {
  return run((s, lwa) => {
    const a = signedInActor(s);
    const idp = lwa.idps.find((i) => i.id === idpId);
    if (!a || !can(a, "idp.manage") || !idp) return fail("Only a managing broker can change sign-in providers.");
    // An outside provider can never link to an existing account without the person confirming (critic P2).
    if (patch.onExisting === "auto-verified" && idp.kind !== "system") return fail("Outside providers always ask the person to confirm an existing account.");
    // A provider's domains are not editable here: Lone Wolf verifies domain ownership when the provider is set up,
    // because the domain decides which addresses can be created for and released (critic X5).
    if ("domains" in patch) return fail("A provider's domains are set by Lone Wolf after the organisation proves it owns them.");
    if (patch.autoCreate !== undefined) idp.autoCreate = patch.autoCreate;
    if (patch.onExisting !== undefined) idp.onExisting = patch.onExisting;
    if (patch.requireVerifiedEmail !== undefined) idp.requireVerifiedEmail = patch.requireVerifiedEmail;
    return { ok: true };
  });
}
export { domainOf as lwaDomainOf };

/** Scenarios: put the identity data (and the personas created by accepting invitations) back the way the seed has it. */
export function resetOnboarding(): Res {
  const fresh = buildSeed();
  update((s) => {
    const created = new Set(s.data.lwa?.createdPersonIds ?? []);
    s.data.people = s.data.people.filter((p) => !created.has(p.id));
    // Role, office and active state of the seeded personas go back too (the admin walks change them).
    for (const p of s.data.people) {
      const seed = fresh.people.find((x) => x.id === p.id);
      if (seed) Object.assign(p, { role: seed.role, title: seed.title, officeId: seed.officeId }), seed.inactive ? (p.inactive = true) : delete p.inactive;
    }
    s.data.lwa = fresh.lwa!;
    s.data.personalTransactions = fresh.personalTransactions!;
    if (!s.data.people.some((p) => p.id === s.session.actorId)) s.session.actorId = "melissa";
    syncLwaSession(s);
  });
  return { ok: true };
}
