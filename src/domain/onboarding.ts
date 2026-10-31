/**
 * Broker OS agent onboarding: requirement templates, the activation setup plan, and the
 * derived state every onboarding screen reads. Writes live in actions.ts.
 *
 * Evidence for this feature (products/broker-os/agent-onboarding in the intelligence layer):
 * a BC brokerage onboarding 2-3 agents a month through a TD "personnel" template plus a
 * Google Drive link, asking for one action that sets the agent up everywhere (BC p46); training gates kept
 * in a spreadsheet; roadmap row 81 (Agent Onboarding Workflow).
 */
import type {
  AppData,
  GateId,
  Jurisdiction,
  OnbItem,
  OnbItemState,
  OnbKind,
  OnbSource,
  OnbTemplateItem,
  ProvisionClass,
  ProvisionStep,
  Recruit,
} from "./types";

/** Every Summit office is licensed in Texas. BC exists to show the template is per jurisdiction. */
export const OFFICE_JURISDICTION: Record<string, Jurisdiction> = {
  aus: "TX",
  sat: "TX",
  hou: "TX",
};
export const JURISDICTION_LABEL: Record<Jurisdiction, string> = {
  TX: "Texas (TREC)",
  BC: "British Columbia (BCFSA)",
};

const t = (
  id: string,
  title: string,
  detail: string,
  kind: OnbKind,
  source: OnbSource,
  jurisdiction: Jurisdiction,
  opts: Partial<
    Pick<OnbTemplateItem, "required" | "waivable" | "owner" | "gate" | "officeId">
  > = {},
): OnbTemplateItem => ({
  id,
  title,
  detail,
  kind,
  source,
  jurisdiction,
  required: opts.required ?? true,
  waivable: opts.waivable ?? false,
  owner: opts.owner ?? "recruit",
  ...(opts.gate ? { gate: opts.gate } : {}),
  ...(opts.officeId ? { officeId: opts.officeId } : {}),
});

