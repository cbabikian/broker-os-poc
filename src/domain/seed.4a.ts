/**
 * Phase 4a seed additions (fictional Summit Realty data only). Runs after enrichPhase3.
 *  A  checklist rules: a land deal with the residential items switched off, an office-mandatory rule for
 *     Houston Heights, an in-house step, a recorded waiver and an agent-added step.
 */
import type { AppData, Transaction } from "./types";

const at = (now: string, offset: number, hour = 12) => {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() + offset);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

export function enrichPhase4a(d: AppData): AppData {
  const now = d.now;

  // ---- A · a land listing: Seller's Disclosure, T-47 and the Residential Contract drop off; the Unimproved
  // Property Contract comes on (VRS: today agents call to request an exemption on every land deal).
  const base = d.transactions.find(
    (t) => !t.scenario && t.type === "sale" && t.side === "seller" && t.status === "active" && t.phase === "contract",
  );
  if (base && !d.transactions.some((t) => t.id === "tx-4a1")) {
    const land: Transaction = {
      ...structuredClone(base),
      id: "tx-4a1",
      ref: `${base.officeId.toUpperCase()}-26-04A1`,
      address: "Lot 14, County Road 2210",
      city: "Dripping Springs",
      price: 185000,
      conditions: { land: true },
      lane: "none",
      locked: false,
      stages: base.stages.map((x) => ({ id: x.id, done: false })),
      exemptions: [],
      changeRequests: [],
      checklist: {},
      history: [{ at: at(now, -6, 9), by: base.agentId, text: "Transaction created (unimproved land)" }],
      scenario: "Land deal: residential items switched off (4a)",
    };
    delete land.submittedAt;
    delete land.reviewStep;
    delete land.closingCheck;
    delete land.linkedTxId;
    d.transactions.push(land);
  }

  // ---- A · office addition, mandatory for Houston Heights (TD help requests: office-template mandatory items
  // must not be removable by agents).
  if (!d.brokerageRules.some((r) => r.id === "br-hou-flood"))
    d.brokerageRules.push({
      id: "br-hou-flood",
      title: "Flood insurance quote on file (Houston Heights)",
      txType: "sale",
      side: "buyer",
      phase: "contract",
      level: "required",
      docType: "Collateral",
      exemptible: true,
      source: "office",
      officeId: "hou",
      mandatory: true,
    });

  // ---- A · a Summit step that only applies to in-house deals, and a waiver on the in-house listing.
  if (!d.brokerChecklist.some((i) => i.id === "ck-inhouse"))
    d.brokerChecklist.push({
      id: "ck-inhouse",
      title: "Confirm both agents signed the intermediary acknowledgement",
      phase: "contract",
      txType: "sale",
      side: "any",
      required: true,
      level: "required",
      when: "inHouse",
      source: "brokerage",
    });
  // The pair is linked by compliance during review (phase 3 scenario); the waiver sits on the listing side.
  const inhouse = d.transactions.find((t) => t.scenario?.startsWith("In-house deal") && t.side === "seller");
  if (inhouse) {
    if (!inhouse.exemptions.some((e) => e.ruleId === "tx-048"))
      inhouse.exemptions.push({
        ruleId: "tx-048",
        state: "granted",
        reason: "Seller's Disclosure already signed on the buyer-side file",
        requestedBy: "priya",
        decidedBy: "priya",
        waiver: { by: "priya", approvedBy: "priya", at: at(now, -1, 15) },
      });
  }

  // ---- A · an agent's own step on one deal (feedback: agents can't add items the broker has no slot for).
  const jordanDeal = d.transactions.find((t) => t.agentId === "jordan" && t.status === "active" && t.phase === "contract");
  if (jordanDeal && !d.brokerChecklist.some((i) => i.id === "ck-own-1"))
    d.brokerChecklist.push({
      id: "ck-own-1",
      title: "Drop the welcome basket at the house the day before closing",
      phase: "pre_closing",
      txType: "any",
      side: "any",
      required: false,
      level: "optional",
      source: "agent",
      txId: jordanDeal.id,
      addedBy: "jordan",
    });

  return d;
}
