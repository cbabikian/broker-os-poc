import type { AppData, Person, ReviewLane, Side, StageId, Transaction } from "./types";

export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export const shortDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
export const dateTime = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

/** Whole days from the demo's "now" to iso (negative = past). */
export const daysFrom = (now: string, iso?: string) =>
  iso
    ? Math.round(
        (new Date(iso).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000,
      )
    : null;

export const relDay = (now: string, iso?: string) => {
  const d = daysFrom(now, iso);
  if (d === null) return "—";
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  return d > 0 ? `In ${d} days` : `${-d} days ago`;
};

export const personOf = (data: AppData, id?: string): Person | undefined =>
  data.people.find((p) => p.id === id);
export const officeOf = (data: AppData, id?: string) => data.offices.find((o) => o.id === id);

export const SIDE_LABEL: Record<Side, string> = {
  buyer: "Buyer",
  seller: "Seller",
  tenant: "Tenant",
  landlord: "Landlord",
};
export const txKind = (tx: Transaction) =>
  `${tx.type === "sale" ? "Residential sale" : "Residential lease"} · ${SIDE_LABEL[tx.side]} side`;

export const LANE_LABEL: Record<ReviewLane, string> = {
  submission_required: "Submission Required",
  pending_review: "Pending Review",
  needs_correction: "Needs Correction",
  approved: "Approved",
  none: "Not submitted",
};

export const STAGE_LABEL: Record<StageId, string> = {
  approval: "Approval",
  confirmation: "Confirmation",
  funding: "Funding",
  filing: "Filing",
};

export const commission = (tx: Transaction) =>
  tx.type === "lease" ? tx.price * (tx.commissionPct / 100) : tx.price * (tx.commissionPct / 100);
