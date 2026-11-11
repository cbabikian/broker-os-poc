/**
 * Phase 7: every claim on the corporate page (/broker-os), from the locked D22 positioning (positioning-workspace.md,
 * PDF line trace). Each claim either points at a guided-walk step that shows it, or is labelled In development on the
 * page. Measures are targets with no number yet. tests/domain7.test.ts checks every pointer.
 */
import type { WalkId } from "./walks";

export interface Claim {
  id: string;
  section: "hero" | "pain" | "pay" | "rules" | "people" | "flow" | "why" | "reporting" | "measure";
  text: string;
  walk?: { id: WalkId; step: number };
  inDevelopment?: true;
  /** A measure we'd agree with a brokerage in a pilot: no baseline or number yet. */
  target?: true;
}

export const LINE = "Run the brokerage, not the spreadsheets.";
export const SUBLINE =
  "Lone Wolf Broker OS keeps the simple submit, approve and pay flow your agents already know, and builds in the work your staff do by hand around it: paying agents right, enforcing your rules, setting people up.";
export const AUDIENCE =
  "For growing, multi-office brokerages where agents do their own paperwork and staff approve and pay them, whichever system you run today.";

export const CLAIMS: Claim[] = [
  // The pain (no customer names, no numbers)
  { id: "pain-cap", section: "pain", text: "Someone pulls cap reports every morning, and an agent still gets overpaid.", walk: { id: "pay", step: 6 } },
  { id: "pain-referral", section: "pain", text: "Referral deals count twice in production.", walk: { id: "pay", step: 9 } },
  { id: "pain-land", section: "pain", text: "A land deal stops at a checklist built for houses.", walk: { id: "rules", step: 3 } },
  { id: "pain-late", section: "pain", text: "Files start late, or without the property.", walk: { id: "rules", step: 6 } },
  { id: "pain-onboard", section: "pain", text: "A new agent touches half a dozen systems, tracked on paper and a spreadsheet.", walk: { id: "people", step: 4 } },
  { id: "pain-changes", section: "pain", text: "Policy changes reach staff through agent complaints.", walk: { id: "people", step: 5 } },
  { id: "pain-reports", section: "pain", text: "Reports have dozens of tabs and three numbers you need.", inDevelopment: true },
  // Pillar 1: Pay
  { id: "pay-cap", section: "pay", text: "Caps tracked as each payout is approved, prorated for mid-year joiners", walk: { id: "pay", step: 5 } },
  { id: "pay-cut", section: "pay", text: "The last split is cut to what's left on the cap", walk: { id: "pay", step: 6 } },
  { id: "pay-told", section: "pay", text: "Agent and broker told the moment an agent caps", walk: { id: "pay", step: 7 } },
  { id: "pay-referral", section: "pay", text: "Referral deals count production once", walk: { id: "pay", step: 10 } },
  { id: "pay-books", section: "pay", text: "Approved payouts posted to QuickBooks or Lone Wolf Back Office", inDevelopment: true },
  // Pillar 2: Rules
  { id: "rules-set", section: "rules", text: "Set your policies once", walk: { id: "rules", step: 1 } },
  { id: "rules-land", section: "rules", text: "Checklists that know a land deal from a house", walk: { id: "rules", step: 3 } },
  { id: "rules-details", section: "rules", text: "Required details before the file moves on", walk: { id: "rules", step: 4 } },
  { id: "rules-deadline", section: "rules", text: "Start-the-file deadlines, flagged to agent and staff", walk: { id: "rules", step: 6 } },
  { id: "rules-exempt", section: "rules", text: "Exemptions only where the rule allows", walk: { id: "rules", step: 9 } },
  { id: "rules-mls", section: "rules", text: "Live MLS feed for the deadline (the demo uses a simulated feed)", inDevelopment: true },
  // Pillar 3: People
  { id: "people-invite", section: "people", text: "One invitation carries role, office and products", walk: { id: "people", step: 1 } },
  { id: "people-onboard", section: "people", text: "Onboarding that runs the same in every office", walk: { id: "people", step: 3 } },
  { id: "people-notice", section: "people", text: "Notices agents must acknowledge", walk: { id: "people", step: 6 } },
  { id: "people-leave", section: "people", text: "Files reassigned and kept when someone leaves", walk: { id: "people", step: 9 } },
  { id: "people-api", section: "people", text: "Agents created, moved and ended from your other systems", inDevelopment: true },
  // Flow
  { id: "flow-1", section: "flow", text: "Agent submits", walk: { id: "pay", step: 2 } },
  { id: "flow-2", section: "flow", text: "Staff approve", walk: { id: "pay", step: 3 } },
  { id: "flow-3", section: "flow", text: "Payout, cap and referrals applied", walk: { id: "pay", step: 6 } },
  // Why move
  { id: "why-day", section: "why", text: "Change the back office, not the agent's day", walk: { id: "pay", step: 4 } },
  { id: "why-books", section: "why", text: "Your accounting stays where it is: the cap is applied on the deal before the payout is recorded", walk: { id: "pay", step: 6 } },
  { id: "why-import", section: "why", text: "Checklists and templates come across from the system you run today", inDevelopment: true },
  { id: "why-setup", section: "why", text: "A setup checklist on Home takes a new managing broker from roster to first invitation", walk: { id: "people", step: 1 } },
  // Reporting
  { id: "reporting", section: "reporting", text: "Production this month against last year, by office, on request", inDevelopment: true },
  // Measures (targets, no number yet)
  { id: "m-ratio", section: "measure", text: "Agents per operations staff member", target: true },
  { id: "m-cap", section: "measure", text: "Cap corrections after payout", target: true },
  { id: "m-start", section: "measure", text: "Files started within the deadline", target: true },
  { id: "m-setup", section: "measure", text: "Days to set up a new agent", target: true },
];
