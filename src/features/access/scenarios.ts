/**
 * Phase 6: scripted access walks for /scenarios. Each names the feature, the persona and what happens today on the
 * Platform. tests/relevance6.test.ts checks every feature has a walk and every walk starts as a seeded persona.
 */
export type AccessTag = "Changed" | "New platform work";
export interface AccessScenario {
  id: string;
  feature: string;
  title: string;
  tag: AccessTag;
  persona: string;
  start:
    | { to: "/users"; search: { tab: string } }
    | { to: "/upgrade" }
    | { to: "/transactions" }
    | { to: "/transactions/$txId"; params: { txId: string } };
  steps: string[];
  expect: string;
  today: string;
}

export const ACCESS_SCENARIOS: AccessScenario[] = [
  {
    id: "products-per-person",
    feature: "person-products",
    title: "Give one agent Cloud CMA without a new role",
    tag: "Changed",
    persona: "melissa",
    start: { to: "/users", search: { tab: "people" } },
    steps: [
      "Open 'All', find Skye Patel and press Access.",
      "She is an Agent like everyone else, but Authentisign was taken away for her. Tick it back on.",
      "Tick Cloud CMA: 2 of 3 seats. Do the same for two more agents: the fourth is refused and nothing changes.",
      "Open Products & seats to see who has Cloud CMA and why (role or added, by whom).",
    ],
    expect: "Different products for two agents on the same role; seats never go over.",
    today:
      "Products ride on the role, so two agents with different products need 'Agent 1' and 'Agent 2'.",
  },
  {
    id: "role-scope",
    feature: "role-scope",
    title: "Make an office manager who only sees her offices",
    tag: "Changed",
    persona: "melissa",
    start: { to: "/users", search: { tab: "roles" } },
    steps: [
      "Roles shows five locked templates and two custom roles, each with its scope in words.",
      "Give Grace Kim the role 'Office manager (own offices)' from her Access drawer.",
      "Add Houston Galleria as a secondary office: 'Why can they see a file?' now explains a Houston file by her secondary office.",
      "Edit the custom role and add Back Office: the box shows who gets it and the seats after.",
    ],
    expect:
      "A role is one job plus one scope; a secondary office widens an office-scoped role and moves no files.",
    today:
      "Any role and permission set can be built, scope is per permission, and nobody can see the result per person.",
  },
  {
    id: "office-move",
    feature: "office-management",
    title: "Move Luis to Austin and see what happens to his files",
    tag: "New platform work",
    persona: "melissa",
    start: { to: "/users", search: { tab: "people" } },
    steps: [
      "Open Luis Moreno's Access drawer and press Move on Houston Galleria.",
      "Pick Austin Central: the preview lists each file and says it stays with Houston and Luis gets an archive copy (Broker OS uses the Broker Edition rule).",
      "Confirm, then open Offices: Houston still has the files.",
      "On /upgrade, compare: Pinewood is Broker Lite, where the agent takes the file and the office keeps the archive.",
    ],
    expect: "Nobody is surprised by where a file went: the rule is shown before the move.",
    today: "A move sends files to whoever the office rule says, with no preview.",
  },
  {
    id: "feed-lock",
    feature: "access-source",
    title: "The roster feed can't silently undo Melissa",
    tag: "New platform work",
    persona: "melissa",
    start: { to: "/users", search: { tab: "feed" } },
    steps: [
      "Tonight's roster file lists seven changes and what each will do before anything runs.",
      "Hannah Cole's secondary office was locked by Melissa: 'Kept'. Avery Brooks' wasn't: 'Replaces a person's change'.",
      "Run it now. In the log, press 'Restore and lock' on Avery.",
      "Wyatt Green's membership ends (the feed always wins on that) and his Authentisign seat frees up.",
    ],
    expect:
      "Every value says who set it; nothing a person did disappears without a log line and a way back.",
    today: "The feed overwrites admin edits and nobody can tell where a role or office came from.",
  },
  {
    id: "assistant",
    feature: "team-delegation",
    title: "Mia works on Jordan's files only",
    tag: "New platform work",
    persona: "mia",
    start: { to: "/transactions" },
    steps: [
      "As Mia (personal assistant): Transactions shows Jordan's files and nobody else's.",
      "Switch to Rachel Nguyen (team lead): her own files plus her team's.",
      "As Melissa, Users → Teams & assistants: add Jordan to the Nguyen Team; Rachel now sees his files too.",
    ],
    expect:
      "A team or an assistant is a scope of people, granted by the agent or the broker, never by themselves.",
    today: "Assistants share the agent's login or get an office-wide role.",
  },
  {
    id: "upgrade",
    feature: "upgrade-broker-os",
    title: "Cedar Ridge upgrades to Broker OS without duplicate accounts",
    tag: "New platform work",
    persona: "melissa",
    start: { to: "/upgrade" },
    steps: [
      "Cedar Ridge (Broker Edition, member benefit) sees each of its six people before and after.",
      "Pat was already set up by onboarding with the same account: matched. Nina has a second account on the same email: the upgrade waits.",
      "Answer 'Same person: keep their account', then upgrade.",
      "The result: accounts before and after are the same number; association membership stays.",
    ],
    expect: "One Lone Wolf Account per person before and after.",
    today:
      "Users are synced across clients by hand; it creates duplicates when onboarding already set people up.",
  },
  {
    id: "edition",
    feature: "edition-access",
    title: "What each edition gives",
    tag: "Changed",
    persona: "melissa",
    start: { to: "/upgrade" },
    steps: [
      "Switch between Cedar Ridge (Broker Edition) and Pinewood (Broker Lite).",
      "Each says what it has today, who runs its users (the feed) and what Broker OS adds.",
    ],
    expect:
      "The edition line comes first, so nobody hunts for a setting their edition doesn't have.",
    today:
      "Editions are SKUs on the association's client; the screens don't say which one applies.",
  },
  {
    id: "why",
    feature: "why-access",
    title: "Who can see 8401 Ivy Bend Ln, and why",
    tag: "New platform work",
    persona: "melissa",
    start: { to: "/transactions/$txId", params: { txId: "tx-001" } },
    steps: [
      "On the overview, 'Who can see this file' lists everyone with the reason.",
      "Mia is there as Jordan's assistant; Rachel isn't (Jordan isn't on her team).",
    ],
    expect: "The answer and the transaction list come from the same rules.",
    today: "Nobody can answer 'why can she see this' without support.",
  },
];
