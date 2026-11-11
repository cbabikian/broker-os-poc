import { TX_STATE_DEFAULTS } from "./rules.tx";
import { TX_MODIFIER_RULES, withModifiers } from "./rules.tx.4a";
import { agentGates, GATE_LABEL } from "./onboarding";
import type {
  RequiredDetail,
  AppData,
  ChecklistItem,
  ConditionKey,
  DocFile,
  Exemption,
  GateId,
  Phase,
  RuleItem,
  RuleLevel,
  StandingWaiver,
  Transaction,
} from "./types";

/**
 * Guided questions (Workspace's "TurboTax-style" intake). Each answer switches conditional
 * rules on, and every conditional requirement shows the answer that triggered it.
 */
export const DEAL_QUESTIONS: Array<{ key: ConditionKey; q: string; because: string }> = [
  { key: "financed", q: "Is the buyer financing the purchase?", because: "Buyer is financing" },
  { key: "pre1978", q: "Was the home built before 1978?", because: "Built before 1978" },
  { key: "hoa", q: "Is the property in an HOA?", because: "Property is in an HOA" },
  {
    key: "floodZone",
    q: "Is the property in a flood zone?",
    because: "Property is in a flood zone",
  },
  { key: "manufactured", q: "Is it a manufactured home?", because: "Manufactured home" },
  // 4a (A): land is its own kind of deal (VRS: agents request exemptions on every land deal today).
  { key: "land", q: "Is it unimproved land (no dwelling)?", because: "Unimproved land" },
  { key: "shortSale", q: "Is this a short sale?", because: "Short sale" },
  { key: "sellerFinanced", q: "Is the seller financing?", because: "Seller financing" },
  {
    key: "waterDistrict",
    q: "Is it in a water or utility district (MUD)?",
    because: "In a utility district",
  },
  {
    key: "coopBroker",
    q: "Is another brokerage on the other side?",
    because: "Co-op brokerage involved",
  },
];
export const CONDITION_BECAUSE: Partial<Record<ConditionKey, string>> = {
  ...Object.fromEntries(DEAL_QUESTIONS.map((x) => [x.key, x.because])),
  closingExtended: "Closing date was amended",
  fellThrough: "Deal fell through",
  inHouse: "In-house deal (both sides at Summit)",
};
/** What switched an item off (4a: `unless` modifiers). */
export const CONDITION_UNLESS: Partial<Record<ConditionKey, string>> = {
  land: "Not on unimproved land",
  manufactured: "Not for a manufactured home",
  inHouse: "Not on an in-house deal",
  financed: "Not when financed",
};

/** 4a (A): conditions on the deal, including the ones the system sets (in-house from the link). */
export const dealConditions = (tx: Transaction): Partial<Record<ConditionKey, boolean>> =>
  tx.linkedTxId ? { ...tx.conditions, inHouse: true } : tx.conditions;

const modifierOff = (cond: Partial<Record<ConditionKey, boolean>>, unless?: ConditionKey[]) =>
  Boolean(unless?.some((k) => cond[k]));

/** Training gates that stop this deal being submitted (Broker OS onboarding → Transact). */
export function gateBlocks(
  tx: Transaction,
  data: AppData,
  at: "submit" | "listing" = "submit",
): Array<{ gate: GateId; via: string; label: string }> {
  const { closed } = agentGates(data, tx.agentId);
  const hits: GateId[] = at === "submit" ? ["submit_transactions"] : [];
  if (tx.conditions.manufactured) hits.push("list_manufactured");
  if (tx.conditions.floodZone) hits.push("flood_disclosure");
  return hits
    .filter((g) => closed.has(g))
    .map((g) => ({ gate: g, via: closed.get(g)!, label: GATE_LABEL[g] }));
}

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

/** All rules that could apply: locked state defaults (with 4a modifier deletions), modifier inserts, brokerage, office and agent additions. */
export function allRules(data: AppData): RuleItem[] {
  return [...withModifiers(TX_STATE_DEFAULTS), ...TX_MODIFIER_RULES, ...data.brokerageRules];
}

/**
 * Rules that apply to this deal: type, side, conditions (`when` inserts, `unless` removes), office scope,
 * agent-added items on this deal only, and termination items only once it fell through.
 */
export function applicableRules(tx: Transaction, data: AppData): RuleItem[] {
  const fellThrough = tx.status === "fell_through";
  const cond = dealConditions(tx);
  return allRules(data).filter((r) => {
    if (r.txType !== tx.type || r.side !== tx.side) return false;
    if (r.officeId && r.officeId !== tx.officeId) return false;
    if (r.txId && r.txId !== tx.id) return false;
    if (r.phase === "termination") return fellThrough;
    if (r.when === "fellThrough") return fellThrough;
    if (r.when && !cond[r.when]) return false;
    if (modifierOff(cond, r.unless)) return false;
    return true;
  });
}

// ---------- Lab 4a-exploratory H4 (hypothesis): standing waivers ----------
export const activeWaivers = (data: AppData) =>
  (data.settings.standingWaivers ?? []).filter((w) => !w.retiredAt && w.expiresAt >= data.now.slice(0, 10));

/** The standing waiver that applies to this rule on this deal, if any (office, condition, not expired). */
export function standingWaiverFor(
  tx: Transaction,
  rule: RuleItem,
  data: AppData,
  cond: Partial<Record<ConditionKey, boolean>> = dealConditions(tx),
): StandingWaiver | undefined {
  return activeWaivers(data).find(
    (w) => w.ruleId === rule.id && (w.officeId === "all" || w.officeId === tx.officeId) && Boolean(cond[w.when]),
  );
}

