/** Traceability model for the POC: every feature points at the evidence and decisions behind it. */

/** "design choice" = a reasonable idea with no evidence that can ground its claim type; not a failure. */
export type EvidenceStatus = "grounded" | "partial" | "hypothesis" | "contradicted" | "design choice";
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
  /** Two-pass citation judge verdicts (fresh model, no files), when the citation was judged before commit (4a rule 7). */
  judge?: JudgeVerdict;
}

/** Verdicts of learning/relevance/judge_citations.py: pass 1 is blind (card + excerpt), pass 2 sees the paraphrase. */
export interface JudgeVerdict {
  /** Row id in learning/relevance/runs/<run>/excerpts.json (git-ignored; holds the verbatim excerpt). */
  id: number;
  relevance: 0 | 1 | 2 | 3;
  direction: "supports" | "contradicts" | "silent";
  faithful: "Y" | "N";
  sufficient: "Y" | "N";
  run: string;
}

/** Evidence-relevance rules (learning/proposals/2026-11-03-evidence-relevance.md). */
export type MaterialKind = "evidence" | "stakeholder" | "reference" | "code";
/**
 * workflow = how the work is done / what is missing; prevalence = how many do it; commercial = revenue or win impact;
 * capability = a capability is implemented and how it behaves (NOT that it is deployed to customers: that needs a release record).
 */
export type ClaimType = "workflow" | "prevalence" | "commercial" | "capability";

/** Written before retrieval. Evidence that doesn't match user/job, product and segment is out of scope. */
export interface QuestionCard {
  userJob: string;
  product: string;
  segment: string;
  decision: string;
  claimType: ClaimType;
  wouldChangeMind: string;
}

/**
 * What was read, and when relative to the decision.
 * before = an execution record shows the source was opened/used before the decision was recorded;
 * after = the source provably did not exist when the feature was committed, or a read-log entry shows it was first
 *   opened after the decision (both timestamps in proof);
 * unknown = anything else. File, index or commit dates show availability, never reading.
 */
export interface RetrievalEntry {
  source: SourceKey;
  loc?: string;
  order: "before" | "after" | "unknown";
  /** Required unless order is "unknown". */
  proof?: string;
  role: "inspired" | "validated" | "context";
}

/** A status the relevance rules changed, and why. */
export interface StatusChange {
  from: EvidenceStatus;
  to: EvidenceStatus;
  reason: string;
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
  | "EMAIL"
  | "PLATCODE"
  | "PENDO"
  | "ONBCX"
  | "SUPPORT2"
  | "USAGESIZE"
  | "CRITIC3"
  | "VRS"
  | "RULES"
  | "BROKDOC";

/** POC phase: 1 = first pass (Oct 28), 2 = second pass + phase 2 (Oct 31), 3 = third pass (Nov 2), 4 = phase 4a (Nov 6). */
export type PocPhase = 1 | 2 | 3 | 4 | 5 | 6 | 7;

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
  /** Set when the relevance rules changed the declared status (src/trace/relevance.ts). */
  statusChange?: StatusChange;
  /** Which trace process produced this entry: "4a" = card before retrieval, logged reads, judged citations. */
  traceRun?: "p3" | "4a" | "lab-4a-exploratory" | "4b" | "lab-4c" | "lab-5" | "lab-6" | "lab-7" | "lab-8" | "lab-9";
  /** Part 2 of the 4a brief (A–D): tagged so the phase 3 comparison stays clean. */
  newIn4a?: boolean;
  /** 4b (E–H and the two D6 evidence questions): AI inside the flows, simulated and metered. */
  newIn4b?: boolean;
  /** 4b: the output is a simulated model (deterministic from seeded fields); the UI says so on every AI output. */
  simulated?: string;
  /** 4b: which 4a / phase 3 features this flow deepens. */
  deepens?: string[];
  /**
   * Declared a design choice up front (4a brief): no customer workflow source exists, so the status is set to
   * "design choice" whatever stakeholder testimony says. The text is the reason shown in the trace.
   */
  designChoice?: string;
  /** Capability flagged "proposed" (a decision not yet taken, e.g. D11). */
  proposed?: string;
  /**
   * Intelligence Lab (Innovation freedom: Exploratory): a feature built for a problem the evidence shows that no
   * customer or stakeholder asked for. Status stays "hypothesis" whatever the judge says about its citations
   * (they ground the problem, not the feature); it needs a customer call before it ships (validation debt).
   */
  hypothesis?: {
    problem: string;
    mechanism: string;
    /** One sentence, non-leading. */
    validationQuestion: string;
    segment: string;
    /** Which lab run built it. */
    run: string;
  };
  /** What changed versus the phase 3 entry for the same feature (4a rebuild). */
  sinceP3?: string;
}
