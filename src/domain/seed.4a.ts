/**
 * Phase 4a seed additions (fictional Summit Realty data only). Runs after enrichPhase3.
 *  A  checklist rules: a land deal with the residential items switched off, an office-mandatory rule for
 *     Houston Galleria, an in-house step, a recorded waiver and an agent-added step.
 *  C  reviewer roles: per-office grants (Dana approves in Austin pre-review; Grace receives review notices
 *     in San Antonio) and a history of rejection tasks so time-to-resolution means something.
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
      title: "Flood insurance quote on file (Houston Galleria)",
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

  // ---- C · per-office review rights (TD help requests: a non-super-user could approve; brokers couldn't review).
  d.settings.rejectionDueDays ??= 2;
  if (!d.settings.reviewRights)
    d.settings.reviewRights = [
      { personId: "dana", officeId: "aus", rights: ["approve", "notices"], by: "melissa", at: at(now, -10, 9) },
      { personId: "grace", officeId: "sat", rights: ["notices", "waive"], by: "melissa", at: at(now, -10, 9) },
    ];

  // ---- C · rejection history: resolved tasks with their resolution times, one overdue, one escalated.
  const rejected = d.documents.filter((x) => x.review === "denied");
  const existing = new Set(d.tasks.filter((t) => t.source === "review").map((t) => t.txId));
  for (const t of d.tasks)
    if (t.source === "review" && !t.docId) {
      const doc = rejected.find((x) => x.txId === t.txId && x.ruleId === t.ruleId);
      if (doc) t.docId = doc.id;
      const tx = d.transactions.find((x) => x.id === t.txId);
      if (tx) {
        const om = d.people.find((p) => p.role === "office_manager" && p.officeId === tx.officeId);
        if (om) {
          t.escalateTo = om.id;
          t.escalateAt = at(now, 2, 15);
        }
      }
    }
  const hist: Array<[number, number | null, string]> = [
    [-14, 9, "Correct Seller's Disclosure Notice (Signed by all parties)"],
    [-12, 30, "Correct Third Party Financing Addendum"],
    [-9, 52, "Correct Residential Contract"],
    [-7, 6, "Correct Information about Brokerage Services"],
    [-5, null, "Correct Site Survey"],
  ];
  const agents = d.people.filter((p) => p.role === "agent" && !p.inactive && p.officeId === "aus");
  hist.forEach(([daysAgo, hours, title], i) => {
    const agent = agents[i % agents.length]!;
    const tx = d.transactions.find((x) => x.agentId === agent.id && !existing.has(x.id)) ?? d.transactions.find((x) => x.agentId === agent.id);
    if (!tx) return;
    const created = at(now, daysAgo, 10);
    const id = `task-rej-4a-${i}`;
    if (d.tasks.some((t) => t.id === id)) return;
    d.tasks.push({
      id,
      title,
      detail: "Rejected in review; see the document thread.",
      source: "review",
      assigneeId: agent.id,
      fromId: "priya",
      txId: tx.id,
      docId: `seed-rej-${i}`,
      due: at(now, daysAgo + 2, 10),
      escalateTo: "marcus",
      escalateAt: at(now, daysAgo + 3, 10),
      done: hours !== null,
      createdAt: created,
      ...(hours !== null ? { resolvedAt: new Date(new Date(created).getTime() + hours * 36e5).toISOString() } : {}),
    });
  });

  return d;
}
