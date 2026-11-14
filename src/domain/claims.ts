/**
 * Run 8: every claim on the corporate page (/broker-os), from positioning v2, DRAFT 2 (products/broker-os/
 * positioning-v2-draft.md in the intelligence layer). The draft is not approved: D22 is still the locked positioning,
 * and the page says so.
 *
 * Run 9 (C): ONE status vocabulary, a closed list defined here and tested (tests/domain9c.test.ts). Every claim has
 * exactly one state, or is a measure (a target with no number: not a status), or is a pain line (no status at all; it
 * may open the step that answers it). "stand-in data" is a flag beside "In this prototype" wherever the step runs on
 * made-up figures in place of a real system: the ledger, the cap figures from the mocked accounting, the simulated
 * listing feed. tests/domain8.test.ts and tests/domain9c.test.ts check every pointer, on both variants of the page.
 */
import type { WalkId } from "./walks";

export interface StepRef { id: WalkId; step: string }
/** The closed list of states. Nothing on the page uses any other status word. */
export const STATE_LABEL = {
  today: "Available today (separate product)",
  prototype: "In this prototype",
  planned: "Planned",
} as const;
export type ClaimState = keyof typeof STATE_LABEL;
export const STATES = Object.keys(STATE_LABEL) as ClaimState[];
/** The one flag: shown beside "In this prototype" where the step is simulated. */
export const STAND_IN = "stand-in data";
/** One line each, shown near the top of the page. */
export const LEGEND: Array<{ label: string; means: string }> = [
  { label: STATE_LABEL.today, means: "A Lone Wolf product does this now, on its own. It is not joined to the others." },
  { label: STATE_LABEL.prototype, means: "You can watch it work in this prototype, on a fictional brokerage. It is not a product you can buy." },
  { label: STATE_LABEL.planned, means: "Not built, here or anywhere." },
  { label: STAND_IN, means: "That step uses made-up figures in place of a real system (your ledger, the accounting's cap figures, the listing feed). Nothing is sent anywhere." },
];
/**
 * The declared list of simulated steps ("walk:step"): everything that touches the ledger, the cap figures from the
 * mocked accounting, or the simulated listing feed. A claim whose step is here carries the stand-in flag, and no other
 * claim does (tested).
 */
export const SIMULATED_STEPS: readonly string[] = [
  // the one-deal walk: the cap figures, the payout, the entry, the two corrections, and the trail that repeats them
  "ledger:cap", "ledger:payout", "ledger:entry", "ledger:correct", "ledger:capfix", "ledger:agent", "ledger:close",
  // the Pay walk: every step that shows or acts on a cap figure
  "pay:cap", "pay:first", "pay:second", "pay:broker", "pay:agent",
  // the deadline walk: both steps read the simulated listing feed
  "deadline:flags", "deadline:startflag",
];
export const stepKey = (r: StepRef) => `${r.id}:${r.step}`;
export const isSimulated = (r: StepRef | undefined) => Boolean(r && SIMULATED_STEPS.includes(stepKey(r)));

export interface Claim {
  id: string;
  section: "pain" | "rules" | "pay" | "people" | "why" | "measure" | "affiliate";
  text: string;
  /** Exactly one state, unless the claim is a measure or a pain line. */
  state?: ClaimState;
  /** The walk step that shows it ("In this prototype"), or that answers a pain line. Opens with See it. */
  step?: StepRef;
  /** Derived, never written by hand (build critic X6, run 9): the claim's step is in SIMULATED_STEPS. Shown beside
   *  "In this prototype", and beside a pain line whose See it opens such a step. */
  standIn?: true;
  /** A measure we'd agree with a brokerage in a pilot: a target, no baseline or number yet. Not a status. */
  measure?: true;
}

