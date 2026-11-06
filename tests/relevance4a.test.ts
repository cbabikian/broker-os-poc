import { describe, expect, it } from "vitest";
import { FEATURES_4A } from "../src/trace/features.4a";
import { FEATURES_P3, FEATURES_P3_UNJUDGED } from "../src/trace/features.p3";
import { CARDS_4A } from "../src/trace/cards";
import { assessRelevance, deployedOnCodeAlone, SOURCE_KIND } from "../src/trace/relevance";

const NEW = ["checklist-rules", "checklist-import", "reviewer-roles", "cap-tracking"];
/** Dan's labels 2026-11-06, rows 2, 3 and 6: migration complaint, agents-list usage, cancellation reasons. */
const REMOVED_OFF_CARD: Array<[string, string, RegExp]> = [
  ["broker-checklist", "FEEDBACK", /carried over|migration|Migration/],
  ["associate-reports", "PENDO", /Broker Tools – Agents|agents list/],
  ["cda-generation", "ONBCX", /integration bucket|cancellation/],
];

describe("phase 4a trace (build brief rules 1–7)", () => {
  it("has the 14 phase 3 features plus A–D, each with a card written before retrieval", () => {
    expect(FEATURES_4A).toHaveLength(18);
    for (const f of FEATURES_P3) expect(FEATURES_4A.map((x) => x.id), f.id).toContain(f.id);
    for (const id of NEW) expect(FEATURES_4A.find((f) => f.id === id)?.newIn4a, id).toBe(true);
    for (const f of FEATURES_4A) {
      expect(f.card, f.id).toEqual(CARDS_4A[f.id]!.card);
      expect(f.traceRun).toBe("4a");
    }
  });

  it("every citation has a retrieval entry whose order is proven by the read log (rule 2)", () => {
    for (const f of FEATURES_4A) {
      const n = f.evidence.length + (f.against?.length ?? 0);
      expect(f.retrieval?.length, f.id).toBe(n);
      for (const r of f.retrieval ?? []) {
        expect(r.order, `${f.id} ${r.source} ${r.loc}`).not.toBe("unknown");
        expect(r.proof, `${f.id} ${r.source}`).toMatch(/2026-11-06\.jsonl:\d+/);
      }
    }
  });

  it("every citation was judged before commit and passes pass 2 (rule 7)", () => {
    for (const f of FEATURES_4A)
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        expect(c.judge, `${f.id} ${c.source} ${c.loc}`).toBeDefined();
        expect(c.judge!.faithful, `${f.id} #${c.judge!.id}`).toBe("Y");
        expect(c.judge!.sufficient, `${f.id} #${c.judge!.id}`).toBe("Y");
        expect(SOURCE_KIND[c.source]).toBeDefined();
      }
  });

  it("keeps paraphrase and locator only: no quote over 15 words and no customer names (rule 4)", () => {
    const names = /\b(Kelli|Janice|Kathy|Jessica|Roderick|Cory|Mike Glenn)\b/;
    for (const f of FEATURES_4A)
      for (const c of [...f.evidence, ...(f.against ?? [])]) {
        const quoted = c.shows.match(/"([^"]{40,})"/);
        if (quoted) expect(quoted[1]!.split(/\s+/).length, c.shows).toBeLessThanOrEqual(15);
        expect(c.shows, c.shows).not.toMatch(names);
        expect(c.loc ?? "", c.loc ?? "").not.toMatch(names);
      }
  });

  it("does not re-add the three citations Dan removed as off-card", () => {
    for (const [id, src, loc] of REMOVED_OFF_CARD) {
      const f = FEATURES_4A.find((x) => x.id === id)!;
      expect(f.evidence.some((c) => c.source === src && (loc.test(c.loc ?? "") || loc.test(c.shows))), `${id} ${src}`).toBe(false);
    }
  });

  it("statuses come from the rules; declared design choices stay design choices", () => {
    for (const f of FEATURES_4A) expect(assessRelevance(f)?.overclaim, f.id).toBe(false);
    for (const id of ["bulk-approve", "hr-notes", "prequal"]) {
      const f = FEATURES_4A.find((x) => x.id === id)!;
      expect(f.status, id).toBe("design choice");
      expect(f.statusChange?.reason, id).toMatch(/design choice/);
    }
    expect(FEATURES_4A.find((f) => f.id === "cap-tracking")?.proposed).toMatch(/D11/);
  });

  it("Q9: a citation the judge calls silent cannot be a grounding origin", () => {
    const base = FEATURES_4A.find((f) => f.id === "file-lock")!;
    const silent = { source: "GONG" as const, loc: "x", shows: "x", judge: { id: 0, relevance: 2 as const, direction: "silent" as const, faithful: "Y" as const, sufficient: "Y" as const, run: "t" } };
    const sup = { ...silent, judge: { ...silent.judge, direction: "supports" as const } };
    const mel = { source: "MELWS" as const, shows: "y" };
    const withSilent = { ...base, evidence: [silent, mel], against: [], status: "partial" as const };
    const withSupport = { ...base, evidence: [sup, mel], against: [], status: "partial" as const };
    expect(assessRelevance(withSilent)?.status).toBe("partial");
    expect(assessRelevance(withSupport)?.status).toBe("grounded");
    expect(base.status).toBe("partial");
  });

  it("no capability statement claims deployment on code alone (rule B)", () => {
    for (const f of FEATURES_4A) expect(deployedOnCodeAlone(f), f.id).toEqual([]);
  });
});

describe("phase 3 re-run under the judge-aware rule (2026-11-06)", () => {
  it("attaches a verdict to every phase 3 citation that has a text source", () => {
    const all = FEATURES_P3.flatMap((f) => [...f.evidence, ...(f.against ?? [])]);
    const judged = all.filter((c) => c.judge);
    expect(all).toHaveLength(60);
    expect(judged).toHaveLength(57);
    expect(judged.filter((c) => c.judge!.run === "dan-2026-11-06")).toHaveLength(22);
    expect(judged.filter((c) => c.judge!.run === "p3")).toHaveLength(35);
    const unjudged = all.filter((c) => !c.judge).map((c) => c.source).sort();
    expect(unjudged).toEqual(["DAN", "USAGESIZE", "USAGESIZE"]);
  });
  it("moves only training-record once silent citations stop grounding", () => {
    const before = Object.fromEntries(FEATURES_P3_UNJUDGED.map((f) => [f.id, f.status]));
    const after = Object.fromEntries(FEATURES_P3.map((f) => [f.id, f.status]));
    expect(before["training-record"]).toBe("grounded");
    expect(after["training-record"]).toBe("partial");
    for (const id of Object.keys(before)) if (id !== "training-record") expect(after[id], id).toBe(before[id]);
  });
});
