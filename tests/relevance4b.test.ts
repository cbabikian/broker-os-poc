import { describe, expect, it } from "vitest";
import { FEATURES_4B } from "../src/trace/features.4b";
import { FEATURES_4A } from "../src/trace/features.4a";
import { CARDS_4B } from "../src/trace/cards.4b";
import { assessRelevance, SOURCE_KIND } from "../src/trace/relevance";

const FLOWS = ["ai-prereview", "ai-amendment", "ai-phase-answers", "ai-cda-draft"];
const QUESTIONS = ["ai-pay", "ai-time-saved"];

describe("phase 4b trace (4b-brief rules 1–7, 9)", () => {
  it("has the four AI flows and the two D6 evidence questions, each with a card written before retrieval", () => {
    expect(FEATURES_4B.map((f) => f.id).sort()).toEqual([...FLOWS, ...QUESTIONS].sort());
    for (const f of FEATURES_4B) {
      expect(f.card, f.id).toEqual(CARDS_4B[f.id]!.card);
      expect(f.traceRun).toBe("4b");
      expect(f.newIn4b).toBe(true);
      expect(f.newIn4a).toBeFalsy();
    }
  });

  it("every flow is labelled simulated and says which 4a / phase 3 feature it deepens (rule 9)", () => {
    const ids = new Set(FEATURES_4A.map((f) => f.id).concat(FEATURES_4B.map((f) => f.id), ["ai-metering"]));
    for (const f of FEATURES_4B) {
      if (FLOWS.includes(f.id)) expect(f.simulated, f.id).toMatch(/no model/);
      for (const d of f.deepens ?? []) expect(ids.has(d), `${f.id} deepens ${d}`).toBe(true);
    }
  });

  it("every citation has a logged read; all but the two re-opened transcript reads are before the decision (rule 2)", () => {
    let after = 0;
    for (const f of FEATURES_4B) {
      const n = f.evidence.length + (f.against?.length ?? 0);
      expect(f.retrieval?.length, f.id).toBe(n);
      for (const r of f.retrieval ?? []) {
        expect(r.order, `${f.id} ${r.source} ${r.loc}`).not.toBe("unknown");
        expect(r.proof, `${f.id} ${r.source}`).toMatch(/2026-11-06\.jsonl:\d+/);
        if (r.order === "after") after++;
      }
    }
    expect(after).toBe(2);
  });

  it("every citation was judged before commit and passes pass 2; none is below relevance 2 (rule 7)", () => {
    for (const f of FEATURES_4B)
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        expect(c.judge, `${f.id} ${c.source} ${c.loc}`).toBeDefined();
        expect(c.judge!.run).toBe("4b");
        expect(c.judge!.faithful, `${f.id} #${c.judge!.id}`).toBe("Y");
        expect(c.judge!.sufficient, `${f.id} #${c.judge!.id}`).toBe("Y");
        expect(c.judge!.relevance, `${f.id} #${c.judge!.id}`).toBeGreaterThanOrEqual(2);
        expect(SOURCE_KIND[c.source]).toBeDefined();
      }
  });

  it("keeps paraphrase and locator only: no quote over 15 words and no customer names (rule 4)", () => {
    const names = /\b(Kelli|Janice|Kathy|Jessica|Roderick|Cory|Eric Reed)\b/;
    for (const f of FEATURES_4B)
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        const quoted = c.shows.match(/"([^"]{40,})"/);
        if (quoted) expect(quoted[1]!.split(/\s+/).length, c.shows).toBeLessThanOrEqual(15);
        expect(c.shows).not.toMatch(names);
        expect(c.loc ?? "").not.toMatch(names);
      }
  });

  it("cites no feedback 'AI/automation' row or support 'AI' hit as AI demand (rule 6, re-analysis exclusion)", () => {
    for (const f of FEATURES_4B)
      for (const c of f.evidence) {
        if (c.source === "FEEDBACK") expect(c.shows).not.toMatch(/AI\/automation|automation rows? (show|support)/i);
        expect(c.source).not.toBe("SUPPORT");
      }
  });

  it("statuses come from the rules: the D6 questions are hypotheses (no customer source), not design choices", () => {
    for (const f of FEATURES_4B) expect(assessRelevance(f)?.overclaim, f.id).toBe(false);
    const by = Object.fromEntries(FEATURES_4B.map((f) => [f.id, f.status]));
    // One origin (gong-calls, rep behaviour) contradicts a commercial claim: below the two-origin bar (critic R3).
    expect(by["ai-pay"]).toBe("hypothesis");
    expect(by["ai-amendment"]).toBe("grounded");
    expect(by["ai-prereview"]).toBe("partial"); // the VRS operations lead contradicts
    expect(by["ai-time-saved"]).toBe("hypothesis"); // on-card sources show the job; none grounds the claim
  });
});
