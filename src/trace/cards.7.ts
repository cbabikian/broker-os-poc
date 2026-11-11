/**
 * Question cards for phase 7 (lab run `7`, track v7-story): tell the story. Written on 2026-11-11 BEFORE any
 * evidence was opened for this run through the read log (build rule 1); session `lab-7`.
 *
 * Written from, and only from: learning/lab/runs/7/brief.md (the generated lab brief) and
 * products/broker-os/poc-v7/7-brief.md (Dan's ask, the D22 positioning summary it carries, what to build, his
 * answers D23). The builder looked at cards.6.ts and types.ts in this repo for the card format only.
 *
 * Disclosure (7-brief, rule 1): the session that WROTE the 7-brief had already read the VRS product chat, the
 * reanalysis synthesis, transcripts-feedback, the Windermere sources and the competitor scans (logged under
 * `broker-os-positioning`). The VRS page numbers in the brief (p51-p63, p85, p87, p152, p170-p171) came from that
 * reading, so the cards that use them list VRS in `inspired`. Those cards still need judged citations from this
 * run's own logged reads; if the citations don't hold, the feature is a design choice.
 */
import type { CardEntry } from "./cards";

const SEG7 =
  "Growing multi-office independent brokerages where agents do their own paperwork and operations staff review, approve and pay them, on Workspace or any other system: managing brokers, operations / compliance staff, agents";

