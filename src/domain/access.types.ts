/**
 * Phase 6 (lab run 6): who can do what. Editions, roles with a readable scope, products per person, offices
 * (primary and secondary), teams and assistants, where each grant came from, the association roster feed, and the
 * upgrade from an association member benefit to a brokerage's own Broker OS client. Fictional data only.
 * Decisions D14-D18 (products/broker-os/decisions.md) and the plan critic's P1-P20 shape this model.
 */
import type { RoleId } from "./types";

/** D14 / D18. agent = Transact agent edition (zipForms members: individual, no offices); lite / edition = TD's
 *  Broker Lite / Broker Edition (offices and transfers, no user management); pro = Broker Pro (own users, roles,
 *  products, teams), which Broker OS includes. */
export type Edition = "agent" | "lite" | "edition" | "pro";

export interface ClientRecord {
  id: string;
  name: string;
  kind: "brokerage" | "association";
  /** For a brokerage on an association's member benefit: the association. */
  benefitOf?: string;
  edition: Edition;
  /** Set once the brokerage upgraded to its own Broker OS client (the new client id). */
  upgradedTo?: string;
  upgradedFrom?: string;
}

/** Who set a grant. The feed is the association's roster; an upgrade carries grants over; a person is named. */
export interface Src {
  by: "feed" | "upgrade" | "person" | "seed";
  who?: string;
  at: string;
  /** A person's change the next feed sync must not undo (critic P4/P5: shown as a conflict, never silent). */
  locked?: boolean;
}

/** Visibility over live files. Teams and assistants add people on top of any of these (D17, critic P3). */
export type Scope = "own" | "offices" | "all";

export type ProductId = "transact" | "authentisign" | "brokeros" | "backoffice" | "cloudcma";

export interface RoleDef {
  id: string;
  clientId: string;
  name: string;
  /** The fine-grained actions come from this template (the permission matrix); scope and products are the role's own. */
  base: RoleId;
  scope: Scope;
  defaults: ProductId[];
  /** The five templates cannot be edited or deleted. */
  locked: boolean;
  src: Src;
}

export interface UserAccess {
  /** PlatformUser id (phase 5). One role per person per client (critic P15: office-limited powers come from scope). */
  userId: string;
  roleId: string;
  roleSrc: Src;
  /** Source of each office membership (primary is PlatformUser.officeIds[0]). */
  officeSrc: Record<string, Src>;
  /** Offices a person took them out of (critic X10): the feed adding one back replaces a person's change. */
  officeRemoved?: Record<string, Src>;
  adds: Array<{ product: ProductId; src: Src }>;
  removes: Array<{ product: ProductId; src: Src }>;
}

export interface Licence {
  clientId: string;
  product: ProductId;
  /** null = included / member benefit, no seat limit. */
  seats: number | null;
}

export interface Team {
  id: string;
  clientId: string;
  name: string;
  /** PlatformUser id; unset or inactive = the team needs a lead and nobody gets lead visibility (critic P17). */
  leadId?: string;
  memberIds: string[];
  /** A label only, never a scope (critic P17). */
  label?: string;
}

/** One record per (agent, assistant) pair; created by the agent or a broker, never by the assistant (critic P9). */
export interface Delegation {
  id: string;
  clientId: string;
  agentId: string;
  assistantId: string;
  grantedBy: string;
  at: string;
}

/** A frozen copy, never a pointer to the live file (critic P2). */
export interface ArchiveCopy {
  id: string;
  clientId: string;
  txId: string;
  at: string;
  reason: string;
  forPersonId?: string;
  forOfficeId?: string;
  snapshot: {
    address: string;
    ref: string;
    phase: string;
    status: string;
    price: number;
    docs: string[];
    parties: string[];
  };
}

/** A transaction owned by a brokerage on the association's member benefit (another client's data; shown in Feed
 *  sync and Upgrade only). */
export interface MemberTx {
  id: string;
  clientId: string;
  officeId: string;
  agentId: string;
  address: string;
  ref: string;
  status: "active" | "closed";
  docs: string[];
}

/** One person in the association roster feed (fictional). Offices / role only bind where the client has no user
 *  management (Lite / Edition); for a Broker OS brokerage the feed governs membership status and offices only (P20). */
export interface FeedRow {
  userId: string;
  status: "active" | "inactive";
  officeIds: string[];
  /** Lite / Edition only: the feed's role (super user = broker). */
  role?: RoleId;
}

export interface SyncEntry {
  at: string;
  clientId: string;
  userId: string;
  field: "office" | "role" | "status";
  before: string;
  after: string;
  outcome:
    "applied" | "kept-locked" | "replaced-person-change" | "ended-by-feed" | "kept-last-broker";
  personChange?: Src;
  fileOutcome?: string;
}

export interface UpgradeRun {
  from: string;
  to: string;
  at: string;
  by: string;
  accountsBefore: number;
  accountsAfter: number;
  people: number;
  transactions: number;
  matched: number;
  conflicts: number;
}

/** A person on a member-benefit brokerage or a client being set up (not a Summit user). Sign-in is the person's
 *  Lone Wolf Account (phase 5), which never changes on upgrade. */
export interface MemberUser {
  id: string;
  clientId: string;
  firstName: string;
  lastName: string;
  email: string;
  lwaId?: string;
  role: RoleId;
  officeIds: string[];
  status: "active" | "inactive";
  signIn: "association SSO" | "password" | "MLS SSO";
  /** Created ahead of the upgrade by onboarding in the target client. */
  preCreatedBy?: string;
  /** The broker confirmed this pre-created record is a different person from this member (critic X17). */
  distinctFrom?: string;
  src: Src;
}

export interface AccessData {
  clients: ClientRecord[];
  roles: RoleDef[];
  users: Record<string, UserAccess>;
  licences: Licence[];
  teams: Team[];
  delegations: Delegation[];
  archives: ArchiveCopy[];
  /** Offices of member-benefit brokerages (Summit's stay in AppData.offices). */
  memberOffices: Array<{
    id: string;
    clientId: string;
    name: string;
    city: string;
    code: string;
    active: boolean;
  }>;
  memberTx: MemberTx[];
  memberUsers: MemberUser[];
  /** The next roster file the association would send (simulated). */
  feed: FeedRow[];
  syncLog: SyncEntry[];
  upgrades: UpgradeRun[];
  seq: number;
}
