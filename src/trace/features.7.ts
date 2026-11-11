/**
 * Phase 7 trace (lab run `7`, 2026-11-11): tell the story on D22. Same process as run 6: cards.7.ts committed before
 * any evidence was opened (d75319e), with one disclosed exception: the session that wrote the 7-brief had read the
 * VRS product chat, the reanalysis and the competitor scans first, so the brief's page references shaped four cards
 * (`inspired` VRS). Every source opened through read_log.py (session lab-7); excerpts stay in the intelligence layer
 * (learning/relevance/runs/lab-7/excerpts.json, git-ignored); every citation judged by the two-pass judge (fresh
 * subagents, four rounds for the fixed paraphrases). Statuses come from relevance.ts.
 *
 * Lone Wolf turns in the VRS chat (the product manager's counts of SSO tiles and links) are claims, not evidence, and
 * are not cited. The positioning line itself is Dan's decision (D22), cited as the decision, not as evidence.
 */
import { CARDS_7 } from "./cards.7";
import { CITATIONS_LAB_7 } from "./citations.lab-7.gen";
import { RETRIEVAL_LAB_7 } from "./retrieval.lab-7.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & { status?: never };
const common = { phase: 7 as const, traceRun: "lab-7" as const, area: "Broker OS" as const, sinceV1: "New in phase 7.", sinceP3: "New in phase 7." };
const DEMO = "Demo mechanics: fictional Summit data; the walk runs the app's own permission-checked actions.";

