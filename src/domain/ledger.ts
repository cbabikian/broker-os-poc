/**
 * Run 8: the ledger entry a posted payout would create, and corrections after posting. SIMULATED: nothing is sent to
 * QuickBooks or Back Office, and the figures are the mocked CDA's (cda.ts), frozen at posting time (plan critic P1) so a
 * later change to the deal, the plan or the payout target can't rewrite a posted entry.
 *
 * Model: an entry always balances (gross = deductions + agent net). A correction never edits an entry: it reverses
 * the current one (same lines, negated) and posts a replacement.
 *
 * Run 9: three kinds of correction. A fee deduction adds one line. "Wrong plan applied" and "cap position was wrong"
 * change ONLY the brokerage's split line (earlier fee corrections carry forward) and append a correcting adjustment to
 * the cap ledger, effective at the original posting. Later payouts of the same agent are replayed through the cap
 * module and flagged when they would now take a different share; nothing is corrected automatically.
 */
import { capLineCents, dealLines, paidBeforeCents, plansIn, postedLine, postingOrder, proratedCap, takeFor } from "./cap";
import { cda, txFeeCents } from "./cda";
import { seesPayoutLedger } from "./permissions";
import type { AppData, AppliedPlan, CapCorrection, CapEntry, DeductionKind, LedgerCorrection, LedgerLine, LedgerPosting, Person, SplitCorrection, Transaction } from "./types";

export const cents = (n: number) => Math.round(n * 100);
/** Cents as dollars to the cent (build critic X1): the one formatter for ledger amounts, on screen and in history. */
export const centsText = (c: number) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A difference, always with its sign: +$300.00, -$50.00. */
export const signedCents = (c: number) => `${c < 0 ? "-" : "+"}${centsText(Math.abs(c))}`;
export const DEDUCTIONS: Record<DeductionKind, string> = {
  courier: "Courier fee deducted at closing",
  wire: "Wire fee deducted at closing",
  admin: "Administration fee",
  warranty: "Home warranty paid by the agent",
  returned: "Fee returned to the agent",
};
export const TARGET_LABEL = { backoffice: "Lone Wolf Back Office", quickbooks: "QuickBooks" } as const;
/** Run 9: what a correction can be. */
export const CORRECTION_KINDS = { fee: "Fee deduction", split: "Wrong plan applied", cap: "Cap position was wrong" } as const;
export const OWN_PAYOUT = "You can't approve or correct your own payout";
export const NOT_BUILT_COLLECT = "Collecting from or paying the agent: Not built";
export const NOT_BUILT_FEE = "Not built: changing to or from a plan with a different transaction fee";

export type CorrectionInput =
  | { kind: DeductionKind; cents: number; reason: string }
  | { kind: "split"; plan: string; reason: string }
  | { kind: "cap"; capPaidBeforeCents: number; reason: string };

/** What the posting freezes: the lines the Payouts page shows at the moment of posting (cap already applied). */
export function postingSnapshot(data: AppData, tx: Transaction, by: string, at: string): LedgerPosting {
  const agent = data.people.find((p) => p.id === tx.agentId);
  const c = cda(tx, agent, data);
  const lines: LedgerLine[] = c.lines.map((l) => ({ label: l.label, cents: l.cents, to: l.to }));
  return {
    target: tx.funding?.postedTo ?? (data.settings.backOffice ? "backoffice" : "quickbooks"),
    at, by, grossCents: c.grossCents, lines, agentNetCents: c.grossCents - lines.reduce((t, l) => t + l.cents, 0),
  };
}

export interface LedgerEntry {
  id: string;
  txId: string;
  kind: "posting" | "reversal" | "replacement";
  /** A posting or replacement that a later correction reversed. */
  superseded: boolean;
  target: LedgerPosting["target"];
  at: string;
  by: string;
  grossCents: number;
  lines: LedgerLine[];
  agentNetCents: number;
  correction?: LedgerCorrection;
  /** Replacement only (run 9): the agent's net against the entry it replaced, and against the payout first approved. */
  netChangeCents?: number;
  vsApprovedCents?: number;
  /** Replacement of a split or cap correction: the adjustment it appended to the cap ledger, if the deal is on it. */
  capAdjustment?: CapEntry;
}

