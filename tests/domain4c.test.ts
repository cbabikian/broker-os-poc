/**
 * Lab run 4c domain tests: the recorded model output is replayed with every quote verified (rule 9), decisions
 * are a person's, metering is once per (flow, record, fixture version), and nothing writes the deal from the AI
 * alone. Same style as domain4b.test.ts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { amendmentReading, amendmentsOf, firstLook, phaseAnswers, proposedAnswers, reconciliation } from "../src/domain/ai4c";
import { getState, resetDemo } from "../src/domain/store";
import { createHash } from "node:crypto";
import { PACKAGES, RUNS, quoteVerified, type PkgDocument } from "../src/fixtures/ai";

/** Same hash as scripts/freeze-ai-runs.py: sha256 over "n:line" per line, newline-joined, first 16 hex chars. */
const docHash = (d: PkgDocument) =>
  createHash("sha256").update(d.pages.flatMap((p) => p.lines.map((l) => `${p.n}:${l}`)).join("\n"), "utf8").digest("hex").slice(0, 16);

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
    expect(data().version).toBeGreaterThanOrEqual(10); // phase 5 bumps it to 11
    for (const p of PACKAGES) {
      const t = tx(`tx-4c-${p.id}`);
      expect(t.aiPackageId).toBe(p.id);
      // Run 9 (B): one DocFile per fixture document, plus the generated payout request on the deals that have one
      // (it used to be the package's agent-prepared sheet; that sheet is now an ordinary uploaded document).
      expect(data().documents.filter((d) => d.txId === t.id && !d.generated).length).toBe(p.documents.length);
      expect(data().documents.filter((d) => d.txId === t.id && d.generated).length).toBe(t.funding ? 1 : 0);
    }
  });

  it("rule 9: every finding, term, source and check the fixtures hold quotes text that occurs at its lines", () => {
    let n = 0;
    for (const r of RUNS) {
      const o = r.output as never as Record<string, unknown>;
      const items: Array<{ region: unknown; quote: string }> = [];
      for (const f of (o["findings"] as Array<{ region: unknown; quote: string; comparedWith?: { quote: string } | null }> | undefined) ?? []) {
        items.push(f);
        if (f.comparedWith) items.push({ region: f.comparedWith, quote: f.comparedWith.quote });
      }
      for (const f of (o["terms"] as Array<{ region: unknown; quote: string }> | undefined) ?? []) items.push(f);
      for (const f of (o["execution"] as Array<{ region: unknown; quote: string }> | undefined) ?? []) items.push(f);
      for (const c of (o["chain"] as Array<{ region: unknown; quote: string; comparedWith?: { quote: string } }> | undefined) ?? []) {
        items.push(c);
        if (c.comparedWith) items.push({ region: c.comparedWith, quote: c.comparedWith.quote });
      }
      for (const u of (o["unchanged"] as Array<{ region?: unknown; quote?: string }> | undefined) ?? []) if (u.region && u.quote) items.push({ region: u.region, quote: u.quote });
      for (const a of (o["answers"] as Array<{ sources: Array<{ quote: string }> }> | undefined) ?? [])
        for (const s of a.sources) items.push({ region: s, quote: s.quote });
      for (const c of (o["checks"] as Array<{ source: { quote: string } }> | undefined) ?? []) items.push({ region: c.source, quote: c.source.quote });
      for (const it of items) {
        n++;
        expect(quoteVerified(r.package, it.region as never, it.quote)).toBe(true);
      }
      // Critic X11: drops are reported, not forbidden (a forbidden drop would push towards re-running until clean).
      if (r.dropped.length) console.info(`${r.run}: ${r.dropped.length} dropped by the freezer`);
      // Critic X11 / P16: the documents have not changed since the model ran.
      const pkg = PACKAGES.find((p) => p.id === r.package)!;
      for (const d of pkg.documents) expect(r.docHash[d.id], `${r.run} ${d.id}`).toBe(docHash(d));
    }
    expect(n).toBeGreaterThan(150);
  });

  it("the control package produces no first-look findings; the planted package produces findings with page, lines and quote", () => {
    // The control's E run found nothing; the one item in its first look is the F run's execution note on the clean amendment (critic X12).
    const clean = firstLook(data(), tx("tx-4c-pkg-clean"))!;
    expect(clean.findings.filter((f) => !f.id.startsWith("F:")).length).toBe(0);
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
    expect(A.decideFirstLookFinding(t.id, f.id, "accepted")).toBeNull();
    as("priya");
    expect(A.decideFirstLookFinding(t.id, f.id, "accepted", "send it back")).toBe("rejected");
    const doc = data().documents.find((d) => d.id === f.doc!.id)!;
    expect(doc.review).toBe("denied");
    expect(doc.thread!.at(-1)!.text).toMatch(/AI-suggested, accepted by Priya Shah/);
    expect(doc.thread!.at(-1)!.reason).toBe("missing_initials");
    expect(tx(t.id).aiDecisions!["E:" + f.id]!.how).toBe("accepted");
    // Decided once: a second decision on the same finding is refused.
    expect(A.decideFirstLookFinding(t.id, f.id, "dismissed")).toBeNull();
  });

  it("dismissing records the reviewer's call and leaves the document untouched", () => {
    const t = tx("tx-4c-pkg-e1");
    const f = firstLook(data(), t)!.findings.find((x) => x.category === "missingSignature")!;
    expect(A.decideFirstLookFinding(t.id, f.id, "dismissed", "signed copy is in the mail")).toBe("recorded");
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

  it("a stranger cannot confirm; a term with no field cannot be confirmed, only noted (critic X3); a superseded term cannot be confirmed (X7)", () => {
    as("tomas"); // Houston reviewer, not on this San Antonio deal
    expect(A.confirmTerm("tx-4c-pkg-f1", "pkg-f1-amend-2", "closingDate")).toBe(false);
    as("agent-4");
    expect(A.confirmTerm("tx-4c-pkg-f1", "pkg-f1-amend-2", "possession")).toBe(false);
    A.noteTerm("tx-4c-pkg-f1", "pkg-f1-amend-2", "possession");
    expect(tx("tx-4c-pkg-f1").aiDecisions!["F:pkg-f1-amend-2:possession"]!.how).toBe("acknowledged");
    expect(tx("tx-4c-pkg-f1").history.some((h) => /possession/i.test(h.text))).toBe(false); // nothing written to the record
    // Amendment 1's closing date was superseded by Amendment 2: history, not a to-do.
    const r1 = amendmentReading(data(), tx("tx-4c-pkg-f1"), "pkg-f1-amend-1")!;
    expect(r1.terms.find((x) => x.term === "closingDate")!.supersededBy).toBe("pkg-f1-amend-2");
    expect(A.confirmTerm("tx-4c-pkg-f1", "pkg-f1-amend-1", "closingDate")).toBe(false);
    expect(tx("tx-4c-pkg-f1").changeRequests.length).toBe(0);
  });

  it("acknowledging a reading and dismissing a term record who and when, and only once", () => {
    as("agent-4");
    A.acknowledgeReading("tx-4c-pkg-f1", "pkg-f1-amend-2");
    expect(tx("tx-4c-pkg-f1").aiReadings!["pkg-f1-amend-2"]!.by).toBe("agent-4");
    A.dismissTerm("tx-4c-pkg-f1", "pkg-f1-amend-2", "closingDate", "typo in the amendment");
    expect(tx("tx-4c-pkg-f1").aiDecisions!["F:pkg-f1-amend-2:closingDate"]!.how).toBe("dismissed");
    expect(A.confirmTerm("tx-4c-pkg-f1", "pkg-f1-amend-2", "closingDate")).toBe(false);
  });

  it("on an unlocked file, confirming the new closing date writes it and clears the closing check; nothing else on the deal moves", () => {
    as("agent-4");
    const t = tx("tx-4c-pkg-f2");
    const before = JSON.stringify({ price: t.price, conditions: t.conditions, funding: t.funding ?? null });
    expect(A.confirmTerm(t.id, "pkg-f2-amend-1", "closingDate")).toBe(true);
    expect(tx(t.id).closingDate!.startsWith("2026-12-19")).toBe(true);
    expect(tx(t.id).closingCheck).toBeUndefined();
    expect(JSON.stringify({ price: tx(t.id).price, conditions: tx(t.id).conditions, funding: tx(t.id).funding ?? null })).toBe(before);
  });
});

