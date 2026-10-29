import type { AppData, ClientContext, Person, RoleId, Transaction } from "./types";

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
  | "onboarding.manage";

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
};

export const can = (actor: Person, action: Action) => MATRIX[action].includes(actor.role);

export const ROLE_LABEL: Record<RoleId, string> = {
  agent: "Agent",
  tc: "Transaction Coordinator",
  reviewer: "Compliance Reviewer",
  office_manager: "Office Manager",
  broker: "Managing Broker",
};

/** Broker OS (strict module + operating layer) is on for licensed brokerage context only. */
export const brokerOSOn = (data: AppData, client: ClientContext) =>
  client === "brokerage" && data.licenses.brokerOS;

export function visibleTransactions(
  data: AppData,
  actor: Person,
  client: ClientContext,
): Transaction[] {
  if (client === "personal" || !can(actor, "tx.viewAll"))
    return data.transactions.filter((t) => t.agentId === actor.id);
  return data.transactions;
}
