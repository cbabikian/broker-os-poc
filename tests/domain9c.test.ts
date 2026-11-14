/**
 * Run 9 (C): the Rules walk ends on a land file approved the first time it is submitted (and the same approval is
 * refused when a required, non-exemptible item is missing); the 48-hour deadline and the notices / departure steps are
 * two short walks; the People walk enters the new agent once; one closed status vocabulary on the corporate page with
 * a legend; the status table has one row per pillar claim plus the rest of the chain, with the "available today" values
 * from the 2026-11-14 code read.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import {
  CLAIMS, LEGEND, NOT_CHECKED, NOT_TODAY, PROTO_LABEL, SIMULATED_STEPS, STAND_IN, STATE_LABEL, STATES, STATUS, STATUS_GROUPS, STATUS_PROTO_NOTE,
  STATUS_SOURCE, SUBLINE_STATUS, claimKind, isSimulated, statusAbove, stepKey,
} from "../src/domain/claims";
import { templateFor } from "../src/domain/onboarding";
import { canIn } from "../src/domain/permissions";
import { allRules, canSubmit, computeRequirements } from "../src/domain/requirements";
import { startFlags } from "../src/domain/story";
import { getState, resetDemo, update } from "../src/domain/store";
import * as W from "../src/domain/walks";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const person = (id: string) => data().people.find((p) => p.id === id)!;
const walk = (id: W.WalkId) => W.walkById(id)!;
const ids = (id: W.WalkId) => walk(id).steps.map((s) => s.id);
const step = (id: W.WalkId, s: string) => walk(id).steps.find((x) => x.id === s)!;
const said = (t: { history: { text: string }[] }, re: RegExp) => t.history.filter((h) => re.test(h.text)).length;
const LAND = "tx-w7-land";
const NOAH = "noah.walsh@inbox.example";
beforeEach(() => { resetDemo(); update((s) => void delete s.session.walk); });

describe("The walk list (run 9 C)", () => {
  it("one deal, Rules, Pay, People, then the two short walks, with these step ids in this order", () => {
    expect(W.WALKS.map((w) => w.id)).toEqual(["ledger", "rules", "pay", "people", "deadline", "leaving"]);
    expect(ids("ledger")).toEqual(["cap", "file", "review", "request", "payout", "entry", "correct", "capfix", "agent", "close"]);
    expect(ids("rules")).toEqual(["policies", "start", "land", "property", "exempt", "none", "approved"]);
    expect(ids("pay")).toEqual(["cap", "submit", "approve", "request", "first", "second", "broker", "agent"]);
    expect(ids("people")).toEqual(["home", "invite", "claim", "checklist", "second", "pipeline"]);
    expect(ids("deadline")).toEqual(["flags", "startflag"]);
    expect(ids("leaving")).toEqual(["notice", "ack", "readers", "leave", "kept"]);
    for (const w of W.WALKS) {
      expect(w.steps.length, w.id).toBeLessThanOrEqual(10);
      expect(new Set(w.steps.map((s) => s.id)).size, w.id).toBe(w.steps.length);
      for (const s of w.steps) expect(W.stepIndex(w.id, s.id), `${w.id}:${s.id}`).toBe(w.steps.indexOf(s) + 1);
    }
  });
  it("the short walks are marked short, carry no headline measure and end on one plain sentence", () => {
    expect(W.WALKS.filter((w) => w.short).map((w) => w.id)).toEqual(["deadline", "leaving"]);
    for (const id of ["deadline", "leaving"] as const) {
      const w = walk(id), last = w.steps.at(-1)!.notice;
      expect(w.measure, id).toBeUndefined();
      expect(last, id).not.toMatch(/Target|measure|agents per operations staff member/);
    }
    // One line: a single sentence about the retention period.
    expect(step("leaving", "kept").notice.split(". ").length).toBe(1);
    expect(walk("deadline").title).toBe("Files not started in 48 hours");
    expect(walk("leaving").title).toBe("Notices, and when someone leaves");
    // /scenarios lists every walk from the same array, so the short walks are reachable there.
    expect(readFileSync("src/features/story/WalksSection.tsx", "utf8")).toMatch(/WALKS\.map\(\(w\) =>/);
  });
  it("the one-deal walk opens with the line, one sentence on the cap and the deal, and has no extra step", () => {
    const first = step("ledger", "cap").notice;
    expect(first).toContain("Run the brokerage, not the spreadsheets.");
    expect(first).toContain("$600 left on her cap");
    expect(first).toContain("1208 Larkspur Trail");
    expect(first).not.toMatch(/prorated|\$10,000|\$2,500|October/);
    // The Pay walk still explains the proration.
    expect(step("pay", "cap").notice).toMatch(/prorated to \$2,500/);
    expect(walk("ledger").steps.length).toBe(10);
  });
  it("the invitation step says what products means", () => {
    expect(step("people", "invite").title).toBe("One invitation carries role, office and products");
    expect(step("people", "invite").notice).toMatch(/products \(the Lone Wolf apps he gets/);
  });
});

describe("Every walk: Back, Reset, any order, nothing leaks (run 9 C: the short walks included)", () => {
  it("Back from every step restores the snapshot taken when the previous step opened", () => {
    for (const w of W.WALKS) {
      W.startWalk(w.id);
      let opened = structuredClone(getState());
      for (let n = 2; n <= w.steps.length; n++) {
        // Run 9 (build critic X9b): an independent copy of the state taken when the previous step OPENED, not the
        // engine's own snapshot (which is the very object Back restores).
        const prev = opened;
        expect(W.next(), `${w.id} ${n}`).toBe("next");
        W.back();
        expect(getState().session.walk, `${w.id} ${n}`).toEqual({ id: w.id, step: n - 1 });
        expect(getState().data, `${w.id} ${n}`).toEqual(prev.data);
        expect(getState().session, `${w.id} ${n}`).toEqual(prev.session);
        expect(W.next(), `${w.id} ${n} again`).toBe("next");
        // Step n as it opened this second time (ids made by the step's action differ between runs).
        opened = structuredClone(getState());
        // The copy is independent: changing the store does not change it.
        expect(opened.data).not.toBe(getState().data);
      }
      W.exitWalk();
    }
  });
  it("Reset from the last step goes back to the walk's seed at step 1", () => {
    for (const w of W.WALKS) {
      W.startWalk(w.id);
      // The state when step 1 opened (the walk's seed plus step 1's persona signed in), as in the run 7 Reset test.
      const seed = structuredClone(getState().data);
      for (let n = 1; n < w.steps.length; n++) W.next();
      const act = w.steps.at(-1)!.act;
      if (act) act.run();
      expect(getState().data, w.id).not.toEqual(seed);
      W.resetWalk();
      expect(getState().data, w.id).toEqual(seed);
      expect(getState().session.walk, w.id).toEqual({ id: w.id, step: 1 });
    }
  });
  it("no state leaks between walks: each walk's seed is the same whichever walk ran before it, finished or abandoned", () => {
    const fresh: Record<string, unknown> = {};
    for (const w of W.WALKS) { resetDemo(); W.startWalk(w.id); fresh[w.id] = structuredClone(getState().data); W.exitWalk(); }
    const all = W.WALKS.map((w) => w.id);
    for (const order of [all, [...all].reverse(), ["leaving", "rules", "deadline", "people", "pay", "ledger", "rules", "leaving"] as W.WalkId[]]) {
      order.forEach((id, i) => {
        W.startWalk(id);
        expect(getState().data, `${id} after ${order[i - 1] ?? "nothing"}`).toEqual(fresh[id]);
        const w = walk(id);
        // Alternate: finish one walk, abandon the next half way (no Exit), so both ways of leaving are covered.
        const upTo = i % 2 === 0 ? w.steps.length : Math.ceil(w.steps.length / 2);
        for (let n = 1; n <= upTo; n++) expect(W.next(), `${id} ${n}`).toBe(n === w.steps.length ? "finished" : "next");
      });
    }
  });
  it("a walk that changes the seed gives the demo back on Exit and on Finish", () => {
    // Who is signed in (the persona in view) lives in the data and stays as the walk left it; everything else is the demo seed.
    const sans = (d: ReturnType<typeof data>) => { const c = structuredClone(d); if (c.lwa) delete (c.lwa as { session?: unknown }).session; return c; };
    const plain = sans(data());
    for (const id of ["rules", "people"] as const) {
      W.startWalk(id); W.next(); W.next(); W.exitWalk();
      expect(sans(data()), `${id} exit`).toEqual(plain);
      W.replayTo(id, walk(id).steps.length); expect(W.next()).toBe("finished");
      expect(sans(data()), `${id} finish`).toEqual(plain);
    }
    expect(data().settings.aiOnUpload ?? true).toBe(true);
  });
});

describe("Rules walk: it reaches its measure, a file approved the first time it is submitted", () => {
  const toFinal = () => W.replayTo("rules", W.stepIndex("rules", "approved"));
  const reviewer = () => W.who(data(), "doc.review", tx(LAND).officeId);
  const broker = () => W.who(data(), "review.final", tx(LAND).officeId);

  it("the 48-hour steps are gone from this walk; it is one file from start to approval", () => {
    expect(ids("rules")).not.toContain("flags");
    expect(ids("rules")).not.toContain("startflag");
    const text = walk("rules").steps.slice(1).map((s) => `${s.title} ${s.notice}`).join(" ");
    expect(text).not.toMatch(/48 hours|listing feed|Avery/);
    expect(walk("rules").measure).toBe("files approved the first time they are submitted");
  });
  it("before the last step the file is ready and not submitted; everything on it was done by its agent through the app's actions", () => {
    toFinal();
    const t = tx(LAND);
    expect(t.lane).toBe("submission_required");
    expect(t.submittedAt).toBeUndefined();
    expect(t.phase).toBe("pre_closing");
    expect(canSubmit(t, computeRequirements(t, data(), true), data(), true)).toEqual({ ok: true, reason: "" });
    const docs = data().documents.filter((d) => d.txId === LAND);
    expect(docs.length).toBeGreaterThan(3);
    for (const d of docs) { expect(d.uploadedBy, d.name).toBe("jordan"); expect(d.review, d.name).toBe("on_file"); }
    // One history line per upload and per move: the file's own record of how it got here.
    expect(said(t, /^Uploaded /)).toBe(docs.length);
    expect(said(t, /^Moved to /)).toBe(2);
    expect(t.history.every((h) => h.by === "jordan")).toBe(true);
    // The exemption is only requested so far, on the one item the rule allows.
    expect(t.exemptions.map((e) => [e.ruleId, e.state])).toEqual([["tx-056", "requested"]]);
    // AI pre-review of uploads is off in this walk (said in the step), so no document carries a simulated finding.
    expect(data().settings.aiOnUpload).toBe(false);
    expect(docs.every((d) => !d.aiPre)).toBe(true);
    expect(step("rules", "none").notice).toMatch(/\(AI pre-review is off in this walk\)/);
  });
  it("the last step: the agent submits and staff approve, first time, nothing sent back, each by someone allowed to", () => {
    toFinal();
    const s = W.current()!.step;
    expect(s.id).toBe("approved");
    expect(s.act!.done(data())).toBe(false);
    expect(W.approvedFirstTime(data(), LAND)).toBe(false);
    s.act!.run();
    expect(s.act!.done(data())).toBe(true);
    const t = tx(LAND);
    expect(t.lane).toBe("approved");
    expect(said(t, /^Submitted for review/)).toBe(1);
    expect(said(t, /^Returned to agent/)).toBe(0);
    expect(said(t, /^Rejected /)).toBe(0);
    expect(said(t, /^Exemption granted/)).toBe(1);
    expect(said(t, /^Approval complete/)).toBe(1);
    const submit = t.history.find((h) => /^Submitted for review/.test(h.text))!;
    expect(submit.by).toBe("jordan");
    // Every document was approved by someone with the review right in that office who is not the agent.
    for (const d of data().documents.filter((x) => x.txId === LAND)) {
      expect(d.review, d.name).toBe("approved");
      expect(d.reviewedBy, d.name).not.toBe("jordan");
      expect(canIn(person(d.reviewedBy!), "doc.review", t.officeId), d.name).toBe(true);
    }
    const ex = t.exemptions.find((e) => e.ruleId === "tx-056")!;
    expect(ex.state).toBe("granted");
    expect(canIn(person(ex.decidedBy!), "exemption.decide", t.officeId)).toBe(true);
    const approval = t.stages.find((x) => x.id === "approval")!;
    expect(approval.done).toBe(true);
    expect(canIn(person(approval.by!), "review.final", t.officeId)).toBe(true);
    // Nothing required is left open at this point of the deal.
    expect(A.approvalBlockers(LAND)).toEqual([]);
  });
  it("the step's note states the measure as what this would measure, with no number", () => {
    const n = step("rules", "approved").notice;
    expect(n).toContain("This is what the measure would count.");
    expect(n).toContain("files approved the first time they are submitted");
    expect(n).toContain("not measured in a prototype");
    expect(n).not.toMatch(/\d/);
  });
  it("REFUSED: the same submit and the same approval do not go through when a required, non-exemptible item is missing", () => {
    const rule = allRules(data()).find((r) => r.id === "tx-045")!;
    expect(rule.level).toBe("required");
    expect(rule.exemptible).toBeFalsy();
    const drop = () => update((s) => void (s.data.documents = s.data.documents.filter((d) => !(d.txId === LAND && d.ruleId === "tx-045"))));

    // 1. Missing before submit: the agent's submit is refused, and the item can't be exempted instead.
    toFinal(); drop();
    as("jordan"); A.submitForReview(LAND);
    expect(tx(LAND).lane).toBe("submission_required");
    A.requestExemption(LAND, "tx-045", "Please exempt");
    expect(tx(LAND).exemptions.some((e) => e.ruleId === "tx-045")).toBe(false);
    // The walk's own last action is the same code path, and it leaves the file unapproved.
    step("rules", "approved").act!.run();
    expect(tx(LAND).stages.find((x) => x.id === "approval")!.done).toBe(false);
    expect(W.approvedFirstTime(data(), LAND)).toBe(false);
    expect(W.next()).toBe("stuck");

    // 2. Missing at review (the file was submitted complete, then the item is gone): every approval action is refused.
    toFinal();
    as("jordan"); A.submitForReview(LAND);
    expect(tx(LAND).lane).toBe("pending_review");
    drop();
    as(reviewer());
    A.decideExemption(LAND, "tx-056", true);
    A.bulkApproveDocs(data().documents.filter((d) => d.txId === LAND).map((d) => d.id));
    expect(A.approvalBlockers(LAND).map((b) => [b.rule.id, b.status])).toEqual([["tx-045", "required_now"]]);
    A.sendToBroker(LAND);
    expect(tx(LAND).reviewStep).toBe("preliminary");
    as(broker()); A.completeStage(LAND, "approval");
    expect(tx(LAND).lane).toBe("pending_review");
    expect(tx(LAND).stages.find((x) => x.id === "approval")!.done).toBe(false);
    // And a reviewer can't decide an exemption onto it either.
    update((s) => void s.data.transactions.find((t) => t.id === LAND)!.exemptions.push({ ruleId: "tx-045", state: "requested", reason: "x", requestedBy: "jordan" }));
    as(reviewer()); A.decideExemption(LAND, "tx-045", true);
    expect(tx(LAND).exemptions.find((e) => e.ruleId === "tx-045")!.state).toBe("requested");
    as(broker()); A.completeStage(LAND, "approval");
    expect(tx(LAND).stages.find((x) => x.id === "approval")!.done).toBe(false);
  });
  it("REFUSED: approval while the documents are on file but not yet approved, and by someone without the right", () => {
    toFinal();
    as("jordan"); A.submitForReview(LAND);
    as(reviewer()); A.sendToBroker(LAND);
    expect(tx(LAND).reviewStep).toBe("preliminary");
    as(broker()); A.completeStage(LAND, "approval");
    expect(tx(LAND).lane).toBe("pending_review");
    // The agent can't approve his own documents or his own file.
    as("jordan");
    expect(A.bulkApproveDocs(data().documents.filter((d) => d.txId === LAND).map((d) => d.id))).toBe(0);
    A.completeStage(LAND, "approval");
    expect(tx(LAND).stages.find((x) => x.id === "approval")!.done).toBe(false);
  });
  it("a file that was sent back and resubmitted is not counted as approved the first time", () => {
    toFinal();
    as("jordan"); A.submitForReview(LAND);
    as(reviewer()); A.returnToAgent(LAND);
    as("jordan"); A.submitForReview(LAND);
    step("rules", "approved").act!.run();
    expect(tx(LAND).lane).toBe("approved");
    expect(W.approvedFirstTime(data(), LAND)).toBe(false);
  });
});

describe("Short walk: files not started in 48 hours", () => {
  it("staff see the flag from the simulated listing feed, then the agent starts the file from it and the flag clears", () => {
    W.startWalk("deadline");
    expect(W.current()!.step.persona(data())).toBe("melissa");
    expect(startFlags(data()).some((f) => f.listing.mlsId === "ML8120477")).toBe(true);
    expect(step("deadline", "flags").notice).toMatch(/stand-in data in this prototype/);
    expect(W.next()).toBe("next");
    expect(W.current()!.step.persona(data())).toBe("agent-3");
    expect(W.next()).toBe("finished");
    expect(startFlags(data()).some((f) => f.listing.mlsId === "ML8120477")).toBe(false);
    expect(tx("tx-ml8120477").agentId).toBe("agent-3");
    expect(tx("tx-ml8120477").address).toBe("418 Bluebonnet Ln");
  });
  it("both of its steps are declared as running on stand-in data", () => {
    for (const s of walk("deadline").steps) expect(SIMULATED_STEPS).toContain(`deadline:${s.id}`);
  });
});

describe("People walk: one story, the new agent entered once", () => {
  const noahUser = () => data().lwa!.users.find((u) => u.email === NOAH)!;
  const noah = () => data().recruits.find((r) => r.email === NOAH);
  it("the notices and the departure are no longer in this walk; it ends on where the new agent stands, with its measure", () => {
    const text = walk("people").steps.map((s) => `${s.title} ${s.notice} ${s.act?.label ?? ""}`).join(" ");
    expect(text).not.toMatch(/notice|acknowledg|Grant|leav|retention/i);
    const last = walk("people").steps.at(-1)!;
    expect(last.id).toBe("pipeline");
    expect(last.title).toBe("Where the new agent stands");
    // Run 9 (marketing critic M22): the mechanism, then the target; the lead measure is said once, on the one-deal walk.
    expect(last.notice).toContain("An agent set up from one invitation and one checklist takes no extra back-office hours in any office. Target, not measured in a prototype: days to set up a new agent.");
    expect(last.notice).not.toContain("agents per operations staff member");
  });
  it("onboarding starts from the invitation: name, email and office come from it, and exist once", () => {
    W.replayTo("people", W.stepIndex("people", "checklist"));
    expect(noah()).toBeUndefined();
    const u = noahUser();
    expect(A.invitedWithoutOnboarding(data()).map((x) => x.id)).toContain(u.id);
    expect(W.next()).toBe("next");
    const r = noah()!;
    expect(r.name).toBe(`${u.firstName} ${u.lastName}`);
    expect(r.email).toBe(u.email);
    expect(r.officeId).toBe(u.officeIds[0]);
    expect(r.sponsorId).toBe("melissa");
    expect(r.history.some((h) => /from the invitation already sent/.test(h.text))).toBe(true);
    expect(r.items.map((i) => i.templateId)).toEqual(templateFor("aus").map((t) => t.id));
    expect(data().recruits.filter((x) => x.email === NOAH).length).toBe(1);
    expect(data().lwa!.users.filter((x) => x.email === NOAH).length).toBe(1);
    // Once onboarding exists he is no longer offered, and a second start is refused.
    expect(A.invitedWithoutOnboarding(data()).map((x) => x.id)).not.toContain(u.id);
    as("melissa"); expect(A.inviteRecruit({ fromUserId: u.id, plan: "80/20 split", startDate: data().now })).toBe("");
    // The walk's step never passes his name, email or office a second time.
    const src = readFileSync("src/domain/walks.ts", "utf8");
    expect(src).toMatch(/A\.inviteRecruit\(\{ fromUserId: u\.id, plan: /);
    expect(src).not.toMatch(/inviteRecruit\(\{ name:/);
    expect(src.match(/firstName: "Noah"/g)!.length).toBe(2); // the invitation, and Noah creating his own account
  });
  it("starting from an invitation is refused for the wrong person, an unknown or revoked invitation, and someone who isn't an agent", () => {
    W.replayTo("people", W.stepIndex("people", "checklist"));
    const u = noahUser();
    const start = (fromUserId: string) => A.inviteRecruit({ fromUserId, plan: "80/20 split", startDate: data().now });
    as("jordan"); expect(start(u.id)).toBe("");
    as("melissa"); expect(start("usr-nobody")).toBe("");
    const tess = A.createUser({ firstName: "Tess", lastName: "Ng", email: "tess.ng@inbox.example", roleId: "agent", officeIds: ["sat"], sendInvite: true });
    expect(tess.ok).toBe(true);
    if (tess.ok) { A.revokeInvitation(tess.userId); expect(start(tess.userId)).toBe(""); }
    const added = A.createUser({ firstName: "Ravi", lastName: "Shah", email: "ravi.shah@inbox.example", roleId: "agent", officeIds: ["sat"], sendInvite: false });
    if (added.ok) expect(start(added.userId), "added but never invited").toBe("");
    expect(data().recruits.some((r) => /tess|ravi/.test(r.email))).toBe(false);
    // The typed form still works, and still refuses a duplicate email.
    expect(A.inviteRecruit({ name: "Tess Ng", email: "tess.ng@inbox.example", officeId: "sat", plan: "80/20 split", startDate: data().now })).not.toBe("");
    expect(A.inviteRecruit({ name: "Tess Ng", email: "TESS.NG@inbox.example", officeId: "sat", plan: "80/20 split", startDate: data().now })).toBe("");
    expect(start(u.id)).not.toBe("");
  });
  it("the page offers the same thing: the invite form picks from invitations already sent", () => {
    const page = readFileSync("src/routes/onboarding.tsx", "utf8");
    expect(page).toMatch(/invitedWithoutOnboarding\(data\)/);
    expect(page).toMatch(/inviteRecruit\(\{ fromUserId: from\.id, plan, startDate \}\)/);
  });
  it("a new agent in a second office is on the same checklist: the same state and brokerage items", () => {
    W.replayTo("people", W.stepIndex("people", "second"));
    const second = data().recruits.find((r) => r.id === W.SECOND_OFFICE_RECRUIT)!;
    expect(second.status).toBe("open");
    expect(second.officeId).not.toBe(noah()!.officeId);
    const nav = W.current()!.step.nav(data());
    expect(nav).toEqual({ to: "/onboarding/$recruitId", params: { recruitId: second.id } });
    const shared = (officeId: string) => templateFor(officeId).filter((t) => t.source !== "office").map((t) => t.id);
    expect(shared(second.officeId).length).toBeGreaterThan(3);
    expect(shared(second.officeId)).toEqual(shared(noah()!.officeId));
    const has = (r: { items: { templateId: string }[] }) => new Set(r.items.map((i) => i.templateId));
    for (const id of shared("aus")) { expect(has(second).has(id), id).toBe(true); expect(has(noah()!).has(id), id).toBe(true); }
  });
});

describe("Short walk: notices, and when someone leaves", () => {
  it("send, confirm, see who has confirmed; then a departure with files reassigned and kept", () => {
    W.replayTo("leaving", W.stepIndex("leaving", "readers"));
    const n = data().notices.find((x) => /start the file within 48 hours/.test(x.title))!;
    expect(n.fromId).toBe("melissa");
    expect(Object.keys(n.acks)).toEqual(["jordan"]);
    expect(W.next()).toBe("next"); expect(W.next()).toBe("next");
    const o = data().offboardings.find((x) => x.personId === "agent-15")!;
    expect(o.retainedUntil).toBeDefined();
    expect(data().transactions.filter((t) => t.agentId === "agent-15" && t.status === "active" && A.movableDeal(t.lane))).toHaveLength(0);
    expect(W.current()!.step.id).toBe("kept");
    expect(W.next()).toBe("finished");
  });
  it("it runs on the ordinary demo seed, not a day-one brokerage", () => {
    W.startWalk("leaving");
    expect(data().setup).toBeUndefined();
    expect(walk("leaving").setup).toBeUndefined();
    expect(walk("deadline").setup).toBeUndefined();
  });
});

describe("Claims point at the steps' new homes", () => {
  const at = (id: string) => { const c = CLAIMS.find((x) => x.id === id)!; return c.step ? stepKey(c.step) : undefined; };
  it("every claim that pointed at a moved step points at where the step is now", () => {
    expect(at("pain-chase")).toBe("deadline:flags");
    expect(at("rules-deadline")).toBe("deadline:flags");
    // Run 9 (build critic X5): a LIVE feed is Planned, so the claim opens no step; the deadline claim still does.
    expect(at("rules-mls")).toBeUndefined();
    expect(at("pain-notices")).toBe("leaving:readers");
    expect(at("people-notice")).toBe("leaving:notice");
    expect(at("people-leave")).toBe("leaving:leave");
    expect(at("aff-notices")).toBe("leaving:readers");
    expect(at("people-onboard")).toBe("people:second");
    expect(at("pain-onboard")).toBe("people:pipeline");
  });
  it("every pointer, from a claim or a status row, is a real step of a real walk", () => {
    for (const c of CLAIMS) if (c.step) expect(W.stepIndex(c.step.id, c.step.step), c.id).toBeGreaterThan(0);
    for (const r of STATUS) if (r.proto) expect(W.stepIndex(r.proto.id, r.proto.step), r.id).toBeGreaterThan(0);
    for (const k of SIMULATED_STEPS) { const [w, s] = k.split(":"); expect(W.stepIndex(w as W.WalkId, s!), k).toBeGreaterThan(0); }
  });
});

describe("One status vocabulary on the corporate page", () => {
  const page = readFileSync("src/routes/broker-os.tsx", "utf8");
  it("the closed list: three states and one flag, defined once", () => {
    expect(STATES).toEqual(["today", "prototype", "planned"]);
    expect(Object.values(STATE_LABEL)).toEqual(["Available today (separate product)", "In this prototype", "Planned"]);
    expect(STAND_IN).toBe("stand-in data");
  });
  it("every claim has exactly one state, or is a measure, or is a pain line", () => {
    for (const c of CLAIMS) {
      const n = [c.state !== undefined, c.measure === true, c.section === "pain"].filter(Boolean).length;
      expect(n, c.id).toBe(1);
      if (c.state !== undefined) expect(STATES, c.id).toContain(c.state);
      expect(c.measure === true, c.id).toBe(c.section === "measure");
      expect(claimKind(c), c.id).toBe(c.measure ? "measure" : c.section === "pain" ? "pain" : "state");
      // In this prototype always opens a step; Available today and Planned never do.
      if (c.state) expect(Boolean(c.step), c.id).toBe(c.state === "prototype");
      if (c.measure) expect(c.step, c.id).toBeUndefined();
    }
    // The run 8 kinds map as agreed.
    const state = (id: string) => CLAIMS.find((c) => c.id === id)!.state;
    expect([state("why-own"), state("why-ledger")]).toEqual(["today", "today"]);
    // Run 9 (build critic X5): the live feed, the joined file and the affiliate "they join" line are Planned, not shown.
    for (const id of ["people-crm", "people-api", "aff-export", "aff-beside", "rules-mls", "why-one", "aff-join"]) { expect(state(id), id).toBe("planned"); expect(CLAIMS.find((c) => c.id === id)!.standIn, id).toBeUndefined(); }
    for (const id of ["pay-books", "pay-correct"]) { expect(state(id), id).toBe("prototype"); expect(CLAIMS.find((c) => c.id === id)!.standIn, id).toBe(true); }
    expect(CLAIMS.find((c) => c.id === "pain-logins")!.step).toBeUndefined();
  });
  it("the stand-in flag is on every claim whose step is in the declared list of simulated steps, and on no other", () => {
    expect(new Set(SIMULATED_STEPS).size).toBe(SIMULATED_STEPS.length);
    for (const c of CLAIMS.filter((x) => claimKind(x) === "state")) expect(c.standIn === true, c.id).toBe(isSimulated(c.step));
    // Run 9 (build critic X6): derived for every claim with a step, pain lines included; a measure has no step.
    for (const c of CLAIMS.filter((x) => claimKind(x) !== "state")) expect(c.standIn === true, c.id).toBe(isSimulated(c.step));
    expect(CLAIMS.filter((c) => c.section === "pain" && c.standIn).map((c) => c.id)).toEqual(["pain-typed", "pain-chase", "pain-cap"]);
    expect(readFileSync("src/domain/claims.ts", "utf8")).not.toMatch(/standIn: true\b(?! as const)/);
    // The list covers what it says it covers: the ledger, the cap figures, the simulated listing feed.
    for (const k of ["ledger:payout", "ledger:entry", "ledger:correct", "pay:first", "pay:second", "deadline:flags", "deadline:startflag"]) expect(SIMULATED_STEPS, k).toContain(k);
    // Every step whose own note says simulated, ledger or books, or quotes a dollar figure, is declared.
    for (const w of W.WALKS) for (const s of w.steps) {
      if (/simulated|ledger|the books|\$\d/i.test(`${s.title} ${s.notice}`)) expect(SIMULATED_STEPS, `${w.id}:${s.id}`).toContain(`${w.id}:${s.id}`);
    }
    // Rows of the table carry the same flag as their claim.
    for (const r of STATUS.filter((x) => x.proto && x.protoKind !== "named")) expect(r.protoKind === "standIn", r.id).toBe(isSimulated(r.proto));
  });
  it("the page renders states only from the closed list, and has a legend with one line for each state and the flag", () => {
    expect(LEGEND.map((l) => l.label)).toEqual([...Object.values(STATE_LABEL), STAND_IN]);
    for (const l of LEGEND) { expect(l.means.length, l.label).toBeGreaterThan(10); expect(l.means, l.label).not.toContain("\n"); }
    expect(page).toMatch(/data-testid="legend"/);
    expect(page).toMatch(/LEGEND\.map/);
    // The legend sits in the opening section, before the claims.
    expect(page.indexOf('data-testid="legend"')).toBeLessThan(page.indexOf("<main"));
    // Pills take their text from STATE_LABEL / STAND_IN; no status word is typed into a pill by hand.
    expect(page).toMatch(/data-claim-state=\{state\}>\{STATE_LABEL\[state\]\}/);
    expect(page).toMatch(/data-stand-in>\{STAND_IN\}/);
    expect(page).not.toMatch(/<Pill\b/);
    // A state pill and the flag only on a claim that has a state; pain lines and measures get none.
    expect(page).toMatch(/kind === "state" && c\.state && <StatePill state=\{c\.state\} \/>/);
    // Run 9 (build critic X6): the flag follows the step, so a pain line can carry it; a pain line never gets a state pill.
    expect(page).toMatch(/\{c\.standIn && <StandIn \/>\}/);
    expect(page).toMatch(/\{c\.step && <SeeIt at=\{c\.step\} \/>\}/);
    const measures = page.slice(page.indexOf('by("measure")'), page.indexOf('data-testid="see-ledger-2"'));
    expect(measures).not.toMatch(/Pill|STATE_LABEL|Target</);
    // The hero's status sentence and the two labelled sentences use Planned.
    expect(SUBLINE_STATUS).toContain("Planned");
    expect((page.match(/<StatePill state="planned" \/>/g) ?? []).length).toBe(2);
  });
  it("none of the retired status words is on the page", () => {
    const rendered = [SUBLINE_STATUS, statusAbove(), STATUS_SOURCE, STATUS_PROTO_NOTE, ...LEGEND.flatMap((l) => [l.label, l.means]), ...Object.values(PROTO_LABEL), NOT_TODAY, NOT_CHECKED,
      ...STATUS_GROUPS.map((g) => g.heading), ...STATUS.flatMap((r) => [r.step, r.today ?? ""]), ...CLAIMS.map((c) => c.text)].join("\n");
    for (const [name, re] of [
      ["In development", /in development/i], ["Simulated", /\bsimulated\b/i], ["See it simulated", /see it simulated/i], ["Shown", /\bshown\b/i],
      ["Not shown", /not shown/i], ["Named, not shown", /named, not shown/i], ["Separate products today", /separate products today/i],
    ] as const) { expect(page, name).not.toMatch(re); expect(rendered, name).not.toMatch(re); }
    // "Target" is a measure, never a status pill.
    expect(page).not.toMatch(/kind="target"|· target/);
    // And the product never says "Funding".
    expect(page + rendered).not.toMatch(/fund(ing|ed)/i);
  });
  it("the buttons on the page are as they were: one deal, then the three pillars in the order Rules, Pay, People", () => {
    expect(page).toMatch(/onClick=\{\(\) => start\("ledger"\)\}[^>]*data-testid="see-ledger"/);
    const pillars = page.slice(page.indexOf("const PILLARS"), page.indexOf("const walkOf"));
    expect([...pillars.matchAll(/id: "(\w+)", section: "\w+", name: "(\w+)"/g)].map((m) => `${m[1]}:${m[2]}`)).toEqual(["rules:Rules", "pay:Pay", "people:People"]);
    expect(page).toMatch(/data-testid=\{`see-\$\{p\.id\}`\}/);
    expect(page).toMatch(/data-testid=\{`see-it-\$\{p\.id\}`\}/);
    // The short walks have no button of their own here; they open from the claims that point at them.
    expect(page).not.toMatch(/start\("(deadline|leaving)"\)/);
    expect(CLAIMS.some((c) => c.step?.id === "deadline") && CLAIMS.some((c) => c.step?.id === "leaving")).toBe(true);
  });
});

describe("Status table: matches the pillar claims and the code read", () => {
  const page = readFileSync("src/routes/broker-os.tsx", "utf8");
  const row = (claimId: string) => STATUS.find((r) => r.claimId === claimId)!;
  const rest = (id: string) => STATUS.find((r) => r.id === id)!;
  it("one row per pillar claim, word for word, in pillar order, then the rest of the chain", () => {
    const pillarClaims = (["rules", "pay", "people"] as const).flatMap((p) => CLAIMS.filter((c) => c.section === p));
    const rows = STATUS.filter((r) => r.group !== "rest");
    expect(rows.map((r) => r.claimId)).toEqual(pillarClaims.map((c) => c.id));
    expect(rows.map((r) => r.step)).toEqual(pillarClaims.map((c) => c.text));
    expect(rows.map((r) => r.group)).toEqual(pillarClaims.map((c) => c.section));
    expect(STATUS.slice(rows.length).map((r) => r.id)).toEqual(["st-forms", "st-review", "st-commission", "st-signin"]);
    expect(STATUS.slice(rows.length).every((r) => r.group === "rest" && !r.claimId)).toBe(true);
    expect(STATUS_GROUPS.map((g) => g.heading)).toEqual(["Rules", "Pay", "People", "The rest of the chain"]);
    expect(new Set(STATUS.map((r) => r.id)).size).toBe(STATUS.length);
    // A pillar row's prototype cell follows its claim.
    for (const r of rows) {
      const c = CLAIMS.find((x) => x.id === r.claimId)!;
      expect(r.protoKind, r.id).toBe(c.state === "prototype" ? (c.standIn ? "standIn" : "prototype") : "none");
      expect(r.proto, r.id).toEqual(c.state === "prototype" ? c.step : undefined);
    }
  });
  it("available today: the values from the code read, and nothing guessed for the rows it did not cover", () => {
    expect(rest("st-review").today).toBe("Transact (Broker Edition), Workspace");
    expect(row("rules-land").today).toBe("Workspace");
    expect(row("rules-details").today).toBe("Workspace (required fields by stage)");
    expect(row("rules-deadline").today).toBeNull();
    expect(rest("st-commission").today).toBe("Back Office");
    expect(row("pay-cap").today).toBe("Back Office applies fee maximums when it calculates the trade; not at the point a payout is approved");
    expect(row("pay-file").today).toBe("Workspace (payout requested and approved inside the reviewed file); not alongside Back Office commission");
    expect(row("pay-books").today).toBe("Back Office posts to its own ledger; QuickBooks Online from Workspace through a third-party connector, per office");
    expect(row("pay-correct").today).toBe("Back Office (reverse the posted entries, correct, post again); no recorded reason or matching cap correction");
    expect(rest("st-signin").today).toBe("Lone Wolf Account (not yet Workspace)");
    expect(row("people-notice").today).toBe("Workspace");
    expect(row("people-invite").today).toBe("Workspace, Back Office (invitation by email)");
    expect(row("people-onboard").today).toBeNull();
    expect(row("people-crm").today).toBeNull();
    expect(rest("st-forms").today).toBe("zipForm, Authentisign");
    // Not in the code read: said as "Not checked", never as available or as not available.
    expect(STATUS.filter((r) => r.today === undefined).map((r) => r.claimId)).toEqual(["rules-set", "rules-exempt", "rules-mls", "pay-told", "people-leave", "people-api"]);
    expect(NOT_TODAY).toBe("Not available today");
    expect(page).toMatch(/r\.today \?\? <span[^>]*>\{r\.today === null \? NOT_TODAY : NOT_CHECKED\}/);
  });
  it("the prototype column uses its own closed list of four", () => {
    expect(Object.values(PROTO_LABEL)).toEqual(["In this prototype", "In this prototype · stand-in data", "Named only", "Not in this prototype"]);
    expect(page).toMatch(/\{PROTO_LABEL\[r\.protoKind\]\}/);
    expect(rest("st-forms").protoKind).toBe("named");
    expect(rest("st-commission").protoKind).toBe("none");
    for (const k of STATUS.map((r) => r.protoKind)) expect(Object.keys(PROTO_LABEL)).toContain(k);
  });
  it("the joined column is gone; one sentence above the table says none are joined, with counts computed from the rows", () => {
    expect(page).not.toMatch(/Joined into one file|data-col="joined"/);
    expect((page.match(/<th className="py-2/g) ?? []).length).toBe(3);
    const have = STATUS.filter((r) => typeof r.today === "string").length, fresh = STATUS.filter((r) => r.today === null).length, unchecked = STATUS.filter((r) => r.today === undefined).length;
    expect(have + fresh + unchecked).toBe(STATUS.length);
    expect([have, fresh, unchecked]).toEqual([12, 3, 6]);
    expect(statusAbove()).toBe(`For ${have} of these ${STATUS.length} steps a separate Lone Wolf product does all or part of it today. ${fresh} are new. ${unchecked} were not checked. None are joined yet. Broker OS is the work of building the new ones and joining all ${STATUS.length}.`);
    expect(page.indexOf('data-testid="status-above"')).toBeLessThan(page.indexOf("<table"));
  });
  it("the line under the table says where available today came from and that it is not confirmed", () => {
    expect(STATUS_SOURCE).toBe("Available today was read from source code and the capability map on 2026-11-14. Product owners have not confirmed it.");
    expect(page.indexOf("</table>")).toBeLessThan(page.indexOf('data-testid="status-source">{STATUS_SOURCE}'));
  });
});