export const DRAFT_NOTE = "Draft positioning (v2), not approved. Built so it can be judged.";
export const LINE = "Run the brokerage, not the spreadsheets.";
export const SUBLINE = "Agents start the file, staff approve it, and commission pays from it. Entered once, checked before payout, posted to your books.";
/** Shown next to the sub-line itself, not only in the footer (plan critic P3). */
/** PM critic B1 (run 8): the caveat covers the whole sub-line, not two parts of it. Run 9 (C): in the closed vocabulary. */
export const SUBLINE_STATUS = "Where Broker OS is going, not what you can buy today. Today these are separate Lone Wolf products and none are joined. Planned: joining them. This prototype joins them on fictional data; posting to your books uses stand-in data and sends nothing.";
export const WHAT = "Broker OS joins Lone Wolf's own forms, signing, broker review, commission and trust accounting into one deal file with one sign-in, and posts the result to QuickBooks or Lone Wolf Back Office.";
export const AUDIENCE = "For independent, multi-office brokerages with a back-office team: agents do their own paperwork, staff review, approve and pay.";
export const LEAD_MEASURE = "Add agents without adding back-office staff";

export const AFFILIATE = {
  line: "Your brokerage, your system.",
  subline: "Whatever the brand supplies, your files, your rules and your agents' records stay with your brokerage.",
  audience: "For the owner of an independently owned office under a national or regional brand.",
};

