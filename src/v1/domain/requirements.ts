import { TX_STATE_DEFAULTS } from "./rules.tx";
import type { AppData, DocFile, Exemption, Phase, RuleItem, Transaction } from "./types";

export const PHASES: Phase[] = ["start", "contract", "pre_closing", "post_closing"];
export const PHASE_LABEL: Record<Phase | "termination", string> = {
  start: "Start",
  contract: "Contract",
  pre_closing: "Pre-Closing",
  post_closing: "Post-Closing",
  termination: "Termination",
};
export const phaseIndex = (p: Phase) => PHASES.indexOf(p);

export type ReqStatus =
  | "approved"
  | "on_file"
  | "denied"
  | "exempt"
  | "exemption_requested"
  | "required_now"
  | "required_later"
  | "recommended";

export interface Requirement {
  rule: RuleItem;
  status: ReqStatus;
  docs: DocFile[];
  exemption?: Exemption;
  /** Counts against submission (missing or denied required item due now). */
  blocking: boolean;
}

export const REQ_LABEL: Record<ReqStatus, string> = {
  approved: "Approved",
  on_file: "On file",
  denied: "Denied",
  exempt: "Exempt",
  exemption_requested: "Exemption requested",
  required_now: "Required now",
  required_later: "Required later",
  recommended: "Recommended",
};

/** All rules that could apply: locked state defaults plus brokerage additions. */
export function allRules(data: AppData): RuleItem[] {
  return [...TX_STATE_DEFAULTS, ...data.brokerageRules];
}

/** Rules that apply to this deal: type, side, conditions, and termination items only once it fell through. */
export function applicableRules(tx: Transaction, data: AppData): RuleItem[] {
  const fellThrough = tx.status === "fell_through";
  return allRules(data).filter((r) => {
    if (r.txType !== tx.type || r.side !== tx.side) return false;
    if (r.phase === "termination") return fellThrough;
    if (r.when === "fellThrough") return fellThrough;
    if (r.when && !tx.conditions[r.when]) return false;
    return true;
  });
}

/**
 * Strict module (Broker OS): phase-aware requirement states.
 * Light Transact: same list, but nothing is required and nothing blocks.
 */
export function computeRequirements(
  tx: Transaction,
  data: AppData,
  strict: boolean,
): Requirement[] {
  const docs = data.documents.filter((d) => d.txId === tx.id);
  const dealPhase = phaseIndex(tx.phase);
  return applicableRules(tx, data)
    .map((rule): Requirement => {
      const ruleDocs = docs.filter((d) => d.ruleId === rule.id);
      const latest = ruleDocs.at(-1);
      const exemption = tx.exemptions.find((e) => e.ruleId === rule.id);
      const due = rule.phase === "termination" ? true : phaseIndex(rule.phase) <= dealPhase;
      let status: ReqStatus;
      if (exemption?.state === "granted") status = "exempt";
      else if (latest?.review === "approved") status = "approved";
      else if (latest?.review === "denied") status = "denied";
      else if (latest) status = "on_file";
      else if (exemption?.state === "requested") status = "exemption_requested";
      else if (!strict || rule.level === "recommended") status = "recommended";
      else status = due ? "required_now" : "required_later";
      const blocking =
        strict &&
        rule.level === "required" &&
        due &&
        (status === "required_now" || status === "denied");
      return { rule, status, docs: ruleDocs, ...(exemption ? { exemption } : {}), blocking };
    })
    .sort((a, b) => order(a.rule) - order(b.rule));
}

const order = (r: RuleItem) =>
  (r.phase === "termination" ? 9 : phaseIndex(r.phase)) * 10 + (r.level === "required" ? 0 : 1);

export function requirementSummary(reqs: Requirement[]) {
  return {
    requiredNow: reqs.filter((r) => r.blocking).length,
    requiredLater: reqs.filter((r) => r.status === "required_later").length,
    onFile: reqs.filter((r) => ["on_file", "approved"].includes(r.status)).length,
    toReview: reqs.filter((r) => r.status === "on_file" || r.status === "exemption_requested")
      .length,
    total: reqs.length,
  };
}

/** Workspace: submission opens at Pre-Closing / Post-Closing (or once a deal fell through). */
export function submissionWindowOpen(tx: Transaction) {
  return tx.status === "fell_through" || tx.phase === "pre_closing" || tx.phase === "post_closing";
}

export function canSubmit(tx: Transaction, reqs: Requirement[], data: AppData, strict: boolean) {
  if (tx.locked) return { ok: false, reason: "Submitted and locked for review." };
  if (!strict) return { ok: true, reason: "" };
  if (!submissionWindowOpen(tx)) return { ok: false, reason: "Submission opens at Pre-Closing." };
  const missing = reqs.filter((r) => r.blocking).length;
  if (missing > 0 && data.settings.submitMode === "block")
    return {
      ok: false,
      reason: `${missing} required item${missing === 1 ? "" : "s"} still needed now.`,
    };
  return { ok: true, reason: missing > 0 ? `Submitting without ${missing} required item(s).` : "" };
}
