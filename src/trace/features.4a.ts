/**
 * Phase 4a trace (2026-11-06): the 14 phase 3 features re-traced under the evidence-relevance rules, plus
 * the four "New in 4a" features (A checklist-rules, B checklist-import, C reviewer-roles, D cap-tracking).
 *
 * Process, in this order (build brief rules 1–7):
 *   1. cards.ts was written and committed (bfb5589, 13:33 UTC) before any evidence was opened for 4a.
 *   2. Every source was opened through read_log.py (session fable-4a); decisions were logged with `decide`.
 *      retrieval.4a.gen.ts is generated from `read_log.py order`, so read order comes from the log.
 *   3. Every citation has a verbatim excerpt (≤ 40 words, names who/where) in the intelligence layer's
 *      learning/relevance/runs/4a/excerpts.json (git-ignored); this repo keeps paraphrase + locator only.
 *   4. The two-pass citation judge (fresh subagents, no files) judged every citation; citations.4a.gen.ts
 *      carries the verdicts. Three citations Dan removed as off-card on 2026-11-06 were not re-added.
 * Statuses are then set by the relevance rules (relevance.ts), not declared.
 */
import { CARDS_4A } from "./cards";
import { CITATIONS_4A } from "./citations.4a.gen";
import { RETRIEVAL_4A } from "./retrieval.4a.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & { status?: never };

