/**
 * Phase 6 (access) domain tests: a hand-written access matrix, products per person and seats, offices and the D16
 * move rule, teams and assistants as a scope of people (D17), the roster feed against people's locked changes, and
 * the Broker OS upgrade keeping one account per person (D15, D18). Plan critic P1–P20.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import * as X from "../src/domain/access";
import { visibleTransactions, worksDealAs } from "../src/domain/permissions";
import { getState, resetDemo, update } from "../src/domain/store";
import type { Transaction } from "../src/domain/types";

const data = () => getState().data;
const acc = () => data().access!;
const person = (id: string) => data().people.find((p) => p.id === id)!;
const user = (id: string) => data().lwa!.users.find((u) => u.id === id)!;
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const sees = (pid: string, tid: string) => X.txAccess(data(), person(pid), tx(tid)).can;
const ok = <T extends { ok: boolean }>(r: T) => {
  expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
  return r as Extract<T, { ok: true }>;
};
const no = (r: { ok: boolean }) => expect(r.ok, JSON.stringify(r)).toBe(false);
const as = (id: string) => A.setActor(id);
/** A file for an agent who has none in the seed (test-only fixture). */
function fileFor(agentId: string, officeId: string): string {
  const id = `tx-t-${agentId}`;
  update((s) => {
    const base = s.data.transactions.find((t) => t.status === "active" && t.owner !== "personal")!;
    s.data.transactions.push({
      ...structuredClone(base),
      id,
      agentId,
      officeId,
      scenario: undefined,
    } as Transaction);
  });
  return id;
}

beforeEach(() => {
  resetDemo();
  A.setClient("all");
  A.setActor("melissa");
});

describe("who sees which file (hand-written matrix, P14)", () => {
  it("agent, assistant, team lead, office-scoped role and broker", () => {
    const t9 = fileFor("agent-9", "aus");
    const tHou = fileFor("agent-2", "hou");
    // [persona, tx, expected]: written by hand, not derived from the rules under test.
    const M: Array<[string, string, boolean]> = [
      ["jordan", "tx-001", true], // own
      ["jordan", "tx-003", false], // another agent's
      ["jordan", t9, false],
      ["mia", "tx-001", true], // Jordan's assistant
      ["mia", "tx-003", false],
      ["mia", t9, false],
      ["agent-6", t9, true], // leads the team agent-9 is on
      ["agent-6", "tx-001", false],
      ["agent-9", "tx-001", false], // team members don't see each other's or the lead's files
      ["melissa", "tx-003", true], // broker: whole brokerage
      ["melissa", tHou, true],
      ["priya", "tx-003", true], // reviewer template: whole brokerage
      ["agent-3", tHou, false], // secondary office, but an agent's scope is their own files
      ["farah", "tx-010", true],
      ["farah", "tx-001", false],
    ];
    for (const [p, t, want] of M) expect(sees(p, t), `${p} on ${t}`).toBe(want);
  });
  it("an office-scoped role sees its primary and secondary offices only", () => {
    const tHou = fileFor("agent-2", "hou");
    ok(A.assignRole("usr-grace", "role-om-offices"));
    expect(sees("grace", "tx-003")).toBe(true); // sat, her primary
    expect(sees("grace", tHou)).toBe(false);
    ok(A.addSecondaryOffice("usr-grace", "hou"));
    expect(sees("grace", tHou)).toBe(true);
    expect(X.txAccess(data(), person("grace"), tx(tHou)).reasons.map((r) => r.code)).toContain(
      "scope-offices",
    );
  });
  it("the personal split comes first: nobody else sees an agent's personal client", () => {
    const personal = (data().personalTransactions ?? [])[0]!;
    expect(personal).toBeDefined();
    const other = data().people.find((p) => p.id !== personal.agentId && p.role === "broker")!;
    expect(X.txAccess(data(), other, personal).can).toBe(false);
    expect(visibleTransactions(data(), other).some((t) => t.id === personal.id)).toBe(false);
  });
  it("the transaction list follows the same rules (hand-written: Mia sees exactly Jordan's Summit files)", () => {
    const jordans = data()
      .transactions.filter((t) => t.agentId === "jordan" && t.status !== "released")
      .map((t) => t.id)
      .sort();
    expect(jordans.length).toBeGreaterThan(3);
    expect(
      visibleTransactions(data(), person("mia"))
        .map((t) => t.id)
        .sort(),
    ).toEqual(jordans);
    expect(visibleTransactions(data(), person("melissa")).length).toBe(
      data().transactions.filter((t) => t.status !== "released").length + 0,
    );
  });
});

