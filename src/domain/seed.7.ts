/**
 * Phase 7 seed (tell the story). Fictional data only. Runs after enrichPhase6. Data version 13.
 *
 * - D23: cap tracking on by default (the Pay walk doesn't switch it on).
 * - Pay walk: Farah Siddiqui joined on Oct 20, so her $10,000 cap is prorated to $2,500; one closing this year
 *   left $600. Two closings land the same day (tx-w7-a, tx-w7-b): the first takes its full $450 share, the second
 *   is cut from $600 to the $150 left. Documents were reviewed as they landed, so the files go straight through.
 * - Referral counted once: Avery Brooks closed 1500 W 6th St ($500,000); Jordan Ellis referred it and has a referral
 *   deal for the same price and a $3,000 fee. Production counts the sale once, to Avery.
 * - Start the file: a simulated MLS feed with listings and purchases; the clock is the brokerage's (48 h, D23).
 * - Integrations: quick links and three single sign-on tiles the brokerage manages (all fictional, nothing is called).
 */
import type { AppData, Transaction } from "./types";

export const WALK_PAY_A = "tx-w7-a";
export const WALK_PAY_B = "tx-w7-b";
export const REFERRAL_CLOSING = "tx-w7-ref-close";
export const REFERRAL_DEAL = "tx-w7-ref";

const hoursAgo = (now: string, h: number) => new Date(new Date(now).getTime() - h * 3_600_000).toISOString();