export const ONBOARDING_TEMPLATE: OnbTemplateItem[] = [
  // Texas defaults
  t(
    "tx-profile",
    "Agent profile",
    "Legal name, contact details, photo and bio for the roster.",
    "profile",
    "state",
    "TX",
  ),
  t(
    "tx-license",
    "TREC license & sponsorship",
    "Confirm the license is active and accept sponsorship on the TREC portal.",
    "verification",
    "state",
    "TX",
    { owner: "staff" },
  ),
  {
    ...t("tx-w9", "W-9", "Tax form for 1099 reporting.", "document", "state", "TX"),
    sensitive: "tax",
  },
  t(
    "tx-iabs",
    "Information About Brokerage Services (IABS)",
    "Agent's IABS link and supervisor details.",
    "document",
    "state",
    "TX",
  ),
  t(
    "tx-mls",
    "MLS & board transfer",
    "Transfer MLS and association membership to Summit.",
    "verification",
    "state",
    "TX",
    { owner: "staff", waivable: true },
  ),
  // Summit additions
  t(
    "sr-ica",
    "Independent Contractor Agreement",
    "Sent for signature through Authentisign.",
    "signature",
    "brokerage",
    "TX",
  ),
  {
    ...t(
      "sr-plan",
      "Commission plan addendum",
      "The agent's split or cap plan, signed.",
      "signature",
      "brokerage",
      "TX",
    ),
    sensitive: "pay",
  },
  t(
    "sr-eo",
    "E&O insurance enrollment",
    "Current certificate or enrollment in the brokerage policy.",
    "document",
    "brokerage",
    "TX",
  ),
  t(
    "sr-manual",
    "Policies & procedures manual",
    "Read and acknowledge the Summit manual.",
    "policy",
    "brokerage",
    "TX",
  ),
  t(
    "sr-wire",
    "Wire-fraud & advertising policy",
    "Read and acknowledge.",
    "policy",
    "brokerage",
    "TX",
  ),
  t(
    "sr-orient",
    "New agent orientation",
    "Transact, document rules and the review process. Required before submitting deals.",
    "training",
    "brokerage",
    "TX",
    { gate: "submit_transactions" },
  ),
  t(
    "sr-mh",
    "Manufactured housing course",
    "Required before listing a manufactured home. Recommended for everyone else.",
    "training",
    "brokerage",
    "TX",
    { required: false, gate: "list_manufactured" },
  ),
  {
    ...t(
      "sr-pay",
      "Fee payment setup",
      "Card on file for monthly and transaction fees, billed by Back Office. Collected after the invitation, never on the public sign-link.",
      "profile",
      "brokerage",
      "TX",
    ),
    sensitive: "pay",
  },
  // Office addition
  t(
    "hou-flood",
    "Flood-zone disclosure training",
    "Houston office only. Required before listing in a flood zone.",
    "training",
    "office",
    "TX",
    { officeId: "hou", gate: "flood_disclosure" },
  ),

  // British Columbia (library only: no Summit office uses it)
  t(
    "bc-profile",
    "Agent profile",
    "Legal name, contact details and photo.",
    "profile",
    "state",
    "BC",
  ),
  t(
    "bc-licence",
    "BCFSA licence & brokerage registration",
    "Confirm the licence and register the licensee with the brokerage.",
    "verification",
    "state",
    "BC",
    { owner: "staff" },
  ),
  t(
    "bc-fintrac",
    "FINTRAC compliance training",
    "Anti-money-laundering obligations. Required before submitting deals.",
    "training",
    "state",
    "BC",
    { gate: "submit_transactions" },
  ),
  t(
    "bc-ica",
    "Independent Contractor Agreement",
    "Sent for signature through Authentisign.",
    "signature",
    "brokerage",
    "BC",
  ),
  {
    ...t(
      "bc-deposit",
      "Direct deposit & fee payment setup",
      "Banking details for commission and fee collection.",
      "document",
      "brokerage",
      "BC",
    ),
    sensitive: "pay",
  },
  t(
    "bc-resources",
    "Agent resources & procedures",
    "Read and acknowledge the brokerage procedures library.",
    "policy",
    "brokerage",
    "BC",
  ),
  t(
    "bc-mh",
    "Mobile home listing course",
    "Required before listing a mobile home.",
    "training",
    "brokerage",
    "BC",
    { required: false, gate: "list_manufactured" },
  ),
];

/**
 * Brokerage edits to the template (critic C10). State defaults stay locked; brokerage and office
 * items can be added or retired. The store keeps this in sync with AppData.onbTemplate so every
 * reader resolves the same template. Retired items still resolve by id: recruits already invited
 * keep their checklist; edits apply to new invitations only.
 */
let OVERRIDES: { custom: OnbTemplateItem[]; retired: string[] } = { custom: [], retired: [] };
export function setTemplateOverrides(o: AppData["onbTemplate"] | undefined) {
  OVERRIDES = o ?? { custom: [], retired: [] };
}
const allTemplateItems = () => [...ONBOARDING_TEMPLATE, ...OVERRIDES.custom];
export const isRetired = (id: string) => OVERRIDES.retired.includes(id);

export const templateById = (id: string) => allTemplateItems().find((i) => i.id === id);

/** The requirements a new agent in this office gets: jurisdiction defaults + brokerage + office. */
export const templateFor = (officeId: string) => {
  const j = OFFICE_JURISDICTION[officeId] ?? "TX";
  return allTemplateItems().filter(
    (i) => i.jurisdiction === j && (!i.officeId || i.officeId === officeId) && !isRetired(i.id),
  );
};

/** Library view: every item for a jurisdiction, including retired ones (shown struck out). */
export const templateLibrary = (j: Jurisdiction) =>
  allTemplateItems().filter((i) => i.jurisdiction === j);