const plain = (lines: LedgerLine[]): LedgerLine[] => lines.map(({ changed: _c, ...l }) => l);
const negate = (e: LedgerEntry, id: string, c: LedgerCorrection): LedgerEntry => ({
  id, txId: e.txId, kind: "reversal", superseded: false, target: e.target, at: c.at, by: c.by, grossCents: -e.grossCents,
  lines: plain(e.lines).map((l) => ({ ...l, cents: -l.cents })), agentNetCents: -e.agentNetCents, correction: c,
});
/** The brokerage's split line on an entry. */
export const splitIndex = (lines: LedgerLine[]) => lines.findIndex((l) => /^Brokerage split/.test(l.label));
export const splitCents = (e: { lines: LedgerLine[] }) => e.lines[splitIndex(e.lines)]?.cents ?? 0;
export const isFee = (c: { kind: string }): c is { kind: DeductionKind } => Object.hasOwn(DEDUCTIONS, c.kind);

/** Every entry for one deal, oldest first: the posting, then for each correction a reversal and a replacement. */
export function ledgerFor(data: AppData, tx: Transaction): LedgerEntry[] {
  const p = tx.funding?.posting;
  if (!p) return [];
  const out: LedgerEntry[] = [{ id: `${tx.id}:0`, txId: tx.id, kind: "posting", superseded: false, target: p.target, at: p.at, by: p.by, grossCents: p.grossCents, lines: p.lines, agentNetCents: p.agentNetCents }];
  let cur = out[0]!;
  (data.ledgerCorrections ?? []).filter((c) => c.txId === tx.id).forEach((c, i) => {
    cur.superseded = true;
    out.push(negate(cur, `${tx.id}:${i + 1}r`, c));
    const base = plain(cur.lines);
    let lines: LedgerLine[];
    if (c.kind === "split" || c.kind === "cap") {
      // Only the split line changes; every other line, earlier fee corrections included, carries forward.
      const at = splitIndex(base);
      lines = base.map((l, j) => (j === at ? { ...l, label: c.lineLabel, cents: c.shareCents, changed: true } : l));
    } else {
      lines = [...base, { label: DEDUCTIONS[c.kind], cents: c.cents, to: c.cents > 0 ? "Summit Realty (recovered from the agent)" : "Agent", changed: true }];
    }
    const net = cur.grossCents - lines.reduce((t, l) => t + l.cents, 0);
    const adj = (data.capLedger ?? []).find((e) => e.correctionId === c.id);
    const prev = cur;
    cur = {
      id: `${tx.id}:${i + 1}`, txId: tx.id, kind: "replacement", superseded: false, target: prev.target, at: c.at, by: c.by,
      grossCents: prev.grossCents, lines, agentNetCents: net, correction: c,
      netChangeCents: net - prev.agentNetCents, vsApprovedCents: net - p.agentNetCents, ...(adj ? { capAdjustment: adj } : {}),
    };
    out.push(cur);
  });
  return out;
}

/** The entry that stands now (the posting, or the latest replacement). */
export const standing = (data: AppData, tx: Transaction) => ledgerFor(data, tx).filter((e) => e.kind !== "reversal" && !e.superseded).at(-1);
export const balances = (e: LedgerEntry) => e.grossCents === e.lines.reduce((t, l) => t + l.cents, 0) + e.agentNetCents;

/** Fees on an entry that could be given back: every line except the brokerage's split, net of earlier returns. */
export const refundable = (e: LedgerEntry) => Math.max(0, e.lines.filter((l) => !/split/i.test(l.label)).reduce((t, l) => t + l.cents, 0));

/** Why a FEE correction would be refused, or null. Permission is checked in the action (the record's office). */
export function correctionProblem(data: AppData, tx: Transaction | undefined, kind: DeductionKind, c: number, reason: string): string | null {
  if (!tx?.funding?.posting) return "This payout hasn't been posted.";
  if (!Object.hasOwn(DEDUCTIONS, kind)) return "Pick one of the listed deductions.";
  if (!Number.isInteger(c) || c === 0) return "Enter an amount in whole cents, not zero.";
  if ((kind === "returned") !== (c < 0)) return kind === "returned" ? "A returned fee goes back to the agent: enter it as a negative amount." : "A deduction is charged to the agent: enter a positive amount.";
  if (reason.trim().length < 5) return "Say why, so the next person can follow the trail.";
  const now = standing(data, tx);
  if (now && now.agentNetCents - c < 0) return "That would take the agent's net below zero.";
  // Build critic X2: a return gives back fees, never the brokerage's split, and never more than was charged.
  if (now && c < 0 && -c > refundable(now)) return "A returned fee can't be more than the fees charged on this entry.";
  return null;
}

/**
 * The plan a posted deal's share is worked out under: the plan of its latest split or cap correction, else the
 * agent's cap plan as the cap module holds it. Null when the payout was not posted against a cap and has no such
 * correction.
 */
