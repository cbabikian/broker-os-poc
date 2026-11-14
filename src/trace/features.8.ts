/**
 * Run 8 trace (lab run `8`, 2026-11-13, track v7-story): story v2. A DRAFT positioning built so Dan can judge it; D22
 * stays locked and nothing here is a decision.
 *
 * What is and is not blind in this run (disclosed, not hidden):
 *  - cards.8.ts was written by a fresh subagent from the two briefs only and committed (33d61a9) before any source was
 *    opened through the read log under session lab-8.
 *  - The 8-brief was NOT blind: the session that wrote it had already read the calls, the usage and win/loss exports
 *    and the competitive files, and several of those earlier reads were not logged (a path mistake in the read log
 *    call). All sources were then read through the log under lab-8, before the decisions were logged. So "order:
 *    before" below is true of the log and says little about this run: the design came from the earlier reading.
 *  - Every citation was judged by the two-pass judge (fresh subagents; ten rows below relevance 2 were dropped, nine
 *    paraphrases reworded and re-judged). Excerpts stay in the intelligence layer (learning/relevance/runs/lab-8).
 *
 * Lone Wolf speakers in the calls are claims, not evidence, and are not cited. Competitor statements are not cited.
 * The status table's "available today" column is grounded in the capability baseline (code and capability map).
 */
import { CARDS_8 } from "./cards.8";
import { CITATIONS_LAB_8 } from "./citations.lab-8.gen";
import { RETRIEVAL_LAB_8 } from "./retrieval.lab-8.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & { status?: never };
const common = { phase: 7 as const, traceRun: "lab-8" as const, area: "Broker OS" as const, sinceV1: "New in run 8 (story v2, draft).", sinceP3: "New in run 8 (story v2, draft)." };
const DEMO = "Demo mechanics: fictional Summit data; the walk runs the app's own permission-checked actions.";
const SIM = "Simulated: nothing is sent to QuickBooks or Back Office, and the figures are stand-ins for the accounting system's.";

const META: Meta[] = [
  { ...common, id: "story-v2-page", title: "Corporate page v2 (draft): the form is the file that pays", route: "/broker-os", capabilities: [], decisions: ["D22"],
    why: "Positioning v2 draft 2 as a page: the same line, a new sub-line, pillars in the order Rules, Pay, People, the lead measure in the opening, Why Lone Wolf as ownership of the chain with no competitor named. A banner says it is a draft. Every claim opens the walk step that shows it or carries a label (src/domain/claims.ts, tested).",
    build: [{ need: "A marketing page", cls: "build", evidence: "Mock page in the prototype; marketing owns the real one." }],
    validate: "Dan decides whether v2 replaces D22. Then show it to two brokerages of this shape and ask what they think they could buy today." },
  { ...common, id: "status-table", title: "What is real today: a status table", route: "/broker-os#status", capabilities: ["bo.quickbooks_sync", "tm.compliance_review", "plat.sso"], decisions: [],
    why: "Thirteen steps of the chain, three separate answers each: which Lone Wolf product does it today, whether it is joined into one file (nothing is), and what this prototype shows or simulates. The line above the table counts how many steps are new product, from the rows.",
    build: [{ need: "A maintained source for 'available today'", cls: "extend", evidence: "The capability baseline (2026-10-30) covers the rows cited; the others were read from the same baseline and not judged row by row." }],
    validate: "Have product owners for Back Office, Transact and Workspace check their rows before anyone outside sees the table." },
  { ...common, id: "affiliate-variant", title: "Franchise-affiliate variant: your brokerage, your system", route: "/broker-os?for=affiliate", capabilities: [], decisions: [],
    why: "The same page for the owner of an office under a brand, not for the brand: export and exit, working beside what the brand supplies, and what joins up for an existing customer, each labelled In development. It names no brand and criticises none.",
    build: [{ need: "Export of files, rules and agent records", cls: "unknown", evidence: "Not verified what can be exported today, or what a franchise agreement allows." }],
    validate: "Legal review of the data-ownership sentence; then ask three affiliate owners whether they choose their own back office." },
  { ...common, id: "ledger-posting", title: "The entry for the books, and a correction after posting", route: "/payouts (Entries for the books)", capabilities: ["bo.quickbooks_sync", "bo.disbursement_funding"], decisions: [], simulated: SIM,
    why: "Approving a payout freezes the entry it would create in the brokerage's ledger: gross, the brokerage's share, fees, the agent's net. A correction never edits it: it is reversed line for line and replaced, by someone who approves payouts for that office, with a reason. In run 8 only fee deductions could be corrected; run 9 added split and cap corrections (see ledger-split-cap-correction).",
    build: [{ need: "Posting to QuickBooks or Back Office", cls: "build", evidence: "Capability baseline: QuickBooks sync is partial (Workspace through a third-party connector); Back Office has no QuickBooks calls." }],
    validate: "Ask two payout teams how they correct a posted payout today, and how often." },
  { ...common, id: "walk-form-to-ledger", title: "One deal, entered once: the walk from the file to the books", route: "/scenarios → One deal, entered once", capabilities: ["tm.compliance_review", "bo.commission_calc", "bo.disbursement_funding"], decisions: [], simulated: DEMO,
    why: "Nine steps on one deal: the agent's file, three approvals, the payout request from the file, the cap applied as the payout is approved, the entry for the books, a correction, and what the agent sees. The file is seeded as already started: forms and signing are outside the prototype and the walk says so.",
    build: [{ need: "The signed form starting the file", cls: "build", evidence: "Forms and e-signature are separate Lone Wolf products; joining them is in development." }],
    validate: "Run the walk for an operations lead with one of their own closings beside it and count what they would still enter twice." },
  { ...common, id: "walk-measures", title: "Every walk ends on its measure", route: "/scenarios (all four walks)", capabilities: [], decisions: [], simulated: DEMO,
    why: "Each walk ends on its own target and says how it lets a brokerage add agents without adding back-office staff. Pay ends on the agent seeing her cap, not on the referral story; Rules and People were re-cut; steps have stable ids so the page's links survive a re-cut. No customer in the evidence states agents per operations staff member as their measure: the lead measure is Dan's, a target with no number.",
    build: [{ need: "Baseline numbers for the targets", cls: "unknown", evidence: "None measured; a pilot would baseline them." }],
    validate: "Ask buyers which number they would take to their owner: staff per agent, errors, or days to pay." },
];

export const FEATURES_8: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_8[m.id];
  const cits = CITATIONS_LAB_8[m.id] ?? { evidence: [], against: [] };
  const claim = (c: Citation): Citation => { const t = e?.claim?.[c.source]; return !c.claimType && t ? { ...c, claimType: t } : c; };
  return applyRelevance({
    ...m, status: "partial", evidence: cits.evidence.map(claim),
    ...(cits.against.length ? { against: cits.against.map(claim) } : {}),
    ...(e ? { card: e.card } : {}), retrieval: RETRIEVAL_LAB_8[m.id] ?? [],
  });
});
