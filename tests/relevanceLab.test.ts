/**
 * Lab run 4a-exploratory trace: the four hypothesis features under the 4a rules, and the baseline left alone.
 */
import { describe, expect, it } from "vitest";
import { FEATURES_4A } from "../src/trace/features.4a";
import { FEATURES_LAB } from "../src/trace/features.lab";
import { CARDS_LAB } from "../src/trace/cards.lab";
import { assessRelevance, deployedOnCodeAlone } from "../src/trace/relevance";

/** 4a statuses as rated by Dan on 2026-11-06 (4a-results.md). The lab run must not move any of them. */
const BASELINE: Record<string, string> = {
  "pre-review": "partial", "bulk-approve": "design choice", "review-thread": "grounded", "closing-check": "grounded",
  "file-lock": "partial", "broker-checklist": "partial", "dual-agency": "partial", "cda-generation": "grounded",
  "offboard-deals": "grounded", "associate-reports": "grounded", "training-record": "grounded", "hr-notes": "design choice",
  prequal: "design choice", community: "partial", "checklist-rules": "grounded", "checklist-import": "grounded",
  "reviewer-roles": "grounded", "cap-tracking": "grounded",
};

describe("lab 4a-exploratory trace (hypothesis quota)", () => {
  it("builds at least three hypotheses, each with its problem, mechanism, non-leading validation question and segment", () => {
    expect(FEATURES_LAB.length).toBeGreaterThanOrEqual(3);
    for (const f of FEATURES_LAB) {
      expect(f.status, f.id).toBe("hypothesis");
      expect(f.hypothesis, f.id).toBeDefined();
      const h = f.hypothesis!;
      for (const k of ["problem", "mechanism", "validationQuestion", "segment"] as const) expect(h[k].length, `${f.id}.${k}`).toBeGreaterThan(20);
      // Non-leading: the question never names the feature or asks whether they'd want / use it.
      expect(h.validationQuestion, f.id).not.toMatch(/would you (want|use|like)|standing waiver|next action|nudge|assign/i);
      expect(f.card, f.id).toBeDefined();
      expect(f.traceRun).toBe("lab-4a-exploratory");
    }
  });

  it("every hypothesis cites problem evidence judged relevance ≥ 2 from an evidence-kind source, every citation faithful", () => {
    for (const f of FEATURES_LAB) {
      const cits = [...f.evidence, ...(f.against ?? [])];
      expect(cits.length, f.id).toBeGreaterThan(0);
      for (const c of cits) {
        expect(c.judge, `${f.id} ${c.source} ${c.loc}`).toBeDefined();
        expect(c.judge!.relevance, `${f.id} ${c.loc}`).toBeGreaterThanOrEqual(2);
        expect(c.judge!.faithful).toBe("Y");
        expect(c.judge!.sufficient).toBe("Y");
        expect(c.judge!.run).toBe("lab-4a-exploratory");
      }
      expect(cits.some((c) => c.judge!.relevance >= 2 && c.source !== "DAN" && c.source !== "MELWS"), f.id).toBe(true);
    }
  });

  it("status is hypothesis by construction, and the rules' own verdict is recorded", () => {
    for (const f of FEATURES_LAB) {
      expect(f.statusChange?.to).toBe("hypothesis");
      // lab/4c: 4b's R3 rule (merged) labels a claim with on-card citations but no supporting source "hypothesis"
      // instead of "design choice", so review-load's rules-alone verdict moved with the merge, not with a dial.
      expect(f.statusChange?.reason).toMatch(/Rules alone would say (grounded|partial|design choice|hypothesis)/);
      expect(assessRelevance(f)).not.toBeNull();
    }
  });

  it("every citation has a logged read, 19 of 21 before the decision and 2 re-opened after it", () => {
    const reads = FEATURES_LAB.flatMap((f) => f.retrieval ?? []);
    expect(reads).toHaveLength(21);
    expect(reads.filter((r) => r.order === "before")).toHaveLength(19);
    expect(reads.filter((r) => r.order === "after")).toHaveLength(2);
    expect(reads.filter((r) => r.order === "unknown")).toHaveLength(0);
    for (const r of reads) if (r.order !== "unknown") expect(r.proof).toMatch(/Read log/);
  });

  it("carries no customer names in paraphrases or locators (rule 4)", () => {
    const names = /Kelli|Lawler|Lauren|Jessica|Bianca|Loni|Lisa|Angie|Angela|Roderick|Chris\b|Natalia|Luxe|Horizon|Upstate|Compass|William Wright|Cooley|O'Brien|Signature Elite|River's Edge|W and Partners/;
    for (const f of FEATURES_LAB) for (const c of [...f.evidence, ...(f.against ?? [])]) {
      expect(c.shows, `${f.id} shows`).not.toMatch(names);
      expect(c.loc ?? "", `${f.id} loc`).not.toMatch(names);
    }
  });

  it("the baseline 4a statuses did not move", () => {
    for (const f of FEATURES_4A) expect(f.status, f.id).toBe(BASELINE[f.id]);
    expect(Object.keys(CARDS_LAB).every((id) => !FEATURES_4A.some((f) => f.id === id))).toBe(true);
  });

  it("no build note claims deployment on code alone", () => {
    for (const f of FEATURES_LAB) expect(deployedOnCodeAlone(f), f.id).toEqual([]);
  });
});
