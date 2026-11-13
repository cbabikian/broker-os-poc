/**
 * Phase 7: guided walks (design choice). Run 8: four walks in the order of the story (one deal entered once, then
 * Rules, Pay, People); every step has a stable id; every walk ends on its measure and says how that ladders to the
 * lead measure (a target, not measured here).
 *
 * Phase 7 notes: One engine on top of /scenarios: a walk is at most 10 steps; each step names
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
import { WALK_LEDGER } from "./seed.8";
import { standing, TARGET_LABEL } from "./ledger";
import type { Action } from "./permissions";
import type { AppData } from "./types";

export type WalkId = "ledger" | "rules" | "pay" | "people";
export interface Nav { to: string; params?: Record<string, string>; search?: Record<string, string>; hash?: string }
export interface WalkStep {
  /** Stable id: claims and the status table point at steps by id, so reordering can't shift them (plan critic P4). */
  id: string;
  title: string;
  /** What to notice, in one or two sentences. */
  notice: string;
  /** Persona in view; null = signed out (the claim screens). */
  persona: (d: AppData) => string | null;
  nav: (d: AppData) => Nav;
  act?: { label: string; run: () => void; done: (d: AppData) => boolean };
}
export interface Walk { id: WalkId; pillar: "One deal" | "Pay" | "Rules" | "People"; title: string; promise: string; /** The target this walk ends on; not measured in a prototype. */ measure: string; steps: WalkStep[]; /** Applied to the demo seed before step 1. */ setup?: () => void }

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
/** The lead measure, said the same way at the end of every walk. A target: nothing here measures it. */
export const LEAD = "add agents without adding back-office staff (agents per operations staff member)";
/** PM critic M10 (run 8): each walk says HOW its measure lets a brokerage add agents without adding staff. */
const ladder = (m: string, how: string) => `Target for this walk, not measured in a prototype: ${m}. ${how} That is how a brokerage can ${LEAD}.`;
const payoutStaff = (d: AppData) => who(d, "stage.funding", "sat");
const COURIER = { kind: "courier" as const, cents: 5000, reason: "Title company deducted a courier fee at closing" };

