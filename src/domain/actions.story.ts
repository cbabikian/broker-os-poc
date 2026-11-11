/**
 * Phase 7 writes: start a file (by hand or from a start-the-file flag), set the property, brokerage policies,
 * the payout target, quick links and SSO tiles, and the day-one brokerage demo start. Permissions are checked here.
 */
import { getState, resetDemo, update, type State } from "./store";
import { can, canIn, worksDealAs } from "./permissions";
import { dayOne } from "./seed.7";
import { syncLwaSession } from "./actions.lwa";
const setActor = (id: string) => update((s) => { s.session.actorId = id; syncLwaSession(s); });
import type { ConditionKey, QuickLink, RequiredDetail, Side, SsoTile, StageId, Transaction, TxType } from "./types";

const STAGE_ORDER: StageId[] = ["approval", "confirmation", "funding", "filing"];

export type StoryRes = { ok: true; id?: string } | { ok: false; error: string };
const fail = (error: string): StoryRes => ({ ok: false, error });
const actorOf = (s: State) => s.data.people.find((p) => p.id === s.session.actorId && !p.inactive);
let seq = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface NewTxInput {
  /** Scripted walks pass a fixed id so a replay lands on the same file. */
  id?: string;
  side: Side;
  type?: TxType;
  address: string;
  city?: string;
  price?: number;
  conditions?: Partial<Record<ConditionKey, boolean>>;
}

function makeTx(s: State, agentId: string, input: NewTxInput): Transaction {
  const agent = s.data.people.find((p) => p.id === agentId)!;
  const office = s.data.offices.find((o) => o.id === agent.officeId);
  const n = s.data.transactions.filter((t) => t.officeId === agent.officeId).length + 1;
  return {
    id: input.id ?? uid("tx"),
    ref: `${office?.code ?? "TX"}-${3000 + n}`,
    address: input.address.trim(),
    city: input.city ?? office?.city ?? "",
    type: input.type ?? "sale",
    side: input.side,
    officeId: agent.officeId,
    agentId,
    phase: "start",
    status: "active",
    price: input.price ?? 0,
    commissionPct: 3,
    listDate: s.data.now.slice(0, 10),
    conditions: { ...(input.conditions ?? {}) },
    parties: [],
    lane: "none",
    locked: false,
    stages: STAGE_ORDER.map((id) => ({ id, done: false })),
    exemptions: [],
    history: [{ at: s.data.now, by: s.session.actorId, text: "Transaction started" }],
    changeRequests: [],
    brokerOSAtStart: s.data.licenses.brokerOS,
  };
}

/** An agent starts their own file (address may be left blank; the required-details rule then holds submit). */
export function createTransaction(input: NewTxInput): StoryRes {
  const st = getState();
  const a = actorOf(st);
  if (!a || a.role !== "agent") return fail("Only an agent starts their own file here.");
  if (input.id && st.data.transactions.some((t) => t.id === input.id)) return { ok: true, id: input.id };
  let id = "";
  update((s) => {
    const tx = makeTx(s, a.id, input);
    id = tx.id;
    s.data.transactions.unshift(tx);
  });
  return { ok: true, id };
}

/** Set the property address on a file the actor works (agent of record), before it is locked. */
export function setTxAddress(txId: string, address: string): StoryRes {
  const st = getState();
  const a = actorOf(st);
  const tx = st.data.transactions.find((t) => t.id === txId);
  if (!a || !tx) return fail("Not found");
  // Build critic X12: whoever may submit the file (the agent, a TC or the broker) may set its property.
  // Re-check N4: the same rule as working the deal (agent, TC, broker, team lead or assistant with access to it).
  if (!worksDealAs(a, tx)) return fail("Only someone who works this file sets the property.");
  if (tx.locked || tx.filedAt || tx.status === "released") return fail("The file is locked.");
  if (!address.trim()) return fail("Enter the property address.");
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId)!;
    t.address = address.trim();
    t.history.push({ at: s.data.now, by: s.session.actorId, text: `Property set: ${t.address}` });
  });
  return { ok: true, id: txId };
}

/** Start the file from a start-the-file flag: only the listing's own agent. */
export function startFileFromMls(mlsId: string): StoryRes {
  const st = getState();
  const a = actorOf(st);
  const l = st.data.mlsListings.find((x) => x.mlsId === mlsId);
  if (!a || !l) return fail("Not found");
  if (a.id !== l.agentId) return fail("Only the agent on the listing starts its file.");
  if (l.txId) return { ok: true, id: l.txId };
  let id = "";
  update((s) => {
    const tx = makeTx(s, a.id, { id: `tx-${mlsId.toLowerCase()}`, side: l.kind === "purchase" ? "buyer" : "seller", address: l.address });
    if (l.kind === "purchase") { tx.phase = "contract"; tx.contractDate = (l.underContractAt ?? s.data.now).slice(0, 10); }
    tx.history.push({ at: s.data.now, by: s.session.actorId, text: `Started from MLS ${mlsId} (start-the-file deadline)` });
    id = tx.id;
    s.data.transactions.unshift(tx);
    s.data.mlsListings.find((x) => x.mlsId === mlsId)!.txId = tx.id;
  });
  return { ok: true, id };
}

