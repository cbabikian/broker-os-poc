/**
 * Phase 5 (onboarding) domain tests: the three resolvers (invite link, provider sign-in, sign-up), the proofs each
 * unauthenticated write demands, the admin limits, the backup contact rules and the client switcher. Every branch a
 * person can land on has a way forward (dead ends = 0).
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import * as L from "../src/domain/lwa";
import { visibleTransactions, strictFor } from "../src/domain/permissions";
import { DEMO_PASSWORD, IDP_NORTHLINE, IDP_TD, SSO_PRESETS } from "../src/domain/seed.5";
import { getState, resetDemo } from "../src/domain/store";

const data = () => getState().data;
const lwa = () => data().lwa!;
const as = (id: string) => A.setActor(id);
const person = (id: string) => data().people.find((p) => p.id === id)!;
const user = (id: string) => lwa().users.find((u) => u.id === id)!;
const acct = (email: string) => L.accountByEmail(lwa(), email)!;
const preset = (id: string) => SSO_PRESETS.find((p) => p.id === id)!.assertion;
const lastTo = (to: string, kind?: string) => lwa().outbox.find((m) => m.to === to && (!kind || m.kind === kind))!;
const ok = <T extends { ok: boolean }>(r: T) => {
  expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
  return r as Extract<T, { ok: true }>;
};
const no = (r: { ok: boolean }) => expect(r.ok, JSON.stringify(r)).toBe(false);
/** Ask for a code and read it from the simulated inbox, the way the person would. */
const code = (purpose: Parameters<typeof A.lwaRequestCode>[0], subject: string, via: "primary" | "backup" = "primary") => {
  const r = ok(A.lwaRequestCode(purpose, subject, via));
  const c = lwa().codes.find((x) => x.id === r.codeId)!;
  return { id: r.codeId, value: c.code, sentTo: c.sentTo };
};
const verified = (purpose: Parameters<typeof A.lwaRequestCode>[0], subject: string, via: "primary" | "backup" = "primary") => {
  const c = code(purpose, subject, via);
  ok(A.lwaVerifyCode(c.id, c.value));
  return c.id;
};

beforeEach(() => {
  resetDemo();
  A.setClient("all");
  as("melissa"); // her account is the one signed in; flows that start signed out call A.lwaSignOut() themselves
});
const out = () => A.lwaSignOut();

describe("seed and invariants", () => {
  it("every persona has an account and an active membership that match; data version 11", () => {
    expect(data().version).toBeGreaterThanOrEqual(11); // phase 6 bumps it to 12
    expect(L.identityProblems(data())).toEqual([]);
    for (const p of data().people.filter((x) => !x.inactive)) expect(user(`usr-${p.id}`).status, p.id).toBe("active");
  });
  it("the persona switcher keeps the signed-in account in step", () => {
    as("jordan");
    expect(lwa().session?.lwaId).toBe("lwa-jordan");
  });
  it("uses fictional addresses only (.example)", () => {
    for (const a of lwa().accounts) expect(a.email).toMatch(/\.example$/);
    for (const u of lwa().users) expect(u.email ?? "x.example").toMatch(/\.example$/);
  });
});

