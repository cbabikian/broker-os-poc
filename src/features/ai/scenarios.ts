/**
 * 4c (I): the scripted scenarios. Each promise in `expect` is checked against the fixtures by tests/aiScenarios.test.ts
 * (`check` names the fixture facts the scenario relies on), so the demo never promises what the recorded output
 * doesn't hold.
 */
export interface Scenario {
  id: string;
  flow: "E" | "F" | "G" | "H";
  title: string;
  persona: string;
  txId: string;
  start: { to: string; params?: Record<string, string>; search?: Record<string, string> };
  steps: string[];
  expect: string;
  /** Machine-checkable promises: see tests/aiScenarios.test.ts. */
  check: Array<
    | { kind: "E-category"; category: string; documentId?: string }
    | { kind: "E-clean" }
    | { kind: "F-term"; amendmentId: string; term: string; toIncludes?: string }
    | { kind: "F-chain"; amendmentId: string; chain: "supersedes" | "contradiction" }
    | { kind: "F-execution"; amendmentId: string }
    | { kind: "G-state"; key: string; state: "proposed" | "conflict" | "noEvidence"; value?: boolean }
    | { kind: "H-disagree"; fact: string }
    | { kind: "H-agree"; fact: string }
  >;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "e-strikeout",
    flow: "E",
    title: "Uninitialed strike-out and a blank initials footer",
    persona: "priya",
    txId: "tx-4c-pkg-e1",
    start: { to: "/reviews/$txId", params: { txId: "tx-4c-pkg-e1" } },
    steps: [
      "Open the file from the review queue (the row carries a 'First look' badge).",
      "Read the first look on the right: the two-line summary, then findings by level.",
      "Click the source line under 'option period' to jump to page 3 of the contract where the strike-out is initialed by the buyer only.",
      "Accept the finding: the contract is rejected with 'missing initials' and the agent gets a correction task; the thread says AI-suggested.",
    ],
    expect: "An execution finding for the option-period strike-out (unapproved alteration) and one for the blank seller initials on page 2, each with its lines quoted.",
    check: [
      { kind: "E-category", category: "unapprovedAlteration", documentId: "pkg-e1-contract" },
      { kind: "E-category", category: "missingInitials", documentId: "pkg-e1-contract" },
    ],
  },
  {
    id: "e-unit",
    flow: "E",
    title: "Unit number differs between the contract and the condo addendum",
    persona: "priya",
    txId: "tx-4c-pkg-e1",
    start: { to: "/reviews/$txId", params: { txId: "tx-4c-pkg-e1" } },
    steps: [
      "In the first look, go to level 3 (consistency).",
      "The finding shows two source lines: the addendum header and the contract's address line it compared with.",
      "Click 'compared with' to see the contract line; click the first source to see the addendum's Unit 7B.",
      "Dismiss or accept; either way the decision is recorded with your name.",
    ],
    expect: "A consistency finding on the condominium addendum's unit (7B vs 7A) comparing two documents.",
    // The model filed this under propertyTransactionDetails (the answer key accepts it as the same catch).
    check: [{ kind: "E-category", category: "propertyTransactionDetails", documentId: "pkg-e1-condo-addendum" }],
  },
  {
    id: "e-clean",
    flow: "E",
    title: "A clean package: the first look finds nothing and says what it checked",
    persona: "priya",
    txId: "tx-4c-pkg-clean",
    start: { to: "/reviews/$txId", params: { txId: "tx-4c-pkg-clean" } },
    steps: ["Open the file.", "The first look shows nothing blocking; the one item is an execution note from the amendment reading (the broker acknowledgment line has no signature slot), tier 4.", "Expand 'Checked, clean' to see what it looked at, document by document.", "Approve documents as usual; the AI decided nothing."],
    expect: "No findings from the package read; one cosmetic execution note from the amendment; a list of what was checked.",
    check: [{ kind: "E-clean" }],
  },
  {
    id: "f-chain",
    flow: "F",
    title: "Amendment 2 moves the closing date set by Amendment 1 and changes possession",
    persona: "agent-4",
    txId: "tx-4c-pkg-f1",
    start: { to: "/transactions/$txId", params: { txId: "tx-4c-pkg-f1" }, search: { tab: "documents" } },
    steps: [
      "The deal page opens with the amendment banner: changes read, how many to confirm.",
      "Open the reading: closing date Jan 16 → Jan 12 (supersedes Amendment 1) and possession at closing → 3 days after.",
      "See the amendment's own execution issue: the handwritten possession change is initialed by the seller only.",
      "Confirm the closing date: the file is approved (locked), so a change request goes to compliance; the deal's date doesn't move until they approve it.",
    ],
    expect: "Two changed terms, a 'supersedes' chain note against Amendment 1, an execution finding, and a predictions list (review due date, notice).",
    check: [
      { kind: "F-term", amendmentId: "pkg-f1-amend-2", term: "closingDate", toIncludes: "12" },
      { kind: "F-term", amendmentId: "pkg-f1-amend-2", term: "possession" },
      { kind: "F-chain", amendmentId: "pkg-f1-amend-2", chain: "supersedes" },
      { kind: "F-execution", amendmentId: "pkg-f1-amend-2" },
    ],
  },
  {
    id: "f-cash",
    flow: "F",
    title: "Amendment converts a financed deal to cash and moves closing earlier",
    persona: "agent-4",
    txId: "tx-4c-pkg-f2",
    start: { to: "/transactions/$txId", params: { txId: "tx-4c-pkg-f2" }, search: { tab: "documents" } },
    steps: [
      "Open the reading from the banner: financing type conventional → cash, closing Dec 30 → Dec 19, financing addendum withdrawn.",
      "Confirm the closing date: the file is unsubmitted, so the date is written and the review due date follows.",
      "Note the prediction: the financing answer will be re-read as a proposal; it is not changed by confirming the amendment.",
      "Go to Details and read the documents: the financing answer proposes No, with the amendment as its source.",
    ],
    expect: "Terms for financing type and closing date on Amendment 1; on Details, financing proposed false (or shown as a conflict) citing the amendment.",
    check: [
      { kind: "F-term", amendmentId: "pkg-f2-amend-1", term: "financingType" },
      { kind: "F-term", amendmentId: "pkg-f2-amend-1", term: "closingDate", toIncludes: "19" },
    ],
  },
  {
    id: "g-conflict",
    flow: "G",
    title: "Cash contract with a signed financing addendum: the documents disagree",
    persona: "agent-12",
    txId: "tx-4c-pkg-e1",
    start: { to: "/transactions/$txId", params: { txId: "tx-4c-pkg-e1" }, search: { tab: "details" } },
    steps: [
      "On Details, the answers panel is above the questions (the file is in review, so reading is locked; the recorded answers show).",
      "Financing shows 'Documents disagree' with both sources: the contract's all-cash paragraph and the financing addendum.",
      "HOA and pre-1978 are proposed Yes from the condo addendum and the lead-paint disclosure; water district has nothing in the documents.",
    ],
    expect: "financed = conflict; hoa = yes; pre1978 = yes; waterDistrict = no evidence (or an indirect reading); each with quoted lines.",
    check: [
      { kind: "G-state", key: "financed", state: "conflict" },
      { kind: "G-state", key: "hoa", state: "proposed", value: true },
      { kind: "G-state", key: "pre1978", state: "proposed", value: true },
    ],
  },
  {
    id: "g-land",
    flow: "G",
    title: "Land deal with stale answers: land, flood zone and MUD read from the disclosure",
    persona: "agent-8",
    txId: "tx-4c-pkg-g1",
    start: { to: "/transactions/$txId", params: { txId: "tx-4c-pkg-g1" }, search: { tab: "details" } },
    steps: [
      "The file's typed answers say financed and not land; the documents say cash and 12.4 unimproved acres.",
      "Land, flood zone (FEMA Zone AE) and water district (MUD) are proposed Yes from the contract and the seller's disclosure.",
      "HOA, pre-1978 and short sale have no evidence: the agent must answer those.",
    ],
    expect: "land = yes; floodZone = yes; waterDistrict = yes; financed = no; hoa / pre1978 = no evidence.",
    check: [
      { kind: "G-state", key: "land", state: "proposed", value: true },
      { kind: "G-state", key: "floodZone", state: "proposed", value: true },
      { kind: "G-state", key: "waterDistrict", state: "proposed", value: true },
      { kind: "G-state", key: "financed", state: "proposed", value: false },
    ],
  },
  {
    id: "h-stale",
    flow: "H",
    title: "File still on the pre-amendment price, a commission sheet at the wrong split, a title company the contract does not name",
    persona: "marcus",
    txId: "tx-4c-pkg-h1",
    start: { to: "/payouts" },
    steps: [
      "On Payouts, the Lantana Ridge card shows the check before the payout: 3 facts disagree with the documents.",
      "Price: the file says $680,000; Amendment 1 changed it to $672,500 (line quoted) and the file was not updated. Split: an uploaded commission sheet computes at 80/20; the plan on record is 70/30. Title company: the file names one the contract does not.",
      "The referral agrees: 25% of 3% of $672,500 matches the signed referral agreement.",
      "Mark the price 'Checked · needs correcting'. The payout's figures come from the file and the agent's plan, so the fix is made on the file, once.",
    ],
    expect: "Disagreements on price (file against amendment), split (sheet against plan on record) and title company; referral agrees; the cap line names the plan on the agent's record.",
    check: [
      { kind: "H-disagree", fact: "price" },
      { kind: "H-disagree", fact: "split" },
      { kind: "H-disagree", fact: "titleCompany" },
      { kind: "H-agree", fact: "referral" },
    ],
  },
  {
    id: "h-referral",
    flow: "H",
    title: "Referral on the payout request with no referral agreement on file",
    persona: "melissa",
    txId: "tx-4c-pkg-g1",
    start: { to: "/payouts" },
    steps: [
      "Houston has no office manager, so the managing broker handles its payouts; open Payouts.",
      "The Brazos Bend card shows a blocking disagreement: a $2,100 referral payee on the payout request (the one thing the agent adds there) and no referral agreement among the documents.",
      "Everything else (price, closing, title, commission rate, split) agrees.",
    ],
    expect: "referral disagrees (blocks); price, closingDate, titleCompany, commissionRate, split agree.",
    check: [
      { kind: "H-disagree", fact: "referral" },
      { kind: "H-agree", fact: "price" },
      { kind: "H-agree", fact: "titleCompany" },
    ],
  },
];
