/** Run 9 trace: seven features answering the run 8 buyer test, under the evidence rules (lab run 9). */
import { describe, expect, it } from "vitest";
import { FEATURES } from "../src/trace/features";
import { FEATURES_9 } from "../src/trace/features.9";
import { FEATURE_IDS_9 } from "../src/trace/cards.9";
import { CRITIC_BY_FEATURE } from "../src/trace/critic";

/** What the rules made of the judged citations on 2026-11-14 (lab run 9). Not what anyone hoped. */
const STATUS: Record<string, string> = {
  "ledger-split-cap-correction": "grounded",
  "request-from-file": "grounded",
  "review-release-roles": "partial",
  "walk-rules-measure": "hypothesis",
  "walk-people-recut": "partial",
  "status-vocabulary": "hypothesis",
  "payout-screens-consistent": "hypothesis",
};

describe("run 9 trace", () => {
  it("has one entry per card, with the status the rules gave it", () => {
    expect(FEATURES_9.map((f) => f.id).sort()).toEqual([...FEATURE_IDS_9].sort());
    for (const f of FEATURES_9) {
      expect(f.status, f.id).toBe(STATUS[f.id]);
      expect(f.card, f.id).toBeDefined();
      expect(f.traceRun).toBe("lab-9");
    }
  });
  it("every citation was judged in this run and carries no excerpt, customer, competitor or franchise brand name", () => {
    let n = 0;
    for (const f of FEATURES_9) {
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        n++;
        expect(c.judge?.run, `${f.id} ${c.loc}`).toBe("lab-9");
        expect(c.judge!.relevance, `${f.id} ${c.loc}`).toBeGreaterThanOrEqual(2);
        expect(c.judge!.faithful).toBe("Y");
        expect(c.judge!.sufficient).toBe("Y");
        expect((c as { excerpt?: string }).excerpt).toBeUndefined();
        expect(`${c.shows} ${c.loc}`).not.toMatch(/Windermere|John L|Scott|Luxe|Intero|Horizon|Lasco|Royal|RE\/?MAX|BrokerSumo|SkySlope|Dotloop|Compass|Keller|Angie/i);
      }
    }
    expect(n).toBe(41);
  });
  it("read order is recorded as unknown, not claimed: the log cannot match these reads to a feature", () => {
    for (const f of FEATURES_9) for (const r of f.retrieval ?? []) expect(r.order, `${f.id} ${r.loc}`).toBe("unknown");
  });
  it("three features have no customer evidence that bears on the choice, and say hypothesis", () => {
    for (const id of ["walk-rules-measure", "payout-screens-consistent"]) {
      expect(FEATURES_9.find((x) => x.id === id)!.evidence.filter((c) => c.judge?.direction === "supports").length, id).toBe(0);
    }
    expect(FEATURES_9.find((x) => x.id === "walk-rules-measure")!.against?.length).toBe(3);
  });
  it("the critics' findings are on the features, with the marketing blockers left for Dan still open", () => {
    for (const id of FEATURE_IDS_9) expect(CRITIC_BY_FEATURE[id]?.length, id).toBeGreaterThan(0);
    const open = FEATURE_IDS_9.flatMap((id) => CRITIC_BY_FEATURE[id]!).filter((x) => x.state === "open");
    expect(open.filter((x) => x.sev === "blocker").length).toBe(3);
  });
  it("features are unique across phases", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
