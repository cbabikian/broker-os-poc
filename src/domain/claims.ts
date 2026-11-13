/**
 * Run 8: every claim on the corporate page (/broker-os), from positioning v2, DRAFT 2 (products/broker-os/
 * positioning-v2-draft.md in the intelligence layer). The draft is not approved: D22 is still the locked positioning,
 * and the page says so. Each claim is exactly one of: shown by a guided-walk step (by stable step id), In development
 * (optionally with the step where this prototype simulates it), true today as a separate Lone Wolf product, or a
 * target with no number. tests/domain8.test.ts checks every pointer, on both variants of the page.
 */
import type { WalkId } from "./walks";

export interface StepRef { id: WalkId; step: string }
export interface Claim {
  id: string;
  section: "pain" | "rules" | "pay" | "people" | "why" | "measure" | "affiliate";
  text: string;
  walk?: StepRef;
  inDevelopment?: true;
  /** For an In development claim: the step where the prototype simulates it. Never makes the claim available. */
  simulatedAt?: StepRef;
  /** True today as a separate Lone Wolf product (source: the capability baseline's "offered" rows). Not "connected". */
  today?: true;
  /** A measure we'd agree with a brokerage in a pilot: no baseline or number yet. */
  target?: true;
}

export const DRAFT_NOTE = "Draft positioning (v2), not approved. Built so it can be judged.";
export const LINE = "Run the brokerage, not the spreadsheets.";
export const SUBLINE = "Agents start the file, staff approve it, and commission pays from it. Entered once, checked before payout, posted to your books.";
/** Shown next to the sub-line itself, not only in the footer (plan critic P3). */
/** PM critic B1 (run 8): the caveat covers the whole sub-line, not two parts of it. */
export const SUBLINE_STATUS = "Where Broker OS is going, not what you can buy today. Today these are separate Lone Wolf products and none are joined: joining them is in development. This prototype shows them joined on fictional data and simulates posting to your books.";
export const WHAT = "Broker OS joins Lone Wolf's own forms, signing, broker review, commission and trust accounting into one deal file with one sign-in, and posts the result to QuickBooks or Lone Wolf Back Office.";
export const AUDIENCE = "For independent, multi-office brokerages with a back-office team: agents do their own paperwork, staff review, approve and pay.";
export const LEAD_MEASURE = "Add agents without adding back-office staff";

export const AFFILIATE = {
  line: "Your brokerage, your system.",
  subline: "Whatever the brand supplies, your files, your rules and your agents' records stay with your brokerage.",
  audience: "For the owner of an independently owned office under a national or regional brand.",
};

export const CLAIMS: Claim[] = [
  // The pain (no customer names, no numbers)
  { id: "pain-typed", section: "pain", text: "Each closing is entered more than once: the file, the commission sheet, the books.", walk: { id: "ledger", step: "close" } },
  { id: "pain-chase", section: "pain", text: "Staff chase agents for paperwork, and files start late.", walk: { id: "rules", step: "flags" } },
  { id: "pain-checklist", section: "pain", text: "One checklist for every kind of deal, and exemptions by phone.", walk: { id: "rules", step: "land" } },
  { id: "pain-cap", section: "pain", text: "Caps are tracked by hand, and agents keep asking where they stand.", walk: { id: "pay", step: "agent" } },
  { id: "pain-onboard", section: "pain", text: "A new agent is set up in several systems, tracked on paper.", walk: { id: "people", step: "pipeline" } },
  { id: "pain-notices", section: "pain", text: "Policy changes go out by email, and nobody knows who read them.", walk: { id: "people", step: "readers" } },
  { id: "pain-logins", section: "pain", text: "Agents sign in to several systems to do one deal.", inDevelopment: true },
  // Pillar 1: Rules
  { id: "rules-set", section: "rules", text: "Set your policies once", walk: { id: "rules", step: "policies" } },
  { id: "rules-land", section: "rules", text: "Checklists that change with the kind of deal", walk: { id: "rules", step: "land" } },
  { id: "rules-details", section: "rules", text: "The details a file must have before it is submitted", walk: { id: "rules", step: "property" } },
  { id: "rules-deadline", section: "rules", text: "A deadline to open the file, flagged to agent and staff", walk: { id: "rules", step: "flags" } },
  { id: "rules-exempt", section: "rules", text: "Exemptions only where your policy allows", walk: { id: "rules", step: "exempt" } },
  { id: "rules-mls", section: "rules", text: "A live listing feed for the deadline", inDevelopment: true, simulatedAt: { id: "rules", step: "flags" } },
  // Pillar 2: Pay
  { id: "pay-cap", section: "pay", text: "Commission and cap applied on the deal as the payout is approved", walk: { id: "pay", step: "second" } },
  { id: "pay-file", section: "pay", text: "The payout approved from the reviewed file's own figures", walk: { id: "ledger", step: "payout" } },
  { id: "pay-told", section: "pay", text: "Agent and broker told the moment an agent caps", walk: { id: "pay", step: "broker" } },
  { id: "pay-books", section: "pay", text: "The entry posted to QuickBooks or Lone Wolf Back Office", inDevelopment: true, simulatedAt: { id: "ledger", step: "entry" } },
  { id: "pay-correct", section: "pay", text: "A posted entry is corrected by reversing and replacing it, never by editing it", inDevelopment: true, simulatedAt: { id: "ledger", step: "correct" } },
  // Pillar 3: People
  { id: "people-invite", section: "people", text: "One invitation carries role, office and products", walk: { id: "people", step: "invite" } },
  { id: "people-onboard", section: "people", text: "The same onboarding checklist in every office", walk: { id: "people", step: "checklist" } },
  { id: "people-notice", section: "people", text: "Policy notices agents must confirm", walk: { id: "people", step: "notice" } },
  { id: "people-leave", section: "people", text: "Files reassigned and kept when someone leaves", walk: { id: "people", step: "leave" } },
  { id: "people-crm", section: "people", text: "Agents keep the CRM they already use", inDevelopment: true },
  { id: "people-api", section: "people", text: "Agents created, moved and ended from your other systems", inDevelopment: true },
  // Why Lone Wolf: ownership is true today; one joined file is not, and the page says which is which.
  { id: "why-own", section: "why", text: "The forms, the signature, the broker review, the commission and the trust accounting are Lone Wolf's own products today", today: true },
  { id: "why-one", section: "why", text: "Joined, the form the agent fills in is the file staff review and the file commission pays from", inDevelopment: true, simulatedAt: { id: "ledger", step: "close" } },
  { id: "why-ledger", section: "why", text: "Your general ledger stays your choice: QuickBooks or Lone Wolf Back Office", today: true },
  { id: "why-setup", section: "why", text: "A setup checklist on Home takes a new managing broker to the first invitation", walk: { id: "people", step: "home" } },
  // Franchise-affiliate variant (shown only on /broker-os?for=affiliate). Never about a brand.
  { id: "aff-export", section: "affiliate", text: "Your files, rules and agent records export on request and stay with your brokerage if you leave", inDevelopment: true },
  { id: "aff-beside", section: "affiliate", text: "Works beside the tools your brand supplies, including the reports it asks you for", inDevelopment: true },
  { id: "aff-join", section: "affiliate", text: "If you already own Lone Wolf forms and accounting, they join into one file", inDevelopment: true, simulatedAt: { id: "ledger", step: "entry" } },
  { id: "aff-notices", section: "affiliate", text: "Policy notices your agents confirm, with a record of who has", walk: { id: "people", step: "readers" } },
  // Measures (targets, no number yet). The first is the lead measure.
  { id: "m-lead", section: "measure", text: `${LEAD_MEASURE} (agents per operations staff member)`, target: true },
  { id: "m-typed", section: "measure", text: "Times a closing is entered after the agent's file: none", target: true },
  { id: "m-first", section: "measure", text: "Files approved the first time they are submitted", target: true },
  { id: "m-cap", section: "measure", text: "No payout approved with the wrong cap", target: true },
  { id: "m-setup", section: "measure", text: "Days to set up a new agent", target: true },
];

