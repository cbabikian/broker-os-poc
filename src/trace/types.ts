/** Traceability model for the POC: every feature points at the evidence and decisions behind it. */

export type EvidenceStatus = "grounded" | "partial" | "hypothesis" | "contradicted";
export type BuildClass = "reuse" | "extend" | "build" | "unknown";

/** Aggregates copied from the intelligence layer's capability trace (no customer text). */
export interface CapabilityTrace {
  id: string;
  description: string;
  status: string;
  confidence: string;
  products: string[];
  /** 0-100: how well our own evidence supports the status we claim (not a feature score). */
  strength: number;
  gongCalls: number;
  lostDeals: number;
  /** Won new-business deals whose comments mention it (Salesforce, 2 years). */
  wonDeals: number;
  /** Won / (won + lost) mentions; null under 10 mentions. Read against the ~34% base rate. */
  winShare: number | null;
  winSignal: string;
  /** Cached in-app feedback comments that mention it (sample; see FEEDBACK_SIGNAL). */
  feedbackRows: number;
  /** Onboarding cancellation escalations that mention it (of 444; keyword match). */
  cancelRows: number;
  /** Competitors whose public claims show it offered or partial. */
  competitors: number;
  mapNodes: string[];
  flags: string[];
}

/** A pointer into the evidence. Customer material is cited, never pasted. */
export interface Citation {
  source: SourceKey;
  /** Paragraph/timestamp, slide, row, or repo@commit:path:line. */
  loc?: string;
  /** Our paraphrase of what it shows. */
  shows: string;
  /** What kind of material this is (defaults from SOURCE_KIND in relevance.ts). */
  kind?: MaterialKind;
  /** The claim this citation is used for. */
  claimType?: ClaimType;
}

/** Evidence-relevance rules (learning/proposals/2026-11-03-evidence-relevance.md). */
export type MaterialKind = "evidence" | "stakeholder" | "reference" | "code";
export type ClaimType = "workflow" | "prevalence" | "commercial";

/** Written before retrieval. Evidence that doesn't match user/job, product and segment is out of scope. */
export interface QuestionCard {
  userJob: string;
  product: string;
  segment: string;
  decision: string;
  claimType: ClaimType;
  wouldChangeMind: string;
}

/** What was read, and when relative to the decision. "unrecorded" = read order was not logged at the time. */
export interface RetrievalEntry {
  source: SourceKey;
  loc?: string;
  read: "before" | "after" | "unrecorded";
  role: "inspired" | "validated" | "context";
}

export type SourceKey =
  | "GONG"
  | "WINLOSS"
  | "SUPPORT"
  | "USAGE"
  | "SE"
  | "SALES"
  | "PUC"
  | "BC"
  | "RM"
  | "IMPL"
  | "BOS"
  | "TW"
  | "MAP"
  | "BOSCAN"
  | "AS"
  | "CRITIC1"
  | "CRITIC2"
  | "OPP"
  | "WSCODE"
  | "DAN"
  | "MELWS"
  | "FEEDBACK"
  | "PENDO"
  | "ONBCX"
  | "SUPPORT2"
  | "USAGESIZE"
  | "CRITIC3";

/** POC phase: 1 = first pass (Oct 28), 2 = second pass + phase 2 (Oct 31), 3 = third pass (Nov 2). */
export type PocPhase = 1 | 2 | 3;

export interface Dependency {
  need: string;
  cls: BuildClass;
  evidence: string;
}

export interface FeatureTrace {
  id: string;
  title: string;
  /** Where to see it in the POC. */
  route: string;
  area: "Platform" | "Transact" | "Broker OS" | "Back Office" | "AI add-on";
  /** How well the *need* is evidenced. */
  status: EvidenceStatus;
  decisions: string[];
  capabilities: string[];
  why: string;
  evidence: Citation[];
  against?: Citation[];
  build: Dependency[];
  /** What changed versus the first pass ("New" if it wasn't there). */
  sinceV1: string;
  /** Open question to validate with customers or engineering. */
  validate?: string;
  /** Phase the feature first appeared in (defaults from src/trace/phases.ts). */
  phase?: PocPhase;
  /** Question card (phase 3 cards were written retroactively on 2026-11-05). */
  card?: QuestionCard;
  retrieval?: RetrievalEntry[];
  /** Status under the relevance rules: grounded needs a source that can ground the claim type plus an independent corroborating one. */
  relevance?: "grounded" | "partial" | "design choice";
}
