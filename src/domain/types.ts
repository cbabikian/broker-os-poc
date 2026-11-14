/**
 * Broker OS POC domain model. One brokerage, one transaction model, one rules model.
 * Product boundary (see brief): Platform owns identity/hierarchy, Transact owns the
 * transaction file + rules module, Broker OS owns the cross-deal operating layer,
 * Back Office owns money (mocked here as read-only funding data).
 */

// ---------- Platform: identity, hierarchy, roles ----------
export type RoleId = "agent" | "tc" | "reviewer" | "office_manager" | "broker";

export interface Office {
  id: string;
  name: string;
  city: string;
  code: string;
  /** Phase 6 office management. */
  address?: string;
  inactive?: boolean;
}

export interface Person {
  id: string;
  name: string;
  initials: string;
  role: RoleId;
  title: string;
  officeId: string;
  email: string;
  /** Agent commission plan, read from Back Office (mock). */
  plan?: string;
  /** Offboarded: login deactivated, kept for history. */
  inactive?: boolean;
  /** Phase 3 roster fields (Melissa WS @40:48): last sign-in and licence expiry. */
  lastLogin?: string;
  licenseExpires?: string;
  /** HR notes kept on the profile (Melissa WS @35:57): shared with the agent or staff-only. */
  hrNotes?: HrNote[];
  /** Training record on the profile (M13): courses, hours, who verified. */
  training?: TrainingRecord[];
  /** 4a (D): commission cap plan (optional module, D11 proposed). Set from Back Office in production. */
  capPlan?: CapPlan;
}

/** 4a (D): e.g. 90/10 with a $10,000 cap: brokeragePct 10 until the cap, then postCapPct (0 = agent keeps 100%). */
export interface CapPlan {
  cap: number;
  brokeragePct: number;
  postCapPct: number;
  /** Join date: a join-year cap is prorated by the months left in the year. */
  joinedAt: string;
  label: string;
}

/** 4a (D): one brokerage-share entry on an agent's cap ledger, written when a CDA posts. */
export interface CapEntry {
  id: string;
  agentId: string;
  txId: string;
  at: string;
  gross: number;
  /** Share the plan would have taken. */
  plannedShare: number;
  /** Share taken: cut to the remainder when the cap was close. */
  brokerageShare: number;
  cutToRemainder: boolean;
  remainingAfter: number;
  by: string;
  /** Address shown when the deal itself is not in the demo (seeded history). */
  label?: string;
  /** Run 9: a correcting line appended by a split or cap correction on a posted payout. Existing lines are never
   *  edited or deleted. `brokerageShare` is then the DIFFERENCE in the share taken (may be negative). */
  kind?: "adjustment";
  /** The ledger correction this line belongs to. */
  correctionId?: string;
  /** When the line counts: the original posting's time, so it lands in that cap year and posting order.
   *  `at` carries the same value so every reader places the line by it. */
  effectiveAt?: string;
  /** When the adjustment was written. */
  recordedAt?: string;
  /** Cap correction only: the fix to the cap paid BEFORE this deal (dollars, to the cent), kept apart from the share
   *  difference. It counts toward the cap; it is not part of this deal's split. */
  positionFix?: number;
}

export interface HrNote {
  id: string;
  at: string;
  by: string;
  text: string;
  shared: boolean;
}

export interface TrainingRecord {
  id: string;
  title: string;
  hours: number;
  completedAt: string;
  source: "onboarding" | "brokerage event" | "vendor";
  verifiedBy?: string;
}

/**
 * Which of the person's clients the shell is showing. Phase 5: "all" (View all, the default) lists every transaction
 * the person can see whichever client owns it; "brokerage" = Summit Realty Group only; "personal" = their own client.
 */
export type ClientContext = "all" | "brokerage" | "personal";

export interface Licenses {
  brokerOS: boolean;
  aiReview: boolean;
}