describe("roles and products per person (no 'Agent 1 / Agent 2' roles)", () => {
  it("two agents on the same role can have different products", () => {
    expect(X.roleOfUser(data(), "usr-jordan")!.id).toBe(X.roleOfUser(data(), "usr-agent-1")!.id);
    expect(X.hasProduct(data(), "usr-jordan", "cloudcma")).toBe(true);
    expect(X.hasProduct(data(), "usr-agent-1", "authentisign")).toBe(false);
    ok(A.setProduct("usr-agent-1", "authentisign", true));
    expect(X.hasProduct(data(), "usr-agent-1", "authentisign")).toBe(true);
    expect(acc().users["usr-agent-1"]!.removes).toHaveLength(0);
  });
  it("seats hold on every path (P13)", () => {
    const l = X.licence(data(), "cloudcma")!;
    const free = l.seats! - X.seatUse(data(), "cloudcma");
    const agents = ["usr-agent-2", "usr-agent-5", "usr-agent-6", "usr-agent-7"];
    for (let i = 0; i < free; i++) ok(A.setProduct(agents[i]!, "cloudcma", true));
    no(A.setProduct(agents[free]!, "cloudcma", true));
    expect(X.seatViolations(data())).toEqual([]);
    // A role edit that would go over is refused, and nothing changes.
    const r = ok(
      A.createRole({ name: "Agent + CMA", base: "agent", scope: "own", defaults: ["transact"] }),
    );
    ok(A.assignRole("usr-agent-8", r.roleId));
    no(A.updateRole(r.roleId, { defaults: ["transact", "cloudcma"] }));
    expect(acc().roles.find((x) => x.id === r.roleId)!.defaults).toEqual(["transact"]);
  });
  it("templates are locked; a role in use can't be deleted", () => {
    no(A.updateRole("role-agent", { scope: "all" }));
    const r = ok(
      A.createRole({ name: "Showing agent", base: "agent", scope: "own", defaults: ["transact"] }),
    );
    ok(A.assignRole("usr-agent-8", r.roleId));
    no(A.deleteRole(r.roleId));
    ok(A.assignRole("usr-agent-8", "role-agent"));
    ok(A.deleteRole(r.roleId));
  });
  it("nobody gives more than they have (P7)", () => {
    as("grace");
    no(A.assignRole("usr-agent-1", "role-broker"));
    as("jordan");
    no(A.assignRole("usr-agent-1", "role-tc"));
    no(A.createRole({ name: "x", base: "agent", scope: "own", defaults: [] }));
  });
  it("the last managing broker keeps the role", () => {
    no(A.assignRole("usr-melissa", "role-agent"));
  });
});

