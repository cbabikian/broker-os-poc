/**
 * Lab run 4c trace (2026-11-09): AI that reads the file, on top of 4b. Same process as 4a / 4b: cards.4c.ts
 * committed before any evidence was opened for citation; every source opened through read_log.py (session lab-4c);
 * verbatim excerpts in the intelligence layer's learning/relevance/runs/lab-4c/excerpts.json (git-ignored); every
 * citation judged by the two-pass judge (fresh subagents, run lab-4c); citations.lab-4c.gen.ts and
 * retrieval.lab-4c.gen.ts are generated. Statuses come from relevance.ts, not from here.
 *
 * The AI in 4c is NOT simulated: a real model ran once at build time over fictional documents (a fresh session with
 * no files, standing in for form-recognition-service) and its output is replayed from src/fixtures/ai, every quote
 * verified at its lines, scored blind against a planted-issue answer key (tests/ai-answer-key). `recorded` says so.
 */
import { CARDS_4C } from "./cards.4c";
import { CITATIONS_LAB_4C } from "./citations.lab-4c.gen";
import { RETRIEVAL_LAB_4C } from "./retrieval.lab-4c.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & { status?: never };
const RECORDED =
  "Recorded model output (claude-fable-5-1, fresh session with no files, prompt v1, 2026-11-09) replayed from src/fixtures/ai; a stand-in for form-recognition-service, not its output. Every finding shows page, lines and the verbatim text; a quote that does not occur at its lines is dropped by the freezer and never shown. Scored blind against tests/ai-answer-key (counts, not percentages).";

