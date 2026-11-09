/**
 * Question cards for phase 4b (AI-native flows on top of 4a), written on 2026-11-06 evening BEFORE any
 * evidence was opened for this phase (build rule 1, 4b-brief.md). Segment and source labels inherit the 4a
 * wording so the calibrated judge sees what it was calibrated on.
 *
 * Read order for every citation comes from the append-only read log (session fable-4b): retrieval.4b.gen.ts.
 */
import type { CardEntry } from "./cards";

const SEG = "US and Canadian brokerages moving from TransactionDesk / zipForms / Workspace to Broker OS";

export interface CardEntry4b extends CardEntry {
  newIn4b: true;
  /** Which 4a / phase 3 feature this flow deepens. */
  deepens: string[];
}

export const CARDS_4B: Record<string, CardEntry4b> = {
  "ai-prereview": {
    card: {
      userJob: "Compliance reviewer (or admin / TC with review rights) clearing documents as they land on a file, in volume",
      product: "Broker OS review, AI pre-review (metered add-on, D6)",
      segment: SEG,
      decision: "Pre-review each uploaded document with AI against the checklist rule it fills (missing signature, blank required field, wrong form, date out of range), propose approve / reject-with-reason per finding plus a one-line summary, surface AI-cleared documents first in the queue; the reviewer accepts or overrides, nothing is decided without a person; every call metered under the aiReview licence",
      claimType: "workflow",
      wouldChangeMind: "Reviewers don't want machine suggestions on compliance decisions, or they want a full automatic approval rather than suggestions, or the paper volume per reviewer is too small for a cleared-first queue to matter",
    },
    inspired: ["GONG", "BC", "DAN"],
    claim: { PENDO: "prevalence", BC: "workflow", VRS: "workflow", DAN: "workflow" },
    newIn4a: false, newIn4b: true, deepens: ["pre-review", "reviewer-roles", "bulk-approve"],
  },
  "ai-pay": {
    card: {
      userJob: "Broker-owner deciding whether to buy AI review as a separately charged function (per file or per token) on top of Broker OS",
      product: "Broker OS AI review packaging (D6)",
      segment: SEG,
      decision: "Charge AI review separately with a visible usage meter and a price card when the licence is off (D6); the POC shows the Broker OS side only",
      claimType: "commercial",
      wouldChangeMind: "Customers expect AI review to be included in the subscription, or reps have already sold it as included and buyers would churn at a separate charge, or nobody has said they would pay",
    },
    inspired: ["DAN", "GONG"],
    claim: { GONG: "commercial", DAN: "commercial" },
    newIn4a: false, newIn4b: true, deepens: ["ai-prereview"],
  },
  "ai-amendment": {
    card: {
      userJob: "Agent uploading an amendment, and the admin / controller who must act on a changed closing date or price",
      product: "Broker OS transaction (locked critical fields, change requests)",
      segment: SEG,
      decision: "When an amendment is uploaded, AI reads it and proposes the new closing date (and price if changed) as a change request on the locked fields with the source line shown; the agent or admin confirms through the existing change-request path and dashboards update only after confirmation",
      claimType: "workflow",
      wouldChangeMind: "Amendments rarely change the closing date, or admins prefer the agent to retype the date with a yes/no prompt, or a silent automatic update is wanted instead of a confirmed one",
    },
    inspired: ["PUC", "GONG", "MELWS"],
    claim: { FEEDBACK: "prevalence" },
    newIn4a: false, newIn4b: true, deepens: ["closing-check"],
  },
  "ai-phase-answers": {
    card: {
      userJob: "Agent answering the deal's phase questions (financing, land, in-house, HOA) that decide which checklist items apply",
      product: "Broker OS checklists (4a rule modifiers)",
      segment: SEG,
      decision: "Propose each phase answer from an uploaded document (contract financing paragraph, listing property type) labelled with its source document; the agent confirms; unanswered where no document supports an answer, never defaulted",
      claimType: "workflow",
      wouldChangeMind: "Agents answer the questions correctly already, or brokerages want the questions answered by staff not inferred from documents, or the conditional items are too few to matter",
    },
    inspired: ["GONG", "VRS", "RULES"],
    claim: { RULES: "prevalence" },
    newIn4a: false, newIn4b: true, deepens: ["checklist-rules", "broker-checklist"],
  },
  "ai-cda-draft": {
    card: {
      userJob: "Admin / bookkeeper turning a funding request into a CDA and catching split, cap, referral and price errors before it goes to title",
      product: "Broker OS funding (CDA; cap module optional, proposed D11)",
      segment: SEG,
      decision: "AI drafts the CDA from the funding request (parties, gross, splits, deductions, net) and flags anomalies (split differs from plan, cap remainder below the split, referral fee without a referral party, CDA price differs from contract); the admin reviews the flags and approves through the existing postCDA path",
      claimType: "workflow",
      wouldChangeMind: "CDAs are produced in accounting without error-prone hand steps, or admins distrust a drafted CDA more than a blank one, or anomalies are caught elsewhere (title, Back Office)",
    },
    inspired: ["GONG", "VRS", "SUPPORT2"],
    claim: { SUPPORT2: "workflow", MELWS: "workflow" },
    newIn4a: false, newIn4b: true, deepens: ["cda-generation", "cap-tracking"],
  },
  "ai-time-saved": {
    card: {
      userJob: "Broker-owner and compliance lead judging whether AI pre-review saves reviewer time",
      product: "Broker OS review, AI pre-review (D6 evidence question 1)",
      segment: SEG,
      decision: "Claim that an AI-cleared-first queue reduces reviewer time per document; the POC shows the mechanism and the trace records what the evidence says about review volume and time, not a measured saving",
      claimType: "prevalence",
      wouldChangeMind: "Reviewers spend little time per document today, or the time goes to chasing agents rather than reading documents, so a cleared queue saves nothing",
    },
    inspired: ["PENDO", "GONG"],
    claim: { GONG: "workflow", PENDO: "prevalence" },
    newIn4a: false, newIn4b: true, deepens: ["ai-prereview"],
  },
};

export const FEATURE_IDS_4B = Object.keys(CARDS_4B);
