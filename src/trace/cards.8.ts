/**
 * Question cards for phase 8 (lab run `8`, track v7-story): story v2. Written on 2026-11-13 BEFORE any evidence was
 * opened for this run through the read log (build rule 1); session `lab-8`.
 *
 * Written by a fresh subagent from, and only from: learning/lab/runs/8/brief.md and products/broker-os/poc-v8/8-brief.md
 * (plus two run 7 cards for the format). Disclosure (8-brief, rule 1): the session that WROTE the 8-brief had read the
 * evidence; the brief is not blind, the cards' author is. One phrase in walk-measures was reworded by the builder before
 * the commit (the subagent had guessed what "the absent step" in the brief meant).
 */
import type { CardEntry } from "./cards";

const SEG8 =
  "Independent, multi-office brokerage with back-office staff: the buyer is the owner or operations lead, the users are agents, the staff who review files and the staff who pay commission; the franchise affiliate owner is the second audience and small brokerages are held";

export const CARDS_8: Record<string, CardEntry> = {
  "story-v2-page": {
    card: {
      userJob:
        "Owner or operations lead of a multi-office independent brokerage deciding whether Broker OS is worth a second meeting: they want to add agents without adding back-office staff",
      product: "Broker OS corporate page (/broker-os), driven by the claims file",
      segment: SEG8,
      decision:
        "The page leads with 'Run the brokerage, not the spreadsheets' and the idea that the form is the file that pays: agents start the file, staff approve it, commission pays from it, and the result posts to QuickBooks or the Lone Wolf ledger. Pillars appear in the order Rules, Pay, People; openness (posts to QuickBooks, agents keep their CRM) sits inside the pillars and is not a fourth pillar; the lead measure is agents per operations staff member, stated in the opening and in the measures; 'Why Lone Wolf' is ownership of the whole chain with no competitor named; every claim maps to a walk step or carries In development",
      claimType: "commercial",
      wouldChangeMind:
        "Buyers of this shape choose or reject a back-office system for a different reason than one deal file from form to payout (for example price, the agent-facing tools or the CRM); or they put getting paid ahead of getting the file right, so Rules should not come first; or they do not judge the back office by how many agents each operations staff member supports; or they do not post to QuickBooks or a Lone Wolf ledger",
    },
    inspired: ["DAN"],
    claim: { DAN: "commercial" },
  },
  "status-table": {
    card: {
      userJob:
        "Buyer reading the corporate page who needs to know which parts of the chain exist today and which are promised, before trusting the rest of the page",
      product: "Broker OS corporate page (/broker-os), status table",
      segment: SEG8,
      decision:
        "A table on the page with one row per step of the chain (forms and signing, review, type-aware checklists, required details and deadline, commission and cap, payout in the same file, posting to the ledger, one sign-in, notices, onboarding, bring your own CRM). Each row carries one of three statuses: Live in Lone Wolf today, Shown in this prototype, or In development, with a See it link where a walk shows the step. The table states where its statuses come from, and the page carries no competitor comparison",
      claimType: "capability",
      wouldChangeMind:
        "A row's status is wrong when checked against what Lone Wolf actually ships (a step marked Live is not live for this segment, or a step marked In development already exists); or buyers treat a visible In development label as a reason to stop rather than a reason to trust the page; or buyers expect a competitor comparison and read its absence as evasion; or the chain buyers describe has steps the table leaves out",
    },
    inspired: ["DAN"],
    claim: { DAN: "commercial" },
  },
  "affiliate-variant": {
    card: {
      userJob:
        "Franchise affiliate owner who runs their own brokerage under a brand and wants a back office they control, alongside whatever the brand supplies",
      product: "Broker OS corporate page, franchise-affiliate variant (/broker-os?for=affiliate)",
      segment: SEG8,
      decision:
        "A variant of the corporate page for the affiliate owner, not the brand's head office, headed 'Your brokerage, your system'. It covers three things, each with an honest status label: export and exit (the owner can take their data out), working beside what the brand supplies, and what joins up for a brokerage that is already a Lone Wolf customer. It never criticises a brand",
      claimType: "commercial",
      wouldChangeMind:
        "The affiliate owner does not choose the back-office system (the brand mandates or bundles it); or affiliate owners do not raise data ownership, export or leaving a brand as a concern; or they want a replacement for the brand's tools and not something that works beside them; or their needs match the independent's closely enough that a separate variant adds nothing",
    },
    inspired: ["DAN"],
    claim: { DAN: "commercial" },
  },
  "ledger-posting": {
    card: {
      userJob:
        "Back-office staff who post commission payouts and keep the brokerage's books: they need the payout to arrive in the ledger without retyping it, and a clean way to fix one that was posted wrong",
      product: "Broker OS Payouts (simulated ledger entry and correction after posting)",
      segment: SEG8,
      decision:
        "When a payout is posted, Payouts shows the entry it would create in the brokerage's ledger (QuickBooks or Back Office, following the existing payout target), labelled Simulated. A correction after posting reverses that entry and posts a replacement; only someone allowed to post payouts can do it, and a reason is required. The entry uses only amounts the app already showed and computes no new money. No real QuickBooks or Back Office connection is built",
      claimType: "workflow",
      wouldChangeMind:
        "Brokerages of this shape do not re-enter payouts into a ledger by hand today, or do not see that as a cost; or they correct a posted payout some other way than reverse and replace (editing the entry in place, or an adjustment on the next payout); or corrections after posting are rare enough not to show; or the person who corrects is not the person allowed to post; or the ledger they use is neither QuickBooks nor Back Office",
    },
    inspired: ["DAN"],
    claim: { DAN: "commercial" },
  },
  "walk-form-to-ledger": {
    card: {
      userJob:
        "Agent, reviewer and payout staff on one deal: the agent starts the file, staff check and approve it, commission is paid from it and the books are updated, with nobody entering the deal twice",
      product: "Broker OS guided walks (form-to-ledger walk on the coach bar)",
      segment: SEG8,
      decision:
        "A flagship walk of at most 10 steps that follows one deal from the agent starting the file, through review and approval, to the payout, the posted ledger entry and a correction after posting. The agent reaches their cap on this deal. Forms and signing steps are labelled as outside the prototype where they are not built, and the ledger entry is simulated",
      claimType: "workflow",
      wouldChangeMind:
        "In brokerages of this shape the deal does not run as one chain: forms, review, commission and accounting are done by separate people in separate systems and they do not report the hand-offs or double entry as a problem; or the file is not started by the agent; or a cap reached on a deal and a correction after posting are edge cases that distract from the main path; or one deal cannot be shown honestly in 10 steps without hiding a step buyers care about",
    },
    inspired: ["DAN"],
    claim: { DAN: "commercial" },
  },
  "walk-measures": {
    card: {
      userJob:
        "Buyer watching a guided walk who needs to see, at the end of each one, what it saves the brokerage and how that lets them add agents without adding back-office staff",
      product: "Broker OS guided walks (Pay, Rules and People, revised)",
      segment: SEG8,
      decision:
        "Each of the three existing walks ends on its own measure and ties it to the lead measure, agents per operations staff member. Pay no longer ends on the referral story and says approve where it used to say post; Rules is retitled, merges the step that only showed something missing and bridges to the deadline; People splits its overloaded first step. Every walk stays at 10 steps or fewer, and Back and Reset still restore state. The referral feature stays in Reports and leaves the Pay walk and the page",
      claimType: "commercial",
      wouldChangeMind:
        "Buyers do not tie paying agents, checking files or onboarding people to back-office headcount, and measure each by something else (errors, speed of payout, agent retention); or agents per operations staff member is not a number they track or want to raise; or the referral story is something buyers ask to see in the pay flow; or staff in these brokerages do use 'post' for what the walk now calls approve",
    },
    inspired: ["DAN"],
    claim: { DAN: "commercial" },
  },
};

export const FEATURE_IDS_8 = Object.keys(CARDS_8);
