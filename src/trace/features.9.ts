/**
 * Run 9 trace (lab run `9`, 2026-11-14, track v7-story): answers to the run 8 buyer test. Story v2 is still a DRAFT
 * positioning; D22 stays locked and nothing here is a decision.
 *
 * What is and is not blind in this run:
 *  - cards.9.ts was written by a fresh subagent from the two briefs only and committed (a3849e7) before any source was
 *    opened through the read log under session lab-9. The brief itself was written by a session that had read the
 *    evidence for run 8.
 *  - Evidence was mined by five subagents from logged reads (support cases, in-app feedback, onboarding escalations,
 *    email, 46 Gong calls, brokerage process documents and discovery sessions). 87 candidate rows were picked by a
 *    fixed rule (learning/relevance/runs/lab-9/build_citations.py), not by hand; the two-pass judge dropped 45 below
 *    relevance 2 and one whose paraphrase stayed unfaithful; 22 paraphrases were reworded and re-judged. 41 remain.
 *  - Read order is "unknown" on every citation. The reads are in the log (01:13 to 01:20 UTC, twelve hours before the
 *    decisions), but the miners passed the seven feature ids as one comma-joined value, so the log's order check
 *    cannot match them to a feature. The log is append-only and was not edited.
 *  - The build ran before the judge: the features were built to answer the buyer test, and the evidence was read to
 *    find out whether customers have the problem. Most of it is silent on the specific choice, and the trace says so.
 *
 * Lone Wolf speakers are claims, not evidence, and are not cited. No customer is named: locators give the kind of
 * source and the kind of brokerage. Excerpts stay in the intelligence layer (learning/relevance/runs/lab-9).
 */
import { CARDS_9 } from "./cards.9";
import { CITATIONS_LAB_9 } from "./citations.lab-9.gen";
import { RETRIEVAL_LAB_9 } from "./retrieval.lab-9.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & { status?: never };
const common = { phase: 7 as const, traceRun: "lab-9" as const, area: "Broker OS" as const, sinceV1: "New in run 9.", sinceP3: "New in run 9." };
const SIM = "Stand-in data: nothing is sent to QuickBooks or Back Office, and the figures stand in for the accounting system's.";

