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
}

export type ClientContext = "brokerage" | "personal";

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
}

// ---------- Transact: transactions, documents, rules ----------
export type TxType = "sale" | "lease";
export type Side = "buyer" | "seller" | "tenant" | "landlord";
/** Workspace-style phases. Closing happens at the end of pre_closing. */
export type Phase = "start" | "contract" | "pre_closing" | "post_closing";
export type DealStatus = "active" | "fell_through" | "closed";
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
  | "fellThrough";

export interface RuleItem {
  id: string;
  title: string;
  txType: TxType;
  side: Side;
  /** "termination" items only apply once a deal falls through. */
  phase: Phase | "termination";
  level: "required" | "recommended";
  docType: string;
  exemptible: boolean;
  when?: ConditionKey;
  /** "state" = locked Texas default; "brokerage" = brokerage addition. */
  source: "state" | "brokerage";
  adoption?: number;
}

export type DocReviewState = "on_file" | "approved" | "denied";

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
  /** AI review (separate charged add-on). */
  ai?: { status: "reviewed" | "in_progress" | "unsupported"; findings: AIFinding[] };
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
  /** Funding request (Workspace funding → CDA). Money itself lives in Back Office. */
  funding?: FundingRequest;
  /** Seeded demo story this deal tells, if any. */
  scenario?: string;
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

export interface FundingRequest {
  requestedAt: string;
  by: string;
  /** Recipe follows the funding type: table-funded CDA goes to title before closing. */
  recipe: FundingType;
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
  recruits: Recruit[];
  /** Applicants who signed the brokerage's public Authentisign sign-link. */
  applicants: Applicant[];
  /** Brokerage edits to the onboarding template (state defaults stay locked). */
  onbTemplate: { custom: OnbTemplateItem[]; retired: string[] };
  offboardings: Offboarding[];
  /** Home banner slot: brokerage, vendor and Lone Wolf campaigns. */
  promos: Promo[];
}

export interface Offboarding {
  id: string;
  personId: string;
  officeId: string;
  reason: string;
  lastDay: string;
  /** Agent who takes over open deals. */
  reassignTo?: string;
  startedBy: string;
  startedAt: string;
  status: "open" | "done";
  steps: ProvisionStep[];
  history: HistoryEntry[];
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
