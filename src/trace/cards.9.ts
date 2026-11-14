/**
 * Question cards for phase 9 (lab run `9`, track v7-story): answer the buyer, story v2 still a draft. Written on
 * 2026-11-14 BEFORE any evidence was opened for this run through the read log (build rule 1); session `lab-9`.
 *
 * Written by a fresh subagent from, and only from: learning/lab/runs/9/brief.md and products/broker-os/poc-v9/9-brief.md
 * (plus cards.8.ts for the format). Disclosure (9-brief, rule 1): the session that WROTE the 9-brief had read the
 * evidence, the run 8 critic reports and the run 8 buyer test; the brief is not blind, the cards' author is.
 *
 * Where a phrase in the brief was unclear to the cards' author it is quoted, not interpreted. Brief item 8 (run 8 build
 * leftovers) has no card of its own.
 */
import type { CardEntry } from "./cards";

const SEG9 =
  "Multi-office brokerage with back-office staff. The briefs name three buyers for this run: an operations director of a 450-agent, six-office brokerage that posts to QuickBooks, a brokerage controller who keeps the books, and a franchise affiliate owner. The users the briefs name are agents, the people who review files, the people who approve payouts, the broker and new agents";

export const CARDS_9: Record<string, CardEntry> = {
  "ledger-split-cap-correction": {
    card: {
      userJob:
        "Back-office staff allowed to approve payouts for an office, who find after a payout was posted that the brokerage split was wrong (wrong plan or wrong percentage) or the agent's cap position was wrong, and must put the books and the agent's cap right",
      product: "Broker OS Payouts (simulated ledger: corrections after posting) and the agent's cap ledger",
      segment: SEG9,
      decision:
        "Two more kinds of correction after posting, beside the fee-deduction correction that exists today: the brokerage split was wrong (wrong plan or wrong percentage), and the cap position was wrong. Each reverses the posted entry and posts a replacement; only someone allowed to approve payouts for that office can do it, and a reason is required. A split or cap correction also writes a correcting line to the agent's cap ledger so the cap and the books agree, and tells the agent and the broker. Nothing edits a posted entry. The ledger stays simulated. A second person's approval of a correction is Not built and the screen says so. The brief records that this is built before any payout team has been interviewed about how they correct today",
      claimType: "workflow",
      wouldChangeMind:
        "Payout staff in brokerages of this shape fix a wrong split or a wrong cap position some other way than reversing the entry and posting a replacement (for example an adjustment on the agent's next payout, or editing the original entry); or wrong splits and wrong cap positions found after posting are too rare for staff to mention; or the cap is not kept as a running record that has to agree with the books, so a correcting cap line answers nothing; or these corrections need a second person's sign-off in practice, so a one-person correction is something the books' owner would refuse; or the person who corrects is not the person allowed to approve payouts",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
  },
  "request-from-file": {
    card: {
      userJob:
        "Agent asking to be paid on a closed deal, and the staff who check that request: neither wants the price, the commission or the agent's plan typed a second time when the deal file already holds them",
      product: "Broker OS payout request on a Broker OS file",
      segment: SEG9,
      decision:
        "On a Broker OS file the payout request shows the file's price, commission and the agent's plan as read-only figures, each with where it came from. The agent adds only what the file cannot know; the brief's examples are a referral and a fee paid at closing. Where an earlier phase's figures \"typed on the request\" remain (the AI comparison scenarios), that screen is labelled as the older flow it is. No real commission engine is built and no new money is computed beyond what the app already shows",
      claimType: "workflow",
      wouldChangeMind:
        "In brokerages of this shape the figures a payout is based on are not in the deal file when the agent asks to be paid (the final price or commission is only known from a closing document or from accounting), so the request cannot read them; or agents do not ask for payment at all and staff start the payout; or staff want the agent to state the figures independently so the two can be compared, and treat a pre-filled request as losing a check; or the things the agent must add are many more than a referral or a fee at closing, so most of the request is still typed; or retyping deal figures on a payout request is not something agents or staff report as a cost",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
  },
  "review-release-roles": {
    card: {
      userJob:
        "Operations lead or controller who has to be sure that the person who checked a deal file is not the same person who released the money on it, and wants to see who did each without asking",
      product: "Broker OS Payouts page and the one-deal walk",
      segment: SEG9,
      decision:
        "The Payouts page and the one-deal walk show which role reviewed the file and which role approved the payout, and that they are different people where the brokerage's roles say so. Where one person holds both, a note says so. This shows the roles the brokerage already has; it adds no new approval step, and a second person's approval on corrections stays Not built",
      claimType: "workflow",
      wouldChangeMind:
        "In brokerages of this shape the same person routinely reviews the file and releases the payout and nobody treats that as a risk; or review and payout approval are separated, but by something other than role (by office, by amount, or by an outside bookkeeper), so showing roles shows the wrong thing; or buyers and controllers do not ask who reviewed and who released money when judging a back-office system; or a note that one person holds both is not enough for them and they expect the system to prevent it",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
  },
  "walk-rules-measure": {
    card: {
      userJob:
        "Buyer watching the Rules walk who needs to see what the brokerage's checklist rules get them: an agent's file that arrives complete and is approved the first time, with nothing sent back",
      product: "Broker OS guided walks (Rules walk, revised ending)",
      segment: SEG9,
      decision:
        "The Rules walk ends with \"the land file\" submitted and approved the first time, nothing sent back; that is the walk's measure (a file approved first time). \"The 48-hour flag\" becomes a short coda or leaves the walk. The walk stays at 10 steps or fewer, with no dead ends, and Back and Reset still restore state. The page's sub-line and pillars are not changed",
      claimType: "commercial",
      wouldChangeMind:
        "Buyers of this shape do not judge file review by whether a file is approved the first time, and measure it by something else (time to approve, files reviewed per staff member, audit findings); or files sent back for correction are not a cost that staff or agents report; or files are mostly sent back for reasons a checklist rule cannot catch (a wrong or badly completed document rather than a missing one), so a first-time approval in the walk promises more than rules deliver; or what the brief calls \"the 48-hour flag\" is the part of the Rules story buyers ask to see, so moving it out of the walk removes the point",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
  },
  "walk-people-recut": {
    card: {
      userJob:
        "Staff member bringing a new agent into the brokerage (invite them, get them signed in and onto the onboarding checklist) without entering the agent's details twice, in a brokerage where more than one office uses the same checklist",
      product: "Broker OS guided walks (People walk, re-cut, and a short separate walk for departures and notices)",
      segment: SEG9,
      decision:
        "The People walk ends on the new agent set up (invited, signed in, on the checklist) and on its own measure. Onboarding starts from the invitation with no second entry of the agent's details, and a second office is seen using the same checklist. The notice and the departure leave the People walk; the brief allows a short separate walk (\"When someone leaves\" / notices) or the Rules story, and its unattended default is a short walk of their own. Every walk stays at 10 steps or fewer, with no dead ends, and Back and Reset still restore state",
      claimType: "workflow",
      wouldChangeMind:
        "In brokerages of this shape onboarding does not start from an invitation sent by staff (the agent applies first, or their details arrive from another system or a roster), so \"no second entry\" describes a step that does not happen; or staff do not report re-entering a new agent's details as a cost; or offices in the same brokerage keep their own onboarding checklists and do not want a shared one; or an agent leaving is handled by the same person in the same sitting as onboarding and buyers expect to see both together, so splitting the departure into its own walk hides something they look for",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
  },
  "status-vocabulary": {
    card: {
      userJob:
        "Buyer reading the corporate page who needs to tell, for each claim, whether it can be bought today, is only shown in the prototype, or is promised, and to find the same answer in the table as in the text above it",
      product: "Broker OS corporate page (/broker-os): status legend, pillar claims and status table",
      segment: SEG9,
      decision:
        "One status vocabulary on the page, three states with a legend at the top: Available today as a separate product; In this prototype, with what the brief calls a \"stand-in-data flag\" where simulated; and Planned. \"Target\" is a measure, not a state. A status label never sits on what the brief calls a \"pain line\". The status table loses what the brief calls \"its constant column\", and its rows match the pillar claims one for one, in pillar order. Every claim carries exactly one of the three states or is a measure. Status words change on the page only; the positioning draft's words do not. No dates are put on anything Planned, and no price, ask or pilot offer is added",
      claimType: "capability",
      wouldChangeMind:
        "A claim's state is wrong when checked against what Lone Wolf ships (something marked Available today as a separate product is not available to this segment, or something marked Planned already exists); or something marked In this prototype without the stand-in-data flag is in fact simulated; or buyers need a state the three do not cover (for example available today and already joined to another product, or in pilot); or buyers will not act on Planned without a date, so a vocabulary with no dates does not answer what they asked",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
  },
  "payout-screens-consistent": {
    card: {
      userJob:
        "Buyer, or the controller they bring to a second meeting, checking the payout screens line by line: the figures must add up, an AI flag must agree with the card it sits on, and nothing on screen should read as internal notes or an unannounced price",
      product: "Broker OS payout screens from earlier phases (payout cards, AI flags, metered-call and upgrade hints)",
      segment: SEG9,
      decision:
        "The earlier-phase payout screens are made consistent with the story's 'entered once': every payout card \"foots to the cent\"; an AI flag that cites a cap or a plan agrees with its card; internal decision ids (such as \"D23\") do not appear on product screens; metered-call and upgrade hints carry a \"pricing not set\" label or go. No new feature is added, no price is set, and no real commission engine is built",
      claimType: "commercial",
      wouldChangeMind:
        "Buyers and controllers of this shape do not check a demo's payout figures to the cent, and judge it on something else (their own deals run through a real engine, a dated commitment); or figures that do not add up on a prototype screen are forgiven once it is labelled a prototype, so the inconsistency was not what ended the meeting; or a \"pricing not set\" label on a metered or upgrade hint reads to buyers as a hidden cost and is worse than removing the hint, or worse than the hint as it was; or buyers want the AI flag to disagree with the card when the card is wrong, and read constant agreement as the flag adding nothing",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
  },
};

export const FEATURE_IDS_9 = Object.keys(CARDS_9);