export interface BrokerageSettings {
  /** Strict module: block submission until required items are on file, or warn. */
  submitMode: "block" | "warn";
  /** Brokerage has Lone Wolf Back Office; otherwise funding syncs to QuickBooks. */
  backOffice: boolean;
  /** 1 = one reviewer approves; 2 = preliminary review, then broker approval. */
  reviewTiers: 1 | 2;
  /** Brokerage opted in to selling the Home banner slot to vendors (off for a new brokerage). */
  vendorPromos: boolean;
  /** Brokerage opted in to Lone Wolf offers in the slot (off for a new brokerage). */
  lonewolfPromos: boolean;
  /** Agent copy of a generated CDA: watermarked (default, title gets the real one) or full. */
  cdaAgentCopy: "watermarked" | "full";
  /** Optional Community module (D10): broadcast first (office news, recognition, banner). Off by default. */
  community: boolean;
  /**
   * 4a (D10 re-analysis): the agent feed (haves & wants, open houses) is a second switch, off by default.
   * Across 600 retained Workspace sites posts fell 64% and events 73% while notices held (−14%).
   */
  communityFeed: boolean;
  /**
   * 4a (C): review rights set per office (TD help requests: a non-super-user could approve; a managing
   * broker couldn't make an item mandatory; brokers couldn't review submissions). Grants add to the role
   * defaults in permissions.ts; they never remove a default.
   */
  reviewRights?: ReviewGrant[];
  /** 4a (C): days an agent gets to clear a rejection before it escalates (default 2). */
  rejectionDueDays?: number;
  /** 4a (D): cap tracking module. Phase 7 (D23): on by default in Broker OS; a brokerage can turn it off. */
  capTracking?: boolean;
  /** Phase 7: details a file must have before it can be submitted (VRS p87: the property). */
  requiredDetails?: RequiredDetail[];
  /** Phase 7: hours after a listing goes on the market or a purchase goes under contract to start the file (D23: 48). */
  startDeadlineHours?: number;
  /** Phase 7: years a departed agent's files are kept (VRS p152: five; another customer said seven). */
  retentionYears?: number;
  /** Phase 7: where approved payouts are recorded. Unset on a day-one brokerage. */
  payoutTarget?: "backoffice" | "quickbooks";
  /** Phase 7: quick links and single sign-on tiles the brokerage manages (VRS p170-p172). */
  quickLinks?: QuickLink[];
  ssoTiles?: SsoTile[];
  /**
   * Lab 4a-exploratory H1 (hypothesis): when each office expects compliance review to be finished. "submission" =
   * the file is reviewed once the agent submits (the default); "funding" = review happens on executed documents
   * when the file pays out (Gong call 35). Either way the review-due date is derived from the closing date.
   */
  reviewPoint?: Record<string, ReviewPoint>;
  /** H1: days before closing by which review must be complete (default 3). */
  reviewLeadDays?: number;
  /** H4 (hypothesis): standing waivers that exempt a required item on every matching deal, with a record. */
  standingWaivers?: StandingWaiver[];
  /** 4b (E): run the AI pre-review when a document lands (needs the aiReview licence). Default on. */
  aiOnUpload?: boolean;
}

/** Lab H1. */
export type ReviewPoint = "submission" | "funding";

/**
 * Lab H4 (hypothesis): a broker-set rule that waives one required item on every deal that matches a condition in an
 * office (or everywhere), until it expires. Derived onto deals by computeRequirements; snapshotted into the deal's
 * exemptions at submission so filed files don't change when the waiver is retired.
 */
export interface StandingWaiver {
  id: string;
  ruleId: string;
  when: ConditionKey;
  officeId: string | "all";
  reason: string;
  by: string;
  at: string;
  /** ISO date; the waiver stops applying after it. */
  expiresAt: string;
  retiredAt?: string;
}

/** 4a (C): one person's extra review rights in one office (or every office). */
export type ReviewRight = "approve" | "waive" | "mandatory" | "notices";
export interface ReviewGrant {
  personId: string;
  officeId: string | "all";
  rights: ReviewRight[];
  by: string;
  at: string;
}

// ---------- Transact: transactions, documents, rules ----------
export type TxType = "sale" | "lease";
export type Side = "buyer" | "seller" | "tenant" | "landlord";
/** Workspace-style phases. Closing happens at the end of pre_closing. */
export type Phase = "start" | "contract" | "pre_closing" | "post_closing";
/** "released": an offboarded agent took the listing with them (M11); off the pipeline. */
export type DealStatus = "active" | "fell_through" | "closed" | "released";
export type FundingType = "standard" | "table";

/** Conditions that switch a conditional rule on (Workspace "if-then" guardrails). */
export type ConditionKey =
  | "financed"
  | "shortSale"
  | "sellerFinanced"
  | "hoa"
  | "pre1978"
  | "floodZone"
  | "closingExtended"
  | "coopBroker"
  | "waterDistrict"
  | "manufactured"
  | "fellThrough"
  // 4a (A): property modifiers from the Workspace rules profile (LAND in 2,196 sites; INHO in 1,391).
  | "land"
  | "inHouse";