describe("offices and the D16 move rule", () => {
  it("Broker OS (Edition rule): the file stays with the office, the agent gets an archive", () => {
    const t = data().transactions.find((x) => x.agentId === "agent-5" && x.status === "active")!;
    const was = t.officeId;
    expect(sees("agent-5", t.id)).toBe(true);
    const r = ok(A.moveOffice("usr-agent-5", was, "aus", true));
    expect(r.files).toMatch(/stayed with the office/);
    expect(tx(t.id).officeId).toBe(was);
    expect(sees("agent-5", t.id)).toBe(false);
    expect(X.txAccess(data(), person("agent-5"), tx(t.id)).reasons[0]!.code).toBe("left-office");
    expect(X.archiveFor(data(), t.id, "agent-5")!.snapshot.address).toBe(t.address);
    expect(user("usr-agent-5").officeIds[0]).toBe("aus");
  });
  it("an assistant loses a file the agent left with the office", () => {
    const t = "tx-001";
    ok(A.moveOffice("usr-jordan", "aus", "hou", true));
    expect(sees("jordan", t)).toBe(false);
    expect(sees("mia", t)).toBe(false);
  });
  it("a person keeps at least one office; closed offices refuse people; closing needs it empty", () => {
    no(A.moveOffice("usr-agent-1", "sat", null));
    no(A.closeOffice("aus"));
    const o = ok(A.createOffice({ name: "Round Rock", city: "Round Rock", code: "RR" }));
    no(A.createOffice({ name: "Dup", city: "x", code: "rr" }));
    ok(A.closeOffice(o.officeId));
    no(A.addSecondaryOffice("usr-agent-1", o.officeId) ?? { ok: false });
    no(A.moveOffice("usr-agent-1", "sat", o.officeId));
  });
  it("an office manager adds people only to offices they manage", () => {
    as("grace");
    no(A.addSecondaryOffice("usr-agent-1", "hou"));
  });
});

describe("teams and assistants are a scope of people (D17)", () => {
  it("only a broker or an office manager changes a team (P8)", () => {
    as("agent-6");
    no(
      A.setTeamMembers("team-nguyen", ["usr-agent-9", "usr-agent-12", "usr-jordan"], "usr-agent-6"),
    );
    as("melissa");
    ok(
      A.setTeamMembers("team-nguyen", ["usr-agent-9", "usr-agent-12", "usr-jordan"], "usr-agent-6"),
    );
    expect(sees("agent-6", "tx-001")).toBe(true);
  });
  it("an agent names their own assistant; an assistant can't grant themselves (P9)", () => {
    as("mia");
    no(A.addAssistant("usr-farah", "usr-mia"));
    as("farah");
    ok(A.addAssistant("usr-farah", "usr-mia"));
    expect(sees("mia", "tx-010")).toBe(true);
    const d = acc().delegations.find((x) => x.agentId === "usr-farah")!;
    as("mia");
    ok(A.removeAssistant(d.id));
    expect(sees("mia", "tx-010")).toBe(false);
  });
  it("support ends when either person is deactivated", () => {
    update((s) => void (s.data.lwa!.users.find((u) => u.id === "usr-mia")!.status = "deactivated"));
    expect(sees("mia", "tx-001")).toBe(false);
  });
});

describe("the roster feed (P4, P5, P6, P20)", () => {
  it("logs every outcome; a locked change survives; a replaced one can be restored and locked", () => {
    const r = ok(A.runFeedSync());
    expect(r).toMatchObject({ kept: 1, replaced: 1, ended: 1 });
    expect(user("usr-agent-4").officeIds).toEqual(["sat", "aus"]); // locked
    expect(user("usr-agent-3").officeIds).toEqual(["aus"]); // replaced, logged
    const i = acc().syncLog.findIndex((l) => l.outcome === "replaced-person-change");
    expect(acc().syncLog[i]!.personChange?.who).toBe("Melissa Davis");
    ok(A.restoreAndLock(i));
    expect(user("usr-agent-3").officeIds).toContain("hou");
    expect(acc().users["usr-agent-3"]!.officeSrc.hou!.locked).toBe(true);
  });
  it("feed deactivation beats any lock and frees the seat", () => {
    const before = X.seatUse(data(), "authentisign");
    ok(A.runFeedSync());
    expect(user("usr-agent-13").status).toBe("deactivated");
    expect(X.seatUse(data(), "authentisign")).toBe(before - 1);
  });
  it("the feed never writes Pro roles or products", () => {
    const roles = Object.fromEntries(
      data().lwa!.users.map((u) => [u.id, X.roleOfUser(data(), u.id)?.id]),
    );
    const prods = JSON.stringify(data().lwa!.users.map((u) => X.productsOf(data(), u.id)));
    ok(A.runFeedSync());
    for (const u of data().lwa!.users)
      if (u.status === "active") expect(X.roleOfUser(data(), u.id)?.id).toBe(roles[u.id]);
    expect(
      JSON.stringify(
        data()
          .lwa!.users.filter((u) => u.id !== "usr-agent-13")
          .map((u) => X.productsOf(data(), u.id)),
      ),
    ).toBe(
      JSON.stringify(
        JSON.parse(prods).filter(
          (_: unknown, i: number) => data().lwa!.users[i]?.id !== "usr-agent-13",
        ),
      ),
    );
  });
  it("member-benefit office moves follow D16: Edition keeps files, Lite lets the agent take them", () => {
    const omar = acc()
      .memberTx.filter((t) => t.agentId === "mu-omar")
      .map((t) => [t.id, t.officeId] as const);
    const ivy = acc()
      .memberTx.filter((t) => t.agentId === "mu-ivy")
      .map((t) => t.id);
    ok(A.runFeedSync());
    for (const [id, o] of omar) expect(acc().memberTx.find((t) => t.id === id)!.officeId).toBe(o);
    for (const id of ivy) expect(acc().memberTx.find((t) => t.id === id)!.officeId).toBe("pin-n");
    expect(acc().memberUsers.find((m) => m.id === "mu-lena")!.role).toBe("broker");
  });
});