export const WALKS: Walk[] = [
  {
    id: "ledger", pillar: "One deal", title: "One deal, entered once", promise: "The form is the file that pays", measure: "times a closing is entered after the agent's file (none)",
    steps: [
      { id: "cap", title: "Farah has $600 left on her cap", persona: () => "farah", nav: () => ({ to: "/", hash: "cap" }),
        notice: `${LINE} One deal, start to books. Farah joined in October, so her $10,000 cap is prorated to $2,500; $600 is left. This walk follows her closing at 1208 Larkspur Trail.` },
      { id: "file", title: "The file she started is the file that gets paid", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_LEDGER } }),
        notice: "The file says where it started: the listing agreement she signed. Forms and signing are Lone Wolf products outside this prototype, so that step is named here, not shown. Her documents were reviewed as they landed.",
        act: { label: "Submit the file", run: () => as("farah", () => A.submitForReview(WALK_LEDGER)), done: (d) => tx(d, WALK_LEDGER)?.lane !== "submission_required" } },
      { id: "review", title: "Staff approve the same file", persona: (d) => who(d, "doc.review", "sat"), nav: () => ({ to: "/reviews" }),
        notice: "Three checks on one file, by the people allowed to make them: review, broker approval, confirmation. Nobody re-keys the deal to do it.",
        act: { label: "Approve and confirm", run: () => {
          const d0 = getState().data;
          if (tx(getState().data, WALK_LEDGER)?.reviewStep === "preliminary") as(who(d0, "doc.review", "sat"), () => A.sendToBroker(WALK_LEDGER));
          as(who(d0, "review.final", "sat"), () => A.completeStage(WALK_LEDGER, "approval"));
          as(who(d0, "stage.confirmation", "sat"), () => A.completeStage(WALK_LEDGER, "confirmation"));
        }, done: (d) => stageDone(d, WALK_LEDGER, "confirmation") } },
      { id: "request", title: "Farah asks to be paid, from the file", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_LEDGER } }),
        notice: "The request is made from the file and carries its figures: the price, the commission and her plan. No commission sheet is kept beside it.",
        act: { label: "Request the payout", run: () => as("farah", () => A.requestFunding(WALK_LEDGER)), done: (d) => Boolean(tx(d, WALK_LEDGER)?.funding) } },
      { id: "payout", title: "The cap is applied on the deal", persona: payoutStaff, nav: () => ({ to: "/payouts", hash: WALK_LEDGER }),
        notice: "Her plan would take $900 on this closing. Only $600 is left on her cap, so the brokerage's share is limited to $600 as the payout is approved. The page shows all three: the plan's $900, the $600 left, and the $600 taken.",
        act: { label: "Approve the payout", run: () => as(payoutStaff(getState().data), () => A.postCDA(WALK_LEDGER)), done: (d) => Boolean(tx(d, WALK_LEDGER)?.funding?.posting) } },
      { id: "entry", title: "The entry for the books", persona: payoutStaff, nav: () => ({ to: "/payouts", hash: `ledger-${WALK_LEDGER}` }),
        notice: "This is the entry the approved payout would create in the brokerage's ledger: gross, the brokerage's share, fees, the agent's net. Simulated: nothing is sent to an accounting system from this prototype, and the connection is in development." },
      { id: "correct", title: "A figure changes after posting", persona: payoutStaff, nav: () => ({ to: "/payouts", hash: `ledger-${WALK_LEDGER}` }),
        notice: "The title company deducted a $50 courier fee at closing. The posted entry is never edited: it is reversed and replaced, with who, when and why, and the fee is charged to the agent's net. Split and cap corrections are not built.",
        act: { label: "Record the correction", run: () => as(payoutStaff(getState().data), () => void A.correctPosting(WALK_LEDGER, COURIER)),
          done: (d) => (d.ledgerCorrections ?? []).some((c) => c.txId === WALK_LEDGER) } },
      { id: "agent", title: "Farah sees the same trail", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_LEDGER }, search: { tab: "history" } }),
        notice: "Her file's history shows the payout approved with the cap applied, and the correction with its reason and her new net. She has not phoned anyone to ask." },
      { id: "close", title: "Entered once", persona: () => "melissa", nav: () => ({ to: "/payouts", hash: `ledger-${WALK_LEDGER}` }),
        notice: `Nothing was entered again after the agent's file: review, the cap, the payout and the entry for the books all read from it. Starting that file from the signed form is in development and is not shown here. ${ladder("times a closing is entered after the agent's file: none", "Every closing that is not entered again is time the payout and accounting staff get back.")}` },
    ],
  },
  {
    id: "rules", pillar: "Rules", title: "The rule holds without anyone chasing", promise: "The file is right before it pays", measure: "files approved the first time they are submitted",
    steps: [
      { id: "policies", title: "Your policies", persona: () => "melissa", nav: () => ({ to: "/checklists", hash: "policies" }),
        notice: `${LINE} Rules: the brokerage sets them once: the property before submit, a file within 48 hours, exemptions only where a rule allows.` },
      { id: "start", title: "Jordan starts a land listing", persona: () => "jordan", nav: () => ({ to: "/transactions" }),
        notice: "He picks Land and leaves the address for later, the way agents do.",
        act: { label: "Start the land listing", run: () => as("jordan", () => void A.createTransaction({ id: LAND, side: "seller", address: "", price: 185_000, conditions: { land: true } })),
          done: (d) => Boolean(tx(d, LAND)) } },
      { id: "land", title: "The checklist knows it's land", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: "House-only items (lead-based paint, seller's disclosure) are switched off, and the file says why. Nobody phones for an exemption." },
      { id: "property", title: "No property, no submit", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND } }),
        notice: "The banner asks for the property every time the file opens, and Submit is refused and names it. Try Submit first if you like. Once the property is set the banner goes and the file asks for the next thing it needs.",
        act: { label: "Set the property", run: () => as("jordan", () => void A.setTxAddress(LAND, "Lot 14, Cedar Hollow Rd")), done: (d) => Boolean(tx(d, LAND)?.address) } },
      { id: "flags", title: "Same policies, second rule: files not started in 48 hours", persona: () => "melissa", nav: () => ({ to: "/", hash: "start-flags" }),
        notice: "A different file and a different agent now. From the listing feed (simulated in this prototype; the live feed is in development): listings on the market and purchases under contract with no file after 48 hours." },
      { id: "startflag", title: "Avery starts the flagged file", persona: () => "agent-3", nav: () => ({ to: "/", hash: "start-flags" }),
        notice: "The agent sees the same flag on Home and starts the file from it, address filled in.",
        act: { label: "Start the file", run: () => as("agent-3", () => void A.startFileFromMls("ML8120477")), done: (d) => Boolean(d.mlsListings.find((l) => l.mlsId === "ML8120477")?.txId) } },
      { id: "exempt", title: "Back on Jordan's land file: an exemption where the rule allows it", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: "The brokerage-services notice can be exempted: the seller signed one with the brokerage last spring, so Jordan asks, and the request goes to the reviewer.",
        act: { label: "Request an exemption", run: () => as("jordan", () => { const r = exemptibleRule(getState().data); if (r) A.requestExemption(LAND, r.id, "Signed IABS already on file from this seller's listing with us last spring"); }),
          done: (d) => (tx(d, LAND)?.exemptions.length ?? 0) > 0 } },
      { id: "none", title: "And none where it doesn't", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: `Items the brokerage marked as never exempt have no exemption button. ${ladder("files approved the first time they are submitted", "Every file approved first time is a file staff do not send back and review again.")}` },
    ],
  },
  {
    id: "pay", pillar: "Pay", title: "An agent caps mid-deal", promise: "Entered once, paid from the approved file", measure: "payouts approved with the wrong cap (none)",
    steps: [
      { id: "cap", title: "Farah is on a prorated cap", persona: () => "farah", nav: () => ({ to: "/", hash: "cap" }),
        notice: `${LINE} Pay: Farah joined in October, so her $10,000 cap is prorated to $2,500. She has $600 left, and two closings today.` },
      { id: "submit", title: "She submits both closings", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_PAY_A } }),
        notice: "The same submit agents already know. Her documents were reviewed as they landed, so nothing is missing.",
        act: { label: "Submit both files", run: () => as("farah", () => { A.submitForReview(WALK_PAY_A); A.submitForReview(WALK_PAY_B); }),
          done: (d) => [WALK_PAY_A, WALK_PAY_B].every((id) => tx(d, id)?.lane !== "submission_required") } },
      { id: "approve", title: "Staff approve both files", persona: (d) => who(d, "doc.review", "sat"), nav: () => ({ to: "/reviews" }),
        notice: "Review, then broker approval, then confirmation, each by someone allowed to do it: the file can't pay until it's clean.",
        act: { label: "Approve and confirm both", run: () => {
          const d0 = getState().data;
          for (const id of [WALK_PAY_A, WALK_PAY_B]) {
            if (tx(getState().data, id)?.reviewStep === "preliminary") as(who(d0, "doc.review", "sat"), () => A.sendToBroker(id));
            as(who(d0, "review.final", "sat"), () => A.completeStage(id, "approval"));
            as(who(d0, "stage.confirmation", "sat"), () => A.completeStage(id, "confirmation"));
          }
        }, done: (d) => [WALK_PAY_A, WALK_PAY_B].every((id) => stageDone(d, id, "confirmation")) } },
      { id: "request", title: "Farah requests her payouts", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_PAY_B } }),
        notice: "One request per closing, as today. Nobody pulls a cap report first.",
        act: { label: "Request both payouts", run: () => as("farah", () => { A.requestFunding(WALK_PAY_A); A.requestFunding(WALK_PAY_B); }),
          done: (d) => [WALK_PAY_A, WALK_PAY_B].every((id) => Boolean(tx(d, id)?.funding)) } },
      { id: "first", title: "Payouts: the first closing", persona: payoutStaff, nav: () => ({ to: "/payouts", hash: WALK_PAY_A }),
        notice: "The cap is read as the payout is approved: the brokerage takes its full $450, leaving $150.",
        act: { label: "Approve the first payout", run: () => as(payoutStaff(getState().data), () => A.postCDA(WALK_PAY_A)), done: (d) => { const l = d.capLedger ?? []; const ia = l.findIndex((e) => e.txId === WALK_PAY_A), ib = l.findIndex((e) => e.txId === WALK_PAY_B); return ia >= 0 && (ib < 0 || ia < ib); } } },
      { id: "second", title: "The second is cut to what's left", persona: payoutStaff, nav: () => ({ to: "/payouts", hash: WALK_PAY_B }),
        notice: "The plan would take $600; only $150 is left, so the brokerage's share is limited to $150. Nothing to refund to the agent later.",
        act: { label: "Approve the second payout", run: () => as(payoutStaff(getState().data), () => A.postCDA(WALK_PAY_B)), done: (d) => stageDone(d, WALK_PAY_B, "funding") } },
      { id: "broker", title: "Her broker is told", persona: () => "melissa", nav: () => ({ to: "/tasks" }),
        notice: "The managing broker gets a task the moment Farah caps. No spreadsheet, no morning report." },
      { id: "agent", title: "Farah sees 100%", persona: () => "farah", nav: () => ({ to: "/", hash: "cap" }),
        notice: `Farah gets the same notice and sees her cap at 100%: the rest of her year pays at her post-cap share. ${ladder("no payout approved with the wrong cap", "No wrong caps means no refunds and no cap spreadsheet to keep.")}` },
    ],
  },
  {
    id: "people", pillar: "People", title: "Set up once, leave cleanly", promise: "One invitation, the same setup in every office", measure: "days to set up a new agent",
    // Build critic X3: the walk starts as a day-one brokerage, so Home's setup checklist is the real starting point.
    // Re-check N3: only the data change; startWalk already reset the demo.
    setup: () => update((s) => void dayOne(s.data, "melissa")),
    steps: [
      { id: "home", title: "Setup starts on Home", persona: () => "melissa", nav: () => ({ to: "/" }),
        notice: `${LINE} People: Melissa's brokerage is new to Broker OS in this demo. Her setup checklist on Home shows what is left, and each step opens its screen.` },
      { id: "invite", title: "One invitation carries role, office and products", persona: () => "melissa", nav: () => ({ to: "/users" }),
        notice: "She adds Noah once: his role, his office and the products he gets travel with the invitation.",
        act: { label: "Add Noah and send the invitation", run: () => as("melissa", () => {
          const r = A.createUser({ firstName: "Noah", lastName: "Walsh", email: NOAH, roleId: "agent", officeIds: ["aus"], sendInvite: true });
          if (r.ok) A.setProduct(r.userId, "cloudcma", true);
        }), done: (d) => Boolean(noahInv(d)) } },
      { id: "claim", title: "Noah sets up his sign-in", persona: () => null, nav: (d) => { const i = noahInv(d); return { to: "/lwa", search: { flow: "invite", i: i?.id ?? "", t: i?.mailToken ?? "" } }; },
        notice: "From the email: one step to create his account, with the details Melissa already entered.",
        act: { label: "Create Noah's account", run: () => { const i = noahInv(getState().data); if (!i) return; A.lwaSignOut(); A.lwaCreateAccount({ email: NOAH, firstName: "Noah", lastName: "Walsh", password: DEMO_PASSWORD, proof: { kind: "mail-token", inviteId: i.id, token: i.mailToken }, inviteId: i.id }); },
          done: (d) => Boolean(noahInv(d)?.acceptedAt) } },
      { id: "checklist", title: "One onboarding checklist", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "template" } }),
        notice: "The same checklist runs in every office: the state's items plus the brokerage's own.",
        act: { label: "Start Noah's onboarding", run: () => as("melissa", () => void A.inviteRecruit({ name: "Noah Walsh", email: NOAH, officeId: "aus", plan: "90/10 to a $10,000 cap", startDate: getState().data.now.slice(0, 10) })),
          done: (d) => d.recruits.some((r) => r.email === NOAH) } },
      { id: "pipeline", title: "Where Noah stands", persona: () => "melissa", nav: () => ({ to: "/onboarding" }),
        notice: "Every new agent is in one list with what's done and what's waiting. No spreadsheet beside it." },
      { id: "notice", title: "A policy notice agents must confirm", persona: () => "melissa", nav: () => ({ to: "/notices" }),
        notice: "A change reaches every agent from the brokerage, with a record of who read it.",
        act: { label: "Send the notice", run: () => as("melissa", () => A.sendNotice({ title: NOTICE, body: "Start the file in Broker OS within 48 hours of a listing going on the market or a purchase going under contract.", audience: { officeIds: ["aus"], roles: ["agent"] }, requireAck: true })),
          done: (d) => d.notices.some((n) => n.title === NOTICE) } },
      { id: "ack", title: "Noah confirms", persona: (d) => noahPerson(d) ?? "jordan", nav: () => ({ to: "/notices" }),
        notice: "One click for the agent, and it is on his record.",
        act: { label: "Acknowledge", run: () => { const d = getState().data; const n = d.notices.find((x) => x.title === NOTICE); const p = noahPerson(d); if (n && p) as(p, () => A.ackNotice(n.id)); },
          done: (d) => { const n = d.notices.find((x) => x.title === NOTICE); const p = noahPerson(d); return Boolean(n && p && n.acks[p]); } } },
      { id: "readers", title: "Melissa sees who has confirmed", persona: () => "melissa", nav: () => ({ to: "/notices" }),
        notice: "The sender's view lists who has confirmed and who hasn't. Nobody is chased by email to find out." },
      { id: "leave", title: "When an agent leaves", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "agents" } }),
        notice: "Grant is leaving. His working files go to the managing broker; files already in review stay for the broker to settle. The list shows where each file went.",
        act: { label: "Record Grant's departure", run: () => as("melissa", () => { const id = A.startOffboarding({ personId: "agent-15", reason: "Joined another brokerage", lastDay: getState().data.now.slice(0, 10), reassignTo: "melissa" }); if (id) A.runOffboarding(id); }),
          done: (d) => Boolean(d.offboardings.find((o) => o.personId === "agent-15")?.retainedUntil) } },
      { id: "kept", title: "Kept for the retention period", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "agents" } }),
        notice: `The brokerage keeps Grant's files for its retention period (five years by default, set in your policies). ${ladder("days to set up a new agent", "An agent set up from one invitation and one checklist takes no extra back-office hours in any office.")}` },
    ],
  },
];

/** 1-based index of a step by its stable id (0 when the walk has no such step). */
export const stepIndex = (walkId: WalkId, stepId: string) => (WALKS.find((w) => w.id === walkId)?.steps.findIndex((s) => s.id === stepId) ?? -1) + 1;
/** The standing simulated entry on the flagship walk's deal, for the coach notes and tests. */
export const walkLedgerNow = (d: AppData) => { const t = tx(d, WALK_LEDGER); return t ? standing(d, t) : undefined; };
export { TARGET_LABEL, WALK_LEDGER };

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