describe("resolver 1: the invitation link", () => {
  it("invited + account exists + signed out → sign in, explained; then one step to accept", () => {
    const b = L.resolveInvite(data(), "inv-riley", "tok-riley", null);
    expect(b.kind).toBe("sign-in");
    ok(A.lwaSignInPassword("riley.chen@mailbox.example", DEMO_PASSWORD));
    expect(L.resolveInvite(data(), "inv-riley", undefined, lwa().session).kind).toBe("accept");
    ok(A.lwaAcceptInvitation("inv-riley"));
    expect(user("usr-riley").status).toBe("active");
    expect(user("usr-riley").lwaId).toBe("lwa-riley");
    expect(getState().session.actorId).toBe(user("usr-riley").personId);
    expect(person(user("usr-riley").personId!).role).toBe("agent");
    expect(L.identityProblems(data())).toEqual([]);
    expect(L.resolveInvite(data(), "inv-riley", undefined, null).kind).toBe("accepted");
  });
  it("a wrong password gives the same answer as an unknown address", () => {
    const a = A.lwaSignInPassword("riley.chen@mailbox.example", "nope");
    const b = A.lwaSignInPassword("nobody@mailbox.example", "nope");
    no(a);
    expect(a).toEqual(b);
  });
  it("invited + no account → straight to create; the emailed link proves the inbox, a copied link does not", () => {
    expect(L.resolveInvite(data(), "inv-sam", "tok-sam", null)).toMatchObject({ kind: "create", emailProven: true });
    expect(L.resolveInvite(data(), "inv-sam", undefined, null)).toMatchObject({ kind: "create", emailProven: false });
    no(A.lwaCreateAccount({ email: "sam.ortiz@mailbox.example", firstName: "Sam", lastName: "Ortiz", password: "longenough1", inviteId: "inv-sam", proof: { kind: "mail-token", inviteId: "inv-sam", token: "guess" } }));
    ok(A.lwaCreateAccount({ email: "sam.ortiz@mailbox.example", firstName: "Sam", lastName: "Ortiz", password: "longenough1", inviteId: "inv-sam", proof: { kind: "mail-token", inviteId: "inv-sam", token: "tok-sam" } }));
    expect(user("usr-sam").status).toBe("active");
    expect(person(user("usr-sam").personId!).role).toBe("tc");
    expect(acct("sam.ortiz@mailbox.example").emailVerifiedAt).toBeTruthy();
  });
  it("a copied link works after a code to the invited address", () => {
    const id = verified("verify-email", "sam.ortiz@mailbox.example");
    ok(A.lwaCreateAccount({ email: "sam.ortiz@mailbox.example", firstName: "Sam", lastName: "Ortiz", password: "longenough1", inviteId: "inv-sam", proof: { kind: "code", codeId: id } }));
  });
  it("an invitation can't create an account on a different address", () => {
    const id = verified("verify-email", "other@mailbox.example");
    no(A.lwaCreateAccount({ email: "other@mailbox.example", firstName: "S", lastName: "O", password: "longenough1", inviteId: "inv-sam", proof: { kind: "code", codeId: id } }));
  });
  it("signed in as someone else: not signed out; accepting with that account needs a code sent to the invited address", () => {
    as("jordan");
    const b = L.resolveInvite(data(), "inv-sam", "tok-sam", lwa().session);
    expect(b.kind).toBe("already-member"); // Jordan is already a member: nothing to accept with his account
    A.lwaSignOut();
    ok(A.lwaSignInPassword("harper.lin@mailbox.example", DEMO_PASSWORD));
    expect(L.resolveInvite(data(), "inv-sam", "tok-sam", lwa().session).kind).toBe("signed-in-other");
    no(A.lwaAcceptInvitation("inv-sam"));
    const id = verified("accept-as-other", "inv-sam");
    expect(lwa().codes.find((c) => c.id === id)!.sentTo).toBe("sam.ortiz@mailbox.example");
    ok(A.lwaAcceptInvitation("inv-sam", id));
    expect(lwa().invitations.find((i) => i.id === "inv-sam")!.acceptedByEmail).toBe("harper.lin@mailbox.example");
    expect(lwa().session?.lwaId).toBe("lwa-harper");
  });
  it("expired → ask for a new one (once), the sender is told, and a re-send supersedes the old link", () => {
    const b = L.resolveInvite(data(), "inv-dee", "tok-dee", null);
    expect(b).toMatchObject({ kind: "expired", canAskForNew: true });
    ok(A.lwaRequestNewInvitation("inv-dee"));
    expect(lastTo(person("melissa").email, "notice").subject).toMatch(/new invitation/);
    expect(L.resolveInvite(data(), "inv-dee", "tok-dee", null)).toMatchObject({ kind: "expired", canAskForNew: false });
    as("melissa");
    const r = ok(A.sendInvitation("usr-dee"));
    A.lwaSignOut();
    expect(L.resolveInvite(data(), "inv-dee", "tok-dee", null).kind).toBe("superseded");
    expect(L.resolveInvite(data(), r.invId, undefined, null).kind).toBe("create");
  });
  it("an open invitation expires after 14 days on the identity clock", () => {
    A.lwaAdvanceClock(14);
    expect(L.resolveInvite(data(), "inv-sam", "tok-sam", null).kind).toBe("expired");
  });
  it("unknown id → not found", () => expect(L.resolveInvite(data(), "inv-zzz", undefined, null).kind).toBe("not-found"));
});

describe("one-time codes", () => {
  it("are bound to purpose and subject, single use, limited tries, and expire", () => {
    const c = code("verify-email", "sam.ortiz@mailbox.example");
    no(A.lwaVerifyCode(c.id, "000000"));
    ok(A.lwaVerifyCode(c.id, c.value));
    // right code, wrong purpose: an email-verification code can't accept an invitation
    no(A.lwaAcceptInvitation("inv-sam", c.id));
    const d = code("verify-email", "x@mailbox.example");
    for (let i = 0; i < 5; i++) no(A.lwaVerifyCode(d.id, "111111"));
    no(A.lwaVerifyCode(d.id, d.value));
    const e = code("verify-email", "y@mailbox.example");
    A.lwaAdvanceClock(1);
    no(A.lwaVerifyCode(e.id, e.value));
  });
  it("sign-in by code answers the same for an unknown address and sends nothing", () => {
    const before = lwa().outbox.length;
    const r = ok(A.lwaRequestSignInCode("nobody@mailbox.example"));
    expect(lwa().outbox.length).toBe(before);
    const c = lwa().codes.find((x) => x.id === r.codeId)!;
    no(A.lwaVerifyCode(c.id, c.code));
  });
});

