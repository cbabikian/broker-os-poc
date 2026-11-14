import { personalOutOfReach } from "./lwa";
import { txAccess } from "./access";
import type {
  AppData,
  ClientContext,
  Person,
  ReviewGrant,
  ReviewRight,
  RoleId,
  Transaction,
} from "./types";

export type Action =
  | "queue.view"
  | "doc.review"
  | "exemption.decide"
  | "stage.approval"
  | "stage.confirmation"
  | "stage.funding"
  | "stage.filing"
  | "rules.manage"
  | "settings.manage"
  | "notices.send"
  | "reports.view"
  | "tx.viewAll"
  | "onboarding.manage"
  | "onboarding.review"
  | "onboarding.provision"
  | "onboarding.activate"
  | "review.final"
  | "change.decide"
  | "funding.request"
  | "onboarding.sensitive"
  | "offboard"
  | "promos.manage"
  | "hr.notes"
  // 4a (A, C): review rights that brokerages set per office (reviewer-roles). Defaults below; per-office
  // grants in BrokerageSettings.reviewRights override them through canIn().
  | "review.waive"
  | "review.mandatory"
  | "review.notices"
  // Lab 4a-exploratory H1 (hypothesis): nudge an agent whose file is due for review by closing. Unlocked by the
  // approve grant per office (critic P5: queue.view is a read right).
  | "review.nudge"
  // Lab H2 (critic X10): move a pending file to another reviewer in the office (own file: the assignee, in actions.ts).
  | "review.assign"
  // Phase 5: set people up (roles, offices, invitations) and configure sign-in providers.
  | "users.manage"
  | "idp.manage"
  // Phase 6: roles, offices and teams.
  | "roles.manage"
  | "offices.manage"
  | "teams.manage";

const MATRIX: Record<Action, RoleId[]> = {
  "queue.view": ["reviewer", "tc", "office_manager", "broker"],
  "doc.review": ["reviewer", "broker"],
  "exemption.decide": ["reviewer", "broker"],
  "stage.approval": ["reviewer", "broker"],
  "stage.confirmation": ["reviewer", "broker"],
  "stage.funding": ["office_manager", "broker"],
  "stage.filing": ["office_manager", "broker"],
  "rules.manage": ["reviewer", "broker"],
  "settings.manage": ["broker"],
  "notices.send": ["broker", "office_manager", "reviewer"],
  "reports.view": ["broker", "office_manager"],
  "tx.viewAll": ["reviewer", "tc", "office_manager", "broker"],
  "onboarding.manage": ["broker", "office_manager", "reviewer"],
  // Critic C6 (2026-10-29): split onboarding rights. Compliance reviews documents but does not
  // see pay or provision accounts; office managers provision and activate in their own office.
  "onboarding.review": ["broker", "office_manager", "reviewer"],
  "onboarding.provision": ["broker", "office_manager"],
  "onboarding.activate": ["broker", "office_manager"],
  // Two-tier review: final approval by the broker (RE/MAX Prairie, WW TD calls).
  "review.final": ["broker"],
  "change.decide": ["reviewer", "broker"],
  "funding.request": ["agent", "tc", "office_manager", "broker"],
  // Tax and pay documents (W-9, plan addendum, fee setup): not compliance (critic K4b).
  "onboarding.sensitive": ["broker", "office_manager"],
  offboard: ["broker", "office_manager"],
  "promos.manage": ["broker", "office_manager"],
  // Phase 3: HR notes on a profile (Melissa WS @35:57). Not compliance.
  "hr.notes": ["broker", "office_manager"],
  // 4a (A): waive a required item outright, with reason and approver recorded (Gong call 31: "does the
  // reviewer have the authority to waive a required item").
  "review.waive": ["reviewer", "broker"],
  // 4a (C): make an item mandatory for an office (TD help request: a managing broker couldn't).
  "review.mandatory": ["broker"],
  // 4a (C): receive review notices for an office (Gong call 3/29: staff who own the paperwork).
  "review.notices": ["reviewer", "broker", "office_manager"],
  "review.nudge": ["reviewer", "broker", "office_manager"],
  "review.assign": ["broker", "office_manager"],
  // Phase 5: the broker everywhere, an office manager in their own office and never above their own role (lwa.ts).
  "users.manage": ["broker", "office_manager"],
  "idp.manage": ["broker"],
  "roles.manage": ["broker"],
  "offices.manage": ["broker"],
  "teams.manage": ["broker", "office_manager"],
};

