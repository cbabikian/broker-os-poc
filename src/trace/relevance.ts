/**
 * Evidence-relevance rules, step 1 (learning/proposals/2026-11-03-evidence-relevance.md in DansIntelligenceLayer,
 * with Dan's Nov 3 refinements A and B). Pure functions: no agents, no I/O. The two-pass judge (step 2) replaces
 * the heuristic parts later.
 *
 * Rule B, by claim type:
 * - capability: code at a cited commit is authoritative on its own for "implemented / how it behaves".
 *   It never proves "deployed and available to customers"; that needs a release record.
 * - prevalence, commercial (customer behaviour): an evidence source that measures it plus an independent
 *   corroborating evidence source.
 * - workflow / requirement: evidence or stakeholder testimony can ground it. We still require an independent
 *   corroborating source (evidence or a different stakeholder origin), because Dan's rule is that Melissa's
 *   sessions guide but are not evidence on their own.
 * - reference facts ground nothing.
 * Independence: sources sharing an underlying origin (two summaries of the same Salesforce data) count once.
 */
import type { ClaimType, EvidenceStatus, FeatureTrace, MaterialKind, SourceKey, StatusChange } from "./types";

/** Default kind per source. Override per citation with Citation.kind. */
export const SOURCE_KIND: Record<SourceKey, MaterialKind> = {
  GONG: "evidence", WINLOSS: "evidence", SUPPORT: "evidence", SUPPORT2: "evidence", USAGE: "evidence",
  USAGESIZE: "evidence", SALES: "evidence", PUC: "evidence", BC: "evidence", OPP: "evidence",
  FEEDBACK: "evidence", EMAIL: "evidence", PLATCODE: "code", PENDO: "evidence", ONBCX: "evidence", VRS: "evidence",
  // Customer-configured production data (rule profiles): measures what brokerages set up, not what they say.
  RULES: "evidence",
  // Run 9: a brokerage's own process documents and discovery sessions: what they do today, in their words.
  BROKDOC: "evidence",
  // Internal people and internal plans: testimony, not measurement.
  MELWS: "stakeholder", DAN: "stakeholder", SE: "stakeholder", RM: "stakeholder", IMPL: "stakeholder", BOS: "stakeholder",
  // Code says what is implemented; it says nothing about need, and nothing about deployment.
  TW: "code", MAP: "code", BOSCAN: "code", AS: "code", WSCODE: "code",
  // Critic reports review our work; they are not evidence about users.
  CRITIC1: "reference", CRITIC2: "reference", CRITIC3: "reference",
};

/** Underlying origin of each source. Sources with the same origin are not independent. */
export const SOURCE_ORIGIN: Record<SourceKey, string> = {
  GONG: "gong-calls", PUC: "customer-call-puc", BC: "customer-call-bc", VRS: "customer-call-vrs",
  RULES: "workspace-rules-export", BROKDOC: "brokerage-process-docs",
  WINLOSS: "salesforce-opportunities", SALES: "salesforce-opportunities", OPP: "salesforce-opportunities",
  SUPPORT: "salesforce-cases", SUPPORT2: "salesforce-cases", ONBCX: "account-mgmt-escalations",
  USAGE: "workspace-usage-report", USAGESIZE: "workspace-usage-report",
  PENDO: "pendo", FEEDBACK: "in-app-feedback",
  // Phase 6: escalations that reached Dan by email (customer words; Lone Wolf replies are claims, never cited as evidence).
  EMAIL: "email-escalations", PLATCODE: "code:platform-api",
  MELWS: "melissa", DAN: "dan", SE: "se-demo", RM: "strategy-docs", IMPL: "strategy-docs", BOS: "strategy-docs",
  TW: "code:transact-workflow", MAP: "capability-map", BOSCAN: "code:back-office", AS: "code:authentisign",
  WSCODE: "code:workspace-main",
  CRITIC1: "critic", CRITIC2: "critic", CRITIC3: "critic",
};