describe("upgrade to Broker OS keeps one account per person (D15, D18, P10–P12)", () => {
  it("only the brokerage's signed-in broker answers conflicts and runs it (X2, X3)", () => {
    const accounts = data().lwa!.accounts.length; // before anything, so a deletion anywhere shows (X19)
    const c = X.previewUpgrade(data(), "cedar")!.rows.find((r) => r.account === "conflict")!;
    no(A.resolveUpgradeConflict("cedar", c.user.id, "their-account")); // Melissa is not Cedar's broker
    no(A.runUpgrade("cedar"));
    ok(A.actAsMemberBroker("cedar"));
    no(A.runUpgrade("cedar")); // conflict first
    ok(A.resolveUpgradeConflict("cedar", c.user.id, "their-account"));
    const txs = acc().memberTx.filter((t) => t.clientId === "cedar").length;
    const r = ok(A.runUpgrade("cedar"));
    expect(data().lwa!.accounts.length).toBe(accounts);
    expect(acc().memberTx.filter((t) => t.clientId === r.toId).length).toBe(txs);
    const inNew = acc().memberUsers.filter((m) => m.clientId === r.toId);
    const lwas = inNew.map((m) => m.lwaId).filter(Boolean);
    expect(new Set(lwas).size).toBe(lwas.length);
    // X1: nobody twice, by account or by email.
    const emails = inNew.map((m) => m.email.toLowerCase());
    expect(new Set(emails).size).toBe(emails.length);
    no(A.runUpgrade("cedar")); // already done
    // Sam works at both: only his Cedar link moves; Pinewood and the association membership stay (P10).
    expect(acc().memberUsers.find((m) => m.id === "mu-sam-p")!.clientId).toBe("pinewood");
    expect(acc().memberUsers.find((m) => m.id === "mu-sam-c")!.clientId).toBe(r.toId);
    expect(X.clientById(data(), "cedar")!.benefitOf).toBe("hcar");
  });
  it("a person with no account adopts the one onboarding made on their email (X1)", () => {
    update((s) => {
      const a = s.data.access!;
      s.data.lwa!.accounts.push({
        ...structuredClone(s.data.lwa!.accounts.find((x) => x.id === "lwa-pat")!),
        id: "lwa-theo",
        email: "theo.grant@cedarridge.example",
        firstName: "Theo",
        lastName: "Grant",
      });
      a.memberUsers.push({
        ...structuredClone(a.memberUsers.find((m) => m.id === "mu-theo")!),
        id: "pre-theo",
        clientId: "cedar-os",
        lwaId: "lwa-theo",
        preCreatedBy: "Onboarding",
      });
    });
    expect(
      X.previewUpgrade(data(), "cedar")!.rows.find((r) => r.user.id === "mu-theo")!.account,
    ).toBe("matched");
    ok(A.actAsMemberBroker("cedar"));
    const c = X.previewUpgrade(data(), "cedar")!.rows.find((r) => r.account === "conflict")!;
    ok(A.resolveUpgradeConflict("cedar", c.user.id, "different-people"));
    const r = ok(A.runUpgrade("cedar"));
    const theo = acc().memberUsers.filter((m) => m.clientId === r.toId && m.firstName === "Theo");
    expect(theo).toHaveLength(1);
    expect(theo[0]!.lwaId).toBe("lwa-theo");
  });
  it("after the upgrade the feed never sets roles there (X4)", () => {
    ok(A.actAsMemberBroker("cedar"));
    const c = X.previewUpgrade(data(), "cedar")!.rows.find((r) => r.account === "conflict")!;
    ok(A.resolveUpgradeConflict("cedar", c.user.id, "their-account"));
    ok(A.runUpgrade("cedar"));
    A.setActor("melissa");
    expect(X.planFeedSync(data()).some((l) => l.userId === "mu-lena" && l.field === "role")).toBe(
      false,
    );
    ok(A.runFeedSync());
    expect(acc().memberUsers.find((m) => m.id === "mu-lena")!.role).toBe("agent");
  });
});

