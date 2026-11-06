/**
 * Question cards for the 14 phase 3 features, written retroactively on 2026-11-05 (step 1 of the
 * evidence-relevance proposal, refinements A and B). Phase 3 did not log reads, so read order is "unknown"
 * unless a record proves it (PROVEN below). Availability can't prove "after" here: every source cited in
 * phase 3 was committed to the intelligence layer (f2172dd, 2026-11-02 21:31 UTC, or earlier) before the
 * phase 3 feature commit (69c4bb0, 2026-11-02 21:52 UTC). Roles come from the phase 3 README
 * (scope = Melissa's gaps) and from the citations themselves ("phase 1 source").
 */
import type { ClaimType, QuestionCard, RetrievalEntry, SourceKey } from "./types";

interface CardEntry {
  card: QuestionCard;
  /** Sources that started the feature; everything else cited is logged as "validated". */
  inspired: SourceKey[];
  /** Per-source claim type where a citation backs a different claim than the card's. */
  claim?: Partial<Record<SourceKey, ClaimType>>;
}

const SEG = "US brokerages moving from TransactionDesk / Workspace to Broker OS";

export const CARDS_P3: Record<string, CardEntry> = {
  "pre-review": {
    card: { userJob: "Compliance reviewer clearing documents as they arrive", product: "Broker OS review", segment: SEG,
      decision: "Allow per-document decisions before the file is submitted", claimType: "workflow",
      wouldChangeMind: "Reviewers at TD/zipForms brokerages only review at submission (usage shows few pre-submission decisions)" },
    inspired: ["MELWS"], claim: { PENDO: "prevalence", OPP: "commercial" },
  },
  "bulk-approve": {
    card: { userJob: "Compliance reviewer clearing clean documents in volume", product: "Broker OS review", segment: SEG,
      decision: "Offer bulk approve on the New documents queue", claimType: "workflow",
      wouldChangeMind: "Bulk approval in zipForms linked to missed defects or audit complaints" },
    inspired: ["PENDO"],
  },
  "review-thread": {
    card: { userJob: "Second compliance reviewer picking up a rejected document", product: "Broker OS review", segment: SEG,
      decision: "Require a reason + note on rejection and keep a per-document thread", claimType: "workflow",
      wouldChangeMind: "Reviewers already see prior reasons today (e.g. TD notes are widely used)" },
    inspired: ["MELWS"], claim: { PENDO: "workflow" },
  },
  "closing-check": {
    card: { userJob: "Compliance reviewer / funding staff tracking closing dates", product: "Broker OS deals", segment: SEG,
      decision: "Flag every amendment until someone confirms the closing date", claimType: "workflow",
      wouldChangeMind: "Amendments rarely move closing dates, or staff already catch it another way" },
    inspired: ["GONG"],
  },
  "file-lock": {
    card: { userJob: "Compliance reviewer closing out a file", product: "Broker OS deals", segment: SEG,
      decision: "File only after post-closing review, then lock", claimType: "workflow",
      wouldChangeMind: "Brokerages need to edit filed deals routinely (support cases on locked files)" },
    inspired: ["MELWS"],
  },
  "broker-checklist": {
    card: { userJob: "Broker defining how agents run a deal", product: "Broker OS checklists", segment: SEG,
      decision: "Checklists hold steps, not only documents, grouped by phase", claimType: "workflow",
      wouldChangeMind: "TD checklist usage is document-only and step items go unused" },
    inspired: ["MELWS"], claim: { PENDO: "prevalence" },
  },
  "dual-agency": {
    card: { userJob: "Compliance reviewer handling an in-house (both sides) deal", product: "Broker OS deals", segment: SEG,
      decision: "Two linked files, each with its own funding and CDA", claimType: "workflow",
      wouldChangeMind: "In-house deals are handled as one file by the brokerages we target" },
    inspired: ["MELWS"],
  },
  "cda-generation": {
    card: { userJob: "Broker admin / accounting staff at a brokerage without Back Office", product: "Broker OS funding", segment: "QuickBooks brokerages, " + SEG,
      decision: "Generate the CDA and contribution letters in Broker OS", claimType: "workflow",
      wouldChangeMind: "QuickBooks shops already produce CDAs elsewhere without pain" },
    inspired: ["MELWS"], claim: { GONG: "commercial", ONBCX: "prevalence" },
  },
  "offboard-deals": {
    card: { userJob: "Broker / office manager offboarding an agent", product: "Broker OS people", segment: SEG,
      decision: "Capture destination and a release/keep choice per deal", claimType: "workflow",
      wouldChangeMind: "Offboarding is handled outside the system and deals are always released" },
    inspired: ["MELWS"],
  },
  "associate-reports": {
    card: { userJob: "Broker / office manager at a large brokerage managing agents", product: "Broker OS people", segment: "Large brokerages, " + SEG,
      decision: "Ship associate reports: by office, quiet agents, licences, MLS listings with no file", claimType: "workflow",
      wouldChangeMind: "People-management support cases are about something else (e.g. login), not reporting" },
    inspired: ["MELWS"], claim: { SUPPORT2: "prevalence", PENDO: "prevalence" },
  },
  "training-record": {
    card: { userJob: "Onboarding staff verifying agent training", product: "Broker OS people", segment: SEG,
      decision: "Keep a training record on the agent profile", claimType: "workflow",
      wouldChangeMind: "Brokerages track training in an LMS they won't replace" },
    inspired: ["MELWS"],
  },
  "hr-notes": {
    card: { userJob: "Broker / office manager keeping notes on agents", product: "Broker OS people", segment: SEG,
      decision: "Shared and private HR notes on the profile", claimType: "workflow",
      wouldChangeMind: "Notes live in the brokerage's CRM/HR tool and won't move" },
    inspired: ["MELWS"],
  },
  prequal: {
    card: { userJob: "Recruiting / onboarding staff screening applicants", product: "Broker OS onboarding", segment: SEG,
      decision: "Pre-qualification questions before onboarding paperwork", claimType: "workflow",
      wouldChangeMind: "Brokerages screen before sending the sign-link, so the step adds friction" },
    inspired: ["MELWS"],
  },
  community: {
    card: { userJob: "Agents and office staff sharing office news and haves/wants", product: "Broker OS community (optional)", segment: "Intranet-heavy sites (200+ users), " + SEG,
      decision: "Ship community as an optional module, off by default, scoped to broadcast (notices, banners, recognition) rather than a feed", claimType: "prevalence",
      wouldChangeMind: "Intranet use is broad across sizes, or community drives cancellations" },
    inspired: ["MELWS"],
  },
};

