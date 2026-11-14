/**
 * Phase 4b domain tests: the four AI flows (E–H) are simulated, metered under the aiReview licence, and never
 * change a record without a person. Same style as domain4a.test.ts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { getState, resetDemo } from "../src/domain/store";
import { simulatePreReview } from "../src/domain/ai";
import { aiClearedFirst } from "../src/domain/queue";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const calls = (kind?: string) => (data().aiCalls ?? []).filter((c) => !kind || c.kind === kind).length;

beforeEach(() => {
  resetDemo();
  as("priya");
  A.setClient("brokerage");
});

/** An active deal the given agent works, with a rule left to upload. */
const openDeal = (agentId = "jordan") =>
  data().transactions.find((t) => t.agentId === agentId && t.status === "active" && !t.filedAt && t.lane === "none")!;

describe("4b E: AI pre-review on upload (simulated, metered)", () => {
  it("the seed is on data version 8 with a metered history and recent documents pre-reviewed", () => {
    expect(data().version).toBeGreaterThanOrEqual(9) // 4b set 8; lab/4c: 9 at the merge, 10 with the 4c seed;
    expect(calls()).toBeGreaterThan(30);
    const pre = data().documents.filter((d) => d.aiPre);
    expect(pre.length).toBeGreaterThan(0);
    for (const d of pre) expect(d.aiPre!.simulated).toBe(true);
  });

  it("is deterministic: the same document always gets the same reading", () => {
    const d = data().documents.find((x) => x.aiPre)!;
    const a = simulatePreReview(data(), d, d.uploadedAt);
    const b = simulatePreReview(data(), d, d.uploadedAt);
    expect(a.verdict).toBe(b.verdict);
    expect(a.findings.map((f) => f.title)).toEqual(b.findings.map((f) => f.title));
  });

  it("a landing document is pre-reviewed and metered only under the licence", () => {
    const t = openDeal();
    as("jordan");
    const before = calls("prereview");
    A.uploadDoc(t.id, null, "Seller's Disclosure Notice");
    let doc = data().documents.at(-1)!;
    expect(doc.aiPre).toBeTruthy();
    expect(calls("prereview")).toBe(before + 1);
    expect(data().aiReviewsUsed).toBeGreaterThan(0);
    // Licence off: nothing runs, nothing is metered, and the panel's manual call refuses too.
    as("melissa");
    A.setLicense("aiReview", false);
    as("jordan");
    A.uploadDoc(t.id, null, "Lead Paint Addendum");
    doc = data().documents.at(-1)!;
    expect(doc.aiPre).toBeUndefined();
    expect(calls("prereview")).toBe(before + 1);
    as("priya");
    A.aiPreReviewDoc(doc.id);
    expect(data().documents.at(-1)!.aiPre).toBeUndefined();
  });

  it("'AI on upload' off keeps the licence but stops the automatic call; a reviewer can still ask for one", () => {
    as("melissa");
    A.setAiOnUpload(false);
    const t = openDeal();
    as("jordan");
    A.uploadDoc(t.id, null, "HOA Addendum");
    const doc = data().documents.at(-1)!;
    expect(doc.aiPre).toBeUndefined();
    as("priya");
    const before = calls("prereview");
    A.aiPreReviewDoc(doc.id);
    expect(data().documents.find((d) => d.id === doc.id)!.aiPre).toBeTruthy();
    expect(calls("prereview")).toBe(before + 1);
    A.aiPreReviewDoc(doc.id); // never twice
    expect(calls("prereview")).toBe(before + 1);
  });

  it("accepting the suggestion goes through the same decision path and is recorded in the thread; nothing decides itself", () => {
    const t = openDeal();
    as("jordan");
    // Find an upload whose simulated reading is a rejection and one that is clear.
    const titles = ["Seller's Disclosure Notice", "Third Party Financing Addendum", "Lead Paint Addendum", "Survey", "Wire Fraud Notice", "HOA Addendum", "T-47 Affidavit", "Flood Disclosure"];
    for (const title of titles) A.uploadDoc(t.id, null, title);
    const docs = data().documents.filter((d) => d.txId === t.id && d.aiPre && d.review === "on_file");
    const bad = docs.find((d) => d.aiPre!.verdict === "reject");
    const good = docs.find((d) => d.aiPre!.verdict === "clear");
    expect(bad && good).toBeTruthy();
    // The uploader can't accept (same rule as any decision: nobody approves their own upload).
    expect(A.acceptAiSuggestion(good!.id)).toBe(false);
    expect(data().documents.find((d) => d.id === good!.id)!.review).toBe("on_file");
    as("priya");
    expect(A.acceptAiSuggestion(good!.id)).toBe(true);
    const g = data().documents.find((d) => d.id === good!.id)!;
    expect(g.review).toBe("approved");
    expect(g.aiPre!.outcome?.how).toBe("accepted");
    expect(g.thread!.at(-1)!.text).toContain("AI-suggested, accepted by Priya Shah");
    const tasksBefore = data().tasks.length;
    expect(A.acceptAiSuggestion(bad!.id)).toBe(true);
    const b = data().documents.find((d) => d.id === bad!.id)!;
    expect(b.review).toBe("denied");
    expect(b.thread!.at(-1)!.reason).toBe(bad!.aiPre!.reason);
    expect(data().tasks.length).toBe(tasksBefore + 1); // 4a C: a rejection is an owned task
    expect(A.acceptAiSuggestion(bad!.id)).toBe(false); // once
  });

  it("'I'll decide myself' records an override and leaves the document untouched", () => {
    const t = openDeal();
    as("jordan");
    A.uploadDoc(t.id, null, "Seller's Disclosure Notice");
    const doc = data().documents.at(-1)!;
    as("priya");
    A.overrideAiSuggestion(doc.id);
    const d = data().documents.find((x) => x.id === doc.id)!;
    expect(d.review).toBe("on_file");
    expect(d.aiPre!.outcome?.how).toBe("overridden");
    expect(A.acceptAiSuggestion(doc.id)).toBe(false);
  });

  it("the queue puts AI-cleared documents first, flagged ones last, and leaves order alone without the licence", () => {
    const rows = [
      { d: { id: "a", aiPre: { verdict: "reject" } } },
      { d: { id: "b" } },
      { d: { id: "c", aiPre: { verdict: "clear" } } },
    ];
    expect(aiClearedFirst(rows, true).map((r) => r.d.id)).toEqual(["c", "b", "a"]);
    expect(aiClearedFirst(rows, false).map((r) => r.d.id)).toEqual(["a", "b", "c"]);
  });
});

