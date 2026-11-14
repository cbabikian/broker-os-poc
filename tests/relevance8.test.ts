/** Run 8 trace: six story-v2 features under the evidence rules (lab run 8, a draft positioning). */
import { describe, expect, it } from "vitest";
import { FEATURES } from "../src/trace/features";
import { FEATURES_8 } from "../src/trace/features.8";
import { FEATURE_IDS_8 } from "../src/trace/cards.8";
import { CRITIC_BY_FEATURE } from "../src/trace/critic";

/** What the rules made of the judged citations on 2026-11-13 (lab run 8). Not what anyone hoped. */
const STATUS: Record<string, string> = {
  "story-v2-page": "grounded",
  "status-table": "partial",
  "affiliate-variant": "partial",
  "ledger-posting": "partial",
  "walk-form-to-ledger": "partial",
  "walk-measures": "partial",
};

describe("run 8 trace", () => {
  it("has one entry per card, with the status the rules gave it", () => {
    expect(FEATURES_8.map((f) => f.id).sort()).toEqual([...FEATURE_IDS_8].sort());
    for (const f of FEATURES_8) {
      expect(f.status, f.id).toBe(STATUS[f.id]);
      expect(f.card, f.id).toBeDefined();
      expect(f.traceRun).toBe("lab-8");
    }
  });
  it("every citation was judged in this run and carries no excerpt, customer, competitor or franchise brand name", () => {
    for (const f of FEATURES_8) {
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        expect(c.judge?.run, `${f.id} ${c.loc}`).toBe("lab-8");
        expect(c.judge!.relevance, `${f.id} ${c.loc}`).toBeGreaterThanOrEqual(2);
        expect(c.judge!.faithful).toBe("Y");
        expect(c.judge!.sufficient).toBe("Y");
        expect((c as { excerpt?: string }).excerpt).toBeUndefined();
        expect(`${c.shows} ${c.loc}`).not.toMatch(/Luxe|Intero|Preferred|Horizon|Lasco|Skulley|Royal|RE\/?MAX|United|BrokerSumo|SkySlope|Compass|Keller/i);
      }
    }
  });
  it("what cuts against the story is shown, not dropped", () => {
    const against = (id: string) => FEATURES_8.find((x) => x.id === id)!.against ?? [];
    // An affiliate where agents do nothing in the transaction system and admin does it all: against the walk's premise.
    expect(against("walk-form-to-ledger").some((c) => c.judge?.direction === "contradicts")).toBe(true);
    expect(against("ledger-posting").length).toBe(2);
    expect(against("story-v2-page").length).toBe(1);
  });
  it("the critics' open findings are on the features, including the buyer test", () => {
    for (const id of FEATURE_IDS_8) expect(CRITIC_BY_FEATURE[id]?.length, id).toBeGreaterThan(0);
    const open = FEATURE_IDS_8.flatMap((id) => CRITIC_BY_FEATURE[id]!).filter((x) => x.state === "open");
    expect(open.length).toBeGreaterThanOrEqual(5); // run 9 closed seven of the fourteen left open in run 8
    expect(open.some((x) => /second meeting/.test(x.text))).toBe(true);
  });
  it("features are unique across phases", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