describe("4c G: answers come from the reading, consequences are shown, and the agent decides", () => {
  it("pkg-f2: the recorded reading shows financing as a conflict (contract vs amendment) with both sources; conflicts cannot be confirmed, only dismissed", () => {
    as("agent-4");
    const t = tx("tx-4c-pkg-f2");
    expect(t.conditions.financed).toBe(true);
    A.readAnswers4c(t.id);
    const fin = phaseAnswers(data(), tx(t.id), true).find((a) => a.key === "financed")!;
    expect(fin.state).toBe("conflict");
    expect(fin.sources.length).toBeGreaterThanOrEqual(2);
    A.decideAnswer4c(t.id, "financed", true); // a conflict has no value to confirm
    expect(tx(t.id).conditions.financed).toBe(true);
    expect(tx(t.id).aiAnswers4c!.find((a) => a.key === "financed")!.state).toBe("conflict");
    A.decideAnswer4c(t.id, "financed", false);
    expect(tx(t.id).aiAnswers4c!.find((a) => a.key === "financed")!.state).toBe("dismissed");
  });

  it("a proposal that differs from the typed answer shows its consequence; confirming applies it through setCondition and re-reading keeps it (critic X10)", () => {
    as("agent-4");
    const t = tx("tx-4c-pkg-f2");
    A.setCondition(t.id, "hoa", true); // type a wrong answer: the documents say no owners' association
    A.readAnswers4c(t.id);
    const hoa = phaseAnswers(data(), tx(t.id), true).find((a) => a.key === "hoa")!;
    expect(hoa.state).toBe("proposed");
    expect(hoa.value).toBe(false);
    expect(hoa.current).toBe(true);
    expect(hoa.removes.length).toBeGreaterThan(0); // the HOA addendum item switches off
    A.decideAnswer4c(t.id, "hoa", true);
    expect(tx(t.id).conditions.hoa).toBe(false);
    expect(tx(t.id).aiAnswers4c!.find((a) => a.key === "hoa")!.state).toBe("confirmed");
    A.readAnswers4c(t.id);
    expect(tx(t.id).aiAnswers4c!.find((a) => a.key === "hoa")!.state).toBe("confirmed");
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
    // Nothing on the file or the payout request changed. Run 9 (B): the request carries no price of its own; the
    // stale figure is the file's ($680,000, where Amendment 1 says $672,500).
    expect("requestedPrice" in tx(t.id).funding!).toBe(false);
    expect("requestedSplit" in tx(t.id).funding!).toBe(false);
    expect(tx(t.id).price).toBe(680000);
  });

  it("the other side of every check is the record's (the file, the plan), and agreement is computed in code (critic X2)", () => {
    const t = tx("tx-4c-pkg-h1");
    const price = reconciliation(data(), t)!.disagree.find((c) => c.fact === "price")!;
    expect(price.requestValue).toBe("$680,000");
    expect(price.sideLabel).toBe("File says");
    // Run 9 (B): a price on the request is not read at all; only the file's price is compared.
    const typed = { ...t, funding: { ...t.funding!, requestedPrice: 672500 } as typeof t.funding };
    expect(reconciliation(data(), typed)!.disagree.some((c) => c.fact === "price")).toBe(true);
    // Update the file: the same recorded reading now agrees, without any new model run.
    const fixed = { ...t, price: 672500 };
    const rc = reconciliation(data(), fixed)!;
    expect(rc.agree.some((c) => c.fact === "price")).toBe(true);
    expect(rc.disagree.some((c) => c.fact === "price")).toBe(false);
    // The split compares the documents (an uploaded commission sheet at 80/20) with the agent's plan on record.
    const split = reconciliation(data(), t)!.disagree.find((c) => c.fact === "split")!;
    expect(split.requestValue).toBe("70/30 split");
    expect(split.sideLabel).toBe("Plan on record");
    expect(split.documentValue).toMatch(/80\/20/);
  });
});