const META: Meta[] = [
  {
    id: "ai-review-depth",
    phase: 4,
    traceRun: "lab-4c",
    newIn4b: false,
    deepens: ["ai-prereview", "pre-review", "reviewer-roles"],
    simulated: RECORDED,
    title: "E · First look: the AI reads the whole file (4c)",
    route: "/reviews → a 4c file (First look badge) → centre pane 'First look'; click a finding → Document at its lines",
    area: "AI add-on",
    decisions: ["D2", "D6"],
    capabilities: ["tm.ai_doc_review", "tm.compliance_review"],
    why: "4b checked presence from a document's title; the reviewer called it very basic. 4c gives one report per file written the way a conveyance person's first pass reads: what blocks review and what to check, then findings by level (presence, execution incl. initialed strike-outs, consistency across documents and with the deal record, what this deal requires). Every finding carries the page, the lines and the exact text it read, what it compared with, the model's confidence and a suggested fix; the reviewer accepts (the document is rejected through the usual thread, marked AI-suggested), disagrees or dismisses. The AI approves nothing. The form-recognition-service already emits this shape (tier, category, page, box, suggested fix) and a cross-document packet check, so the report is designed on the service's contract; the fixtures stand in for its output until it runs on the same packages.",
    build: [
      { need: "Presence, execution and cross-document findings", cls: "extend", evidence: "form-recognition-service@3c09c9c: IssueDto (tier, category, page, box, suggestedFix), RuleKinds SignatureRequired / InitialsRequired / ValueStruck / DateOrder, PacketDto cross-document facts. Contract observed in code, output on these documents not observed: the fixtures are a general model's stand-in in a compatible shape, so this is Extend until the service has run on the same packages." },
      { need: "What this deal requires (level 4)", cls: "extend", evidence: "DocumentRequiredIf / AttachmentIncorporated in the service + the POC's 4a rules and standing waivers." },
      { need: "Finding → rejection through the thread", cls: "extend", evidence: "decideDoc (4a C) reused; the finding pre-fills reason and note; provenance 'AI-suggested, accepted by'." },
      { need: "Metering once per file and fixture version", cls: "build", evidence: "tx.aiMetered (plan critic P11); a reload never re-meters." },
    ],
    sinceV1: "Phase 2: sample findings on request. 4b: presence-level suggestion per document, simulated. 4c: a recorded model reads the package; four levels; every finding sourced to lines.",
    sinceP3: "New in 4c. Deepens ai-prereview (4b).",
    validate: "Smoke score on fictional text: 8 of 8 planted issues found, 15 unplanted findings (most real against the deal record), 3 findings on a clean file. Ask a conveyancer to grade the unplanted ones; then run the real service on the same packages and compare.",
  },
  {
    id: "ai-amendment-depth",
    phase: 4,
    traceRun: "lab-4c",
    newIn4b: false,
    deepens: ["ai-amendment", "closing-check"],
    simulated: RECORDED,
    title: "F · Amendment read whole (4c)",
    route: "/transactions/<4c deal> → banner 'Amendment read' → Documents tab → reading panel",
    area: "AI add-on",
    decisions: ["D6"],
    capabilities: ["tm.ai_doc_review", "tm.transaction_file"],
    why: "4b read one closing date and one price. 4c reads every changed term from → to with the amendment line and the line it changed, checks the amendment against earlier amendments (supersedes / contradiction), checks its own execution, says what it checked and found unchanged (the trust limit: unchanged is not the same as not read), and lists what confirming would move downstream as predictions. Confirming a term uses the deal's own paths: closing date and price go through the closing check or a change request on a locked file; other terms are recorded on the history. The phase answers never move from here (plan critic P10). A file past funding shows the reading read-only.",
    build: [
      { need: "Read changed terms with sources", cls: "extend", evidence: "form-recognition-service /v1/fields:extract reads values against the form's field list; the from → to diff against the record and earlier amendments is new." },
      { need: "Confirm through locked-field paths", cls: "reuse", evidence: "confirmClosingDate / requestChange (phase 3, 4b R1): marked confirmed only when the write happened." },
      { need: "Downstream predictions", cls: "build", evidence: "reviewDueDate (lab H1), funding request, notices: computed as text, nothing changes until confirmed." },
    ],
    sinceV1: "Phase 3: a yes/no prompt. 4b: one date and price proposed. 4c: the whole amendment, the chain, execution, unchanged terms, predictions.",
    sinceP3: "New in 4c. Deepens ai-amendment (4b) and closing-check (phase 3).",
    validate: "Smoke score: 10 of 10 planted term changes found (incl. the supersedes chain and the seller-only initials); 5 extra terms (the reduction restated, loan amount to $0, the financing deadline dropped) and a 'broker acknowledgment without signature lines' execution note on three amendments with no planted execution defect. Does a TC want the extras, or only the terms that move a field?",
  },
  {
    id: "ai-phase-depth",
    phase: 4,
    traceRun: "lab-4c",
    newIn4b: false,
    deepens: ["ai-phase-answers", "checklist-rules", "broker-checklist", "next-action"],
    simulated: RECORDED,
    title: "G · Phase answers read from the package, with sources and consequences (4c)",
    route: "/transactions/<4c deal>?tab=details → 'Answers read from the documents' → Read the documents",
    area: "AI add-on",
    decisions: ["D6"],
    capabilities: ["tm.ai_doc_review", "tm.checklists"],
    why: "4b proposed answers from a title-derived extract. 4c answers all twelve phase questions from the package with the lines each came from and the model's confidence; where two documents disagree it shows both and resolves nothing; where nothing speaks to a question it says so (its own state, not a nag). Each answer shows what confirming would add to or remove from the checklist. Re-reading is manual and keeps confirmed answers; confirming applies through setCondition like the toggle.",
    build: [
      { need: "Deal facts read from documents", cls: "extend", evidence: "The service's packet check already reads financing and other deal facts across documents; the twelve-question mapping and conflict state are new." },
      { need: "Consequences per answer", cls: "reuse", evidence: "computeRequirements with the answer toggled (4a A rules, lab H4 standing waivers)." },
    ],
    sinceV1: "Phase 3: typed Yes/No. 4b: proposals from an extract. 4c: sources, conflicts, no-evidence state, consequences.",
    sinceP3: "New in 4c. Deepens ai-phase-answers (4b) and checklist-rules (4a).",
    validate: "Smoke score: 71 of 72 question answers matched the key (the miss: water district inferred from 'city of Austin water' instead of 'no evidence'). The reader's financing answer on a cash-conversion amendment came back as a conflict, not a proposal: do agents want the amendment to win automatically?",
  },
  {
    id: "ai-cda-depth",
    phase: 4,
    traceRun: "lab-4c",
    newIn4b: false,
    deepens: ["ai-cda-draft", "cda-generation", "cap-tracking"],
    simulated: RECORDED,
    title: "H · Funding request checked against the documents (4c)",
    route: "/funding → a 4c file's card → 'Funding request vs the documents'",
    area: "AI add-on",
    decisions: ["D5", "D6", "D11"],
    capabilities: ["tm.ai_doc_review", "bo.cda"],
    why: "4b drafted a CDA from typed figures with five flags. The plan critic (P9) cut the drafting: a second source of truth for money against Back Office. 4c reconciles instead: price, closing date, commission rate, split, referral, title company and cap, each as what the documents say (with the line) against what the request typed, with a severity and a suggested fix. The CDA's figures still come from the funding request and Back Office; the admin marks each disagreement checked (fix the request) or cleared (the request is right).",
    build: [
      { need: "Read commission, referral and title terms", cls: "extend", evidence: "fields:extract reads values; mapping to the seven facts is new." },
      { need: "Compare with the funding request", cls: "build", evidence: "FundingRequest gained requestedClosingDate / requestedSplit / requestedTitleCompany / referral so there is something to compare with." },
      { need: "CDA figures", cls: "reuse", evidence: "domain/cda.ts figures and postCDA untouched in substance (one guard so a lettered deal id never yields NaN); nothing here writes money." },
    ],
    sinceV1: "Phase 3: CDA generated from the file. 4b: AI draft with flags. 4c: flags only, each sourced to a document line; no drafted figures.",
    sinceP3: "New in 4c. Deepens ai-cda-draft (4b).",
    validate: "Smoke score: 7 of 7 planted disagreements found and every expected agreement right (counts in tests/ai-answer-key/score-v1-first-run.json); the request side shown in the panel is the record's, not the model's (critic X2). The model also listed observations outside the seven facts (shown collapsed). Would a bookkeeper want them?",
  },
  {
    id: "ai-discoverability",
    phase: 4,
    traceRun: "lab-4c",
    newIn4b: false,
    deepens: ["ai-prereview", "ai-amendment", "ai-phase-answers", "ai-cda-draft"],
    designChoice: "Placement and scripted scenarios are a design choice; the only testimony is the product director's (he could not find three of the four 4b features). No customer source on where AI output should surface.",
    title: "I · The AI where the work is, plus Scenarios (4c)",
    route: "/ → 'What the AI has for you'; /scenarios; badges on /reviews rows; banners on deals; funding cards",
    area: "AI add-on",
    decisions: ["D6"],
    capabilities: ["tm.ai_doc_review"],
    why: "Dan could not find three of the four 4b flows. 4c puts each flow where its job happens (review queue badge and centre pane, amendment banner on the deal, answers on Details, reconciliation on the funding card), adds a per-role summary on Home with deep links, keeps the entry point visible when the licence is off (price card), and adds a Scenarios menu with nine scripted, resettable walks whose promises are tested against the fixtures. Measured by a fresh-eyes check before and after: clicks from Home fell from 3 / 8 / 6 / 2 to 1 / 2 / 2 / 1 with no wrong turns.",
    build: [
      { need: "Per-role AI summary", cls: "build", evidence: "aiSummaryFor (domain/ai4c.ts) over the visible deals." },
      { need: "Scenario reset", cls: "build", evidence: "resetScenario restores one deal's subtree from the seed (plan critic P15)." },
    ],
    sinceV1: "New in 4c.",
    sinceP3: "New in 4c.",
    validate: "Fresh-eyes check after the build: 4 of 4 found, 1–2 clicks each; the tester still flagged two deep links that landed one step short (fixed) and the unread-answers state (fixed). Repeat with a person who has never seen the POC.",
  },
];

export const FEATURES_4C: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_4C[m.id];
  const cits = CITATIONS_LAB_4C[m.id] ?? { evidence: [], against: [] };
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
    retrieval: RETRIEVAL_LAB_4C[m.id] ?? [],
  };
  return applyRelevance(f);
});