/** The exemption a standing waiver puts on a deal. Derived until submission snapshots it (critic P2). */
export const derivedExemption = (w: StandingWaiver): Exemption => ({
  ruleId: w.ruleId,
  state: "granted",
  reason: `Standing waiver: ${w.reason}`,
  requestedBy: w.by,
  decidedBy: w.by,
  waiver: { by: w.by, approvedBy: w.by, at: w.at },
  standingId: w.id,
});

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
  const cond = dealConditions(tx);
  return applicableRules(tx, data)
    .map((rule): Requirement => {
      const ruleDocs = docs.filter((d) => d.ruleId === rule.id);
      const latest = ruleDocs.at(-1);
      // H4: a deal-level exemption (request, grant, denial, or a per-deal override of a standing waiver) always
      // wins; otherwise an active standing waiver on a required item is applied without writing to the deal.
      let exemption = tx.exemptions.find((e) => e.ruleId === rule.id);
      // Critic X7: nothing is derived on a submitted file (its snapshot is the record) unless it is back with
      // the agent for corrections.
      if (!exemption && strict && rule.level === "required" && (!tx.submittedAt || tx.lane === "needs_correction")) {
        const w = standingWaiverFor(tx, rule, data, cond);
        if (w) exemption = derivedExemption(w);
      }
      const due = rule.phase === "termination" ? true : phaseIndex(rule.phase) <= dealPhase;
      let status: ReqStatus;
      if (exemption?.state === "granted") status = "exempt";
      else if (latest?.review === "approved") status = "approved";
      else if (latest?.review === "denied") status = "denied";
      else if (latest) status = "on_file";
      else if (exemption?.state === "requested") status = "exemption_requested";
      else if (!strict || rule.level !== "required") status = "recommended";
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

/** Phase 7: required details the brokerage set that are still empty on this file. */
export const DETAIL_LABEL: Record<RequiredDetail, string> = { address: "property address" };
export function missingDetails(data: AppData, tx: Transaction): RequiredDetail[] {
  return (data.settings.requiredDetails ?? []).filter((k) => k === "address" && !tx.address.trim());
}

export function canSubmit(tx: Transaction, reqs: Requirement[], data: AppData, strict: boolean) {
  if (tx.locked) return { ok: false, reason: "Submitted and locked for review." };
  if (!strict) return { ok: true, reason: "" };
  // Phase 7: required details (VRS p87: the property) block before anything else, so the agent sees what to set.
  const details = missingDetails(data, tx);
  if (details.length) return { ok: false, reason: `Set the ${details.map((x) => DETAIL_LABEL[x]).join(", ")} first.` };
  if (!submissionWindowOpen(tx)) return { ok: false, reason: "Submission opens at Pre-Closing." };
  if (tx.answerCheck)
    return { ok: false, reason: "Compliance is checking a changed answer on this file." };
  const gate = gateBlocks(tx, data)[0];
  if (gate)
    return {
      ok: false,
      reason: `Training required first: ${gate.via}. Complete it in Onboarding.`,
    };
  // Phase 3 (M12): an expired licence locks submission until staff record the renewal.
  if (licenseExpired(data, tx.agentId))
    return { ok: false, reason: "Licence expired. Upload the renewal to your profile first." };
  // Phase 3 (M6): required broker checklist items due by this phase count like documents.
  const todo = checklistFor(tx, data).filter((c) => c.due && checklistLevel(c.item) === "required" && !c.done).length;
  const missing = reqs.filter((r) => r.blocking).length + todo;
  if (missing > 0 && data.settings.submitMode === "block")
    return {
      ok: false,
      reason: `${missing} required item${missing === 1 ? "" : "s"} still needed now${todo ? ` (${todo} on the Checklist tab)` : ""}.`,
    };
  return { ok: true, reason: missing > 0 ? `Submitting without ${missing} required item(s).` : "" };
}

export const licenseExpired = (data: AppData, personId: string) => {
  const exp = data.people.find((p) => p.id === personId)?.licenseExpires;
  return Boolean(exp && exp < data.now);
};

/** 4a (A): state or brokerage items a modifier switched off for this deal, so the agent sees why they are missing. */
export function switchedOffRules(tx: Transaction, data: AppData): Array<{ rule: RuleItem; by: ConditionKey }> {
  const cond = dealConditions(tx);
  const out: Array<{ rule: RuleItem; by: ConditionKey }> = [];
  for (const r of allRules(data)) {
    if (r.txType !== tx.type || r.side !== tx.side || r.txId) continue;
    const by = r.unless?.find((k) => cond[k]);
    if (by) out.push({ rule: r, by });
  }
  return out;
}

export const LEVEL_LABEL: Record<RuleLevel, string> = { required: "Required", recommended: "Suggested", optional: "Optional" };

/** Effective level of a checklist step (4a: Required / Suggested / Optional). */
export const checklistLevel = (i: ChecklistItem): RuleLevel =>
  i.level ?? (i.required ? "required" : "recommended");

/** Broker checklist items that apply to this deal (type, side, office, conditions, the agent's own), with whether they are due yet and done. */
export function checklistFor(tx: Transaction, data: AppData) {
  const cond = dealConditions(tx);
  return (data.brokerChecklist ?? [])
    .filter(
      (i) =>
        (i.txType === "any" || i.txType === tx.type) &&
        (i.side === "any" || i.side === tx.side) &&
        (!i.officeId || i.officeId === tx.officeId) &&
        (!i.txId || i.txId === tx.id) &&
        (!i.when || cond[i.when]) &&
        !modifierOff(cond, i.unless),
    )
    .map((item) => ({
      item,
      due: phaseIndex(item.phase) <= phaseIndex(tx.phase),
      done: tx.checklist?.[item.id],
    }));
}
