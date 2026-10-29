/**
 * Prototype-only license flags for the active brokerage client.
 *
 * Broker OS is a separate SKU that includes Transact Broker Edition. When it is
 * licensed, the "Broker OS" nav section appears and Transact's stricter compliance
 * features (phase-gated requirements, block-or-warn, exemptions) light up.
 * Personal (agent-owned) context never shows Broker OS.
 */
export const BROKERAGE_LICENSES = {
  brokerOS: true,
  aiDocumentReview: true,
} as const;

export const hasBrokerOS = (client: "personal" | "brokerage") =>
  client === "brokerage" && BROKERAGE_LICENSES.brokerOS;