/** 4a (A): requirement levels as Workspace names them (Required 19%, Suggested 4%, Optional 77% of rules). */
export type RuleLevel = "required" | "recommended" | "optional";
/** Who owns a rule or checklist item. Office and brokerage items can be mandatory; agents add their own. */
export type RuleSource = "state" | "brokerage" | "office" | "agent";

export interface RuleItem {
  id: string;
  title: string;
  txType: TxType;
  side: Side;
  /** "termination" items only apply once a deal falls through. */
  phase: Phase | "termination";
  /** "recommended" is Workspace's "Suggested"; "optional" never blocks and is shown collapsed. */
  level: RuleLevel;
  docType: string;
  exemptible: boolean;
  when?: ConditionKey;
  /** 4a (A): a modifier that removes the item (a land deal drops the Seller's Disclosure Notice). */
  unless?: ConditionKey[];
  /** "state" = locked Texas default; "brokerage" = brokerage addition; "office" = one office; "agent" = the agent's own item on one deal. */
  source: RuleSource;
  /** Office additions apply to that office's deals only. */
  officeId?: string;
  /** 4a (A): office-mandatory items can't be removed or waived away by agents. */
  mandatory?: boolean;
  /** Agent-added items live on one deal. */
  txId?: string;
  addedBy?: string;
  adoption?: number;
}

export type DocReviewState = "on_file" | "approved" | "denied";

/** Why a document was sent back. Required on every rejection (Melissa WS @20:08; Pendo: 98 of 256 TD offices that reject ever add a note). */
export type RejectReason =
  | "missing_signature"
  | "missing_initials"
  | "wrong_form"
  | "incomplete"
  | "wrong_property"
  | "illegible"
  | "other";

/** One entry in a document's review thread, visible to every reviewer and the agent. */
export interface DocComment {
  id: string;
  at: string;
  by: string;
  kind: "approved" | "rejected" | "comment";
  text?: string;
  reason?: RejectReason;
  /** Approved before the file was submitted (pre-review along the way). */
  pre?: boolean;
}

export interface DocFile {
  id: string;
  txId: string;
  ruleId: string | null;
  name: string;
  uploadedBy: string;
  uploadedAt: string;
  pages: number;
  review: DocReviewState;
  reviewNote?: string;
  reviewedBy?: string;
  /** Review thread: decisions and back-and-forth, oldest first. */
  thread?: DocComment[];
  /** Generated by Broker OS (no Back Office): payout request, CDA, contribution letter. */
  generated?: "funding_request" | "cda" | "contribution_letter";
  /** Agent sees a watermarked copy (generated CDA). */
  agentWatermark?: boolean;
  /** AI review (separate charged add-on). */
  ai?: { status: "reviewed" | "in_progress" | "unsupported"; findings: AIFinding[] };
  /** 4b (E): simulated AI pre-review run when the document landed (or when a reviewer asked). */
  aiPre?: AiPreReview;
  /**
   * 4b (G): what the (simulated) AI can read from this document: the lines a real extraction would return.
   * Set when the document lands (from its title) or by the seed; the phase-answer reader reads only this,
   * never the deal's own answers (critic R4).
   */
  extract?: DocExtract;
  /** 4c: the fixture document (id inside src/fixtures/ai/documents) whose text this file shows. */
  pkgDocId?: string;
}
export type DocExtract = Partial<Record<ConditionKey, { value: boolean; line: string; page: number }>>;

// ---------- 4b: AI inside the flows (simulated; every call metered under the aiReview licence) ----------
export type AiKind = "prereview" | "amendment" | "phase_answers" | "cda_draft" | "first_look" | "amendment_read" | "reconciliation";
/** One metered AI call (D6: charged per file; the meter is the product, the model is simulated). */
export interface AiCall {
  id: string;
  kind: AiKind;
  at: string;
  by: string;
  txId: string;
  docId?: string;
}
export interface AiFindingItem {
  id: string;
  title: string;
  detail: string;
  page: number;
  box: { x: number; y: number; w: number; h: number };
}
/**
 * 4b (E): the AI's pre-review of one document. `verdict` is the suggested decision; the reviewer accepts it
 * (one click, recorded as "AI-suggested, accepted by …") or decides by hand. Nothing changes without a person.
 */
