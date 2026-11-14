/**
 * Run 9 (B): no price has been set for any charged part of this prototype (the AI add-on, the move from an
 * association's member benefit to Broker OS). Every hint that mentions a charge ("metered", "per call", "1 call")
 * carries this one label, so a reader is never left to guess a price. tests/domain9b.test.ts scans for it.
 */
export const PRICING_NOT_SET = "Pricing not set";
/** A plain-text hint with the label, for strings built in the domain (summaries, tooltips). */
export const withPricing = (hint: string) => `${hint} · ${PRICING_NOT_SET}`;