/**
 * The status table (plan critic P2): three separate questions per step of the chain, so "available today" can never be
 * read as "connected". `today` names the separate Lone Wolf product(s) that do this now, from the capability
 * baseline's "offered" rows as cited in the intelligence layer's battlecards (2026-10-30); null = not available today.
 * `joined` is always In development: nothing is joined into one file yet. `proto` is where this prototype shows or
 * simulates it.
 */
export interface StatusRow {
  id: string;
  step: string;
  today: string | null;
  proto?: StepRef;
  /** How the prototype shows it: built here, simulated, or only named. */
  protoKind: "shown" | "simulated" | "named" | "none";
}
/** PM critic B3 (run 8): say how much is new product, not only integration. Counted from the rows below. */
export const statusAbove = () => {
  const have = STATUS.filter((r) => r.today).length, fresh = STATUS.length - have;
  return `${have} of these ${STATUS.length} steps exist today, as separate Lone Wolf products. ${fresh} are new. None are joined yet. Broker OS is the work of building the new ones and joining all ${STATUS.length}.`;
};
export const STATUS_SOURCE = "Available today: Lone Wolf's capability baseline as of 2026-10-30. Joined: nothing is yet. In this prototype: fictional data; simulated rows send nothing anywhere.";
export const STATUS: StatusRow[] = [
  { id: "st-forms", step: "Forms and e-signature", today: "zipForm, Authentisign", proto: { id: "ledger", step: "file" }, protoKind: "named" },
  { id: "st-review", step: "Broker review of each document", today: "Transact, TransactionDesk, Workspace", proto: { id: "ledger", step: "review" }, protoKind: "shown" },
  { id: "st-checklists", step: "Checklists that change with the kind of deal", today: "Workspace", proto: { id: "rules", step: "land" }, protoKind: "shown" },
  { id: "st-details", step: "Required details and a deadline to open the file", today: null, proto: { id: "rules", step: "property" }, protoKind: "shown" },
  { id: "st-commission", step: "Commission and trust accounting", today: "Back Office", protoKind: "none" },
  { id: "st-cap", step: "Cap applied as the payout is approved", today: null, proto: { id: "pay", step: "second" }, protoKind: "shown" },
  { id: "st-payout", step: "Payout approved in the file that was reviewed", today: null, proto: { id: "ledger", step: "payout" }, protoKind: "shown" },
  { id: "st-post", step: "The entry posted to your ledger", today: "Back Office; QuickBooks through a third-party connector", proto: { id: "ledger", step: "entry" }, protoKind: "simulated" },
  { id: "st-correct", step: "Correction after posting: reverse and replace", today: null, proto: { id: "ledger", step: "correct" }, protoKind: "simulated" },
  { id: "st-signin", step: "One sign-in across all of it", today: "Lone Wolf Account (not yet across every product)", proto: { id: "people", step: "claim" }, protoKind: "shown" },
  { id: "st-notices", step: "Policy notices agents must confirm", today: "Workspace", proto: { id: "people", step: "notice" }, protoKind: "shown" },
  { id: "st-onboarding", step: "Onboarding checklist and invitation", today: null, proto: { id: "people", step: "checklist" }, protoKind: "shown" },
  { id: "st-crm", step: "Agents keep the CRM they already use", today: null, protoKind: "none" },
];
