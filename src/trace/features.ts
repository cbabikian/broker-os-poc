import { FEATURES_4A } from "./features.4a";
import { FEATURES_LAB } from "./features.lab";
import { FEATURES_4B } from "./features.4b";
import { FEATURES_4C } from "./features.4c";
import { FEATURES_5 } from "./features.5";
import { FEATURES_6 } from "./features.6";
import { FEATURES_7 } from "./features.7";
import { FEATURES_8 } from "./features.8";
import { FEATURES_9 } from "./features.9";
import type { FeatureTrace, SourceKey } from "./types";

/**
 * Feature → evidence trace for the POC second pass (Oct 31). Sources are pointers into Dan's
 * intelligence layer (DansIntelligenceLayer) and Documents\BrokerOS; customer material is cited
 * by call and timestamp and paraphrased, never quoted. Decisions D1-D9 are in
 * products/broker-os/decisions.md; capability ids are from intelligence/competitive/taxonomy.json.
 */
export const SOURCES: Record<SourceKey, { label: string; file: string }> = {
  GONG: {
    label: "Gong calls (50 recordings, Dec 2025 - Oct 2026)",
    file: "intelligence/evidence/gong/gong-calls-synthesis.md",
  },
  WINLOSS: {
    label: "Salesforce win/loss, Oct 2024 - Oct 2026",
    file: "intelligence/evidence/sales/win-loss-2024-10_2026-10-summary.md",
  },
  SUPPORT: {
    label: "Support cases Apr 1 - Jul 24 2026 (100k cap)",
    file: "intelligence/evidence/support/2026-04-01_2026-07-24-summary.md",
  },
  USAGE: {
    label: "Workspace activity export, Sep 2026 (1,072 SiteTags)",
    file: "BrokerOS/1 Synthesis/Usage/wksp-activity-Sep2026-20260923.xlsx",
  },
  SE: {
    label: "Foundation/Broker OS SE demo",
    file: "BrokerOS/1 Synthesis/Transcripts/Foundation_Broker OS SE Demo.docx",
  },
  SALES: {
    label: "Foundation/Broker OS sales demo",
    file: "BrokerOS/1 Synthesis/Transcripts (sales demo)",
  },
  PUC: {
    label: "Product update call (customer)",
    file: "BrokerOS/1 Synthesis/Transcripts (product update call)",
  },
  BC: {
    label: "BC brokerage discovery call (~100 agents, TD + BO Classic)",
    file: "BrokerOS/1 Synthesis/Transcripts/Broker OS, Transact, TransactionDesk.docx",
  },
  RM: {
    label: "Foundation & Broker OS roadmap 2026",
    file: "BrokerOS/1 Synthesis/Strategy/Foundation and Broker OS Roadmap 2026.xlsx",
  },
  IMPL: {
    label: "Implementation plan deck",
    file: "BrokerOS/1 Synthesis/Strategy/Implementation Plan.pptx",
  },
  BOS: {
    label: "Broker OS executive deck v6",
    file: "BrokerOS/1 Synthesis/Strategy/BrokerOS_Executive_Deck_v6.pptx",
  },
  TW: {
    label: "transact-workflow master @ 7079d3b",
    file: "Documents/Repo/git/transact-workflow/master",
  },
  MAP: {
    label: "Capability map (platform-planner)",
    file: "harness/platform-planner/data/capability.json",
  },
  BOSCAN: {
    label: "Back Office + Workspace code scan, Oct 30",
    file: "harness/platform-planner/knowledge/reports/backoffice_workspace_scan_2026-10-30.md",
  },
  AS: {
    label: "Authentisign master @ 36fb336 (sign-links)",
    file: "products/broker-os/agent-onboarding/README.md#sign-links",
  },
  CRITIC1: {
    label: "Independent critic of the onboarding POC, Oct 29",
    file: "products/broker-os/agent-onboarding/critic-2026-10-29.md",
  },
  DAN: { label: "Dan's decisions", file: "products/broker-os/decisions.md" },
  BROKDOC: {
    label: "Process documents and discovery sessions from two large multi-office brokerage groups, and brokerage discovery transcripts",
    file: "BrokerOS/1 Synthesis (process documents and transcripts; names kept in the intelligence layer)",
  },
  WSCODE: {
    label: "workspace-main master @ e9f726b",
    file: "Documents/Repo/git/workspace-main/master",
  },
  OPP: {
    label: "Competitive opportunities (scored), Oct 31",
    file: "intelligence/competitive/opportunities.md",
  },
  CRITIC2: {
    label: "Independent critic of this second pass, Oct 31",
    file: "products/broker-os/poc-v2/critic-2026-10-31.md",
  },
  MELWS: {
    label: "Dan + Melissa working session on POC v2, Nov 2",
    file: "intelligence/evidence/transcripts/2026-11-02-dan-melissa-working-session.md",
  },
  EMAIL: {
    label: "Escalations by email to Dan, Nov 2025 - Nov 2026 (AOR/MLS, brokerages; customer words only)",
    file: "BrokerOS/1 Synthesis/Email/2026-11-11-membership-pain-from-email.md",
  },
  PLATCODE: {
    label: "platform-api release_latest @720c3bb (users, offices, roles, licences, teams)",
    file: "Repo/git/platform-api/release_latest/projects/shared/src/main/java/com/lonewolf/platform/data/model",
  },
  FEEDBACK: {
    label: "In-app feedback, Nov 2025 - Nov 2026 (Transact 65,900 ratings, avg 3.85)",
    file: "intelligence/evidence/feedback/2025-11_2026-11-in-app-feedback-summary.md",
  },
  PENDO: {
    label: "Pendo, TransactionDesk + zipForms, Aug 4 - Nov 2 2026",
    file: "intelligence/evidence/pendo/td-zipforms-feature-usage.md",
  },
  ONBCX: {
    label: "Onboarding cancellation escalations (444, 2021-26) + Transact implementations (336)",
    file: "intelligence/evidence/onboarding/2021-2026-implementation-escalations-summary.md",
  },
  SUPPORT2: {
    label: "Support cases Jul 25 - Sep 29 2026 (50,517)",
    file: "intelligence/evidence/support/2026-07-25_2026-09-29-summary.md",
  },
  USAGESIZE: {
    label: "Workspace usage by site size, same-site cohort and KW check (Oct 31)",
    file: "Synthesis doc, Workspace usage section",
  },
  CRITIC3: {
    label: "Independent critic of the third pass, Nov 2",
    file: "products/broker-os/poc-v3/critic-2026-11-02.md",
  },
  VRS: {
    label: "VRS product chat (IL brokerage, 600+ agents, Workspace + QuickBooks)",
    file: "BrokerOS/1 Synthesis/Transcripts (VRS product chat); findings in intelligence/evidence/reanalysis/2026-11-06-transcripts-feedback.md T2",
  },
  RULES: {
    label: "Workspace TransactionDocumentRules, all profiles (2.36M rules, 2,215 sites, Aug 2026)",
    file: "intelligence/evidence/reanalysis/2026-11-06-rules-jtbd.md (profile of BrokerOS/1 Synthesis/Usage/Workspace TransactionDocumentRules-AllProfiles-20260811.zip)",
  },
};

