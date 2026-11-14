/**
 * The CDA figures for a deal. Moved out of routes/funding.tsx in 4b so the AI draft (ai.ts) and the funding
 * page compute the same lines. Back Office is the system of record for splits, caps and fees when it is on;
 * these figures stand in for it (api/trade lw21 CDA).
 */
import { dealLines, dealShareCents, planPct, splitForDeal } from "./cap";
import type { AppData, Person, Transaction } from "./types";

/**
 * Mock of the CDA Back Office would hold for this deal. Back Office is the system of record:
 * splits, caps and fees are computed there and only displayed here (BHHS @5:34 asks for
 * tier/cap automation; that stays Back Office's job). Fee lines follow JLA @29:22, @11:01.
 *
 * Run 9: every figure is worked out in integer cents and the net is the gross minus the sum of the lines, so a card
 * that lists them always foots to the cent. `amount`, `gross` and `agent` are those same cents as dollars.
 */
/** The transaction fee a plan carries (the mock CDA's rule): $395 on a "100%" plan, $150 otherwise. */
export const txFeeCents = (plan?: string) => (plan?.startsWith("100") ? 39500 : 15000);

export function cda(tx: Transaction, agent?: Person, data?: AppData) {
  const grossCents = Math.round((tx.type === "lease" ? tx.price * 0.5 : tx.price * (tx.commissionPct / 100)) * 100);
  const n = Number(tx.id.replace(/\D/g, "").slice(-3)) || 0; // 4c ids carry letters: fall back to 0, never NaN
  // 4a (D, critic Q5): with the cap module on, the split line is the module's figure (cut to the remainder).
  // Phase 7: once the payout is posted, show what the ledger took, not a fresh preview against today's remainder.
  // Run 9: what the ledger took is the sum of the deal's cap lines (the posted line and any adjustments).
  const posted = data ? dealLines(data, tx.id) : [];
  const preview = !posted.length && data ? splitForDeal(data, tx, agent) : null;
  const split = posted.length
    ? { cents: dealShareCents(data!, tx.id), cut: posted.at(-1)!.cutToRemainder }
    : preview ? { cents: Math.round(preview.taken * 100), cut: preview.cut } : null;
  const line = (label: string, cents: number, to: string) => ({ label, amount: cents / 100, cents, to });
  const lines = [
    line(
      split
        ? `Brokerage split (${agent?.plan ?? "—"}; cap module${split.cut ? ", cut to the remainder" : ""})`
        : `Brokerage split (${agent?.plan ?? "—"})`,
      split ? split.cents : Math.round((grossCents * planPct(agent?.plan)) / 100),
      "Summit Realty",
    ),
    line("Transaction fee", txFeeCents(agent?.plan), "Summit Realty"),
    line("E&O fee", 4500, "Summit Realty"),
    ...(n % 2 === 1 ? [line("Recruiter referral (5%)", Math.round((grossCents * 5) / 100), "Referral agent")] : []),
    ...(n % 3 === 0 ? [line("Charity donation", 10000, "Summit Cares")] : []),
  ];
  const agentCents = grossCents - lines.reduce((t, l) => t + l.cents, 0);
  const cap = agent?.plan?.includes("cap") ? { paid: 11250 + (n % 5) * 900, of: 18000 } : null;
  // These figures stand in for Back Office's CDA (api/trade lw21 CDA); Broker OS doesn't compute them.
  return { gross: grossCents / 100, grossCents, lines, agent: agentCents / 100, agentCents, plan: agent?.plan ?? "—", cap };
}