describe("resolver 2: provider sign-in (SSO)", () => {
  it("no account + auto-create on + inside the claimed domain → account, membership and session with no form", () => {
    expect(L.resolveSso(data(), IDP_NORTHLINE, preset("nl-new")).kind).toBe("auto-create");
    const r = ok(A.lwaSso(IDP_NORTHLINE, preset("nl-new")));
    expect(r.created).toBe(true);
    const a = acct("taylor.reed@northline.example");
    expect(a.createdVia).toBe("sso-auto");
    expect(a.hasPassword).toBe(false);
    expect(a.idpLinks).toHaveLength(1);
    expect(L.userOfAccount(lwa(), a.id)?.status).toBe("active");
    expect(L.identityProblems(data())).toEqual([]);
    // second time: straight in
    A.lwaSignOut();
    expect(ok(A.lwaSso(IDP_NORTHLINE, preset("nl-new"))).branch).toBe("signed-in");
  });
  it("an account already exists → nothing is linked until the person proves it is theirs", () => {
    out();
    const b = L.resolveSso(data(), IDP_NORTHLINE, preset("nl-existing"));
    expect(b.kind).toBe("confirm-link");
    expect(ok(A.lwaSso(IDP_NORTHLINE, preset("nl-existing"))).branch).toBe("confirm-link");
    expect(acct("morgan.diaz@northline.example").idpLinks).toHaveLength(0);
    expect(lwa().session).toBeNull();
    no(A.lwaConfirmSsoLink(IDP_NORTHLINE, preset("nl-existing"), { kind: "password", password: "wrong" }));
    expect(acct("morgan.diaz@northline.example").idpLinks).toHaveLength(0);
    ok(A.lwaConfirmSsoLink(IDP_NORTHLINE, preset("nl-existing"), { kind: "password", password: DEMO_PASSWORD }));
    expect(acct("morgan.diaz@northline.example").idpLinks).toHaveLength(1);
    expect(lwa().session?.steppedUp).toBe(true);
  });
  it("a code to a mailbox the provider's organisation runs is not proof when the account has other clients", () => {
    const b = L.resolveSso(data(), IDP_NORTHLINE, preset("nl-existing"));
    if (b.kind !== "confirm-link") throw new Error("expected confirm-link");
    expect(b.proof).toMatchObject({ password: true, emailCode: false, backupCode: true });
    const before = lwa().outbox.length;
    const r = ok(A.lwaRequestCode("confirm-sso-link", "lwa-morgan"));
    expect(lwa().outbox.length).toBe(before); // nothing sent to the franchise-run mailbox
    no(A.lwaVerifyCode(r.codeId, lwa().codes.find((c) => c.id === r.codeId)!.code));
    // the backup contact (a personal address) does count
    const id = verified("confirm-sso-link", "lwa-morgan", "backup");
    expect(lwa().codes.find((c) => c.id === id)!.sentTo).toBe("morgan.d@mailbox.example");
    ok(A.lwaConfirmSsoLink(IDP_NORTHLINE, preset("nl-existing"), { kind: "code", codeId: id }));
  });
  it("an outside provider can never be set to link without asking; a system provider can, by the broker only", () => {
    as("melissa");
    no(A.updateIdp(IDP_NORTHLINE, { onExisting: "auto-verified" }));
    as("marcus");
    no(A.updateIdp(IDP_TD, { onExisting: "auto-verified" }));
    as("melissa");
    ok(A.updateIdp(IDP_TD, { onExisting: "auto-verified" }));
    A.lwaSignOut();
    expect(L.resolveSso(data(), IDP_TD, preset("td-harper")).kind).toBe("auto-link");
  });
  it("an address outside the claimed domain gets the create form, proven by a code, never auto-created", () => {
    const b = L.resolveSso(data(), IDP_NORTHLINE, preset("nl-outside"));
    expect(b).toMatchObject({ kind: "create-form", emailProven: false });
    no(A.lwaCreateAccount({ email: "alex.park@mailbox.example", firstName: "Alex", lastName: "Park", proof: { kind: "idp", idpId: IDP_NORTHLINE, assertion: preset("nl-outside") } }));
    const id = verified("verify-email", "alex.park@mailbox.example");
    ok(A.lwaCreateAccount({ email: "alex.park@mailbox.example", firstName: "Alex", lastName: "Park", password: "longenough1", proof: { kind: "code", codeId: id } }));
  });
  it("auto-create off → the create form, email locked and already proven by the provider", () => {
    as("melissa");
    ok(A.updateIdp(IDP_NORTHLINE, { autoCreate: false }));
    A.lwaSignOut();
    expect(L.resolveSso(data(), IDP_NORTHLINE, preset("nl-new"))).toMatchObject({ kind: "create-form", emailProven: true });
    ok(A.lwaCreateAccount({ email: "taylor.reed@northline.example", firstName: "Taylor", lastName: "Reed", proof: { kind: "idp", idpId: IDP_NORTHLINE, assertion: preset("nl-new") } }));
    expect(acct("taylor.reed@northline.example").createdVia).toBe("sso-form");
    expect(L.userOfAccount(lwa(), acct("taylor.reed@northline.example").id)?.status).toBe("active");
  });
  it("a session that came through an outside provider reaches that client only until the person steps up", () => {
    ok(A.lwaSso(IDP_NORTHLINE, preset("nl-new")));
    expect(A.sessionScoped(lwa())).toBe(true);
    no(A.lwaRequestEmailChange("new@mailbox.example", "x"));
    no(A.lwaRemoveIdpLink(IDP_NORTHLINE));
  });
  it("'this isn't my account' releases an address only inside the provider's own domain; the earlier holder keeps the account", () => {
    ok(A.lwaReleaseEmail(IDP_NORTHLINE, preset("nl-existing")));
    const old = lwa().accounts.find((a) => a.id === "lwa-morgan")!;
    expect(old.email).toBe("morgan.d@mailbox.example"); // moved to the verified backup address
    expect(old.otherClients).toEqual(["Diaz Property Team"]);
    expect(L.resolveSso(data(), IDP_NORTHLINE, preset("nl-existing")).kind).toBe("auto-create");
    // the earlier holder still signs in, with the new address
    ok(A.lwaSignInPassword("morgan.d@mailbox.example", DEMO_PASSWORD));
    // a system provider's address can't be released this way
    A.lwaSignOut();
    no(A.lwaReleaseEmail(IDP_TD, preset("td-harper")));
  });
});