export interface AiPreReview {
  at: string;
  simulated: true;
  summary: string;
  verdict: "clear" | "reject";
  reason?: RejectReason;
  findings: AiFindingItem[];
  /** How the reviewer used the suggestion. */
  outcome?: { by: string; at: string; how: "accepted" | "overridden" };
}
/** 4b (F): what the AI read from an uploaded amendment, proposed as a change the agent / admin confirms. */
export interface AiAmendmentProposal {
  docId: string;
  at: string;
  closingDate?: string;
  price?: number;
  /** The line it read it from (simulated extraction), with the page. */
  sourceLine: string;
  page: number;
  state: "proposed" | "confirmed" | "dismissed";
  decidedBy?: string;
}
/** 4b (G): a phase answer proposed from an uploaded document; the agent confirms or dismisses it. */
export interface AiAnswerProposal {
  key: ConditionKey;
  value: boolean;
  docId: string;
  docName: string;
  sourceLine: string;
  page: number;
  state: "proposed" | "confirmed" | "dismissed";
}
export type AiAnomalyKind =
  "split_plan" | "cap_remainder" | "referral_no_party" | "price_mismatch" | "missing_title";
export interface AiAnomaly {
  id: string;
  kind: AiAnomalyKind;
  title: string;
  detail: string;
  severity: "warn" | "block";
  /** Checked and cleared by the funding admin; the flag stays on the record (critic R8). */
  cleared?: { by: string; at: string };
}
/** 4b (H): a drafted CDA with anomaly flags; the admin approves it (which posts through postCDA) or discards it. */
export interface AiCdaDraft {
  at: string;
  simulated: true;
  gross: number;
  lines: Array<{ label: string; amount: number; to: string }>;
  agentNet: number;
  /** Who the CDA names, read from the file's parties. */
  parties: Array<{ role: string; name: string }>;
  anomalies: AiAnomaly[];
  state: "draft" | "approved" | "discarded";
  decidedBy?: string;
}

export interface AIFinding {
  id: string;
  page: number;
  title: string;
  detail: string;
  /** Highlight box as % of the page. */
  box: { x: number; y: number; w: number; h: number };
  resolution?: "commented" | "ignored";
}

export type ExemptionState = "requested" | "granted" | "denied";
export interface Exemption {
  ruleId: string;
  state: ExemptionState;
  reason: string;
  requestedBy: string;
  decidedBy?: string;
  /** 4a (A): a reviewer waived (or proposed waiving) the item; who waived, who approved (set on approval), when. */
  waiver?: { by: string; approvedBy?: string; at: string };
  /** Lab H4: the standing waiver this exemption came from (granted = snapshot at submission; denied = per-deal override). */
  standingId?: string;
}

export type ReviewLane =
  "submission_required" | "pending_review" | "needs_correction" | "approved" | "none";
export type StageId = "approval" | "confirmation" | "funding" | "filing";
export interface StageState {
  id: StageId;
  done: boolean;
  by?: string;
  at?: string;
}

export interface Party {
  role: "Buyer" | "Seller" | "Tenant" | "Landlord" | "Co-op Agent" | "Title" | "Lender";
  name: string;
  company?: string;
}

export interface HistoryEntry {
  at: string;
  by: string;
  text: string;
}

