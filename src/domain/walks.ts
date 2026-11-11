/**
 * Phase 7: guided walks (design choice). One engine on top of /scenarios: a walk is at most 10 steps; each step names
 * a persona and a page, and may carry one action the viewer can do on that page. Next does the action only if the
 * viewer didn't (actions are the app's own, permission-checked), then opens the next step.
 *
 * State: the engine snapshots data + session at the entry of every step. Back restores the snapshot of the previous
 * step (plan critic P1: a real snapshot, not a replay compared with a replay); Reset goes back to the walk's seed at
 * step 1; Exit leaves the data as it is. After a reload the snapshots are gone, so Back rebuilds by replaying from the
 * seed (same actions, same order).
 */
import * as A from "./actions";
import { canIn, can } from "./permissions";
import { getState, resetDemo, restoreState, update, type State } from "./store";
import { DEMO_PASSWORD } from "./seed.5";
import { computeRequirements } from "./requirements";
import { REFERRAL_DEAL, WALK_PAY_A, WALK_PAY_B, dayOne } from "./seed.7";
import type { Action } from "./permissions";
import type { AppData } from "./types";

export type WalkId = "pay" | "rules" | "people";
export interface Nav { to: string; params?: Record<string, string>; search?: Record<string, string>; hash?: string }
export interface WalkStep {
  title: string;
  /** What to notice, in one or two sentences. */
  notice: string;
  /** Persona in view; null = signed out (the claim screens). */
  persona: (d: AppData) => string | null;
  nav: (d: AppData) => Nav;
  act?: { label: string; run: () => void; done: (d: AppData) => boolean };
}
export interface Walk { id: WalkId; pillar: "Pay" | "Rules" | "People"; title: string; promise: string; steps: WalkStep[]; /** Applied to the demo seed before step 1. */ setup?: () => void }

const STAFF = ["priya", "tomas", "grace", "marcus", "dana", "melissa"];
/** First staff persona who may do this in that office (so the walk follows the permission rules, never bypasses them). */
export function who(d: AppData, action: Action, officeId: string): string {
  for (const id of STAFF) {
    const p = d.people.find((x) => x.id === id && !x.inactive);
    if (p && canIn(p, action, officeId)) return id;
  }
  return "melissa";
}
const as = (id: string, fn: () => void) => { A.setActor(id); fn(); };
const tx = (d: AppData, id: string) => d.transactions.find((t) => t.id === id);
const stageDone = (d: AppData, id: string, stage: string) => Boolean(tx(d, id)?.stages.find((s) => s.id === stage)?.done);
const NOAH = "noah.walsh@inbox.example";
const noahUser = (d: AppData) => d.lwa?.users.find((u) => u.email === NOAH);
const noahInv = (d: AppData) => { const u = noahUser(d); return d.lwa?.invitations.find((i) => i.userId === u?.id && !i.revokedAt); };
const noahPerson = (d: AppData) => noahUser(d)?.personId ?? null;
const NOTICE = "Listing agreements: start the file within 48 hours";
const LAND = "tx-w7-land";
const exemptibleRule = (d: AppData) => {
  const t = tx(d, LAND);
  if (!t) return undefined;
  // Build critic X2: pinned to the brokerage-services notice (exemptible), with a reason that fits it.
  return computeRequirements(t, d, true).find((r) => r.rule.id === "tx-056" && r.rule.exemptible)?.rule;
};

