import { enrichPhase3 } from "./seed.p3";
import { enrichPhase4a } from "./seed.4a";
import { enrichLab } from "./seed.lab";
import { enrichPhase4b } from "./seed.4b";
import { enrichPhase4c } from "./seed.4c";
import { enrichPhase5 } from "./seed.5";
import { enrichPhase6 } from "./seed.6";
import { enrichPhase7 } from "./seed.7";
import { enrichPhase8 } from "./seed.8";
import { enrichPhase9 } from "./seed.9";
import { TX_STATE_DEFAULTS } from "./rules.tx";
import { buildOffboardPlan, seedRecruits, templateById } from "./onboarding";
import type {
  AppData,
  CalendarEvent,
  ConditionKey,
  DocFile,
  Notice,
  Office,
  Person,
  Phase,
  ReviewLane,
  RuleItem,
  Side,
  StageState,
  Task,
  Transaction,
  TxType,
} from "./types";

/**
 * Deterministic demo data for Summit Realty Group (fictional). Same output every reset.
 * "Today" is fixed so dates, overdue flags and closings always read the same.
 */
export const DEMO_NOW = "2026-10-28T09:00:00";
const day = (offset: number, hour = 17) => {
  const d = new Date(DEMO_NOW);
  d.setDate(d.getDate() + offset);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export const OFFICES: Office[] = [
  { id: "aus", name: "Austin Central", city: "Austin", code: "AUS" },
  { id: "sat", name: "San Antonio North", city: "San Antonio", code: "SAT" },
  { id: "hou", name: "Houston Galleria", city: "Houston", code: "HOU" },
];

const initials = (n: string) =>
  n
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);
const person = (
  id: string,
  name: string,
  role: Person["role"],
  title: string,
  officeId: string,
  plan?: string,
): Person => ({
  id,
  name,
  initials: initials(name),
  role,
  title,
  officeId,
  email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@summitrealty.example`,
  ...(plan ? { plan } : {}),
});

const STAFF: Person[] = [
  person("melissa", "Melissa Davis", "broker", "Managing Broker", "aus"),
  person("priya", "Priya Shah", "reviewer", "Compliance Reviewer", "aus"),
  person("marcus", "Marcus Lee", "office_manager", "Office Manager · Payouts", "aus"),
  person("dana", "Dana Whitfield", "tc", "Transaction Coordinator", "aus"),
  person("tomas", "Tomás Rivera", "reviewer", "Compliance Reviewer", "hou"),
  person("grace", "Grace Kim", "office_manager", "Office Manager", "sat"),
];

const AGENT_NAMES = [
  "Jordan Ellis",
  "Skye Patel",
  "Michael Torres",
  "Avery Brooks",
  "Hannah Cole",
  "Luis Moreno",
  "Rachel Nguyen",
  "Owen Carter",
  "Bianca Ruiz",
  "Caleb Price",
  "Nadia Haddad",
  "Ethan Kim",
  "Sofia Delgado",
  "Wyatt Green",
  "Imani Johnson",
  "Grant Fowler",
  "Lena Fischer",
  "Mateo Vargas",
];
const PLANS = ["70/30 split", "80/20 split", "90/10 cap", "100% + fee"];
const AGENTS: Person[] = AGENT_NAMES.map((n, i) =>
  person(
    i === 0 ? "jordan" : `agent-${i}`,
    n,
    "agent",
    "Agent",
    OFFICES[i % 3]!.id,
    PLANS[i % PLANS.length],
  ),
);

/** A new agent mid-onboarding. Has a login (invitation accepted) but is not active yet. */
const RECRUIT_LOGIN = person(
  "ava",
  "Ava Mitchell",
  "agent",
  "Agent · onboarding",
  "aus",
  "70/30 split",
);

/** Activated last week through Broker OS onboarding; her training record follows her. */
const NEW_AGENT = person("farah", "Farah Siddiqui", "agent", "Agent", "sat", "90/10 cap");

export const PEOPLE: Person[] = [...STAFF, ...AGENTS, RECRUIT_LOGIN, NEW_AGENT];

const STREETS = [
  "Ivy Bend Ln",
  "Cedar Bend Dr",
  "Maple Ridge Ln",
  "Sunset Blvd",
  "River View Ct",
  "Oak Meadow Dr",
  "Bluebonnet Way",
  "Pecan Hollow",
  "Live Oak St",
  "Mesquite Trl",
  "Lantana Pass",
  "Hill Country Dr",
  "Barton Creek Blvd",
  "Shoal Creek Rd",
  "Westheimer Rd",
  "Memorial Dr",
  "Alamo Heights Ave",
  "Stone Oak Pkwy",
];
const CITY: Record<string, string> = {
  aus: "Austin, TX",
  sat: "San Antonio, TX",
  hou: "Houston, TX",
};
const CLIENTS = [
  "Brenda Buyer",
  "Sally Sellers",
  "The Nguyen Family",
  "Carlos & Ana Reyes",
  "Priscilla Hart",
  "Devon Shaw",
  "Kim & Lee Park",
  "Arthur Bell",
  "Monica Vance",
  "Theo Grant",
];

const stagesFor = (done: number, by = "priya"): StageState[] =>
  (["approval", "confirmation", "funding", "filing"] as const).map((id, i) => ({
    id,
    done: i < done,
    ...(i < done ? { by: i >= 2 ? "marcus" : by, at: day(-3 + i, 11) } : {}),
  }));

interface Spec {
  type: TxType;
  side: Side;
  phase: Phase;
  lane: ReviewLane;
  stagesDone?: number;
  status?: Transaction["status"];
  docFill: number; // share of due items with a document
  deny?: number; // denied docs
  scenario?: string;
  agentId?: string;
  conditions?: Partial<Record<ConditionKey, boolean>>;
  closingIn?: number;
  fundingType?: Transaction["fundingType"];
  exemptionRequested?: boolean;
}

/** Hand-built scenario deals first, then generated volume. */
const SCENARIOS: Spec[] = [
  {
    scenario: "Clean file ready for review",
    agentId: "jordan",
    type: "sale",
    side: "buyer",
    phase: "pre_closing",
    lane: "pending_review",
    docFill: 1,
    closingIn: 2,
    fundingType: "table",
    conditions: { financed: true, coopBroker: true },
  },
  {
    scenario: "Missing required document blocks submission",
    agentId: "jordan",
    type: "sale",
    side: "seller",
    phase: "pre_closing",
    lane: "submission_required",
    docFill: 0.6,
    closingIn: 5,
    fundingType: "standard",
    conditions: { financed: true, hoa: true, pre1978: true },
  },
  {
    scenario: "Exemption requested on a conditional item",
    agentId: "agent-1",
    type: "sale",
    side: "buyer",
    phase: "pre_closing",
    lane: "pending_review",
    docFill: 1,
    closingIn: 3,
    fundingType: "standard",
    exemptionRequested: true,
    conditions: { financed: true, floodZone: true },
  },
  {
    scenario: "Amendment changed the closing date",
    agentId: "jordan",
    type: "sale",
    side: "buyer",
    phase: "contract",
    lane: "none",
    docFill: 1,
    closingIn: 9,
    fundingType: "table",
    conditions: { financed: true, closingExtended: true },
  },
  {
    scenario: "Deal fell through: termination paperwork",
    agentId: "agent-2",
    type: "sale",
    side: "buyer",
    phase: "contract",
    lane: "submission_required",
    status: "fell_through",
    docFill: 0.5,
    conditions: { financed: true },
  },
  {
    scenario: "Returned to agent for corrections",
    agentId: "jordan",
    type: "sale",
    side: "seller",
    phase: "pre_closing",
    lane: "needs_correction",
    docFill: 1,
    deny: 1,
    closingIn: 4,
    fundingType: "standard",
    conditions: { financed: true },
  },
  {
    scenario: "Approved, waiting on payout",
    agentId: "agent-3",
    type: "sale",
    side: "buyer",
    phase: "post_closing",
    lane: "approved",
    stagesDone: 2,
    docFill: 1,
    closingIn: -1,
    fundingType: "table",
    conditions: { financed: true },
  },
  {
    scenario: "Preliminary review done, waiting on broker approval",
    agentId: "agent-5",
    type: "sale",
    side: "seller",
    phase: "pre_closing",
    lane: "pending_review",
    docFill: 1,
    closingIn: 2,
    fundingType: "table",
    conditions: { financed: true },
  },
  {
    scenario: "Price change requested on a locked file",
    agentId: "jordan",
    type: "sale",
    side: "buyer",
    phase: "pre_closing",
    lane: "pending_review",
    docFill: 1,
    closingIn: 8,
    fundingType: "standard",
    conditions: { financed: true },
  },
  {
    scenario: "Training gate blocks a manufactured-home listing",
    agentId: "farah",
    type: "sale",
    side: "seller",
    phase: "pre_closing",
    lane: "submission_required",
    docFill: 1,
    closingIn: 6,
    fundingType: "standard",
    conditions: { financed: true, manufactured: true },
  },
  {
    scenario: "New manufactured-home listing waiting on training",
    agentId: "farah",
    type: "sale",
    side: "seller",
    phase: "start",
    lane: "none",
    docFill: 1,
    fundingType: "standard",
    conditions: { manufactured: true },
  },
  {
    scenario: "Lease ready for review",
    agentId: "agent-4",
    type: "lease",
    side: "tenant",
    phase: "pre_closing",
    lane: "pending_review",
    docFill: 1,
    closingIn: 1,
    fundingType: "standard",
    conditions: { coopBroker: true },
  },
];

function generated(r: () => number): Spec[] {
  const out: Spec[] = [];
  const mix: Array<[Phase, ReviewLane, number]> = [
    ["start", "none", 6],
    ["contract", "none", 9],
    ["pre_closing", "submission_required", 5],
    ["pre_closing", "pending_review", 6],
    ["pre_closing", "needs_correction", 2],
    ["post_closing", "approved", 4],
  ];
  for (const [phase, lane, n] of mix) {
    for (let i = 0; i < n; i++) {
      const lease = r() < 0.2;
      const side: Side = lease
        ? r() < 0.5
          ? "tenant"
          : "landlord"
        : r() < 0.55
          ? "buyer"
          : "seller";
      out.push({
        type: lease ? "lease" : "sale",
        side,
        phase,
        lane,
        docFill:
          lane === "none" ? 0.4 + r() * 0.5 : lane === "submission_required" ? 0.7 + r() * 0.3 : 1,
        ...(lane === "needs_correction" ? { deny: 1 } : {}),
        ...(lane === "approved" ? { stagesDone: 1 + Math.floor(r() * 4) } : {}),
        closingIn:
          phase === "post_closing"
            ? -Math.floor(r() * 6)
            : phase === "pre_closing"
              ? 1 + Math.floor(r() * 8)
              : 10 + Math.floor(r() * 40),
        fundingType: r() < 0.6 ? "table" : "standard",
        conditions: {
          financed: !lease && r() < 0.8,
          hoa: r() < 0.35,
          pre1978: r() < 0.25,
          floodZone: r() < 0.15,
          coopBroker: r() < 0.5,
          waterDistrict: !lease && r() < 0.2,
        },
      });
    }
  }
  return out;
}

export const BROKERAGE_RULES: RuleItem[] = [
  {
    id: "br-001",
    title: "Summit Wire Fraud Advisory (signed)",
    txType: "sale",
    side: "buyer",
    phase: "contract",
    level: "required",
    docType: "Collateral",
    exemptible: false,
    source: "brokerage",
  },
  {
    id: "br-002",
    title: "Summit Wire Fraud Advisory (signed)",
    txType: "sale",
    side: "seller",
    phase: "contract",
    level: "required",
    docType: "Collateral",
    exemptible: false,
    source: "brokerage",
  },
  {
    id: "br-003",
    title: "Commission Disbursement Authorization",
    txType: "sale",
    side: "buyer",
    phase: "pre_closing",
    level: "required",
    docType: "Payouts",
    exemptible: false,
    source: "brokerage",
  },
  {
    id: "br-004",
    title: "Commission Disbursement Authorization",
    txType: "sale",
    side: "seller",
    phase: "pre_closing",
    level: "required",
    docType: "Payouts",
    exemptible: false,
    source: "brokerage",
  },
];

const docName = (title: string) =>
  `${title
    .replace(/\(.*?\)/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")}.pdf`;

const AI_FINDINGS = [
  { title: "Missing initials", detail: "Buyer initials are missing at the bottom of this page." },
  {
    title: "Unsigned party",
    detail: "Seller 2 has not signed. All parties named on page 1 must sign.",
  },
  {
    title: "Date mismatch",
    detail: "Closing date on page 1 differs from the closing date in the deal details.",
  },
  { title: "Blank field", detail: "Option fee amount is blank in paragraph 5." },
];

export function buildSeed(): AppData {
  const r = rng(20261028);
  const specs = [...SCENARIOS, ...generated(r)];
  const transactions: Transaction[] = [];
  const documents: DocFile[] = [];
  const tasks: Task[] = [];
  let docSeq = 0;

  specs.forEach((s, i) => {
    const agent = s.agentId
      ? PEOPLE.find((p) => p.id === s.agentId)!
      : AGENTS[1 + Math.floor(r() * (AGENTS.length - 1))]!;
    const id = `tx-${String(i + 1).padStart(3, "0")}`;
    const price =
      s.type === "lease"
        ? 1800 + Math.round(r() * 30) * 100
        : 280000 + Math.round(r() * 90) * 10000;
    const closing = s.closingIn !== undefined ? day(s.closingIn, 10) : undefined;
    const tx: Transaction = {
      id,
      ref: `${agent.officeId.toUpperCase()}-26-${String(140 + i).padStart(4, "0")}`,
      address: `${100 + Math.floor(r() * 9800)} ${STREETS[i % STREETS.length]}`,
      city: CITY[agent.officeId]!,
      type: s.type,
      side: s.side,
      officeId: agent.officeId,
      agentId: agent.id,
      phase: s.phase,
      status: s.status ?? (s.phase === "post_closing" ? "closed" : "active"),
      price,
      commissionPct: s.type === "lease" ? 50 : 3,
      listDate: day(-60 - Math.floor(r() * 40), 9),
      ...(s.phase !== "start" ? { contractDate: day(-25 - Math.floor(r() * 10), 9) } : {}),
      ...(closing ? { closingDate: closing } : {}),
      conditions: {
        ...(s.conditions ?? {}),
        ...(s.status === "fell_through" ? { fellThrough: true } : {}),
      },
      ...(s.fundingType ? { fundingType: s.fundingType } : {}),
      parties: [
        {
          role:
            s.side === "buyer"
              ? "Buyer"
              : s.side === "seller"
                ? "Seller"
                : s.side === "tenant"
                  ? "Tenant"
                  : "Landlord",
          name: CLIENTS[i % CLIENTS.length]!,
        },
        {
          role: "Co-op Agent",
          name: AGENT_NAMES[(i + 5) % AGENT_NAMES.length]!,
          company: "Lone Star Realty",
        },
        ...(s.type === "sale"
          ? [
              {
                role: "Title" as const,
                name: "Hill Country Title",
                company: "GF# 26-" + (3100 + i),
              },
            ]
          : []),
      ],
      lane: s.lane,
      locked: s.lane === "pending_review",
      ...(s.lane === "pending_review" || s.lane === "needs_correction" || s.lane === "approved"
        ? { submittedAt: day((s.lane === "approved" ? -6 : -1) - Math.floor(r() * 3), 14) }
        : {}),
      stages: stagesFor(s.stagesDone ?? 0),
      exemptions: [],
      changeRequests: [],
      brokerOSAtStart: true,
      ...(s.lane === "pending_review" ? { reviewStep: "preliminary" as const } : {}),
      history: [{ at: day(-40, 9), by: agent.id, text: "Transaction created" }],
      ...(s.scenario ? { scenario: s.scenario } : {}),
    };

    // Documents for rules that are due, filled to the spec's level.
    const rules: RuleItem[] = [...TX_STATE_DEFAULTS, ...BROKERAGE_RULES].filter(
      (rule) =>
        rule.txType === tx.type &&
        rule.side === tx.side &&
        (rule.phase === "termination" || rule.when === "fellThrough"
          ? tx.status === "fell_through"
          : (!rule.when || tx.conditions[rule.when]) &&
            ["start", "contract", "pre_closing", "post_closing"].indexOf(rule.phase) <=
              ["start", "contract", "pre_closing", "post_closing"].indexOf(tx.phase)),
    );
    const required = rules.filter((x) => x.level === "required");
    let denied = s.deny ?? 0;
    required.forEach((rule, k) => {
      const fill = k / Math.max(1, required.length) < s.docFill;
      if (!fill) return;
      if (s.exemptionRequested && rule.exemptible && rule.when) {
        tx.exemptions.push({
          ruleId: rule.id,
          state: "requested",
          reason: "Property is not in a flood zone per survey; form not provided by listing side.",
          requestedBy: agent.id,
        });
        return;
      }
      docSeq++;
      const approved = s.lane === "approved" || (s.lane === "needs_correction" && k > 0);
      const isDenied = denied > 0 && s.lane === "needs_correction" && k === 0;
      if (isDenied) denied--;
      const withAI = docSeq % 3 === 0;
      const findings = withAI
        ? [AI_FINDINGS[docSeq % AI_FINDINGS.length]!].map((f, fi) => ({
            id: `ai-${docSeq}-${fi}`,
            page: 1 + (docSeq % 3),
            ...f,
            box: { x: 12, y: 60 + (docSeq % 4) * 6, w: 40, h: 6 },
          }))
        : [];
      documents.push({
        id: `doc-${docSeq}`,
        txId: tx.id,
        ruleId: rule.id,
        name: docName(rule.title),
        uploadedBy: agent.id,
        uploadedAt: day(-10 + (k % 8), 12),
        pages: 2 + (docSeq % 9),
        review: isDenied ? "denied" : approved ? "approved" : "on_file",
        ...(isDenied
          ? {
              reviewNote:
                "Missing buyer initials on page 3. Please re-upload the fully executed copy.",
              reviewedBy: "priya",
            }
          : {}),
        ...(approved ? { reviewedBy: "priya" } : {}),
        ...(withAI ? { ai: { status: "reviewed" as const, findings } } : {}),
      });
      if (isDenied) {
        tasks.push({
          id: `task-corr-${tx.id}`,
          title: `Correct ${rule.title}`,
          detail: "Missing buyer initials on page 3. Please re-upload the fully executed copy.",
          source: "review",
          assigneeId: agent.id,
          fromId: "priya",
          txId: tx.id,
          ruleId: rule.id,
          due: day(1),
          done: false,
          createdAt: day(-1, 15),
        });
      }
    });
    if (s.scenario === "Amendment changed the closing date") {
      tx.history.push({
        at: day(-2, 10),
        by: agent.id,
        text: "Amendment to Extend Closing Date uploaded",
      });
    }
    if (tx.submittedAt)
      tx.history.push({ at: tx.submittedAt, by: agent.id, text: "Submitted for review" });
    if (tx.side === "seller" && tx.phase !== "start") tx.listingPublishedAt = tx.listDate;
    if (s.scenario === "Preliminary review done, waiting on broker approval") {
      tx.reviewStep = "broker";
      documents
        .filter((d) => d.txId === tx.id)
        .forEach((d) => {
          d.review = "approved";
          d.reviewedBy = "priya";
        });
      tx.history.push({
        at: day(0, 8),
        by: "priya",
        text: "Preliminary review complete. Sent to Melissa Davis for broker approval.",
      });
    }
    if (s.scenario === "Price change requested on a locked file") {
      tx.changeRequests.push({
        id: `cr-${tx.id}`,
        field: "price",
        from: String(tx.price),
        to: String(tx.price - 7500),
        reason: "Repair credit negotiated after inspection (amendment uploaded).",
        by: agent.id,
        at: day(0, 8),
        state: "requested",
      });
      tx.history.push({ at: day(0, 8), by: agent.id, text: "Requested a sale price change" });
    }
    if (s.scenario === "Approved, waiting on payout")
      tx.funding = { requestedAt: day(0, 7), by: agent.id, recipe: "table" };
    transactions.push(tx);
  });

  // Personal, department and phase tasks so the inbox has a realistic mix.
  const base: Array<Omit<Task, "id" | "createdAt" | "done">> = [
    {
      title: "Order home warranty",
      source: "phase",
      assigneeId: "jordan",
      fromId: "jordan",
      txId: "tx-001",
      due: day(0),
    },
    {
      title: "Confirm appraisal with lender",
      source: "phase",
      assigneeId: "jordan",
      fromId: "jordan",
      txId: "tx-002",
      due: day(1),
    },
    {
      title: "Upload updated E&O disclosure",
      source: "notice",
      assigneeId: "jordan",
      fromId: "melissa",
      due: day(-1),
    },
    {
      title: "Prepare listing presentation",
      source: "personal",
      assigneeId: "jordan",
      fromId: "jordan",
      due: day(3),
    },
    {
      title: "Review October payout batch",
      source: "department",
      assigneeId: "marcus",
      fromId: "melissa",
      due: day(0),
    },
    {
      title: "Audit closed files missing Closing Disclosure",
      source: "department",
      assigneeId: "priya",
      fromId: "melissa",
      due: day(2),
    },
    {
      title: "Approve new agent onboarding packet",
      source: "department",
      assigneeId: "melissa",
      fromId: "grace",
      due: day(1),
    },
    {
      title: "Update Q4 policy manual",
      source: "personal",
      assigneeId: "melissa",
      fromId: "melissa",
      due: day(6),
    },
  ];
  base.forEach((t, i) =>
    tasks.push({ ...t, id: `task-${i + 1}`, createdAt: day(-2, 9), done: false }),
  );

  const events: CalendarEvent[] = [
    {
      id: "ev-1",
      title: "Sales meeting",
      start: day(1, 9),
      end: day(1, 10),
      kind: "office",
      officeId: "aus",
      location: "Austin Central · Conference Room A",
    },
    {
      id: "ev-2",
      title: "Contract changes you need to know",
      start: day(2, 10),
      end: day(2, 11),
      kind: "training",
      location: "Zoom",
    },
    {
      id: "ev-3",
      title: "CE: Fair Housing update",
      start: day(4, 13),
      end: day(4, 16),
      kind: "training",
      location: "San Antonio North",
    },
    {
      id: "ev-4",
      title: "Broker OS review workflow walkthrough",
      start: day(7, 11),
      end: day(7, 12),
      kind: "training",
      location: "Zoom",
    },
    {
      id: "ev-5",
      title: "Fall agent mixer",
      start: day(10, 17),
      end: day(10, 19),
      kind: "office",
      officeId: "aus",
      location: "Austin Central",
    },
  ];
  transactions.forEach((tx) => {
    if (tx.closingDate && tx.status === "active")
      events.push({
        id: `ev-close-${tx.id}`,
        title: `Closing · ${tx.address}`,
        start: tx.closingDate,
        kind: "deal",
        txId: tx.id,
        officeId: tx.officeId,
      });
  });

  const notices: Notice[] = [
    {
      id: "n-1",
      title: "New door code for Austin Central",
      body: "The front door code changes Monday. Check your DMs for the new code.",
      fromId: "melissa",
      sentAt: day(-1, 8),
      audience: { officeIds: ["aus"], roles: "all" },
      requireAck: true,
      acks: { priya: day(-1, 9), marcus: day(-1, 9), dana: day(-1, 10) },
    },
    {
      id: "n-2",
      title: "Updated E&O disclosure required",
      body: "Upload the 2027 E&O disclosure to your profile by Nov 1.",
      fromId: "melissa",
      sentAt: day(-3, 8),
      audience: { officeIds: "all", roles: ["agent"] },
      requireAck: true,
      acks: Object.fromEntries(AGENTS.slice(3, 12).map((a) => [a.id, day(-2, 12)])),
    },
    {
      id: "n-3",
      title: "TREC form changes effective Jan 1",
      body: "Three contract forms change. Training on Thursday.",
      fromId: "priya",
      sentAt: day(-5, 8),
      audience: { officeIds: "all", roles: "all" },
      requireAck: false,
      acks: {},
    },
  ];

  // New agents' submitted items route to their sponsor's task inbox.
  const recruits = seedRecruits(DEMO_NOW, (id) => OFFICES.find((o) => o.id === id)?.name ?? id);
  for (const r of recruits.filter((x) => x.status === "open"))
    for (const item of r.items.filter((i) => i.state === "submitted")) {
      const tpl = templateById(item.templateId);
      if (!tpl || tpl.owner !== "recruit") continue;
      tasks.push({
        id: `task-onb-${r.id}-${tpl.id}`,
        title: `Review ${tpl.title} for ${r.name}`,
        detail: "New agent onboarding",
        source: "onboarding",
        assigneeId: r.sponsorId,
        fromId: r.personId ?? r.sponsorId,
        recruitId: r.id,
        ruleId: tpl.id,
        due: day(0),
        done: false,
        createdAt: item.at ?? DEMO_NOW,
      });
    }

  return enrichPhase9(enrichPhase8(enrichPhase7(enrichPhase6(enrichPhase5(enrichPhase4c(enrichPhase4b(enrichLab(enrichPhase4a(enrichPhase3({
    version: 6,
    now: DEMO_NOW,
    offices: OFFICES,
    people: PEOPLE,
    transactions,
    documents,
    brokerageRules: BROKERAGE_RULES,
    tasks,
    events,
    notices,
    settings: {
      submitMode: "block",
      backOffice: true,
      reviewTiers: 2,
      vendorPromos: true,
      lonewolfPromos: true,
      cdaAgentCopy: "watermarked",
      community: false,
      communityFeed: false,
    },
    brokerChecklist: [],
    mlsListings: [],
    posts: [],
    licenses: { brokerOS: true, aiReview: true },
    aiReviewsUsed: 37,
    recruits,
    onbTemplate: { custom: [], retired: [] },
    offboardings: [
      {
        id: "off-1",
        personId: "agent-7",
        officeId: "sat",
        reason: "Joining another brokerage",
        lastDay: day(5),
        reassignTo: "agent-4",
        startedBy: "grace",
        startedAt: day(-1, 11),
        status: "open",
        steps: buildOffboardPlan(true),
        history: [
          { at: day(-1, 11), by: "grace", text: "Started offboarding: Joining another brokerage" },
        ],
      },
    ],
    promos: [
      {
        id: "pr-1",
        kicker: "Closing gifts · this quarter",
        image: "/banners/banner-1.jpg",
        source: "vendor",
        sponsor: "Hill Country Title",
        title: "Closing gift bags on us",
        body: "Hill Country Title covers branded closing gifts for every Summit buyer this quarter.",
        cta: "Order gift bags",
        audience: { officeIds: "all", roles: ["agent"] },
        start: day(-20),
        end: day(40),
        createdBy: "melissa",
        impressions: 1840,
        clicks: 37,
      },
      {
        id: "pr-2",
        kicker: "Houston clients · moving",
        image: "/banners/banner-3.jpg",
        source: "vendor",
        sponsor: "Two Guys Moving Co.",
        title: "10% off moves for Summit clients",
        body: "Houston-area clients get 10% off local moves booked through Summit.",
        cta: "Get the referral code",
        audience: { officeIds: ["hou"], roles: ["agent"] },
        start: day(-5),
        end: day(25),
        createdBy: "melissa",
        impressions: 410,
        clicks: 6,
      },
      {
        id: "pr-3",
        kicker: "Brokerage event · Thu, Nov 7 · 5:00 PM",
        image: "/banners/banner-2.jpg",
        source: "brokerage",
        title: "Fall agent mixer, Nov 7",
        body: "Drinks and awards at Austin Central. Bring a colleague you're recruiting.",
        cta: "RSVP",
        audience: { officeIds: "all", roles: "all" },
        start: day(-3),
        end: day(10),
        createdBy: "melissa",
        impressions: 960,
        clicks: 58,
      },
      {
        id: "pr-4",
        kicker: "Listing marketing",
        image: "/banners/banner-3.jpg",
        source: "lonewolf",
        sponsor: "Boost by Lone Wolf",
        title: "Advertise your new listings in two clicks",
        body: "Push new listings to Facebook, Instagram and Google from your listing.",
        cta: "See Boost",
        audience: { officeIds: "all", roles: ["agent"] },
        start: day(-30),
        end: day(60),
        createdBy: "lonewolf",
        impressions: 2210,
        clicks: 19,
      },
    ],
    applicants: [
      {
        id: "ap-1",
        name: "Marisol Vega",
        email: "marisol.vega@mail.example",
        officeId: "sat",
        signedAt: day(0, 7),
        form: "Join Summit: agent application (sign-link on summitrealty.example)",
        status: "new",
      },
      {
        id: "ap-2",
        name: "Trent Holloway",
        email: "trent.h@mail.example",
        officeId: "aus",
        signedAt: day(-1, 21),
        form: "Join Summit: agent application (sign-link on summitrealty.example)",
        status: "new",
      },
    ],
  }))))))))));
}