/** Feature metadata. Evidence, card and retrieval are attached below from the generated files. */
const META: Meta[] = [
  // ---------- Part 1: the 14 phase 3 features ----------
  {
    id: "pre-review",
    phase: 3,
    traceRun: "4a",
    title: "Review along the way: New documents queue",
    route: "/reviews → New documents (as Priya)",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Compliance reviews each document as it lands, so most of the file is approved before the agent submits. Final review then catches what's left.",
    build: [
      { need: "Per-document review outside the submitted file", cls: "extend", evidence: "TW Broker Edition review is file-level (ReviewsQueryHandler.cs); document decisions exist." },
      { need: "Cross-deal new-documents queue", cls: "build", evidence: "No such query in TW; Workspace has the dashboard (workspace-main transact/detail)." },
    ],
    sinceV1: "Phase 1–2: documents were only reviewed after submission. Phase 3: any document on an active deal can be decided as it arrives; decisions are marked pre-review.",
    sinceP3: "Same feature. Trace rebuilt: Gong citations now point at named calls (17, 47) instead of a count; the OPP win/loss citation (judged off-card on 2026-11-06) is gone; one nuance kept (review-at-payment is the norm at one large brokerage).",
    validate: "At brokerages where review happens at payment (call 35), does a pre-review queue get used at all?",
  },
  {
    id: "bulk-approve",
    phase: 3,
    traceRun: "4a",
    title: "Bulk approve in the New documents queue",
    route: "/reviews → New documents",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Reviewers clear the clean documents in one go. Rejections still need a file view, a reason and a note.",
    build: [{ need: "Bulk document approval", cls: "extend", evidence: "zipForms has it (Pendo: bulk approval used in 90 days); TW has single-document decisions." }],
    sinceV1: "New in phase 3.",
    sinceP3: "Kept small and labelled a design choice: the only evidence is zipForms usage (prevalence), and no call or comment asks for it.",
    designChoice: "no customer workflow source; zipForms usage shows the action exists, not that reviewers ask for it",
  },
  {
    id: "review-thread",
    phase: 3,
    traceRun: "4a",
    title: "Reason on every rejection, and a review thread on each document",
    route: "/reviews/tx-006 (as Tomás, after Priya)",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "When one reviewer rejects on Monday and another reviews the new copy on Wednesday, the second sees why and what the agent said. The domain refuses a rejection without a reason and a note.",
    build: [
      { need: "Rejection reasons and comments per document", cls: "build", evidence: "TW review stores a decision, not a thread." },
      { need: "Agent notification of the reason", cls: "extend", evidence: "Correction becomes an owned task (4a feature C); email not built." },
    ],
    sinceV1: "Phase 1: note required in the UI only. Phase 2: note required, became an agent task. Phase 3: reason category + note enforced in the domain, threaded and visible to every reviewer.",
    sinceP3: "Trace rebuilt: the permissions-gap citations (TD help requests, support samples) moved to reviewer-roles, where the judge says they belong; the onboarding keyword count was dropped as off-card. Rejections now create owned tasks (feature C).",
  },
  {
    id: "closing-check",
    phase: 3,
    traceRun: "4a",
    title: "Any amendment asks whether the closing date moved",
    route: "/transactions (deal: Amendment uploaded, closing date not confirmed)",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "The closing date on review dashboards goes stale when an amendment moves it, and early approvals for table funding get missed. Any amendment flags the file until someone answers; locked files route the new date to compliance.",
    build: [
      { need: "Prompt and flag on amendment upload", cls: "build", evidence: "Not in Workspace or TW." },
      { need: "Read the new date from the form", cls: "extend", evidence: "Forms data flows back into TW transactions (Dan, Melissa WS @4:49); not wired here." },
    ],
    sinceV1: "Phase 1–2: a manual 'upload amendment' button opened the prompt, and it changed the date even on a locked file (fixed in phase 3). Phase 3: any amendment triggers it; locked files create a change request.",
    sinceP3: "Trace rebuilt from the primary texts: the Product Update Call (Eric Reed @52:23) is cited as itself, and the Ontario controllers' call (42) is cited from the transcript. All five citations judged relevant and supporting.",
    validate: "Does the amendment form carry the new date reliably enough to pre-fill it?",
  },
  {
    id: "file-lock",
    phase: 3,
    traceRun: "4a",
    title: "Filing only after post-closing review; then the file locks",
    route: "/funding → Filing",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Post-closing documents still have to arrive after approval, so filing waits for them, then nothing changes. A broker can waive a required item before filing, with the reason and approver recorded (4a feature A).",
    build: [{ need: "Filed state blocks writes", cls: "extend", evidence: "TW has a locked flag; filing is new." }],
    sinceV1: "Phase 2: Filing could complete at any time. Phase 3: needs post-closing phase and approved post-closing items; uploads, checklist and dates are then refused.",
    sinceP3: "Trace rebuilt: the 'no pay until approved' and 'mandatory items not removable' citations were judged to be other decisions (review-to-pay; checklist enforcement) and moved or dropped; the 72 split comment rows are kept as nuance (a lock must be reversible).",
  },
  {
    id: "broker-checklist",
    phase: 3,
    traceRun: "4a",
    title: "Summit's checklist: steps, not documents, by phase",
    route: "/transactions/tx-001?tab=checklist · /checklists",
    area: "Broker OS",
    decisions: ["D3"],
    capabilities: ["tm.checklists"],
    why: "Brokers want agents to do things their way (marketing in three places, telling the TC within 24 hours). These aren't documents. Required ones due by the current phase count toward submission.",
    build: [{ need: "Non-document checklist items per phase", cls: "extend", evidence: "TW checklists exist (tw:checklist:manage); item type without a document is new." }],
    sinceV1: "New in phase 3.",
    sinceP3: "Trace rebuilt: conditional items and waivers move to checklist-rules (A). The judge rates the step-vs-document decision as supported by two calls and Melissa, with four prevalence citations silent and one team against ('not another task list').",
    validate: "For teams whose brokerage already runs compliance (call 45), the step checklist must be optional per office.",
  },
  {
    id: "dual-agency",
    phase: 3,
    traceRun: "4a",
    title: "In-house deals: two files linked, each with its own funding and CDA",
    route: "/transactions (In-house deal scenarios)",
    area: "Broker OS",
    decisions: ["D3"],
    capabilities: ["bo.disbursement_funding"],
    why: "Two Summit agents on both sides keep separate files, funding requests and CDAs, and can't see each other's split. Compliance links them during review.",
    build: [
      { need: "Link two transactions", cls: "build", evidence: "No link between TW transactions." },
      { need: "Post the pair once to Back Office / QuickBooks", cls: "unknown", evidence: "Open question (Dan, 2026-11-06): how two linked files post once; Back Office / Broker Metrics reporting rule to confirm." },
    ],
    sinceV1: "New in phase 3.",
    sinceP3: "Trace rebuilt. The one Gong brokerage (call 38) wants one file with confidential separation, not two files: the judge marks it 'contradicts' the two-file design, so the validate question now includes the file model, not only posting.",
    validate: "Not whether the need is real (Dan, Melissa, call 38, INHO in 1,391 sites) but (1) how two linked files post once to Back Office / QuickBooks and (2) whether brokerages want two linked files or one file with confidential separation.",
  },
  {
    id: "cda-generation",
    phase: 3,
    traceRun: "4a",
    title: "CDA and contribution letters for brokerages without Back Office",
    route: "/funding (turn off Back Office in the Demo panel)",
    area: "Broker OS",
    decisions: ["D3"],
    capabilities: ["bo.disbursement_funding", "bo.quickbooks_sync"],
    why: "QuickBooks doesn't make a disbursement, so QuickBooks shops still need the CDA from somewhere. The agent's funding request lists contributions; each becomes a letter to title. With cap tracking on (D), the CDA recalculates the remaining cap.",
    build: [
      { need: "CDA document generation", cls: "extend", evidence: "Implemented in Workspace (workspace-main master@e9f726b: WorkspaceWeb/service/resource/funding_disburse.aspx); deployment not checked against a release record. Back Office has its own." },
      { need: "QuickBooks journal sync", cls: "build", evidence: "Not built (phase 2 label kept)." },
    ],
    sinceV1: "Phase 1–2: without Back Office the page said 'Post to QuickBooks (not built)'. Phase 3: Broker OS generates the documents; only the QuickBooks journal is not built.",
    sinceP3: "Trace rebuilt: the PUC funding-toggle citation and the call-50 nuance were judged other decisions and dropped; the support-permissions citation moved to reviewer-roles. Four citations remain, all judged relevant.",
  },
  {
    id: "offboard-deals",
    phase: 3,
    traceRun: "4a",
    title: "Offboarding: where they're going, and a choice per deal",
    route: "/onboarding → Agents & offboarding",
    area: "Broker OS",
    decisions: ["D9"],
    capabilities: ["ops.agent_offboarding"],
    why: "Stale listings often go with the agent, under-contract deals close here, and a high-value listing may stay. Released deals leave the pipeline and revenue reports.",
    build: [{ need: "Per-deal release / keep / agent closes", cls: "build", evidence: "Workspace terminate moves everything; per-deal choice is new." }],
    sinceV1: "Phase 2: all working deals moved to one receiver. Phase 3: per-deal choice plus destination; 'agent closes it here' needs a limited login (not built).",
    sinceP3: "Trace rebuilt with the same five sources; every citation judged relevant, four supporting.",
  },
  {
    id: "associate-reports",
    phase: 3,
    traceRun: "4a",
    title: "Associates: by office, quiet agents, licences, MLS listings with no file",
    route: "/reports → Associates (as Melissa)",
    area: "Broker OS",
    decisions: ["D9", "D10"],
    capabilities: ["ops.roster_hr", "data.brokerage_analytics"],
    why: "Large brokerages use these to call agents who've gone quiet, chase licences (an expired licence blocks submission), and catch listings on the MLS that never got a file.",
    build: [
      { need: "Roster with last sign-in", cls: "extend", evidence: "Platform users + Roster Service; sign-in events from Authentication API." },
      { need: "Licence expiry data", cls: "extend", evidence: "Roster Service / NAR lookups; state licence data is not confirmed." },
      { need: "MLS feed comparison", cls: "extend", evidence: "MLS connections exist (TD, zipForms MLS-Connect); the comparison is new." },
    ],
    sinceV1: "New in phase 3 (Office Reports had deal metrics only).",
    sinceP3: "Trace rebuilt: the Pendo 'TD Broker Tools – Agents' citation (off-card, Dan 2026-11-06) was not re-added; Gong citations now name the call behind each report (licence expiry 13, MLS-no-file 35, quiet agents 37).",
  },
  {
    id: "training-record",
    phase: 3,
    traceRun: "4a",
    title: "Training record on the agent's profile",
    route: "/reports → Associates → open Jordan",
    area: "Broker OS",
    decisions: ["D9"],
    capabilities: ["ops.training_lms"],
    why: "Onboarding courses and brokerage events land on the profile with hours and who verified them, so the gates and the reports read one record.",
    build: [{ need: "Training record + vendor feeds", cls: "build", evidence: "No training record in Workspace or Platform; vendor feeds not built." }],
    sinceV1: "Phase 2: training lived only inside onboarding. Phase 3: on the profile.",
    sinceP3: "Trace rebuilt from the BC brokerage transcript itself (course tracked in a spreadsheet column) plus Melissa; the three adjacent Gong calls are recorded as nuance (they want a library, not a record). Grounded on two origins, low n.",
  },
  {
    id: "hr-notes",
    phase: 3,
    traceRun: "4a",
    title: "HR notes on the profile, shared or private",
    route: "/reports → Associates → open Jordan (as Melissa)",
    area: "Broker OS",
    decisions: ["D9"],
    capabilities: ["ops.roster_hr"],
    why: "Brokers keep notes on agents, some shared with the agent, some not. Only the broker and office managers see or write them (enforced in actions).",
    build: [{ need: "HR notes", cls: "extend", evidence: "Workspace profile notes (workspace-main profile/); not in Platform." }],
    sinceV1: "New in phase 3.",
    sinceP3: "Kept small and labelled a design choice (4a brief): Melissa is the only workflow source; the BC personnel-template remark is adjacent, not a request for notes.",
    designChoice: "no customer workflow source; stakeholder testimony only",
  },
  {
    id: "prequal",
    phase: 3,
    traceRun: "4a",
    title: "Pre-qualification answers before onboarding paperwork",
    route: "/onboarding → Applicants",
    area: "Broker OS",
    decisions: ["D9"],
    capabilities: ["ops.recruiting", "ops.agent_onboarding"],
    why: "A short questionnaire on the sign-link (years licensed, deals, where from, what they expect) so staff only start paperwork for agents they want.",
    build: [{ need: "Questionnaire on the Authentisign sign-link", cls: "extend", evidence: "SignLinks capture fields; routing to Broker OS is mocked." }],
    sinceV1: "Phase 2: applicants arrived with name and email only. Phase 3: with pre-qualification answers.",
    sinceP3: "Kept small and labelled a design choice (4a brief): three adjacent calls describe a signed packet before access, none a questionnaire.",
    designChoice: "no customer workflow source; three adjacent calls, none asking for a questionnaire",
  },
  {
    id: "community",
    phase: 3,
    traceRun: "4a",
    title: "Community: broadcast first (notices, banners, recognition), feed optional",
    route: "Demo panel → Community module, then Home and /community",
    area: "Broker OS",
    decisions: ["D10"],
    capabilities: ["ops.intranet_notices"],
    why: "Off by default. When a brokerage turns it on, Home shows office notices, a banner and recognition first; the haves/wants feed is a second switch, because the usage cohort shows posts collapsed while notices held.",
    build: [{ need: "Channels and posts", cls: "extend", evidence: "Workspace Connect (workspace-main WorkspaceWeb/connect)." }],
    sinceV1: "Phase 1–2: no social. Phase 3: optional module per D10.",
    sinceP3: "Scope changed to broadcast-first with the feed as a separate switch (D10 re-analysis). Trace rebuilt: the USAGESIZE and ONBCX cancellation citations are gone (no text source / off-card); the 50-agent feed ask (call 33) is recorded as contradicting nuance.",
    validate: "Seat argument: compare licensed vs producing agents at intranet-heavy sites.",
  },

  // ---------- Part 2: new in 4a ----------
  {
    id: "checklist-rules",
    phase: 4,
    traceRun: "4a",
    newIn4a: true,
    title: "A · Checklist rules: conditional by deal, with recorded waivers",
    route: "/checklists → Requirements & steps (as Melissa) · /transactions/tx-4a1 (land deal: Lot 14, County Road 2210)",
    area: "Broker OS",
    decisions: ["D3"],
    capabilities: ["tm.conditional_rules", "tm.checklists"],
    why: "Items are Required, Suggested or Optional and switch on by deal type (sale or lease), side and property modifiers (land, manufactured home, in-house, financing), so a land deal doesn't demand a Seller's Disclosure Notice. A reviewer can waive a required item with the reason and approver recorded; office-mandatory items can't be removed by agents, who can add their own.",
    build: [
      { need: "Conditional requirement model", cls: "reuse", evidence: "Workspace TransactionDocumentRules already carry requirement level, modifiers and exemptibility (rules-jtbd profile); rules.tx.ts is generated from the TX profiles and extended here, not replaced." },
      { need: "Waiver with reason and approver", cls: "extend", evidence: "Phase 1 exemption requests exist (actions.ts requestExemption / decideExemption); a reviewer-initiated waiver with approver is new." },
      { need: "Agent-added items that can't touch office items", cls: "build", evidence: "TD help requests: agents can't add items; office mandatory items must not be removable. Not in TW checklists." },
    ],
    sinceV1: "New in 4a.",
    sinceP3: "New in 4a. Deepens broker-checklist and file-lock.",
    validate: "Which modifiers matter beyond the RULES families (land, manufactured, lease, in-house, financing)? Pilot the waiver record with 2–3 compliance teams.",
  },
  {
    id: "checklist-import",
    phase: 4,
    traceRun: "4a",
    newIn4a: true,
    title: "B · Checklist and template import, with a mapping success view",
    route: "/checklists → Import (as Melissa)",
    area: "Broker OS",
    decisions: ["D5"],
    capabilities: ["tm.checklists", "ops.agent_onboarding"],
    why: "The broker uploads a checklist or template export (CSV in the POC, demo data only). The importer maps each row into the checklist model and shows mapped / needs review / unmapped, plus a go-live readiness score per office. TD, zipForms and Workspace exports are recognised; a generic CSV lets a brokerage come from a competitor.",
    build: [
      { need: "Parse TD / zipForms / Workspace exports", cls: "build", evidence: "No importer in TW; export formats are assumed from the Pendo feature lists and the rules profile (validate on real exports)." },
      { need: "Mapping review UI with readiness score", cls: "build", evidence: "New surface; nothing comparable in Workspace or TW." },
      { need: "Generic competitor CSV", cls: "build", evidence: "Design choice (Dan, 2026-11-06); no customer evidence yet." },
    ],
    sinceV1: "New in 4a.",
    sinceP3: "New in 4a. The adoption gate: migration is what feedback commenters and TD help requests most often raise (used for what to fix, not severity).",
    validate: "The evidence is Workspace- and TD-shaped while most migrating brokerages are on TD and zipForms (TD checklists are 75% unique items): pilot on real TD / zipForms exports from 2–3 brokerages before trusting the readiness score. The competitor-CSV path is a design choice with no customer evidence.",
  },
  {
    id: "reviewer-roles",
    phase: 4,
    traceRun: "4a",
    newIn4a: true,
    title: "C · Reviewer roles per office; rejections become owned tasks",
    route: "/reviews → Rejections and Review rights (as Priya or Melissa)",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review", "ops.tasks_workflow"],
    why: "Who may approve, waive, make items mandatory and receive review notices is set per office and checked through can(). Every rejection creates a task with an owner (usually the agent), a due date and an escalation path, and the reviewer queue shows time-to-resolution.",
    build: [
      { need: "Per-office review rights", cls: "extend", evidence: "permissions.ts can()/canIn() already scope office managers; per-office review grants are new." },
      { need: "Rejection → owned task with escalation", cls: "extend", evidence: "Phase 2 created an agent task on rejection; owner, due date, escalation and time-to-resolution are new." },
    ],
    sinceV1: "New in 4a.",
    sinceP3: "New in 4a. Deepens review-thread and pre-review. The rejection → task mechanic is Dan's pick from brief 4 (2026-11-06); its customer evidence is the rejection-reason gap (Pendo: 256 offices reject, 98 add notes) plus Melissa M4.",
  },
  {
    id: "cap-tracking",
    phase: 4,
    traceRun: "4a",
    newIn4a: true,
    proposed: "D11 is proposed, not decided: the module is tagged 'proposed' in the UI and off by default.",
    title: "D · Commission cap tracking (optional module, proposed)",
    route: "/funding → Cap ledger (Demo panel → Cap tracking module, as Marcus or Jordan)",
    area: "Broker OS",
    decisions: ["D3", "D11"],
    capabilities: ["bo.commission_calc", "bo.disbursement_funding"],
    why: "A cap ledger per agent, prorated by join date. Each CDA recalculates the remaining cap and cuts the last split to the remainder, the broker and agent are notified when the cap is hit, and agents see their own progress. Money still lives in Back Office or QuickBooks; this is the rule and the explanation.",
    build: [
      { need: "Cap ledger and proration", cls: "build", evidence: "Not in Workspace (Melissa M3: admins track it outside) or TW." },
      { need: "CDA recalculates to the remainder", cls: "extend", evidence: "Builds on the phase 3 CDA generation (postCDA); the recalculation is new." },
      { need: "Notification at cap", cls: "extend", evidence: "Tasks and notices exist; a cap event is new." },
    ],
    sinceV1: "New in 4a.",
    sinceP3: "New in 4a. Ties to cda-generation. Status follows D11 (proposed).",
    validate: "D11 is proposed: is cap tracking optional / premium for QuickBooks-only shops, and does the explainability pain seen in Back Office support belong to the same buyers?",
  },
];

/** Attach card, evidence (with judge verdicts), retrieval log and per-citation claim types, then let the rules set the status. */
export const FEATURES_4A: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_4A[m.id];
  const cits = CITATIONS_4A[m.id] ?? { evidence: [], against: [] };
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
    retrieval: RETRIEVAL_4A[m.id] ?? [],
  };
  return applyRelevance(f);
});