describe("migration: legacy users get their account at first sign-in, no invitation", () => {
  it("verified at source + no account → created and connected in one step", () => {
    expect(L.migrationRows(data()).find((r) => r.user.id === "usr-casey")!.state).toBe("ready-auto-create");
    const r = ok(A.lwaSso(IDP_TD, preset("td-casey")));
    expect(r.branch).toBe("auto-create");
    expect(user("usr-casey").status).toBe("active");
    expect(acct("casey.morgan@mailbox.example").createdVia).toBe("migration-auto");
    expect(lwa().invitations.some((i) => i.userId === "usr-casey")).toBe(false);
    expect(L.migrationRows(data()).find((r) => r.user.id === "usr-casey")!.state).toBe("signed-in");
  });
  it("an existing account is confirmed, not silently linked (default); a personal mailbox code is enough", () => {
    const b = L.resolveSso(data(), IDP_TD, preset("td-harper"));
    if (b.kind !== "confirm-link") throw new Error("expected confirm-link");
    expect(b.proof.emailCode).toBe(true);
    const id = verified("confirm-sso-link", "lwa-harper");
    ok(A.lwaConfirmSsoLink(IDP_TD, preset("td-harper"), { kind: "code", codeId: id }));
    expect(user("usr-harper").status).toBe("active");
    expect(user("usr-harper").lwaId).toBe("lwa-harper");
  });
  it("an email never verified at source needs one code before the account exists", () => {
    expect(L.resolveSso(data(), IDP_TD, preset("td-jules"))).toMatchObject({ kind: "create-form", emailProven: false });
    expect(ok(A.lwaSso(IDP_TD, preset("td-jules"))).branch).toBe("create-form");
    expect(L.accountByEmail(lwa(), "jules.abara@mailbox.example")).toBeUndefined();
  });
  it("a shared address is stopped until the admin gives each person their own; then it works", () => {
    expect(L.resolveSso(data(), IDP_TD, preset("td-pat"))).toMatchObject({ kind: "blocked", reason: "needs-admin" });
    as("melissa");
    ok(A.sendInvitation("usr-pat", "pat.quinn@mailbox.example"));
    A.lwaSignOut();
    expect(user("usr-pat").needsAdmin).toBeUndefined();
    expect(L.resolveInvite(data(), L.currentInvitation(lwa(), "usr-pat")!.id, undefined, null).kind).toBe("create");
  });
  it("one person in two legacy products on one email is one user", () => {
    expect(lwa().users.filter((u) => u.email === "remy.castillo@mailbox.example")).toHaveLength(1);
    expect(user("usr-remy").legacy?.mergedFrom).toEqual(["zip-7741"]);
  });
  it("a legacy user needs no invitation, and the admin is told so", () => {
    as("melissa");
    no(A.sendInvitation("usr-casey"));
  });
});

describe("resolver 3: sign-up", () => {
  it("email → code → create; a pending invitation for that address is offered only after the code", () => {
    const id = verified("verify-email", "newperson@mailbox.example");
    expect(L.resolveSignup(data(), "newperson@mailbox.example")).toMatchObject({ account: undefined, pendingInvitations: [] });
    no(A.lwaCreateAccount({ email: "newperson@mailbox.example", firstName: "New", lastName: "Person", password: "short", proof: { kind: "code", codeId: id } }));
    const id2 = verified("verify-email", "newperson@mailbox.example");
    ok(A.lwaCreateAccount({ email: "newperson@mailbox.example", firstName: "New", lastName: "Person", password: "longenough1", proof: { kind: "code", codeId: id2 } }));
    expect(lwa().session?.via).toBe("created");
    expect(L.resolveSignup(data(), "sam.ortiz@mailbox.example").pendingInvitations.map((i) => i.id)).toEqual(["inv-sam"]);
  });
  it("no account without a verified email, and no second account on one address", () => {
    no(A.lwaCreateAccount({ email: "x@mailbox.example", firstName: "X", lastName: "Y", password: "longenough1", proof: { kind: "code", codeId: "nope" } }));
    const id = verified("verify-email", "riley.chen@mailbox.example");
    no(A.lwaCreateAccount({ email: "riley.chen@mailbox.example", firstName: "R", lastName: "C", password: "longenough1", proof: { kind: "code", codeId: id } }));
    expect(L.resolveSignup(data(), "riley.chen@mailbox.example").account?.id).toBe("lwa-riley");
  });
});