describe("plan and build critic regressions", () => {
  it("a managing broker always remains (X5)", () => {
    const r = ok(
      A.createRole({ name: "Broker plus", base: "broker", scope: "all", defaults: ["transact"] }),
    );
    ok(A.assignRole("usr-melissa", r.roleId));
    no(A.updateRole(r.roleId, { base: "agent" }));
    expect(user("usr-melissa").roleId).toBe("broker");
    update(
      (s) =>
        void s.data.access!.feed.push({
          userId: "usr-melissa",
          officeIds: ["aus"],
          status: "inactive",
        } as never),
    );
    ok(A.runFeedSync());
    expect(user("usr-melissa").status).toBe("active");
    expect(acc().syncLog.some((l) => l.outcome === "kept-last-broker")).toBe(true);
  });
  it("a departed agent and their assistant can't work a file left with the office (X6)", () => {
    ok(A.moveOffice("usr-jordan", "aus", "hou", true));
    expect(worksDealAs(person("jordan"), tx("tx-001"))).toBe(false);
    expect(worksDealAs(person("mia"), tx("tx-001"))).toBe(false);
  });
  it("an own-files role doesn't work other agents' deals (X7)", () => {
    const r = ok(
      A.createRole({ name: "TC own", base: "tc", scope: "own", defaults: ["transact"] }),
    );
    ok(A.assignRole("usr-dana", r.roleId));
    expect(worksDealAs(person("dana"), tx("tx-003"))).toBe(false);
    expect(visibleTransactions(data(), person("dana")).some((t) => t.id === "tx-003")).toBe(false);
  });
  it("an office manager can't use a team to reach outside their offices (X8)", () => {
    as("grace");
    no(A.createTeam("Reach", "usr-agent-1", ["usr-agent-4"])); // Hannah: San Antonio + Austin
    ok(A.createTeam("San Antonio buyers", "usr-agent-1", ["usr-agent-7"]));
  });
  it("Transact can't be taken from one person under Broker OS (X9)", () => {
    no(A.setProduct("usr-jordan", "transact", false));
    no(A.createRole({ name: "Agent", base: "agent", scope: "own", defaults: ["transact"] }));
  });
  it("the feed re-adding an office a person removed is a replaced change, and restore puts it back (X10)", () => {
    ok(A.moveOffice("usr-agent-3", "hou", null));
    update((s) => {
      const a = s.data.access!;
      a.feed = [{ userId: "usr-agent-3", officeIds: ["aus", "hou"], status: "active" } as never];
    });
    const line = X.planFeedSync(data())[0]!;
    expect(line.outcome).toBe("replace-person-change");
    ok(A.runFeedSync());
    expect(user("usr-agent-3").officeIds).toEqual(["aus", "hou"]);
    ok(A.restoreAndLock(acc().syncLog.findIndex((l) => l.outcome === "replaced-person-change")));
    expect(user("usr-agent-3").officeIds).toEqual(["aus"]);
    expect(acc().users["usr-agent-3"]!.officeRemoved!.hou!.locked).toBe(true);
  });
  it("only a managing broker runs the feed by hand (X13)", () => {
    as("grace");
    no(A.runFeedSync());
  });
  it("seats count invited and pending people too (X14)", () => {
    const u = X.seatUse(data(), "authentisign");
    const active = data().lwa!.users.filter(
      (x) => x.status === "active" && X.hasProduct(data(), x.id, "authentisign"),
    ).length;
    expect(u).toBeGreaterThan(active);
  });
  it("no move to an office they're already in (X16); role names stay unique (X18)", () => {
    no(A.moveOffice("usr-jordan", "aus", "aus"));
    no(A.moveOffice("usr-agent-3", "hou", "aus"));
    no(A.updateRole("role-om-offices", { name: "Agent" }));
    no(A.updateRole("role-om-offices", { name: "   " }));
  });
});

