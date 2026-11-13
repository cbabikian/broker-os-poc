/**
 * Run 8: the ledger entry a posted payout would create, and corrections after posting. SIMULATED: nothing is sent to
 * QuickBooks or Back Office, and the figures are the mocked CDA's (cda.ts), frozen at posting time (plan critic P1) so a
 * later change to the deal, the plan or the payout target can't rewrite a posted entry.
 *
 * Model: an entry always balances (gross = deductions + agent net). A correction never edits an entry: it reverses
 * the current one (same lines, negated) and posts a replacement with one more deduction line. Only deductions that
 * move the agent's net are taken (P6); split and cap corrections are not built, so the cap ledger is never touched.
 */
import { cda } from "./cda";
import { coversOffice } from "./permissions";
import type { AppData, DeductionKind, LedgerCorrection, LedgerLine, LedgerPosting, Person, Transaction } from "./types";

export const cents = (n: number) => Math.round(n * 100);
/** Cents as dollars to the cent (build critic X1): the one formatter for ledger amounts, on screen and in history. */
export const centsText = (c: number) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const DEDUCTIONS: Record<DeductionKind, string> = {
  courier: "Courier fee deducted at closing",
  wire: "Wire fee deducted at closing",
  admin: "Administration fee",
  warranty: "Home warranty paid by the agent",
  returned: "Fee returned to the agent",
};
export const TARGET_LABEL = { backoffice: "Lone Wolf Back Office", quickbooks: "QuickBooks" } as const;

/** What the posting freezes: the lines the Payouts page shows at the moment of posting (cap already applied). */
export function postingSnapshot(data: AppData, tx: Transaction, by: string, at: string): LedgerPosting {
  const agent = data.people.find((p) => p.id === tx.agentId);
  const c = cda(tx, agent, data);
  const lines: LedgerLine[] = c.lines.map((l) => ({ label: l.label, cents: cents(l.amount), to: l.to }));
  const grossCents = cents(c.gross);
  return {
    target: tx.funding?.postedTo ?? (data.settings.backOffice ? "backoffice" : "quickbooks"),
    at, by, grossCents, lines, agentNetCents: grossCents - lines.reduce((t, l) => t + l.cents, 0),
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
}

const negate = (e: LedgerEntry, id: string, c: LedgerCorrection): LedgerEntry => ({
  ...e, id, kind: "reversal", superseded: false, at: c.at, by: c.by, grossCents: -e.grossCents,
  lines: e.lines.map((l) => ({ ...l, cents: -l.cents })), agentNetCents: -e.agentNetCents, correction: c,
});

/** Every entry for one deal, oldest first: the posting, then for each correction a reversal and a replacement. */
export function ledgerFor(data: AppData, tx: Transaction): LedgerEntry[] {
  const p = tx.funding?.posting;
  if (!p) return [];
  const out: LedgerEntry[] = [{ id: `${tx.id}:0`, txId: tx.id, kind: "posting", superseded: false, target: p.target, at: p.at, by: p.by, grossCents: p.grossCents, lines: p.lines, agentNetCents: p.agentNetCents }];
  let cur = out[0]!;
  (data.ledgerCorrections ?? []).filter((c) => c.txId === tx.id).forEach((c, i) => {
    cur.superseded = true;
    out.push(negate(cur, `${tx.id}:${i + 1}r`, c));
    cur = {
      id: `${tx.id}:${i + 1}`, txId: tx.id, kind: "replacement", superseded: false, target: cur.target, at: c.at, by: c.by,
      grossCents: cur.grossCents, lines: [...cur.lines, { label: DEDUCTIONS[c.kind], cents: c.cents, to: c.cents > 0 ? "Summit Realty (recovered from the agent)" : "Agent" }],
      agentNetCents: cur.agentNetCents - c.cents, correction: c,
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

/** Why a correction would be refused, or null. Permission is checked in the action (the record's office). */
export function correctionProblem(data: AppData, tx: Transaction | undefined, kind: DeductionKind, c: number, reason: string): string | null {
  if (!tx?.funding?.posting) return "This payout hasn't been posted.";
  if (!Object.hasOwn(DEDUCTIONS, kind)) return "Pick one of the listed deductions. Split and cap corrections are not built.";
  if (!Number.isInteger(c) || c === 0) return "Enter an amount in whole cents, not zero.";
  if ((kind === "returned") !== (c < 0)) return kind === "returned" ? "A returned fee goes back to the agent: enter it as a negative amount." : "A deduction is charged to the agent: enter a positive amount.";
  if (reason.trim().length < 5) return "Say why, so the next person can follow the trail.";
  const now = standing(data, tx);
  if (now && now.agentNetCents - c < 0) return "That would take the agent's net below zero.";
  // Build critic X2: a return gives back fees, never the brokerage's split, and never more than was charged.
  if (now && c < 0 && -c > refundable(now)) return "A returned fee can't be more than the fees charged on this entry.";
  return null;
}

/** Deals whose ledger this person may see (P12, build critic X4): posted deals they can already see, and for staff
 *  only in the offices they cover, the same scope the Payouts list enforces. An agent sees their own. */
export function ledgerDeals(visible: Transaction[], viewer: Person): Transaction[] {
  return visible.filter((t) => t.funding?.posting && (t.agentId === viewer.id || coversOffice(viewer, t.officeId)));
}