const LINE = "Run the brokerage, not the spreadsheets.";
export const WALKS: Walk[] = [
  {
    id: "pay", pillar: "Pay", title: "An agent caps mid-deal", promise: "Every agent paid right",
    steps: [
      { title: "Farah is on a prorated cap", persona: () => "farah", nav: () => ({ to: "/", hash: "cap" }),
        notice: `${LINE} Pay: Farah joined in October, so her $10,000 cap is prorated to $2,500. She has $600 left, and two closings today.` },
      { title: "She submits both closings", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_PAY_A } }),
        notice: "The same submit agents already know. Her documents were reviewed as they landed, so nothing is missing.",
        act: { label: "Submit both files", run: () => as("farah", () => { A.submitForReview(WALK_PAY_A); A.submitForReview(WALK_PAY_B); }),
          done: (d) => [WALK_PAY_A, WALK_PAY_B].every((id) => tx(d, id)?.lane !== "submission_required") } },
      { title: "Compliance approves both", persona: (d) => who(d, "doc.review", "sat"), nav: () => ({ to: "/reviews" }),
        notice: "Review, then broker approval, then confirmation: the file can't pay until it's clean.",
        act: { label: "Approve and confirm both", run: () => {
          const d0 = getState().data;
          for (const id of [WALK_PAY_A, WALK_PAY_B]) {
            if (tx(getState().data, id)?.reviewStep === "preliminary") as(who(d0, "doc.review", "sat"), () => A.sendToBroker(id));
            as(who(d0, "review.final", "sat"), () => A.completeStage(id, "approval"));
            as(who(d0, "stage.confirmation", "sat"), () => A.completeStage(id, "confirmation"));
          }
        }, done: (d) => [WALK_PAY_A, WALK_PAY_B].every((id) => stageDone(d, id, "confirmation")) } },
      { title: "Farah requests her payouts", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_PAY_B } }),
        notice: "One request per closing, as today. Nobody pulls a cap report first.",
        act: { label: "Request both payouts", run: () => as("farah", () => { A.requestFunding(WALK_PAY_A); A.requestFunding(WALK_PAY_B); }),
          done: (d) => [WALK_PAY_A, WALK_PAY_B].every((id) => Boolean(tx(d, id)?.funding)) } },
      { title: "Payouts: the first closing", persona: (d) => who(d, "stage.funding", "sat"), nav: () => ({ to: "/payouts", hash: WALK_PAY_A }),
        notice: "The cap is read as the payout is approved: the brokerage takes its full $450, leaving $150.",
        act: { label: "Post the first payout", run: () => as(who(getState().data, "stage.funding", "sat"), () => A.postCDA(WALK_PAY_A)), done: (d) => { const l = d.capLedger ?? []; const ia = l.findIndex((e) => e.txId === WALK_PAY_A), ib = l.findIndex((e) => e.txId === WALK_PAY_B); return ia >= 0 && (ib < 0 || ia < ib); } } },
      { title: "The second is cut to what's left", persona: (d) => who(d, "stage.funding", "sat"), nav: () => ({ to: "/payouts", hash: WALK_PAY_B }),
        notice: "The plan would take $600; only $150 is left, so the split is cut to $150. No overpayment to refund later.",
        act: { label: "Post the second payout", run: () => as(who(getState().data, "stage.funding", "sat"), () => A.postCDA(WALK_PAY_B)), done: (d) => stageDone(d, WALK_PAY_B, "funding") } },
      { title: "Her broker is told", persona: () => "melissa", nav: () => ({ to: "/tasks" }),
        notice: "The managing broker gets a task the moment Farah caps. No spreadsheet, no morning report." },
      { title: "Farah sees 100%", persona: () => "farah", nav: () => ({ to: "/", hash: "cap" }),
        notice: "Farah gets the same notice and sees her cap at 100%: the rest of her year pays at her post-cap split." },
      { title: "A referral counts once", persona: () => "melissa", nav: () => ({ to: "/reports", search: { tab: "production" } }),
        notice: "Avery closed 1500 W 6th St; Jordan referred it. Production counts the sale once, to Avery. Jordan's row shows the referral fee." },
      { title: "Jordan sees the referral, not the volume", persona: () => "jordan", nav: () => ({ to: "/", hash: "production" }),
        notice: "Jordan's own numbers show the referral and its fee, not $500,000 of volume, so year-end numbers are right without retraining agents. (Whether a referral also counts as a closing is still open.)" },
    ],
  },
  {
    id: "rules", pillar: "Rules", title: "A land deal, no exemption needed", promise: "Your policies, enforced",
    steps: [
      { title: "Your policies", persona: () => "melissa", nav: () => ({ to: "/checklists", hash: "policies" }),
        notice: `${LINE} Rules: the brokerage sets them once: the property before submit, a file within 48 hours, exemptions only where a rule allows.` },
      { title: "Jordan starts a land listing", persona: () => "jordan", nav: () => ({ to: "/transactions" }),
        notice: "He picks Land and leaves the address for later, the way agents do.",
        act: { label: "Start the land listing", run: () => as("jordan", () => void A.createTransaction({ id: LAND, side: "seller", address: "", price: 185_000, conditions: { land: true } })),
          done: (d) => Boolean(tx(d, LAND)) } },
      { title: "The checklist knows it's land", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: "House-only items (lead-based paint, seller's disclosure) are switched off, and the file says why. No exemption calls." },
      { title: "No property, no submit", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND } }),
        notice: "Every time the file opens it asks for the property, and submit names what's missing.",
        act: { label: "Set the property", run: () => as("jordan", () => void A.setTxAddress(LAND, "Lot 14, Cedar Hollow Rd")), done: (d) => Boolean(tx(d, LAND)?.address) } },
      { title: "The gate moves on", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND } }),
        notice: "With the property set, the prompt is gone and the gate moves on to the next thing the file needs." },
      { title: "Files not started in 48 hours", persona: () => "melissa", nav: () => ({ to: "/", hash: "start-flags" }),
        notice: "From the MLS feed (simulated): listings on the market and purchases under contract with no file after 48 hours." },
      { title: "Avery starts the flagged file", persona: () => "agent-3", nav: () => ({ to: "/", hash: "start-flags" }),
        notice: "The agent sees the same flag on Home and starts the file from it, address filled in.",
        act: { label: "Start the file", run: () => as("agent-3", () => void A.startFileFromMls("ML8120477")), done: (d) => Boolean(d.mlsListings.find((l) => l.mlsId === "ML8120477")?.txId) } },
      { title: "An exemption where the rule allows it", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: "The brokerage-services notice is exemptible: the seller signed one with the brokerage last spring, so Jordan asks for an exemption and it goes to the reviewer.",
        act: { label: "Request an exemption", run: () => as("jordan", () => { const r = exemptibleRule(getState().data); if (r) A.requestExemption(LAND, r.id, "Signed IABS already on file from this seller's listing with us last spring"); }),
          done: (d) => (tx(d, LAND)?.exemptions.length ?? 0) > 0 } },
      { title: "None where it doesn't", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: "Items the brokerage marked not exemptible have no exemption button. The rule holds without anyone chasing it." },
    ],
  },
  {
    id: "people", pillar: "People", title: "Set up once, leave cleanly", promise: "Set people up once",
    // Build critic X3: the walk starts as a day-one brokerage, so Home's setup checklist is the real starting point.
    // Re-check N3: only the data change; startWalk already reset the demo.
    setup: () => update((s) => void dayOne(s.data, "melissa")),
    steps: [
      { title: "Setup starts on Home", persona: () => "melissa", nav: () => ({ to: "/" }),
        notice: `${LINE} People: Melissa's brokerage has just moved to Broker OS: its roster and files came across, and her setup checklist on Home shows what's left. It takes her to Users, where one invitation carries Noah's role, office and products.`,
        act: { label: "Add Noah and send the invitation", run: () => as("melissa", () => {
          const r = A.createUser({ firstName: "Noah", lastName: "Walsh", email: NOAH, roleId: "agent", officeIds: ["aus"], sendInvite: true });
          if (r.ok) A.setProduct(r.userId, "cloudcma", true);
        }), done: (d) => Boolean(noahInv(d)) } },
      { title: "Noah claims his account", persona: () => null, nav: (d) => { const i = noahInv(d); return { to: "/lwa", search: { flow: "invite", i: i?.id ?? "", t: i?.mailToken ?? "" } }; },
        notice: "From the email: one step to create his Lone Wolf Account. Nobody types his details twice.",
        act: { label: "Create Noah's account", run: () => { const i = noahInv(getState().data); if (!i) return; A.lwaSignOut(); A.lwaCreateAccount({ email: NOAH, firstName: "Noah", lastName: "Walsh", password: DEMO_PASSWORD, proof: { kind: "mail-token", inviteId: i.id, token: i.mailToken }, inviteId: i.id }); },
          done: (d) => Boolean(noahInv(d)?.acceptedAt) } },
      { title: "One onboarding checklist", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "template" } }),
        notice: "The same checklist runs in every office: the state's items plus the brokerage's own.",
        act: { label: "Start Noah's onboarding", run: () => as("melissa", () => void A.inviteRecruit({ name: "Noah Walsh", email: NOAH, officeId: "aus", plan: "90/10 to a $10,000 cap", startDate: getState().data.now.slice(0, 10) })),
          done: (d) => d.recruits.some((r) => r.email === NOAH) } },
      { title: "Where Noah stands", persona: () => "melissa", nav: () => ({ to: "/onboarding" }),
        notice: "Every new agent is in one pipeline with what's done and what's waiting. No spreadsheet beside it." },
      { title: "A notice to acknowledge", persona: () => "melissa", nav: () => ({ to: "/notices" }),
        notice: "A change reaches every agent from the brokerage, with a record of who read it, instead of staff hearing about it later as complaints.",
        act: { label: "Send the notice", run: () => as("melissa", () => A.sendNotice({ title: NOTICE, body: "Start the file in Broker OS within 48 hours of a listing going on the market or a purchase going under contract.", audience: { officeIds: ["aus"], roles: ["agent"] }, requireAck: true })),
          done: (d) => d.notices.some((n) => n.title === NOTICE) } },
      { title: "Noah acknowledges", persona: (d) => noahPerson(d) ?? "jordan", nav: () => ({ to: "/notices" }),
        notice: "Agents acknowledge in one click; it's on their record.",
        act: { label: "Acknowledge", run: () => { const d = getState().data; const n = d.notices.find((x) => x.title === NOTICE); const p = noahPerson(d); if (n && p) as(p, () => A.ackNotice(n.id)); },
          done: (d) => { const n = d.notices.find((x) => x.title === NOTICE); const p = noahPerson(d); return Boolean(n && p && n.acks[p]); } } },
      { title: "Who has read it", persona: () => "melissa", nav: () => ({ to: "/notices" }),
        notice: "Melissa sees who acknowledged and who hasn't yet." },
      { title: "Grant leaves", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "agents" } }),
        notice: "His working files go to the managing broker; files already in review stay for the broker to settle.",
        act: { label: "Offboard Grant", run: () => as("melissa", () => { const id = A.startOffboarding({ personId: "agent-15", reason: "Joined another brokerage", lastDay: getState().data.now.slice(0, 10), reassignTo: "melissa" }); if (id) A.runOffboarding(id); }),
          done: (d) => Boolean(d.offboardings.find((o) => o.personId === "agent-15")?.retainedUntil) } },
      { title: "Kept for the retention period", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "agents" } }),
        notice: "The brokerage keeps Grant's files for its retention period (five years by default). Set it once in your policies." },
    ],
  },
];

