/**
 * How the system learned, phase by phase: what evidence went in, what it changed, what the critic
 * caught, and the corrections that changed how we read evidence. For the exec demo: the same
 * scenarios shown at phase 1, 2 and 3.
 */
import { FEATURES } from "./features";
import type { FeatureTrace, PocPhase } from "./types";

/** Phase 1 features existed in the first pass; "New" in sinceV1 means phase 2 unless set. */
export const phaseOf = (f: FeatureTrace): PocPhase =>
  f.phase ?? (/^new\b/i.test(f.sinceV1.trim()) ? 2 : 1);

/** Features traced under the 4a process (the 14 rebuilt ones plus A–D). */
export const tracedIn4a = (f: FeatureTrace) => f.traceRun === "4a";
/** Lab run 4a-exploratory: the hypothesis features. */
export const isHypothesis = (f: FeatureTrace) => Boolean(f.hypothesis);
/** Features traced under the 4b process (AI flows + the two D6 questions). */
export const tracedIn4b = (f: FeatureTrace) => f.traceRun === "4b";
/** Lab run 4c: the AI-reads-the-file entries. */
export const tracedIn4c = (f: FeatureTrace) => f.traceRun === "lab-4c";
/** Every evidence-rule run (read-order stats). */
/** Phase 5 (lab run 5): onboarding. */
export const tracedIn5 = (f: FeatureTrace) => f.traceRun === "lab-5";
export const tracedIn6 = (f: FeatureTrace) => f.traceRun === "lab-6";
export const tracedIn7 = (f: FeatureTrace) => f.traceRun === "lab-7";
/** Lab run 8 (story v2, a draft positioning): shown with phase 7, traced as its own run. */
export const tracedIn8 = (f: FeatureTrace) => f.traceRun === "lab-8";
/** Lab run 9 (answers to the run 8 buyer test; story v2 is still a draft): shown with phase 7. */
export const tracedIn9 = (f: FeatureTrace) => f.traceRun === "lab-9";
export const tracedUnderRules = (f: FeatureTrace) => tracedIn4a(f) || tracedIn4b(f) || tracedIn4c(f) || tracedIn5(f) || tracedIn6(f) || tracedIn7(f) || tracedIn8(f) || tracedIn9(f);

export interface PhaseSummary {
  phase: PocPhase;
  date: string;
  name: string;
  /** Route to see this phase running, if it's preserved. */
  route?: string;
  evidenceIn: string[];
  /** Documents in the evidence index at the end of the phase, when known. */
  sources?: number;
  decisions: string[];
  /** Critic runs and the finding-id prefixes they produced (counts come from critic.ts). */
  critic: { runs: string; prefixes: string[] };
  /** Corrections that changed how the system reads evidence (learning/corrections.md). */
  lessons: string[];
}

