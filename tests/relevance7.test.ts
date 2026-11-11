/** Phase 7 trace: twelve story features under the evidence rules (lab run 7). */
import { describe, expect, it } from "vitest";
import { FEATURES } from "../src/trace/features";
import { FEATURES_7 } from "../src/trace/features.7";
import { FEATURE_IDS_7 } from "../src/trace/cards.7";

/** What the rules made of the judged citations on 2026-11-11 (lab run 7). Not what anyone hoped. */
const STATUS: Record<string, string> = {
  "corporate-page": "hypothesis",
  "guided-walks": "design choice",
  "walk-pay": "partial",
  "referral-production": "partial",
  "walk-rules": "grounded",
  "required-details": "partial",
  "start-file-deadline": "partial",
  "walk-people": "grounded",
  "setup-checklist": "design choice",
  "payouts-rename": "partial",
  "integrations-page": "grounded",
  "cap-default-on": "partial",
};

describe("phase 7 trace", () => {
  it("has one entry per card, with the status the rules gave it", () => {
    expect(FEATURES_7.map((f) => f.id).sort()).toEqual([...FEATURE_IDS_7].sort());
    for (const f of FEATURES_7) {
      expect(f.status, f.id).toBe(STATUS[f.id]);
      expect(f.card, f.id).toBeDefined();
      expect(f.traceRun).toBe("lab-7");
    }
  });
  it("every citation was judged in this run, read before its decision, and carries no excerpt or customer name", () => {
    for (const f of FEATURES_7) {
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        expect(c.judge?.run, `${f.id} ${c.loc}`).toBe("lab-7");
        expect(c.judge!.relevance, `${f.id} ${c.loc}`).toBeGreaterThanOrEqual(2);
        expect(c.judge!.faithful).toBe("Y");
        expect((c as { excerpt?: string }).excerpt).toBeUndefined();
        expect(`${c.shows} ${c.loc}`).not.toMatch(/Elizabeth|Kelli|Mike Glenn|Village/);
      }
      for (const r of f.retrieval ?? []) expect(r.order, `${f.id} ${r.loc}`).toBe("before");
    }
  });
  it("the payout word is shown with the customers' contradiction", () => {
    const f = FEATURES_7.find((x) => x.id === "payouts-rename")!;
    expect(f.against?.length).toBe(2);
  });
  it("features are unique across phases", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
