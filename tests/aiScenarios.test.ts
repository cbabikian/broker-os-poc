/**
 * 4c (I): every scripted scenario's promise holds in the recorded fixtures, so the demo never says the AI will find
 * something it did not. Also: at least two scenarios per flow, every scenario's deal and persona exist.
 */
import { describe, expect, it } from "vitest";
import { amendmentReading, firstLook, phaseAnswers, reconciliation } from "../src/domain/ai4c";
import { buildSeed } from "../src/domain/seed";
import { SCENARIOS } from "../src/features/ai/scenarios";

const d = buildSeed();
const tx = (id: string) => d.transactions.find((t) => t.id === id)!;

describe("4c scenarios keep their promises", () => {
  it("at least two scenarios per flow, on seeded deals, as seeded people", () => {
    for (const flow of ["E", "F", "G", "H"]) expect(SCENARIOS.filter((s) => s.flow === flow).length).toBeGreaterThanOrEqual(2);
    for (const s of SCENARIOS) {
      expect(tx(s.txId), s.id).toBeDefined();
      expect(d.people.some((p) => p.id === s.persona), s.id).toBe(true);
      expect(s.check.length, s.id).toBeGreaterThan(0);
    }
  });

  for (const s of SCENARIOS)
    it(`${s.id}: ${s.title}`, () => {
      const t = tx(s.txId);
      for (const c of s.check) {
        if (c.kind === "E-category") {
          const fl = firstLook(d, t)!;
          expect(fl.findings.some((f) => f.category === c.category && (!c.documentId || f.documentId === c.documentId)), JSON.stringify(c)).toBe(true);
        } else if (c.kind === "E-clean") {
          // The E run found nothing; the F run's execution note on the clean amendment is shown under execution (critic X12).
          expect(firstLook(d, t)!.findings.filter((f) => !f.id.startsWith("F:")).length).toBe(0);
        } else if (c.kind === "F-term") {
          const r = amendmentReading(d, t, c.amendmentId)!;
          const term = r.terms.find((x) => x.term === c.term);
          expect(term, JSON.stringify(c)).toBeDefined();
          if (c.toIncludes) expect(term!.to).toContain(c.toIncludes);
        } else if (c.kind === "F-chain") {
          expect(amendmentReading(d, t, c.amendmentId)!.chain.some((x) => x.kind === c.chain), JSON.stringify(c)).toBe(true);
        } else if (c.kind === "F-execution") {
          expect(amendmentReading(d, t, c.amendmentId)!.execution.length, JSON.stringify(c)).toBeGreaterThan(0);
        } else if (c.kind === "G-state") {
          // What the Details panel renders on this file (locked files show the recorded reading read-only: critic X1).
          const a = phaseAnswers(d, t, true).find((x) => x.key === c.key)!;
          expect(a.state, JSON.stringify(c)).toBe(c.state);
          if (c.value !== undefined) expect(a.value).toBe(c.value);
        } else if (c.kind === "H-disagree") {
          expect(reconciliation(d, t)!.disagree.some((x) => x.fact === c.fact), JSON.stringify(c)).toBe(true);
        } else if (c.kind === "H-agree") {
          expect(reconciliation(d, t)!.agree.some((x) => x.fact === c.fact), JSON.stringify(c)).toBe(true);
        }
      }
    });
});