export interface Transaction {
  id: string;
  ref: string;
  address: string;
  city: string;
  type: TxType;
  side: Side;
  officeId: string;
  agentId: string;
  phase: Phase;
  status: DealStatus;
  price: number;
  commissionPct: number;
  listDate: string;
  contractDate?: string;
  closingDate?: string;
  conditions: Partial<Record<ConditionKey, boolean>>;
  fundingType?: FundingType;
  parties: Party[];
  lane: ReviewLane;
  submittedAt?: string;
  /** Locked once submitted for review (Workspace behaviour). */
  locked: boolean;
  stages: StageState[];
  exemptions: Exemption[];
  history: HistoryEntry[];
  /**
   * A gated answer was turned off while the agent's training is open (critic P1). Listing and
   * submission wait until compliance confirms the change.
   */
  answerCheck?: { key: string; at: string; by: string };
  /** When the listing was published (seller side). Training gates are checked here too. */
  listingPublishedAt?: string;
  /** D4: deals started under Broker OS finish under its rules even if the licence lapses. */
  brokerOSAtStart?: boolean;
  /** Two-tier review: which reviewer the file is waiting on while pending review. */
  reviewStep?: "preliminary" | "broker";
  /** Critical fields are locked after submission; changes route to compliance. */
  changeRequests: ChangeRequest[];
  /** Payout request (Workspace funding → CDA). Money itself lives in Back Office. */
  funding?: FundingRequest;
  /** Seeded demo story this deal tells, if any. */
  scenario?: string;
  /** Run 8: where the file was started from, when that is outside this prototype (a Lone Wolf form). Display only. */
  startedFrom?: string;
  /** An amendment was uploaded and the closing date hasn't been confirmed since (M1). */
  closingCheck?: { docId: string; at: string };
  /** Dual agency / in-house: the other side's file at this brokerage (M8). */
  linkedTxId?: string;
  /** Broker checklist items (not documents) completed on this deal (M6). */
  checklist?: Record<string, { by: string; at: string }>;
  /** Filed after post-closing review: the file is locked for good (M5). */
  filedAt?: string;
  /** Offboarding released this deal to the departing agent (M11). */
  releasedTo?: string;
  /** Phase 5: owned by the agent's personal client, not by Summit (lives in AppData.personalTransactions). */
  owner?: "personal";
  /** Phase 7: a referral deal: the closing deal at this brokerage it refers to. Counts the fee, never the volume. */
  referralOf?: string;
  /** Phase 7: the referral fee paid to the referring agent. */
  referralFee?: number;
  /** Lab H2 (hypothesis): the reviewer this submission was assigned to (least open files in the office at submission). */
  reviewerId?: string;
  /** 4b (F): the AI's reading of the latest amendment, until someone confirms or dismisses it. */
  aiAmendment?: AiAmendmentProposal;
  /** 4b (G): phase answers proposed from documents. */
  aiAnswers?: AiAnswerProposal[];
  /** 4b (H): the drafted CDA waiting for the admin. */
  aiCdaDraft?: AiCdaDraft;
  /** 4c: the fixture package this deal's documents come from (fictional Summit Realty text). */
  aiPackageId?: string;
  /** 4c: one metered display per (flow, record, fixture version), stored on the record (plan critic P11). Key e.g. "E:v1". */
  aiMetered?: Record<string, { at: string; by: string }>;
  /** 4c: decisions on AI items, keyed "E:<findingId>", "F:<amendmentDocId>:<term>", "H:<fact>". */
  aiDecisions?: Record<string, AiDecision>;
  /** 4c (F): who acknowledged a reading, per amendment document. */
  aiReadings?: Record<string, AiDecision>;
  /** 4c (G): phase answers read from the package (replaces the 4b proposals on 4c files). */
  aiAnswers4c?: AiAnswer4c[];
}

/** Broker checklist item: a thing to do, not a document to upload (Melissa WS @24:09–29:17). */
export interface ChecklistItem {
  id: string;
  title: string;
  phase: Phase;
  txType: TxType | "any";
  side: Side | "any";
  required: boolean;
  /** Days before closing it's due, if date-driven. */
  dueBeforeClosing?: number;
  /** 4a (A): "optional" items never count; absent = required ? "required" : "recommended". */
  level?: RuleLevel;
  /** 4a (A): conditional on a deal answer or modifier; `unless` removes the step. */
  when?: ConditionKey;
  unless?: ConditionKey[];
  /** 4a (A): brokerage (default), one office, or an agent's own step on one deal. */
  source?: Exclude<RuleSource, "state">;
  officeId?: string;
  mandatory?: boolean;
  txId?: string;
  addedBy?: string;
}

export type LockedField = "price" | "closingDate" | "commissionPct";
export interface ChangeRequest {
  id: string;
  field: LockedField;
  from: string;
  to: string;
  reason: string;
  by: string;
  at: string;
  state: "requested" | "approved" | "denied";
  decidedBy?: string;
}

export interface Contribution {
  payee: string;
  amount: number;
  reason: string;
}

export interface FundingRequest {
  requestedAt: string;
  by: string;
  /** Money the agent gives back (home warranty, closing costs); each becomes a letter to title. */
  contributions?: Contribution[];
  /** Agent's note to the payout reviewer. */
  agentNote?: string;
  /** Recipe follows the funding type: table-funded CDA goes to title before closing. */
  recipe: FundingType;
  /** 4b (H): the sale price as typed on the request; the CDA draft flags it when it differs from the contract. */
  requestedPrice?: number;
  /** 4c (H): what else the request typed, so the reconciliation has something to compare the documents with. */
  requestedClosingDate?: string;
  requestedSplit?: string;
  requestedTitleCompany?: string;
  referral?: { payee: string; amount: number };
  /** Run 8: the entry as it stood when the payout was posted, frozen (plan critic P1). Simulated: nothing is sent. */
  posting?: LedgerPosting;
  /** Where the approved CDA was posted. */
  postedTo?: "backoffice" | "quickbooks";
  postedAt?: string;
}

