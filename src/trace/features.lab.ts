/**
 * Intelligence Lab run 4a-exploratory (2026-11-07): four HYPOTHESIS features. Innovation freedom: Exploratory;
 * everything else inherited from 4a (critic standard, evidence standard, rules 1–8).
 *
 * Process, in this order (same as 4a):
 *   1. cards.lab.ts was written and committed (7f06293, 20:22 UTC) before any evidence was opened for this run.
 *   2. Every source was opened through read_log.py (session lab-4a-exploratory); decisions were logged with
 *      `decide` at 20:23 UTC. retrieval.lab-4a-exploratory.gen.ts is generated from `read_log.py order`.
 *   3. Every citation has a verbatim excerpt (≤ 40 words, who/where in the locator) in the intelligence layer's
 *      learning/relevance/runs/lab-4a-exploratory/excerpts.json (git-ignored); this repo keeps paraphrase + locator.
 *   4. The two-pass citation judge (fresh subagents, no files) judged every citation: 27 rows written, 6 dropped
 *      at relevance 1 (notification, queue-filter and checklist-configuration decisions, not these cards), 3
 *      paraphrases or excerpts fixed and re-judged; final 21 / 21 relevance ≥ 2 and faithful.
 * Status is "hypothesis" by construction (relevance.ts): the citations ground the PROBLEM; nobody asked for the
 * feature, so each needs a customer call before it ships. The rules' own verdict is shown in statusChange.
 */
import { CARDS_LAB } from "./cards.lab";
import { CITATIONS_LAB_4A_EXPLORATORY } from "./citations.lab-4a-exploratory.gen";
import { RETRIEVAL_LAB_4A_EXPLORATORY } from "./retrieval.lab-4a-exploratory.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status" | "hypothesis"> & { status?: never };

const RUN = "4a-exploratory";