const RAW: Array<Omit<Claim, "standIn">> = [
  // The pain (no customer names, no numbers). No status: a pain line may open the step that answers it.
  { id: "pain-typed", section: "pain", text: "Each closing is entered more than once: the file, the commission sheet, the books.", step: { id: "ledger", step: "close" } },
  { id: "pain-chase", section: "pain", text: "Staff chase agents for paperwork, and files start late.", step: { id: "deadline", step: "flags" } },
  { id: "pain-checklist", section: "pain", text: "One checklist for every kind of deal, and exemptions by phone.", step: { id: "rules", step: "land" } },
  { id: "pain-cap", section: "pain", text: "Caps are tracked by hand, and agents keep asking where they stand.", step: { id: "pay", step: "agent" } },
  { id: "pain-onboard", section: "pain", text: "A new agent is set up in several systems, tracked on paper.", step: { id: "people", step: "pipeline" } },
  { id: "pain-notices", section: "pain", text: "Policy changes go out by email, and nobody knows who read them.", step: { id: "leaving", step: "readers" } },
  { id: "pain-logins", section: "pain", text: "Agents sign in to several systems to do one deal." },
  // Pillar 1: Rules
  { id: "rules-set", section: "rules", text: "Set your policies once", state: "prototype", step: { id: "rules", step: "policies" } },
  { id: "rules-land", section: "rules", text: "Checklists that change with the kind of deal", state: "prototype", step: { id: "rules", step: "land" } },
  { id: "rules-details", section: "rules", text: "The details a file must have before it is submitted", state: "prototype", step: { id: "rules", step: "property" } },
  { id: "rules-deadline", section: "rules", text: "A deadline to open the file, flagged to agent and staff", state: "prototype", step: { id: "deadline", step: "flags" } },
  { id: "rules-exempt", section: "rules", text: "Exemptions only where your policy allows", state: "prototype", step: { id: "rules", step: "exempt" } },
  // Build critic X5 (run 9): the prototype reads sample listings; a LIVE feed is not built, here or anywhere.
  { id: "rules-mls", section: "rules", text: "A live listing feed for the deadline", state: "planned" },
  // Pillar 2: Pay
  { id: "pay-cap", section: "pay", text: "Commission and cap applied on the deal as the payout is approved", state: "prototype", step: { id: "pay", step: "second" } },
  { id: "pay-file", section: "pay", text: "The payout approved from the reviewed file's own figures", state: "prototype", step: { id: "ledger", step: "payout" } },
  { id: "pay-told", section: "pay", text: "Agent and broker told the moment an agent caps", state: "prototype", step: { id: "pay", step: "broker" } },
  { id: "pay-books", section: "pay", text: "The entry the payout would post to QuickBooks or Lone Wolf Back Office", state: "prototype", step: { id: "ledger", step: "entry" } },
  { id: "pay-correct", section: "pay", text: "A posted entry is corrected by reversing and replacing it, never by editing it", state: "prototype", step: { id: "ledger", step: "correct" } },
  // Pillar 3: People
  { id: "people-invite", section: "people", text: "One invitation carries role, office and products", state: "prototype", step: { id: "people", step: "invite" } },
  { id: "people-onboard", section: "people", text: "The same onboarding checklist in every office", state: "prototype", step: { id: "people", step: "second" } },
  { id: "people-notice", section: "people", text: "Policy notices agents must confirm", state: "prototype", step: { id: "leaving", step: "notice" } },
  { id: "people-leave", section: "people", text: "Files reassigned and kept when someone leaves", state: "prototype", step: { id: "leaving", step: "leave" } },
  { id: "people-crm", section: "people", text: "Agents keep the CRM they already use", state: "planned" },
  { id: "people-api", section: "people", text: "Agents created, moved and ended from your other systems", state: "planned" },
  // Why Lone Wolf: ownership is true today; one joined file is not, and the page says which is which.
  { id: "why-own", section: "why", text: "The forms, the signature, the broker review, the commission and the trust accounting are Lone Wolf's own products today", state: "today" },
  { id: "why-one", section: "why", text: "Joined, the form the agent fills in is the file staff review and the file commission pays from", state: "planned" },
  // X5: Back Office is Lone Wolf's own ledger; QuickBooks works today only through a connector (third party, per office).
  { id: "why-ledger", section: "why", text: "Your general ledger stays your choice: Lone Wolf Back Office, or QuickBooks through a connector today", state: "today" },
  { id: "why-setup", section: "why", text: "A setup checklist on Home takes a new managing broker to the first invitation", state: "prototype", step: { id: "people", step: "home" } },
  // Franchise-affiliate variant (shown only on /broker-os?for=affiliate). Never about a brand.
  { id: "aff-export", section: "affiliate", text: "Your files, rules and agent records export on request and stay with your brokerage if you leave", state: "planned" },
  { id: "aff-beside", section: "affiliate", text: "Works beside the tools your brand supplies, including the reports it asks you for", state: "planned" },
  { id: "aff-join", section: "affiliate", text: "If you already own Lone Wolf forms and accounting, they join into one file", state: "planned" },
  { id: "aff-notices", section: "affiliate", text: "Policy notices your agents confirm, with a record of who has", state: "prototype", step: { id: "leaving", step: "readers" } },
  // Measures (targets, no number yet). The first is the lead measure. A measure is not a status.
  { id: "m-lead", section: "measure", text: `${LEAD_MEASURE} (agents per operations staff member)`, measure: true },
  { id: "m-typed", section: "measure", text: "Times a closing is entered after the agent's file: none", measure: true },
  { id: "m-first", section: "measure", text: "Files approved the first time they are submitted", measure: true },
  { id: "m-cap", section: "measure", text: "No payout approved with the wrong cap", measure: true },
  { id: "m-setup", section: "measure", text: "Days to set up a new agent", measure: true },
];
export const CLAIMS: Claim[] = RAW.map((c) => (isSimulated(c.step) ? { ...c, standIn: true as const } : c));
/** What a claim is on the page: a state (with the flag), a measure, or a pain line. Exactly one. */
export const claimKind = (c: Claim): "state" | "measure" | "pain" => (c.measure ? "measure" : c.section === "pain" ? "pain" : "state");

/**
 * The status table. Run 9 (C): one row per pillar claim, in pillar order (Rules, Pay, People), then the steps of the
 * chain that are not pillar claims. Two questions per row: is it available today as a separate Lone Wolf product, and
 * where is it in this prototype. "Joined into one file" is no longer a column: nothing is joined, and one sentence
 * above the table says so (statusAbove).
 *
 * `today`: a named separate Lone Wolf product (with what it does and does not do), null = not available today,
 * undefined = this row was not part of the code read, so the page says "Not checked" and never guesses.
 * Source: a read of source code and the capability map on 2026-11-14, NOT yet confirmed by product owners.
 */