describe("a way back in (backup contact)", () => {
  const signUp = () => {
    const id = verified("verify-email", "newperson@mailbox.example");
    return ok(A.lwaCreateAccount({ email: "newperson@mailbox.example", firstName: "New", lastName: "Person", password: "longenough1", proof: { kind: "code", codeId: id } })).lwaId;
  };
  it("set during account creation: verified by a code and usable straight away", () => {
    const lwaId = signUp();
    no(A.lwaSetRecovery({ phone: "512-555-0199" }, "nope"));
    const id = verified("verify-backup", `${lwaId}|512-555-0199`);
    const r = ok(A.lwaSetRecovery({ phone: "512-555-0199" }, id));
    expect(r.usableFrom <= L.lwaNow(data())).toBe(true);
  });
  it("changed later: the primary address is told and the new contact can't recover for 7 days", () => {
    as("jordan");
    expect(L.recoveryNudge(lwa(), acct(person("jordan").email), L.lwaNow(data()))).toBe("work-email");
    const id = verified("verify-backup", "lwa-jordan|jordan.personal@mailbox.example");
    ok(A.lwaSetRecovery({ email: "jordan.personal@mailbox.example" }, id));
    expect(lastTo(person("jordan").email, "notice").subject).toMatch(/backup contact changed/);
    A.lwaSignOut();
    const before = lwa().outbox.length;
    ok(A.lwaStartRecovery(person("jordan").email));
    expect(lwa().outbox.length).toBe(before); // not usable yet: nothing sent, same answer
    A.lwaAdvanceClock(7);
    const r = ok(A.lwaStartRecovery(person("jordan").email));
    const c = lwa().codes.find((x) => x.id === r.codeId)!;
    expect(c.sentTo).toBe("jordan.personal@mailbox.example");
    ok(A.lwaVerifyCode(c.id, c.code));
    ok(A.lwaSignInWithCode(c.id));
    expect(lwa().session?.lwaId).toBe("lwa-jordan");
  });
  it("moving the sign-in email waits 7 days and the old address can cancel it", () => {
    as("jordan");
    const id = verified("verify-new-email", "lwa-jordan|jordan.new@mailbox.example");
    ok(A.lwaRequestEmailChange("jordan.new@mailbox.example", id));
    const msg = lastTo(person("jordan").email, "notice");
    expect(msg.link?.flow).toBe("cancel-email-change");
    A.lwaAdvanceClock(6);
    expect(lwa().accounts.find((a) => a.id === "lwa-jordan")!.email).toBe(person("jordan").email);
    A.lwaAdvanceClock(1);
    expect(lwa().accounts.find((a) => a.id === "lwa-jordan")!.email).toBe("jordan.new@mailbox.example");
    resetDemo();
    as("jordan");
    const id2 = verified("verify-new-email", "lwa-jordan|jordan.new@mailbox.example");
    ok(A.lwaRequestEmailChange("jordan.new@mailbox.example", id2));
    ok(A.lwaCancelEmailChange(lastTo(person("jordan").email, "notice").link!.t!));
    A.lwaAdvanceClock(8);
    expect(lwa().accounts.find((a) => a.id === "lwa-jordan")!.email).toBe(person("jordan").email);
  });
  it("warns when the backup sits at the same organisation as the sign-in address", () => {
    const j = lwa().accounts.find((a) => a.id === "lwa-jordan")!;
    expect(L.backupWarnings(lwa(), j, { email: "j2@summitrealty.example" })[0]).toMatch(/same organisation/);
    expect(L.backupWarnings(lwa(), j, { email: "j@mailbox.example" })).toEqual([]);
  });
  it("the last way in can't be removed", () => {
    ok(A.lwaSso(IDP_TD, preset("td-casey"))); // system provider: session not scoped
    no(A.lwaRemoveIdpLink(IDP_TD));
    ok(A.lwaSetPassword("longenough1"));
    ok(A.lwaRemoveIdpLink(IDP_TD));
  });
});

describe("admin: users, roles and invitations", () => {
  it("creates a user with role and office and (auto-invite on) sends the invitation", () => {
    const r = ok(A.createUser({ firstName: "Kai", lastName: "Mercer", email: "Kai.Mercer@mailbox.example ", roleId: "agent", officeIds: ["aus"] }));
    expect(r.invited).toBe(true);
    expect(user(r.userId)).toMatchObject({ status: "invited", email: "kai.mercer@mailbox.example" });
    expect(lastTo("kai.mercer@mailbox.example", "invite").link).toMatchObject({ flow: "invite" });
    no(A.createUser({ firstName: "Kai", lastName: "Two", email: "kai.mercer@mailbox.example", roleId: "agent", officeIds: ["aus"] }));
  });
  it("auto-invite off leaves the user pending, and that shows as stuck", () => {
    ok(A.setAutoInvite(false));
    const r = ok(A.createUser({ firstName: "Kai", lastName: "Mercer", email: "kai@mailbox.example", roleId: "agent", officeIds: ["aus"] }));
    expect(user(r.userId).status).toBe("pending");
    expect(L.stuckReason(data(), user(r.userId))).toMatch(/never invited/);
  });
  it("an office manager sets up their own office only and never a role above their own", () => {
    as("grace"); // office manager, San Antonio
    no(A.createUser({ firstName: "A", lastName: "B", email: "a@mailbox.example", roleId: "broker", officeIds: ["sat"] }));
    no(A.createUser({ firstName: "A", lastName: "B", email: "a@mailbox.example", roleId: "agent", officeIds: ["aus"] }));
    ok(A.createUser({ firstName: "A", lastName: "B", email: "a@mailbox.example", roleId: "agent", officeIds: ["sat"] }));
    no(A.setUserAccess("usr-melissa", "agent", ["aus"]));
    no(A.deactivateUser("usr-jordan")); // Jordan is in Austin
    as("jordan");
    no(A.createUser({ firstName: "A", lastName: "C", email: "c@mailbox.example", roleId: "agent", officeIds: ["aus"] }));
  });
  it("role changes reach the persona in the same write; the only broker can't be demoted or deactivated; nobody deactivates themselves", () => {
    ok(A.setUserAccess("usr-dana", "reviewer", ["aus"]));
    expect(person("dana").role).toBe("reviewer");
    expect(L.identityProblems(data())).toEqual([]);
    no(A.setUserAccess("usr-melissa", "office_manager", ["aus"]));
    no(A.deactivateUser("usr-melissa"));
  });
  it("deactivating ends the membership, not the account: the person is told, keeps personal deals, and can come back", () => {
    ok(A.deactivateUser("usr-jordan"));
    expect(person("jordan").inactive).toBe(true);
    const j = lwa().accounts.find((a) => a.id === "lwa-jordan")!;
    expect(j.formerClients?.[0]?.name).toBe(L.CLIENT_NAME);
    expect(lastTo(j.email!, "notice").body).toMatch(/add a personal email or phone now/);
    expect(data().personalTransactions!.filter((t) => t.agentId === "jordan")).toHaveLength(2);
    ok(A.reactivateUser("usr-jordan"));
    expect(person("jordan").inactive).toBeUndefined();
    expect(L.identityProblems(data())).toEqual([]);
  });
  it("the funnel names who is stuck and why", () => {
    const stuck = lwa().users.filter((u) => L.stuckReason(data(), u)).map((u) => u.id).sort();
    expect(stuck).toEqual(["usr-dee", "usr-ines", "usr-lee", "usr-noah", "usr-pat"]);
    expect(L.userStage(data(), user("usr-casey"))).toBe("waiting-first-sign-in");
  });
  it("revoking an invitation closes the link", () => {
    ok(A.revokeInvitation("usr-sam"));
    A.lwaSignOut();
    expect(L.resolveInvite(data(), "inv-sam", "tok-sam", null).kind).toBe("revoked");
  });
});

