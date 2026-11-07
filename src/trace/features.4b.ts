/**
 * Phase 4b trace (2026-11-06 evening): AI inside the flows on top of 4a. Same process as 4a (4b-brief.md rules
 * 1–7): cards.4b.ts committed (18b8439) before any evidence was opened; every source opened through read_log.py
 * (session fable-4b); verbatim excerpts in learning/relevance/runs/4b/excerpts.json (git-ignored); every
 * citation judged by the two-pass judge (fresh subagents); citations.4b.gen.ts and retrieval.4b.gen.ts are
 * generated. Statuses come from relevance.ts, not from here.
 *
 * Rule 9 (4b): the AI is simulated. Every entry says so and the UI labels every AI output "simulated".
 */
import { CARDS_4B } from "./cards.4b";
import { CITATIONS_4B } from "./citations.4b.gen";
import { RETRIEVAL_4B } from "./retrieval.4b.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & { status?: never };
const SIM = "Deterministic function of seeded document fields (domain/ai.ts); no model is called. Proves the flow and the metering, not the model.";

const META: Meta[] = [
  {
    id: "ai-prereview",
    phase: 4,
    traceRun: "4b",
    newIn4b: true,
    deepens: ["pre-review", "reviewer-roles", "bulk-approve"],
    simulated: SIM,
    title: "E · AI pre-review on upload (metered)",
    route: "/reviews → New documents (AI column, as Priya); open a document → AI pre-review panel",
    area: "AI add-on",
    decisions: ["D2", "D6"],
    capabilities: ["tm.ai_doc_review", "tm.compliance_review"],
    why: "Every document that lands is pre-reviewed against the checklist rule it fills: missing signature or initials, blank required field, wrong form, with a suggested decision and a one-line summary. The queue shows AI-cleared paper first so a reviewer clears it in volume (that is where bulk-approve's job goes). The reviewer accepts the suggestion in one click (recorded in the thread as AI-suggested, accepted by …) or decides by hand. Nothing is approved or rejected without a person; every call is metered.",
    build: [
      { need: "Pre-review findings per document", cls: "build", evidence: "TW has the 'ai' entitlement (TokenServiceExtensions.cs) and no review model; phase 2 had sample findings on request." },
      { need: "Suggestion → decision through the review path", cls: "extend", evidence: "decideDoc (4a C: rejection becomes an owned task) is reused; the suggestion only pre-fills it." },
      { need: "Per-call metering", cls: "build", evidence: "No metering in TW code (phase 2 ai-metering finding); data.aiCalls is the meter." },
    ],
    sinceV1: "Phase 2: AI review ran only on request with sample findings and a counter. 4b: runs as documents land (switchable), suggests a decision, feeds the queue order, and is metered per call.",
    sinceP3: "New in 4b. Deepens pre-review (phase 3) and reviewer-roles (4a C).",
    validate: "The VRS operations lead would not give AI control of approvals: does a suggest-only design satisfy that, or is the objection to AI reading the documents at all?",
  },
  {
    id: "ai-pay",
    phase: 4,
    traceRun: "4b",
    newIn4b: true,
    deepens: ["ai-prereview", "ai-metering"],
    title: "D6 question 2 · Will customers pay for AI review?",
    route: "/reviews → AI usage card; Demo panel → AI document review off → price cards",
    area: "AI add-on",
    decisions: ["D6", "D7"],
    capabilities: ["tm.ai_doc_review"],
    why: "D6 says AI review is a separately charged function. The POC keeps that: a usage meter by kind, a price card wherever an AI flow would appear while the licence is off. The trace question is whether anyone has said they would pay. No customer source either way: reps pitch it as included and no call mentions a charge (one origin, the Gong synthesis), which is below the bar for a contradiction. A hypothesis, set by the rules, not by the decision.",
    build: [
      { need: "Entitlement", cls: "reuse", evidence: "TW 'ai' module entitlement." },
      { need: "Meter by call kind", cls: "build", evidence: "data.aiCalls; the price itself is GTM's (D7)." },
    ],
    sinceV1: "Phase 2 ai-metering showed a counter. 4b meters every call by kind and shows the price card when the licence is off.",
    sinceP3: "New in 4b. Carries the second D6 evidence question from the phase 4 plan.",
    validate: "Ask the next three brokerages that raise AI review whether they expect it included; D6 stays at risk until one says they would pay.",
  },
  {
    id: "ai-amendment",
    phase: 4,
    traceRun: "4b",
    newIn4b: true,
    deepens: ["closing-check"],
    simulated: SIM,
    title: "F · Amendment reader proposes the closing-date change",
    route: "/transactions → the 'amendment uploaded' deal (as its agent) → Answer",
    area: "AI add-on",
    decisions: ["D2", "D6"],
    capabilities: ["tm.ai_doc_review", "tm.transaction_management"],
    why: "When an amendment is uploaded the AI reads it and proposes the new closing date (and price if changed) with the line it read it from. The agent confirms; confirmation goes through the existing closing-date path, so a locked file still raises a change request for compliance and dashboards move only after confirmation. The PUC customer's yes/no prompt is the floor; this is the ceiling.",
    build: [
      { need: "Read the amendment", cls: "build", evidence: "No extraction in TW or Workspace; simulated here." },
      { need: "Confirm through change requests", cls: "reuse", evidence: "confirmClosingDate / requestChange (phase 2–3) unchanged." },
    ],
    sinceV1: "Phase 3 asked the yes/no question on upload (M1, PUC). 4b pre-fills the answer from the document and asks for confirmation.",
    sinceP3: "New in 4b. Deepens closing-check.",
    validate: "Controllers (call 42) want a queue for admin when critical dates change: confirm that the change request, not the proposal, is what their workflow needs.",
  },
  {
    id: "ai-phase-answers",
    phase: 4,
    traceRun: "4b",
    newIn4b: true,
    deepens: ["checklist-rules", "broker-checklist"],
    simulated: SIM,
    title: "G · Phase answers proposed from the documents",
    route: "/transactions → a deal with documents (as its agent) → About this deal → Read answers from the documents",
    area: "AI add-on",
    decisions: ["D3", "D6"],
    capabilities: ["tm.ai_doc_review", "tm.conditional_rules"],
    why: "The deal's phase questions (financing, land, HOA, pre-1978, manufactured) get an answer proposed from an uploaded document, labelled with the document and the line. The agent confirms each one; confirmed answers drive the 4a rule modifiers exactly as typed answers do. Where no document supports an answer the question stays open: the AI never defaults.",
    build: [
      { need: "Read answers from documents", cls: "build", evidence: "Simulated; Workspace asks the questions (guided intake), nothing reads them." },
      { need: "Apply through setCondition", cls: "reuse", evidence: "Same guards and history as a typed answer." },
    ],
    sinceV1: "Phase 1–2: guided intake questions typed by the agent. 4b proposes them from the paper.",
    sinceP3: "New in 4b. Deepens checklist-rules (4a A). The Compass team's 'not another task list' (call 45) is filed as evidence: the judge reads it as supporting proposals that take work off the agent rather than adding a step. After critic R4 the reader reads only what a document says (its extract), never the deal's own answers, and proposes nothing where the document is silent.",
    validate: "Agents skip property details today (VRS): does a proposed answer get confirmed, or skipped like the question was?",
  },
  {
    id: "ai-cda-draft",
    phase: 4,
    traceRun: "4b",
    newIn4b: true,
    deepens: ["cda-generation", "cap-tracking"],
    simulated: SIM,
    title: "H · CDA draft with split, cap, referral and price flags",
    route: "/funding → a deal waiting on funding (as Marcus) → Draft the CDA with AI",
    area: "AI add-on",
    decisions: ["D3", "D6", "D11"],
    capabilities: ["tm.ai_doc_review", "bo.disbursement_funding", "bo.commission_calc"],
    why: "From the funding request (figures, contributions, parties) the AI drafts the CDA and flags anomalies, each a comparison against a record: the agent record's plan against the cap plan the module holds, cap remainder below the split (module on), a referral fee with no named referral party, the price typed on the request against the contract, no title company. The admin checks and clears each blocking flag (the flag stays on the record with who cleared it), then approves; approval posts through the same CDA step as a hand-entered one.",
    build: [
      { need: "Draft from the request", cls: "extend", evidence: "domain/cda.ts figures (phase 2 mock of Back Office's CDA) feed the draft." },
      { need: "Anomaly flags", cls: "build", evidence: "Back Office support shows cap and split disputes are about explainability; no flagging exists." },
      { need: "Post through postCDA", cls: "reuse", evidence: "Phase 3 M2 / 4a D unchanged." },
    ],
    sinceV1: "Phase 3 generated the CDA on approval. 4b drafts it first and says what looks wrong.",
    sinceP3: "New in 4b. Deepens cda-generation and cap-tracking (D11 proposed; the cap flag only appears with the module on).",
    validate: "Call 44's bar is one button that creates the DA and emails title: does a draft-with-flags step speed that up or add a step for the clean 80%?",
  },
  {
    id: "ai-time-saved",
    phase: 4,
    traceRun: "4b",
    newIn4b: true,
    deepens: ["ai-prereview"],
    title: "D6 question 1 · Does AI review save reviewer time?",
    route: "/reviews → New documents (AI-cleared first)",
    area: "AI add-on",
    decisions: ["D6"],
    capabilities: ["tm.ai_doc_review"],
    why: "The phase 4 plan asks the question; the POC can only show the mechanism (AI-cleared paper first, one-click accept). The trace records what customers say about review volume and what they expect of an AI first look. It does not claim a measured saving.",
    build: [{ need: "Measure time per document", cls: "build", evidence: "Nothing in the POC measures it; a pilot would." }],
    sinceV1: "New in 4b.",
    sinceP3: "New in 4b. Carries the first D6 evidence question from the phase 4 plan.",
    validate: "Pilot: time per document for one reviewer with and without the AI-cleared queue, over two weeks. Note on the trace: the BC and VRS transcript reads for this entry were logged after its decision (re-opened to cite); the decision itself was not to claim a saving.",
  },
];

/** Attach card, evidence (with judge verdicts), retrieval log and per-citation claim types, then let the rules set the status. */
export const FEATURES_4B: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_4B[m.id];
  const cits = CITATIONS_4B[m.id] ?? { evidence: [], against: [] };
  const claim = (c: Citation): Citation => {
    const t = e?.claim?.[c.source];
    return !c.claimType && t ? { ...c, claimType: t } : c;
  };
  const f: FeatureTrace = {
    ...m,
    status: "partial",
    evidence: cits.evidence.map(claim),
    ...(cits.against.length ? { against: cits.against.map(claim) } : {}),
    ...(e ? { card: e.card } : {}),
    retrieval: RETRIEVAL_4B[m.id] ?? [],
  };
  return applyRelevance(f);
});