const META: Meta[] = [
  { ...common, id: "ledger-split-cap-correction", title: "Split and cap corrections after a payout is approved", route: "/payouts (Entries for the books); /scenarios → One deal, step 8", capabilities: ["bo.commission_calc", "bo.disbursement_funding"], decisions: [], simulated: SIM,
    why: "Two more corrections beside the fee deduction: the wrong plan was applied (pick the right plan; the share is computed) and the cap paid before this deal was wrong (enter the right figure; the share is derived). Each reverses the entry and posts a replacement, adds a dated adjustment to the cap ledger, flags later payouts that would now come out differently, and shows the difference against what was first approved. Nobody corrects their own payout. Collecting from or paying the agent is not built. Support cases show brokerages doing this today by unfinalizing, reversing the cheque and finalizing again.",
    build: [{ need: "Correction with a recorded reason and a matching cap adjustment", cls: "extend", evidence: "Code read 2026-11-14 (not confirmed by product owners): Back Office reverses posted entries on unfinalize and can finalize again; no recorded reason or cap correction was found." }],
    validate: "Ask two payout teams to bring their last three corrections and try each one here." },
  { ...common, id: "request-from-file", title: "The payout request reads from the file", route: "/transactions/:id (Request payout); /payouts (AI comparison)", capabilities: ["bo.disbursement_funding"], decisions: [],
    simulated: "The AI comparisons replay recorded model outputs. For this run 21 of 23 recordings were reworded by hand to match the new file-against-documents design (marked editedAfterRun); they are not verbatim model output until re-run.",
    why: "Price, commission and plan on a payout request are read-only, each with where it came from. The agent adds only what the file cannot know. The AI comparison no longer depends on a figure typed on the request: it compares the file with the signed documents and the plan on record.",
    build: [{ need: "Payout request generated from the file", cls: "extend", evidence: "Code read 2026-11-14: Workspace requests and approves a payout inside the reviewed file; not alongside Back Office commission." }],
    validate: "Count, at one brokerage, how many payout requests last month differed from the file, and why." },
  { ...common, id: "review-release-roles", title: "Who reviewed, who approved, and who can see the entry", route: "/payouts", capabilities: ["ops.roles_permissions"], decisions: [],
    why: "Each payout card names who reviewed the file and who approved the payout, says so when one person did both, and says that approval records the payout in the simulated ledger and releasing payment is not built. Ledger entries and the cap ledger are visible to the paid agent and to staff who approve that office's payouts. The evidence is about who may review and who sees what; no customer raised approve-versus-pay.",
    build: [{ need: "A second person's approval; releasing payment", cls: "build", evidence: "Not built, and labelled so." }],
    validate: "Ask a controller whether reviewer and approver must be different people, and above what amount." },
  { ...common, id: "walk-rules-measure", title: "Rules walk: a land file, approved the first time", route: "/scenarios → Rules; short walk Files not started in 48 hours", capabilities: ["tm.compliance_review", "tm.checklists"], decisions: [],
    simulated: "Demo mechanics: fictional data; the walk runs the app's own permission-checked actions. The 48-hour flag reads sample listings, not a live feed.",
    why: "The walk ends with the land file submitted and approved the first time, through the same actions a reviewer uses; a test shows that approval refused when a required item that cannot be exempted is missing. It removes returns for missing items, not for wrong ones. The 48-hour flag is its own two-step walk.",
    build: [{ need: "Share of files approved first time, per office", cls: "unknown", evidence: "Not measured anywhere; no customer in the evidence gives a send-back rate." }],
    validate: "Ask a compliance reviewer what share of files they send back, and for what." },
  { ...common, id: "walk-people-recut", title: "People walk: one invitation to an agent on the checklist", route: "/scenarios → People; short walk Notices, and when someone leaves", capabilities: ["ops.agent_onboarding", "ops.agent_offboarding", "ops.intranet_notices"], decisions: [],
    simulated: "Demo mechanics: fictional data; the walk runs the app's own permission-checked actions.",
    why: "Onboarding starts from the invitation, with no second entry of the agent's details; a second office is on the same checklist; the walk ends on where the new agent stands. Notices and departure are a short walk of their own. Implementation records put a new brokerage's setup at a median of about four weeks; support shows departures going wrong more often than arrivals.",
    build: [{ need: "Onboarding record created from the invitation", cls: "build", evidence: "Code read 2026-11-14: invitations exist in Workspace and Back Office; no onboarding checklist was found." }],
    validate: "Time one new agent from invitation to first file at a brokerage, counting the systems touched." },
  { ...common, id: "status-vocabulary", title: "One status vocabulary, and a status table per claim", route: "/broker-os", capabilities: [], decisions: [],
    why: "Three states with a legend (Available today as a separate product, In this prototype, Planned) and one flag (stand-in data). Measures and pain lines carry no state. The table has a row per pillar claim; 'available today' comes from a code read on 2026-11-14 that product owners have not confirmed, and six rows are marked Not checked. Customers do say they cannot tell which Lone Wolf product is which; that supports saying it plainly, not this particular wording.",
    build: [{ need: "Product-owner sign-off on 'available today'", cls: "unknown", evidence: "products/broker-os/poc-v9/status-table-code-check-2026-11-14.md is a draft for them." }],
    validate: "Product owners check their rows; then ask two buyers to say back what they could buy today." },
  { ...common, id: "payout-screens-consistent", title: "Payout screens agree with each other", route: "/payouts", capabilities: ["bo.commission_calc"], decisions: [],
    why: "Every payout card foots to the cent and reads from the standing entry once approved; the AI line about a cap is derived from the agent's record; decision ids are gone from product screens; pricing hints say Pricing not set. Support has cases of two screens or reports disagreeing and of one-cent differences costing an unfinalize, a reversal and a reissue.",
    build: [{ need: "One calculation in cents", cls: "extend", evidence: "Prototype change; the real figures come from Back Office." }],
    validate: "Have an accountant foot five payout cards by hand." },
];

export const FEATURES_9: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_9[m.id];
  const cits = CITATIONS_LAB_9[m.id] ?? { evidence: [], against: [] };
  const claim = (c: Citation): Citation => { const t = e?.claim?.[c.source]; return !c.claimType && t ? { ...c, claimType: t } : c; };
  return applyRelevance({
    ...m, status: "partial", evidence: cits.evidence.map(claim),
    ...(cits.against.length ? { against: cits.against.map(claim) } : {}),
    ...(e ? { card: e.card } : {}), retrieval: RETRIEVAL_LAB_9[m.id] ?? [],
  });
});