describe("4b F: the amendment reader proposes the closing-date change", () => {
  const amendDeal = () => data().transactions.find((t) => t.scenario === "Amendment uploaded, closing date not confirmed")!;

  it("the seeded amendment carries a proposal that matches the open closing check", () => {
    const t = amendDeal();
    expect(t.aiAmendment?.state).toBe("proposed");
    expect(t.aiAmendment?.docId).toBe(t.closingCheck?.docId);
    expect(t.aiAmendment?.closingDate).toBeTruthy();
    expect(t.aiAmendment?.sourceLine).toContain("Closing Date");
  });

  it("confirming uses the existing closing-date path: unlocked file updates, locked file raises a change request", () => {
    const t = amendDeal();
    as(t.agentId);
    const proposed = t.aiAmendment!.closingDate!;
    decide: {
      if (!t.locked) {
        A.decideAiAmendment(t.id, true);
        expect(tx(t.id).closingDate?.slice(0, 10)).toBe(proposed.slice(0, 10));
        expect(tx(t.id).closingCheck).toBeUndefined();
        expect(tx(t.id).aiAmendment?.state).toBe("confirmed");
        break decide;
      }
      A.decideAiAmendment(t.id, true);
      expect(tx(t.id).closingDate).toBe(t.closingDate);
      expect(tx(t.id).changeRequests.some((c) => c.field === "closingDate" && c.state === "requested" && c.to === proposed)).toBe(true);
      expect(tx(t.id).aiAmendment?.state).toBe("confirmed");
    }
  });

  it("a stranger can't confirm; dismissing leaves the manual question open", () => {
    const t = amendDeal();
    as("agent-9" === t.agentId ? "agent-8" : "agent-9");
    A.decideAiAmendment(t.id, true);
    expect(tx(t.id).aiAmendment?.state).toBe("proposed");
    as(t.agentId);
    A.decideAiAmendment(t.id, false);
    expect(tx(t.id).aiAmendment?.state).toBe("dismissed");
    expect(tx(t.id).closingCheck).toBeTruthy();
    expect(tx(t.id).closingDate).toBe(t.closingDate);
  });

  it("uploading an amendment under the licence reads it and meters an amendment call; a price change on a locked file becomes a change request", () => {
    const t = data().transactions.find((x) => x.locked && x.status === "active" && !x.filedAt && x.lane === "pending_review")!;
    as(t.agentId);
    const before = calls("amendment");
    A.uploadDoc(t.id, null, "Amendment to Contract");
    const after = tx(t.id);
    expect(calls("amendment")).toBe(before + 1);
    expect(after.aiAmendment?.state).toBe("proposed");
    expect(after.closingCheck?.docId).toBe(after.aiAmendment?.docId);
    A.decideAiAmendment(t.id, true);
    const done = tx(t.id);
    expect(done.closingDate).toBe(t.closingDate); // locked: nothing moves without compliance
    expect(done.changeRequests.some((c) => c.field === "closingDate" && c.state === "requested")).toBe(true);
    if (after.aiAmendment?.price !== undefined)
      expect(done.changeRequests.some((c) => c.field === "price" && c.state === "requested")).toBe(true);
  });
});