describe("client switcher: View all and the clients", () => {
  it("View all shows Summit's deals and the person's own; each client view shows only its own; nothing is lost", () => {
    const j = person("jordan");
    const all = visibleTransactions(data(), j, "all");
    const summit = visibleTransactions(data(), j, "brokerage");
    const mine = visibleTransactions(data(), j, "personal");
    expect(mine.map((t) => t.id).sort()).toEqual(["ptx-1", "ptx-2"]);
    expect(summit.every((t) => t.owner !== "personal")).toBe(true);
    expect(all).toHaveLength(summit.length + mine.length);
  });
  it("brokerage staff never see another person's personal transactions, in any view", () => {
    for (const id of ["melissa", "priya", "marcus", "dana"])
      for (const c of ["all", "brokerage", "personal"] as const)
        expect(visibleTransactions(data(), person(id), c).some((t) => t.owner === "personal"), `${id} ${c}`).toBe(false);
    expect(data().transactions.some((t) => t.owner === "personal")).toBe(false);
  });
  it("the brokerage's rules never apply to a personal deal, even under View all", () => {
    const p = data().personalTransactions![0]!;
    expect(strictFor(data(), "all", p)).toBe(false);
    const s = data().transactions.find((t) => t.agentId === "jordan" && t.status === "active")!;
    expect(strictFor(data(), "all", s)).toBe(true);
  });
  it("the switcher lists View all first, then each client, and a former membership stays visible", () => {
    const c = L.clientsFor(data(), person("jordan"));
    expect(c.rows.map((r) => r.id)).toEqual(["all", "brokerage", "personal"]);
    expect(L.ownerOfTx(data(), "ptx-1")).toBe("personal");
    ok(A.lwaSignInPassword("riley.chen@mailbox.example", DEMO_PASSWORD));
    ok(A.lwaAcceptInvitation("inv-riley"));
    const riley = person(user("usr-riley").personId!);
    expect(L.clientsFor(data(), riley).former.map((f) => f.name)).toEqual(["Lakeside Realty"]);
  });
  it("a provider-vouched session doesn't reach the person's personal client until they step up", () => {
    ok(A.lwaConfirmSsoLink(IDP_NORTHLINE, preset("nl-existing"), { kind: "password", password: DEMO_PASSWORD }));
    expect(A.sessionScoped(lwa())).toBe(false); // confirming with the account's own password is the step-up
    A.lwaSignOut();
    ok(A.lwaSso(IDP_NORTHLINE, preset("nl-existing"))); // next time: the provider alone vouches
    expect(A.sessionScoped(lwa())).toBe(true);
    const morgan = person(getState().session.actorId);
    data().personalTransactions!.push({ ...structuredClone(data().personalTransactions![0]!), id: "ptx-m", agentId: morgan.id });
    expect(visibleTransactions(data(), morgan, "all").some((t) => t.id === "ptx-m")).toBe(false);
    ok(A.lwaStepUp({ kind: "password", password: DEMO_PASSWORD }));
    expect(visibleTransactions(data(), morgan, "all").some((t) => t.id === "ptx-m")).toBe(true);
  });
});

describe("dead ends = 0: every branch a person can land on names a way forward", () => {
  it("all invitation branches and provider branches are covered by a screen", async () => {
    const { INVITE_NEXT, SSO_NEXT } = await import("../src/features/lwa/next");
    const invite: L.InviteBranch["kind"][] = ["not-found", "revoked", "superseded", "expired", "accepted", "deactivated", "accept", "signed-in-other", "sign-in", "already-member", "create"];
    const sso: L.SsoBranch["kind"][] = ["unknown-provider", "signed-in", "blocked", "auto-create", "create-form", "confirm-link", "auto-link"];
    for (const k of invite) expect(INVITE_NEXT[k].length, k).toBeGreaterThan(10);
    for (const k of sso) expect(SSO_NEXT[k].length, k).toBeGreaterThan(10);
  });
});

describe("scenario reset", () => {
  it("puts accounts, invitations, personas and roles back; other phases' data is untouched", () => {
    const tasks = data().tasks.length;
    ok(A.setUserAccess("usr-dana", "reviewer", ["aus"]));
    A.lwaSignOut();
    ok(A.lwaSignInPassword("riley.chen@mailbox.example", DEMO_PASSWORD));
    ok(A.lwaAcceptInvitation("inv-riley"));
    const people = data().people.length;
    ok(A.resetOnboarding());
    expect(data().people.length).toBe(people - 1);
    expect(person("dana").role).toBe("tc");
    expect(user("usr-riley").status).toBe("invited");
    expect(data().tasks.length).toBe(tasks);
    expect(L.identityProblems(data())).toEqual([]);
    expect(lwa().session?.lwaId).toBe(`lwa-${getState().session.actorId}`);
  });
});