// ---------- Foundation: tasks, calendar, notices ----------
export type TaskSource = "personal" | "department" | "review" | "phase" | "notice" | "onboarding";
export interface Task {
  id: string;
  title: string;
  detail?: string;
  source: TaskSource;
  assigneeId: string;
  fromId: string;
  txId?: string;
  ruleId?: string;
  /** Onboarding record this task belongs to (Broker OS onboarding). */
  recruitId?: string;
  due?: string;
  done: boolean;
  createdAt: string;
  response?: string;
  /** 4a (C): a rejection task. The document it came from, who it escalates to and when, and when it was cleared. */
  docId?: string;
  escalateTo?: string;
  escalateAt?: string;
  resolvedAt?: string;
  /** Set when the escalation fired (the escalatee got their own task). */
  escalatedAt?: string;
  /** Lab H1: a nudge to submit a file whose review is due by closing (one per deal, whatever its done state). */
  nudge?: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  kind: "office" | "training" | "deal";
  officeId?: string;
  txId?: string;
  location?: string;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  fromId: string;
  sentAt: string;
  audience: { officeIds: string[] | "all"; roles: RoleId[] | "all" };
  requireAck: boolean;
  acks: Record<string, string>;
}

export interface AppData {
  version: number;
  now: string;
  offices: Office[];
  people: Person[];
  transactions: Transaction[];
  documents: DocFile[];
  brokerageRules: RuleItem[];
  tasks: Task[];
  events: CalendarEvent[];
  notices: Notice[];
  settings: BrokerageSettings;
  licenses: Licenses;
  aiReviewsUsed: number;
  /** 4b: every AI call, for the meter (D6). */
  aiCalls?: AiCall[];
  recruits: Recruit[];
  /** Applicants who signed the brokerage's public Authentisign sign-link. */
  applicants: Applicant[];
  /** Brokerage edits to the onboarding template (state defaults stay locked). */
  onbTemplate: { custom: OnbTemplateItem[]; retired: string[] };
  offboardings: Offboarding[];
  /** Home banner slot: brokerage, vendor and Lone Wolf campaigns. */
  promos: Promo[];
  /** Broker checklist (things to do, by phase). */
  brokerChecklist: ChecklistItem[];
  /** MLS feed (mock): active listings by our agents, to spot listings with no file. */
  mlsListings: MlsListing[];
  /** Run 8: corrections recorded after a payout was posted (simulated ledger). */
  ledgerCorrections?: LedgerCorrection[];
  /** Community module posts (D10). */
  posts: Post[];
  /** 4a (B): checklist / template imports with their mapping (demo CSVs only). */
  imports?: ChecklistImport[];
  /** 4a (D): cap ledger entries written when CDAs post (module on). */
  capLedger?: CapEntry[];
  /** Phase 5: Lone Wolf Accounts, Platform users, invitations and identity providers (simulated). */
  lwa?: LwaData;
  /**
   * Phase 5: transactions owned by people's PERSONAL clients. Another client's data: no Summit query reads this
   * array, so brokerage staff never see them; the owner sees them under View all and Personal.
   */
  personalTransactions?: Transaction[];
  /** Phase 6: editions, roles and scope, products per person, teams, delegation, feed, upgrade. */
  access?: AccessData;
  /** Phase 7: a day-one brokerage (demo start): the setup checklist reads the data from this moment. */
  setup?: { dayOne: boolean; startedAt: string; brokerId: string };
}

import type { ChecklistImport } from "./importer";
import type { LwaData } from "./lwa.types";
import type { AccessData } from "./access.types";
export type * from "./access.types";
export type * from "./lwa.types";
export type { ChecklistImport };

export interface MlsListing {
  mlsId: string;
  address: string;
  agentId: string;
  listedAt: string;
  /** Phase 7: a purchase record (the agent's buyer went under contract) rather than a listing. */
  kind?: "listing" | "purchase";
  /** Phase 7: when a purchase went under contract (the start-the-file clock for purchases). */
  underContractAt?: string;
  /** Phase 7: the file started from this record. */
  txId?: string;
}

/** Phase 7: a detail the brokerage requires before submit. */
export type RequiredDetail = "address";
export interface QuickLink {
  id: string;
  label: string;
  url: string;
  /** Who sees it: every agent, or staff only. */
  audience: "all" | "staff";
}
export interface SsoTile {
  id: string;
  label: string;
  /** Simulated: no credentials are passed in the prototype. */
  url: string;
}

/** Broadcast channels (office_news, recognition) are staff-posted; feed channels need the feed switch. */
export type Channel = "haves_wants" | "open_houses" | "office_news" | "recognition";
export const BROADCAST_CHANNELS: Channel[] = ["office_news", "recognition"];
export const FEED_CHANNELS: Channel[] = ["haves_wants", "open_houses"];
export interface Post {
  id: string;
  channel: Channel;
  officeId: string | "all";
  by: string;
  at: string;
  text: string;
}