describe("4b G: phase answers proposed from documents, confirmed by the agent", () => {
  it("proposes only what a document on the file can answer, never defaults, and meters one call", () => {
    const t = openDeal();
    as("jordan");
    A.uploadDoc(t.id, null, "Residential Purchase Contract");
    A.uploadDoc(t.id, null, "MLS Listing Sheet");
    const before = calls("phase_answers");
    A.aiProposeAnswers(t.id);
    const after = tx(t.id);
    expect(calls("phase_answers")).toBe(before + 1);
    const props = after.aiAnswers ?? [];
    expect(props.length).toBeGreaterThan(0);
    for (const p of props) {
      expect(p.state).toBe("proposed");
      expect(data().documents.some((d) => d.id === p.docId && d.txId === t.id)).toBe(true);
      expect(p.sourceLine.length).toBeGreaterThan(5);
      // proposing changes nothing on the deal
      expect(Boolean(after.conditions[p.key])).toBe(Boolean(t.conditions[p.key]));
    }
  });

  it("a file with no documents yields no proposals; the licence gates the call", () => {
    const t = data().transactions.find((x) => x.agentId === "jordan" && x.status === "active" && x.lane === "none" && !data().documents.some((d) => d.txId === x.id && !d.generated));
    if (t) {
      as("jordan");
      A.aiProposeAnswers(t.id);
      expect(tx(t.id).aiAnswers ?? []).toEqual([]);
    }
    as("melissa");
    A.setLicense("aiReview", false);
    const u = openDeal();
    as("jordan");
    A.uploadDoc(u.id, null, "Residential Purchase Contract");
    const before = calls("phase_answers");
    A.aiProposeAnswers(u.id);
    expect(calls("phase_answers")).toBe(before);
    expect(tx(u.id).aiAnswers).toBeUndefined();
  });

  it("confirming applies the answer through setCondition (history entry, conditional items follow); dismissing doesn't", () => {
    const t = openDeal();
    as("jordan");
    A.uploadDoc(t.id, null, "Residential Purchase Contract");
    A.uploadDoc(t.id, null, "MLS Listing Sheet");
    A.aiProposeAnswers(t.id);
    const props = tx(t.id).aiAnswers!;
    const flip = props.find((p) => Boolean(t.conditions[p.key]) !== p.value)!;
    expect(flip).toBeTruthy();
    const other = props.find((p) => p.key !== flip.key);
    const hist = tx(t.id).history.length;
    A.decideAiAnswer(t.id, flip.key, true);
    expect(Boolean(tx(t.id).conditions[flip.key])).toBe(flip.value);
    expect(tx(t.id).aiAnswers!.find((p) => p.key === flip.key)!.state).toBe("confirmed");
    expect(tx(t.id).history.length).toBe(hist + 1);
    if (other) {
      A.decideAiAnswer(t.id, other.key, false);
      expect(tx(t.id).aiAnswers!.find((p) => p.key === other.key)!.state).toBe("dismissed");
      expect(Boolean(tx(t.id).conditions[other.key])).toBe(Boolean(t.conditions[other.key]));
    }
    // another agent can't confirm on Jordan's deal
    A.aiProposeAnswers(t.id);
    const again = tx(t.id).aiAnswers!.find((p) => p.state === "proposed");
    if (again) {
      as("agent-3");
      A.decideAiAnswer(t.id, again.key, true);
      expect(tx(t.id).aiAnswers!.find((p) => p.key === again.key)!.state).toBe("proposed");
    }
  });
});