describe("4c E: accepting a finding acts on its subject (critic X6)", () => {
  it("a deal-record finding creates a task for the agent and rejects no document; an absent-document finding creates a task too", () => {
    as("tomas");
    const t = tx("tx-4c-pkg-g1");
    const fl = firstLook(data(), t)!;
    const rec = fl.findings.find((f) => f.subject === "record");
    const abs = fl.findings.find((f) => f.subject === "absent");
    expect(rec).toBeDefined();
    expect(abs).toBeDefined();
    const docsBefore = JSON.stringify(data().documents.filter((d) => d.txId === t.id).map((d) => d.review));
    expect(A.decideFirstLookFinding(t.id, rec!.id, "accepted")).toBe("task");
    expect(A.decideFirstLookFinding(t.id, abs!.id, "accepted")).toBe("task");
    expect(JSON.stringify(data().documents.filter((d) => d.txId === t.id).map((d) => d.review))).toBe(docsBefore);
    const tasks = data().tasks.filter((x) => x.txId === t.id && x.assigneeId === t.agentId && x.source === "review");
    expect(tasks.length).toBe(2);
    expect(tasks.some((x) => /Re-check the typed answers/.test(x.title))).toBe(true);
    expect(tasks.some((x) => /Missing from the file/.test(x.title))).toBe(true);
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
