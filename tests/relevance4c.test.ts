/**
 * Lab run 4c trace: every citation judged and faithful, every read logged, statuses set by the rules, no customer
 * names in the POC, the 4b statuses untouched, and no build note claiming deployment on code alone.
 */
import { describe, expect, it } from "vitest";
import { FEATURES_4B } from "../src/trace/features.4b";
import { FEATURES_4C } from "../src/trace/features.4c";
import { FEATURES } from "../src/trace/features";

describe("lab 4c trace", () => {
  it("five entries, each with a card, judged citations and a logged read order", () => {
    expect(FEATURES_4C.length).toBe(5);
    for (const f of FEATURES_4C) {
      expect(f.card).toBeDefined();
      const all = [...f.evidence, ...(f.against ?? [])];
      expect(all.length).toBeGreaterThan(0);
      for (const c of all) {
        expect(c.judge?.run).toBe("lab-4c");
        expect(c.judge?.faithful).toBe("Y");
        expect(c.judge?.sufficient).toBe("Y");
        expect(c.judge!.relevance).toBeGreaterThanOrEqual(2);
      }
      expect(f.retrieval!.length).toBe(all.length);
      for (const r of f.retrieval!) expect(["before", "after"]).toContain(r.order);
    }
  });

  it("28 citations, 24 read before the feature's first logged decision (the brief of 2026-11-07 counts as that for the first look)", () => {
    const rows = FEATURES_4C.flatMap((f) => f.retrieval ?? []);
    expect(rows.length).toBe(28);
    expect(rows.filter((r) => r.order === "before").length).toBe(24);
  });

  it("statuses come from the rules: the four deepenings are grounded or partial, discoverability is a design choice", () => {
    const by = Object.fromEntries(FEATURES_4C.map((f) => [f.id, f.status]));
    for (const id of ["ai-review-depth", "ai-amendment-depth", "ai-phase-depth", "ai-cda-depth"]) expect(["grounded", "partial"]).toContain(by[id]);
    expect(by["ai-discoverability"]).toBe("design choice");
  });

  it("carries no customer names in paraphrases or locators (rule 4) and says the output is recorded, not simulated", () => {
    const names = /Kelli|Janice|Eric Reed|Kathy|Roderick|Cory/;
    for (const f of FEATURES_4C) {
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        expect(c.shows).not.toMatch(names);
        expect(c.loc).not.toMatch(names);
      }
      if (f.id !== "ai-discoverability") expect(f.simulated).toMatch(/Recorded model output/);
    }
  });

  it("the 4b statuses did not move and the 4c ids are registered once", () => {
    const b4 = Object.fromEntries(FEATURES_4B.map((f) => [f.id, f.status]));
    for (const f of FEATURES.filter((x) => x.traceRun === "4b")) expect(f.status).toBe(b4[f.id]);
    const ids = FEATURES.filter((x) => x.traceRun === "lab-4c").map((x) => x.id);
    expect(new Set(ids).size).toBe(5);
  });
});