describe("4b H: CDA draft with anomaly flags, approved by the funding admin", () => {
  const waiting = () => data().transactions.find((t) => t.scenario === "Approved, waiting on payout")!;

  it("drafts from the payout request under the licence and meters one call; the draft matches the funding page's figures", () => {
    const t = waiting();
    expect(t.funding).toBeTruthy();
    as("marcus");
    const before = calls("cda_draft");
    A.aiDraftCda(t.id);
    const d = tx(t.id).aiCdaDraft!;
    expect(d.state).toBe("draft");
    expect(d.simulated).toBe(true);
    expect(calls("cda_draft")).toBe(before + 1);
    expect(d.gross).toBeGreaterThan(0);
    expect(d.agentNet).toBeLessThan(d.gross);
    expect(tx(t.id).funding!.postedAt).toBeUndefined(); // drafting posts nothing
  });

  it("an agent can't draft; without the licence nothing drafts", () => {
    const t = waiting();
    as(t.agentId);
    A.aiDraftCda(t.id);
    expect(tx(t.id).aiCdaDraft).toBeUndefined();
    as("melissa");
    A.setLicense("aiReview", false);
    as("marcus");
    A.aiDraftCda(t.id);
    expect(tx(t.id).aiCdaDraft).toBeUndefined();
  });

  it("a blocking anomaly holds approval until it is checked and cleared; approval then posts through postCDA", () => {
    const t = waiting();
    as("marcus");
    A.aiDraftCda(t.id);
    const d = tx(t.id).aiCdaDraft!;
    const blocks = d.anomalies.filter((a) => a.severity === "block");
    if (blocks.length) {
      A.decideAiCda(t.id, true);
      expect(tx(t.id).funding!.postedAt).toBeUndefined();
      expect(tx(t.id).aiCdaDraft!.state).toBe("draft");
      for (const b of blocks) A.clearAiAnomaly(t.id, b.id);
      expect(tx(t.id).history.at(-1)!.text).toContain("checked and cleared");
    }
    A.decideAiCda(t.id, true);
    expect(tx(t.id).funding!.postedAt).toBeTruthy();
    expect(tx(t.id).aiCdaDraft!.state).toBe("approved");
    expect(tx(t.id).stages.find((s) => s.id === "funding")!.done).toBe(true);
  });

  it("discarding keeps the funding step open; the cap module's cut shows up as a flag when it applies", () => {
    const t = waiting();
    as("melissa");
    A.setCapTracking(true);
    as("marcus");
    A.aiDraftCda(t.id);
    const d = tx(t.id).aiCdaDraft!;
    expect(d.anomalies.some((a) => a.kind === "cap_remainder")).toBe(true);
    A.decideAiCda(t.id, false);
    expect(tx(t.id).aiCdaDraft!.state).toBe("discarded");
    expect(tx(t.id).funding!.postedAt).toBeUndefined();
  });

  it("a referral deduction with no referral party on the file is a blocking flag", () => {
    const t = waiting();
    as("marcus");
    A.aiDraftCda(t.id);
    const d = tx(t.id).aiCdaDraft!;
    const hasReferralLine = d.lines.some((l) => /referral/i.test(l.label));
    const hasParty = t.parties.some((p) => /referr/i.test(`${p.name} ${p.company ?? ""}`));
    expect(d.anomalies.some((a) => a.kind === "referral_no_party")).toBe(hasReferralLine && !hasParty);
  });
});

