/**
 * Findings from the independent AI critic, mapped to the features they concern.
 * C1-C15: Oct 29 critic of the onboarding branch. K1-K16: Oct 31 critic of this second pass.
 * state: fixed (addressed and re-checked), open (still true), accepted (known limit, labelled in the UI).
 */
export interface CriticFinding {
  id: string;
  sev: "blocker" | "major" | "minor";
  text: string;
  state: "fixed" | "open" | "accepted";
}

export const CRITIC_RUNS = [
  {
    date: "2026-10-29",
    scope: "Agent onboarding branch",
    file: "products/broker-os/agent-onboarding/critic-2026-10-29.md",
  },
  {
    date: "2026-10-31",
    scope: "Second pass, pre-fix snapshot",
    file: "products/broker-os/poc-v2/critic-2026-10-31.md",
  },
  {
    date: "2026-10-31",
    scope: "Phase 2, pre-fix snapshot",
    file: "products/broker-os/poc-v2/critic-2026-10-31-phase2.md",
  },
  {
    date: "2026-11-02",
    scope: "Third pass, pre-fix snapshot",
    file: "products/broker-os/poc-v3/critic-2026-11-02.md",
  },
];

const f = (
  id: string,
  sev: CriticFinding["sev"],
  state: CriticFinding["state"],
  text: string,
): CriticFinding => ({ id, sev, state, text });

