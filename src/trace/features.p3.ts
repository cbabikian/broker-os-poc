import type { Citation, FeatureTrace } from "./types";
import { CARDS_P3, retrievalFor } from "./cards.p3";
import { P3_JUDGE } from "./citations.p3.judge.gen";
import { applyRelevance } from "./relevance";

/** Phase 3 features (Nov 2). Evidence is paraphrased and cited; no customer text. */
const RAW_P3: FeatureTrace[] = [
  {
    id: "pre-review",
    phase: 3,
    title: "Review along the way: New documents queue",
    route: "/reviews → New documents (as Priya)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Compliance reviews each document as it lands, so most of the file is approved before the agent submits. Final review then catches what's left.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (16 calls, 3 with nuance)", shows: "Re-analysis 2026-11-05: 16 customer calls describe or ask for review before submission; three want the required list visible to the agent first." },
      { source: "FEEDBACK", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md B1 review/approval", shows: "Agents report brokers are not notified of items to review and compliance setup is confusing (55 Transact rows)." },
      {
        source: "MELWS",
        loc: "@20:08–22:04",
        shows:
          "Review happens along the way, not at submission: Workspace has a daily new-documents dashboard for pre-review.",
      },
      {
        source: "PENDO",
        loc: "zipForms checklist approval",
        shows:
          "About 1,400 reviewers made ~326k approvals in 90 days: review is a high-volume job for a few people.",
      },
      {
        source: "OPP",
        loc: "win/loss signal",
        shows: "Compliance review is a win driver (105 won vs 20 lost mentions).",
      },
    ],
    build: [
      {
        need: "Per-document review outside the submitted file",
        cls: "extend",
        evidence:
          "TW Broker Edition review is file-level (ReviewsQueryHandler.cs); document decisions exist.",
      },
      {
        need: "Cross-deal new-documents queue",
        cls: "build",
        evidence:
          "No such query in TW; Workspace has the dashboard (workspace-main transact/detail).",
      },
    ],
    sinceV1:
      "Phase 1–2: documents were only reviewed after submission. Phase 3: any document on an active deal can be decided as it arrives; decisions are marked pre-review.",
  },
  {
    id: "bulk-approve",
    phase: 3,
    title: "Bulk approve in the New documents queue",
    route: "/reviews → New documents",
    area: "Broker OS",
    status: "partial",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Reviewers clear the clean documents in one go. Rejections still need a file view, a reason and a note.",
    evidence: [
      {
        source: "PENDO",
        loc: "zipForms Broker Review – Bulk Approval",
        shows:
          "Used by ~2,800 zipForms users (one account per user in zipForms) in 90 days. One source: usage, not a stated need.",
      },
      {
        source: "PENDO",
        loc: "zipForms Rapid Review widgets",
        shows: "Rapid Review admin widgets: 482–672 visitors in 90 days.",
      },
    ],
    build: [
      {
        need: "Bulk document approval",
        cls: "extend",
        evidence: "zipForms has it (Pendo: ~2,800 users used Bulk Approval in 90 days); TW has single-document decisions.",
      },
    ],
    sinceV1: "New in phase 3.",
  },
  {
    id: "review-thread",
    phase: 3,
    title: "Reason on every rejection, and a review thread on each document",
    route: "/reviews/tx-006 (as Tomás, after Priya)",
    area: "Broker OS",
    status: "grounded",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "When one reviewer rejects on Monday and another reviews the new copy on Wednesday, the second sees why and what the agent said. The domain refuses a rejection without a reason and a note.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (6 calls)", shows: "Six calls want reasons and history on rejections." },
      { source: "SUPPORT2", loc: "intelligence/evidence/reanalysis/2026-11-06-quant.md §1 (TD help requests + sampled cases)", shows: "Brokers unable to review submissions; a non-super-user could approve: the thread needs role control." },
      { source: "ONBCX", loc: "intelligence/evidence/reanalysis/2026-11-06-quant.md §3", shows: "Compliance/review setup is a top-3 onboarding escalation theme (181 of 444, keyword).", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@20:08–22:04",
        shows:
          "A rejection needs a required reason and a review thread, so the next reviewer sees the history.",
      },
      {
        source: "PENDO",
        loc: "TD Preview Review – Reject vs Note",
        shows:
          "256 TransactionDesk offices rejected documents in 90 days; only 98 ever added a review note.",
      },
    ],
    build: [
      {
        need: "Rejection reasons and comments per document",
        cls: "build",
        evidence: "TW review stores a decision, not a thread.",
      },
      {
        need: "Agent notification of the reason",
        cls: "extend",
        evidence: "Correction becomes an agent task (as phase 2); email not built.",
      },
    ],
    sinceV1:
      "Phase 1: note required in the UI only. Phase 2: note required, became an agent task. Phase 3: reason category + note enforced in the domain, threaded and visible to every reviewer.",
  },
  {
    id: "closing-check",
    phase: 3,
    title: "Any amendment asks whether the closing date moved",
    route: "/transactions (deal: Amendment uploaded, closing date not confirmed)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "The closing date on review dashboards goes stale when an amendment moves it, and early approvals for table funding get missed. Now any amendment flags the file until someone answers; locked files route the new date to compliance.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md call 42 (Royal LePage controllers)", shows: "Independent Gong corroboration: amendments move the closing date and funding staff find out late." },
      { source: "FEEDBACK", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md B1 closing date/amendment", shows: "One explicit ask to update closing dates when changes happen; the rest is amendment ergonomics (71 rows).", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@3:30–5:12",
        shows:
          "Recurring complaint for years; Workspace only pushes to zipForms, nothing comes back.",
      },
      {
        source: "PUC",
        loc: "Product update call, Oct 21 (phase 1 source; mislabelled GONG until the 2026-11-05 re-analysis)",
        shows: "Original ask: prompt for the new closing date on amendment upload.",
      },
    ],
    build: [
      {
        need: "Prompt and flag on amendment upload",
        cls: "build",
        evidence: "Not in Workspace or TW.",
      },
      {
        need: "Read the new date from the form",
        cls: "extend",
        evidence:
          "Forms data flows back into TW transactions (Dan, Melissa WS @4:49); not wired here.",
      },
    ],
    sinceV1:
      "Phase 1–2: a manual 'upload amendment' button opened the prompt, and it changed the date even on a locked file (fixed in phase 3). Phase 3: any amendment triggers it; locked files create a change request; reviewers see 'closing date unconfirmed'.",
    validate: "Does the amendment form carry the new date reliably enough to pre-fill it?",
  },
  {
    id: "file-lock",
    phase: 3,
    title: "Filing only after post-closing review; then the file locks",
    route: "/funding → Filing",
    area: "Broker OS",
    status: "partial",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Post-closing documents still have to arrive after approval, so filing waits for them, then nothing changes.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (6 calls)", shows: "Six calls want the file locked after filing, several with a broker waiver." },
      { source: "VRS", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T2.4", shows: "Wants a forced property-details pop-up before the file proceeds: gating, not just a lock." },
      { source: "SUPPORT2", loc: "intelligence/evidence/reanalysis/2026-11-06-quant.md §1 (TD help requests)", shows: "Office-template mandatory items should not be removable by agents." },
      { source: "RULES", loc: "intelligence/evidence/reanalysis/2026-11-06-rules-jtbd.md §A", shows: "7.6% of 2.36M Workspace rules are exemptible: the lock must support broker waivers.", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@23:08",
        shows: "You can't lock the file until post-closing documents are in.",
      },
    ],
    build: [
      {
        need: "Filed state blocks writes",
        cls: "extend",
        evidence: "TW has a locked flag; filing is new.",
      },
    ],
    sinceV1:
      "Phase 2: Filing could complete at any time. Phase 3: needs post-closing phase and approved post-closing items; uploads, checklist and dates are then refused.",
  },
  {
    id: "broker-checklist",
    phase: 3,
    title: "Summit's checklist: steps, not documents, by phase",
    route: "/transactions/tx-001?tab=checklist · /checklists",
    area: "Broker OS",
    status: "partial",
    decisions: ["D3"],
    capabilities: ["tm.checklists"],
    why: "Brokers want agents to do things their way (marketing in three places, telling the TC within 24 hours). These aren't documents. Required ones due by the current phase count toward submission.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (12 calls; nuance in call 45)", shows: "Twelve calls want phase-based step checklists; call 45 wants them conditional on transaction type." },
      { source: "VRS", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T2.3", shows: "Transaction types too rigid: land and manufactured homes need exemptions from the standard checklist." },
      { source: "RULES", loc: "intelligence/evidence/reanalysis/2026-11-06-rules-jtbd.md §A", shows: "21% of Workspace rules are conditional (financing, builder/REO, land, condo, lease): type-conditional checklists are already how brokerages configure review.", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@24:09–29:17",
        shows:
          "Workspace has broker-built checklists separate from document requirements and dynamic questions; they grow by phase.",
      },
      {
        source: "PENDO",
        loc: "TD Checklists",
        shows:
          "19% of TransactionDesk visitors and 17% of zipForms visitors used checklists in 90 days.",
      },
    ],
    build: [
      {
        need: "Non-document checklist items per phase",
        cls: "extend",
        evidence: "TW checklists exist (tw:checklist:manage); item type without a document is new.",
      },
    ],
    sinceV1: "New in phase 3.",
  },
  {
    id: "dual-agency",
    phase: 3,
    title: "In-house deals: two files linked, each with its own funding and CDA",
    route: "/transactions (In-house deal scenarios)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D3"],
    capabilities: ["bo.disbursement_funding"],
    why: "Two Summit agents on both sides keep separate files, funding requests and CDAs, and can't see each other's split. Compliance links them during review.",
    evidence: [
      {
        source: "DAN",
        loc: "Cowork review of the re-analysis, 2026-11-06",
        shows:
          "In-house deals have been a top TD / zipForms / Back Office pain for years: two transaction files in the TMS never sync cleanly back to accounting.",
      },
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md call 38 (large Canadian brokerage)", shows: "One brokerage asks for linked in-house files with separate funding." },
      { source: "RULES", loc: "intelligence/evidence/reanalysis/2026-11-06-rules-jtbd.md §A", shows: "INHO (in-house) modifier is configured in 1,391 of 2,215 sites (16.7k rules): in-house deals already get their own rule set.", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@30:23–32:05",
        shows:
          "Workspace's 'dual funding request': two agents' files linked by the admin, separate funding requests and disbursements, revenue not double counted.",
      },
    ],
    build: [
      { need: "Link two transactions", cls: "build", evidence: "No link between TW transactions." },
      {
        need: "Count revenue once",
        cls: "unknown",
        evidence: "Back Office / Broker Metrics reporting rule to confirm.",
      },
    ],
    sinceV1: "New in phase 3.",
    validate: "Not whether the need is real (Dan, Melissa, Gong call 38, INHO rules in 1,391 sites) but how two linked files post once to Back Office / QuickBooks.",
  },
  {
    id: "cda-generation",
    phase: 3,
    title: "CDA and contribution letters for brokerages without Back Office",
    route: "/funding (turn off Back Office in the Demo panel)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D3"],
    capabilities: ["bo.disbursement_funding", "bo.quickbooks_sync"],
    why: "QuickBooks doesn't make a disbursement, so QuickBooks shops still need the CDA from somewhere. The agent's funding request lists contributions; each becomes a letter to title. The agent's CDA copy is watermarked unless the broker allows a full copy.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (14 calls; contra in call 50)", shows: "Fourteen calls want CDA/contribution letters from the deal; one wants CDA kept in accounting." },
      { source: "PUC", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T3.2", shows: "Table funding vs standard funding should be a per-deal toggle." },
      { source: "SUPPORT2", loc: "intelligence/evidence/reanalysis/2026-11-06-quant.md §1 (sampled Workspace cases)", shows: "Granting approval + funding rights to staff is a support request: the role model matters." },
      {
        source: "MELWS",
        loc: "@12:10–15:30",
        shows:
          "QuickBooks doesn't produce a CDA, so Workspace's CDA is still sent to title; Workspace also generates contribution letters and a watermarked agent copy.",
      },
      {
        source: "GONG",
        loc: "21 calls",
        shows: "QuickBooks cuts both ways: small brokers won't give it up.",
      },
    ],
    against: [
      {
        source: "GONG",
        loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md call 50",
        shows: "One brokerage wants the CDA to stay in accounting, not on the deal.",
      },
    ],
    build: [
      {
        need: "CDA document generation",
        cls: "extend",
        evidence: "Implemented in Workspace (workspace-main master@e9f726b: WorkspaceWeb/service/resource/funding_disburse.aspx); deployment not checked against a release record. Back Office has its own.",
      },
      {
        need: "QuickBooks journal sync",
        cls: "build",
        evidence: "Not built (phase 2 label kept).",
      },
    ],
    sinceV1:
      "Phase 1–2: without Back Office the page said 'Post to QuickBooks (not built)'. Phase 3: Broker OS generates the documents; only the QuickBooks journal is not built.",
  },
  {
    id: "offboard-deals",
    phase: 3,
    title: "Offboarding: where they're going, and a choice per deal",
    route: "/onboarding → Agents & offboarding",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.agent_offboarding"],
    why: "Stale listings often go with the agent, under-contract deals close here, and a high-value listing may stay. Released deals leave the pipeline and revenue reports.",
    evidence: [
      { source: "VRS", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T2.10", shows: "Offboarding reassigns the agent's files to the broker and retains them five years." },
      { source: "SUPPORT2", loc: "intelligence/evidence/reanalysis/2026-11-06-quant.md §1 (613 keyword hits, samples confirmed)", shows: "Transaction transfer when an agent moves or leaves is a routine support job done by ticket today, not in product." },
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (2 calls)", shows: "Two calls describe reassigning deals on departure." },
      {
        source: "MELWS",
        loc: "@38:43–40:22",
        shows: "Capture why and where they went; choose per transaction what is released.",
      },
    ],
    build: [
      {
        need: "Per-deal release / keep / agent closes",
        cls: "build",
        evidence: "Workspace terminate moves everything; per-deal choice is new.",
      },
    ],
    sinceV1:
      "Phase 2: all working deals moved to one receiver. Phase 3: per-deal choice plus destination; 'agent closes it here' needs a limited login (not built).",
  },
  {
    id: "associate-reports",
    phase: 3,
    title: "Associates: by office, quiet agents, licences, MLS listings with no file",
    route: "/reports → Associates (as Melissa)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9", "D10"],
    capabilities: ["ops.roster_hr", "data.brokerage_analytics"],
    why: "Large brokerages use these to call agents who've gone quiet, chase licences (an expired licence blocks submission), and catch listings on the MLS that never got a file.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (15 calls)", shows: "Fifteen calls want per-office / quiet-agent / licence views." },
      { source: "VRS", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T2.2, T2.5", shows: "Referral deals double-count production; the listing-vs-MLS reconciliation is run by the receptionist, not the broker." },
      { source: "PENDO", loc: "intelligence/evidence/reanalysis/2026-11-06-quant.md §4", shows: "TD Broker Tools › Reporting has ~527 visitors: today's broker reporting is barely used.", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@40:48–49:53",
        shows:
          "Associate snapshot, inactive 30 days, licence alerts that lock submission, MLS listing with no file after 72 h, joined/left.",
      },
      {
        source: "SUPPORT2",
        loc: "Workspace",
        shows: "People management is the largest Workspace support concern: 186 cases (43%), Jul–Sep 2026.",
      },
    ],
    build: [
      {
        need: "Roster with last sign-in",
        cls: "extend",
        evidence: "Platform users + Roster Service; sign-in events from Authentication API.",
      },
      {
        need: "Licence expiry data",
        cls: "extend",
        evidence: "Roster Service / NAR lookups; state licence data is not confirmed.",
      },
      {
        need: "MLS feed comparison",
        cls: "extend",
        evidence: "MLS connections exist (TD, zipForms MLS-Connect); the comparison is new.",
      },
    ],
    sinceV1: "New in phase 3 (Office Reports had deal metrics only).",
  },
  {
    id: "training-record",
    phase: 3,
    title: "Training record on the agent's profile",
    route: "/reports → Associates → open Jordan",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.training_lms"],
    why: "Onboarding courses and brokerage events land on the profile with hours and who verified them, so the gates and the reports read one record.",
    evidence: [
      { source: "BC", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T4.1, T4.2", shows: "Course gating (e.g. mobile-home course before such a listing) is tracked in Google Sheets; personnel files live in a TD template." },
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (3 adjacent calls)", shows: "Three calls touch licence/training tracking without asking for a record." },
      {
        source: "MELWS",
        loc: "@56:09–57:41",
        shows:
          "Workspace tracks attendance but keeps no long-term record or hours: her one 'never built, easy' gap.",
      },
    ],
    build: [
      {
        need: "Training record + vendor feeds",
        cls: "build",
        evidence: "No training record in Workspace or Platform; vendor feeds not built.",
      },
    ],
    sinceV1: "Phase 2: training lived only inside onboarding. Phase 3: on the profile.",
  },
  {
    id: "hr-notes",
    phase: 3,
    title: "HR notes on the profile, shared or private",
    route: "/reports → Associates → open Jordan (as Melissa)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.roster_hr"],
    why: "Brokers keep notes on agents, some shared with the agent, some not. Only the broker and office managers see or write them (enforced in actions).",
    evidence: [
      { source: "BC", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T4.2", shows: "Personnel files kept as a TD 'personnel' template, resources in Google Drive: adjacent, not a request for notes.", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@35:57–38:38",
        shows: "Workspace's mini HR section: notes that are shared or private, source tracking.",
      },
    ],
    build: [
      {
        need: "HR notes",
        cls: "extend",
        evidence: "Workspace profile notes (workspace-main profile/); not in Platform.",
      },
    ],
    sinceV1: "New in phase 3.",
  },
  {
    id: "prequal",
    phase: 3,
    title: "Pre-qualification answers before onboarding paperwork",
    route: "/onboarding → Applicants",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.recruiting", "ops.agent_onboarding"],
    why: "A short questionnaire on the sign-link (years licensed, deals, where from, what they expect) so staff only start paperwork for agents they want.",
    evidence: [
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (3 adjacent calls)", shows: "Three calls mention pre-onboarding questions; none asks for a form.", claimType: "prevalence" },
      {
        source: "MELWS",
        loc: "@35:01–38:38",
        shows: "Melissa lists a pre-qualification questionnaire before onboarding paperwork (Workspace has a mini HR section, no workflow).",
      },
    ],
    build: [
      {
        need: "Questionnaire on the Authentisign sign-link",
        cls: "extend",
        evidence: "SignLinks capture fields; routing to Broker OS is mocked.",
      },
    ],
    sinceV1:
      "Phase 2: applicants arrived with name and email only. Phase 3: with pre-qualification answers.",
  },
  {
    id: "community",
    phase: 3,
    title: "Community: optional module, structured channels, Home snippet",
    route: "Demo panel → Community module, then Home and /community",
    area: "Broker OS",
    status: "partial",
    decisions: ["D10"],
    capabilities: ["ops.intranet_notices"],
    why: "Off by default. When a brokerage turns it on, agents post haves and wants, open houses and office news, scoped to their office, and Home shows three posts with View all.",
    evidence: [
      { source: "USAGE", loc: "intelligence/evidence/reanalysis/2026-11-06-quant.md §5 (intranet drop-off cohort)", shows: "Across 600 retained sites, posts fell 64% and events 73% from 2020 to 2026 while notices held (−14%): broadcast survived, the feed did not.", claimType: "prevalence" },
      { source: "VRS", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T2.8, T2.7", shows: "Promote and Learn tabs are the least valuable; notices/banners are used to push trusted vendors.", claimType: "workflow" },
      { source: "BC", loc: "intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T4.3, T4.8", shows: "No agent-to-agent comms in product (Facebook groups instead); wants a recognition/awards board.", claimType: "workflow" },
      { source: "GONG", loc: "intelligence/evidence/reanalysis/2026-11-06-gong.md (5 calls)", shows: "Five calls mention office communication needs.", claimType: "workflow" },
      {
        source: "USAGESIZE",
        shows:
          "Sites over 200 users create 70% of Workspace posts; under 50 users only 3–9% of sites post. The decline is inside retained customers, not churn.",
      },
      {
        source: "MELWS",
        loc: "@50:08–1:01:18",
        shows:
          "Social shouldn't take over Home; it matters from about 50–60 agents and multiple offices; make it an optional module.",
      },
      {
        source: "ONBCX",
        loc: "Workspace cancellations",
        shows:
          "One small broker cancelled Workspace intranet-only because they also needed agent forms and funding approval; another said Workspace suits larger, growing brokerages.",
      },
    ],
    against: [
      {
        source: "USAGESIZE",
        shows:
          "Posts fell 72% among the same 600 sites since 2020; it may have lost to other tools after investment stopped (unproven).",
      },
    ],
    build: [
      {
        need: "Channels and posts",
        cls: "extend",
        evidence: "Workspace Connect (workspace-main WorkspaceWeb/connect).",
      },
    ],
    sinceV1: "Phase 1–2: no social. Phase 3: optional module per D10. Re-analysis 2026-11-05: scope toward broadcast (notices, banners, recognition) rather than a feed; see USAGE and VRS/BC citations.",
    validate: "Seat argument: compare licensed vs producing agents at intranet-heavy sites.",
  },
];

