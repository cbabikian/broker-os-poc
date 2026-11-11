/**
 * Phase 7 (tell the story): production counted once, start-the-file flags, and the product-led setup checklists.
 * Pure functions over AppData; writes are in actions.story.ts.
 */
import type { AppData, MlsListing, Person, Transaction } from "./types";
import { can } from "./permissions";

// ---------- Pay: production counted once (VRS p51-p63) ----------
export interface ProductionRow {
  agent: Person;
  /** Sale volume of deals this agent closed (a referral never adds volume). */
  volume: number;
  /** Closed deals this agent closed. */
  units: number;
  /** Referral fees this agent earned on deals another agent closed. */
  referralFees: number;
  referrals: Transaction[];
}
const closedIn = (t: Transaction, year: string) => t.status === "closed" && (t.closingDate ?? "").startsWith(year);
export const isReferral = (t: Transaction) => Boolean(t.referralOf);

/**
 * The closing agent gets the sale volume and the unit; the referring agent gets the referral fee. Whether the
 * referrer should also get a unit count is NOT decided here (Dan, D23: left to the evidence): the report shows it
 * as an open question and this function gives the referrer no unit.
 */
export function productionFor(data: AppData, year = data.now.slice(0, 4)): ProductionRow[] {
  const rows = new Map<string, ProductionRow>();
  const row = (id: string) => {
    const agent = data.people.find((p) => p.id === id);
    if (!agent) return null;
    if (!rows.has(id)) rows.set(id, { agent, volume: 0, units: 0, referralFees: 0, referrals: [] });
    return rows.get(id)!;
  };
  for (const t of data.transactions) {
    if (!closedIn(t, year)) continue;
    const r = row(t.agentId);
    if (!r) continue;
    if (isReferral(t)) {
      r.referralFees += t.referralFee ?? 0;
      r.referrals.push(t);
    } else {
      r.volume += t.price;
      r.units += 1;
    }
  }
  return [...rows.values()].sort((a, b) => b.volume - a.volume);
}

// ---------- Rules: start the file (VRS p85; 48 h by default, D23) ----------
export interface StartFlag {
  listing: MlsListing;
  agent: Person | undefined;
  /** When the clock started: listed on the market, or the purchase went under contract. */
  from: string;
  hours: number;
  over: number;
  trigger: "listing" | "purchase";
}
const hasFile = (data: AppData, l: MlsListing) =>
  Boolean(l.txId) || data.transactions.some((t) => t.address && t.address === l.address && t.agentId === l.agentId);

/** MLS records (simulated feed) with no file after the brokerage's deadline. */
export function startFlags(data: AppData): StartFlag[] {
  const limit = data.settings.startDeadlineHours ?? 48;
  const nowMs = new Date(data.now).getTime();
  return data.mlsListings
    .filter((l) => !hasFile(data, l))
    .map((l): StartFlag => {
      const trigger = l.kind === "purchase" ? "purchase" : "listing";
      const from = trigger === "purchase" ? (l.underContractAt ?? l.listedAt) : l.listedAt;
      const hours = Math.floor((nowMs - new Date(from).getTime()) / 3_600_000);
      return { listing: l, agent: data.people.find((p) => p.id === l.agentId), from, hours, over: hours - limit, trigger };
    })
    .filter((f) => f.over > 0)
    .sort((a, b) => b.over - a.over);
}

// ---------- Setup on Home (design choice) ----------
export type StepState = "done" | "todo" | "not-built";
export interface SetupStep {
  id: string;
  label: string;
  hint: string;
  to: string;
  search?: Record<string, string>;
  state: StepState;
  /** What the data says, in a few words ("3 offices", "No invitation sent yet"). */
  status: string;
}

