/**
 * 4b: the simulated AI. Pure, deterministic functions of the seeded data (no model, no network). Every
 * result carries `simulated: true` and the UI says so. What it "reads" from a document is derived from the
 * document's id, name and the deal, so the same demo always tells the same story.
 *
 * Why simulated: the phase 4 plan asks for AI inside the flows (pre-review on upload, read amendments,
 * answer phase questions, draft the CDA with anomaly flags). The POC proves the flow and the metering
 * (D6), not the model.
 */
import { cda } from "./cda";
import { allRules } from "./requirements";
import { capStatus, splitForDeal } from "./cap";
import type {
  AiAmendmentProposal,
  AiAnomaly,
  AiAnswerProposal,
  AiCdaDraft,
  AiFindingItem,
  AiPreReview,
  AppData,
  ConditionKey,
  DocFile,
  Transaction,
} from "./types";

/** Small deterministic hash (FNV-1a) so a document always gets the same simulated reading. */
export function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

const PRE_FINDINGS: Array<Omit<AiFindingItem, "id"> & { reason: AiPreReview["reason"] }> = [
  {
    title: "Seller initials missing",
    detail: "The initials line at the bottom of page 2 is blank.",
    page: 2,
    box: { x: 54, y: 84, w: 34, h: 6 },
    reason: "missing_initials",
  },
  {
    title: "Buyer signature missing",
    detail: "Signature block on the last page is unsigned.",
    page: 3,
    box: { x: 10, y: 70, w: 40, h: 8 },
    reason: "missing_signature",
  },
  {
    title: "Effective date blank",
    detail: "The effective-date field on page 1 is empty.",
    page: 1,
    box: { x: 60, y: 22, w: 30, h: 5 },
    reason: "incomplete",
  },
  {
    title: "Property address differs",
    detail: "Page 1 names a different street number than the file.",
    page: 1,
    box: { x: 12, y: 14, w: 60, h: 5 },
    reason: "wrong_property",
  },
  {
    title: "Wrong form for this deal",
    detail: "This is the residential form; the file is a different deal type.",
    page: 1,
    box: { x: 10, y: 6, w: 70, h: 5 },
    reason: "wrong_form",
  },
];