/**
 * 4a (C): per-office review grants, mirrored from BrokerageSettings.reviewRights by the store on every update
 * (same pattern as onboarding template overrides). A grant adds a right in one office or everywhere; role
 * defaults still apply. Checked here so every write that calls can()/canIn() honours them.
 */
let GRANTS: ReviewGrant[] = [];
export const setReviewGrants = (g: ReviewGrant[] | undefined) => {
  GRANTS = g ?? [];
};
/** Which grant right unlocks which action. */
const RIGHT_FOR: Partial<Record<Action, ReviewRight>> = {
  "doc.review": "approve",
  "exemption.decide": "approve",
  "queue.view": "approve",
  "review.waive": "waive",
  "review.mandatory": "mandatory",
  "review.notices": "notices",
  "review.nudge": "approve",
};
/**
 * A grant is per office by definition (critic Q3): without an office, only an "all offices" grant counts, so
 * office-less can() never lights up a button the office-scoped write would refuse.
 */
const granted = (actor: Person, action: Action, officeId?: string) => {
  const right = RIGHT_FOR[action];
  if (!right) return false;
  return GRANTS.some(
    (g) =>
      g.personId === actor.id &&
      g.rights.includes(right) &&
      (g.officeId === "all" || (officeId !== undefined && g.officeId === officeId)),
  );
};
/** Everyone who holds a review right in an office (role default or grant). */
export function holdersOf(people: Person[], right: ReviewRight, officeId: string): Person[] {
  const action = (Object.keys(RIGHT_FOR) as Action[]).find(
    (a) =>
      RIGHT_FOR[a] === right &&
      a !== "queue.view" &&
      a !== "exemption.decide" &&
      a !== "review.nudge",
  )!;
  return people.filter((p) => !p.inactive && canIn(p, action, officeId));
}

export const can = (actor: Person, action: Action) =>
  MATRIX[action].includes(actor.role) || granted(actor, action);

/**
 * Phase 6: office memberships (primary + secondary) and the agents a person supports (team lead, assistant), mirrored
 * from the store on every update like the review grants, so can()/canIn()/worksDealAs() stay synchronous.
 */
let MIRROR: {
  offices: Record<string, string[]>;
  supports: Record<string, string[]>;
  scopes?: Record<string, "own" | "offices" | "all">;
  left?: string[];
} = { offices: {}, supports: {} };
export const setAccessMirror = (m: typeof MIRROR) => {
  MIRROR = m;
};
const officesOfPerson = (p: Person) => MIRROR.offices[p.id] ?? [p.officeId];

/** Office managers act on their offices only (primary and secondary); brokers and compliance cover every office. */
export const coversOffice = (actor: Person, officeId: string) =>
  actor.role !== "office_manager" ||
  actor.officeId === officeId ||
  officesOfPerson(actor).includes(officeId);

/**
 * Run 9 (build critic X3, X11): who sees an office's payout ledger entries, their correction reasons and its agents'
 * cap ledger. Staff only if they can approve payouts for that office (role or per-office grant), or are a broker
 * covering it. Never an agent-role viewer: an agent (an assistant or team lead included) sees only their own, and
 * that is checked by the caller against the record. Compliance reviewers and transaction coordinators do not.
 */
export const seesPayoutLedger = (viewer: Person, officeId: string) =>
  viewer.role !== "agent" && !viewer.inactive &&
  (canIn(viewer, "stage.funding", officeId) || (viewer.role === "broker" && coversOffice(viewer, officeId)));

/** can() plus office scope, for records that belong to one office. Per-office grants (4a C) count here. */
/** 4c (critic X16): the deal's own agent, or a TC / broker covering its office. The one rule for panels and actions. */
/** Phase 6 (critic X6): a file the agent left with an office (Broker Edition rule) is no longer theirs to work. */
const leftFile = (txId: string | undefined, personId: string) =>
  Boolean(txId && MIRROR.left?.includes(`${txId}:${personId}`));
