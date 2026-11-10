/**
 * Phase 5 trace: the seven onboarding features under the evidence rules, the earlier phases left alone, and the
 * scenarios pointing at seeded records.
 */
import { describe, expect, it } from "vitest";
import { FEATURES } from "../src/trace/features";
import { FEATURES_5 } from "../src/trace/features.5";
import { FEATURE_IDS_5 } from "../src/trace/cards.5";
import { deployedOnCodeAlone } from "../src/trace/relevance";
import { ONB_SCENARIOS } from "../src/features/lwa/scenarios";
import { buildSeed } from "../src/domain/seed";
import { SSO_PRESETS } from "../src/domain/seed.5";

/** What the rules made of the judged citations on 2026-11-09 (lab run 5). Not what anyone hoped. */
const STATUS: Record<string, string> = {
  "user-setup-invite": "partial",
  "invite-landing": "partial",
  "self-signup": "design choice",
  "recovery-contact": "grounded",
  "sso-auto-create": "partial",
  "migration-auto-create": "grounded",
  "client-view-all": "grounded",
};

describe("phase 5 trace", () => {
  it("has one entry per card, with the status the rules gave it", () => {
    expect(FEATURES_5.map((f) => f.id).sort()).toEqual([...FEATURE_IDS_5].sort());
    for (const f of FEATURES_5) {
      expect(f.status, f.id).toBe(STATUS[f.id]);
      expect(f.card, f.id).toBeDefined();
      expect(f.traceRun).toBe("lab-5");
      expect(f.simulated).toMatch(/Simulated identity/);
    }
  });
  it("every citation is judged, relevant (≥ 2), faithful and sufficient; 24 in all", () => {
    const cits = FEATURES_5.flatMap((f) => [...f.evidence, ...(f.against ?? [])]);
    expect(cits).toHaveLength(24);
    for (const c of cits) {
      expect(c.judge?.run).toBe("lab-5");
      expect(c.judge!.relevance).toBeGreaterThanOrEqual(2);
      expect(c.judge!.faithful).toBe("Y");
      expect(c.judge!.sufficient).toBe("Y");
    }
  });
  it("every citation has a logged read: 18 before the decision, 6 re-opened after it, none unknown", () => {
    const reads = FEATURES_5.flatMap((f) => f.retrieval ?? []);
    expect(reads).toHaveLength(24);
    expect(reads.filter((r) => r.order === "before")).toHaveLength(18);
    expect(reads.filter((r) => r.order === "after")).toHaveLength(6);
  });
  it("carries no customer or person names in paraphrases or locators, and no long quotes", () => {
    const names = /Kelli|Lawler|Lauren|Jessica|Bianca|Loni|Lisa|Angie|Angela|Roderick|Natalia|Luxe|Horizon|Upstate|Compass|William Wright|Resides|RE\/MAX|Keller|Coldwell|Century 21/;
    for (const f of FEATURES_5)
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        expect(c.shows, f.id).not.toMatch(names);
        expect(c.loc ?? "", f.id).not.toMatch(names);
        for (const q of c.shows.match(/"[^"]+"/g) ?? []) expect(q.split(/\s+/).length, q).toBeLessThanOrEqual(15);
      }
  });
  it("no build note claims the need from code alone; ids don't collide with earlier phases", () => {
    for (const f of FEATURES_5) expect(deployedOnCodeAlone(f), f.id).toEqual([]);
    expect(new Set(FEATURES.map((f) => f.id)).size).toBe(FEATURES.length);
  });
  it("every scenario names a traced feature and starts from a seeded record", () => {
    const d = buildSeed();
    expect(ONB_SCENARIOS.length).toBeGreaterThanOrEqual(12);
    for (const id of FEATURE_IDS_5) expect(ONB_SCENARIOS.some((s) => s.feature === id), id).toBe(true);
    for (const s of ONB_SCENARIOS) {
      if (s.persona) expect(d.people.some((p) => p.id === s.persona), s.id).toBe(true);
      if (s.signInAs) expect(d.lwa!.accounts.some((a) => a.email === s.signInAs), s.id).toBe(true);
      if (s.start.to !== "/lwa") continue;
      const q = s.start.search;
      if (q.i) expect(d.lwa!.invitations.find((i) => i.id === q.i)?.mailToken, s.id).toBe(q.t);
      if (q.idp) expect(d.lwa!.idps.some((i) => i.id === q.idp), s.id).toBe(true);
      if (q.p) expect(SSO_PRESETS.some((p) => p.id === q.p && p.idpId === q.idp), s.id).toBe(true);
    }
  });
});