/**
 * Read order proven by an execution record: an earlier commit whose code cites the same source, which shows it
 * was opened and used before the phase 3 decision was recorded in 69c4bb0. Key: "<feature>|<source>".
 */
const PROVEN: Record<string, { order: "before" | "after"; proof: string }> = {
  "closing-check|PUC": {
    order: "before",
    proof: "Cited in POC commit 4f451cd (2026-10-28, amendment handling: 'Customer ask (Eric, Oct 21)'), before the phase 3 commit 69c4bb0 (2026-11-02).",
  },
  "pre-review|OPP": {
    order: "before",
    proof: "Same locator ('win/loss signal') cited for compliance review in POC commit 553a591 (2026-10-31), before 69c4bb0 (2026-11-02).",
  },
};

/** Citations that point at the 2026-11-05 re-analysis were read after the phase 3 decision; the read log proves it. */
const REANALYSIS_PROOF =
  "Read log intelligence/evidence/reads/2026-11-05.jsonl (session cowork-fable-reanalysis, 2026-11-05) records the first opening of this source for this question, after the phase 3 commit 69c4bb0 (2026-11-02).";

export function retrievalFor(id: string, sources: { source: SourceKey; loc?: string }[]): RetrievalEntry[] {
  const e = CARDS_P3[id];
  if (!e) return [];
  return sources.map((s): RetrievalEntry => {
    const p = PROVEN[`${id}|${s.source}`] ?? (s.loc?.includes("evidence/reanalysis/") ? { order: "after" as const, proof: REANALYSIS_PROOF } : undefined);
    return {
      source: s.source,
      ...(s.loc ? { loc: s.loc } : {}),
      order: p ? p.order : "unknown",
      ...(p ? { proof: p.proof } : {}),
      role: e.inspired.includes(s.source) ? "inspired" : "validated",
    };
  });
}