export const KIND_LABEL: Record<OnbKind, string> = {
  profile: "Profile",
  document: "Document",
  signature: "Signature",
  verification: "Verification",
  training: "Training",
  policy: "Policy",
};
export const SOURCE_LABEL: Record<OnbSource, string> = {
  state: "State default",
  brokerage: "Brokerage",
  office: "Office",
};
export const GATE_LABEL: Record<GateId, string> = {
  submit_transactions: "Submit transactions for review",
  list_manufactured: "List manufactured homes",
  flood_disclosure: "List properties in a flood zone",
};
export const ITEM_STATE_LABEL: Record<OnbItemState, string> = {
  not_started: "Not started",
  submitted: "Waiting on review",
  approved: "Done",
  needs_correction: "Needs correction",
  waived: "Waived",
};
export const CLASS_LABEL: Record<ProvisionClass, string> = {
  reuse: "Reuse",
  extend: "Extend",
  build: "Build new",
  unknown: "Unknown",
};

/** Policy acknowledgements and course completions need no staff review. */
/**
 * Policy acknowledgements need no staff review. Training does (critic K2b): the agent reports it
 * done and staff verify, until a learning system can report completion itself.
 */
export const selfCompleting = (kind: OnbKind) => kind === "policy";

export const isSatisfied = (s: OnbItemState) => s === "approved" || s === "waived";

export type RecruitStage =
  "invited" | "in_progress" | "needs_correction" | "in_review" | "ready" | "active" | "withdrawn";
export const STAGE_LABEL: Record<RecruitStage, string> = {
  invited: "Invited",
  in_progress: "In progress",
  needs_correction: "Needs correction",
  in_review: "Waiting on review",
  ready: "Ready to activate",
  active: "Active",
  withdrawn: "Withdrawn",
};

export function itemsWithTemplate(r: Recruit) {
  return r.items
    .map((item) => ({ item, tpl: templateById(item.templateId) }))
    .filter((x): x is { item: OnbItem; tpl: OnbTemplateItem } => Boolean(x.tpl));
}

export function progress(r: Recruit) {
  const req = itemsWithTemplate(r).filter((x) => x.tpl.required);
  const done = req.filter((x) => isSatisfied(x.item.state)).length;
  return { done, total: req.length, pct: req.length ? Math.round((done / req.length) * 100) : 0 };
}

export function stageOf(r: Recruit): RecruitStage {
  if (r.status === "active") return "active";
  if (r.status === "withdrawn") return "withdrawn";
  const all = itemsWithTemplate(r);
  if (all.every((x) => x.item.state === "not_started")) return "invited";
  if (all.some((x) => x.item.state === "needs_correction")) return "needs_correction";
  const p = progress(r);
  if (p.done === p.total) return "ready";
  if (all.some((x) => x.item.state === "submitted")) return "in_review";
  return "in_progress";
}

/** Who the record is waiting on right now. */
export function waitingOn(r: Recruit): "staff" | "recruit" | null {
  const stage = stageOf(r);
  if (stage === "active" || stage === "withdrawn") return null;
  if (stage === "ready") return "staff";
  if (stage === "invited" || stage === "needs_correction") return "recruit";
  const all = itemsWithTemplate(r).filter((x) => x.tpl.required && !isSatisfied(x.item.state));
  if (
    all.some(
      (x) =>
        x.item.state === "submitted" || (x.tpl.owner === "staff" && x.item.state === "not_started"),
    )
  )
    return "staff";
  return "recruit";
}

export function gates(r: Recruit) {
  return itemsWithTemplate(r)
    .filter((x) => x.tpl.gate)
    .map((x) => ({
      gate: x.tpl.gate as GateId,
      open: isSatisfied(x.item.state),
      via: x.tpl.title,
    }));
}

/** The recruit has accepted the invitation once they have a login or have started any item. */
export const loginAccepted = (r: Recruit) =>
  Boolean(r.personId) ||
  itemsWithTemplate(r).some((x) => x.tpl.owner === "recruit" && x.item.state !== "not_started");

export const setupComplete = (r: Recruit) => r.setup.every(stepSettled);

export function canActivate(r: Recruit) {
  return r.status === "open" && stageOf(r) === "ready" && setupComplete(r);
}

/**
 * The activation setup plan. Each step carries the capability-check result and the evidence
 * behind it, so the demo shows what Lone Wolf already has versus what Broker OS must build.
 *
 * Second pass (critic C2-C4, 2026-10-29): the customer's headline ask leads (signing packet,
 * agent record, Back Office, fee payment); labels cite edge direction, not just existence;
 * Build-new steps never turn green; Unknown steps need a person to tick them.
 */