export const PROTO_LABEL = {
  prototype: STATE_LABEL.prototype,
  standIn: `${STATE_LABEL.prototype} · ${STAND_IN}`,
  named: "Named only",
  none: "Not in this prototype",
} as const;
export type ProtoKind = keyof typeof PROTO_LABEL;
export const NOT_TODAY = "Not available today";
export const NOT_CHECKED = "Not checked";
export interface StatusRow {
  id: string;
  group: "rules" | "pay" | "people" | "rest";
  /** The pillar claim this row is, word for word (absent on the rest of the chain). */
  claimId?: string;
  step: string;
  today: string | null | undefined;
  proto?: StepRef;
  protoKind: ProtoKind;
}
/** Available today, per pillar claim. A claim missing here was not in the code read. */
const TODAY: Record<string, string | null> = {
  "rules-land": "Workspace",
  "rules-details": "Workspace (required fields by stage)",
  "rules-deadline": null,
  "pay-cap": "Back Office applies fee maximums when it calculates the trade; not at the point a payout is approved",
  "pay-file": "Workspace (payout requested and approved inside the reviewed file); not alongside Back Office commission",
  "pay-books": "Back Office posts to its own ledger; QuickBooks Online from Workspace through a third-party connector, per office",
  "pay-correct": "Back Office (reverse the posted entries, correct, post again); no recorded reason or matching cap correction",
  "people-invite": "Workspace, Back Office (invitation by email)",
  "people-onboard": null,
  "people-notice": "Workspace",
  "people-crm": null,
};
const PILLARS = ["rules", "pay", "people"] as const;
const claimRow = (c: Claim): StatusRow => ({
  id: `st-${c.id}`, group: c.section as StatusRow["group"], claimId: c.id, step: c.text, today: TODAY[c.id],
  ...(c.state === "prototype" && c.step ? { proto: c.step, protoKind: c.standIn ? "standIn" as const : "prototype" as const } : { protoKind: "none" as const }),
});
export const STATUS: StatusRow[] = [
  ...PILLARS.flatMap((p) => CLAIMS.filter((c) => c.section === p).map(claimRow)),
  // The rest of the chain: steps the pillars rest on that are not pillar claims.
  { id: "st-forms", group: "rest", step: "Forms and e-signature", today: "zipForm, Authentisign", proto: { id: "ledger", step: "file" }, protoKind: "named" },
  { id: "st-review", group: "rest", step: "Broker review of each document", today: "Transact (Broker Edition), Workspace", proto: { id: "ledger", step: "review" }, protoKind: "prototype" },
  { id: "st-commission", group: "rest", step: "Commission and trust accounting", today: "Back Office", protoKind: "none" },
  { id: "st-signin", group: "rest", step: "One sign-in", today: "Lone Wolf Account (not yet Workspace)", proto: { id: "people", step: "claim" }, protoKind: "prototype" },
];
export const STATUS_GROUPS: Array<{ id: StatusRow["group"]; heading: string }> = [
  { id: "rules", heading: "Rules" }, { id: "pay", heading: "Pay" }, { id: "people", heading: "People" }, { id: "rest", heading: "The rest of the chain" },
];
/** PM critic B3 (run 8): say how much is new product, not only integration. Counted from the rows. */
export const statusAbove = () => {
  const have = STATUS.filter((r) => typeof r.today === "string").length, fresh = STATUS.filter((r) => r.today === null).length;
  const unchecked = STATUS.length - have - fresh;
  return `For ${have} of these ${STATUS.length} steps a separate Lone Wolf product does all or part of it today. ${fresh} are new.${unchecked ? ` ${unchecked} were not checked.` : ""} None are joined yet. Broker OS is the work of building the new ones and joining all ${STATUS.length}.`;
};
export const STATUS_SOURCE = "Available today was read from source code and the capability map on 2026-11-14. Product owners have not confirmed it.";
export const STATUS_PROTO_NOTE = "In this prototype means fictional data; a step with stand-in data sends nothing anywhere.";