export const walkById = (id: string) => WALKS.find((w) => w.id === id);

// ---------- engine ----------
let snaps: Record<number, State> = {};
let seedSnap: State | null = null;

function enter(w: Walk, n: number) {
  const step = w.steps[n - 1]!;
  const persona = step.persona(getState().data);
  if (persona) A.setActor(persona);
  else A.lwaSignOut();
  update((s) => { s.session.walk = { id: w.id, step: n }; s.session.client = "all"; });
  snaps[n] = structuredClone(getState());
}

/** Start (or restart) a walk from its seed: the demo data resets. */
export function startWalk(id: WalkId) {
  const w = walkById(id)!;
  resetDemo();
  w.setup?.();
  snaps = {};
  seedSnap = structuredClone(getState());
  enter(w, 1);
}

export function current(): { walk: Walk; n: number; step: WalkStep } | null {
  const ws = getState().session.walk;
  const w = ws && walkById(ws.id);
  if (!w || !ws) return null;
  return { walk: w, n: ws.step, step: w.steps[ws.step - 1]! };
}

/** Next: do this step's action if the viewer didn't, then open the next step. Returns false if the action couldn't run. */
export function next(): "next" | "finished" | "stuck" {
  const c = current();
  if (!c) return "finished";
  const { walk, n, step } = c;
  if (step.act && !step.act.done(getState().data)) {
    step.act.run();
    if (!step.act.done(getState().data)) {
      // The viewer changed something off-script; put the persona back and say so (plan critic P11).
      update((s) => void (s.session.walk = { id: walk.id, step: n }));
      return "stuck";
    }
  }
  if (n >= walk.steps.length) {
    exitWalk();
    return "finished";
  }
  enter(walk, n + 1);
  return "next";
}