export const CARDS_7: Record<string, CardEntry> = {
  "corporate-page": {
    card: {
      userJob:
        "Managing broker or owner of a growing brokerage deciding whether Broker OS is for them, and the Lone Wolf seller demoing it",
      product: "Broker OS corporate page (mock marketing page, branded Lone Wolf Broker OS)",
      segment: SEG7,
      decision:
        "One page carries the locked D22 positioning: 'Run the brokerage, not the spreadsheets', the pain of staff doing pay, rules and people by hand, three pillars (Pay, Rules, People) each with a See it button that starts its guided walk, agents per operations staff member as the lead measure, and Why move; every claim maps to a walk step or is labelled In development",
      claimType: "workflow",
      wouldChangeMind:
        "Brokerages of this shape don't recognise the pain (staff do pay, rules and onboarding by hand), or they buy on something other than these three pillars",
    },
    inspired: ["DAN"],
    claim: { DAN: "commercial" },
  },
  "guided-walks": {
    card: {
      userJob:
        "Prospective broker or Lone Wolf demoer seeing a capability end to end without knowing the app, and a new user learning an area that is 'too robust to adopt without guidance'",
      product: "Broker OS guided walks (coach bar on the existing /scenarios engine)",
      segment: SEG7,
      decision:
        "A walk is a script of at most 10 steps on the scenarios engine; a coach bar shows step n of m, what to notice, Next / Back / Exit / Reset; each step can switch persona and navigate; Back restores the previous step's state and Reset the walk's seed, so no walk dead-ends",
      claimType: "workflow",
      wouldChangeMind:
        "Viewers follow the areas unaided (the run 6 'trees, not the forest' reaction was about content, not navigation), or step-by-step walks feel like a canned demo",
    },
    inspired: ["DAN"],
    designChoiceExpected: true,
  },
  "walk-pay": {
    card: {
      userJob:
        "Agent on a cap and the staff who pay them: the agent caps mid-deal and must be paid right without a spreadsheet",
      product: "Broker OS cap tracking, review and Payouts",
      segment: SEG7,
      decision:
        "The Pay walk: an agent on a prorated cap submits two closings the same day, a reviewer approves, Payouts cuts the second split to the remainder, agent and broker get the cap notice, the agent sees 100%; then a referral deal adds to the closing agent's production only",
      claimType: "workflow",
      wouldChangeMind:
        "Brokerages of this shape don't track caps by hand today, or capping mid-deal is rare enough not to lead the story",
    },
    inspired: ["DAN"],
  },
  "referral-production": {
    card: {
      userJob:
        "Staff reporting agent production, and the referring and closing agents who each check their own numbers",
      product: "Broker OS production counting (report column and rule)",
      segment: SEG7,
      decision:
        "A referral deal counts once: the closing agent gets the sale volume (and the unit); the referring agent sees the referral and its fee, not the sale volume. Whether the referrer also gets a unit count is left to the evidence; the default built gives the referrer no unit and the results list the question",
      claimType: "workflow",
      wouldChangeMind:
        "Brokerages credit referral volume to the referring agent too, or count referral deals as a unit for both agents",
    },
    inspired: ["DAN", "VRS"],
  },
  "walk-rules": {
    card: {
      userJob:
        "Agent starting a land listing and the compliance staff whose policies must hold without chasing",
      product: "Broker OS checklist rules, submit gate and exemptions",
      segment: SEG7,
      decision:
        "The Rules walk: an agent starts a land listing, the checklist drops the house-only items, required details block submit until set, a start-the-file deadline flags a listing with no file, and an exemption is still possible only where the rule allows",
      claimType: "workflow",
      wouldChangeMind:
        "Staff don't spend time enforcing these policies by hand, or brokers want the rules shown as settings rather than as a walk",
    },
    inspired: ["DAN"],
  },
  "required-details": {
    card: {
      userJob: "Compliance staff who need key transaction details (property address) before a file is submitted",
      product: "Broker OS brokerage rule: required details before submit",
      segment: SEG7,
      decision:
        "A brokerage rule lists transaction details that must be set before submit (default: property address); the submit gate blocks and names the missing detail; the agent can fix it in place",
      claimType: "workflow",
      wouldChangeMind:
        "Missing details are not a reason files bounce back, or brokers want a warning rather than a block",
    },
    inspired: ["DAN", "VRS"],
  },
  "start-file-deadline": {
    card: {
      userJob: "Compliance staff who need agents to open a file soon after a listing goes active",
      product: "Broker OS brokerage rule: start-the-file deadline",
      segment: SEG7,
      decision:
        "A listing that went active with no file started is flagged to the agent and staff after a set time, 48 hours by default (D23), editable by the brokerage",
      claimType: "workflow",
      wouldChangeMind:
        "Brokerages don't set a deadline for opening a file, or the deadline they use is counted from contract, not from going active",
    },
    inspired: ["DAN", "VRS"],
  },
  "walk-people": {
    card: {
      userJob:
        "Managing broker setting people up once and letting them leave cleanly; the new agent being set up",
      product: "Platform invitations and access, Broker OS onboarding, notices and offboarding",
      segment: SEG7,
      decision:
        "The People walk: a manager invites a new agent with role, office and products, the agent claims the account, the onboarding checklist runs the same in every office, a notice the agent must acknowledge, then an agent leaves and their files are reassigned to the managing broker and retained",
      claimType: "workflow",
      wouldChangeMind:
        "Setup and offboarding are not where staff time goes, or brokers want onboarding to differ by office",
    },
    inspired: ["DAN"],
  },
  "setup-checklist": {
    card: {
      userJob:
        "A new managing broker setting the brokerage up, and a new agent getting started, without a trainer",
      product: "Broker OS product-led setup on Home",
      segment: SEG7,
      decision:
        "Home shows a setup checklist for a new managing broker (offices, roles, invite people, checklists and rules, cap plans, Payouts) and a shorter one for a new agent (sign in, profile, first transaction, where my cap stands); each step navigates to its screen, done is derived from the data, never from a click, and Build-new steps show Not built",
      claimType: "workflow",
      wouldChangeMind:
        "New brokers are always set up by Lone Wolf implementation staff, so a self-serve checklist would not be used",
    },
    inspired: ["DAN"],
    designChoiceExpected: true,
  },
  "payouts-rename": {
    card: {
      userJob: "Staff and agents reading the stage after approval, where the agent is paid",
      product: "Broker OS stage and page naming",
      segment: SEG7,
      decision:
        "Funding is renamed Payouts everywhere in the UI (nav, stages, page titles, tests); the old route redirects",
      claimType: "workflow",
      wouldChangeMind:
        "Customers of this shape call the step Funding, or a different word (commission, disbursement) is what they use",
    },
    inspired: ["DAN"],
  },
  "integrations-page": {
    card: {
      userJob: "Broker admin giving agents one place to reach the brokerage's other tools",
      product: "Broker OS integrations page (quick links and single sign-on tiles)",
      segment: SEG7,
      decision:
        "An integrations page lists quick links and single sign-on tiles the brokerage manages; a marketplace is shown as Later; no real connections are made",
      claimType: "workflow",
      wouldChangeMind:
        "Brokerages don't maintain quick links / SSO tiles in their current system, or they expect a marketplace before quick links",
    },
    inspired: ["DAN", "VRS"],
  },
  "cap-default-on": {
    card: {
      userJob: "Brokerage adopting Broker OS whose agents are on caps",
      product: "Broker OS cap tracking module (baseline feature from 4a)",
      segment: SEG7,
      decision:
        "Cap tracking is on by default in Broker OS (D23, supersedes D11's optional); a brokerage can still turn it off",
      claimType: "workflow",
      wouldChangeMind: "Most brokerages of this shape don't run caps, so on-by-default adds noise",
    },
    inspired: ["DAN"],
  },
};

export const FEATURE_IDS_7 = Object.keys(CARDS_7);
