/**
 * Phase 6 trace (lab run `6`, 2026-11-11): access built around the person. Same process as 4a–5: cards.6.ts committed
 * before the phase's evidence was opened (5e6735f), with one disclosed exception: the email digest of 2026-11-11 had
 * been read while cataloguing it, before the cards were written. Every source opened through read_log.py (session
 * lab-6); verbatim excerpts stay in the intelligence layer (learning/relevance/runs/lab-6/excerpts.json, git-ignored);
 * every citation judged by the two-pass judge (fresh subagents); citations.lab-6.gen.ts and retrieval.lab-6.gen.ts are
 * generated. Statuses come from relevance.ts, not from here.
 *
 * Email evidence is Dan's sent and support-escalation mail (12 months); Lone Wolf replies in it are claims, not evidence.
 * Code evidence is platform-api at release_latest @720c3bb: it grounds what exists today, never that it should stay.
 */
import { CARDS_6 } from "./cards.6";
import { CITATIONS_LAB_6 } from "./citations.lab-6.gen";
import { RETRIEVAL_LAB_6 } from "./retrieval.lab-6.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & {
  status?: never;
};
const SIM =
  "Simulated: no Platform roles, licences, roster feed or upgrade job is called. Roles, seats, offices, teams, the association's roster file and the member-benefit brokerages (Cedar Ridge, Pinewood) are fictional records in the browser.";
const common = {
  phase: 6 as const,
  traceRun: "lab-6" as const,
  area: "Platform" as const,
  simulated: SIM,
  sinceV1: "New in phase 6.",
  sinceP3: "New in phase 6.",
};

