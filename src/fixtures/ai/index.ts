/**
 * 4c: the recorded model output. Six fictional Summit Realty document packages (text, line-numbered pages) and the
 * 23 model runs over them (prompt v1, run 2026-11-09, a fresh model session with no files: a stand-in for
 * form-recognition-service, not its output). Frozen by scripts/freeze-ai-runs.py, which checked that every quote
 * occurs at its region's lines; scored blind against tests/ai-answer-key by scripts/score-ai-runs.py.
 *
 * Nothing here is edited by hand. The freezer makes one mechanical correction: where the model's line numbers were off by
 * up to two lines, a region is moved onto the lines that actually hold its quote (`snapped` counts them; the words are
 * never changed; a quote that is not found within two lines is dropped). To change a reading, change the prompt (v2),
 * re-run, re-freeze, re-score.
 */
import type { AiAnswer4c, AiCategory, AiFact, AiRegion, AiTerm, ConditionKey, FirstLookLevel } from "../../domain/types";

import pkgClean from "./documents/pkg-clean.json";
import pkgE1 from "./documents/pkg-e1.json";
import pkgF1 from "./documents/pkg-f1.json";
import pkgF2 from "./documents/pkg-f2.json";
import pkgG1 from "./documents/pkg-g1.json";
import pkgH1 from "./documents/pkg-h1.json";

const runFiles = import.meta.glob("./runs/*.json", { eager: true, import: "default" }) as Record<string, RunFile>;

export interface PkgPage {
  n: number;
  lines: string[];
}
export interface PkgDocument {
  id: string;
  title: string;
  kind: string;
  pages: PkgPage[];
}
export interface PkgDeal {
  txId: string;
  address: string;
  type: string;
  side: string;
  price: number;
  closingDate?: string;
  parties: Array<{ role: string; name: string }>;
  agentPlan?: { name: string; split: string };
  conditions?: Partial<Record<ConditionKey, boolean | null>>;
  /**
   * What the package's record holds beside the deal. Run 9 (B): the payout request reads price, commission and plan
   * from the file, so this block no longer carries a price or a split; `titleCompany` and `closingDate` are the file's,
   * and only `referral` is something the agent adds on the request. The key keeps its recorded name.
   */
  fundingRequest?: {
    commissionRate?: number;
    referral?: { payee: string; amount: number } | null;
    titleCompany?: string;
    closingDate?: string;
  };
  amendments?: string[];
}
export interface Pkg {
  id: string;
  title: string;
  deal: PkgDeal;
  documents: PkgDocument[];
}

export const PACKAGES: Pkg[] = [pkgClean, pkgE1, pkgF1, pkgF2, pkgG1, pkgH1] as unknown as Pkg[];

// ---- run shapes (what the model returned, after the freezer's checks)
export interface Sourced {
  region: AiRegion;
  quote: string;
  confidence: number;
}
export interface RunFinding extends Sourced {
  id: string;
  level: FirstLookLevel;
  category: AiCategory;
  tier: number;
  title: string;
  detail: string;
  suggestedFix: string;
  documentId: string;
  comparedWith?: (AiRegion & { quote: string }) | null;
}
export interface RunE {
  summary: string;
  findings: RunFinding[];
  checkedClean: string[];
}
export interface RunTerm extends Sourced {
  term: AiTerm;
  label: string;
  from: string;
  fromSource?: (AiRegion & { quote?: string }) | { dealRecord?: string; unverified?: boolean };
  to: string;
}
export interface RunF {
  amendmentId: string;
  terms: RunTerm[];
  unchanged: Array<{ term: string; label?: string; note?: string; region?: AiRegion; quote?: string }>;
  notFound: string[];
  chain: Array<Sourced & { kind: "contradiction" | "supersedes"; detail: string; comparedWith?: AiRegion & { quote?: string } }>;
  execution: RunFinding[];
  downstream: Array<{ effect: string; detail: string; basedOn?: string }>;
}
export interface RunG {
  answers: Array<{
    key: ConditionKey;
    state: "proposed" | "conflict" | "noEvidence";
    value: boolean | null;
    sources: Array<AiRegion & { quote: string; says?: boolean }>;
    confidence: number;
    note?: string;
  }>;
}
export interface RunCheck {
  fact: AiFact;
  agrees: boolean;
  severity: "blocks" | "check" | "info";
  documentValue: string;
  source: AiRegion & { quote: string };
  requestValue: string;
  detail: string;
  suggestedFix: string;
  confidence: number;
}
export interface RunH {
  checks: RunCheck[];
  notFound: string[];
}
export interface RunFile {
  flow: "E" | "F" | "G" | "H";
  package: string;
  run: string;
  model: string;
  promptVersion: string;
  runAt: string;
  docHash: Record<string, string>;
  /** Regions whose line numbers were moved (within ±2) onto the lines that hold the quote; words never change. */
  snapped: number;
  dropped: Array<{ where: string; id: string; why: string }>;
  output: RunE | RunF | RunG | RunH;
}