/** The file's own agent, unless they left it with an office (build critic X6). */
export const isOwnLive = (actor: Person, tx: { id?: string; agentId: string }) => actor.id === tx.agentId && !leftFile(tx.id, actor.id);
export const worksDealAs = (
  actor: Person,
  tx: { id?: string; agentId: string; officeId: string },
) =>
  (actor.id === tx.agentId && !leftFile(tx.id, actor.id)) ||
  ((actor.role === "tc" || actor.role === "broker") && canIn(actor, "tx.viewAll", tx.officeId)) ||
  // Phase 6 (D17): a team lead or an assistant works the files of the agents they support, with agent-level actions.
  ((MIRROR.supports[actor.id] ?? []).includes(tx.agentId) && !leftFile(tx.id, tx.agentId));

export const canIn = (actor: Person, action: Action, officeId: string) =>
  (MATRIX[action].includes(actor.role) &&
    coversOffice(actor, officeId) &&
    withinScope(actor, action, officeId)) ||
  granted(actor, action, officeId);
/** Phase 6 (critic X7): a role's scope narrows "every deal" the same way it narrows the list. */
function withinScope(actor: Person, action: Action, officeId: string) {
  if (action !== "tx.viewAll") return true;
  const scope = MIRROR.scopes?.[actor.id];
  return (
    !scope || scope === "all" || (scope === "offices" && officesOfPerson(actor).includes(officeId))
  );
}
/** Phase 6: the role scope of a person ("all" without phase 6 data). */
export const scopeOf = (actor: Person) => MIRROR.scopes?.[actor.id] ?? "all";

export const ROLE_LABEL: Record<RoleId, string> = {
  agent: "Agent",
  tc: "Transaction Coordinator",
  reviewer: "Compliance Reviewer",
  office_manager: "Office Manager",
  broker: "Managing Broker",
};

/** Broker OS (strict module + operating layer) is on for licensed brokerage context only. */
export const brokerOSOn = (data: AppData, client: ClientContext) =>
  client !== "personal" && data.licenses.brokerOS;

export function visibleTransactions(
  data: AppData,
  actor: Person,
  client: ClientContext,
): Transaction[] {
  // Critic N7: deals released to a departing agent leave Summit's pipeline (still openable by id).
  // Phase 5: the person's own client is another client's data (its own array). "personal" shows only those;
  // "all" (View all) shows Summit's and theirs together; "brokerage" shows Summit's only. Nothing disappears
  // without the switcher saying which client is in view.
  // Phase 6: one rule decides (txAccess), and the "why" panels show the same rule's reasons (critic P14).
  if (data.access) {
    const locked = personalOutOfReach(data, actor);
    return [...data.transactions, ...(data.personalTransactions ?? [])].filter(
      (t) => txAccess(data, actor, t, client, locked).can,
    );
  }
  const mine = (data.personalTransactions ?? []).filter((t) => t.agentId === actor.id);
  // A session a provider vouched for reaches only that provider's client until the person proves themselves.
  const personal = personalOutOfReach(data, actor) ? [] : mine;
  if (client === "personal") return personal;
  const live = data.transactions.filter((t) => t.status !== "released");
  const summit = can(actor, "tx.viewAll") ? live : live.filter((t) => t.agentId === actor.id);
  return client === "all" ? [...summit, ...personal] : summit;
}

/**
 * Training gates belong to the brokerage, not to the viewer's context (critic P1): a deal owned
 * by a Broker OS brokerage is gated whoever opens it.
 */
export const gatesApply = (data: AppData, tx: Transaction) =>
  data.licenses.brokerOS || Boolean(tx.brokerOSAtStart && tx.status === "active");

/**
 * D4: the strict module applies to licensed brokerages, and to deals that started under Broker OS
 * even after the licence lapses (they finish under the rules they started with).
 */
export const strictFor = (data: AppData, client: ClientContext, tx: Transaction) =>
  // Phase 5: a deal the agent's personal client owns never gets the brokerage's rules, whatever view is open.
  tx.owner !== "personal" &&
  (brokerOSOn(data, client) ||
    (client !== "personal" && Boolean(tx.brokerOSAtStart) && tx.status === "active"));
