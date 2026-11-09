/**
 * Question cards for Intelligence Lab run `4a-exploratory` (Innovation freedom: Exploratory), written on
 * 2026-11-07 BEFORE any evidence was opened for this run (build rule 1). Session lab-4a-exploratory.
 *
 * The run inherits everything from 4a; the only dial that changed is freedom. These cards are the hypothesis
 * quota: features built for a problem the evidence shows, that no customer or stakeholder asked for. Each is
 * tagged `hypothesis` in the trace, never grounded, whatever the judge says about its citations: the citations
 * ground the PROBLEM, the feature itself is a bet that needs a customer call before it ships (validation debt).
 *
 * The problem statements below come from the 4a trace already in this repo (paraphrases in citations.4a.gen.ts
 * and the 4a results write-up), not from re-opening evidence; the evidence is opened and logged after this
 * file is committed, and every citation is judged against the card.
 */
import type { CardEntry } from "./cards";
import { SEG } from "./cards";

export interface HypothesisEntry extends CardEntry {
  hypothesis: {
    /** The evidenced problem (what the cited sources show), not the feature. */
    problem: string;
    /** How the feature is supposed to relieve the problem. */
    mechanism: string;
    /** One sentence, non-leading, asked of a customer to validate or refute the bet. */
    validationQuestion: string;
    /** Who to ask. */
    segment: string;
  };
}

export const CARDS_LAB: Record<string, HypothesisEntry> = {
  "review-by-closing": {
    card: {
      userJob: "Compliance reviewer deciding which files to review first when review has to be finished before the file pays out",
      product: "Broker OS review",
      segment: SEG,
      // Revised after the build critic (X1/X17): the card first listed three review points; two were built and the
      // point now moves the due date ("at submission": lead days before closing; "at funding": the closing date).
      decision:
        "Give each office a review point (at submission / at funding) and order the queue by the date review must be done by: files whose closing date is near but that are unsubmitted or unreviewed surface first, with a nudge to the agent",
      claimType: "workflow",
      wouldChangeMind:
        "Reviewers work the queue in arrival order without missing closings, or brokerages that review at payment time have no files waiting on the agent",
    },
    inspired: ["GONG", "VRS"],
    hypothesis: {
      problem:
        "Review timing differs by brokerage (some review at payment, not at submission), agents complete documents but never submit them so staff can't see them, and closing staff are interrupted by compliance items that surface late",
      mechanism:
        "A per-office review point (at submission: due the lead days before closing; at funding: due on the closing date) and a 'review due' date derived from it; the queue sorts by it and flags unsubmitted files and files with no closing date; the agent gets one nudge task that can't be ticked away",
      validationQuestion: "When a file is close to its closing date and the review isn't done, how do you find out and what happens next?",
      segment: "Compliance and closing staff at brokerages that fund from the brokerage (Back Office or QuickBooks), 50+ agents",
    },
  },
  "review-load": {
    card: {
      userJob: "Managing broker or compliance lead deciding who picks up each newly submitted file across several offices",
      product: "Broker OS review",
      segment: SEG,
      decision:
        "Assign each submitted file to a reviewer with approve rights in that office (least open files first, or round-robin), show each reviewer's open load and oldest waiting file on the queue, and let the broker reassign",
      claimType: "workflow",
      wouldChangeMind:
        "Brokerages have one reviewer per office who sees everything, so assignment is implicit and nobody waits because of it",
    },
    inspired: ["PENDO", "GONG"],
    hypothesis: {
      problem:
        "Review is concentrated on a few people who each handle a large volume, staff ask for one inbox for all review notices, and brokers are not told what is waiting for them",
      // Revised after the build critic (X2): notices are not routed by the assignment (not built); the assignment
      // filters "Actionable for me" and is shown, it does not stop another reviewer opening the file.
      mechanism:
        "Submission creates an assignment (per-office approve grants from 4a C) chosen by least load, kept on resubmission; a load panel on the queue shows open files, oldest waiting and reassign; the assignment filters the reviewer's own queue",
      validationQuestion: "When an agent submits a file, how does it reach the person who reviews it, and how long does it usually wait before someone opens it?",
      segment: "Brokerages with two or more reviewers or two or more offices, on TransactionDesk or zipForms today",
    },
  },
  "next-action": {
    card: {
      userJob: "Agent opening a deal to find out the one thing they must do next",
      product: "Broker OS deals (agent view)",
      segment: SEG,
      decision:
        "Show the agent a single next action per deal (derived from phase, deal conditions and what is already on file), with the full checklist collapsed behind it; the next action clears itself when the document lands",
      claimType: "workflow",
      wouldChangeMind:
        "Agents want the whole list visible and use it, or teams' transaction coordinators own the list so the agent never looks",
    },
    inspired: ["GONG", "PENDO", "FEEDBACK"],
    hypothesis: {
      problem:
        "Agents say they don't need another task list, checklist use is a minority of visitors, and brokerages ask for required documents to be queued automatically by side rather than listed",
      mechanism:
        "A `nextAction(tx)` function picks the first open required item in the current phase (documents before steps), explains why it applies, and offers the upload inline; the list stays one click away",
      validationQuestion: "When you open a transaction, what do you look at first to decide what to do next?",
      segment: "Agents and transaction coordinators at team-based brokerages on zipForms or TransactionDesk, 20–100 agents",
    },
  },
  "standing-waivers": {
    card: {
      userJob: "Broker or compliance lead handling the same exemption request again and again, and the closing coordinator who gets the call",
      product: "Broker OS checklists and review",
      segment: SEG,
      decision:
        "Let a broker set a standing waiver (item + deal condition + office + expiry) so matching deals get the item waived automatically with a record, and suggest a standing waiver when the same item is exempted repeatedly",
      claimType: "workflow",
      wouldChangeMind:
        "Exemptions are rare one-offs that staff want to look at every time, or brokerages already remove the item from the checklist instead of waiving it",
    },
    inspired: ["VRS", "RULES", "GONG"],
    hypothesis: {
      problem:
        "Agents call to request exemptions and the closing coordinator stops closings to put them through; waivable items exist in every Workspace site; reviewers say there will never be a perfect checklist and some items don't apply to some deals",
      mechanism:
        "`standingWaivers` on the brokerage settings; `computeRequirements` reports a matching exemptible required item as waived-by-rule (rule id, reason, expiry) on unsubmitted files and the waiver is snapshotted at submission; a repeat-exemption counter proposes a standing waiver to the broker for conditions that are rare in that office",
      // Revised after the pre-build critic (P14): the first wording presupposed the repeat pattern.
      validationQuestion: "Tell me about the last time an agent asked to skip a checklist item: what happened, and how often does that come up?",
      segment: "Operations and closing staff at brokerages of 200+ agents with a closing coordinator, on Workspace or TransactionDesk",
    },
  },
};

export const FEATURE_IDS_LAB = Object.keys(CARDS_LAB);