export function appliedPlan(data: AppData, tx: Transaction): AppliedPlan | null {
  const last = (data.ledgerCorrections ?? []).filter((c): c is SplitCorrection | CapCorrection => c.txId === tx.id && (c.kind === "split" || c.kind === "cap")).at(-1);
  if (last) return last.applied;
  const line = postedLine(data, tx.id);
  const agent = data.people.find((p) => p.id === tx.agentId);
  if (!line || !agent?.capPlan) return null;
  return { name: agent.plan ?? agent.capPlan.label, brokeragePct: agent.capPlan.brokeragePct, postCapPct: agent.capPlan.postCapPct, cap: proratedCap(agent.capPlan, line.at) };
}

/** The plan the standing entry was worked out under: its latest split or cap correction's, else the agent's. */
export const postedPlanName = (data: AppData, tx: Transaction) => appliedPlan(data, tx)?.name ?? data.people.find((p) => p.id === tx.agentId)?.plan;
/** The plans a "wrong plan applied" correction can change this deal to, and the ones left out (another transaction fee). */
export function splitPlanChoices(data: AppData, tx: Transaction) {
  const fee = txFeeCents(postedPlanName(data, tx));
  const all = plansIn(data);
  return { offered: all.filter((p) => txFeeCents(p.name) === fee), leftOut: all.filter((p) => txFeeCents(p.name) !== fee) };
}

const splitLabel = (plan: AppliedPlan, cut: boolean, why: string) =>
  `Brokerage split (${plan.name}${plan.cap === null ? "" : `; cap module${cut ? ", cut to the remainder" : ""}`}; corrected: ${why})`;

export type Resolved =
  | { ok: false; error: string }
  | { ok: true; fields: { kind: DeductionKind; cents: number } | Omit<SplitCorrection, "id" | "txId" | "at" | "by" | "reason"> | Omit<CapCorrection, "id" | "txId" | "at" | "by" | "reason">;
      /** The adjustment to append to the cap ledger (split and cap corrections on a deal posted against a cap). */
      cap?: { shareDiffCents: number; positionFixCents: number; plannedCents: number; cut: boolean; remainingAfterCents: number; effectiveAt: string; gross: number; agentId: string } };

/**
 * Works a correction out without writing anything: the fields to store, the cap-ledger adjustment, or why it is
 * refused. The share is never typed: it comes from a plan in the data or from the corrected cap position.
 */