describe("4b critic fixes (R1–R18)", () => {
  const amendDeal = () => data().transactions.find((t) => t.scenario === "Amendment uploaded, closing date not confirmed")!;
  const waiting = () => data().transactions.find((t) => t.scenario === "Approved, waiting on payout")!;

  it("R1: a broker 'confirming' on a locked file changes nothing and the proposal stays open (returns false)", () => {
    const t = amendDeal();
    expect(t.locked).toBe(true);
    as("melissa");
    expect(A.decideAiAmendment(t.id, true)).toBe(false);
    expect(tx(t.id).aiAmendment?.state).toBe("proposed");
    expect(tx(t.id).closingCheck).toBeTruthy();
    as(t.agentId);
    expect(A.decideAiAmendment(t.id, true)).toBe(true);
    expect(tx(t.id).aiAmendment?.state).toBe("confirmed");
    expect(tx(t.id).changeRequests.some((c) => c.field === "closingDate" && c.state === "requested")).toBe(true);
  });

  it("R7: someone who doesn't work the deal can't confirm (an agent on another file, a reviewer)", () => {
    const t = amendDeal();
    const other = data().people.find((p) => p.role === "agent" && p.id !== t.agentId && !p.inactive)!;
    as(other.id);
    expect(A.decideAiAmendment(t.id, true)).toBe(false);
    as("priya");
    expect(A.decideAiAmendment(t.id, true)).toBe(false);
    expect(tx(t.id).aiAmendment?.state).toBe("proposed");
  });

  it("R2: bulk approval of an AI-cleared document carries the accepted-suggestion provenance", () => {
    const t = openDeal();
    as("jordan");
    for (const title of ["Seller's Disclosure Notice", "Survey", "Wire Fraud Notice", "HOA Addendum", "T-47 Affidavit", "Flood Disclosure", "Lead Paint Addendum"]) A.uploadDoc(t.id, null, title);
    const clear = data().documents.filter((d) => d.txId === t.id && d.aiPre?.verdict === "clear" && d.review === "on_file");
    expect(clear.length).toBeGreaterThan(0);
    as("priya");
    const n = A.bulkApproveDocs(clear.map((d) => d.id));
    expect(n).toBe(clear.length);
    for (const d of clear) {
      const after = data().documents.find((x) => x.id === d.id)!;
      expect(after.review).toBe("approved");
      expect(after.aiPre!.outcome?.how).toBe("accepted");
      expect(after.thread!.at(-1)!.text).toContain("AI-suggested, accepted by Priya Shah");
    }
  });

  it("R9: an amendment upload is one metered call; a second 'read answers' click with open proposals is not a call; the counters agree", () => {
    const t = openDeal();
    as("jordan");
    const before = calls();
    A.uploadDoc(t.id, null, "Amendment to Contract");
    expect(calls()).toBe(before + 1);
    expect(data().aiReviewsUsed).toBe(calls());
    A.uploadDoc(t.id, null, "Residential Purchase Contract");
    const c1 = calls();
    A.aiProposeAnswers(t.id);
    expect(calls()).toBe(c1 + 1);
    A.aiProposeAnswers(t.id);
    expect(calls()).toBe(c1 + 1);
    const open = tx(t.id).aiAnswers!.filter((p) => p.state === "proposed");
    expect(open.length).toBeGreaterThan(0);
    A.decideAiAnswer(t.id, open[0]!.key, false);
    const kept = tx(t.id).aiAnswers!.find((p) => p.key === open[0]!.key)!.state;
    expect(kept).toBe("dismissed");
  });

  it("R9: with Broker OS off (personal ownership) an upload spends no brokerage call", () => {
    const t = openDeal();
    as("jordan");
    A.setClient("personal");
    const before = calls();
    A.uploadDoc(t.id, null, "Seller's Disclosure Notice");
    expect(calls()).toBe(before);
    A.setClient("brokerage");
  });

  it("R4: proposals come from the document's extract, not the deal's answers; a lease gets no financing proposal", () => {
    const t = openDeal();
    as("jordan");
    A.uploadDoc(t.id, null, "Residential Purchase Contract, cash");
    const doc = data().documents.at(-1)!;
    expect(doc.extract?.financed?.value).toBe(false);
    A.setCondition(t.id, "financed", true); // the agent typed the opposite
    A.aiProposeAnswers(t.id);
    const p = tx(t.id).aiAnswers!.find((x) => x.key === "financed")!;
    expect(p.value).toBe(false);
    const src = data().documents.find((x) => x.id === p.docId)!;
    expect(src.txId).toBe(t.id);
    expect(src.extract?.financed?.value).toBe(false);
    const lease = data().transactions.find((x) => x.type === "lease" && x.agentId === "jordan" && x.status === "active" && x.lane === "none");
    if (lease) {
      A.uploadDoc(lease.id, null, "Residential Lease Agreement");
      A.aiProposeAnswers(lease.id);
      expect((tx(lease.id).aiAnswers ?? []).some((x) => x.key === "financed" || x.key === "manufactured")).toBe(false);
    }
  });

  // Run 9 (B): the payout request carries no price (it reads the file). The price flag now compares the file's price
  // with the signed amendment on the file, which the seed leaves $2,500 under the file.
  it("R5: the price flag compares the file's price with the signed amendment; R8: cleared flags stay on the record and discard needs funding rights", () => {
    const t = waiting();
    expect("requestedPrice" in t.funding!).toBe(false);
    expect(t.aiAmendment!.price).toBe(t.price - 2500);
    as(t.agentId);
    A.aiDraftCda(t.id);
    expect(tx(t.id).aiCdaDraft).toBeUndefined();
    as("marcus");
    A.aiDraftCda(t.id);
    const d = tx(t.id).aiCdaDraft!;
    const price = d.anomalies.find((a) => a.kind === "price_mismatch")!;
    expect(price.severity).toBe("block");
    expect(d.parties.length).toBe(t.parties.length);
    as(t.agentId);
    A.decideAiCda(t.id, false);
    expect(tx(t.id).aiCdaDraft!.state).toBe("draft");
    as("marcus");
    A.decideAiCda(t.id, true);
    expect(tx(t.id).funding!.postedAt).toBeUndefined();
    for (const a of d.anomalies.filter((x) => x.severity === "block")) A.clearAiAnomaly(t.id, a.id);
    const cleared = tx(t.id).aiCdaDraft!.anomalies.filter((a) => a.cleared);
    expect(cleared.length).toBe(d.anomalies.filter((x) => x.severity === "block").length);
    expect(tx(t.id).aiCdaDraft!.anomalies.length).toBe(d.anomalies.length); // nothing erased
    A.decideAiCda(t.id, true);
    expect(tx(t.id).funding!.postedAt).toBeTruthy();
    expect(tx(t.id).history.some((h) => /flags checked and cleared: .*Marcus Lee/.test(h.text))).toBe(true);
  });

  it("R5: the split flag fires when the agent record's plan disagrees with the cap plan the module holds", () => {
    const t = waiting();
    as("melissa");
    A.setCapTracking(true);
    const agent = data().people.find((p) => p.id === t.agentId)!;
    expect(agent.capPlan).toBeTruthy();
    // simulate a record mismatch in the store (the agent's plan string says 80/20, the cap plan takes 10%)
    getState().data.people.find((p) => p.id === t.agentId)!.plan = "80/20 split";
    as("marcus");
    A.aiDraftCda(t.id);
    expect(tx(t.id).aiCdaDraft!.anomalies.some((a) => a.kind === "split_plan")).toBe(true);
  });

  it("R17: a cleared suggestion the reviewer set aside is no longer sorted as cleared", () => {
    const rows = [
      { d: { id: "a", aiPre: { verdict: "clear", outcome: { how: "overridden" } } } },
      { d: { id: "b" } },
      { d: { id: "c", aiPre: { verdict: "clear" } } },
    ];
    expect(aiClearedFirst(rows, true).map((r) => r.d.id)).toEqual(["c", "b", "a"]);
  });
});