const META: Meta[] = [
  { ...common, id: "corporate-page", title: "Corporate page: Run the brokerage, not the spreadsheets", route: "/broker-os", capabilities: [], decisions: ["D22", "D23"],
    why: "The locked D22 positioning as a page: the line, who it is for, the pain, three pillars with See it buttons into their walks, the flow agents know, the lead measure and Why move. Every claim either opens the walk step that shows it or says In development (src/domain/claims.ts, tested).",
    build: [{ need: "A marketing page", cls: "build", evidence: "Mock page in the prototype; marketing owns the real one." }],
    validate: "Show the page to a second brokerage of this shape and ask them to say back who it is for and what it does." },
  { ...common, id: "guided-walks", title: "Guided walks with a coach bar", route: "/scenarios (Guided walks) and every See it on /broker-os", capabilities: [], decisions: [],
    designChoice: "no customer asked for guided walks; they answer the training and adoption evidence (feedback: users can't find how; training not retained) and the run 6 demo feedback",
    simulated: DEMO,
    why: "Press play: a bar shows step n of m and what to notice; each step opens its page as its persona; the viewer can do the step or press Next and the walk does it with the same action. Back restores a snapshot of the previous step, Reset the seed; a step that can't run says so and offers Restore.",
    build: [{ need: "In-product guided tours", cls: "build", evidence: "None in the product today." }],
    validate: "Watch two new office staff run the Rules walk unaided and count where they stop." },
  { ...common, id: "walk-pay", title: "Pay walk: an agent caps mid-deal", route: "/scenarios → Pay", capabilities: ["bo.commission_calc", "bo.disbursement_funding"], decisions: ["D11", "D23"], simulated: DEMO,
    why: "Farah's cap is prorated to $2,500; two closings the same day; review, approval and confirmation; the first payout takes its full share, the second is cut from $600 to the $150 left; Farah and her broker are told; Farah sees 100%. Then a referral counted once.",
    build: [{ need: "Cap ledger read at payout", cls: "extend", evidence: "4a cap module (cap.ts); money still lives in Back Office or QuickBooks." }],
    validate: "Ask the brokerage's payout staff how many cap corrections they made last quarter." },
  { ...common, id: "referral-production", title: "Production counted once: the referral counts the fee, not the volume", route: "/reports?tab=production; agent Home (My production)", capabilities: ["bo.reporting"], decisions: ["D23"],
    why: "A referral deal points at the closing deal. The closing agent gets the sale volume and the closing; the referring agent gets the referral fee. Whether a referral should also count as a closing for the referrer is Dan's open question: the report says Not decided and the build gives no closing.",
    build: [{ need: "Link a referral deal to the closing deal", cls: "build", evidence: "Not found: referral transactions stand alone today." }],
    validate: "Ask two brokerages whether a referring agent's referral should count as a closing (unit) in their production reports." },
  { ...common, id: "walk-rules", title: "Rules walk: a land deal, no exemption needed", route: "/scenarios → Rules", capabilities: ["tm.conditional_rules", "tm.checklists"], decisions: ["D22"], simulated: DEMO,
    why: "Policies first; an agent starts a land listing and the house-only items drop out; no property, no submit; a 48-hour start-the-file flag; an exemption only on an item the rule lets you exempt.",
    build: [{ need: "Type-conditional checklist items", cls: "reuse", evidence: "Workspace document rules run in production with land modifiers (4a)." }],
    validate: "Count exemption requests on land and manufactured-home deals for one month before and after." },
  { ...common, id: "required-details", title: "Required details before submit", route: "/transactions/:id (banner); /checklists#policies", capabilities: ["tm.compliance_review"], decisions: [],
    why: "The brokerage lists details a file must have (the property address by default). The file asks for it every time it opens, and the submit gate names it until it is set, checked in the domain.",
    build: [{ need: "Required transaction fields per brokerage", cls: "build", evidence: "Not found as a brokerage rule; today the field shows orange only at the payout request." }],
    validate: "Count files submitted without a property in a month." },
  { ...common, id: "start-file-deadline", title: "Start the file within 48 hours", route: "Home (staff and agent); /checklists#policies; /reports → Associates", capabilities: ["tm.compliance_review"], decisions: ["D23"],
    simulated: "Simulated MLS feed: listings and purchases are fictional records; no MLS is called.",
    why: "From the feed, a listing on the market or a purchase under contract with no file after the brokerage's deadline (48 hours, D23) is flagged to staff and to the agent, who starts the file from the flag. The phase 3 'listing with no file' count now reads the same rule.",
    build: [{ need: "MLS feed of listings and pendings per agent", cls: "unknown", evidence: "Not verified which MLS feeds are available per brokerage." }],
    validate: "Ask whether the clock should start at listing, at contract, or both (one brokerage says both)." },
  { ...common, id: "walk-people", title: "People walk: set up once, leave cleanly", route: "/scenarios → People", capabilities: ["ops.agent_onboarding", "ops.agent_offboarding", "ops.intranet_notices"], decisions: ["D9"], simulated: DEMO,
    why: "Setup starts on Home; one invitation carries role, office and products; the agent claims the account; one onboarding checklist for every office; a notice to acknowledge; an agent leaves, files go to the managing broker and are kept for the retention period (five years by default, a policy).",
    build: [{ need: "Agent create / transfer / terminate API", cls: "build", evidence: "D9; not built." }],
    validate: "Ask the onboarding person how many systems they touch per new agent today." },
  { ...common, id: "setup-checklist", title: "Product-led setup on Home", route: "Home (managing broker; agent); /scenarios → Day-one brokerage", capabilities: ["ops.agent_onboarding"], decisions: [],
    designChoice: "no customer asked for a setup checklist; it answers onboarding and training evidence (training in 270 of 444 onboarding escalations; agents left off the roster) and Dan's ask",
    why: "A checklist for a new managing broker and a shorter one for a new agent. Each step opens its screen; done is read from the data (an invitation exists, a payout target is set), never from a click; posting payouts to QuickBooks shows Not built.",
    build: [{ need: "Setup state per brokerage", cls: "build", evidence: "None; implementation tracks setup outside the product." }],
    validate: "Time a new managing broker from first sign-in to first agent invited, with and without the checklist." },
  { ...common, id: "payouts-rename", title: "Funding renamed Payouts", route: "/payouts (/funding redirects)", capabilities: ["bo.disbursement_funding"], decisions: [],
    why: "Every product screen says Payouts (nav, stage, titles, history, document names, the agent's Request payout). Frozen earlier phases keep their wording behind a Demo panel switch. Customers call the agent's step a funding request: the judge scored that as contradicting, and the trace keeps it.",
    build: [{ need: "Rename in the product", cls: "extend", evidence: "Copy change; Workspace and Back Office use 'funding'." }],
    validate: "Ask agents and payout staff at two brokerages what they call the step; keep the word they use." },
  { ...common, id: "integrations-page", title: "Integrations: quick links and single sign-on tiles", route: "/integrations; Home (Your tools)", capabilities: ["plat.sso", "plat.marketplace"], decisions: [],
    simulated: "Simulated: no sign-in is passed; links go to fictional example addresses.",
    why: "The brokerage manages quick links and SSO tiles (broker only, checked in the domain); agents see them on Home. The marketplace is shown as Later.",
    build: [{ need: "Quick links and SSO tiles", cls: "extend", evidence: "Exist in Workspace (per the product manager on the call, a Lone Wolf claim); not in Broker OS." }],
    validate: "Export the quick links configured across Workspace sites: how many per site, how many SSO." },
  { ...common, id: "cap-default-on", title: "Cap tracking on by default", route: "Demo panel; /payouts", capabilities: ["bo.commission_calc"], decisions: ["D23", "D11"],
    why: "D23: cap tracking is on in Broker OS from the start; the managing broker can turn it off (now checked in the domain). Two 4a tests changed with it (the default and the off case).",
    build: [{ need: "Default on", cls: "extend", evidence: "Setting default in the cap module." }],
    validate: "Count Workspace brokerages whose agent plans have a cap." },
];

export const FEATURES_7: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_7[m.id];
  const cits = CITATIONS_LAB_7[m.id] ?? { evidence: [], against: [] };
  const claim = (c: Citation): Citation => { const t = e?.claim?.[c.source]; return !c.claimType && t ? { ...c, claimType: t } : c; };
  return applyRelevance({
    ...m, status: "partial", evidence: cits.evidence.map(claim),
    ...(cits.against.length ? { against: cits.against.map(claim) } : {}),
    ...(e ? { card: e.card } : {}), retrieval: RETRIEVAL_LAB_7[m.id] ?? [],
  });
});