/** Which claim types each kind of material can ground. */
export const CAN_GROUND: Record<MaterialKind, ClaimType[]> = {
  evidence: ["workflow", "prevalence", "commercial"],
  stakeholder: ["workflow"],
  code: ["capability"],
  reference: [],
};

export interface RelevanceResult {
  status: EvidenceStatus;
  /** Distinct origins whose sources can ground the card's claim type. */
  origins: string[];
  /** Declared status claims more than the rules allow. */
  overclaim: boolean;
  /** Share of retrieval entries with a proven order (0-1). */
  orderProven: number;
  notes: string[];
}

export function kindOf(source: SourceKey, override?: MaterialKind): MaterialKind {
  return override ?? SOURCE_KIND[source];
}

const RANK: Record<EvidenceStatus, number> = { contradicted: 0, "design choice": 1, hypothesis: 1, partial: 2, grounded: 3 };

export function assessRelevance(f: FeatureTrace): RelevanceResult | null {
  if (!f.card) return null;
  const want = f.card.claimType;
  // Critic Q9 (4a): a judged citation grounds the claim only if the blind judge says it bears on the decision
  // ("supports", relevance >= 2). Silent citations show the job exists; they are kept but don't count.
  const able = f.evidence.filter(
    (c) =>
      (c.claimType ?? want) === want &&
      CAN_GROUND[kindOf(c.source, c.kind)].includes(want) &&
      (!c.judge || (c.judge.direction === "supports" && c.judge.relevance >= 2)),
  );
  const origins = [...new Set(able.map((c) => SOURCE_ORIGIN[c.source]))];
  const notes: string[] = [];
  let status: RelevanceResult["status"];
  if (origins.length === 0) {
    status = "design choice";
    notes.push(`No cited source can ground a ${want} claim.`);
  } else if (want === "capability") {
    const atCommit = able.some((c) => /@[0-9a-f]{7,}/.test(c.loc ?? ""));
    status = atCommit ? "grounded" : "partial";
    if (!atCommit) notes.push("Code cited without a commit.");
  } else if (origins.length < 2) {
    status = "partial";
    notes.push(`Only one origin (${origins[0]}) grounds this ${want} claim; needs an independent corroborating source.`);
  } else status = "grounded";
  // Contradiction: before the judge ran, any "against" citation held a grounded status at partial. With the
  // two-pass judge (4a), a citation counts as contradicting only when pass 1 says "contradicts", wherever it
  // sits; "against" entries the judge calls silent or supporting are nuance and no longer downgrade.
  const judged = [...f.evidence, ...(f.against ?? [])].some((c) => c.judge);
  const contra = judged
    ? [...f.evidence, ...(f.against ?? [])].filter((c) => c.judge?.direction === "contradicts")
    : (f.against ?? []);
  // 4b (critic R3): with nothing supporting, the judge's contradictions decide the label, under the same bar as
  // grounding: they must be the card's claim type, from material that can ground it, and (for prevalence or
  // commercial claims) from two independent origins. Below that bar the claim is a hypothesis: sources bear
  // on the question, nobody has said it. "Design choice" stays for claims no on-card source touches at all.
  if (status === "design choice" && judged) {
    const onCard = [...f.evidence, ...(f.against ?? [])].filter((c) => (c.judge?.relevance ?? 0) >= 2);
    const strong = contra.filter(
      (c) => (c.claimType ?? want) === want && CAN_GROUND[kindOf(c.source, c.kind)].includes(want) && (c.judge?.relevance ?? 0) >= 2,
    );
    const contraOrigins = [...new Set(strong.map((c) => SOURCE_ORIGIN[c.source]))];
    const bar = want === "prevalence" || want === "commercial" ? 2 : 1;
    if (contraOrigins.length >= bar) {
      status = "contradicted";
      notes.push(`No citation supports the decision and ${strong.length} on-card citation(s) from ${contraOrigins.length} origin(s) contradict it (${strong.map((c) => `${c.source}${c.loc ? " " + c.loc : ""}`).join("; ")}).`);
    } else if (onCard.length) {
      status = "hypothesis";
      notes.push(
        contra.length
          ? `No citation supports the decision; ${contra.length} contradict it from ${contraOrigins.length || 1} origin (below the ${bar}-origin bar for a ${want} claim). No customer source either way.`
          : `${onCard.length} on-card citation(s) show the job, none supports or contradicts the decision.`,
      );
    }
  }
  if (status === "grounded" && contra.length) {
    status = "partial";
    notes.push(
      judged
        ? `The citation judge marks ${contra.length} citation(s) as contradicting the decision (${contra.map((c) => `${c.source}${c.loc ? " " + c.loc : ""}`).join("; ")}).`
        : `Contradicting material cited (${contra.map((c) => c.source).join(", ")}); needs the judge's contradiction pass.`,
    );
  }
  const refs = f.evidence.filter((c) => kindOf(c.source, c.kind) === "reference").map((c) => c.source);
  if (refs.length) notes.push(`Reference material cited as evidence: ${refs.join(", ")}.`);
  const overclaim = RANK[f.status] > RANK[status];
  const r = f.retrieval ?? [];
  const orderProven = r.length ? r.filter((e) => e.order !== "unknown").length / r.length : 0;
  return { status, origins, overclaim, orderProven, notes };
}

