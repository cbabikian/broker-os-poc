/**
 * The CDA figures for a deal. Moved out of routes/funding.tsx in 4b so the AI draft (ai.ts) and the funding
 * page compute the same lines. Back Office is the system of record for splits, caps and fees when it is on;
 * these figures stand in for it (api/trade lw21 CDA).
 */
import { splitForDeal } from "./cap";
import type { AppData, Person, Transaction } from "./types";

/**
 * Mock of the CDA Back Office would hold for this deal. Back Office is the system of record:
 * splits, caps and fees are computed there and only displayed here (BHHS @5:34 asks for
 * tier/cap automation; that stays Back Office's job). Fee lines follow JLA @29:22, @11:01.
 */
export function cda(tx: Transaction, agent?: Person, data?: AppData) {
  const gross = tx.type === "lease" ? tx.price * 0.5 : tx.price * (tx.commissionPct / 100);
  const brokerPct = agent?.plan?.startsWith("70")
    ? 0.3
    : agent?.plan?.startsWith("80")
      ? 0.2
      : agent?.plan?.startsWith("90")
        ? 0.1
        : 0;
  const n = Number(tx.id.replace(/\D/g, "").slice(-3)) || 0; // 4c ids carry letters: fall back to 0, never NaN
  // 4a (D, critic Q5): with the cap module on, the split line is the module's figure (cut to the remainder).
  // Phase 7: once the payout is posted, show what the ledger took, not a fresh preview against today's remainder.
  const posted = data?.capLedger?.find((e) => e.txId === tx.id);
  const split = posted
    ? { taken: posted.brokerageShare, cut: posted.cutToRemainder }
    : data ? splitForDeal(data, tx, agent) : null;
  const lines: Array<{ label: string; amount: number; to: string }> = [
    {
      label: split
        ? `Brokerage split (${agent?.plan ?? "—"}; cap module${split.cut ? ", cut to the remainder" : ""})`
        : `Brokerage split (${agent?.plan ?? "—"})`,
      amount: split ? split.taken : gross * brokerPct,
      to: "Summit Realty",
    },
    {
      label: "Transaction fee",
      amount: agent?.plan?.startsWith("100") ? 395 : 150,
      to: "Summit Realty",
    },
    { label: "E&O fee", amount: 45, to: "Summit Realty" },
    ...(n % 2 === 1
      ? [{ label: "Recruiter referral (5%)", amount: gross * 0.05, to: "Referral agent" }]
      : []),
    ...(n % 3 === 0 ? [{ label: "Charity donation", amount: 100, to: "Summit Cares" }] : []),
  ];
  const deductions = lines.reduce((t, l) => t + l.amount, 0);
  const cap = agent?.plan?.includes("cap") ? { paid: 11250 + (n % 5) * 900, of: 18000 } : null;
  // These figures stand in for Back Office's CDA (api/trade lw21 CDA); Broker OS doesn't compute them.
  return { gross, lines, agent: gross - deductions, plan: agent?.plan ?? "—", cap };
}
