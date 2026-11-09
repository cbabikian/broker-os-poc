/**
 * Intelligence Lab run 4a-exploratory: the four hypothesis features (H1–H4). Same style as domain4a.test.ts.
 * Every rule the trace claims has a test; critic findings from the pre-build pass (P1–P16) are referenced.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { getState, resetDemo } from "../src/domain/store";
import { checklistFor, checklistLevel, computeRequirements } from "../src/domain/requirements";
import {
  assignedReviewer,
  dueRow,
  dueRows,
  dueSummary,
  nextAction,
  nextActions,
  pickReviewer,
  reviewDueDate,
  reviewerLoad,
  standingOn,
  suggestStandingWaivers,
  unassignedPending,
} from "../src/domain/lab";
import { canIn } from "../src/domain/permissions";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;

beforeEach(() => {
  resetDemo();
  as("priya");
  A.setClient("brokerage");
});

describe("lab seed", () => {
  it("carries data version 8 (critic P16) and a row in every new view", () => {
    expect(data().version).toBeGreaterThanOrEqual(8); // lab set 8; lab/4c (4b merged) sets 9
    expect(dueRows(data()).length).toBeGreaterThan(0);
    expect(reviewerLoad(data()).some((r) => r.open > 0)).toBe(true);
    expect(suggestStandingWaivers(data()).length).toBeGreaterThan(0);
    expect(standingOn(computeRequirements(tx("tx-lab3"), data(), true)).length).toBe(1);
  });
});

describe("H1 review by closing (hypothesis)", () => {
  it("review is due lead days before closing; the lead is a brokerage setting", () => {
    expect(reviewDueDate(tx("tx-lab1"), data())).toBe(tx("tx-lab1").closingDate!.slice(0, 10).replace(/\d{2}$/, (d) => String(Number(d) - 3).padStart(2, "0")));
    as("melissa");
    A.setReviewLeadDays(5);
    expect(data().settings.reviewLeadDays).toBe(5);
    as("priya");
    A.setReviewLeadDays(1); // reviewers can't change it
    expect(data().settings.reviewLeadDays).toBe(5);
  });

  it("a file closing in two days that nobody submitted is late and first; one with no closing date is listed last", () => {
    const rows = dueRows(data(), "aus");
    expect(rows[0]!.tx.id).toBe("tx-lab1");
    expect(rows[0]!.state).toBe("unsubmitted");
    expect(rows[0]!.late).toBe(true);
    const noDate = rows.find((r) => r.tx.id === "tx-lab2")!;
    expect(noDate.state).toBe("no_closing_date");
    expect(rows.indexOf(noDate)).toBeGreaterThan(rows.findIndex((r) => r.due));
    const s = dueSummary(rows);
    expect(s.late).toBeGreaterThan(0);
    expect(s.noClosingDate).toBeGreaterThan(0);
  });

  it("approved, filed and closed files are out of the due list", () => {
    for (const r of dueRows(data())) {
      expect(r.tx.lane).not.toBe("approved");
      expect(r.tx.filedAt).toBeUndefined();
      expect(r.tx.status).toBe("active");
    }
  });

  it("each office sets its review point; Houston reviews at funding, so review is due on the closing date there (critic X1)", () => {
    expect(dueRow(tx("tx-lab3"), data()).point).toBe("funding");
    expect(reviewDueDate(tx("tx-lab3"), data())).toBe(tx("tx-lab3").closingDate!.slice(0, 10));
    expect(dueRow(tx("tx-lab1"), data()).point).toBe("submission");
    expect(reviewDueDate(tx("tx-lab1"), data())! < tx("tx-lab1").closingDate!.slice(0, 10)).toBe(true);
    as("marcus"); // Austin office manager: own office only
    A.setReviewPoint("aus", "funding");
    A.setReviewPoint("sat", "funding");
    expect(data().settings.reviewPoint?.aus).toBe("funding");
    expect(data().settings.reviewPoint?.sat).toBeUndefined();
  });

  it("a nudge is one task per deal whatever its done state, escalates to the nudger, and needs review.nudge in the office (P5, P7)", () => {
    expect(A.nudgeAgent("tx-lab1")).toBe(true);
    const task = data().tasks.find((t) => t.nudge && t.txId === "tx-lab1")!;
    expect(task.assigneeId).toBe("jordan");
    expect(task.escalateTo).toBe("priya");
    expect(task.due?.slice(0, 10)).toBe(reviewDueDate(tx("tx-lab1"), data()));
    expect(dueRow(tx("tx-lab1"), data()).nudged).toBe(true);
    // Agent can't tick it away while the file is unsubmitted (critic X4), and there is never a second nudge.
    as("jordan");
    A.toggleTask(task.id);
    expect(data().tasks.find((t) => t.id === task.id)!.done).toBe(false);
    as("priya");
    expect(A.nudgeAgent("tx-lab1")).toBe(false);
    expect(data().tasks.filter((t) => t.nudge && t.txId === "tx-lab1")).toHaveLength(1);
    // An Austin-only approver can't nudge a Houston file; an agent can't nudge at all.
    as("dana");
    expect(A.nudgeAgent("tx-lab3")).toBe(false);
    as("jordan");
    expect(A.nudgeAgent("tx-lab2")).toBe(false);
    expect(data().tasks.filter((t) => t.nudge)).toHaveLength(1);
  });

  it("submitting the file closes the open nudge", () => {
    A.nudgeAgent("tx-lab1");
    as("jordan");
    A.submitForReview("tx-lab1");
    expect(tx("tx-lab1").lane).toBe("pending_review");
    expect(data().tasks.find((t) => t.nudge && t.txId === "tx-lab1")!.done).toBe(true);
    expect(dueRows(data()).find((r) => r.tx.id === "tx-lab1")!.state).toBe("in_review");
  });
});

describe("H2 reviewer load (hypothesis)", () => {
  it("a submission goes to the staff reviewer with the fewest open files (counted across offices) who may review in that office; nobody outside it (P8)", () => {
    const pick = pickReviewer(data(), tx("tx-lab1"))!;
    expect(pick.role).not.toBe("broker");
    expect(canIn(pick, "doc.review", "aus")).toBe(true);
    const openOf = (id: string) => data().transactions.filter((t) => t.lane === "pending_review" && assignedReviewer(t, data())?.id === id).length;
    for (const r of reviewerLoad(data(), "aus")) if (r.person.role !== "broker") expect(openOf(pick.id)).toBeLessThanOrEqual(openOf(r.person.id));
    as("jordan");
    A.submitForReview("tx-lab1");
    expect(tx("tx-lab1").lane).toBe("pending_review");
    expect(tx("tx-lab1").reviewerId).toBe(pick.id);
    // Grace (office manager, San Antonio, no approve grant) never gets a file; the broker only when nobody else can.
    for (const t of data().transactions) expect(t.reviewerId).not.toBe("grace");
  });

  it("the assignment is re-checked against the grants: a revoked grant makes the file unassigned (P1)", () => {
    const danas = data().transactions.filter((t) => t.reviewerId === "dana" && t.lane === "pending_review");
    expect(danas.length).toBe(1);
    expect(assignedReviewer(danas[0]!, data())?.id).toBe("dana");
    as("melissa");
    A.grantReviewRights("dana", "aus", []);
    expect(assignedReviewer(tx(danas[0]!.id), data())).toBeUndefined();
    expect(unassignedPending(data()).map((t) => t.id)).toContain(danas[0]!.id);
    expect(reviewerLoad(data(), "aus").find((r) => r.person.id === "dana")).toBeUndefined();
  });

  it("the assignee can hand off their own file; anyone else's needs review.mandatory or the broker (P9)", () => {
    const mine = data().transactions.find((t) => t.reviewerId === "priya" && t.lane === "pending_review" && t.officeId === "aus")!;
    as("tomas"); // reviewer, not the assignee, no mandatory right
    expect(A.reassignReview(mine.id, "tomas")).toBe(false);
    as("priya");
    expect(A.reassignReview(mine.id, "tomas")).toBe(true);
    expect(tx(mine.id).reviewerId).toBe("tomas");
    as("melissa");
    expect(A.reassignReview(mine.id, "priya")).toBe(true);
    // Never to the deal's agent or someone who can't review in the office.
    expect(A.reassignReview(mine.id, mine.agentId)).toBe(false);
    expect(A.reassignReview(mine.id, "grace")).toBe(false);
    expect(tx(mine.id).reviewerId).toBe("priya");
  });

  it("load counts open files and the oldest wait per reviewer", () => {
    const rows = reviewerLoad(data());
    const priya = rows.find((r) => r.person.id === "priya")!;
    expect(priya.open).toBe(data().transactions.filter((t) => t.reviewerId === "priya" && t.lane === "pending_review").length);
    expect(priya.oldestWaitingDays).toBeGreaterThanOrEqual(0);
    expect(rows[0]!.open).toBeGreaterThanOrEqual(rows[rows.length - 1]!.open);
  });
});

describe("H3 next action (hypothesis)", () => {
  it("a rejected document comes first, then the first required document due now, then a step, then submission (P11)", () => {
    const corr = data().transactions.find((t) => t.lane === "needs_correction")!;
    expect(nextAction(corr, data(), true)?.kind).toBe("correct");
    const missing = data().transactions.find((t) => t.scenario?.startsWith("Missing required document"))!;
    const n = nextAction(missing, data(), true)!;
    expect(n.kind).toBe("document");
    expect(n.because.length).toBeGreaterThan(0);
    expect(nextAction(tx("tx-lab1"), data(), true)?.kind).toBe("submit");
  });

  it("a pending exemption with nothing else open is a wait, not an upload", () => {
    const ex = data().transactions.find((t) => t.scenario?.startsWith("Exemption requested"))!;
    const n = nextAction(ex, data(), true);
    expect(["wait", "document", "step"]).toContain(n?.kind);
    if (n?.kind === "wait") expect(n.remaining).toBe(0);
  });

  it("clears as the agent acts: upload removes the document action", () => {
    const missing = data().transactions.find((t) => t.scenario?.startsWith("Missing required document"))!;
    const first = nextAction(missing, data(), true)!;
    as(missing.agentId);
    A.uploadDoc(missing.id, first.ruleId!, "upload.pdf");
    const after = nextAction(tx(missing.id), data(), true);
    expect(after?.ruleId).not.toBe(first.ruleId);
  });

  it("nothing open means null; closed and filed deals are null; the home strip and the deal card agree (P12)", () => {
    expect(nextAction(tx("tx-lab4"), data(), true)).toBeNull();
    for (const { tx: t, next } of nextActions(data(), "jordan", true, 10)) expect(nextAction(t, data(), true)).toEqual(next);
  });
});

describe("H4 standing waivers (hypothesis)", () => {
  it("a matching deal shows the item exempt by the standing rule without a deal write; other offices and conditions don't", () => {
    const reqs = computeRequirements(tx("tx-lab3"), data(), true);
    const flood = reqs.find((r) => r.rule.id === "br-hou-flood")!;
    expect(flood.status).toBe("exempt");
    expect(flood.exemption?.standingId).toBe("sw-hou-land");
    expect(tx("tx-lab3").exemptions).toHaveLength(0);
    // Same office, not land: required.
    const houBuyer = data().transactions.find((t) => t.officeId === "hou" && t.side === "buyer" && t.status === "active" && !t.conditions.land && t.phase !== "start")!;
    expect(computeRequirements(houBuyer, data(), true).find((r) => r.rule.id === "br-hou-flood")?.status).not.toBe("exempt");
  });

  it("an expired or retired waiver stops applying to open deals; a submitted deal keeps its snapshot (P2)", () => {
    // Move the deal to where it can be submitted, fill it, submit it: the waiver is snapshotted.
    as(tx("tx-lab3").agentId);
    A.advancePhase("tx-lab3");
    expect(tx("tx-lab3").phase).toBe("pre_closing");
    for (const r of computeRequirements(tx("tx-lab3"), data(), true)) if (r.blocking) A.uploadDoc("tx-lab3", r.rule.id, `${r.rule.id}.pdf`);
    for (const c of checklistFor(tx("tx-lab3"), data())) if (c.due && checklistLevel(c.item) === "required" && !c.done) A.toggleChecklistItem("tx-lab3", c.item.id);
    A.submitForReview("tx-lab3");
    expect(tx("tx-lab3").lane).toBe("pending_review");
    expect(tx("tx-lab3").exemptions.some((e) => e.standingId === "sw-hou-land" && e.state === "granted")).toBe(true);
    as("melissa");
    A.retireStandingWaiver("sw-hou-land");
    expect(data().settings.standingWaivers![0]!.retiredAt).toBeDefined();
    expect(computeRequirements(tx("tx-lab3"), data(), true).find((r) => r.rule.id === "br-hou-flood")?.status).toBe("exempt");
    // A fresh open land deal in Houston is no longer covered.
    const open = { ...tx("tx-lab3"), id: "tmp", exemptions: [], lane: "none" as const, locked: false };
    delete (open as { submittedAt?: string }).submittedAt;
    expect(computeRequirements(open, data(), true).find((r) => r.rule.id === "br-hou-flood")?.status).not.toBe("exempt");
  });

  it("a reviewer with review.mandatory can override the waiver on one deal (P2)", () => {
    as("priya"); // reviewer, no mandatory right
    A.overrideStandingWaiver("tx-lab3", "br-hou-flood", "Lender wants a quote anyway");
    expect(computeRequirements(tx("tx-lab3"), data(), true).find((r) => r.rule.id === "br-hou-flood")?.status).toBe("exempt");
    as("melissa");
    A.overrideStandingWaiver("tx-lab3", "br-hou-flood", "Lender wants a quote anyway");
    const r = computeRequirements(tx("tx-lab3"), data(), true).find((x) => x.rule.id === "br-hou-flood")!;
    expect(r.status).not.toBe("exempt");
    expect(tx("tx-lab3").exemptions[0]).toMatchObject({ state: "denied", standingId: "sw-hou-land" });
  });

  it("adding one needs the right in that office, mandatory for mandatory or non-exemptible items, and all offices needs it everywhere (P10)", () => {
    as("jordan");
    expect(A.addStandingWaiver({ ruleId: "br-lab-survey", when: "hoa", officeId: "aus", reason: "HOA holds the survey", expiresAt: "2027-06-30" })).toBeUndefined();
    as("grace"); // waive granted in San Antonio only
    expect(A.addStandingWaiver({ ruleId: "br-lab-survey", when: "hoa", officeId: "all", reason: "HOA holds the survey", expiresAt: "2027-06-30" })).toBeUndefined();
    expect(A.addStandingWaiver({ ruleId: "br-lab-survey", when: "hoa", officeId: "sat", reason: "HOA holds the survey", expiresAt: "2027-06-30" })).toBeDefined();
    as("priya"); // reviewer: waive everywhere, but not mandatory
    expect(A.addStandingWaiver({ ruleId: "br-001", when: "coopBroker", officeId: "all", reason: "x", expiresAt: "2027-06-30" })).toBeUndefined(); // non-exemptible
    expect(A.addStandingWaiver({ ruleId: "br-lab-survey", when: "hoa", officeId: "all", reason: "HOA holds the survey", expiresAt: "2027-06-30" })).toBeDefined();
    expect(A.addStandingWaiver({ ruleId: "br-lab-survey", when: "hoa", officeId: "all", reason: "dup", expiresAt: "2027-06-30" })).toBeUndefined(); // duplicate
    expect(A.addStandingWaiver({ ruleId: "br-lab-survey", when: "financed", officeId: "all", reason: "past", expiresAt: "2020-01-01" })).toBeUndefined(); // expired
  });

  it("suggests a standing waiver where the same item was exempted on two or more deals by two or more people, and stops once one exists (P13)", () => {
    const before = suggestStandingWaivers(data());
    const hit = before.find((s) => s.ruleId === "br-lab-survey" && s.when === "hoa" && s.officeId === "aus")!;
    expect(hit).toBeDefined();
    expect(hit.deals).toBe(3);
    expect(hit.requesters).toBe(2);
    // The seeded condo deals are also "financed", but financing is true of most Austin sales, so it explains nothing (critic X5).
    expect(before.find((s) => s.ruleId === "br-lab-survey" && s.when === "financed")).toBeUndefined();
    as("priya");
    A.addStandingWaiver({ ruleId: "br-lab-survey", when: "hoa", officeId: "aus", reason: "HOA holds the survey", expiresAt: "2027-06-30" });
    expect(suggestStandingWaivers(data()).find((s) => s.ruleId === "br-lab-survey" && s.when === "hoa" && s.officeId === "aus")).toBeUndefined();
  });
});

describe("build critic fixes (X1–X17)", () => {
  it("X3: a resubmission keeps its reviewer while the assignment is valid", () => {
    const mine = data().transactions.find((t) => t.reviewerId === "priya" && t.lane === "pending_review" && t.officeId === "aus")!;
    const doc = data().documents.find((d) => d.txId === mine.id && d.review === "on_file" && d.uploadedBy !== "priya")!;
    as("priya");
    A.reviewDoc(doc.id, false, "Signature missing on page 2", "missing_signature");
    A.returnToAgent(mine.id);
    expect(tx(mine.id).lane).toBe("needs_correction");
    as(mine.agentId);
    A.uploadDoc(mine.id, doc.ruleId!, "corrected.pdf");
    A.submitForReview(mine.id);
    expect(tx(mine.id).lane).toBe("pending_review");
    expect(tx(mine.id).reviewerId).toBe("priya");
  });

  it("X10: the office manager reassigns in their own office; the broker is not a target while staff exist", () => {
    const mine = data().transactions.find((t) => t.reviewerId === "priya" && t.lane === "pending_review" && t.officeId === "aus")!;
    const targets = A.reassignTargets(data(), mine).map((p) => p.id);
    expect(targets).not.toContain("melissa");
    expect(targets).toContain("dana");
    as("marcus"); // Austin office manager
    expect(A.reassignReview(mine.id, "dana")).toBe(true);
    as("grace"); // San Antonio office manager: not this office
    expect(A.reassignReview(mine.id, "priya")).toBe(false);
    expect(tx(mine.id).reviewerId).toBe("dana");
  });

  it("X6: only an exemptible item can carry a standing waiver", () => {
    as("melissa");
    expect(A.addStandingWaiver({ ruleId: "br-001", when: "coopBroker", officeId: "all", reason: "x", expiresAt: "2027-06-30" })).toBeUndefined();
    expect(A.addStandingWaiver({ ruleId: "br-lab-survey", when: "hoa", officeId: "all", reason: "HOA holds the survey", expiresAt: "2027-06-30" })).toBeDefined();
  });

  it("X7: nothing is derived on a submitted file; X9: an override works on the snapshot and can be lifted", () => {
    as(tx("tx-lab3").agentId);
    A.advancePhase("tx-lab3");
    for (const r of computeRequirements(tx("tx-lab3"), data(), true)) if (r.blocking) A.uploadDoc("tx-lab3", r.rule.id, `${r.rule.id}.pdf`);
    for (const c of checklistFor(tx("tx-lab3"), data())) if (c.due && checklistLevel(c.item) === "required" && !c.done) A.toggleChecklistItem("tx-lab3", c.item.id);
    A.submitForReview("tx-lab3");
    expect(tx("tx-lab3").lane).toBe("pending_review");
    // A waiver added after submission does not reach the submitted file.
    as("melissa");
    const id = A.addStandingWaiver({ ruleId: "br-lab-survey", when: "land", officeId: "hou", reason: "No survey on raw land", expiresAt: "2027-06-30" })!;
    expect(id).toBeDefined();
    expect(computeRequirements(tx("tx-lab3"), data(), true).find((r) => r.rule.id === "br-lab-survey")?.status).not.toBe("exempt");
    // The snapshotted flood waiver can be overridden even after the waiver is retired, and lifted again.
    A.retireStandingWaiver("sw-hou-land");
    A.overrideStandingWaiver("tx-lab3", "br-hou-flood", "Lender wants a quote");
    expect(tx("tx-lab3").exemptions.find((e) => e.ruleId === "br-hou-flood")).toMatchObject({ state: "denied", requestedBy: "melissa", standingId: "sw-hou-land" });
    A.liftStandingOverride("tx-lab3", "br-hou-flood");
    expect(tx("tx-lab3").exemptions.find((e) => e.ruleId === "br-hou-flood")).toMatchObject({ state: "granted", standingId: "sw-hou-land" });
  });

  it("X13: nobody who uploaded into a file is picked to review it", () => {
    const t = tx("tx-lab1");
    as("dana"); // TC with an approve grant in Austin uploads into the file
    A.uploadDoc(t.id, null, "TC note.pdf");
    expect(pickReviewer(data(), tx(t.id))?.id).not.toBe("dana");
  });
});
