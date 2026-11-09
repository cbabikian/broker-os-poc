/**
 * Intelligence Lab run 4a-exploratory seed (fictional Summit Realty data only). Runs after enrichPhase4a.
 *  H1 review-by-closing: a file closing in two days nobody submitted; a contract-phase file with no closing date;
 *     Houston reviews at funding.
 *  H2 review-load: the seeded pending files are assigned unevenly, so the load panel has something to show.
 *  H4 standing-waivers: one active waiver (Houston's flood quote is waived on unimproved land) and three closed
 *     Austin condo deals where the same survey item was exempted, so a suggestion appears.
 * Data version 8 (critic P16): browsers that hydrated 4a state fall back to this seed.
 */
import { checklistFor, checklistLevel, computeRequirements } from "./requirements";
import type { AppData, Transaction } from "./types";

const at = (now: string, offset: number, hour = 12) => {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() + offset);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

const clone = (base: Transaction, patch: Partial<Transaction> & { id: string }): Transaction => {
  const t: Transaction = {
    ...structuredClone(base),
    lane: "none",
    locked: false,
    stages: base.stages.map((x) => ({ id: x.id, done: false })),
    exemptions: [],
    changeRequests: [],
    checklist: {},
    history: [],
    ...patch,
  };
  delete t.submittedAt;
  delete t.reviewStep;
  delete t.closingCheck;
  delete t.linkedTxId;
  delete t.funding;
  delete t.filedAt;
  delete t.reviewerId;
  delete t.answerCheck;
  return t;
};