export interface Offboarding {
  id: string;
  personId: string;
  officeId: string;
  reason: string;
  lastDay: string;
  /** Agent who takes over open deals. */
  reassignTo?: string;
  /** Where the agent is going (M11: track where you lose agents to). */
  destination?: string;
  /** Per-deal decisions (M11): keep with the brokerage, release to the agent, or agent closes it here. */
  dealPlan?: Record<string, "reassign" | "release" | "agent_closes">;
  startedBy: string;
  startedAt: string;
  status: "open" | "done";
  steps: ProvisionStep[];
  history: HistoryEntry[];
  /** Phase 7: the brokerage keeps the departed agent's files until this date (retention years). */
  retainedUntil?: string;
  retainedFiles?: number;
}

export type PromoSource = "brokerage" | "vendor" | "lonewolf";
export interface Promo {
  id: string;
  source: PromoSource;
  title: string;
  body: string;
  cta: string;
  /** Vendor or Lone Wolf product paying for / behind the slot. */
  sponsor?: string;
  /** Small line above the headline, e.g. "Live training · Tue, Nov 4 · 12:00 PM". */
  kicker?: string;
  /** Background image (public path). Demo images are generated placeholders. */
  image?: string;
  audience: { officeIds: string[] | "all"; roles: RoleId[] | "all" };
  start: string;
  end: string;
  paused?: boolean;
  createdBy: string;
  impressions: number;
  clicks: number;
}

export interface Applicant {
  id: string;
  name: string;
  email: string;
  officeId: string;
  signedAt: string;
  form: string;
  status: "new" | "accepted" | "declined";
  recruitId?: string;
  /** Pre-qualification answers from the sign-link questionnaire (M10). */
  prequal?: { yearsLicensed: number; lastYearDeals: number; coming_from: string; expects: string };
}

// ---------- Broker OS: agent onboarding ----------
/** What kind of work an onboarding requirement is. */
export type OnbKind = "profile" | "document" | "signature" | "verification" | "training" | "policy";
/** "state" = jurisdiction default; "brokerage" = brokerage addition; "office" = one office only. */
export type OnbSource = "state" | "brokerage" | "office";
export type Jurisdiction = "TX" | "BC";
/** Something an agent cannot do until a training or policy requirement is complete. */
export type GateId = "submit_transactions" | "list_manufactured" | "flood_disclosure";

export interface OnbTemplateItem {
  id: string;
  title: string;
  detail: string;
  kind: OnbKind;
  source: OnbSource;
  jurisdiction: Jurisdiction;
  officeId?: string;
  /** Required items block activation; recommended items only gate their capability. */
  required: boolean;
  waivable: boolean;
  /** Who does the work: the new agent, or office staff. */
  owner: "recruit" | "staff";
  gate?: GateId;
  /** Tax or pay documents: only the office manager and broker can open or review them. */
  sensitive?: "tax" | "pay";
}

export type OnbItemState = "not_started" | "submitted" | "approved" | "needs_correction" | "waived";
export interface OnbItem {
  templateId: string;
  state: OnbItemState;
  at?: string;
  by?: string;
  note?: string;
  fileName?: string;
}

export type ProvisionSystem =
  | "Authentication API"
  | "Platform"
  | "Roster Service"
  | "Authentisign"
  | "Back Office"
  | "eCommerce"
  | "Broker OS";
/** Capability check result for each setup step (see intelligence-layer dossier). */
export type ProvisionClass = "reuse" | "extend" | "build" | "unknown";
export interface ProvisionStep {
  id: string;
  label: string;
  system: ProvisionSystem;
  cls: ProvisionClass;
  evidence: string;
  /**
   * pending → done (integration exists), manual (no integration: staff must do it and tick it),
   * manual_done (staff confirmed), not_built (Build new: shown, never faked), revoked (withdrawn).
   */
  state: "pending" | "done" | "manual" | "manual_done" | "not_built" | "revoked";
  by?: string;
  at?: string;
  /** Runs when the invitation goes out, not at activation. */
  atInvite?: boolean;
  /** The pieces exist but no API: a person does it and ticks it. */
  needsPerson?: boolean;
}

export interface Recruit {
  id: string;
  name: string;
  email: string;
  phone: string;
  officeId: string;
  license: string;
  previousBrokerage?: string;
  plan: string;
  sponsorId: string;
  invitedAt: string;
  startDate: string;
  status: "open" | "active" | "withdrawn";
  activatedAt?: string;
  withdrawnReason?: string;
  /** Login for the recruit's own view, when they have accepted the invitation. */
  personId?: string;
  items: OnbItem[];
  setup: ProvisionStep[];
  setupPreparedAt?: string;
  history: HistoryEntry[];
}

