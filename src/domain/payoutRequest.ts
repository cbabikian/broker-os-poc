/**
 * Run 9 (B): what a payout request shows. The request reads the deal's price and commission from the file and the
 * agent's plan from the agent record; none of the three can be entered on the request. The agent adds only what the
 * file cannot know (money given back at closing, a note). No money is calculated here.
 */
import type { AppData, Transaction } from "./types";

export type FigureSource = "from the file" | "from the agent's plan";
export interface RequestFigure {
  key: "price" | "commission" | "plan";
  label: string;
  value: string;
  source: FigureSource;
}

/** The read-only figures on a payout request, each with where it comes from. */
export function requestFigures(data: AppData, tx: Transaction): RequestFigure[] {
  const agent = data.people.find((p) => p.id === tx.agentId);
  return [
    { key: "price", label: tx.type === "lease" ? "Monthly rent" : "Sale price", value: `$${tx.price.toLocaleString("en-US")}`, source: "from the file" },
    { key: "commission", label: "Commission", value: `${tx.commissionPct}%`, source: "from the file" },
    { key: "plan", label: "Plan", value: agent?.plan ?? "No plan on the agent record", source: "from the agent's plan" },
  ];
}

/** Keys a caller might try to pass with a request. They are never read: the file and the agent record hold them. */
export const NOT_ON_A_REQUEST = ["price", "requestedPrice", "commissionPct", "commissionRate", "split", "requestedSplit", "plan"] as const;