describe("build critic regressions (X1–X20)", () => {
  const NL_NEW = () => preset("nl-new");
  it("X1/X2: only the session that created an account may set its first password or an instant backup", () => {
    out();
    ok(A.lwaSso(IDP_NORTHLINE, NL_NEW()));
    const id = acct("taylor.reed@northline.example").id;
    expect(lwa().session?.duringCreation).toBe(true);
    out();
    ok(A.lwaSso(IDP_NORTHLINE, NL_NEW())); // a later provider-vouched session, same instant on the demo clock
    expect(lwa().session?.duringCreation).toBeUndefined();
    no(A.lwaSetPassword("longenough1"));
    const c = verified("verify-backup", `${id}|evil@mailbox.example`);
    no(A.lwaSetRecovery({ email: "evil@mailbox.example" }, c));
    expect(acct("taylor.reed@northline.example").recovery).toBeUndefined();
    no(A.lwaStepUp({ kind: "password", password: "longenough1" }));
  });
  it("X3: a linked sign-in never activates a row that merely matches the asserted email", () => {
    out();
    ok(A.lwaSso(IDP_NORTHLINE, NL_NEW()));
    as("melissa");
    const r = ok(A.createUser({ firstName: "Big", lastName: "Boss", email: "boss@mailbox.example", roleId: "broker", officeIds: ["aus"] }));
    out();
    ok(A.lwaSso(IDP_NORTHLINE, { ...NL_NEW(), email: "boss@mailbox.example", emailVerified: false }));
    expect(user(r.userId).status).toBe("invited");
    expect(user(r.userId).lwaId).toBeUndefined();
    expect(L.identityProblems(data())).toEqual([]);
  });
  it("X4/X5: release needs a verified assertion; the new holder never inherits the earlier holder's role or persona", () => {
    out();
    ok(A.lwaConfirmSsoLink(IDP_NORTHLINE, preset("nl-existing"), { kind: "password", password: DEMO_PASSWORD }));
    const morganRow = L.userOfAccount(lwa(), "lwa-morgan")!;
    as("melissa");
    ok(A.setUserAccess(morganRow.id, "broker", morganRow.officeIds));
    out();
    const stranger = { subject: "nl-9999", email: "morgan.diaz@northline.example", emailVerified: false, firstName: "New", lastName: "Hire" };
    no(A.lwaReleaseEmail(IDP_NORTHLINE, stranger));
    ok(A.lwaReleaseEmail(IDP_NORTHLINE, { ...stranger, emailVerified: true }));
    expect(user(morganRow.id).email).toBe("morgan.d@mailbox.example");
    ok(A.lwaSso(IDP_NORTHLINE, { ...stranger, emailVerified: true }));
    const fresh = L.userOfAccount(lwa(), lwa().session!.lwaId)!;
    expect(fresh.id).not.toBe(morganRow.id);
    expect(fresh.roleId).toBe("agent");
    expect(user(morganRow.id)).toMatchObject({ lwaId: "lwa-morgan", roleId: "broker", status: "active" });
    expect(L.identityProblems(data())).toEqual([]);
  });
  it("X5: a provider's domains can't be widened from the admin page", () => {
    no(A.updateIdp(IDP_NORTHLINE, { domains: ["northline.example", "mailbox.example"] } as never));
    expect(lwa().idps.find((i) => i.id === IDP_NORTHLINE)!.domains).toEqual(["northline.example"]);
  });
  it("X6: a holder released with no backup still signs in with the old address and their own password", () => {
    out();
    const morgan = lwa().accounts.find((a) => a.id === "lwa-morgan")!;
    getState().data.lwa!.accounts.find((a) => a.id === "lwa-morgan")!.recovery = undefined as never;
    delete (morgan as { recovery?: unknown }).recovery;
    ok(A.lwaReleaseEmail(IDP_NORTHLINE, preset("nl-existing")));
    expect(lwa().accounts.find((a) => a.id === "lwa-morgan")!.needsEmail).toBe(true);
    ok(A.lwaSso(IDP_NORTHLINE, preset("nl-existing"))); // the new holder's own account now sits on the address
    out();
    ok(A.lwaSignInPassword("morgan.diaz@northline.example", DEMO_PASSWORD));
    expect(lwa().session?.lwaId).toBe("lwa-morgan");
    const c = verified("verify-new-email", "lwa-morgan|morgan.own@mailbox.example");
    const r = ok(A.lwaRequestEmailChange("morgan.own@mailbox.example", c));
    expect(r.effectiveAt <= L.lwaNow(data())).toBe(true);
    expect(lwa().accounts.find((a) => a.id === "lwa-morgan")!.email).toBe("morgan.own@mailbox.example");
  });
  it("X7: without the mail token the invitation says nothing about whether the address has an account", () => {
    out();
    const riley = L.resolveInvite(data(), "inv-riley", undefined, null);
    const sam = L.resolveInvite(data(), "inv-sam", undefined, null);
    expect(riley).toMatchObject({ kind: "sign-in", emailProven: false });
    expect(sam).toMatchObject({ kind: "create", emailProven: false });
    // the admin's Brought over list reads the same for a new address and one that has an account
    const rows = L.migrationRows(data());
    expect(rows.find((r) => r.user.id === "usr-harper")!.note).toBe(rows.find((r) => r.user.id === "usr-casey")!.note);
  });
  it("X8: an unproven caller gets the same refusal for a taken and a free address", () => {
    out();
    const a = A.lwaCreateAccount({ email: "riley.chen@mailbox.example", firstName: "A", lastName: "B", password: "longenough1", proof: { kind: "code", codeId: "nope" } });
    const b = A.lwaCreateAccount({ email: "free@mailbox.example", firstName: "A", lastName: "B", password: "longenough1", proof: { kind: "code", codeId: "nope" } });
    expect(a).toEqual(b);
  });
  it("X9: admin writes follow the signed-in account, not just the persona on screen", () => {
    as("melissa");
    ok(A.lwaSignInPassword("riley.chen@mailbox.example", DEMO_PASSWORD)); // not a member: the persona stays Melissa
    no(A.createUser({ firstName: "A", lastName: "B", email: "ab@mailbox.example", roleId: "broker", officeIds: ["aus"] }));
    out();
    no(A.deactivateUser("usr-jordan"));
    no(A.updateIdp(IDP_TD, { autoCreate: false }));
  });
  it("X10: changing a password needs the current one and is announced; a replaced backup keeps working until the new one matures", () => {
    as("jordan");
    no(A.lwaSetPassword("anotherlong1"));
    ok(A.lwaSetPassword("anotherlong1", DEMO_PASSWORD));
    expect(lastTo(person("jordan").email, "notice").subject).toMatch(/password changed/);
    as("melissa");
    const c = verified("verify-backup", "lwa-melissa|mel.home@mailbox.example");
    ok(A.lwaSetRecovery({ email: "mel.home@mailbox.example" }, c));
    expect(lastTo("512-555-0142", "notice").subject).toMatch(/being replaced/);
    expect(L.backupContact(lwa().accounts.find((a) => a.id === "lwa-melissa")!, L.lwaNow(data()))).toBe("512-555-0142");
    A.lwaAdvanceClock(7);
    expect(L.backupContact(lwa().accounts.find((a) => a.id === "lwa-melissa")!, L.lwaNow(data()))).toBe("mel.home@mailbox.example");
  });
  it("X12: a deactivated row doesn't shadow a re-added one, and can't be reactivated beside it", () => {
    out();
    ok(A.lwaSso(IDP_NORTHLINE, NL_NEW()));
    const first = L.userOfAccount(lwa(), lwa().session!.lwaId)!;
    as("melissa");
    ok(A.deactivateUser(first.id));
    ok(A.createUser({ firstName: "Taylor", lastName: "Reed", email: "taylor.reed@northline.example", roleId: "agent", officeIds: ["hou"], sendInvite: false }));
    no(A.reactivateUser(first.id));
    out();
    expect(L.resolveSso(data(), IDP_NORTHLINE, { ...NL_NEW(), subject: "nl-1001b" }).kind).toBe("confirm-link");
  });
  it("X13: a sign-in stopped for the admin shows up in the admin's list", () => {
    out();
    ok(A.lwaSignInPassword("harper.lin@mailbox.example", DEMO_PASSWORD));
    ok(A.lwaAcceptInvitation("inv-sam", verified("accept-as-other", "inv-sam")));
    out();
    expect(ok(A.lwaSso(IDP_TD, preset("td-harper"))).branch).toBe("blocked");
    expect(L.stuckReason(data(), user("usr-harper"))).toMatch(/already a member/);
  });
  it("X14: a mailbox an organisation runs can't step a session up, and doesn't open an account that has personal deals", () => {
    out();
    ok(A.lwaSso(IDP_NORTHLINE, NL_NEW()));
    out();
    ok(A.lwaSso(IDP_NORTHLINE, NL_NEW()));
    const before = lwa().outbox.length;
    ok(A.lwaRequestCode("step-up", lwa().session!.lwaId));
    expect(lwa().outbox.length).toBe(before);
    expect(L.proofOptions(data(), lwa().accounts.find((a) => a.id === "lwa-jordan")!, L.lwaNow(data())).emailCode).toBe(false);
  });
  it("X16: an accept-as-other code only works for the account that asked for it", () => {
    out();
    ok(A.lwaSignInPassword("harper.lin@mailbox.example", DEMO_PASSWORD));
    const c = verified("accept-as-other", "inv-sam");
    out();
    ok(A.lwaSignInPassword("riley.chen@mailbox.example", DEMO_PASSWORD));
    no(A.lwaAcceptInvitation("inv-sam", c));
  });
  it("X17: a legacy sign-in only auto-creates for people who were brought over", () => {
    as("melissa");
    const r = ok(A.createUser({ firstName: "Big", lastName: "Boss", email: "boss2@mailbox.example", roleId: "broker", officeIds: ["aus"] }));
    out();
    const a = { subject: "td-999", email: "boss2@mailbox.example", emailVerified: true, firstName: "X", lastName: "Y" };
    expect(L.resolveSso(data(), IDP_TD, a).kind).toBe("create-form");
    expect(ok(A.lwaSso(IDP_TD, a)).branch).toBe("create-form");
    expect(user(r.userId).status).toBe("invited");
  });
  it("X18: fixing one sharer of an address frees the other, and the invited one follows the invitation", () => {
    ok(A.sendInvitation("usr-pat", "pat.quinn@mailbox.example"));
    expect(user("usr-lee").needsAdmin).toBeUndefined();
    expect(L.userStage(data(), user("usr-pat"))).toBe("invited");
    A.lwaAdvanceClock(15);
    expect(L.stuckReason(data(), user("usr-pat"))).toMatch(/expired/);
  });
  it("X20: accepting an invitation keeps the session as it was", () => {
    out();
    ok(A.lwaSignInPassword("riley.chen@mailbox.example", DEMO_PASSWORD));
    const ses = { ...lwa().session! };
    ok(A.lwaAcceptInvitation("inv-riley"));
    expect(lwa().session).toEqual(ses);
  });
});
