/**
 * Lab run 4c seed (fictional Summit Realty data only). Runs after enrichPhase4b.
 * Six deals built from the fixture packages in src/fixtures/ai/documents, one DocFile per fixture document (the
 * viewer shows the fixture text), so every AI surface in the app is a replay of the recorded model output:
 *  pkg-clean  Austin · in review · nothing wrong (the control)
 *  pkg-e1     Austin · in review · the first look has five planted defects, two of which conflict about financing
 *  pkg-f1     San Antonio (seller side) · approved, payout requested while the file is stale · two amendments to confirm
 *  pkg-f2     San Antonio · unsubmitted · amendment converts the deal to cash (the financing answer is stale)
 *  pkg-g1     Houston · approved, payout requested · land deal whose typed answers are wrong; referral with no agreement
 *  pkg-h1     Austin · approved, payout requested · the file still holds the pre-amendment price and a title company
 *             the contract does not name; an uploaded commission sheet computes at 80/20 against the 70/30 plan
 * The deal record each package carries (what the brokerage "holds") is copied as-is, stale values included.
 * Run 9 (B): the payout request reads its price, commission and plan from the file, so the request here carries only
 * what the file cannot know (a referral). What used to be "the request's" price / closing date / title company is the
 * file's; the agent-prepared sheet in four packages is an uploaded document (kind `commission_sheet`), not the request.
 * Data version 10.
 */
import { PACKAGES, runF, type Pkg, type PkgDocument } from "../fixtures/ai";
import { computeRequirements } from "./requirements";
import type { AppData, DocFile, Party, StageState, Transaction } from "./types";

const at = (now: string, offset: number, hour = 12) => {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() + offset);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

// Agents on a 70/30 plan, which is what the fixture deal records say ("Gold, 70/30"); Jordan and Farah are on cap plans.
const AGENT: Record<string, string> = { aus: "agent-12", sat: "agent-4", hou: "agent-8" };
const CITY: Record<string, string> = { aus: "Austin", sat: "San Antonio", hou: "Houston" };
const officeOf = (p: Pkg) => (/San Antonio|78261|78253/.test(p.deal.address) ? "sat" : /Needville|Houston|Fort Bend/.test(p.deal.address) ? "hou" : "aus");

const stages = (done: number): StageState[] =>
  (["approval", "confirmation", "funding", "filing"] as const).map((id, i) => ({ id, done: i < done }));

