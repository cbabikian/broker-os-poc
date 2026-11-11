/**
 * Phase 6 trace: the eight access features under the evidence rules, and the walks pointing at seeded records.
 */
import { describe, expect, it } from "vitest";
import { FEATURES } from "../src/trace/features";
import { FEATURES_6 } from "../src/trace/features.6";
import { FEATURE_IDS_6 } from "../src/trace/cards.6";
import { ACCESS_SCENARIOS } from "../src/features/access/scenarios";
import { buildSeed } from "../src/domain/seed";

/** What the rules made of the judged citations on 2026-11-11 (lab run 6). Not what anyone hoped. */
const STATUS: Record<string, string> = {
  "edition-access": "hypothesis",
  "person-products": "partial",
  "role-scope": "partial",
  "office-management": "partial",
  "access-source": "partial",
  "team-delegation": "grounded",
  "upgrade-broker-os": "grounded",
  "why-access": "hypothesis",
};

describe("phase 6 trace", () => {
  it("has one entry per card, with the status the rules gave it", () => {
    expect(FEATURES_6.map((f) => f.id).sort()).toEqual([...FEATURE_IDS_6].sort());
    for (const f of FEATURES_6) {
      expect(f.status, f.id).toBe(STATUS[f.id]);
      expect(f.card, f.id).toBeDefined();
      expect(f.traceRun).toBe("lab-6");
    }
  });
  it("every citation was judged in this run and no excerpt text is in the bundle", () => {
    for (const f of FEATURES_6)
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        expect(c.judge?.run, `${f.id} ${c.loc}`).toBe("lab-6");
        expect((c as { excerpt?: string }).excerpt).toBeUndefined();
        expect(c.shows.split(/\s+/).length, c.loc).toBeLessThanOrEqual(30);
      }
  });
  it("features are unique across phases", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("every feature has a walk, and every walk starts as a seeded persona", () => {
    const seed = buildSeed();
    for (const id of FEATURE_IDS_6)
      expect(
        ACCESS_SCENARIOS.some((s) => s.feature === id),
        id,
      ).toBe(true);
    for (const s of ACCESS_SCENARIOS) {
      expect(
        seed.people.some((p) => p.id === s.persona),
        s.id,
      ).toBe(true);
      if (s.start.to === "/transactions/$txId")
        expect(
          seed.transactions.some(
            (t) => t.id === (s.start as { params: { txId: string } }).params.txId,
          ),
        ).toBe(true);
    }
  });
});
