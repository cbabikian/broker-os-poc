/**
 * Phase 7 (lab run 7, tell the story): production counted once, required details, start-the-file deadline, policies,
 * quick links, cap on by default (D23), the three guided walks (end to end, Back to a real snapshot, Reset to the
 * seed, stuck detection), the corporate page's claims, setup derived from data, and the "Funding" word check.
 * Plan critic P1-P18.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { CLAIMS, AUDIENCE, LINE, SUBLINE } from "../src/domain/claims";
import { canSubmit, computeRequirements } from "../src/domain/requirements";
import { REFERRAL_CLOSING, REFERRAL_DEAL, WALK_PAY_A, WALK_PAY_B } from "../src/domain/seed.7";
import { brokerSetup, agentSetup, productionFor, startFlags } from "../src/domain/story";
import { getState, resetDemo, update } from "../src/domain/store";
import * as W from "../src/domain/walks";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
beforeEach(() => { resetDemo(); update((s) => void delete s.session.walk); });

describe("D23: cap tracking on by default", () => {
  it("is on in a fresh seed, and only the broker can switch it off", () => {
    expect(data().settings.capTracking).toBe(true);
    as("jordan"); A.setCapTracking(false);
    expect(data().settings.capTracking).toBe(true);
    as("melissa"); A.setCapTracking(false);
    expect(data().settings.capTracking).toBe(false);
  });
});

describe("Pay: a referral counts once (VRS p51-p63)", () => {
  it("the referral deal carries the sale's price and still adds no volume to anyone", () => {
    expect(tx(REFERRAL_DEAL).price).toBe(tx(REFERRAL_CLOSING).price);
    const withRef = productionFor(data());
    update((s) => void (s.data.transactions = s.data.transactions.filter((t) => t.id !== REFERRAL_DEAL)));
    const without = productionFor(data());
    for (const r of without) expect(withRef.find((x) => x.agent.id === r.agent.id)!.volume).toBe(r.volume);
    expect(withRef.find((r) => r.agent.id === "jordan")!.referralFees).toBe(3000);
  });
  it("the closing agent gets the sale volume exactly once", () => {
    const avery = productionFor(data()).find((r) => r.agent.id === "agent-3")!;
    update((s) => void (s.data.transactions = s.data.transactions.filter((t) => t.id !== REFERRAL_CLOSING)));
    const after = productionFor(data()).find((r) => r.agent.id === "agent-3");
    expect(avery.volume - (after?.volume ?? 0)).toBe(500_000);
  });
});

describe("Rules: required details before submit (VRS p87)", () => {
  it("a clean file with no property is refused in the domain, and goes in once the agent sets it", () => {
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_PAY_A)!.address = ""));
    const gate = canSubmit(tx(WALK_PAY_A), computeRequirements(tx(WALK_PAY_A), data(), true), data(), true);
    expect(gate.ok).toBe(false);
    expect(gate.reason).toContain("property address");
    as("farah"); A.submitForReview(WALK_PAY_A);
    expect(tx(WALK_PAY_A).lane).toBe("submission_required");
    as("jordan");
    expect(A.setTxAddress(WALK_PAY_A, "1 Somewhere").ok).toBe(false); // not his file
    as("farah");
    expect(A.setTxAddress(WALK_PAY_A, "715 Elm Creek Dr").ok).toBe(true);
    A.submitForReview(WALK_PAY_A);
    expect(tx(WALK_PAY_A).lane).toBe("pending_review");
  });
  it("only agents start their own files; a land listing drops house-only items", () => {
    as("melissa");
    expect(A.createTransaction({ side: "seller", address: "" }).ok).toBe(false);
    as("jordan");
    const house = A.createTransaction({ id: "t-house", side: "seller", address: "1 House St" });
    const land = A.createTransaction({ id: "t-land", side: "seller", address: "", conditions: { land: true } });
    expect(house.ok && land.ok).toBe(true);
    const ids = (id: string) => new Set(computeRequirements(tx(id), data(), true).map((r) => r.rule.id));
    const dropped = [...ids("t-house")].filter((x) => !ids("t-land").has(x));
    expect(dropped.length).toBeGreaterThan(0);
  });
});

describe("Rules: start the file within 48 h (D23; VRS p85: listings and purchases)", () => {
  const at = (h: number) => new Date(new Date(data().now).getTime() - h * 3_600_000).toISOString();
  it("flags at 49 h and not at 47 h, for both triggers", () => {
    update((s) => {
      s.data.mlsListings.push(
        { mlsId: "T-L47", address: "47 L", agentId: "jordan", listedAt: at(47), kind: "listing" },
        { mlsId: "T-L49", address: "49 L", agentId: "jordan", listedAt: at(49), kind: "listing" },
        { mlsId: "T-P47", address: "47 P", agentId: "jordan", listedAt: at(300), kind: "purchase", underContractAt: at(47) },
        { mlsId: "T-P49", address: "49 P", agentId: "jordan", listedAt: at(300), kind: "purchase", underContractAt: at(49) },
      );
    });
    const ids = startFlags(data()).map((f) => f.listing.mlsId);
    expect(ids).toContain("T-L49"); expect(ids).toContain("T-P49");
    expect(ids).not.toContain("T-L47"); expect(ids).not.toContain("T-P47");
  });
  it("follows the brokerage's setting, which only the broker changes", () => {
    as("priya"); expect(A.setPolicy({ startDeadlineHours: 200 }).ok).toBe(false);
    as("melissa"); expect(A.setPolicy({ startDeadlineHours: 200 }).ok).toBe(true);
    expect(startFlags(data()).some((f) => f.listing.mlsId === "ML8120477")).toBe(false); // 96 h < 200 h
  });
  it("only the listing's agent starts the file from the flag, and the flag clears", () => {
    as("melissa"); expect(A.startFileFromMls("ML8120477").ok).toBe(false);
    as("jordan"); expect(A.startFileFromMls("ML8120477").ok).toBe(false);
    as("agent-3"); const r = A.startFileFromMls("ML8120477");
    expect(r.ok).toBe(true);
    expect(startFlags(data()).some((f) => f.listing.mlsId === "ML8120477")).toBe(false);
    expect(tx("tx-ml8120477").address).toBe("418 Bluebonnet Ln");
  });
});

describe("Build critic fixes (X1, X4, X5, X12)", () => {
  it("X1: a non-exemptible item can't be exempted by request and decision", () => {
    // Run 9 (C): by step id, and before the file is submitted (the walk now ends with the file approved and locked,
    // where every exemption request is refused for a different reason).
    W.replayTo("rules", W.stepIndex("rules", "none"));
    expect(tx("tx-w7-land").locked).toBeFalsy();
    as("jordan"); A.requestExemption("tx-w7-land", "tx-045", "x");
    expect(tx("tx-w7-land").exemptions.some((e) => e.ruleId === "tx-045")).toBe(false);
    update((s) => void s.data.transactions.find((t) => t.id === "tx-w7-land")!.exemptions.push({ ruleId: "tx-045", state: "requested", reason: "x", requestedBy: "jordan" }));
    as("priya"); A.decideExemption("tx-w7-land", "tx-045", true);
    expect(tx("tx-w7-land").exemptions.find((e) => e.ruleId === "tx-045")!.state).toBe("requested");
  });
  it("X4: a revoked invitation doesn't count as inviting people", () => {
    A.startDayOne("melissa");
    const r = A.createUser({ firstName: "Tess", lastName: "Ng", email: "tess.ng@inbox.example", roleId: "agent", officeIds: ["aus"], sendInvite: true });
    expect(r.ok).toBe(true);
    if (r.ok) A.revokeInvitation(r.userId);
    expect(brokerSetup(data()).find((s) => s.id === "invite")!.state).toBe("todo");
  });
  it("X5: the payout target is what payouts follow", () => {
    as("melissa"); A.setPayoutTarget("quickbooks");
    expect(data().settings.backOffice).toBe(false);
    A.setPayoutTarget("backoffice");
    expect(data().settings.backOffice).toBe(true);
  });
  it("X12: a TC who can submit the file can set its property; another agent can't", () => {
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_PAY_A)!.address = ""));
    as("jordan"); expect(A.setTxAddress(WALK_PAY_A, "x").ok).toBe(false);
    as("dana"); expect(A.setTxAddress(WALK_PAY_A, "715 Elm Creek Dr").ok).toBe(true);
  });
});

describe("Integrations and notices: refused in the domain for the wrong persona (P8)", () => {
  it("quick links: broker only", () => {
    const n = data().settings.quickLinks!.length;
    as("jordan"); expect(A.addQuickLink({ label: "X", url: "https://x.example", audience: "all" }).ok).toBe(false);
    as("marcus"); expect(A.removeQuickLink("ql-1").ok).toBe(false);
    expect(data().settings.quickLinks!.length).toBe(n);
    as("melissa"); expect(A.addQuickLink({ label: "X", url: "https://x.example", audience: "all" }).ok).toBe(true);
    A.moveQuickLink("ql-2", -1);
    expect(data().settings.quickLinks![0]!.id).toBe("ql-2");
  });
  it("an agent can't send a notice; payout target and policies are the broker's", () => {
    const n = data().notices.length;
    as("jordan"); A.sendNotice({ title: "x", body: "x", audience: { officeIds: "all", roles: "all" }, requireAck: false });
    expect(data().notices.length).toBe(n);
    expect(A.setPayoutTarget("quickbooks").ok).toBe(false);
    expect(A.setPolicy({ retentionYears: 7 }).ok).toBe(false);
  });
  it("offboarding can hand files to the managing broker, and records the retention", () => {
    as("jordan"); expect(A.startOffboarding({ personId: "agent-15", reason: "x", lastDay: data().now, reassignTo: "melissa" })).toBe("");
    as("melissa"); const id = A.startOffboarding({ personId: "agent-15", reason: "x", lastDay: data().now, reassignTo: "melissa" });
    expect(id).not.toBe(""); A.runOffboarding(id);
    const o = data().offboardings.find((x) => x.id === id)!;
    expect(o.retainedUntil!.slice(0, 4)).toBe(String(Number(data().now.slice(0, 4)) + 5));
    expect(data().transactions.filter((t) => t.agentId === "agent-15" && t.status === "active" && A.movableDeal(t.lane))).toHaveLength(0);
  });
});

const ROUTES = new Set([...readFileSync("src/routeTree.gen.ts", "utf8").matchAll(/fullPath: '([^']*)'/g)].map((m) => m[1]));
describe("Guided walks", () => {
  for (const w of W.WALKS) {
    it(`${w.id}: ≤ 10 steps, every page exists, completes end to end with each action done`, () => {
      expect(w.steps.length).toBeLessThanOrEqual(10);
      W.startWalk(w.id);
      for (let n = 1; n <= w.steps.length; n++) {
        const c = W.current()!;
        expect(c.n).toBe(n);
        expect(ROUTES.has(c.step.nav(data()).to)).toBe(true);
        // Run 9 (C): a walk with a setup gives the demo back when it finishes, so its last action is checked before Next.
        const lastWithSetup = n === w.steps.length && Boolean(w.setup) && Boolean(c.step.act);
        if (lastWithSetup) { expect(c.step.act!.done(data())).toBe(false); c.step.act!.run(); expect(c.step.act!.done(data())).toBe(true); }
        const r = W.next();
        if (c.step.act && !lastWithSetup) expect(c.step.act.done(data())).toBe(true);
        expect(r).toBe(n === w.steps.length ? "finished" : "next");
      }
      expect(getState().session.walk).toBeUndefined();
    });
  }
  it("Pay: the second split is cut to the remainder; agent and broker told; agent at 100%", () => {
    W.replayTo("pay", 8);
    const led = data().capLedger!.filter((e) => e.agentId === "farah");
    const a = led.find((e) => e.txId === WALK_PAY_A)!, b = led.find((e) => e.txId === WALK_PAY_B)!;
    expect(a.brokerageShare).toBe(450); expect(a.cutToRemainder).toBe(false);
    expect(b.plannedShare).toBe(600); expect(b.brokerageShare).toBe(150); expect(b.remainingAfter).toBe(0);
    for (const who of ["farah", "melissa"]) expect(data().tasks.some((t) => t.assigneeId === who && t.txId === WALK_PAY_B && /cap/i.test(t.title))).toBe(true);
  });
  it("Back restores the snapshot taken when the previous step opened, even after a manual change on the page", () => {
    W.startWalk("pay"); W.next(); W.next(); // step 3 open
    const snap2 = structuredClone(W.snapshotAt(2)!);
    as("farah"); A.requestFunding(WALK_PAY_A); // off-script
    W.back();
    expect(getState().session.walk).toEqual({ id: "pay", step: 2 });
    expect(getState().data).toEqual(snap2.data);
    expect(getState().session.actorId).toBe("farah");
    expect(tx(WALK_PAY_A).lane).toBe("submission_required");
  });
  it("Reset goes back to the walk's seed at step 1 (compared with the state captured when the walk first opened)", () => {
    // Run 9 (C): every walk, the two short ones included; stop one short of the end so the walk is still open.
    for (const { id, steps } of W.WALKS) {
      W.startWalk(id);
      const first = structuredClone(getState());
      for (let i = 0; i < Math.min(6, steps.length - 1); i++) W.next();
      expect(getState().data).not.toEqual(first.data);
      W.resetWalk();
      expect(getState().data).toEqual(first.data);
      expect(getState().session.walk).toEqual({ id, step: 1 });
    }
  });
  it("re-check N1: exiting the People walk gives the demo back (not left as a day-one brokerage)", () => {
    W.startWalk("people"); W.next(); W.exitWalk();
    expect(data().setup).toBeUndefined();
    expect(data().people.some((p) => p.capPlan)).toBe(true);
  });
  it("Pay step 5: posting the second payout first is caught (the walk stops instead of telling the wrong numbers)", () => {
    W.replayTo("pay", 5);
    as(W.who(data(), "stage.funding", "sat")); A.postCDA(WALK_PAY_B); // off-script order
    expect(W.next()).toBe("stuck");
  });
  it("the People walk starts as a day-one brokerage, so its first step shows the invite step not yet done", () => {
    W.startWalk("people");
    expect(data().setup?.dayOne).toBe(true);
    expect(brokerSetup(data()).find((s) => s.id === "invite")!.state).toBe("todo");
    W.next(); // run 8: step 1 is the checklist on Home, step 2 sends the invitation
    expect(brokerSetup(data()).find((s) => s.id === "invite")!.state).toBe("todo");
    W.next();
    expect(brokerSetup(data()).find((s) => s.id === "invite")!.state).toBe("done");
  });
  it("a step that can't run says so and Restore this step puts it back (no dead end)", () => {
    W.startWalk("pay"); W.next(); // step 2: submit both
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_PAY_A)!.address = "")); // off-script
    expect(W.next()).toBe("stuck");
    W.restoreStep();
    expect(W.next()).toBe("next");
  });
});

describe("Corporate page claims (D22, one-pager trace rules)", () => {
  const steps = (id: string) => W.WALKS.find((w) => w.id === id)!.steps.length;
  // Run 8: the claims moved to stable step ids and gained "available today"; the pointer test is in domain8.test.ts.
  it("every pillar still has claims", () => {
    void steps;
    for (const p of ["pay", "rules", "people"]) expect(CLAIMS.some((c) => c.section === p)).toBe(true);
  });
  it("no customer names or customer numbers in the page, walks or setup", () => {
    const text = [LINE, SUBLINE, AUDIENCE, ...CLAIMS.map((c) => c.text), ...W.WALKS.flatMap((w) => w.steps.flatMap((s) => [s.title, s.notice]))].join("\n");
    for (const n of ["VRS", "Village", "Windermere", "John L. Scott", "Howard Hanna", "Kelli", "Lawler", "Piesco", "Mike Glenn", "IDFPR", "600 agents", "156"]) expect(text).not.toContain(n);
    expect(readFileSync("src/routes/broker-os.tsx", "utf8")).not.toMatch(/Windermere|VRS|Village Realty/);
  });
});

describe("Setup on Home: done is read from the data (design choice)", () => {
  it("a day-one broker's invite step turns done only when an invitation exists", () => {
    A.startDayOne("melissa");
    const step = (id: string) => brokerSetup(data()).find((s) => s.id === id)!;
    expect(step("invite").state).toBe("todo");
    expect(step("payouts").state).toBe("todo");
    expect(step("quickbooks").state).toBe("not-built");
    const r = A.createUser({ firstName: "Tess", lastName: "Ng", email: "tess.ng@inbox.example", roleId: "agent", officeIds: ["aus"], sendInvite: true });
    expect(r.ok).toBe(true);
    expect(step("invite").state).toBe("done");
    A.setPayoutTarget("backoffice");
    expect(step("payouts").state).toBe("done");
    expect(brokerSetup(data()).some((s) => s.state === "not-built" && s.status !== "Not built")).toBe(false);
  });
  it("an agent's first-transaction step follows their files", () => {
    update((s) => void (s.data.transactions = s.data.transactions.filter((t) => t.agentId !== "farah")));
    expect(agentSetup(data(), "farah").find((s) => s.id === "first")!.state).toBe("todo");
    as("farah"); A.createTransaction({ side: "buyer", address: "2 Test Rd" });
    expect(agentSetup(data(), "farah").find((s) => s.id === "first")!.state).toBe("done");
  });
});

describe('Word check: "Funding" appears nowhere in the product UI (frozen phases v1-v3 and the evidence trace excluded)', () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
  walk("src");
  const product = files.filter((f) => !/^src\/(v[123]|routes\/v[123]|trace)\//.test(f.replace(/\\/g, "/")) && !f.includes("routeTree.gen") && !f.endsWith("routes/funding.tsx"));
  const OK = /^(funding|fundingType|stage\.funding|funding\.request|funding_request|funding-cda|\/funding|@\/features\/funding\/\w+|\.\/funding\/\w+)$/;
  it("no visible string or JSX text says funding", () => {
    const bad: string[] = [];
    for (const f of product) {
      const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
      for (const m of src.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
        const text = m[2]!.replace(/\$\{[^}]*\}/g, " "); // template expressions are code, not text
        if (/[=?]\.|=>|\(\)|&&/.test(text)) continue; // a match that spans code between two quotes
        if (/fund(ing|ed)/i.test(text) && !OK.test(text)) bad.push(`${f}: ${text}`);
      }
      for (const m of src.matchAll(/>([^<>{}]*fund(?:ing|ed)[^<>{}]*)</gi)) if (!/[=();?"]/.test(m[1]!)) bad.push(`${f}: ${m[1]!.trim()}`);
    }
    expect(bad).toEqual([]);
  });
});