const META: Meta[] = [
  {
    ...common,
    id: "edition-access",
    title: "Say which edition a brokerage is on, and what that gives it",
    route: "/users (the drawer's first line) and /upgrade",
    capabilities: ["ops.roster_hr"],
    decisions: ["D14", "D15", "D18"],
    why: "Every access screen starts with the client's edition: Transact agent edition (individual, no offices), Broker Lite and Broker Edition (member benefits on the association's client: offices and transfers, the feed runs users), and Broker Pro inside Broker OS (the brokerage runs its own people). What a person can change follows from that line, so nobody hunts for a setting their edition doesn't have.",
    build: [
      {
        need: "Edition per client",
        cls: "unknown",
        evidence:
          "Not verified: editions are SKUs on the association's client today (D14). Where the SKU is stored per client wasn't read.",
      },
      {
        need: "Broker OS includes full Transact",
        cls: "build",
        evidence: "D18: a licensing rule, not a code path found.",
      },
    ],
    validate:
      "Count member-benefit brokerages by edition (Lite vs Edition) from the association clients before sizing the upgrade path.",
  },
  {
    ...common,
    id: "person-products",
    title: "Products per person, not per role",
    route: "/users → People → Access (Products); /users → Products & seats",
    capabilities: ["ops.roster_hr"],
    decisions: ["D14"],
    why: "A role gives a starting set of products; any person can then have one added or taken away without a new role. Two agents with different tools are both just 'Agent'. Seats are checked on every path (adding a product, editing a role, inviting, reactivating) and a write that would go over changes nothing. Product areas in the navigation follow the person's own products.",
    build: [
      {
        need: "Products on top of the role, per person",
        cls: "build",
        evidence:
          "platform-api release_latest Role.java:53 @720c3bb: licences are attached to the role, so different products mean another role.",
      },
      {
        need: "Seat limits per product",
        cls: "unknown",
        evidence: "Not verified where seat counts are enforced today.",
      },
    ],
    validate:
      "Count roles per client that differ only in licences (the 'Agent 1 / Agent 2' pattern) in Platform data: that is the size of the cleanup.",
  },
  {
    ...common,
    id: "role-scope",
    title: "A role says what someone does and how much they see",
    route: "/users → Roles",
    capabilities: ["ops.roster_hr"],
    decisions: [],
    why: "Five locked templates (Agent, TC, Compliance Reviewer, Office Manager, Managing Broker) and custom roles copied from them. A role has one base job and one scope in plain words: their own files, files in their offices, or the whole brokerage. Editing a role shows who gains which product and the seats after. Nobody can give a role above their own, a wider scope, or products they don't have.",
    build: [
      {
        need: "Scope on a role",
        cls: "extend",
        evidence:
          "platform-api release_latest RolePermission.java:36 @720c3bb: each permission carries a scope; the prototype collapses them to one scope per role.",
      },
      {
        need: "Fixed templates plus copies, instead of free-form permission sets",
        cls: "build",
        evidence: "Product choice (Dan, 2026-11-11): don't copy today's dynamic role builder.",
      },
    ],
    validate: "Pull the number of custom roles per client and how many differ only in licences.",
  },
  {
    ...common,
    id: "office-management",
    title: "Offices, secondary offices and moving people between them",
    route: "/users → Offices; /users → People → Access (Offices)",
    capabilities: ["ops.roster_hr"],
    decisions: ["D16"],
    why: "An admin adds and closes offices, gives a person secondary offices, and moves them with a preview of what happens to each file before confirming. The D16 rule decides the files: on Broker Edition and Broker OS the file stays with the office and the agent gets an archive copy; on Broker Lite the agent takes the file and the office keeps the archive. An office can't be closed while it has people or live files.",
    build: [
      {
        need: "Secondary offices",
        cls: "unknown",
        evidence:
          "Platform users carry office memberships; whether a 'primary' is distinguished wasn't verified.",
      },
      {
        need: "Move preview with the per-edition file rule",
        cls: "build",
        evidence: "D16; no preview found.",
      },
    ],
    validate:
      "Ask support for ten recent 'files went to the wrong person after a move' tickets and check each against the D16 rule.",
  },
  {
    ...common,
    id: "access-source",
    title: "Every value says where it came from, and the feed can't silently undo a person",
    route: "/users → Roster feed; the source line beside each role, office and product",
    capabilities: ["ops.roster_hr"],
    decisions: ["D14"],
    why: "Each role, office and product line says who set it: a person (and when), the association's roster feed, the upgrade, or setup. An admin can lock a change against the feed. The feed run shows what it will do first; a locked change is kept, a change it replaces is logged with a 'Restore and lock', and the feed ending someone's membership always wins. For a Broker Pro brokerage the feed never touches roles or products.",
    build: [
      {
        need: "Source on each value",
        cls: "build",
        evidence: "No provenance field found on role or office assignments.",
      },
      {
        need: "Lock against the roster feed",
        cls: "build",
        evidence: "Not found; the email evidence shows feed overwrites as a repeat cause.",
      },
    ],
    validate:
      "From the roster service logs, count changes per week that overwrite an admin edit made in the previous 30 days.",
  },
  {
    ...common,
    id: "team-delegation",
    title: "Teams and assistants are a scope of people",
    route: "/users → Teams & assistants; persona Mia (assistant) or Rachel (team lead)",
    capabilities: ["ops.roster_hr"],
    decisions: ["D17"],
    why: "A team lead sees their members' files; members don't see each other's. An assistant sees one agent's files because that agent (or a managing broker) named them; the assistant can never grant themselves, and either side can end it. Support only reaches what the agent still has: a file the agent left with an office goes out of reach for their assistant too. Only a broker, or an office manager for their offices, changes a team.",
    build: [
      {
        need: "People-scoped access (team, assistant)",
        cls: "build",
        evidence: "D17: today scope is office or client only.",
      },
    ],
    validate: "Ask three brokerages with teams how many assistants share an agent's login today.",
  },
  {
    ...common,
    id: "upgrade-broker-os",
    title: "Upgrade a member-benefit brokerage to Broker OS without new accounts",
    route: "/upgrade (as Cedar Ridge's broker)",
    capabilities: ["plat.sso", "ops.roster_hr"],
    decisions: ["D15", "D18"],
    why: "The broker sees every person before and after. The rule: one Lone Wolf Account per person before and after. An account onboarding set up early on the same sign-in is matched, not duplicated; a different account on the same email is a question for the broker, and the upgrade waits until it's answered. Offices and transactions come along unchanged; association membership and member benefits stay. The upgrade can't be run twice.",
    build: [
      {
        need: "Create the Pro client and move users with SSO intact",
        cls: "extend",
        evidence:
          "D15: done by hand today by syncing users across clients; it creates duplicates when onboarding already set people up.",
      },
      {
        need: "Match by account, ask on email-only matches",
        cls: "build",
        evidence: "No matching step found.",
      },
    ],
    validate: "Count duplicate accounts created by the last ten upgrades.",
  },
  {
    ...common,
    id: "why-access",
    title: "Who can see this file, and why",
    route:
      "/transactions/:id (Who can see this file); /users → Access → 'Why can they see a file?'",
    capabilities: ["ops.roster_hr"],
    decisions: [],
    why: "Any file lists who can see it with the reason in a sentence (their own, their role's scope and office, the team they lead, the agent who named them, or the move that took it away). The same rules decide the transaction list, so the answer and the screen can't disagree.",
    build: [{ need: "Explain access", cls: "build", evidence: "No explain endpoint found." }],
    validate:
      "Tag a week of 'can't see the file' tickets by reason code; the codes here should cover them.",
  },
];

export const FEATURES_6: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_6[m.id];
  const cits = CITATIONS_LAB_6[m.id] ?? { evidence: [], against: [] };
  const claim = (c: Citation): Citation => {
    const t = e?.claim?.[c.source];
    return !c.claimType && t ? { ...c, claimType: t } : c;
  };
  const f: FeatureTrace = {
    ...m,
    status: "partial",
    evidence: cits.evidence.map(claim),
    ...(cits.against.length ? { against: cits.against.map(claim) } : {}),
    ...(e ? { card: e.card } : {}),
    retrieval: RETRIEVAL_LAB_6[m.id] ?? [],
  };
  return applyRelevance(f);
});