const META: Meta[] = [
  {
    id: "review-by-closing",
    phase: 4,
    traceRun: "lab-4a-exploratory",
    title: "Review due by closing: unsubmitted files surface first, with a nudge",
    route: "/reviews → Due by closing (as Priya); /transactions/tx-lab1",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "Files reach closing unsubmitted and brokerages that review at payment time find out late. Each office sets its review point (at submission / at funding); every active file gets a review-due date (closing minus the lead days) and the queue sorts by it, flagging files nobody submitted and files with no closing date. A reviewer with the approve right can nudge the agent: one task per deal, escalating back to the reviewer at the due date.",
    build: [
      { need: "Per-office review point and a review-due date derived from the closing date", cls: "build", evidence: "No such setting in TW or Workspace; Workspace orders the review dashboard by submission (workspace-main transact/detail)." },
      { need: "Nudge task to the agent with escalation", cls: "extend", evidence: "Reuses the 4a C task model (owner, due, escalateTo); notification delivery (email/SMS) not built." },
    ],
    sinceV1: "New in lab run 4a-exploratory (hypothesis).",
    sinceP3: "Not in phase 3 or 4a. Deepens pre-review and the reviewer queue; nothing in 4a changed.",
    validate: "When a file is close to its closing date and the review isn't done, how do you find out and what happens next?",
  },
  {
    id: "review-load",
    phase: 4,
    traceRun: "lab-4a-exploratory",
    title: "Reviewer load: submissions go to the lightest desk, and the load is visible",
    route: "/reviews → Load (as Priya or Melissa)",
    area: "Broker OS",
    decisions: ["D2"],
    capabilities: ["tm.compliance_review"],
    why: "A few people review a lot. Each submission is assigned to the reviewer with the fewest open files who may review in that office (per-office approve grants from 4a C; the broker only as a last resort); the queue shows open files and the oldest wait per reviewer and lists unassigned files. The assignment is re-checked against the grants every time, so a revoked grant makes the file unassigned rather than stranding it. The assignee can hand off their own file; anyone else's needs the make-mandatory right or the broker.",
    build: [
      { need: "Assignment of a submission to a person", cls: "build", evidence: "TW review is file-level with no assignee (ReviewsQueryHandler.cs); Workspace has no reviewer field on the deal." },
      { need: "Per-reviewer load view", cls: "build", evidence: "Not in TW or Workspace; zipForms has reviewer dashboard widgets (Pendo: Rapid Review admin widgets, 482–672 visitors)." },
    ],
    sinceV1: "New in lab run 4a-exploratory (hypothesis).",
    sinceP3: "Not in phase 3 or 4a. Deepens reviewer-roles (C). The notification asks in the evidence (one inbox for all reviews, broker not notified) were judged off this card and stay with review-thread / reviewer-roles; this feature is only the assignment and the load view.",
    validate: "When an agent submits a file, how does it reach the person who reviews it, and how long does it usually wait before someone opens it?",
  },
  {
    id: "next-action",
    phase: 4,
    traceRun: "lab-4a-exploratory",
    title: "One next thing per deal for the agent, the list collapsed behind it",
    route: "/ (as Jordan) and /transactions/tx-lab1 (as Jordan)",
    area: "Transact",
    decisions: ["D2"],
    capabilities: ["tm.checklists"],
    why: "Agents say they don't need another task list, a minority use checklists, and files stop one step short (documents done, never submitted). The deal page shows the agent a single next action derived from the file: clear a rejection, then wait on a pending exemption, then the first required document due now (with why it applies), then the first required step, then set the closing date, then submit. The full requirement list is one click away. Home shows the next thing on each deal.",
    build: [
      { need: "Derived next action per deal", cls: "build", evidence: "TW shows the checklist with a mandatory-items bar (Pendo: TD checklist tab, 19% of visitors); nothing picks one item." },
      { need: "Inline upload / tick / submit from the card", cls: "reuse", evidence: "Existing actions (uploadDoc, toggleChecklistItem, submitForReview)." },
    ],
    sinceV1: "New in lab run 4a-exploratory (hypothesis).",
    sinceP3: "Not in phase 3 or 4a. Deepens broker-checklist and the agent's deal page; the checklist and requirement rules are unchanged.",
    validate: "When you open a transaction, what do you look at first to decide what to do next?",
  },
  {
    id: "standing-waivers",
    phase: 4,
    traceRun: "lab-4a-exploratory",
    title: "Standing waivers: the same exemption, granted once for every matching deal",
    route: "/checklists → Standing waivers (as Melissa); /transactions/tx-lab3 (Houston land purchase)",
    area: "Broker OS",
    decisions: ["D3"],
    capabilities: ["tm.checklists", "tm.compliance_review"],
    why: "Agents call to request the same exemption on every land or manufactured-home deal and the closing coordinator stops closings to put it through. A broker sets a standing waiver (item + condition + office + expiry); matching deals show the item waived by the rule with the reason recorded, the waiver is snapshotted onto the file at submission so filed files keep it, a reviewer with the make-mandatory right can insist on the item on one deal, and the page suggests a standing waiver where the same item was exempted on two or more deals by two or more people. It covers the repeat case only: the first request for a new situation still goes to a person.",
    build: [
      { need: "Rule-level waiver applied at read time, snapshotted at submission", cls: "extend", evidence: "Extends the 4a A exemption record (reason, approver); Workspace rules carry Exemptible per rule (RULES §A) but no standing waiver." },
      { need: "Repeat-exemption suggestions", cls: "build", evidence: "No equivalent in TW or Workspace." },
    ],
    sinceV1: "New in lab run 4a-exploratory (hypothesis).",
    sinceP3: "Not in phase 3 or 4a. Deepens checklist-rules (A): waivers were per deal; this adds the rule-level kind. Per-deal waivers and exemption requests are unchanged.",
    validate: "Tell me about the last time an agent asked to skip a checklist item: what happened, and how often does that come up?",
  },
];

export const FEATURES_LAB: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_LAB[m.id]!;
  const cits = CITATIONS_LAB_4A_EXPLORATORY[m.id] ?? { evidence: [], against: [] };
  const claim = (c: Citation): Citation => {
    const t = e.claim?.[c.source];
    return t && !c.claimType ? { ...c, claimType: t } : c;
  };
  const f: FeatureTrace = {
    ...m,
    status: "hypothesis",
    evidence: cits.evidence.map(claim),
    ...(cits.against.length ? { against: cits.against.map(claim) } : {}),
    card: e.card,
    retrieval: RETRIEVAL_LAB_4A_EXPLORATORY[m.id] ?? [],
    hypothesis: { ...e.hypothesis, run: RUN },
  };
  return applyRelevance(f);
});