export function enrichPhase7(d: AppData): AppData {
  d.version = 13;
  const now = d.now;
  const today = now.slice(0, 10);
  d.settings.capTracking = true;
  d.settings.requiredDetails = ["address"];
  d.settings.startDeadlineHours = 48;
  d.settings.retentionYears = 5;
  d.settings.payoutTarget = d.settings.backOffice ? "backoffice" : "quickbooks";
  d.settings.quickLinks = [
    ["Agent handbook", "all"], ["Commission plans", "all"], ["Training calendar", "all"], ["Brand library", "all"],
    ["Marketing requests", "all"], ["Open house sign-up", "all"], ["E&O insurance", "all"], ["Company email", "all"],
    ["IT help desk", "all"], ["Vendor list", "all"], ["Office phone list", "all"], ["Recruiting referral form", "all"],
    ["Association dues", "all"], ["Compliance calendar", "staff"], ["Payroll portal", "staff"],
  ].map(([label, audience], i) => ({ id: `ql-${i + 1}`, label: label!, url: `https://links.summit-realty.example/${i + 1}`, audience: audience as "all" | "staff" }));
  d.settings.ssoTiles = [
    { id: "sso-crm", label: "CRM", url: "https://crm.summit-realty.example" },
    { id: "sso-mls", label: "MLS", url: "https://mls.summit-realty.example" },
    { id: "sso-lockbox", label: "Lockbox", url: "https://lockbox.summit-realty.example" },
  ];

  // ---- Pay walk: Farah on a prorated cap, $600 left, two closings today.
  const farah = d.people.find((p) => p.id === "farah");
  const ledger = (d.capLedger ??= []);
  if (farah?.capPlan && !ledger.some((e) => e.id === "cap-farah-0")) {
    ledger.push({
      id: "cap-farah-0", agentId: "farah", txId: "closed-2026-farah-0", label: "92 Chimney Rock Dr",
      at: hoursAgo(now, 24 * 5), gross: 19000, plannedShare: 1900, brokerageShare: 1900, cutToRemainder: false,
      remainingAfter: 600, by: "grace",
    });
  }
  const template = d.transactions.find((t) => t.id === "tx-001");
  const clone = (id: string, address: string, price: number) => {
    if (!template || d.transactions.some((t) => t.id === id)) return;
    const tx: Transaction = structuredClone(template);
    Object.assign(tx, {
      id, ref: `SAT-${id.slice(-1).toUpperCase()}7`, address, city: "San Antonio", officeId: "sat", agentId: "farah",
      price, commissionPct: 3, phase: "pre_closing", status: "active", lane: "submission_required", locked: false,
      closingDate: today, contractDate: hoursAgo(now, 24 * 30).slice(0, 10), scenario: "Pay walk: two closings the same day",
      stages: template.stages.map((s) => ({ id: s.id, done: false })), exemptions: [], changeRequests: [],
      history: [{ at: hoursAgo(now, 24 * 30), by: "farah", text: "Transaction started" }],
    });
    delete tx.submittedAt; delete tx.reviewStep; delete tx.reviewerId; delete tx.funding; delete tx.filedAt;
    delete tx.closingCheck; delete tx.aiAmendment; delete tx.aiAnswers; delete tx.linkedTxId;
    d.transactions.push(tx);
    let n = 0;
    for (const doc of d.documents.filter((x) => x.txId === template.id && !x.generated)) {
      d.documents.push({
        ...structuredClone(doc), id: `${id}-doc-${n++}`, txId: id, uploadedBy: "farah",
        uploadedAt: hoursAgo(now, 24 * 3), review: "approved", reviewedBy: "grace", thread: [],
      });
    }
  };
  clone(WALK_PAY_A, "715 Elm Creek Dr", 150_000);
  clone(WALK_PAY_B, "3209 Quail Run", 200_000);

  // ---- Referral counted once: Avery closed it; Jordan referred it.
  const closedYear = `${today.slice(0, 4)}-09-12`;
  const base = (id: string, agentId: string, extra: Partial<Transaction>): Transaction | null =>
    template
      ? {
          ...structuredClone(template), id, ref: id === REFERRAL_DEAL ? "AUS-R1" : "AUS-C1", address: "1500 W 6th St",
          city: "Austin", officeId: "aus", agentId, price: 500_000, commissionPct: 3, phase: "post_closing",
          status: "closed", lane: "approved", locked: true, closingDate: closedYear, contractDate: `${today.slice(0, 4)}-08-10`,
          stages: template.stages.map((s) => ({ id: s.id, done: true, by: "marcus", at: `${closedYear}T15:00:00.000Z` })),
          exemptions: [], changeRequests: [], filedAt: `${closedYear}T16:00:00.000Z`, scenario: "Referral counted once",
          history: [{ at: `${closedYear}T15:00:00.000Z`, by: "marcus", text: "Payout complete" }], ...extra,
        }
      : null;
  if (!d.transactions.some((t) => t.id === REFERRAL_CLOSING)) {
    const c = base(REFERRAL_CLOSING, "agent-3", {});
    const r = base(REFERRAL_DEAL, "jordan", { referralOf: REFERRAL_CLOSING, referralFee: 3000, side: "buyer", parties: [] });
    for (const t of [c, r]) if (t) {
      delete t.reviewStep; delete t.reviewerId; delete t.funding; delete t.closingCheck; delete t.aiAmendment; delete t.aiAnswers;
      d.transactions.push(t);
    }
  }

  // ---- Start the file: the MLS feed (simulated). One listing past the deadline, one purchase past it, one inside it.
  const add = (l: AppData["mlsListings"][number]) => { if (!d.mlsListings.some((x) => x.mlsId === l.mlsId)) d.mlsListings.push(l); };
  for (const l of d.mlsListings) l.kind ??= "listing";
  add({ mlsId: "ML8120512", address: "2604 Pecan Springs Rd", agentId: "agent-12", listedAt: hoursAgo(now, 24 * 9), kind: "purchase", underContractAt: hoursAgo(now, 60) });
  add({ mlsId: "ML8120519", address: "47 Windmill Ridge", agentId: "agent-9", listedAt: hoursAgo(now, 24 * 6), kind: "purchase", underContractAt: hoursAgo(now, 20) });
  add({ mlsId: "ML8120523", address: "18 Hidden Spring Ln", agentId: "jordan", listedAt: hoursAgo(now, 30), kind: "listing" });
  return d;
}

/**
 * Phase 7: a day-one brokerage for the setup checklist (demo start). Offices and role templates stay (the platform
 * supplies them); invitations, brokerage rules, cap plans, the payout target and quick links are cleared, so the
 * managing broker's checklist reads as a new brokerage's.
 */
export function dayOne(d: AppData, brokerId: string): AppData {
  d.setup = { dayOne: true, startedAt: d.now, brokerId };
  d.brokerageRules = [];
  for (const p of d.people) delete p.capPlan;
  delete d.settings.payoutTarget;
  d.settings.quickLinks = [];
  d.settings.ssoTiles = [];
  if (d.lwa) d.lwa.invitations = [];
  return d;
}