export const RUNS: RunFile[] = Object.values(runFiles);
export const FIXTURE_VERSION = "v1";
/** The label every 4c AI surface shows (brief: "recorded model output (<model>, <date>)"). */
export const AI_LABEL = `recorded model output · ${RUNS[0]?.model.split(" ")[0] ?? "model"} · ${RUNS[0]?.runAt ?? ""} · prompt ${FIXTURE_VERSION}`;

export const packageById = (id: string | undefined) => PACKAGES.find((p) => p.id === id);
export const pkgDocument = (pkgId: string | undefined, docId: string | undefined) =>
  packageById(pkgId)?.documents.find((d) => d.id === docId);

export const runE = (pkgId: string) => RUNS.find((r) => r.flow === "E" && r.package === pkgId)?.output as RunE | undefined;
export const runF = (pkgId: string, amendmentId: string) =>
  RUNS.find((r) => r.flow === "F" && r.package === pkgId && (r.output as RunF).amendmentId === amendmentId)?.output as RunF | undefined;
export const runG = (pkgId: string) => RUNS.find((r) => r.flow === "G" && r.package === pkgId)?.output as RunG | undefined;
export const runH = (pkgId: string) => RUNS.find((r) => r.flow === "H" && r.package === pkgId)?.output as RunH | undefined;

const norm = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** The lines a region points at, with the page, so the viewer can highlight them. */
export function regionLines(pkgId: string | undefined, region: AiRegion | undefined): { page: PkgPage; lines: string[] } | undefined {
  const doc = pkgDocument(pkgId, region?.documentId);
  const page = doc?.pages.find((p) => p.n === region?.page);
  if (!doc || !page || !region) return undefined;
  const lo = Math.max(1, region.lineStart);
  const hi = Math.min(page.lines.length, region.lineEnd);
  if (hi < lo) return undefined;
  return { page, lines: page.lines.slice(lo - 1, hi) };
}

/**
 * Rule 9 at render time: a quote is shown only when it occurs at its lines (±2, the freezer's slack). The freezer
 * already enforced this on every fixture; this is the belt to its braces, so no hand edit can smuggle an
 * unsourced finding into the UI.
 */
export function quoteVerified(pkgId: string | undefined, region: AiRegion | undefined, quote: string | undefined): boolean {
  const doc = pkgDocument(pkgId, region?.documentId);
  const page = doc?.pages.find((p) => p.n === region?.page);
  if (!doc || !page || !region || !quote) return false;
  const lo = Math.max(1, region.lineStart - 2);
  const hi = Math.min(page.lines.length, region.lineEnd + 2);
  return norm(page.lines.slice(lo - 1, hi).join(" ")).includes(norm(quote));
}

/** The 12 phase questions the reader answers, in the order the Details tab shows them. */
export const PHASE_KEYS: ConditionKey[] = [
  "financed",
  "sellerFinanced",
  "shortSale",
  "hoa",
  "pre1978",
  "floodZone",
  "waterDistrict",
  "manufactured",
  "land",
  "inHouse",
  "coopBroker",
  "closingExtended",
];

export type { AiAnswer4c };
