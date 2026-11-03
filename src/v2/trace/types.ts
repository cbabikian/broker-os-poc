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
  | "DAN";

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
}