export const CRITIC_BY_FEATURE: Record<string, CriticFinding[]> = {
  "onb-template": [
    f(
      "N22",
      "minor",
      "accepted",
      "Required checklist steps apply to in-flight deals at once (unlike onboarding template edits). 'All deals' chip fixed.",
    ),
  ],
  community: [
    f(
      "N21",
      "minor",
      "accepted",
      "Community switch is a demo setting like the others; channel now validated.",
    ),
  ],
  "cda-generation": [
    f(
      "N20",
      "minor",
      "open",
      "Contributions are listed but don't change the agent net shown (Back Office calculates).",
    ),
  ],
  "review-thread": [f("N17", "minor", "fixed", "Trace route pointed at the wrong deal.")],
  "hr-notes": [
    f(
      "N14",
      "major",
      "fixed",
      "'Shared with the agent' notes were never shown to the agent. Now on the agent's Home.",
    ),
  ],
  "broker-checklist": [
    f(
      "N9",
      "major",
      "fixed",
      "Checklist could be unticked after submission and filing ignored it; seed contradicted the rule.",
    ),
  ],
  "pre-review": [
    f(
      "N8",
      "blocker",
      "fixed",
      "Pre-review, bulk approve and CDA generation were 'grounded' on one internal source plus counts. Downgraded to partial.",
    ),
    f("N19", "minor", "fixed", "'Resubmitted' chip fired on any comment."),
  ],
  "offboard-deals": [
    f(
      "N7",
      "blocker",
      "fixed",
      "Released deals could be advanced back into the queue and stayed in lists. Writes refused; hidden from the pipeline.",
    ),
    f(
      "N23",
      "minor",
      "accepted",
      "'Agent closes it here' leaves the deal on an inactive agent; limited login is not built (labelled).",
    ),
  ],
  "closing-check": [
    f(
      "N6",
      "blocker",
      "fixed",
      "Loose documents (the seeded amendment) couldn't be opened or rejected. 'Other documents' on both pages, deep link from the queue.",
    ),
    f(
      "N11",
      "major",
      "fixed",
      "A bad date cleared the question silently; a second amendment duplicated the change request.",
    ),
    f("N12", "major", "fixed", "changeClosingDate and other deal writes had no actor check."),
    f(
      "N18",
      "minor",
      "open",
      "'No, same date' still leaves the 'Amendment to Extend Closing Date' item switched on.",
    ),
  ],
  "dual-agency": [
    f(
      "N5",
      "blocker",
      "fixed",
      "The in-house pair was never seeded and 'volume counted once' wasn't built. Seeded explicitly; copy now says it's unknown.",
    ),
    f(
      "N13",
      "major",
      "fixed",
      "Linking didn't check address or existing links; unlink only checked one office.",
    ),
  ],
  "associate-reports": [
    f(
      "N4",
      "blocker",
      "fixed",
      "Licence funding block was banner text only, with no way to record a renewal. Enforced in funding; staff record renewals.",
    ),
    f(
      "N16",
      "minor",
      "fixed",
      "Recently active agents showed as quiet; withdrawn recruits showed as onboarding.",
    ),
  ],
  "file-lock": [
    f(
      "N2",
      "blocker",
      "fixed",
      "A deal approved before closing could never be filed: post-closing docs couldn't be uploaded or reviewed. Fixed, with a regression test.",
    ),
    f(
      "N3",
      "blocker",
      "fixed",
      "Filed files still took price, date, exemption and status changes. One writable() guard on every deal write.",
    ),
  ],
  "bulk-approve": [
    f(
      "N1",
      "blocker",
      "fixed",
      "Bulk approve acted on selections no longer on screen. Now only visible rows; selection clears when filters change.",
    ),
    f(
      "N10",
      "major",
      "fixed",
      "Tab count ignored the office filter and the queue hid the office picker. Same predicate now; picker in the queue.",
    ),
  ],
  "training-gates": [
    f(
      "P1",
      "blocker",
      "fixed",
      "Listing gate bypassed via personal context or answering No. Now brokerage-owned and held for compliance.",
    ),
    f(
      "P2",
      "major",
      "accepted",
      "Only agents onboarded through Broker OS have gates; migrated agents need a training import.",
    ),

    f(
      "C1",
      "blocker",
      "fixed",
      "Gates claimed enforcement but nothing read them. Now checked at submission.",
    ),
    f(
      "C9",
      "major",
      "fixed",
      "Gates vanished after activation. Activation now creates the agent record.",
    ),
    f(
      "K2a",
      "blocker",
      "fixed",
      "Answering No cleared the gate. Now logged and sent to compliance.",
    ),
    f("K2b", "blocker", "fixed", "One click completed a course. Staff now verify training."),
    f(
      "K2c",
      "blocker",
      "fixed",
      "Phase 2: Publish listing is blocked too. Direct MLS listing can't be stopped (labelled).",
    ),
  ],
  "onboarding-packet": [
    f("C2", "blocker", "fixed", "Build-new steps turned green. Now 'Not built'."),
    f("C3", "major", "fixed", "Headline ask wasn't the headline flow."),
    f(
      "K7",
      "major",
      "fixed",
      "Packet ran last; duplicate fee step. Packet now goes with the invitation.",
    ),
    f("C4", "major", "fixed", "Four capability labels were wrong."),
    f(
      "C14",
      "minor",
      "open",
      "Aspen's draft is a timestamp, not derived content. Plan now follows the Back Office setting.",
    ),
    f("C7", "major", "fixed", "Phase 2: offboarding plan for active agents."),
    f(
      "C10",
      "major",
      "fixed",
      "Phase 2: brokerage and office items are editable; state defaults locked.",
    ),
    f("C11", "minor", "open", "'Waiting on' shows one party when both owe work."),
  ],
  "onboarding-scope": [
    f(
      "P3",
      "blocker",
      "fixed",
      "Anyone could complete a recruit's items, including the W-9. Now the recruit, or staff with rights.",
    ),
    f(
      "P12",
      "minor",
      "fixed",
      "Compliance saw commission plans in headers and the agents table. Hidden (UI only).",
    ),
    f("P15", "minor", "fixed", "Offboarded people could still act and see banners."),

    f("C6", "major", "fixed", "No office scoping in onboarding."),
    f(
      "K3",
      "major",
      "fixed",
      "Most writes had no permission check. Guards now live in actions.ts.",
    ),
    f("K4", "major", "fixed", "Funding, filing and invites weren't office-scoped."),
    f(
      "K4b",
      "major",
      "fixed",
      "Phase 2: tax and pay documents are managers-only, enforced in actions.",
    ),
    f(
      "C5",
      "major",
      "fixed",
      "Recruits saw Transact before setup. Nav is limited until activation.",
    ),
    f("C8", "major", "fixed", "Corrections dropped when the recruit had no login."),
    f("C12", "minor", "fixed", "Duplicate email and past start dates were accepted."),
    f("C13", "minor", "fixed", "Agent-owned items were credited to staff."),
  ],
  "signlink-intake": [
    f(
      "K14",
      "minor",
      "fixed",
      "Accepting an applicant routed no task. The sponsor now gets one (plan still defaults).",
    ),
  ],
  "two-tier-review": [f("K11", "minor", "fixed", "Broker task stayed open after final approval.")],
  "field-locks": [
    f(
      "K10",
      "major",
      "fixed",
      "No validation, wrong task closing, hard-coded Austin routing, CDA not told.",
    ),
  ],
  "funding-cda": [
    f(
      "K6",
      "major",
      "fixed",
      "Page calculated pay while saying it doesn't; late table funding not flagged.",
    ),
    f(
      "K15b",
      "minor",
      "accepted",
      "The CDA is both an agent upload rule and a Back Office output.",
    ),
  ],
  "qbo-sync": [f("K6b", "major", "fixed", "QuickBooks steps weren't labelled not built.")],
  "ai-metering": [f("K8", "major", "fixed", "Every upload ran AI and charged the meter.")],
  "guided-intake": [
    f("K5", "major", "fixed", "Trace statuses, classes and locators were too generous. Corrected."),
    f(
      "K9",
      "major",
      "fixed",
      "Turning the licence off stripped rules from in-flight deals (D4). Deals now finish strict.",
    ),
  ],
  offboarding: [
    f(
      "P4",
      "major",
      "fixed",
      "Receiving agent wasn't validated (nobody, self, broker, someone leaving).",
    ),
    f("P5", "major", "fixed", "Unwired seat and roster steps showed done. Now manual ticks."),
    f(
      "P6",
      "major",
      "fixed",
      "Deals in review moved to a new agent, changing who gets paid. They now stay; broker decides.",
    ),
    f("P11", "minor", "fixed", "Trace didn't say this is parity with Workspace terminate."),
  ],
  "home-banner": [
    f("P7", "major", "fixed", "Office managers could pause any campaign."),
    f(
      "P8",
      "major",
      "fixed",
      "Impressions inflated on every load and by staff. Now once per agent per day.",
    ),
    f(
      "P9",
      "major",
      "accepted",
      "Slot sat above must-acknowledge notices. Dan chose the top (Oct 31): kept compact, agents only, notices stay first in Needs your attention.",
    ),
    f(
      "P10",
      "major",
      "fixed",
      "Trace overstated support (D5) and didn't flag sponsored content as post-MVP.",
    ),
    f("P14", "minor", "fixed", "Banners accepted empty audiences, bad dates, unnamed vendors."),
    f(
      "P8b",
      "minor",
      "accepted",
      "Counting happens in the browser in this prototype; production counts on the server.",
    ),
  ],
  "office-reports": [
    f("K12", "minor", "fixed", "Turnaround showed 0.0d; staff-hours claim overstated."),
  ],
  "version-flip": [
    f(
      "N15",
      "major",
      "fixed",
      "New tests missed the failing paths and two were vacuous. Rewritten; 34 tests.",
    ),
    f(
      "N24",
      "minor",
      "accepted",
      "Learning view counts findings linked to features; phase 1/2 split for older features is a heuristic.",
    ),

    f("P16", "minor", "fixed", "Tests missed the P1-P8 holes. Added as regression tests."),

    f(
      "K1",
      "blocker",
      "fixed",
      "This page claimed 8 of 8 critic findings fixed. Now lists all of them honestly.",
    ),
    f("K13", "minor", "accepted", "First pass has its own demo data, so deal numbers differ."),
    f("K16", "minor", "fixed", "Phase 2: domain tests (npm test)."),
    f("C15", "minor", "open", "Accessibility and testability gaps remain."),
  ],
};