/** E · pre-review of one document against the rule it fills. About one document in three gets a finding. */
export function simulatePreReview(data: AppData, doc: DocFile, at: string): AiPreReview {
  const rule = allRules(data).find((r) => r.id === doc.ruleId);
  const tx = data.transactions.find((t) => t.id === doc.txId);
  const h = hashOf(doc.id + doc.name);
  // Roughly two documents in seven get a finding (Pendo: most approvals are clean clicks); which one is a second hash.
  const flagged = h % 7 < 2;
  const land = Boolean(tx?.conditions.land);
  let findings: AiFindingItem[] = [];
  let reason: AiPreReview["reason"];
  if (flagged) {
    const pick = (h >>> 3) % 5;
    // The "wrong form" finding is only plausible on a land deal that still carries the residential contract.
    const f = PRE_FINDINGS[pick === 4 && !land ? (h >>> 6) % 4 : pick]!;
    findings = [
      {
        id: `aif-${h.toString(36)}`,
        title: f.title,
        detail: f.detail,
        page: Math.min(f.page, doc.pages),
        box: f.box,
      },
    ];
    reason = f.reason;
  }
  const clear = findings.length === 0;
  return {
    at,
    simulated: true,
    verdict: clear ? "clear" : "reject",
    ...(reason ? { reason } : {}),
    summary: clear
      ? `${rule?.title ?? doc.name}: ${doc.pages} pages, all signature and initial blocks filled, dates within the contract period. Nothing to flag.`
      : `${rule?.title ?? doc.name}: ${findings.length} item to fix before approval (${findings[0]!.title.toLowerCase()}).`,
    findings,
  };
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const longDate = (iso: string) => {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};

/** F · what the AI read from an amendment: a new closing date (always, for the demo) and sometimes a price. */
export function simulateAmendment(tx: Transaction, doc: DocFile, at: string): AiAmendmentProposal {
  const h = hashOf(doc.id);
  const base = tx.closingDate ? new Date(tx.closingDate) : new Date(at);
  base.setUTCDate(base.getUTCDate() + 7 + (h % 10));
  base.setUTCHours(10, 0, 0, 0);
  const closingDate = base.toISOString();
  const priceMoves = h % 3 === 0;
  const price = priceMoves ? Math.round(tx.price * 0.985) : undefined;
  return {
    docId: doc.id,
    at,
    closingDate,
    ...(price ? { price } : {}),
    page: 1,
    sourceLine: price
      ? `"The Closing Date is hereby changed to ${longDate(closingDate)} and the Sales Price is amended to $${price.toLocaleString("en-US")}."`
      : `"The Closing Date is hereby changed to ${longDate(closingDate)}."`,
    state: "proposed",
  };
}

/** G · phase answers read from the documents on the file. Only questions a document can answer are proposed. */
export function simulatePhaseAnswers(data: AppData, tx: Transaction): AiAnswerProposal[] {
  const docs = data.documents.filter((d) => d.txId === tx.id && !d.generated);
  const rules = allRules(data);
  const out: AiAnswerProposal[] = [];
  const contract = docs.find((d) =>
    /contract|purchase|agreement/i.test(rules.find((r) => r.id === d.ruleId)?.docType ?? d.name),
  );
  const listing = docs.find((d) =>
    /listing|mls|disclosure/i.test(rules.find((r) => r.id === d.ruleId)?.docType ?? d.name),
  );
  const push = (key: ConditionKey, value: boolean, doc: DocFile, line: string, page: number) =>
    out.push({
      key,
      value,
      docId: doc.id,
      docName: doc.name,
      sourceLine: line,
      page,
      state: "proposed",
    });
  if (contract) {
    const h = hashOf(contract.id);
    const financed = tx.conditions.financed ?? h % 4 !== 0;
    push(
      "financed",
      financed,
      contract,
      financed
        ? '"Third Party Financing Addendum attached; Buyer to obtain a conventional loan."'
        : '"This is an all-cash transaction; no financing contingency."',
      1,
    );
    push("sellerFinanced", false, contract, '"Seller Financing Addendum: not applicable."', 1);
    if (tx.conditions.closingExtended !== undefined || h % 5 === 0)
      push(
        "hoa",
        h % 2 === 0,
        contract,
        h % 2 === 0
          ? '"Property is subject to mandatory membership in a property owners association."'
          : '"Property is not subject to a property owners association."',
        2,
      );
  }
  if (listing) {
    const h = hashOf(listing.id);
    const land = Boolean(tx.conditions.land);
    push(
      "land",
      land,
      listing,
      land
        ? '"Property type: Lots and Land (unimproved)."'
        : '"Property type: Residential, single family."',
      1,
    );
    push("manufactured", false, listing, '"Dwelling: site-built."', 1);
    push(
      "pre1978",
      h % 3 === 0,
      listing,
      h % 3 === 0 ? '"Year built: 1971."' : '"Year built: 2004."',
      1,
    );
  }
  return out;
}

/** H · a drafted CDA from the funding request, with anomaly flags the admin must look at before posting. */
export function simulateCdaDraft(data: AppData, tx: Transaction, at: string): AiCdaDraft {
  const agent = data.people.find((p) => p.id === tx.agentId);
  const c = cda(tx, agent, data);
  const anomalies: AiAnomaly[] = [];
  const h = hashOf(tx.id);
  const n = Number(tx.id.replace(/\D/g, "")) || h;
  const split = c.lines[0];
  const planPct = agent?.plan?.startsWith("70")
    ? 30
    : agent?.plan?.startsWith("80")
      ? 20
      : agent?.plan?.startsWith("90")
        ? 10
        : 0;
  const expected = Math.round(c.gross * (planPct / 100));
  const sp = splitForDeal(data, tx, agent);
  if (split && !sp && planPct > 0 && Math.abs(split.amount - expected) > 1)
    anomalies.push({
      id: "an-split",
      kind: "split_plan",
      severity: "warn",
      title: "Split differs from the agent's plan",
      detail: `Draft takes ${Math.round(split.amount)}; plan ${agent?.plan} implies ${expected}.`,
    });
  if (sp && sp.cut)
    anomalies.push({
      id: "an-cap",
      kind: "cap_remainder",
      severity: "warn",
      title: "Cap remainder is below the split",
      detail: `Plan share ${Math.round(sp.planned)}; only ${Math.round(sp.remainingBefore)} left on the cap, so the split is cut to ${Math.round(sp.taken)}.`,
    });
  else if (agent?.capPlan && data.settings.capTracking) {
    const st = capStatus(data, agent.id);
    if (st?.hit)
      anomalies.push({
        id: "an-postcap",
        kind: "cap_remainder",
        severity: "warn",
        title: "Agent is past the cap",
        detail: `Split taken at the post-cap ${agent.capPlan.postCapPct}%; check the plan before posting.`,
      });
  }
  const referral = c.lines.find((l) => /referral/i.test(l.label));
  // The mock CDA pays "Referral agent" by label; a real payee must be a named party on the file.
  const namedReferral = tx.parties.some((p) => /referr/i.test(`${p.name} ${p.company ?? ""}`));
  if (referral && !namedReferral)
    anomalies.push({
      id: "an-ref",
      kind: "referral_no_party",
      severity: "block",
      title: "Referral fee with no named referral party on the file",
      detail: `${referral.label} (${Math.round(referral.amount)}) is deducted, but nobody on the file is named as the referring agent or brokerage.`,
    });
  if (n % 4 === 1)
    anomalies.push({
      id: "an-price",
      kind: "price_mismatch",
      severity: "block",
      title: "Price on the request differs from the contract",
      detail: `Funding request shows $${(tx.price - 2500).toLocaleString("en-US")}; the contract on file says $${tx.price.toLocaleString("en-US")}. Gross is drafted from the contract.`,
    });
  if (!tx.parties.some((p) => p.role === "Title"))
    anomalies.push({
      id: "an-title",
      kind: "missing_title",
      severity: "warn",
      title: "No title company on the file",
      detail: "The CDA has nowhere to go.",
    });
  return {
    at,
    simulated: true,
    gross: c.gross,
    lines: c.lines,
    agentNet: c.agent,
    anomalies,
    state: "draft",
  };
}