const manages = (s: State) => {
  const a = actorOf(s);
  return Boolean(a && can(a, "settings.manage"));
};

/** Brokerage policies: required details, the start-the-file deadline, retention. Broker only (settings.manage). */
export function setPolicy(patch: { requiredDetails?: RequiredDetail[]; startDeadlineHours?: number; retentionYears?: number }): StoryRes {
  if (!manages(getState())) return fail("Only the managing broker sets brokerage policies.");
  if (patch.startDeadlineHours !== undefined && !(patch.startDeadlineHours >= 1 && patch.startDeadlineHours <= 24 * 30))
    return fail("Pick between 1 hour and 30 days.");
  if (patch.retentionYears !== undefined && !(patch.retentionYears >= 1 && patch.retentionYears <= 25))
    return fail("Pick between 1 and 25 years.");
  update((s) => Object.assign(s.data.settings, patch));
  return { ok: true };
}

export function setPayoutTarget(t: "backoffice" | "quickbooks"): StoryRes {
  if (!manages(getState())) return fail("Only the managing broker chooses where payouts are recorded.");
  // Build critic X5: the target is what postCDA follows (Back Office on, or QuickBooks with Broker OS-made CDAs).
  update((s) => { s.data.settings.payoutTarget = t; s.data.settings.backOffice = t === "backoffice"; });
  return { ok: true };
}

export function addQuickLink(input: Omit<QuickLink, "id">): StoryRes {
  if (!manages(getState())) return fail("Only the managing broker edits the brokerage's links.");
  if (!input.label.trim() || !/^https?:\/\//.test(input.url)) return fail("Enter a name and a link starting with https://");
  const id = uid("ql");
  update((s) => void (s.data.settings.quickLinks ??= []).push({ ...input, label: input.label.trim(), id }));
  return { ok: true, id };
}
export function removeQuickLink(id: string): StoryRes {
  if (!manages(getState())) return fail("Only the managing broker edits the brokerage's links.");
  update((s) => void (s.data.settings.quickLinks = (s.data.settings.quickLinks ?? []).filter((l) => l.id !== id)));
  return { ok: true };
}
export function moveQuickLink(id: string, by: -1 | 1): StoryRes {
  if (!manages(getState())) return fail("Only the managing broker edits the brokerage's links.");
  update((s) => {
    const list = s.data.settings.quickLinks ?? [];
    const i = list.findIndex((l) => l.id === id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
  });
  return { ok: true };
}
export function addSsoTile(input: Omit<SsoTile, "id">): StoryRes {
  if (!manages(getState())) return fail("Only the managing broker edits single sign-on tiles.");
  if (!input.label.trim() || !/^https?:\/\//.test(input.url)) return fail("Enter a name and a link starting with https://");
  const id = uid("sso");
  update((s) => void (s.data.settings.ssoTiles ??= []).push({ ...input, label: input.label.trim(), id }));
  return { ok: true, id };
}
export function removeSsoTile(id: string): StoryRes {
  if (!manages(getState())) return fail("Only the managing broker edits single sign-on tiles.");
  update((s) => void (s.data.settings.ssoTiles = (s.data.settings.ssoTiles ?? []).filter((l) => l.id !== id)));
  return { ok: true };
}

/** Demo start: a day-one brokerage, as its managing broker. Resets the demo data first. */
export function startDayOne(brokerId = "melissa") {
  resetDemo();
  update((s) => {
    dayOne(s.data, brokerId);
    s.session.client = "all";
    delete s.session.walk;
  });
  setActor(brokerId); // keeps the signed-in account in step with the persona (phase 5)
}

/** Office-scoped check used by the policies panel (office managers read, brokers change). */
export const canSetPolicies = (personId: string) => {
  const p = getState().data.people.find((x) => x.id === personId);
  return Boolean(p && can(p, "settings.manage"));
};
export const canReadPolicies = (personId: string, officeId: string) => {
  const p = getState().data.people.find((x) => x.id === personId);
  return Boolean(p && (can(p, "settings.manage") || canIn(p, "rules.manage", officeId)));
};

/** Demo panel: show the frozen earlier phases (they keep their old wording, including "Funding"). */
export const setShowEarlierPhases = (on: boolean) => update((s) => void (s.session.showEarlierPhases = on));