export const FEATURES: FeatureTrace[] = [
  {
    id: "guided-intake",
    title: "Guided deal questions drive conditional requirements",
    route: "/transactions/tx-002",
    area: "Broker OS",
    status: "partial",
    decisions: ["D2", "D3", "D5"],
    capabilities: ["tm.conditional_rules", "tm.checklists"],
    why: "Workspace users value being walked through a deal and only shown what applies. Every conditional item now says which answer switched it on.",
    evidence: [
      {
        source: "GONG",
        loc: "Sherri @3:53, @5:39",
        shows:
          "Workspace's guided, question-led intake and green-light submit gating are what users praise.",
      },
      {
        source: "GONG",
        loc: "WW TD @9:47",
        shows:
          "Buyer wants items that apply only in some cases (e.g. corporate deals skip a FINTRAC form).",
      },
      {
        source: "USAGE",
        loc: "Details sheet",
        shows:
          "765 of 1,072 Workspace sites (71%) created transactions in the last year: the intake is the core of parity.",
      },
    ],
    against: [
      {
        source: "SE",
        loc: "p42-p44",
        shows:
          "Sales engineering warns against marrying out-of-the-box guardrails with open-ended flexibility.",
      },
    ],
    build: [
      {
        need: "Conditions per transaction",
        cls: "build",
        evidence:
          "Workspace's document rules carry conditions, but its rules engine lives in SQL that isn't in the repo, so it can't be extended; the export (BrokerOS/1 Synthesis/Usage) is not yet analysed (evidence-trace G4, D3).",
      },
      {
        need: "Questions in Transact's intake",
        cls: "build",
        evidence:
          "No rules engine in transact-workflow master (searched RulesEngine/DocumentRule).",
      },
    ],
    sinceV1:
      "First pass had the conditions but hid them. Now a question step leads submission and each item shows its reason. Rests on D3, which is still a hypothesis, so the need is partial.",
  },
  {
    id: "training-gates",
    title: "Training gates enforced at listing and at submission",
    route: "/transactions/tx-010 (as Farah)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D3"],
    capabilities: ["ops.training_lms", "ops.agent_onboarding"],
    why: "A brokerage can't let an agent list a manufactured home before the course. The gate now actually blocks the submit, and the agent's record follows them after activation.",
    evidence: [
      {
        source: "BC",
        loc: "p132-p136",
        shows: "Course-before-listing rule tracked in a spreadsheet; 'tracking' is the pain.",
      },
      {
        source: "GONG",
        loc: "W&P @43:03",
        shows: "Director of onboarding wants agents locked in until required forms are done.",
      },
      {
        source: "CRITIC1",
        loc: "C1, C9",
        shows:
          "First onboarding POC claimed enforcement but nothing read the gates; gates vanished after activation.",
      },
    ],
    build: [
      {
        need: "Gate check in the submit flow",
        cls: "build",
        evidence: "Broker OS rules module (D3).",
      },
      {
        need: "Course completion source",
        cls: "unknown",
        evidence:
          "No LMS in the map; Workspace training is partial (ops.training_lms, low confidence).",
      },
    ],
    sinceV1:
      "Phase 2: Publish listing in Transact is gated too, whoever opens the deal; turning a gated answer to No holds listing and submission until compliance confirms (P1). It can't stop an agent listing directly in the MLS. Only agents who came through Broker OS onboarding have gates: migrated Workspace agents need a training import (not built, P2).",
    validate:
      "Who marks a course complete: the agent, staff, or an LMS feed? Ask 2-3 Workspace multi-office brokers.",
  },
  {
    id: "two-tier-review",
    title: "Two-tier review: preliminary review, then broker approval",
    route: "/reviews/tx-008 (as Melissa)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Some brokerages have an admin do the first pass and the broker sign off. The queue now has a Broker approval lane and the broker gets a task.",
    evidence: [
      {
        source: "GONG",
        loc: "RE/MAX Prairie @25:02; WW TD @7:10",
        shows: "Preliminary-then-broker routing asked for on two calls.",
      },
      {
        source: "OPP",
        loc: "win/loss signal",
        shows:
          "Compliance review is a win driver: mentioned in 105 won vs 20 lost new-business deals (base rate 34% won). Whatever Broker OS changes here must not weaken it.",
      },
      {
        source: "GONG",
        loc: "List Group @34:53",
        shows:
          "Transact and zipForm review are virtually the same manual process; rule logic is what buyers ask for.",
      },
      {
        source: "SUPPORT",
        shows:
          "Compliance/file review matches 1,043 Transact cases in under four months by keyword (sign-in is larger at 2,246).",
      },
    ],
    build: [
      {
        need: "Review queue and approve/deny",
        cls: "reuse",
        evidence: "TW Mediator/Handlers/Review/ReviewsQueryHandler.cs (Broker Edition review).",
      },
      {
        need: "Second approval tier and routing",
        cls: "build",
        evidence: "No tiering in TW review code.",
      },
    ],
    sinceV1: "New. Demo panel switches between one and two tiers.",
    validate:
      "Two calls is a pattern-in-waiting, not proof. Count how many Workspace sites use a second reviewer.",
  },
  {
    id: "queue-split",
    title: "Queue split by listings vs contracts",
    route: "/reviews",
    area: "Transact",
    status: "partial",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Different staff review listings and offers in larger offices.",
    evidence: [
      {
        source: "GONG",
        loc: "REA547 @46:10",
        shows: "Asked for review queues split between listings and offers.",
      },
    ],
    build: [
      {
        need: "Filter on transaction side",
        cls: "extend",
        evidence: "Side already on the TW transaction.",
      },
    ],
    sinceV1: "New filter.",
  },
  {
    id: "field-locks",
    title: "Locked critical fields with change requests",
    route: "/transactions/tx-009",
    area: "Broker OS",
    status: "hypothesis",
    decisions: ["D3"],
    capabilities: ["tm.compliance_review"],
    why: "After submission the price, closing date and commission are locked. The agent asks; compliance approves; the change lands everywhere (calendar, funding).",
    evidence: [
      {
        source: "GONG",
        loc: "RLP @59:37",
        shows: "Brokerage wants critical fields locked so amendments route through admin.",
      },
    ],
    build: [
      {
        need: "Field locks + change requests",
        cls: "build",
        evidence: "Not in TW code.",
      },
    ],
    sinceV1:
      "First pass only handled closing-date amendments. Now covers price and commission with an approval step. One call asked for it: an anecdote until more confirm.",
  },
  {
    id: "funding-cda",
    title: "Funding request → CDA, by funding recipe",
    route: "/payouts",
    area: "Broker OS",
    status: "partial",
    decisions: ["D2", "D5"],
    capabilities: ["bo.disbursement_funding", "bo.commission_calc"],
    why: "Workspace users rely on 'request funding → CDA'. Table-funded and standard deals follow different recipes, and nobody gets paid until the file is approved.",
    evidence: [
      {
        source: "GONG",
        loc: "Sherri @5:39",
        shows: "Funding request to CDA is a Workspace must-have.",
      },
      {
        source: "GONG",
        loc: "Intero @40:57",
        shows: "Needs separate table-funding and standard-funding recipes.",
      },
      {
        source: "GONG",
        loc: "Horizon @36:35",
        shows: "Agents don't get paid until everything is approved.",
      },
      {
        source: "GONG",
        loc: "JLA @29:22, @11:01",
        shows: "Charity and recruiter fees must appear on the CDA.",
      },
      {
        source: "PUC",
        loc: "p33-p34",
        shows: "Table-funded vs standard toggle added to Workspace file review.",
      },
    ],
    against: [
      {
        source: "SUPPORT",
        shows:
          "Funding questions sit overwhelmingly in Back Office Classic (2,193 hits): money stays in Back Office.",
      },
      {
        source: "GONG",
        loc: "BHHS @5:34",
        shows:
          "Tiered/capped commission automation is a Workspace gap; that is Back Office's job, not Broker OS's.",
      },
    ],
    build: [
      {
        need: "Back Office trade from the Transact deal",
        cls: "reuse",
        evidence:
          "Back Office creates/updates the trade when a Transact deal goes under contract (TransactWorkflowMessageProcessor.cs:66-233, gated by CodeLinkForTransact; BOSCAN).",
      },
      {
        need: "Splits, fees, caps, finalize and CDA",
        cls: "reuse",
        evidence:
          "Back Office api/trade lw21 finalize and CDA endpoints (LW21Controller.cs:304-821; BOSCAN §5).",
      },
      {
        need: "Funding request and recipe in Broker OS",
        cls: "extend",
        evidence:
          "Workspace holds approval and funding in its review states (BOSCAN §6); Transact has none.",
      },
      {
        need: "Broker OS asks Back Office to finalize",
        cls: "build",
        evidence: "No event or API call from Transact/Broker OS to finalize a trade today.",
      },
    ],
    sinceV1:
      "First pass showed a mock CDA and a button. Now: agent requests funding, recipe follows funding type, the CDA itemizes fees (figures mocked; Back Office calculates them), late table-funded deals are flagged, and sending to Back Office is an explicit step.",
  },
  {
    id: "qbo-sync",
    title: "QuickBooks as a sync target for small brokers",
    route: "/funding (Demo: Uses Lone Wolf Back Office off)",
    area: "Back Office",
    status: "partial",
    decisions: ["D3"],
    capabilities: ["bo.quickbooks_sync"],
    why: "Small brokers won't give up QuickBooks; larger ones reject tools built on it. Broker OS posts the CDA to whichever books the brokerage uses.",
    evidence: [
      {
        source: "GONG",
        loc: "Blair @29:22; Skulley @13:26; W&P @19:45",
        shows: "Small brokers' bookkeepers keep QuickBooks.",
      },
      { source: "WINLOSS", shows: "QuickBooks named in 32 lost opportunities." },
    ],
    against: [
      {
        source: "GONG",
        loc: "RE/MAX Exec @27:10",
        shows: "A large multi-office broker rejected a competitor because it ran on QuickBooks.",
      },
    ],
    build: [
      {
        need: "QuickBooks posting from Broker OS",
        cls: "build",
        evidence:
          "No QuickBooks client in Back Office; Workspace posts via an APINation webhook on review (BOSCAN). Broker OS would need its own.",
      },
    ],
    sinceV1:
      "Same switch as first pass; now changes where funding posts, and every QuickBooks step says not built.",
  },
  {
    id: "ai-metering",
    title: "AI review as a metered add-on",
    route: "/reviews/tx-001",
    area: "AI add-on",
    status: "partial",
    decisions: ["D6"],
    capabilities: ["tm.ai_doc_review"],
    why: "AI review is separately charged (D6) but reps pitch it as included. The POC shows the meter on every use so nobody can demo it as free.",
    evidence: [
      {
        source: "TW",
        loc: "TokenServiceExtensions.cs:14, 54-55",
        shows: "Separate 'ai' module entitlement, independent of Broker Edition.",
      },
      {
        source: "GONG",
        loc: "HomeLife @17:28; LKV @51:22; Signature Elite @20:51",
        shows: "Most-requested future feature (5 calls).",
      },
    ],
    against: [
      {
        source: "GONG",
        loc: "RLP @33:37; Signature Elite @21:39",
        shows: "Reps describe AI review as part of Transact review; no call mentions a charge.",
      },
    ],
    build: [
      { need: "Entitlement", cls: "reuse", evidence: "TW 'ai' module code." },
      {
        need: "Per-file metering and billing",
        cls: "build",
        evidence: "No metering or credits in TW code.",
      },
    ],
    sinceV1:
      "First pass had a hidden counter and ran AI on every upload. Now it runs only when the reviewer asks, and the meter shows where it's spent. Findings are sample output.",
    validate: "Align Sales on 'add-on' language before launch (D6 at risk).",
  },
  {
    id: "onboarding-packet",
    title: "Onboarding headline: packet, agent record, Back Office, fees",
    route: "/onboarding/r-derek",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.agent_onboarding", "tm.esign_native", "ops.roster_hr"],
    why: "The customer's literal ask is 'send this, set them up everywhere'. Setup now leads with the signing packet and the agent record, and is honest about what is manual or not built.",
    evidence: [
      {
        source: "BC",
        loc: "p46",
        shows:
          "Wants one action that puts the agent in Back Office, sends the forms for signing and links resources.",
      },
      {
        source: "GONG",
        loc: "Luxe @43:01; Lasco @29:55",
        shows:
          "BrokerSumo sends the packet and creates the profile on signature; Lone Wolf doesn't.",
      },
      {
        source: "GONG",
        loc: "Intero @21:56; JLA @41:47",
        shows: "Card on file for agent fees is part of onboarding for these buyers.",
      },
      {
        source: "OPP",
        shows:
          "Agent onboarding matches 24 lost deals by keyword; 9 competitors claim it (gap score 36).",
      },
    ],
    build: [
      {
        need: "Invitation",
        cls: "reuse",
        evidence:
          "authentication-api POST /v1/invitations (edge api-authentication-api--transact-workflow).",
      },
      { need: "Signing packet", cls: "reuse", evidence: "Authentisign envelopes from templates." },
      {
        need: "Create agent (user + office + role)",
        cls: "extend",
        evidence: "Platform endpoints exist; orchestration is the D9 Agent API.",
      },
      {
        need: "Back Office agent, plan and fees",
        cls: "extend",
        evidence:
          "Creation exists only as the I.1.1 screen flow (LWI11 addcode/store-code: plan page 3, fees page 7); no API (BOSCAN create-agent table). A person does it until D9's consumer exists.",
      },
      {
        need: "Fee card on file",
        cls: "extend",
        evidence:
          "Back Office already consumes Payload card events (PayfacMessageProcessor, BOSCAN); capturing the card during onboarding is new.",
      },
      {
        need: "Offboarding an active agent",
        cls: "extend",
        evidence:
          "Back Office term date exists (store-code Agt_Terminated); nothing revokes the Lone Wolf login or Platform user (BOSCAN). Not in this prototype.",
      },
    ],
    sinceV1:
      "Rebuilt after both critics: the invitation and signing packet go out first (K7), Build-new steps never turn green (C2), Back Office is done by a person and ticked, the duplicate fee step is gone, and a QuickBooks brokerage gets a not-built vendor step instead (C14). No offboarding yet.",
  },
  {
    id: "signlink-intake",
    title: "Website sign-link as the front door",
    route: "/onboarding",
    area: "Broker OS",
    status: "hypothesis",
    decisions: ["D9"],
    capabilities: ["ops.agent_onboarding", "ops.recruiting"],
    why: "Brokers already put an Authentisign sign-link on their site. A signed application lands as an applicant; staff accept before any invitation goes out.",
    evidence: [
      {
        source: "AS",
        loc: "SignerController.cs ~1055, SigningService.cs:216-250",
        shows: "Public sign-links exist in production and carry the owning client and user.",
      },
      {
        source: "BC",
        loc: "p15, p27",
        shows: "No recruiting program; documents sent for signature by hand.",
      },
    ],
    build: [
      {
        need: "Public link and signed form",
        cls: "reuse",
        evidence: "Authentisign sign-links (AS-16676 done).",
      },
      {
        need: "Tell Broker OS the link was signed",
        cls: "build",
        evidence: "Authentisign has no Service Bus topics; per-signing callbacks only.",
      },
      {
        need: "Read form values beyond name/email",
        cls: "unknown",
        evidence: "Only name/email are structured.",
      },
    ],
    sinceV1:
      "New. Dan's idea from Oct 30, prototyped with junk-applicant protection (accept before invite).",
    validate:
      "Does any brokerage want applications to start onboarding, or is recruiting separate (BrokerMetrics Talent)?",
  },
  {
    id: "onboarding-scope",
    title: "Office-scoped onboarding rights",
    route: "/onboarding (switch to Marcus)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.roster_hr"],
    why: "Office managers act on their own office; compliance reviews documents but doesn't provision or see pay. Rights are checked inside the actions, not just hidden in the UI.",
    evidence: [
      {
        source: "CRITIC1",
        loc: "C6, C15",
        shows: "Marcus could waive a Houston recruit; actions had no permission checks.",
      },
      {
        source: "SUPPORT",
        shows: "Workspace's top support concern is People Management (40% of 836 cases).",
      },
    ],
    build: [
      {
        need: "Role + office scoping",
        cls: "reuse",
        evidence: "Platform roles and office membership (user.office events).",
      },
    ],
    sinceV1:
      "New permission split; every write checks rights and office inside the action (K3, K4); withdrawals revoke setup (C7); corrections without a login are emailed (C8). Compliance can still open the W-9 and plan addendum.",
  },
  {
    id: "notices",
    title: "Notices with acknowledgement",
    route: "/notices",
    area: "Broker OS",
    status: "grounded",
    decisions: ["D5"],
    capabilities: ["ops.intranet_notices"],
    why: "One of the few things we have that competitors mostly don't. Keep it in Broker OS and lead with it.",
    evidence: [
      { source: "USAGE", shows: "686 of 1,072 Workspace sites (64%) created notices." },
      {
        source: "SUPPORT",
        shows:
          "Notices/communication is 378 of 836 Workspace cases by keyword: used and leaned on.",
      },
    ],
    build: [
      {
        need: "Notices and acks",
        cls: "extend",
        evidence: "Workspace has them; notifications service is live for delivery.",
      },
    ],
    sinceV1: "Unchanged.",
  },
  {
    id: "office-reports",
    title: "Office operating measures",
    route: "/reports",
    area: "Broker OS",
    status: "partial",
    decisions: ["D5"],
    capabilities: ["data.brokerage_analytics"],
    why: "Operating measures from the implementation plan; production metrics stay in Broker Metrics. Active deals per ops staff is a proxy until staff hours are measured.",
    evidence: [
      {
        source: "IMPL",
        loc: "slide 5",
        shows: "Success measures: review turnaround, staff hours, acknowledgement rate.",
      },
      { source: "GONG", loc: "O'Brien @27:27", shows: "Buyers want dashboards with drill-down." },
    ],
    build: [{ need: "Measures", cls: "build", evidence: "Derived from Broker OS data." }],
    sinceV1: "Unchanged.",
  },
  {
    id: "home-banner",
    title: "Home banner slot: brokerage, vendor and Lone Wolf offers",
    route: "/ (Home) and /promos",
    area: "Broker OS",
    status: "hypothesis",
    decisions: [],
    capabilities: ["ops.intranet_notices"],
    why: "Workspace has a rotating banner and our reps say brokers resell it to vendors. The value is the broker's (reach, revenue) and Lone Wolf's, not the agent's. So: at the top of the agent's Home as a compact rotating hero (Dan's call, matching Melissa's design), agents only (not recruits or staff), always labelled with who it's from, hideable for a week. Vendor and Lone Wolf offers are brokerage opt-ins, off for a new brokerage. Impressions count once per agent per day.",
    evidence: [
      {
        source: "GONG",
        loc: "Tatum @4:20; Ranch @2:58 (Lone Wolf rep demoing Workspace)",
        shows:
          "Reps tell prospects that brokers sell the banner to vendors (stagers, movers, lenders) and that Lone Wolf rotates its own products in. No prospect raised it.",
      },
      {
        source: "WSCODE",
        loc: "WorkspaceLib/Data/Promote/BannerData.vb; Util/Banner.vb:119-141",
        shows:
          "Workspace stores banner campaigns per brokerage with start/end dates, marquee and side positions, and click metrics.",
      },
      {
        source: "RM",
        loc: "rows 35, 38, 77",
        shows:
          "Banners are part of the MVP intranet portal (r35); Banner Ads & Sponsored Content (r38) and the vendor catalog (r77) are post-MVP.",
      },
    ],
    against: [
      {
        source: "GONG",
        shows:
          "No buyer or agent asked for banners in 50 calls, and the usage export doesn't count campaigns. Demand is unproven.",
      },
    ],
    build: [
      {
        need: "Campaigns, dates, click tracking",
        cls: "extend",
        evidence: "Workspace banner campaigns (OrgSet_Banner_Campaign_*); not in Foundation.",
      },
      {
        need: "Targeting by office and role, per-viewer hide, Lone Wolf opt-out",
        cls: "build",
        evidence: "Not in Workspace's banner code.",
      },
    ],
    sinceV1:
      "New in phase 2, then reworked after the phase 2 critic (P7-P10): moved below notices, agents only, opt-ins, de-duplicated impressions, office managers limited to their office's campaigns. Tension with D5 (targeted parity on the core): brokerage banners are MVP on the roadmap (row 35); vendor and sponsored content is post-MVP (row 38).",
    validate:
      "Pull banner campaign counts per SiteTag (Workspace OrgSet_Banner_Campaign) and split brokerage vs vendor. If few run vendor campaigns, ship brokerage-only for MVP. Kill test: agents hide it more than they click it.",
  },
  {
    id: "offboarding",
    title: "Offboarding an active agent",
    route: "/onboarding → Agents & offboarding",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.agent_offboarding", "ops.roster_hr"],
    why: "Agents leave constantly. One plan reassigns open deals, turns off the login, releases seats and walks staff through Back Office, Authentisign and the licence release.",
    evidence: [
      { source: "RM", loc: "row 82", shows: "Agent Offboarding is MVP on the roadmap." },
      {
        source: "SUPPORT",
        shows:
          "340 cases in under four months match offboarding / agent leaving by keyword (99 in Back Office Classic).",
      },
      {
        source: "BOSCAN",
        loc: "deactivate / offboard row",
        shows:
          "Back Office term date blocks Back Office access, but nothing revokes the Lone Wolf login or Platform user.",
      },
    ],
    build: [
      {
        need: "Deactivate the Lone Wolf user",
        cls: "reuse",
        evidence: "Platform POST /v1/users/{id}/deactivate (agent-api dossier).",
      },
      {
        need: "Release seats; roster removal",
        cls: "extend",
        evidence:
          "eCommerce licences and Platform user events exist; agent.terminated is new (D9).",
      },
      {
        need: "Back Office term date and balances",
        cls: "extend",
        evidence: "I.1.1 screen flow only; staff tick it.",
      },
      {
        need: "Bulk deal reassignment",
        cls: "build",
        evidence: "No bulk reassignment in Transact.",
      },
      {
        need: "Hand over pending envelopes",
        cls: "unknown",
        evidence: "Unverified whether Authentisign envelopes can change owner.",
      },
    ],
    sinceV1:
      "New in phase 2 (critic C7), reworked after P4-P6: the receiving agent is validated, deals already in review or approved stay with the leaving agent until the broker settles the split in Back Office, and seat release and roster removal are manual ticks. This is parity with Workspace's terminate (Back Office scan), not new value. Support split: 99 Back Office Classic, 85 zipForm, 54 TD, 14 Workspace, 9 Transact.",
  },
  {
    id: "onb-template",
    title: "Brokerage-editable onboarding requirements",
    route: "/onboarding → Requirements template",
    area: "Broker OS",
    status: "partial",
    decisions: ["D3"],
    capabilities: ["ops.agent_onboarding", "tm.checklists"],
    why: "Every brokerage onboards differently. State defaults stay locked; the broker adds brokerage-wide items and office managers add office items. Edits apply to new invitations only.",
    evidence: [
      {
        source: "CRITIC1",
        loc: "C10",
        shows: "The template was read-only with an invented maintenance claim.",
      },
      {
        source: "BOS",
        loc: "slide 6",
        shows: "Onboarding runs off a checklist that varies by office.",
      },
    ],
    build: [{ need: "Template editor", cls: "build", evidence: "Broker OS rules (D3)." }],
    sinceV1: "New in phase 2. The state-default maintenance claim is now an open question.",
  },
  {
    id: "sensitive-docs",
    title: "Tax and pay documents restricted to managers",
    route: "/onboarding/r-chloe (as Priya vs Grace)",
    area: "Broker OS",
    status: "partial",
    decisions: ["D9"],
    capabilities: ["ops.roster_hr"],
    why: "Compliance reviews licensing and policy items; the W-9, commission plan and fee setup are for the office manager and broker. Enforced in the actions, not just hidden.",
    evidence: [
      {
        source: "CRITIC2",
        loc: "K4b",
        shows: "Compliance could open the W-9 and the plan addendum.",
      },
    ],
    build: [
      {
        need: "Document-level permissions",
        cls: "unknown",
        evidence:
          "Whether Platform or Transact can restrict a single document by role is unverified.",
      },
    ],
    sinceV1:
      "New in phase 2. Reviewing and completing tax/pay items is enforced in the actions (P3); the plan is hidden from compliance in the UI (P12). The data still reaches the browser in this prototype.",
  },
  {
    id: "domain-tests",
    title: "Automated domain tests",
    route: "npm test",
    area: "Platform",
    status: "grounded",
    decisions: [],
    capabilities: [],
    why: "The rules (permissions, gates, change requests, setup and offboarding states, banner targeting) live in src/domain and are tested there, so the POC can't quietly regress.",
    evidence: [
      { source: "CRITIC2", loc: "K16, C15", shows: "No automated tests and few test hooks." },
    ],
    build: [],
    sinceV1: "New in phase 2.",
  },
  {
    id: "version-flip",
    title: "First pass vs second pass switch",
    route: "Top bar",
    area: "Platform",
    status: "grounded",
    decisions: [],
    capabilities: [],
    why: "So Melissa can compare any screen between passes. The first pass is frozen at /v1 with its own demo data.",
    evidence: [
      {
        source: "DAN",
        loc: "Oct 31",
        shows: "Asked for a way to flip between the current and the new POC.",
      },
    ],
    build: [],
    sinceV1: "New.",
  },
];