export function resolveCorrection(data: AppData, tx: Transaction | undefined, input: CorrectionInput): Resolved {
  const no = (error: string): Resolved => ({ ok: false, error });
  if (!tx?.funding?.posting) return no("This payout hasn't been posted.");
  if (isFee(input)) {
    const problem = correctionProblem(data, tx, input.kind, input.cents, input.reason);
    return problem ? no(problem) : { ok: true, fields: { kind: input.kind, cents: input.cents } };
  }
  if (input.kind !== "split" && input.kind !== "cap") return no("Pick a fee deduction, the plan that should have applied, or the corrected cap position.");
  if (typeof input.reason !== "string" || input.reason.trim().length < 5) return no("Say why, so the next person can follow the trail.");
  const now = standing(data, tx)!;
  const at = splitIndex(now.lines);
  if (at < 0) return no("This entry has no split line to correct.");
  const from = now.lines[at]!.cents;
  const gross = now.grossCents / 100;
  const line = postedLine(data, tx.id);
  const agent = data.people.find((p) => p.id === tx.agentId);
  const was = paidBeforeCents(data, tx.id);
  const agentCap = line && agent?.capPlan ? proratedCap(agent.capPlan, line.at) : null;
  let applied: AppliedPlan, paidBefore: number, positionFixCents = 0, why: string;
  if (input.kind === "split") {
    const def = plansIn(data).find((p) => p.name === input.plan);
    if (!def) return no("Pick one of the plans in use at this brokerage.");
    // Build critic X2 (run 9): only the split line is replaced, so a plan with another transaction fee would leave
    // the posted plan's fee on the entry.
    if (txFeeCents(def.name) !== txFeeCents(postedPlanName(data, tx))) return no(`${NOT_BUILT_FEE}.`);
    // A capped plan is capped only when the payout was posted against a cap; the cap is prorated by the agent's own join date.
    const cap = def.cap && line && was !== null ? proratedCap({ cap: def.cap.cap, brokeragePct: def.brokeragePct, postCapPct: def.cap.postCapPct, label: def.cap.label, joinedAt: agent?.capPlan?.joinedAt ?? "1970-01-01" }, line.at) : null;
    applied = { name: def.name, brokeragePct: def.brokeragePct, postCapPct: def.cap?.postCapPct ?? 0, cap };
    paidBefore = was ?? 0;
    why = "wrong plan applied";
  } else {
    const plan = appliedPlan(data, tx);
    if (!line || was === null || !plan) return no("This payout wasn't posted against a cap, so there is no cap position to correct.");
    if (plan.cap === null) return no("The plan applied on this deal has no cap, so there is no cap position to correct.");
    if (!Number.isInteger(input.capPaidBeforeCents) || input.capPaidBeforeCents < 0) return no("Enter the cap paid before this deal in whole cents, zero or more.");
    // Build critic X1 (run 9): a position above the cap is accepted. After an earlier correction the year can truly
    // stand past the cap; takeFor floors what is left at zero, and refusing the true figure forced a false one.
    applied = plan;
    paidBefore = input.capPaidBeforeCents;
    positionFixCents = paidBefore - was;
    why = "cap position";
  }
  // The cap bound is the position AS OF this deal's posting (takeFor cuts to what was left then), not the year total.
  const t = takeFor(applied, gross, paidBefore);
  const share = t.takenCents;
  if (share === from) return no(input.kind === "split" ? "That plan takes the same share on this deal: there is nothing to correct." : "That position takes the same share on this deal: there is nothing to correct.");
  const others = now.lines.reduce((n, l, j) => (j === at ? n : n + l.cents), 0);
  if (share < 0 || share > now.grossCents - others) return no("That would take the agent's net below zero.");
  const lineLabel = splitLabel(applied, t.cut, why);
  const fields = input.kind === "split"
    ? { kind: "split" as const, plan: applied.name, applied, paidBeforeCents: was, fromShareCents: from, shareCents: share, lineLabel }
    : { kind: "cap" as const, capPaidBeforeCents: paidBefore, wasPaidBeforeCents: was!, applied, fromShareCents: from, shareCents: share, lineLabel };
  if (!line) return { ok: true, fields };
  const left = agentCap === null ? 0 : Math.max(0, cents(applied.cap ?? agentCap) - paidBefore - share);
  return { ok: true, fields, cap: { shareDiffCents: share - from, positionFixCents, plannedCents: t.plannedCents, cut: t.cut, remainingAfterCents: left, effectiveAt: line.at, gross, agentId: line.agentId } };
}

export interface Knock { wouldCents: number; tookCents: number; text: string }
/**
 * Knock-on of a split or cap correction (run 9), derived from the store as it stands. From the agent's first corrected
 * deal in the cap year, the LATER posted payouts are replayed in posting order as a chain through the cap module:
 * each is worked out against the position the chain reaches, and the chain moves on by what it would take. A deal
 * whose standing split differs is flagged. Nothing is corrected automatically; the flag clears when that deal is.
 */
export function capReplay(data: AppData, agentId: string, year: number): Map<string, Knock> {
  const out = new Map<string, Knock>();
  const order = postingOrder(data, agentId, year);
  const first = order.findIndex((id) => dealLines(data, id).some((e) => e.kind === "adjustment"));
  if (first < 0) return out;
  let pos = 0;
  order.forEach((id, i) => {
    const lines = dealLines(data, id);
    pos += lines.reduce((n, e) => n + cents(e.positionFix ?? 0), 0);
    const onLedger = lines.reduce((n, e) => n + capLineCents(e) - cents(e.positionFix ?? 0), 0);
    const tx = data.transactions.find((t) => t.id === id);
    const now = tx?.funding?.posting ? standing(data, tx) : undefined;
    const plan = tx && now ? appliedPlan(data, tx) : null;
    if (i <= first || !tx || !now || !plan) { pos += onLedger; return; }
    const took = splitCents(now);
    const would = takeFor(plan, now.grossCents / 100, pos).takenCents;
    if (would !== took) out.set(id, { wouldCents: would, tookCents: took, text: `May need a correction: would now take ${centsText(would)}, took ${centsText(took)}` });
    pos += would;
  });
  return out;
}

/** The flag for one deal, or null. Pure: read from the store as it is now. */
export function needsCorrection(data: AppData, tx: Transaction): Knock | null {
  const line = postedLine(data, tx.id);
  if (!line || !tx.funding?.posting) return null;
  return capReplay(data, line.agentId, new Date(line.at).getUTCFullYear()).get(tx.id) ?? null;
}

/** "Difference against the amount already approved" for a replacement entry: the figure used on screen, in the
 *  history line and in the notices. When earlier corrections moved the net too, this correction's own part is named. */
