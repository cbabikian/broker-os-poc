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
  DocExtract,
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

/**
 * G · what a document "says" (the lines a real extraction would return), fixed when the document lands or by the
 * seed. Derived from the title and a hash of the name, never from the deal's answers (critic R4): the reader
 * can disagree with what the agent typed, which is the point of proposing.
 */
export function extractFor(name: string, title = name): DocExtract | undefined {
  const h = hashOf(name);
  const t = title.toLowerCase();
  const isContract = /contract|purchase|agreement/.test(t) && !/lease|listing/.test(t);
  const isListing = /listing|mls/.test(t);
  if (isContract) {
    const cash = /cash/.test(t) || h % 4 === 0;
    const out: DocExtract = {
      financed: cash
        ? { value: false, line: '"This is an all-cash transaction; no financing contingency."', page: 1 }
        : { value: true, line: '"Third Party Financing Addendum attached; Buyer to obtain a conventional loan."', page: 1 },
    };
    // Most contracts carry the POA paragraph one way or the other; some say nothing (no proposal then).
    if (h % 5 !== 0)
      out.hoa =
        h % 2 === 0
          ? { value: true, line: '"Property is subject to mandatory membership in a property owners association."', page: 2 }
          : { value: false, line: '"Property is not subject to a property owners association."', page: 2 };
    return out;
  }
  if (isListing) {
    const land = /land|lot|unimproved|acre/.test(t);
    const out: DocExtract = {
      land: land
        ? { value: true, line: '"Property type: Lots and Land (unimproved)."', page: 1 }
        : { value: false, line: '"Property type: Residential, single family."', page: 1 },
    };
    if (!land && h % 3 === 0) out.pre1978 = { value: true, line: '"Year built: 1971."', page: 1 };
    if (!land && h % 3 === 1) out.pre1978 = { value: false, line: '"Year built: 2004."', page: 1 };
    if (/manufactured|mobile/.test(t)) out.manufactured = { value: true, line: '"Dwelling: manufactured home, HUD label attached."', page: 1 };
    return out;
  }
  return undefined;
}

/** G · phase answers read from the documents on the file: only what a document's extract says, never a default. */
export function simulatePhaseAnswers(data: AppData, tx: Transaction): AiAnswerProposal[] {
  const docs = data.documents.filter((d) => d.txId === tx.id && !d.generated && d.extract);
  const out: AiAnswerProposal[] = [];
  const financing: ConditionKey[] = ["financed", "sellerFinanced", "shortSale"];
  for (const doc of docs)
    for (const [k, v] of Object.entries(doc.extract!) as Array<[ConditionKey, NonNullable<DocExtract[ConditionKey]>]>) {
      if (tx.type !== "sale" && (financing.includes(k) || k === "manufactured")) continue; // the lease form hides them
      if (out.some((o) => o.key === k)) continue; // first document that speaks wins
      out.push({ key: k, value: v.value, docId: doc.id, docName: doc.name, sourceLine: v.line, page: v.page, state: "proposed" });
    }
  return out;
}

/**
 * H · a drafted CDA from the payout request, with anomaly flags the admin must look at before posting. The
 * figures come from domain/cda.ts (what the funding page shows) plus the request's contributions; the parties
 * come from the file. Each flag is a real comparison against a record (critic R5).
 */
export function simulateCdaDraft(data: AppData, tx: Transaction, at: string): AiCdaDraft {
  const agent = data.people.find((p) => p.id === tx.agentId);
  const c = cda(tx, agent, data);
  const lines = [
    ...c.lines,
    ...(tx.funding?.contributions ?? []).map((x) => ({ label: `Contribution (${x.reason})`, amount: x.amount, to: x.payee })),
  ];
  const agentNet = c.gross - lines.reduce((n, l) => n + l.amount, 0);
  const anomalies: AiAnomaly[] = [];
  // Split vs plan: the plan string on the agent record against the cap plan the module holds for them.
  const planPct = agent?.plan?.startsWith("70") ? 30 : agent?.plan?.startsWith("80") ? 20 : agent?.plan?.startsWith("90") ? 10 : 0;
  if (agent?.capPlan && data.settings.capTracking && agent.capPlan.brokeragePct !== planPct)
    anomalies.push({
      id: "an-split",
      kind: "split_plan",
      severity: "warn",
      title: "Split differs from the agent's plan",
      detail: `The agent record says ${agent.plan} (${planPct}% to the brokerage); the cap plan on file takes ${agent.capPlan.brokeragePct}%.`,
    });
  const sp = splitForDeal(data, tx, agent);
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
  // Run 9 (B): the payout request carries no price of its own (it reads the file), so the price flag compares the
  // FILE's price with what a signed amendment on the file says, until the file holds that price or the
  // reading is dismissed. A price on the request, if some caller put one there, is not read.
  const am = tx.aiAmendment;
  if (am?.price !== undefined && am.state !== "dismissed" && am.price !== tx.price) {
    const amDoc = data.documents.find((x) => x.id === am.docId);
    anomalies.push({
      id: "an-price",
      kind: "price_mismatch",
      severity: "block",
      title: "The file's price differs from the signed amendment",
      detail: `The file says $${tx.price.toLocaleString("en-US")}; ${amDoc ? amDoc.name.replace(/\.pdf$/, "").replace(/_/g, " ") : "the amendment on file"} says $${am.price.toLocaleString("en-US")} and the file was not updated. Gross is drafted from the file.`,
    });
  }
  if (!tx.parties.some((p) => p.role === "Title"))
    anomalies.push({ id: "an-title", kind: "missing_title", severity: "warn", title: "No title company on the file", detail: "The CDA has nowhere to go." });
  return {
    at,
    simulated: true,
    gross: c.gross,
    lines,
    agentNet,
    parties: tx.parties.map((p) => ({ role: p.role, name: p.company ? `${p.name} (${p.company})` : p.name })),
    anomalies,
    state: "draft",
  };
}