export function enrichLab(d: AppData): AppData {
  const now = d.now;
  d.version = 8;
  const has = (id: string) => d.transactions.some((t) => t.id === id);
  const base = d.transactions.find(
    (t) => !t.scenario && t.type === "sale" && t.side === "buyer" && t.status === "active" && t.phase === "contract" && t.officeId === "aus",
  );
  const hou = d.transactions.find((t) => !t.scenario && t.type === "sale" && t.side === "buyer" && t.status === "active" && t.officeId === "hou");

  // ---- H1 · closing in two days, every document on file, never submitted (Gong call 47: "they do their
  // documents but they don't hit review").
  if (base && !has("tx-lab1")) {
    d.transactions.push(
      clone(base, {
        id: "tx-lab1",
        ref: "AUS-26-LAB1",
        address: "2208 Rabb Glen St",
        city: "Austin",
        agentId: "jordan",
        phase: "pre_closing",
        price: 412000,
        conditions: { financed: true },
        contractDate: at(now, -22, 9),
        closingDate: at(now, 2, 9),
        history: [{ at: at(now, -22, 9), by: "jordan", text: "Transaction created" }],
        scenario: "Closing in two days, never submitted for review (lab)",
      }),
    );
    // Everything required now is on file and every step is ticked, so the only thing missing is the submission.
    const tx = d.transactions.find((t) => t.id === "tx-lab1")!;
    computeRequirements(tx, d, true)
      .filter((r) => r.blocking)
      .forEach((r, i) =>
        d.documents.push({
          id: `doc-lab1-${i}`,
          txId: tx.id,
          ruleId: r.rule.id,
          name: `${r.rule.title}.pdf`,
          uploadedBy: "jordan",
          uploadedAt: at(now, -3 + (i % 2), 15),
          pages: 2 + (i % 4),
          review: "on_file",
        }),
      );
    for (const c of checklistFor(tx, d))
      if (c.due && checklistLevel(c.item) === "required" && !c.done) (tx.checklist ??= {})[c.item.id] = { by: "jordan", at: at(now, -2, 16) };
  }
  // ---- H1 · contract phase, no closing date set (VRS: agents do it all but won't set the details until funding
  // flags it). Nothing can be scheduled from it.
  if (base && !has("tx-lab2")) {
    const t = clone(base, {
      id: "tx-lab2",
      ref: "AUS-26-LAB2",
      address: "1505 Westmoor Dr",
      city: "Austin",
      agentId: "agent-3",
      phase: "contract",
      price: 365000,
      conditions: { financed: true },
      contractDate: at(now, -9, 9),
      history: [{ at: at(now, -9, 9), by: "agent-3", text: "Transaction created" }],
      scenario: "Under contract with no closing date on the file (lab)",
    });
    delete t.closingDate;
    d.transactions.push(t);
  }
  // Houston reviews executed documents at funding (Gong call 35's pattern).
  if (!d.settings.reviewPoint) d.settings.reviewPoint = { hou: "funding" };

  // ---- H2 · uneven assignment of the pending files: Priya carries most of Austin and San Antonio, Dana one
  // Austin file (her approve grant), Tomás Houston.
  const pending = d.transactions.filter((t) => t.lane === "pending_review" && t.status === "active" && !t.reviewerId);
  let danaGot = false;
  for (const t of pending) {
    if (t.officeId === "hou") t.reviewerId = "tomas";
    else if (t.officeId === "aus" && !danaGot) {
      t.reviewerId = "dana";
      danaGot = true;
    } else t.reviewerId = "priya";
  }

  // ---- H4 · an active standing waiver: Houston's mandatory flood-quote item is waived on unimproved land.
  if (!d.settings.standingWaivers)
    d.settings.standingWaivers = [
      {
        id: "sw-hou-land",
        ruleId: "br-hou-flood",
        when: "land",
        officeId: "hou",
        reason: "No structure to insure on unimproved land",
        by: "melissa",
        at: at(now, -30, 9),
        expiresAt: at(now, 180).slice(0, 10),
      },
    ];
  // A Houston land purchase to show it on.
  if (hou && !has("tx-lab3")) {
    d.transactions.push(
      clone(hou, {
        id: "tx-lab3",
        ref: "HOU-26-LAB3",
        address: "Tract 7, FM 1960",
        city: "Hockley",
        phase: "contract",
        price: 240000,
        conditions: { land: true },
        contractDate: at(now, -5, 9),
        closingDate: at(now, 24, 9),
        history: [{ at: at(now, -5, 9), by: hou.agentId, text: "Transaction created (unimproved land)" }],
        scenario: "Land purchase: flood quote waived by a standing rule (lab)",
      }),
    );
  }
  // ---- H4 · a Summit survey item exempted three times on Austin condo (HOA) deals by two agents: the pattern a
  // standing waiver would absorb.
  if (!d.brokerageRules.some((r) => r.id === "br-lab-survey"))
    d.brokerageRules.push({
      id: "br-lab-survey",
      title: "Survey or T-47 on file (Summit)",
      txType: "sale",
      side: "buyer",
      phase: "contract",
      level: "required",
      docType: "Collateral",
      exemptible: true,
      source: "brokerage",
    });
  if (base && !has("tx-lab4")) {
    const condos: Array<[string, string, string, string]> = [
      ["tx-lab4", "AUS-26-LAB4", "2210 Lakeway Blvd #314", "jordan"],
      ["tx-lab5", "AUS-26-LAB5", "54 Rainey St #1206", "agent-1"],
      ["tx-lab6", "AUS-26-LAB6", "1600 Barton Springs Rd #4406", "jordan"],
    ];
    condos.forEach(([id, ref, address, agentId], i) => {
      const t = clone(base, {
        id,
        ref,
        address,
        city: "Austin",
        agentId,
        phase: "post_closing",
        status: "closed",
        lane: "approved",
        locked: true,
        price: 280000 + i * 15000,
        conditions: { financed: true, hoa: true },
        contractDate: at(now, -80 + i * 12, 9),
        closingDate: at(now, -50 + i * 12, 9),
        stages: base.stages.map((x) => ({ id: x.id, done: true, by: "priya", at: at(now, -48 + i * 12, 11) })),
        exemptions: [
          {
            ruleId: "br-lab-survey",
            state: "granted",
            reason: "Condominium unit: the HOA holds the survey",
            requestedBy: agentId,
            decidedBy: "priya",
          },
        ],
        history: [{ at: at(now, -80 + i * 12, 9), by: agentId, text: "Transaction created" }],
      });
      t.submittedAt = at(now, -52 + i * 12, 14);
      t.filedAt = at(now, -45 + i * 12, 10);
      d.transactions.push(t);
    });
  }
  return d;
}