// ---------- 4c: AI that reads the file (recorded model output, replayed from fixtures; lab run 4c) ----------
/** Where a reading came from: document text lines, never a box (plan critic P3). */
export interface AiRegion {
  documentId: string;
  page: number;
  lineStart: number;
  lineEnd: number;
  quote?: string;
}
export type FirstLookLevel = "presence" | "execution" | "consistency" | "requirements";
/** The service's own category vocabulary (form-recognition-service RuleCategory, camelCase). */
export type AiCategory =
  | "missingSignature"
  | "missingInitials"
  | "dateError"
  | "requiredFieldBlank"
  | "checkboxNotMarked"
  | "conflictingEntries"
  | "propertyTransactionDetails"
  | "wrongOutdatedForm"
  | "commissionCompensation"
  | "arithmeticConsistency"
  | "complianceIdentity"
  | "partyInformation"
  | "inconsistencyBetweenDocuments"
  | "administrativeProcedural"
  | "unapprovedAlteration"
  | "other";
/** How a person used one AI item (finding, term, answer or check). Nothing happens without one of these. */
export interface AiDecision {
  by: string;
  at: string;
  how: "accepted" | "overridden" | "dismissed" | "confirmed" | "acknowledged" | "checked" | "cleared";
  note?: string;
}
export type AiTerm =
  | "price"
  | "closingDate"
  | "possession"
  | "optionPeriodEnd"
  | "inspectionDeadline"
  | "financingDeadline"
  | "loanAmount"
  | "financingType"
  | "concessions"
  | "deposit"
  | "parties"
  | "other";
export type AiFact = "price" | "closingDate" | "commissionRate" | "split" | "referral" | "titleCompany" | "cap" | "other";
/** 4c (G): one phase answer read from the package. */
export interface AiAnswer4c {
  key: ConditionKey;
  state: "proposed" | "conflict" | "noEvidence" | "confirmed" | "dismissed";
  value: boolean | null;
  sources: Array<AiRegion & { quote: string; says?: boolean }>;
  confidence: number;
  note?: string;
  decidedBy?: string;
  decidedAt?: string;
}


/** Run 8 (ledger posting, simulated). Amounts are integer cents. Positive = paid to that party out of the gross. */
/** `changed`: the one line a correction changed or added on a replacement entry (run 9). */
export interface LedgerLine { label: string; cents: number; to: string; changed?: boolean }
export interface LedgerPosting {
  target: "backoffice" | "quickbooks";
  at: string;
  by: string;
  grossCents: number;
  /** Brokerage split, fees and other deductions; the agent's net is the gross less these. */
  lines: LedgerLine[];
  agentNetCents: number;
}
/** Fee corrections: a deduction charged to (or returned to) the agent's net. */
export type DeductionKind = "courier" | "wire" | "admin" | "warranty" | "returned";
interface CorrectionBase {
  id: string;
  txId: string;
  at: string;
  by: string;
  reason: string;
}
/** Run 9: the plan a share was computed under, frozen on the correction. `cap` is the cap for the deal's cap year
 *  (prorated, dollars), or null when the plan has none or the payout was not posted against a cap. */
export interface AppliedPlan { name: string; brokeragePct: number; postCapPct: number; cap: number | null }
export interface FeeCorrection extends CorrectionBase {
  kind: DeductionKind;
  /** Positive: charged to the agent (net goes down). Negative: returned to the agent. Integer cents, never zero. */
  cents: number;
}
/** Run 9: the wrong plan was applied on this deal. The agent's plan record is not changed. */
export interface SplitCorrection extends CorrectionBase {
  kind: "split";
  plan: string;
  applied: AppliedPlan;
  /** Cap paid before this deal as the cap ledger had it (null: not posted against a cap). */
  paidBeforeCents: number | null;
  fromShareCents: number;
  shareCents: number;
  lineLabel: string;
}
/** Run 9: the agent's cap position before this deal was wrong. */
export interface CapCorrection extends CorrectionBase {
  kind: "cap";
  /** The corrected amount of cap paid before this deal. */
  capPaidBeforeCents: number;
  /** What the cap ledger had before the correction. */
  wasPaidBeforeCents: number;
  applied: AppliedPlan;
  fromShareCents: number;
  shareCents: number;
  lineLabel: string;
}
export type LedgerCorrection = FeeCorrection | SplitCorrection | CapCorrection;