export function buildSetupPlan(officeName: string, backOffice = true): ProvisionStep[] {
  const step = (
    id: string,
    label: string,
    system: ProvisionStep["system"],
    cls: ProvisionClass,
    evidence: string,
    extra: Partial<ProvisionStep> = {},
  ): ProvisionStep => ({ id, label, system, cls, evidence, state: "pending", ...extra });
  return [
    step(
      "invite",
      "Send Lone Wolf account invitation",
      "Authentication API",
      "reuse",
      "authentication-api POST /v1/invitations; Transact calls it today (edge api-authentication-api--transact-workflow).",
      { atInvite: true },
    ),
    step(
      "packet",
      "Send the onboarding packet for signature (contractor agreement, plan addendum)",
      "Authentisign",
      "reuse",
      "Authentisign envelope from a brokerage template, sent with the invitation. Today brokers do this by hand from a TD template (BC p27; Luxe @50:26). The checklist's signature items complete when the agent signs.",
      { atInvite: true },
    ),
    step(
      "agent",
      `Create the agent in ${officeName} with the Agent role`,
      "Platform",
      "extend",
      "Platform user, office and role endpoints exist but only Transact calls them. One orchestrated 'create agent' call is the D9 Agent API (new).",
    ),
    step(
      "licenses",
      "Assign Transact, Authentisign and Forms seats",
      "eCommerce",
      "extend",
      "Licences come from eCommerce orders (edge ecommerce--platform); check a seat is free first. Forms Editor only caches role permissions.",
    ),
    step(
      "roster",
      "Publish the agent to roster and downstream apps",
      "Roster Service",
      "extend",
      "Roster Service only publishes to Platform; nothing writes into it. Downstream sync rides Platform user events; agent.* events are new (D9).",
    ),
    backOffice
      ? step(
          "backoffice",
          "Agent, commission plan and fees in Back Office",
          "Back Office",
          "extend",
          "Back Office creates agents only through the I.1.1 screen flow (LWI11 addcode/store-code: plan on page 3, fees on page 7); there is no API. Until D9's Back Office consumer exists, staff enter it and tick here.",
          { needsPerson: true },
        )
      : step(
          "backoffice",
          "Add the agent as a 1099 vendor in QuickBooks",
          "Broker OS",
          "build",
          "This brokerage keeps its books in QuickBooks. No QuickBooks client exists in Back Office; Workspace posts via APINation only on review. Not built.",
        ),
    step(
      "welcome",
      "Welcome notice to the office",
      "Broker OS",
      "extend",
      "Notifications service is live (foundation--notifications); targeted Notices with acknowledgement are Broker OS.",
    ),
    step(
      "resources",
      "Open the resources & training library",
      "Broker OS",
      "build",
      "Roadmap row 65, Learning Materials Repository. Not built: shown so nobody assumes it exists.",
    ),
  ];
}

/**
 * Offboarding an active agent (roadmap row 82, MVP; critic C7). 340 support cases in under four
 * months match "agent leaving". Classes from the Back Office scan and the Agent API dossier.
 */
