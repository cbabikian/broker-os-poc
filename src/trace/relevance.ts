/**
 * Evidence-relevance rules, step 1 (learning/proposals/2026-11-03-evidence-relevance.md in DansIntelligenceLayer).
 * Pure functions: no agents, no I/O. The two-pass judge (step 2) will replace the heuristic parts.
 */
import type { ClaimType, FeatureTrace, MaterialKind, SourceKey } from "./types";

/** Default kind per source. Override per citation with Citation.kind. */
export const SOURCE_KIND: Record<SourceKey, MaterialKind> = {
  GONG: "evidence", WINLOSS: "evidence", SUPPORT: "evidence", SUPPORT2: "evidence", USAGE: "evidence",
  USAGESIZE: "evidence", SALES: "evidence", PUC: "evidence", BC: "evidence", OPP: "evidence",
  FEEDBACK: "evidence", PENDO: "evidence", ONBCX: "evidence",
  // Internal people and internal plans: testimony, not measurement.
  MELWS: "stakeholder", DAN: "stakeholder", SE: "stakeholder", RM: "stakeholder", IMPL: "stakeholder", BOS: "stakeholder",
  // Code says what exists to build on; it says nothing about whether users need it.
  TW: "code", MAP: "code", BOSCAN: "code", AS: "code", WSCODE: "code",
  // Critic reports review our work; they are not evidence about users.
  CRITIC1: "reference", CRITIC2: "reference", CRITIC3: "reference",
};

/** Which claim types each kind of material can ground. */
export const CAN_GROUND: Record<MaterialKind, ClaimType[]> = {
  evidence: ["workflow", "prevalence", "commercial"],
  stakeholder: ["workflow"],
  reference: [],
  code: [],
};

export interface RelevanceResult {
  status: "grounded" | "partial" | "design choice";
  /** A source that can ground the card's claim type. */
  grounding: SourceKey[];
  /** Other sources (different key, not reference/code) that corroborate. */
  corroborating: SourceKey[];
  /** Declared status claims more than the rules allow. */
  overclaim: boolean;
  /** Read order provable for this share of retrieval entries (0-1). */
  orderProven: number;
  notes: string[];
}

export function kindOf(source: SourceKey, override?: MaterialKind): MaterialKind {
  return override ?? SOURCE_KIND[source];
}

/**
 * Grounded = at least one source whose kind can ground the card's claim type, plus one independent
 * corroborating source (a different source key that is evidence or stakeholder). One groundable source
 * alone is partial. Nothing groundable is a design choice, which is not a failure.
 */
export function assessRelevance(f: FeatureTrace): RelevanceResult | null {
  if (!f.card) return null;
  const want = f.card.claimType;
  const cites = f.evidence.map((c) => ({ c, kind: kindOf(c.source, c.kind) }));
  // Both the grounding and the corroborating source must back the card's claim, with a kind that can ground it.
  const able = cites.filter((x) => (x.c.claimType ?? want) === want && CAN_GROUND[x.kind].includes(want));
  const grounding = [...new Set(able.map((x) => x.c.source))];
  const corroborating = grounding.slice(1);
  const notes: string[] = [];
  let status: RelevanceResult["status"];
  if (grounding.length === 0) {
    status = "design choice";
    notes.push(`No cited source can ground a ${want} claim.`);
  } else if (corroborating.length === 0) {
    status = "partial";
    notes.push(`Only ${grounding.join(", ")} grounds it; needs an independent corroborating source.`);
  } else status = "grounded";
  if (status === "grounded" && f.against?.length) {
    status = "partial";
    notes.push(`Contradicting material cited (${f.against.map((c) => c.source).join(", ")}); needs the judge's contradiction pass.`);
  }
  const refs = cites.filter((x) => x.kind === "reference").map((x) => x.c.source);
  if (refs.length) notes.push(`Reference material cited as evidence: ${refs.join(", ")}.`);
  const overclaim = f.status === "grounded" && status !== "grounded";
  const r = f.retrieval ?? [];
  const orderProven = r.length ? r.filter((e) => e.read !== "unrecorded").length / r.length : 0;
  return { status, grounding, corroborating, overclaim, orderProven, notes };
}