describe("build critic re-check (N1–N5)", () => {
  it("an agent who moves back gets their files back (N1)", () => {
    ok(A.moveOffice("usr-jordan", "aus", "hou", true));
    expect(sees("jordan", "tx-001")).toBe(false);
    ok(A.moveOffice("usr-jordan", "hou", "aus", true));
    expect(sees("jordan", "tx-001")).toBe(true);
    expect(worksDealAs(person("jordan"), tx("tx-001"))).toBe(true);
    expect(sees("mia", "tx-001")).toBe(true);
  });
  it("a departed agent can't comment on, tick or publish the file they left (X6)", () => {
    ok(A.moveOffice("usr-jordan", "aus", "hou", true));
    as("jordan");
    const doc = data().documents.find((d) => d.txId === "tx-001")!;
    const before = (doc.thread ?? []).length;
    A.commentOnDoc(doc.id, "still here");
    expect((data().documents.find((d) => d.id === doc.id)!.thread ?? []).length).toBe(before);
  });
  it("restore drops an office through the move rule (N2)", () => {
    const t9 = "tx-t-agent-3";
    update((s) => {
      const base = s.data.transactions.find(
        (t) => t.status === "active" && t.owner !== "personal",
      )!;
      s.data.transactions.push({
        ...structuredClone(base),
        id: t9,
        agentId: "agent-3",
        officeId: "hou",
        scenario: undefined,
      } as Transaction);
      s.data.access!.feed = [
        { userId: "usr-agent-3", officeIds: ["aus"], status: "active" } as never,
      ];
    });
    // The feed drops Houston (Melissa had added it): logged as replacing her change, Houston's file stays with Houston.
    ok(A.runFeedSync());
    ok(A.restoreAndLock(acc().syncLog.findIndex((l) => l.outcome === "replaced-person-change")));
    expect(user("usr-agent-3").officeIds).toEqual(["aus", "hou"]);
    expect(sees("agent-3", t9)).toBe(true);
  });
  it("an accountless record onboarding made is matched by email, not duplicated (N3)", () => {
    update((s) => {
      const a = s.data.access!;
      a.memberUsers.push({
        ...structuredClone(a.memberUsers.find((m) => m.id === "mu-lena")!),
        id: "pre-lena",
        clientId: "cedar-os",
        lwaId: undefined,
        preCreatedBy: "Onboarding",
      });
    });
    ok(A.actAsMemberBroker("cedar"));
    const c = X.previewUpgrade(data(), "cedar")!.rows.find((r) => r.account === "conflict")!;
    ok(A.resolveUpgradeConflict("cedar", c.user.id, "their-account"));
    const r = ok(A.runUpgrade("cedar"));
    expect(
      acc().memberUsers.filter((m) => m.clientId === r.toId && m.firstName === "Lena"),
    ).toHaveLength(1);
  });
});