export function buildOffboardPlan(backOffice = true): ProvisionStep[] {
  const step = (
    id: string,
    label: string,
    system: ProvisionStep["system"],
    cls: ProvisionClass,
    evidence: string,
    extra: Partial<ProvisionStep> = {},
  ): ProvisionStep => ({ id, label, system, cls, evidence, state: "pending", ...extra });
  return [
    step(
      "reassign",
      "Reassign open transactions to the receiving agent",
      "Broker OS",
      "build",
      "Transact has no bulk reassignment. In this prototype the deals move; in production it's new work.",
      { needsPerson: false },
    ),
    step(
      "deactivate",
      "Deactivate the Lone Wolf user",
      "Platform",
      "reuse",
      "Platform POST /v1/users/{id}/deactivate; Transact already calls it (agent-api dossier).",
    ),
    step(
      "seats",
      "Release Transact, Authentisign and Forms seats",
      "eCommerce",
      "extend",
      "Licences come from eCommerce orders; releasing a seat on deactivation isn't wired (edge ecommerce--platform). Staff release it and tick here.",
      { needsPerson: true },
    ),
    step(
      "roster",
      "Remove from roster and downstream apps",
      "Roster Service",
      "extend",
      "Roster Service only publishes; nothing removes an agent from it today. An agent.terminated event is new (D9). Staff remove and tick here.",
      { needsPerson: true },
    ),
    backOffice
      ? step(
          "backoffice",
          "Set the term date in Back Office and settle what the agent owes",
          "Back Office",
          "extend",
          "Term date exists in the I.1.1 flow (store-code Agt_Terminated) and blocks Back Office access; nothing revokes the Lone Wolf login (BOSCAN). Staff do it and tick here.",
          { needsPerson: true },
        )
      : step(
          "backoffice",
          "Close the agent's vendor record in QuickBooks",
          "Broker OS",
          "build",
          "No QuickBooks client exists. Not built.",
        ),
    step(
      "signings",
      "Hand over in-flight Authentisign envelopes",
      "Authentisign",
      "unknown",
      "Unverified whether pending envelopes can change owner. Staff check and tick.",
      { needsPerson: true },
    ),
    step(
      "license",
      "Release the licence with TREC and the MLS",
      "Broker OS",
      "unknown",
      "Done on the TREC portal and with the MLS; no integration. Staff tick when done.",
      { needsPerson: true },
    ),
  ];
}

/** A step is finished when it ran, a person confirmed it, or it is honestly marked not built. */
export const stepSettled = (s: ProvisionStep) =>
  s.state === "done" || s.state === "manual_done" || s.state === "not_built";

/**
 * Training gates for a person. Agents with no onboarding record are treated as cleared
 * (existing agents are grandfathered); new agents carry their record after activation.
 */
export function agentGates(data: AppData, personId: string) {
  const r = data.recruits.find((x) => x.personId === personId && x.status !== "withdrawn");
  const closed = new Map<GateId, string>();
  if (r) for (const g of gates(r)) if (!g.open) closed.set(g.gate, g.via);
  return { recruit: r, closed };
}