export const PHASES_SUMMARY: PhaseSummary[] = [
  {
    phase: 1,
    date: "Oct 28–29",
    name: "First pass + onboarding branch",
    route: "/v1",
    evidenceIn: [
      "Broker OS strategy decks and roadmap",
      "Sales and SE demo transcripts, product update call",
      "Workspace usage exports (2020, 2023, 2026) and the Workspace rules export",
      "Melissa's Lovable flow",
    ],
    decisions: ["D1–D8 recorded as Dan's decisions"],
    critic: { runs: "Oct 29 (onboarding branch)", prefixes: ["C"] },
    lessons: [
      "Build-new steps must show 'Not built', never done (critic C2).",
      "Gates that nothing enforces are claims, not features (critic C1).",
    ],
  },
  {
    phase: 2,
    date: "Oct 31",
    name: "Second pass + phase 2",
    route: "/v2",
    evidenceIn: [
      "50 Gong calls (Dec 2025 – Oct 2026)",
      "Two years of Salesforce win/loss, then won deals added to scoring",
      "Support cases Apr 1 – Jul 24 2026",
      "Back Office and Workspace code scans",
      "12 competitors' public claims",
    ],
    sources: 73,
    decisions: ["D2 grounded, D6 at risk, D9 new (Platform Agent API)"],
    critic: { runs: "Oct 31 ×2 (second pass, phase 2)", prefixes: ["K", "P"] },
    lessons: [
      "A rep pitching a feature is not buyer demand: the Home banner was downgraded to hypothesis.",
      "Pay follows the agent of record: deals in review don't move at offboarding.",
      "Count won deals, not just lost ones; read each against the 34% base rate.",
    ],
  },
  {
    phase: 3,
    date: "Nov 2",
    route: "/v3",
    name: "Third pass: deep review and Melissa's gaps",
    evidenceIn: [
      "Dan + Melissa working session on POC v2 (14 gaps)",
      "In-app feedback for Transact, Forms Editor, Authentisign, TransactionDesk (12 months) + Transact all-ratings baseline (65,900)",
      "Pendo, TransactionDesk + zipForms, last 90 days",
      "444 onboarding cancellation escalations and 336 Transact implementations",
      "Support Jul 25 – Sep 29 (50,517 cases)",
      "Workspace usage by site size, same-site cohort, KW check",
    ],
    sources: 82,
    decisions: ["D10 intranet scoped by segment (new)"],
    critic: { runs: "Nov 2 (third pass)", prefixes: ["N"] },
    lessons: [
      "Comments and ratings answer different questions: the 21% who comment are a self-selected subset and average 2.38 (whether they are the more involved users is a hypothesis to test by joining comments to usage); all 65,900 ratings average 3.85 and are rising. Use comments for what to fix, all ratings for the trend.",
      "The intranet decline isn't churn or KW: same-site cohort fell 72%, and KW was never in the exports.",
      "Words that describe the process (onboarding, training) are noise in onboarding cancellations.",
      "Evidence decides, Melissa's sessions guide: her walkthrough told us where to look and how Workspace works, but a feature is only grounded once customer evidence (calls, support, usage, win/loss) backs it. Four features were labelled grounded too early and moved back to partial until it does.",
      "Every rule shown on screen needs code and a test: two on-screen claims had neither (critic N4, N5).",
    ],
  },
  {
    phase: 4,
    date: "Nov 6",
    name: "Phase 4a: rebuilt under the evidence-relevance rules, plus A–D; 4b: AI inside the flows (simulated, metered)",
    evidenceIn: [
      "Same sources as phase 3, re-read through the append-only read log (session fable-4a): the 2026-11-05/06 re-analysis, Melissa WS, Pendo, feedback, onboarding, support, and the primary transcripts (VRS, BC, Product Update Call, three Gong calls)",
      "Dan's citation labels (30 rows) and the calibrated two-pass judge",
      "Dan's notes on the four comparison briefs (2026-11-06)",
    ],
    decisions: ["D5 parity must include admin-asset migration (B)", "D11 cap tracking proposed (D)", "D10 broadcast-first (community rescoped)"],
    critic: { runs: "Nov 6 (4a build)", prefixes: ["Q"] },
    lessons: [
      "Card before retrieval: every feature's question card was committed before any evidence was opened, so relevance is judged against a fixed question, not fitted to the evidence found.",
      "Read order comes from the append-only log, not from commit dates: for 95 of 98 citations the cited source file was opened before the feature's decision was logged, 3 after (re-opened to cite), none unknown (phase 3: 2 of 27). What the log proves is file-level: a call number or timestamp is a position inside the file that was read.",
      "Excerpts carry who and where: every paraphrase was judged against a verbatim excerpt kept outside git; the judge sent five paraphrases back for asserting 'Workspace has this' when the excerpt only listed the item.",
      "A card's segment is a filter the judge applies literally: 'US brokerages' scored every Canadian call off-segment until the card said 'US and Canadian' (card revision recorded in cards.ts).",
      "Three features stay design choices (bulk-approve, hr-notes, prequal): stakeholder testimony or usage alone is not a customer workflow source.",
      "4b (same evening): the four AI flows were traced the same way (cards.4b.ts before retrieval, session fable-4b, judge run 4b: 29 citations, all faithful, none below relevance 2). The AI is simulated and labelled so. Both D6 questions come out as hypotheses: nobody has said they would pay (reps pitch AI review as included; one origin, below the bar for 'contradicted') and nothing grounds a time saving. The 4b critic (R1–R18) found the AI flows thinner than their text: a confirm that did nothing, bulk approval losing provenance, a reader echoing the deal's answers, invented flags; all fixed the same evening.",
    ],
  },
];