/** Phase 3 statuses as they stood before the judge-aware rule: cards + rules only, no verdicts (the "before" column). */
export const FEATURES_P3_UNJUDGED: FeatureTrace[] = RAW_P3.map((f): FeatureTrace => {
  const e = CARDS_P3[f.id];
  if (!e) return f;
  const evidence = f.evidence.map((c): Citation => { const t = e.claim?.[c.source]; return t ? { ...c, claimType: t } : c; });
  const withCard: FeatureTrace = { ...f, evidence, card: e.card, retrieval: retrievalFor(f.id, f.evidence) };
  return applyRelevance(withCard);
});

/** Re-run of 2026-11-06: the same citations with verdicts attached (Dan's labels for 22, the citation judge's run p3
 *  for 35, none for the 3 with no text source), then the judge-aware relevance rules. */
const judged = (featureId: string, where: "evidence" | "against", c: Citation): Citation => {
  const v = P3_JUDGE[`${featureId}|${where}|${c.source}|${c.loc ?? ""}`];
  return v ? { ...c, judge: v } : c;
};
export const FEATURES_P3: FeatureTrace[] = FEATURES_P3_UNJUDGED.map((f): FeatureTrace => {
  if (!f.card) return f;
  const base: FeatureTrace = { ...f, evidence: f.evidence.map((c) => judged(f.id, "evidence", c)) };
  const withAgainst: FeatureTrace = f.against ? { ...base, against: f.against.map((c) => judged(f.id, "against", c)) } : base;
  return applyRelevance(withAgainst);
});
