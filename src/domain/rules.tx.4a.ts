/**
 * 4a (A): modifier rules, extending rules.tx.ts without editing it (that file is generated from the
 * Workspace TX profiles). The Workspace TransactionDocumentRules profile (intelligence layer,
 * reanalysis/2026-11-06-rules-jtbd.md) shows 21% of rules are conditional: a modifier inserts or deletes
 * an item. LAND appears in 2,196 of 2,215 sites, INHO (in-house) in 1,391, financing modifiers in ~1,770.
 *
 * TX_UNLESS: state defaults a modifier removes (a land deal has no dwelling, so no Seller's Disclosure
 * Notice, no improvements affidavit, and the Unimproved Property Contract replaces the Residential one).
 * TX_MODIFIER_RULES: items a modifier inserts. Both are POC mappings of the Texas forms; confirm with Aaron.
 */
import type { ConditionKey, RuleItem } from "./types";

export const TX_UNLESS: Record<string, ConditionKey[]> = {
  "tx-025": ["land"], // Residential Contract (buyer) → Unimproved Property Contract
  "tx-046": ["land"], // Residential Contract (seller)
  "tx-027": ["land"], // Seller's Disclosure Notice, signed (buyer side)
  "tx-048": ["land"], // Seller's Disclosure Notice, signed (seller side)
  "tx-058": ["land"], // Seller's Disclosure Notice (listing)
  "tx-032": ["land"], // T-47 affidavit (improvements)
  "tx-054": ["land"],
};

export const TX_MODIFIER_RULES: RuleItem[] = [
  {
    id: "tx-m01",
    title: "Unimproved Property Contract",
    txType: "sale",
    side: "buyer",
    phase: "contract",
    level: "required",
    docType: "Contract",
    exemptible: false,
    when: "land",
    source: "state",
  },
  {
    id: "tx-m02",
    title: "Unimproved Property Contract",
    txType: "sale",
    side: "seller",
    phase: "contract",
    level: "required",
    docType: "Contract",
    exemptible: false,
    when: "land",
    source: "state",
  },
  {
    id: "tx-m03",
    title: "Addendum for Sale of Manufactured Home / Statement of Ownership",
    txType: "sale",
    side: "buyer",
    phase: "contract",
    level: "required",
    docType: "Addendum",
    exemptible: true,
    when: "manufactured",
    source: "state",
  },
  {
    id: "tx-m04",
    title: "Addendum for Sale of Manufactured Home / Statement of Ownership",
    txType: "sale",
    side: "seller",
    phase: "contract",
    level: "required",
    docType: "Addendum",
    exemptible: true,
    when: "manufactured",
    source: "state",
  },
  {
    id: "tx-m05",
    title: "Intermediary Relationship Notice (signed by both parties)",
    txType: "sale",
    side: "buyer",
    phase: "contract",
    level: "required",
    docType: "Contract",
    exemptible: false,
    when: "inHouse",
    source: "state",
  },
  {
    id: "tx-m06",
    title: "Intermediary Relationship Notice (signed by both parties)",
    txType: "sale",
    side: "seller",
    phase: "contract",
    level: "required",
    docType: "Contract",
    exemptible: false,
    when: "inHouse",
    source: "state",
  },
  {
    id: "tx-m07",
    title: "Lender pre-approval letter",
    txType: "sale",
    side: "buyer",
    phase: "contract",
    level: "optional",
    docType: "Collateral",
    exemptible: false,
    when: "financed",
    source: "state",
  },
];

/** The generated Texas defaults with the modifier deletions applied. */
export const withModifiers = (rules: RuleItem[]): RuleItem[] =>
  rules.map((r) => (TX_UNLESS[r.id] ? { ...r, unless: TX_UNLESS[r.id]! } : r));
