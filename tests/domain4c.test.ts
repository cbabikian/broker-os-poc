/**
 * Lab run 4c domain tests: the recorded model output is replayed with every quote verified (rule 9), decisions
 * are a person's, metering is once per (flow, record, fixture version), and nothing writes the deal from the AI
 * alone. Same style as domain4b.test.ts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { amendmentReading, amendmentsOf, firstLook, phaseAnswers, proposedAnswers, reconciliation } from "../src/domain/ai4c";
import { getState, resetDemo } from "../src/domain/store";
import { PACKAGES, RUNS, quoteVerified } from "../src/fixtures/ai";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const calls = (kind?: string) => (data().aiCalls ?? []).filter((c) => !kind || c.kind === kind).length;

beforeEach(() => {
  resetDemo();
  as("priya");
  A.setClient("brokerage");
  A.setLicense("aiReview", true);
});

describe("4c fixtures: recorded model output, verified at the lines it cites", () => {
  it("six packages and 23 runs are loaded; the seed holds one deal per package on data version 10", () => {
    expect(PACKAGES.length).toBe(6);
    expect(RUNS.length).toBe(23);
    expect(data().version).toBe(10);
    for (const p of PACKAGES) {
      const t = tx(`tx-4c-${p.id}`);
      expect(t.aiPackageId).toBe(p.id);
      expect(data().documents.filter((d) => d.txId === t.id).length).toBe(p.documents.length);
    }
  });

  it("rule 9: every finding, term, source and check the fixtures hold quotes text that occurs at its lines", () => {
    let n = 0;
    for (const r of RUNS) {
      const o = r.output as never as Record<string, unknown>;
      const items: Array<{ region: unknown; quote: string }> = [];
      for (const f of (o["findings"] as Array<{ region: unknown; quote: string }> | undefined) ?? []) items.push(f);
      for (const f of (o["terms"] as Array<{ region: unknown; quote: string }> | undefined) ?? []) items.push(f);
      for (const f of (o["execution"] as Array<{ region: unknown; quote: string }> | undefined) ?? []) items.push(f);
      for (const a of (o["answers"] as Array<{ sources: Array<{ quote: string }> }> | undefined) ?? [])
        for (const s of a.sources) items.push({ region: s, quote: s.quote });
      for (const c of (o["checks"] as Array<{ source: { quote: string } }> | undefined) ?? []) items.push({ region: c.source, quote: c.source.quote });
      for (const it of items) {
        n++;
        expect(quoteVerified(r.package, it.region as never, it.quote)).toBe(true);
      }
      expect(r.dropped.length).toBe(0);
    }
    expect(n).toBeGreaterThan(150);
  });

  it("the control package produces no first-look findings; the planted package produces findings with page, lines and quote", () => {
    expect(firstLook(data(), tx("tx-4c-pkg-clean"))!.findings.length).toBe(0);
    const fl = firstLook(data(), tx("tx-4c-pkg-e1"))!;
    expect(fl.findings.length).toBeGreaterThanOrEqual(5);
    for (const f of fl.findings) {
      expect(f.region.lineStart).toBeGreaterThan(0);
      expect(f.quote.length).toBeGreaterThan(5);
      expect(f.doc).toBeDefined();
    }
    expect(fl.findings.some((f) => f.category === "missingInitials")).toBe(true);
    expect(fl.findings.some((f) => f.category === "unapprovedAlteration")).toBe(true);
  });
});

describe("4c E: the first look is decided by a reviewer, never by the AI", () => {
  it("meters once per record and fixture version; a second view is free", () => {
    const before = calls("first_look");
    A.meterAiView("tx-4c-pkg-e1", "E", "first_look");
    A.meterAiView("tx-4c-pkg-e1", "E", "first_look");
    expect(calls("first_look")).toBe(before + 1);
    A.setLicense("aiReview", false);
    A.meterAiView("tx-4c-pkg-clean", "E", "first_look");
    expect(calls("first_look")).toBe(before + 1);
  });

  it("the deal's agent cannot decide a finding; the reviewer accepting one rejects the document through the thread with AI provenance", () => {
    const t = tx("tx-4c-pkg-e1");
    const f = firstLook(data(), t)!.findings.find((x) => x.category === "missingInitials")!;
    as("agent-12");
    expect(A.decideFirstLookFinding(t.id, f.id, "accepted")).toBe(false);
    as("priya");
    expect(A.decideFirstLookFinding(t.id, f.id, "accepted", "send it back")).toBe(true);
    const doc = data().documents.find((d) => d.id === f.doc!.id)!;
    expect(doc.review).toBe("denied");
    expect(doc.thread!.at(-1)!.text).toMatch(/AI-suggested, accepted by Priya Shah/);
    expect(doc.thread!.at(-1)!.reason).toBe("missing_initials");
    expect(tx(t.id).aiDecisions!["E:" + f.id]!.how).toBe("accepted");
    // Decided once: a second decision on the same finding is refused.
    expect(A.decideFirstLookFinding(t.id, f.id, "dismissed")).toBe(false);
  });

  it("dismissing records the reviewer's call and leaves the document untouched", () => {
    const t = tx("tx-4c-pkg-e1");
    const f = firstLook(data(), t)!.findings.find((x) => x.category === "missingSignature")!;
    expect(A.decideFirstLookFinding(t.id, f.id, "dismissed", "signed copy is in the mail")).toBe(true);
    expect(data().documents.find((d) => d.id === f.doc!.id)!.review).toBe("on_file");
    expect(firstLook(data(), tx(t.id))!.open).toBe(firstLook(data(), t)!.findings.length - 1);
  });
});

describe("4c F: the amendment is read whole; confirming goes through the deal's own paths", () => {
  it("pkg-f1 has two amendments; the latest reading has terms, a chain entry and an execution finding", () => {
    const t = tx("tx-4c-pkg-f1");
    const ams = amendmentsOf(data(), t);
    expect(ams.length).toBe(2);
    const r = amendmentReading(data(), t, "pkg-f1-amend-2")!;
    expect(r.terms.map((x) => x.term).sort()).toEqual(["closingDate", "possession"]);
    expect(r.chain.length).toBeGreaterThan(0);
    expect(r.execution.length).toBeGreaterThan(0);
    expect(r.downstream.some((d) => d.from === "deal" && d.effect === "reviewDueDate")).toBe(true);
  });

  it("on a locked file, confirming the closing date raises a change request and never writes the deal directly; the G answers do not move", () => {
    as("agent-4");
    const t = tx("tx-4c-pkg-f1");
    const answersBefore = JSON.stringify(t.conditions);
    expect(A.confirmTerm(t.id, "pkg-f1-amend-2", "closingDate")).toBe(true);
    const after = tx(t.id);
    expect(after.closingDate).toBe(t.closingDate); // locked: not written
    expect(after.changeRequests.some((c) => c.field === "closingDate" && c.state === "requested" && c.to.startsWith("2027-01-12"))).toBe(true);
    expect(after.aiDecisions!["F:pkg-f1-amend-2:closingDate"]!.how).toBe("confirmed");
    expect(JSON.stringify(after.conditions)).toBe(answersBefore);
    // Confirmed once.
    expect(A.confirmTerm(t.id, "pkg-f1-amend-2", "closingDate")).toBe(false);
  });

  it("a stranger cannot confirm; a term with no field is recorded on the history only", () => {
    as("tomas"); // Houston reviewer, not on this San Antonio deal
    expect(A.confirmTerm("tx-4c-pkg-f1", "pkg-f1-amend-2", "possession")).toBe(false);
    as("agent-4");
    expect(A.confirmTerm("tx-4c-pkg-f1", "pkg-f1-amend-2", "possession")).toBe(true);
    expect(tx("tx-4c-pkg-f1").history.at(-1)!.text).toMatch(/possession/i);
  });

  it("on an unlocked file, confirming the new closing date writes it and the deal's funding/CDA figures are untouched", () => {
    as("agent-4");
    const t = tx("tx-4c-pkg-f2");
    expect(A.confirmTerm(t.id, "pkg-f2-amend-1", "closingDate")).toBe(true);
    expect(tx(t.id).closingDate!.startsWith("2026-12-19")).toBe(true);
    expect(tx(t.id).closingCheck).toBeUndefined();
  });
});

describe("4c G: answers come from the reading, consequences are shown, and the agent decides", () => {
  it("the stale financing answer on pkg-f2 gets a proposal to false with sources; re-reading keeps a confirmed answer", () => {
    as("agent-4");
    const t = tx("tx-4c-pkg-f2");
    expect(t.conditions.financed).toBe(true);
    A.readAnswers4c(t.id);
    const items = phaseAnswers(data(), tx(t.id), true);
    const fin = items.find((a) => a.key === "financed")!;
    expect(["proposed", "conflict"]).toContain(fin.state);
    expect(fin.sources.length).toBeGreaterThan(0);
    if (fin.state === "proposed") {
      expect(fin.value).toBe(false);
      expect(fin.removes.length).toBeGreaterThan(0); // financing-conditional items switch off
      A.decideAnswer4c(t.id, "financed", true);
      expect(tx(t.id).conditions.financed).toBe(false);
      expect(tx(t.id).aiAnswers4c!.find((a) => a.key === "financed")!.state).toBe("confirmed");
      A.readAnswers4c(t.id);
      expect(tx(t.id).aiAnswers4c!.find((a) => a.key === "financed")!.state).toBe("confirmed");
    }
  });

  it("noEvidence answers carry no value and cannot be confirmed; a locked file cannot be read", () => {
    const p = proposedAnswers(tx("tx-4c-pkg-g1"));
    const none = p.filter((a) => a.state === "noEvidence");
    expect(none.length).toBeGreaterThan(0);
    for (const a of none) expect(a.value).toBeNull();
    as("agent-8");
    A.readAnswers4c("tx-4c-pkg-g1"); // locked (approved): refused
    expect(tx("tx-4c-pkg-g1").aiAnswers4c).toBeUndefined();
  });
});

describe("4c H: reconciliation flags, never figures", () => {
  it("pkg-h1 disagrees on price, split and title company; the referral agrees; the admin can check a flag, an agent cannot", () => {
    const t = tx("tx-4c-pkg-h1");
    const rc = reconciliation(data(), t)!;
    const bad = rc.disagree.map((c) => c.fact);
    expect(bad).toEqual(expect.arrayContaining(["price", "split", "titleCompany"]));
    expect(rc.agree.some((c) => c.fact === "referral")).toBe(true);
    const price = rc.disagree.find((c) => c.fact === "price")!;
    as("agent-12");
    A.decideCheck(t.id, "price", price.source.documentId, price.source.lineStart, "checked");
    expect(tx(t.id).aiDecisions ?? {}).toEqual({});
    as("marcus");
    A.decideCheck(t.id, "price", price.source.documentId, price.source.lineStart, "checked", "request to be corrected");
    expect(reconciliation(data(), tx(t.id))!.disagree.find((c) => c.fact === "price")!.decision!.how).toBe("checked");
    // Nothing on the funding request or the CDA figures changed.
    expect(tx(t.id).funding!.requestedPrice).toBe(680000);
    expect(tx(t.id).price).toBe(672500);
  });
});

describe("4c I: scenario reset restores one deal's subtree only", () => {
  it("resetting pkg-e1 undoes its decisions and leaves another deal's decisions in place", () => {
    const e1 = tx("tx-4c-pkg-e1");
    const f = firstLook(data(), e1)!.findings[0]!;
    A.decideFirstLookFinding(e1.id, f.id, "dismissed");
    as("marcus");
    const h1 = tx("tx-4c-pkg-h1");
    const c = reconciliation(data(), h1)!.disagree[0]!;
    A.decideCheck(h1.id, c.fact, c.source.documentId, c.source.lineStart, "checked");
    A.resetScenario(e1.id);
    expect(tx(e1.id).aiDecisions).toBeUndefined();
    expect(Object.keys(tx(h1.id).aiDecisions ?? {}).length).toBe(1);
    expect(data().documents.filter((d) => d.txId === e1.id).length).toBe(6);
  });
});