/** Back: the state at the entry of the previous step (snapshot), or a replay from the seed after a reload. */
export function back() {
  const c = current();
  if (!c || c.n <= 1) return;
  const prev = snaps[c.n - 1];
  if (prev) { restoreState(structuredClone(prev)); return; }
  replayTo(c.walk.id, c.n - 1);
}

/** Put this step back the way it was when it opened (after an off-script change). */
export function restoreStep() {
  const c = current();
  if (!c) return;
  const snap = snaps[c.n];
  if (snap) restoreState(structuredClone(snap));
  else replayTo(c.walk.id, c.n);
}

export function resetWalk() {
  const c = current();
  if (!c) return;
  startWalk(c.walk.id);
}

export function exitWalk() {
  const c = current();
  // Re-check N1: a walk that changed the seed (People starts as a day-one brokerage) gives the demo back as it was.
  if (c?.walk.setup) { resetDemo(); snaps = {}; }
  update((s) => void delete s.session.walk);
}

export function replayTo(id: WalkId, n: number) {
  startWalk(id);
  for (let i = 1; i < n; i++) if (next() !== "next") break;
}

/** For tests: the snapshot taken when step n opened, and the walk's seed. */
export const snapshotAt = (n: number) => snaps[n];
export const walkSeed = () => seedSnap;
/** Everyone who can manage settings could also be asked to run a step; used by the precondition test. */
export const canManage = (id: string) => { const p = getState().data.people.find((x) => x.id === id); return Boolean(p && can(p, "settings.manage")); };
export { REFERRAL_DEAL };