/** A new managing broker's checklist. Done is read from the data, never from a click. */
export function brokerSetup(data: AppData): SetupStep[] {
  const since = data.setup?.startedAt ?? "";
  const offices = data.offices.length;
  const roles = data.access?.roles.filter((r) => r.clientId === "summit").length ?? 0;
  const invites = (data.lwa?.invitations ?? []).filter((i) => i.createdAt >= since && !i.revokedAt && !i.supersededBy);
  const rules = data.brokerageRules.length;
  const agents = data.people.filter((p) => p.role === "agent" && !p.inactive);
  const capped = agents.filter((p) => p.capPlan).length;
  const links = (data.settings.quickLinks?.length ?? 0) + (data.settings.ssoTiles?.length ?? 0);
  return [
    { id: "offices", label: "Offices", hint: "Check the offices your roster came in with", to: "/users", search: { tab: "offices" }, state: offices ? "done" : "todo", status: `${offices} office${offices === 1 ? "" : "s"}` },
    { id: "roles", label: "Roles", hint: "Five role templates are ready; copy one to make your own", to: "/users", search: { tab: "roles" }, state: roles ? "done" : "todo", status: `${roles} roles` },
    { id: "invite", label: "Invite people", hint: "Add a person with their role, office and products; the invitation goes out", to: "/users", state: invites.length ? "done" : "todo", status: invites.length ? `${invites.length} invited` : "No invitation sent yet" },
    { id: "rules", label: "Checklists and rules", hint: "Your additions on top of the state checklists, and your policies", to: "/checklists", state: rules ? "done" : "todo", status: rules ? `${rules} brokerage items` : "State defaults only" },
    { id: "caps", label: "Cap plans", hint: "Each agent's cap, prorated for mid-year joiners", to: "/payouts", state: !data.settings.capTracking || (agents.length > 0 && capped === agents.length) ? "done" : "todo", status: data.settings.capTracking ? `${capped} of ${agents.length} agents have a plan` : "Cap tracking is off" },
    { id: "payouts", label: "Payouts", hint: "Where approved payouts are recorded", to: "/payouts", state: data.settings.payoutTarget ? "done" : "todo", status: data.settings.payoutTarget ? (data.settings.payoutTarget === "backoffice" ? "Lone Wolf Back Office" : "QuickBooks") : "Not chosen" },
    { id: "quickbooks", label: "Post payouts to QuickBooks", hint: "Automatic posting of approved payouts", to: "/payouts", state: "not-built", status: "Not built" },
    { id: "links", label: "Quick links", hint: "Put the tools your agents use in front of them", to: "/integrations", state: links ? "done" : "todo", status: links ? `${links} links and tiles` : "None yet" },
  ];
}

/** A new agent's checklist. */
export function agentSetup(data: AppData, personId: string): SetupStep[] {
  const me = data.people.find((p) => p.id === personId);
  const acc = data.lwa?.accounts.find((a) => a.personId === personId);
  const signedIn = Boolean(acc && data.lwa?.session?.lwaId === acc.id);
  const profile = Boolean(me?.email && (acc?.recovery?.email || acc?.recovery?.phone));
  const files = data.transactions.filter((t) => t.agentId === personId && !isReferral(t)).length;
  return [
    { id: "signin", label: "Sign in", hint: "Your Lone Wolf Account", to: "/account", state: signedIn ? "done" : "todo", status: signedIn ? "Signed in" : "Not signed in" },
    { id: "profile", label: "Profile", hint: "A second way back into your account", to: "/account", state: profile ? "done" : "todo", status: profile ? "Complete" : "Add a recovery email or phone" },
    { id: "first", label: "First transaction", hint: "Start a file when a listing goes live or a buyer goes under contract", to: "/transactions", state: files ? "done" : "todo", status: files ? `${files} file${files === 1 ? "" : "s"}` : "None yet" },
    { id: "cap", label: "Where my cap stands", hint: "Paid toward your cap this year, on Home", to: "/", state: me?.capPlan ? "done" : "todo", status: me?.capPlan ? me.capPlan.label : "No cap plan yet: ask your broker" },
  ];
}

/** Who sees which checklist on Home: brokers who can manage settings get the brokerage's; agents get their own. */
export function setupFor(data: AppData, person: Person): { kind: "broker" | "agent"; steps: SetupStep[] } | null {
  if (person.role === "broker" && can(person, "settings.manage")) return { kind: "broker", steps: brokerSetup(data) };
  if (person.role === "agent") return { kind: "agent", steps: agentSetup(data, person.id) };
  return null;
}
