import { describe, expect, it } from "vitest";
import { FEATURES_P3 } from "../src/trace/features.p3";
import { assessRelevance, SOURCE_KIND } from "../src/trace/relevance";

describe("evidence relevance, step 1", () => {
  it("every phase 3 feature has a question card and a retrieval log", () => {
    for (const f of FEATURES_P3) {
      expect(f.card, f.id).toBeDefined();
      expect(f.retrieval?.length, f.id).toBe(f.evidence.length);
    }
  });

  it("no feature claims grounded unless the rules allow it", () => {
    const over = FEATURES_P3.filter((f) => assessRelevance(f)?.overclaim).map((f) => f.id);
    expect(over).toEqual([]);
  });

  it("stakeholder testimony never grounds prevalence or commercial claims", () => {
    const f = { ...FEATURES_P3[0], status: "grounded" as const, evidence: [{ source: "MELWS" as const, shows: "x" }, { source: "DAN" as const, shows: "y" }],
      card: { ...FEATURES_P3[0].card!, claimType: "prevalence" as const } };
    expect(assessRelevance(f)?.status).toBe("design choice");
    expect(assessRelevance(f)?.overclaim).toBe(true);
  });

  it("critic reports are reference material, not evidence", () => {
    expect(SOURCE_KIND.CRITIC3).toBe("reference");
  });
});