/**
 * Phase 4a (2026-11-06): the 14 phase 3 features and the four new ones come from the 4a trace (card before
 * retrieval, logged reads, judged citations). The phase 3 trace is kept in features.p3.ts for the comparison
 * (products/broker-os/poc-v4/4a-results.md) and is not shown at the root.
 */
FEATURES.push(...FEATURES_4A);
/** Intelligence Lab run 4a-exploratory (2026-11-07): four hypothesis features, same process (cards.lab.ts, session lab-4a-exploratory). */
FEATURES.push(...FEATURES_LAB);
/** Phase 4b (2026-11-06 evening): AI inside the flows, same process (cards.4b.ts, session fable-4b, judge run 4b). */
FEATURES.push(...FEATURES_4B);
/** Lab run 4c (2026-11-09): AI that reads the file (recorded model output), same process (cards.4c.ts, session lab-4c, judge run lab-4c). */
FEATURES.push(...FEATURES_4C);
// Phase 5 (lab run 5): onboarding.
FEATURES.push(...FEATURES_5);
FEATURES.push(...FEATURES_6);
FEATURES.push(...FEATURES_7);
FEATURES.push(...FEATURES_8);
FEATURES.push(...FEATURES_9);

export const featureById = (id: string) => FEATURES.find((f) => f.id === id);