const parties = (p: Pkg): Party[] => {
  const out: Party[] = [];
  for (const x of p.deal.parties) {
    if (x.role === "buyer") out.push({ role: "Buyer", name: x.name });
    else if (x.role === "seller") out.push({ role: "Seller", name: x.name });
    else if ((x.role === "listing_agent" && p.deal.side === "buyer") || (x.role === "selling_agent" && p.deal.side === "seller")) {
      const m = /^(.*?)\s*\((.*)\)$/.exec(x.name);
      out.push({ role: "Co-op Agent", name: m?.[1] ?? x.name, ...(m?.[2] ? { company: m[2] } : {}) });
    }
  }
  const title = p.documents.find((d) => d.kind === "contract")?.pages.flatMap((pg) => pg.lines).find((l) => /(title company|escrow agent):/i.test(l));
  // Run 9 (B): the title company is the file's (the Title party). Where the package's record names one, the file holds
  // that name, stale or not (pkg-h1's differs from the contract); otherwise it is read off the contract as before.
  const titleName = p.deal.fundingRequest?.titleCompany ?? (title ? title.split(/(?:title company|escrow agent):/i)[1]?.split(/[;,(]/)[0]?.trim() : undefined);
  if (titleName) out.push({ role: "Title", name: titleName, company: `GF# 26-4C${p.id.slice(-2).toUpperCase()}` });
  return out;
};

/** Which checklist rule a fixture document fills, by its kind and title (null = loose document, e.g. a referral agreement). */
const RULE_FOR: Array<[RegExp, (d: PkgDocument) => boolean]> = [
  [/^Residential Contract/, (d) => d.kind === "contract"],
  [/Buyer's Representation/, (d) => d.kind === "buyer_rep"],
  [/^Listing Agreement/, (d) => d.kind === "listing_agreement"],
  [/Lead-Based Paint/, (d) => /lead/i.test(d.title)],
  [/Seller's Disclosure/, (d) => d.kind === "disclosure" && !/lead/i.test(d.title)],
  [/Owners' Assoc/, (d) => d.kind === "addendum" && /condo|owners|hoa|association/i.test(d.title)],
  [/Third Party Financing/, (d) => d.kind === "addendum" && /financ/i.test(d.title)],
  [/^Amendment/, (d) => d.kind === "amendment"],
];
const ruleFor = (tx: Transaction, data: AppData, doc: PkgDocument): string | null => {
  const rules = computeRequirements(tx, data, true).map((r) => r.rule);
  for (const [rx, pick] of RULE_FOR) if (pick(doc)) return rules.find((r) => rx.test(r.title))?.id ?? null;
  return null;
};

const docName = (title: string) => `${title.replace(/\(.*?\)/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")}.pdf`;

interface Plan {
  lane: Transaction["lane"];
  locked: boolean;
  stagesDone: number;
  phase: Transaction["phase"];
  funding?: boolean;
  scenario: string;
  submittedDaysAgo?: number;
}
const PLAN: Record<string, Plan> = {
  "pkg-clean": { lane: "pending_review", locked: true, stagesDone: 0, phase: "contract", scenario: "4c · clean package in review (control: the first look finds nothing)", submittedDaysAgo: 1 },
  "pkg-e1": { lane: "pending_review", locked: true, stagesDone: 0, phase: "contract", scenario: "4c · first look: missing initials, uninitialed strike-out, unit mismatch, unsigned disclosure, cash vs financing", submittedDaysAgo: 2 },
  "pkg-f1": { lane: "approved", locked: true, stagesDone: 2, phase: "pre_closing", funding: true, scenario: "4c · two amendments read whole on an approved file; the file is still on the old price", submittedDaysAgo: 12 },
  "pkg-f2": { lane: "none", locked: false, stagesDone: 0, phase: "contract", scenario: "4c · amendment converts the deal to cash; the file's financing answer is stale" },
  "pkg-g1": { lane: "approved", locked: true, stagesDone: 2, phase: "pre_closing", funding: true, scenario: "4c · land deal: the file's answers are wrong (financed, land); referral payee with no agreement on file", submittedDaysAgo: 9 },
  "pkg-h1": { lane: "approved", locked: true, stagesDone: 2, phase: "pre_closing", funding: true, scenario: "4c · file still on the pre-amendment price, a commission sheet at 80/20 against the 70/30 plan, title company differs from the contract", submittedDaysAgo: 10 },
};

export function enrichPhase4c(d: AppData): AppData {
  const now = d.now;
  d.version = 10;
  if (d.transactions.some((t) => t.id === "tx-4c-pkg-clean")) return d;
  for (const pkg of PACKAGES) {
    const plan = PLAN[pkg.id];
    if (!plan) continue;
    const office = officeOf(pkg);
    const agentId = AGENT[office]!;
    const id = `tx-4c-${pkg.id}`;
    const addr = pkg.deal.address.split(",")[0]!.trim() + (/Unit/.test(pkg.deal.address) ? `, ${/Unit [0-9A-Z]+/.exec(pkg.deal.address)?.[0]}` : "");
    const conditions: Transaction["conditions"] = {};
    for (const [k, v] of Object.entries(pkg.deal.conditions ?? {})) if (v !== null && v !== undefined) (conditions as Record<string, boolean>)[k] = v;
    const submitted = plan.submittedDaysAgo !== undefined ? at(now, -plan.submittedDaysAgo, 10) : undefined;
    const fr = pkg.deal.fundingRequest;
    const tx: Transaction = {
      id,
      ref: `${office.toUpperCase()}-26-4C${pkg.id.slice(4).toUpperCase().replace(/[^A-Z0-9]/g, "")}`,
      address: addr,
      city: CITY[office]!,
      type: "sale",
      side: pkg.deal.side === "seller" ? "seller" : "buyer",
      officeId: office,
      agentId,
      phase: plan.phase,
      status: "active",
      price: pkg.deal.price,
      commissionPct: 3,
      listDate: at(now, -45, 9),
      contractDate: at(now, -20, 9),
      ...(pkg.deal.closingDate ? { closingDate: `${pkg.deal.closingDate}T15:00:00.000Z` } : {}),
      conditions,
      parties: parties(pkg),
      lane: plan.lane,
      ...(submitted ? { submittedAt: submitted } : {}),
      locked: plan.locked,
      stages: stages(plan.stagesDone),
      exemptions: [],
      changeRequests: [],
      brokerOSAtStart: true,
      ...(plan.lane === "pending_review" ? { reviewStep: "preliminary" as const, reviewerId: office === "hou" ? "tomas" : "priya" } : {}),
      history: [{ at: at(now, -20, 9), by: agentId, text: "Transaction created" }],
      scenario: plan.scenario,
      aiPackageId: pkg.id,
      checklist: {},
      ...(plan.funding && fr
        ? {
            funding: {
              requestedAt: at(now, -3, 11),
              by: agentId,
              recipe: "standard" as const,
              // Run 9 (B): no price, split, closing date or title company on the request; those are read from the file.
              ...(fr.referral ? { referral: { payee: fr.referral.payee, amount: fr.referral.amount } } : {}),
            },
          }
        : {}),
    };
    if (submitted) tx.history.push({ at: submitted, by: agentId, text: "Submitted for review" });
    if (plan.stagesDone >= 1) tx.history.push({ at: at(now, -(plan.submittedDaysAgo ?? 5) + 2, 15), by: office === "hou" ? "tomas" : "priya", text: "Approved" });
    d.transactions.push(tx);

    // One DocFile per fixture document; amendments land after the rest, latest last. The 4b title-derived
    // `extract` is not set on 4c files: their answers come from the recorded reading (ai4c.ts), not from a hash.
    const amendIds = pkg.deal.amendments ?? [];
    pkg.documents.forEach((doc, i) => {
      const isAmend = amendIds.includes(doc.id);
      const order = isAmend ? amendIds.indexOf(doc.id) : -1;
      const uploadedAt = isAmend ? at(now, -4 + order * 2, 16) : at(now, -19 + i, 10 + (i % 5));
      // Run 9 (B): the agent-prepared commission sheet is an uploaded document like any other, not the payout request.
      const sheet = doc.kind === "commission_sheet";
      const file: DocFile = {
        id: `doc-4c-${doc.id}`,
        txId: id,
        ruleId: sheet ? null : ruleFor(tx, d, doc),
        name: docName(doc.title),
        uploadedBy: agentId,
        uploadedAt,
        pages: doc.pages.length,
        review: plan.lane === "approved" && !isAmend && !sheet ? "approved" : "on_file",
        pkgDocId: doc.id,
      };
      if (file.review === "approved") file.reviewedBy = office === "hou" ? "tomas" : "priya";
      d.documents.push(file);
      tx.history.push({ at: uploadedAt, by: agentId, text: `Uploaded ${file.name}` });
      // Any amendment that moves the closing date asks until someone answers (phase 3 M1); the latest one holds it
      // (critic X17: an amendment the reading shows changes no date raises no check).
      if (isAmend && runF(pkg.id, doc.id)?.terms.some((t) => t.term === "closingDate")) tx.closingCheck = { docId: file.id, at: uploadedAt };
    });
    // The payout request itself, as requestFunding files it: generated from the file, nothing typed on it.
    if (tx.funding)
      d.documents.push({ id: `doc-4c-${pkg.id}-payout-request`, txId: id, ruleId: null, name: "Payout_Request.pdf", uploadedBy: agentId, uploadedAt: tx.funding.requestedAt, pages: 1, review: "approved", generated: "funding_request" });
    tx.history.sort((a, b) => a.at.localeCompare(b.at));
    // Critic X17: an approved file passed its review, so whatever the Texas defaults still demand that the package
    // does not hold was waived at approval (with a record), the way a reviewer would have had to do it.
    if (plan.lane === "approved") {
      const reviewer = office === "hou" ? "tomas" : "priya";
      for (const r of computeRequirements(tx, d, true)) {
        if (r.blocking || (r.rule.level === "required" && r.status !== "approved" && r.status !== "on_file" && r.status !== "exempt"))
          tx.exemptions.push({ ruleId: r.rule.id, state: "granted", reason: "Waived at approval (4c seed: package reviewed as uploaded)", requestedBy: reviewer, decidedBy: reviewer, waiver: { by: reviewer, approvedBy: reviewer, at: at(now, -(plan.submittedDaysAgo ?? 5) + 2, 14) } });
      }
    }
  }
  return d;
}