export interface EvolutionScenario {
  id: string;
  title: string;
  who: string;
  p1: string;
  p2: string;
  p3: string;
  /** Where to run it now (phase 3), and in the frozen first pass. */
  route: string;
  v1Route?: string;
  v2Route?: string;
  features: string[];
}

export const EVOLUTION: EvolutionScenario[] = [
  {
    id: "ev-reject",
    title: "A listing agreement comes in with missing initials",
    who: "Priya (compliance), then Tomás",
    p1: "Nobody looks until the agent submits the whole file. Priya denies it with a note typed in the UI.",
    p2: "Same timing. The note is required and becomes a task for the agent; a second reviewer can't see the history.",
    p3: "It shows up in New documents the morning it's uploaded. Priya rejects it with a reason (Missing initials) and a note; the agent replies on the thread; Tomás picks it up and sees everything. The clean documents go in one bulk approval.",
    route: "/reviews",
    v1Route: "/v1/reviews",
    v2Route: "/v2/reviews",
    features: ["pre-review", "review-thread", "bulk-approve"],
  },
  {
    id: "ev-amend",
    title: "An amendment moves the closing date three days earlier",
    who: "Agent, then compliance and funding",
    p1: "The agent has to use the 'upload amendment' button to get the prompt; any other upload leaves the dashboard date stale.",
    p2: "Same, and the prompt changed the date even on a locked file (found and fixed in phase 3).",
    p3: "Any amendment raises 'Did this change the closing date?' and flags the file in the queue. On a locked file the new date becomes a change request for compliance; table-funded files say the CDA has to reach title first.",
    route: "/reviews",
    v1Route: "/v1/reviews",
    v2Route: "/v2/reviews",
    features: ["closing-check", "field-locks"],
  },
  {
    id: "ev-qbo",
    title: "A QuickBooks brokerage funds a table-funded deal",
    who: "Marcus (funding)",
    p1: "The page says 'Post to QuickBooks (not built)'. No CDA.",
    p2: "Clearer labels (critic K6b), still no CDA for title.",
    p3: "The agent's funding request lists a home-warranty contribution. Marcus generates the CDA and a contribution letter; the agent's copy is watermarked. Only the QuickBooks journal is still not built.",
    route: "/payouts",
    v2Route: "/v2/funding",
    v1Route: "/v1/funding",
    features: ["cda-generation", "funding-cda", "qbo-sync"],
  },
  {
    id: "ev-leave",
    title: "An agent leaves for a competitor",
    who: "Grace (office manager)",
    p1: "Not in the prototype.",
    p2: "Offboarding moves every working deal to one receiver; submitted deals stay for the broker.",
    p3: "Grace records where she's going, releases a stale listing to her, keeps an under-contract deal here, and the Associates report shows who joined and left.",
    route: "/onboarding",
    v2Route: "/v2/onboarding",
    features: ["offboarding", "offboard-deals", "associate-reports"],
  },
  {
    id: "ev-roster",
    title: "A licence expires and agents go quiet",
    who: "Melissa (broker)",
    p1: "Not in the prototype.",
    p2: "Not in the prototype.",
    p3: "Associates shows the expired licence (submission is blocked until the renewal is on file), the agents with no sign-in for 30 days, and a listing on the MLS with no file after 72 hours.",
    route: "/reports",
    features: ["associate-reports", "training-record", "hr-notes"],
  },
  {
    id: "ev-social",
    title: "A 300-agent brokerage wants its intranet; a 20-agent shop doesn't",
    who: "Melissa (broker)",
    p1: "Workspace-style Home with no evidence behind it.",
    p2: "Home banner at the top, labelled by source; no social.",
    p3: "Community is an optional module: off for the small shop, on for the large one, with structured channels and a three-post snippet on Home (D10).",
    route: "/",
    v1Route: "/v1",
    v2Route: "/v2",
    features: ["community", "home-banner"],
  },
];

export const featuresByPhase = () => {
  const out: Record<PocPhase, FeatureTrace[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
  for (const f of FEATURES) out[phaseOf(f)].push(f);
  return out;
};