export function differenceText(vsApprovedCents: number, netChangeCents: number) {
  return `Difference against the amount already approved: ${signedCents(vsApprovedCents)}${vsApprovedCents === netChangeCents ? "" : ` (this correction: ${signedCents(netChangeCents)})`}`;
}

/** "Cap ledger: adjustment of -$300.00, effective Oct 28, 2026" (plus the position fix, kept apart). */
export function capAdjustmentText(e: CapEntry) {
  const day = new Date(e.effectiveAt ?? e.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const fix = cents(e.positionFix ?? 0);
  return `Cap ledger: adjustment of ${centsText(cents(e.brokerageShare))}, effective ${day}${fix ? `; cap paid before this deal corrected by ${signedCents(fix)}` : ""}`;
}

/**
 * Run 9 (merge): how an adjustment line reads on the cap ledger page. Null for an ordinary posted line. The effective
 * date is the original approval's (when the line counts); the recorded date is when the correction was written.
 */
export interface CapLineNote { chip: "Adjustment"; dates: string; share: string; reason?: string; positionFix?: string }
export function capLineNote(data: AppData, e: CapEntry): CapLineNote | null {
  if (e.kind !== "adjustment") return null;
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const corr = (data.ledgerCorrections ?? []).find((c) => c.id === e.correctionId);
  const fix = cents(e.positionFix ?? 0);
  return {
    chip: "Adjustment",
    dates: `effective ${day(e.effectiveAt ?? e.at)} · recorded ${day(e.recordedAt ?? e.at)}`,
    share: `brokerage's share ${signedCents(cents(e.brokerageShare))}`,
    ...(corr?.reason ? { reason: corr.reason } : {}),
    ...(corr?.kind === "cap" && fix ? { positionFix: `Cap paid before this deal corrected by ${signedCents(fix)}` } : {}),
  };
}
/** One plain line when an agent's year stands over the cap after a correction. Null when it does not. */
export const overCapText = (over: number) =>
  over > 0 ? `Taken this year is ${centsText(cents(over))} over the cap. A later payout may need a correction.` : null;

export interface PayoutCard {
  /** "entry": read from the standing ledger entry. "preview": the mocked CDA, before the payout is approved. */
  source: "entry" | "preview";
  corrected: boolean;
  grossCents: number;
  lines: LedgerLine[];
  netCents: number;
  /** What the card prints, to the cent. */
  shown: { gross: string; lines: string[]; net: string };
}
/** Run 9: the figures a payout card shows. Once a posting exists they ARE the standing entry's, so the card and the
 *  entry can never show two nets; before that they are the mocked CDA's, in cents. */
export function payoutCard(data: AppData, tx: Transaction): PayoutCard {
  const e = tx.funding?.posting ? standing(data, tx) : undefined;
  const c = e ? null : cda(tx, data.people.find((p) => p.id === tx.agentId), data);
  const grossCents = e ? e.grossCents : c!.grossCents;
  const lines: LedgerLine[] = e ? e.lines : c!.lines.map((l) => ({ label: l.label, cents: l.cents, to: l.to }));
  const netCents = grossCents - lines.reduce((t, l) => t + l.cents, 0);
  return {
    source: e ? "entry" : "preview", corrected: e?.kind === "replacement", grossCents, lines, netCents,
    shown: { gross: centsText(grossCents), lines: lines.map((l) => centsText(l.cents)), net: centsText(netCents) },
  };
}

/** Who reviewed the file and who approved the payout, from the deal's stage history. */
export function reviewedApproved(tx: Transaction): { reviewedBy?: string; approvedBy?: string; same: boolean } {
  const by = (id: string) => { const s = tx.stages.find((x) => x.id === id); return s?.done ? s.by : undefined; };
  const reviewedBy = by("approval"), approvedBy = by("funding");
  return { ...(reviewedBy ? { reviewedBy } : {}), ...(approvedBy ? { approvedBy } : {}), same: Boolean(reviewedBy && reviewedBy === approvedBy) };
}

/** Deals whose ledger this person may see (P12, build critic X4): posted deals they can already see, and for staff
 *  only in the offices whose payouts they can approve, or that they cover as a broker (seesPayoutLedger; run 9, X3).
 *  An agent-role viewer sees only deals they are the paid agent on, never those of an agent they assist. */
export function ledgerDeals(visible: Transaction[], viewer: Person): Transaction[] {
  return visible.filter((t) => t.funding?.posting && (t.agentId === viewer.id || seesPayoutLedger(viewer, t.officeId)));
}
