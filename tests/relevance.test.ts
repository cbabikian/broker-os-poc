import { describe, expect, it } from "vitest";
import { FEATURES_P3 } from "../src/trace/features.p3";
import { assessRelevance, deployedOnCodeAlone, SOURCE_KIND } from "../src/trace/relevance";
import type { FeatureTrace } from "../src/trace/types";

const base = FEATURES_P3[0]!;
const make = (over: Partial<FeatureTrace>): FeatureTrace => ({ ...base, statusChange: undefined, ...over }) as FeatureTrace;

describe("evidence relevance, step 1", () => {
  it("every phase 3 feature has a question card, classified citations and a retrieval log", () => {
    expect(FEATURES_P3).toHaveLength(14);
    for (const f of FEATURES_P3) {
      expect(f.card, f.id).toBeDefined();
      expect(f.retrieval?.length, f.id).toBe(f.evidence.length);
      for (const c of f.evidence) expect(SOURCE_KIND[c.source], `${f.id} ${c.source}`).toBeDefined();
    }
  });

  it("read order is proven or unknown (rule A)", () => {
    for (const f of FEATURES_P3)
      for (const r of f.retrieval ?? []) {
        if (r.order !== "unknown") expect(r.proof, `${f.id} ${r.source}`).toMatch(/commit [0-9a-f]{7}/);
        else expect(r.proof).toBeUndefined();
      }
  });

  it("after the rules run, no status claims more than its evidence allows", () => {
    for (const f of FEATURES_P3) expect(assessRelevance(f)?.overclaim, f.id).toBe(false);
  });

  it("every status the rules changed records why", () => {
    for (const f of FEATURES_P3.filter((x) => x.statusChange)) expect(f.statusChange!.reason.length, f.id).toBeGreaterThan(20);
  });

  it("stakeholder testimony never grounds prevalence or commercial claims", () => {
    const f = make({
      status: "grounded",
      evidence: [{ source: "MELWS", shows: "x" }, { source: "DAN", shows: "y" }],
      card: { ...base.card!, claimType: "prevalence" },
    });
    expect(assessRelevance(f)?.status).toBe("design choice");
    expect(assessRelevance(f)?.overclaim).toBe(true);
  });

  it("two summaries of the same origin count once", () => {
    const f = make({
      evidence: [{ source: "SUPPORT", shows: "x" }, { source: "SUPPORT2", shows: "y" }],
      card: { ...base.card!, claimType: "prevalence" },
    });
    expect(assessRelevance(f)?.status).toBe("partial");
  });

  it("code at a commit grounds a capability claim on its own; code never grounds need", () => {
    const cap = make({ evidence: [{ source: "TW", loc: "transact-workflow@81dee35:Review.cs:10", shows: "x" }], card: { ...base.card!, claimType: "capability" } });
    expect(assessRelevance(cap)?.status).toBe("grounded");
    const need = make({ evidence: [{ source: "TW", loc: "transact-workflow@81dee35:Review.cs:10", shows: "x" }], card: { ...base.card!, claimType: "workflow" } });
    expect(assessRelevance(need)?.status).toBe("design choice");
  });

  it("no capability statement claims deployment on code alone (rule B)", () => {
    for (const f of FEATURES_P3) expect(deployedOnCodeAlone(f), f.id).toEqual([]);
    expect(deployedOnCodeAlone(make({ build: [{ need: "x", cls: "reuse", evidence: "Workspace has it (workspace-main funding)." }] }))).toEqual(["x"]);
  });

  it("critic reports are reference material, not evidence", () => {
    expect(SOURCE_KIND.CRITIC3).toBe("reference");
  });
});