// ---------- seed ----------
const ago = (now: string, days: number, hour = 10) => {
  const d = new Date(now);
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

type Fill = Partial<Record<string, OnbItemState | [OnbItemState, string]>>;

export function seedRecruits(now: string, officeName: (id: string) => string): Recruit[] {
  const SPONSOR: Record<string, string> = { aus: "marcus", sat: "grace", hou: "tomas" };
  let n = 0;
  const make = (
    id: string,
    name: string,
    officeId: string,
    invitedDaysAgo: number,
    startInDays: number,
    fill: Fill,
    extra: Partial<Recruit> = {},
  ): Recruit => {
    const items: OnbItem[] = templateFor(officeId).map((tpl, i) => {
      const f = fill[tpl.id];
      const state = (Array.isArray(f) ? f[0] : f) ?? "not_started";
      const note = Array.isArray(f) ? f[1] : undefined;
      // Critic C13: the agent did their own items; staff did verifications.
      const by = tpl.owner === "staff" ? SPONSOR[officeId]! : id;
      return {
        templateId: tpl.id,
        state,
        ...(state !== "not_started"
          ? { at: ago(now, Math.max(0, invitedDaysAgo - 1 - (i % 3))), by }
          : {}),
        ...(note ? { note } : {}),
        ...(tpl.kind === "document" && state !== "not_started"
          ? { fileName: `${tpl.title.replace(/[^A-Za-z0-9]+/g, "_")}.pdf` }
          : {}),
      };
    });
    n += 1;
    const start = new Date(now);
    start.setDate(start.getDate() + startInDays);
    const setup = buildSetupPlan(officeName(officeId));
    setup
      .filter((x) => x.atInvite)
      .forEach((x) => {
        x.state = "done";
        x.at = ago(now, invitedDaysAgo);
      });
    return {
      id,
      name,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@mail.example`,
      phone: `(512) 555-01${String(10 + n * 7)}`,
      officeId,
      license: `TX-${700000 + n * 13171}`,
      plan: "80/20 split",
      sponsorId: SPONSOR[officeId]!,
      invitedAt: ago(now, invitedDaysAgo),
      startDate: start.toISOString(),
      status: "open",
      items,
      setup,
      history: [
        {
          at: ago(now, invitedDaysAgo),
          by: SPONSOR[officeId]!,
          text: "Invited to Summit Realty Group",
        },
      ],
      ...extra,
    };
  };
  const all = (except: Fill = {}): Fill => {
    const f: Fill = {};
    for (const tpl of ONBOARDING_TEMPLATE) f[tpl.id] = tpl.required ? "approved" : "not_started";
    return { ...f, ...except };
  };

  const recruits = [
    make(
      "r-ava",
      "Ava Mitchell",
      "aus",
      6,
      7,
      {
        "tx-profile": "approved",
        "tx-license": "approved",
        "sr-ica": "submitted",
        "sr-plan": "submitted",
        "sr-manual": "approved",
      },
      { personId: "ava", previousBrokerage: "New licensee", plan: "70/30 split" },
    ),
    make(
      "r-ben",
      "Ben Okafor",
      "hou",
      9,
      3,
      {
        ...all(),
        "sr-eo": ["needs_correction", "Certificate expired 09/30/2026. Upload the current policy."],
        "hou-flood": "not_started",
        "tx-mls": "submitted",
      },
      { previousBrokerage: "Gulf Coast Realty", plan: "90/10 cap" },
    ),
    make(
      "r-chloe",
      "Chloe Ramirez",
      "sat",
      5,
      10,
      {
        "tx-profile": "submitted",
        "tx-w9": "submitted",
        "tx-iabs": "submitted",
        "sr-ica": "approved",
        "sr-plan": "approved",
        "sr-manual": "approved",
        "sr-wire": "approved",
      },
      { previousBrokerage: "Alamo Heights Properties" },
    ),
    make(
      "r-derek",
      "Derek Huang",
      "aus",
      12,
      1,
      { ...all(), "sr-mh": "approved" },
      {
        previousBrokerage: "Capital City Homes",
        plan: "100% + fee",
      },
    ),
    make("r-elena", "Elena Petrova", "hou", 1, 21, {}, { previousBrokerage: "New licensee" }),
    make(
      "r-gabe",
      "Gabe Wilson",
      "aus",
      8,
      4,
      {
        "tx-profile": "approved",
        "tx-license": "approved",
        "tx-w9": "approved",
        "tx-iabs": "approved",
        "sr-ica": "approved",
        "sr-plan": "approved",
        "sr-manual": "approved",
        "sr-wire": "approved",
        "sr-orient": "approved",
      },
      { previousBrokerage: "Hill Country Realty" },
    ),
    make("r-farah", "Farah Siddiqui", "sat", 20, -6, all(), {
      status: "active",
      activatedAt: ago(now, 6, 15),
      previousBrokerage: "River Walk Realty",
      plan: "90/10 cap",
      personId: "farah",
    }),
    make(
      "r-hailey",
      "Hailey Brooks",
      "sat",
      15,
      -2,
      { "tx-profile": "approved", "sr-ica": "not_started" },
      {
        status: "withdrawn",
        withdrawnReason: "Joined another brokerage",
        previousBrokerage: "Lone Star Group",
      },
    ),
  ];
  // Farah went live: setup ran, Back Office done by hand.
  const farah = recruits.find((r) => r.id === "r-farah")!;
  farah.setupPreparedAt = ago(now, 7, 14);
  farah.setup = farah.setup.map((s) => ({
    ...s,
    state: s.cls === "build" ? "not_built" : s.needsPerson ? "manual_done" : "done",
    at: ago(now, 6, 15),
    ...(s.needsPerson ? { by: "grace" } : {}),
  }));
  farah.history.push({
    at: ago(now, 6, 15),
    by: "grace",
    text: "Activated. Setup ran; Grace entered the agent, plan and fees in Back Office by hand.",
  });
  return recruits;
}
