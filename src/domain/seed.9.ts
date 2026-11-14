/**
 * Run 9 (A) seed. Fictional data only. Runs after enrichPhase8. Data version 15.
 * Nothing changes on the one-deal walk's deal before the walk runs. Corrections to the split and to the cap position
 * need no seeded data: they are made on a posted payout. What this file adds is the cap correction the demo uses.
 * Any posting a seed adds must come from postingSnapshot (seed.8 does that), never from hand-written figures.
 */
import type { AppData } from "./types";

/**
 * A cap correction for the one-deal walk's deal (WALK_LEDGER in seed.8), to apply after the walk's fee correction.
 * Farah's cap is $2,500 this year and the cap ledger had $1,900 paid before this deal, so $600 was taken. With a
 * $300 closing that was not counted, $2,200 was paid before it: the share falls to $300 and her net rises by $300.
 */
export const WALK_CAP_FIX = {
  kind: "cap" as const,
  capPaidBeforeCents: 190_000 + 30_000,
  reason: "A closing from before she joined Broker OS was not counted toward her cap",
};

export function enrichPhase9(d: AppData): AppData {
  d.version = 15;
  d.ledgerCorrections ??= [];
  return d;
}