/** Apply the rules: return the feature with its status set by the rules and the change recorded. */
export function applyRelevance(f: FeatureTrace): FeatureTrace {
  const r = assessRelevance(f);
  // Lab (Exploratory): a hypothesis is never grounded by its citations, which ground the problem, not the feature.
  // The rules still run so the trace can show what they would say (critic P15: a judged contradiction is shown).
  if (f.hypothesis) {
    const contra = [...f.evidence, ...(f.against ?? [])].filter((c) => c.judge?.direction === "contradicts").length;
    const change: StatusChange = {
      from: f.status,
      to: "hypothesis",
      reason: `Hypothesis (lab ${f.hypothesis.run}): nobody asked for it, so the citations ground the problem only. Rules alone would say ${r ? r.status : "unknown"}${r?.notes.length ? ` (${r.notes.join(" ")})` : ""}${contra ? `; ${contra} judged contradiction(s)` : ""}.`,
    };
    return { ...f, status: "hypothesis", statusChange: change };
  }
  // 4a brief: a feature declared a design choice (no customer workflow source) stays one, even if a stakeholder
  // could ground the claim under rule B. The declaration and its reason are shown in the trace.
  if (f.designChoice && f.status !== "design choice") {
    const change: StatusChange = {
      from: f.status,
      to: "design choice",
      reason: `Declared a design choice in the 4a brief: ${f.designChoice}${r ? ` (rules alone would say ${r.status}: ${r.notes.join(" ") || r.origins.join(", ")})` : ""}`,
    };
    return { ...f, status: "design choice", statusChange: change };
  }
  if (!r || r.status === f.status) return f;
  const dir = RANK[r.status] < RANK[f.status] ? "Downgraded" : RANK[r.status] > RANK[f.status] ? "Upgraded" : "Relabelled";
  const change: StatusChange = {
    from: f.status,
    to: r.status,
    reason:
      r.status === "grounded"
        ? `${dir}: ${r.origins.length} independent origins (${r.origins.join(", ")}) can ground this ${f.card!.claimType} claim.`
        : `${dir}: ${r.notes.join(" ")}`,
  };
  return { ...f, status: r.status, statusChange: change };
}

/** Wording that asserts deployment/availability. Code alone can't back it (rule B). */
const DEPLOYED = /\b(available to customers|customers have|in production|is live|shipped|has it)\b/i;
/** A release record or customer usage proves deployment. */
const RELEASE_RECORD = /\b(Jira|release notes?|released|production config|Pendo|usage)\b/i;

/** Capability statements in the build check that claim deployment without a release record. */
export function deployedOnCodeAlone(f: FeatureTrace): string[] {
  return f.build.filter((b) => DEPLOYED.test(b.evidence) && !RELEASE_RECORD.test(b.evidence)).map((b) => b.need);
}
