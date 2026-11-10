/**
 * Phase 5 (onboarding): the identity model the Platform owns, simulated. A Lone Wolf Account (LWA) is the person's
 * login and belongs to the person; a Platform user is that person's membership in one client; an invitation connects
 * the two; identity providers sign people in from somewhere else. Fictional data only; no real provider is called.
 * What exists today vs what is proposed is listed in products/broker-os/poc-v5/5-brief.md (capability check).
 */
import type { RoleId } from "./types";

export type LwaCreatedVia = "seed" | "signup" | "invite" | "sso-auto" | "sso-form" | "migration-auto";

export interface LwaAccount {
  id: string;
  /** Primary email, lower-cased. Absent only after the address was released to its new holder (needsEmail). */
  email?: string;
  needsEmail?: boolean;
  emailVerifiedAt?: string;
  firstName: string;
  lastName: string;
  createdAt: string;
  createdVia: LwaCreatedVia;
  /** Auto-created accounts get a random password nobody knows (as today): false until the person sets one. */
  hasPassword: boolean;
  /** Backup contact for getting back in. Proposed: the LWA has one email and no phone today. */
  recovery?: {
    phone?: string;
    email?: string;
    verifiedAt: string;
    usableFrom: string;
    /** The contact this one replaced: still the way back in until the new one matures (critic X10). */
    previous?: { phone?: string; email?: string };
  };
  recoverySnoozedUntil?: string;
  idpLinks: Array<{ idpId: string; subject: string; at: string; how: "auto-created" | "confirmed" | "auto-linked" }>;
  emailHistory?: Array<{ from?: string; to?: string; at: string; via: "recovery" | "released" }>;
  /** An email change through recovery waits before it takes effect; the old address can cancel it. */
  pendingEmailChange?: { to: string; requestedAt: string; effectiveAt: string; cancelToken: string };
  /** Clients this account used to belong to: shown as "no longer have access", never silently dropped. */
  formerClients?: Array<{ name: string; endedAt: string }>;
  /** Other clients this account belongs to today (fictional): the reason a mailbox code alone is not enough. */
  otherClients?: string[];
  /** Prototype only: the password the demo accepts for this account (fictional data; never a real credential). */
  demoPassword?: string;
  /** The POC persona this account acts as once it is a member of Summit. */
  personId?: string;
}

export type UserStatus = "pending" | "invited" | "active" | "deactivated";
export type UserSource = "seed" | "admin" | "td" | "zip" | "workspace" | "sso";

/** A person's membership in the client (Summit Realty Group). Role and offices live here and are mirrored to Person. */
export interface PlatformUser {
  id: string;
  personId?: string;
  firstName: string;
  lastName: string;
  email?: string;
  roleId: RoleId;
  officeIds: string[];
  status: UserStatus;
  lwaId?: string;
  source: UserSource;
  createdAt: string;
  createdBy: string;
  deactivatedAt?: string;
  /** Brought over from a legacy product by the client sync (no invitation). */
  legacy?: { product: "td" | "zip" | "workspace"; subject: string; emailVerifiedAtSource: boolean; batchId: string; mergedFrom?: string[] };
  /** Something only the admin can fix (shared legacy email, account already a member, no email). */
  needsAdmin?: string;
}

export interface Invitation {
  id: string;
  userId: string;
  email: string;
  createdAt: string;
  sentBy: string;
  /** Only the emailed link carries it; a copied link does not, so a copied link never proves the inbox. */
  mailToken: string;
  openedAt?: string;
  acceptedAt?: string;
  acceptedByLwaId?: string;
  acceptedByEmail?: string;
  revokedAt?: string;
  /** Re-send creates a new invitation; the old link says so. */
  supersededBy?: string;
  newOneRequestedAt?: string;
}
export type InvitationState = "open" | "accepted" | "expired" | "revoked" | "superseded";

export interface IdentityProvider {
  id: string;
  name: string;
  /** system = Lone Wolf is the provider (TransactionDesk, zipForms, Workspace); external = a brokerage, franchise or association. */
  kind: "system" | "external";
  product?: "td" | "zip" | "workspace";
  /** Email domains the client has claimed for this provider; auto-create only inside them (external). */
  domains: string[];
  autoCreate: boolean;
  /**
   * What to do when a Lone Wolf Account already exists on the asserted email. "confirm" = the person proves the
   * account is theirs first (default everywhere). "auto-verified" = link without asking, only for a system provider
   * and only when the legacy record's email was verified at the source. External providers cannot be set to it.
   */
  onExisting: "confirm" | "auto-verified";
  requireVerifiedEmail: boolean;
  /** Role and office an auto-created user gets (as today: the provider's default role). */
  defaultRoleId: RoleId;
  defaultOfficeId: string;
}

export interface OutboxMessage {
  id: string;
  to: string;
  channel: "email" | "sms";
  kind: "invite" | "code" | "notice";
  subject: string;
  body: string;
  at: string;
  /** Where the link in the message goes (simulated). */
  link?: { flow: "invite" | "cancel-email-change"; i?: string; t?: string };
  code?: string;
}

export type CodePurpose =
  | "signin"
  | "verify-email"
  | "accept-as-other"
  | "confirm-sso-link"
  | "change-backup"
  | "verify-backup"
  | "recover"
  | "verify-new-email"
  | "step-up";

/** A one-time code: bound to one purpose and one subject, expires, limited attempts, single use. */
export interface LwaCode {
  id: string;
  purpose: CodePurpose;
  subject: string;
  sentTo: string;
  code: string;
  expiresAt: string;
  attemptsLeft: number;
  usedAt?: string;
  /** Set when the code was entered correctly; the action it proves consumes it. */
  verifiedAt?: string;
}

export interface LwaSession {
  lwaId: string;
  via: "password" | "code" | "idp" | "created" | "persona";
  idpId?: string;
  /** A session that came in through a client's provider reaches only that client until the person steps up. */
  steppedUp?: boolean;
  /** Set only by the write that created the account; any later session starts without it (critic X1, X2). */
  duringCreation?: boolean;
  at: string;
}

export interface SsoAssertion {
  subject: string;
  email?: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
}

export interface LwaData {
  accounts: LwaAccount[];
  users: PlatformUser[];
  invitations: Invitation[];
  idps: IdentityProvider[];
  outbox: OutboxMessage[];
  codes: LwaCode[];
  session: LwaSession | null;
  settings: { autoInvite: boolean };
  /** Email domains a client controls (the brokerage's and the franchise's): a code to such a mailbox is weak proof. */
  managedDomains: string[];
  /** Days added to the demo clock for the identity flows only (expiry, waits). */
  clockOffsetDays: number;
  /** People created by accepting an invitation in this browser (so a scenario reset can remove them). */
  createdPersonIds: string[];
  seq: number;
}
