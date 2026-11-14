/**
 * Phase 7: guided walks (design choice). Run 8: four walks in the order of the story (one deal entered once, then
 * Rules, Pay, People); every step has a stable id; every walk ends on its measure and says how that ladders to the
 * lead measure (a target, not measured here).
 *
 * Phase 7 notes: One engine on top of /scenarios: a walk is at most 10 steps; each step names
 * a persona and a page, and may carry one action the viewer can do on that page. Next does the action only if the
 * viewer didn't (actions are the app's own, permission-checked), then opens the next step.
 *
 * Run 9 (merge): the one-deal walk gains "capfix" after "correct" (a cap-position correction through the same
 * correctPosting action), which makes it 10 steps, the maximum.
 *
 * Run 9 (C): the Rules walk ends on a land file approved the first time it is submitted (its measure), through the same
 * submit and review actions as the one-deal walk. The 48-hour deadline is its own two-step walk ("deadline"); the People
 * walk tells one story (one invitation to a working new agent) and the notices and departure steps are a second short
 * walk ("leaving"). Short walks carry no headline measure.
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
import { canSubmit, checklistFor, checklistLevel, computeRequirements } from "./requirements";
import { REFERRAL_DEAL, WALK_PAY_A, WALK_PAY_B, dayOne } from "./seed.7";
import { WALK_LEDGER } from "./seed.8";
import { WALK_CAP_FIX } from "./seed.9";
import { standing, TARGET_LABEL } from "./ledger";
import type { Action } from "./permissions";
import type { AppData } from "./types";

export type WalkId = "ledger" | "rules" | "pay" | "people" | "deadline" | "leaving";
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
export interface Walk {
  id: WalkId; pillar: "One deal" | "Pay" | "Rules" | "People"; title: string; promise: string;
  /** The target this walk ends on; not measured in a prototype. A short walk has none. */
  measure?: string;
  /** Run 9 (C): a short walk split out of a pillar walk. Reached from /scenarios and from the claims that point at it. */
  short?: true;
  steps: WalkStep[];
  /** Applied to the demo seed before step 1. */
  setup?: () => void;
}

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
const NOTICE = "Listing agreements: start the file within 48 hours";
/** A new agent already in onboarding in a second office (base seed): Houston Galleria, invited the day before. */
export const SECOND_OFFICE_RECRUIT = "r-elena";
const LAND = "tx-w7-land";
const exemptibleRule = (d: AppData) => {
  const t = tx(d, LAND);
  if (!t) return undefined;
  // Build critic X2: pinned to the brokerage-services notice (exemptible), with a reason that fits it.
  return computeRequirements(t, d, true).find((r) => r.rule.id === "tx-056" && r.rule.exemptible)?.rule;
};

/**
 * Run 9 (C): what the land file still needs, supplied by its agent through the app's own actions, in the order it
 * comes due: upload each required item, tick each required checklist step, and move the listing on until submission
 * opens (pre-closing). Nothing is written to the file directly.
 */
function supplyLandFile() {
  as("jordan", () => {
    for (let guard = 0; guard < 4; guard++) {
      const d = getState().data;
      const t = tx(d, LAND);
      if (!t || t.locked) return;
      for (const r of computeRequirements(t, d, true)) if (r.status === "required_now") A.uploadDoc(LAND, r.rule.id, r.rule.title);
      for (const c of checklistFor(t, d)) if (c.due && checklistLevel(c.item) === "required" && !c.done) A.toggleChecklistItem(LAND, c.item.id);
      if (t.phase === "pre_closing" || t.phase === "post_closing") return;
      A.advancePhase(LAND);
    }
  });
}
const landReady = (d: AppData) => { const t = tx(d, LAND); return Boolean(t && (t.locked || canSubmit(t, computeRequirements(t, d, true), d, true).ok)); };
/** Submit as the agent, then review as the people allowed to: the exemption, each document, broker approval. */
function submitAndApproveLand() {
  as("jordan", () => A.submitForReview(LAND));
  const d0 = getState().data;
  const office = tx(d0, LAND)?.officeId ?? "aus";
  as(who(d0, "exemption.decide", office), () => { for (const e of tx(getState().data, LAND)?.exemptions ?? []) if (e.state === "requested") A.decideExemption(LAND, e.ruleId, true); });
  as(who(d0, "doc.review", office), () => {
    A.bulkApproveDocs(getState().data.documents.filter((x) => x.txId === LAND && x.review === "on_file").map((x) => x.id));
    if (tx(getState().data, LAND)?.reviewStep === "preliminary") A.sendToBroker(LAND);
  });
  as(who(d0, "review.final", office), () => A.completeStage(LAND, "approval"));
}
/** Approved, submitted exactly once, never returned to the agent, and no document on it was ever rejected. */
export function approvedFirstTime(d: AppData, txId: string): boolean {
  const t = tx(d, txId);
  if (!t || !stageDone(d, txId, "approval")) return false;
  const said = (re: RegExp) => t.history.filter((h) => re.test(h.text)).length;
  if (said(/^Submitted for review/) !== 1 || said(/^Returned to agent/) > 0) return false;
  return !d.documents.some((x) => x.txId === txId && (x.review === "denied" || (x.thread ?? []).some((c) => c.kind === "rejected")));
}

const LINE = "Run the brokerage, not the spreadsheets.";
/** The lead measure, said the same way at the end of every walk. A target: nothing here measures it. */
export const LEAD = "add agents without adding back-office staff (agents per operations staff member)";
/** PM critic M10 (run 8): each walk says HOW its measure lets a brokerage add agents without adding staff. */
/** Run 9 (marketing critic M22): the mechanism, then the target. The lead measure is said once, at the end of the one-deal walk. */
const ladder = (m: string, how: string) => `${how} Target, not measured in a prototype: ${m}.`;
const LEAD_ONCE = `Lead measure, also a target: ${LEAD}.`;
/** Marketing critic M17: the Pay measure reads the same on the page, on the walk card and in the walk's last note. */
export const PAY_MEASURE = "No payout approved with the wrong cap";
const payoutStaff = (d: AppData) => who(d, "stage.funding", "sat");
const COURIER = { kind: "courier" as const, cents: 5000, reason: "Title company deducted a courier fee at closing" };

export const WALKS: Walk[] = [
  {
    id: "ledger", pillar: "One deal", title: "One deal, entered once", promise: "The form is the file that pays", measure: "times a closing is entered after the agent's file (none)",
    steps: [
      { id: "cap", title: "Farah has $600 left on her cap", persona: () => "farah", nav: () => ({ to: "/", hash: "cap" }),
        notice: `${LINE} One deal, start to books. Farah has $600 left on her cap for the year. This walk follows her closing at 1208 Larkspur Trail.` },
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
        notice: "This is the entry the approved payout would create in the brokerage's ledger: gross, the brokerage's share, fees, the agent's net. Stand-in data: nothing is sent to an accounting system from this prototype, and the connection is Planned." },
      { id: "correct", title: "A figure changes after posting", persona: payoutStaff, nav: () => ({ to: "/payouts", hash: `ledger-${WALK_LEDGER}` }),
        notice: "The title company deducted a $50 courier fee at closing. The posted entry is never edited: it is reversed and replaced, with who, when and why, and the fee is charged to the agent's net: $8,205.00 becomes $8,155.00. Stand-in data.",
        act: { label: "Record the correction", run: () => as(payoutStaff(getState().data), () => void A.correctPosting(WALK_LEDGER, COURIER)),
          done: (d) => (d.ledgerCorrections ?? []).some((c) => c.txId === WALK_LEDGER) } },
      // Run 9 (merge): a second correction on the same posted payout, of the cap position this time (WALK_CAP_FIX).
      { id: "capfix", title: "A closing from before Broker OS was missing from her cap", persona: payoutStaff, nav: () => ({ to: "/payouts", hash: `ledger-${WALK_LEDGER}` }),
        notice: "The cause is outside Broker OS: Farah's cap history from before the brokerage moved to Broker OS was incomplete. A closing from before she joined Broker OS had not been loaded, and nobody mis-keyed anything in Broker OS. Now the missing closing has been found, and this correction is how the record is put right. Without that closing counted, the brokerage took $600 on this deal where $300 was due. The entry is reversed and replaced again, the cap ledger gets a matching adjustment dated to the original approval, and Farah and her broker are told. Her net goes from $8,155.00 to $8,455.00: $300.00 more from this correction, $250.00 more than the payout first approved. Collecting from or paying the agent: Not built. Stand-in data.",
        act: { label: "Correct the cap position", run: () => as(payoutStaff(getState().data), () => void A.correctPosting(WALK_LEDGER, WALK_CAP_FIX)),
          done: (d) => (d.ledgerCorrections ?? []).some((c) => c.txId === WALK_LEDGER && c.kind === "cap") } },
      { id: "agent", title: "Farah sees the same trail", persona: () => "farah", nav: () => ({ to: "/transactions/$txId", params: { txId: WALK_LEDGER }, search: { tab: "history" } }),
        notice: "Her file's history shows the payout approved with the cap applied, then both corrections, each with its reason: the courier fee, and the cap position with the brokerage's share going from $600.00 to $300.00. Her net is now $8,455.00. She has not phoned anyone to ask. Stand-in data." },
      { id: "close", title: "Entered once", persona: () => "melissa", nav: () => ({ to: "/payouts", hash: `ledger-${WALK_LEDGER}` }),
        notice: `Nothing was entered again after the agent's file: review, the cap, the payout and the entry for the books all read from it. Two corrections later the standing entry still adds up: gross, less the brokerage's $300.00 and the fees, is her net of $8,455.00 (stand-in data). Starting that file from the signed form is Planned and is not shown here. ${ladder("times a closing is entered after the agent's file: none", "Every closing that is not entered again is time the payout and accounting staff get back.")} ${LEAD_ONCE}` },
    ],
  },
  {
    id: "rules", pillar: "Rules", title: "A land file, approved the first time", promise: "The file is right before it pays", measure: "files approved the first time they are submitted",
    // Run 9 (C): the simulated AI pre-review flags uploads at random; it is switched off for this walk (the
    // brokerage's own "AI on upload" setting), so the reviewer's approval in the last step is the only check on screen.
    setup: () => A.setAiOnUpload(false),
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
      { id: "exempt", title: "An exemption where the rule allows it", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: "The brokerage-services notice can be exempted: the seller signed one with the brokerage last spring, so Jordan asks, and the request goes to the reviewer.",
        act: { label: "Request an exemption", run: () => as("jordan", () => { const r = exemptibleRule(getState().data); if (r) A.requestExemption(LAND, r.id, "Signed IABS already on file from this seller's listing with us last spring"); }),
          done: (d) => (tx(d, LAND)?.exemptions.length ?? 0) > 0 } },
      { id: "none", title: "And none where it doesn't", persona: () => "jordan", nav: () => ({ to: "/transactions/$txId", params: { txId: LAND }, search: { tab: "documents" } }),
        notice: "Items the brokerage marked as never exempt have no exemption button, so Jordan supplies them. Weeks pass in one click here: the lot goes under contract, and he adds each document and ticks each checklist step as it comes due (AI pre-review is off in this walk).",
        act: { label: "Add each document as it comes due", run: supplyLandFile, done: landReady } },
      { id: "approved", title: "Approved the first time", persona: (d) => who(d, "doc.review", tx(d, LAND)?.officeId ?? "aus"), nav: () => ({ to: "/reviews/$txId", params: { txId: LAND } }),
        notice: `Jordan submits. The reviewer grants the exemption the rule allows and approves each document, and the broker gives final approval. The file could not be submitted incomplete, so the reviewer had nothing to send back for missing items. That is the share of returns this removes: a wrong or unsigned document would still be sent back. This is what the measure would count. ${ladder("files approved the first time they are submitted", "Every file approved first time is a file staff do not send back and review again.")}`,
        act: { label: "Submit, then approve", run: submitAndApproveLand, done: (d) => approvedFirstTime(d, LAND) } },
    ],
  },
  {
    id: "pay", pillar: "Pay", title: "An agent caps mid-deal", promise: "Entered once, paid from the approved file", measure: PAY_MEASURE,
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
        notice: `Farah gets the same notice and sees her cap at 100%: the rest of her year pays at her post-cap share. ${ladder(PAY_MEASURE, "No wrong caps means no refunds and no cap spreadsheet to keep.")}` },
    ],
  },
  {
    id: "people", pillar: "People", title: "One invitation to a working new agent", promise: "One invitation, the same setup in every office", measure: "days to set up a new agent",
    // Build critic X3: the walk starts as a day-one brokerage, so Home's setup checklist is the real starting point.
    // Re-check N3: only the data change; startWalk already reset the demo.
    setup: () => update((s) => void dayOne(s.data, "melissa")),
    steps: [
      { id: "home", title: "Setup starts on Home", persona: () => "melissa", nav: () => ({ to: "/" }),
        notice: `${LINE} People: Melissa's brokerage is new to Broker OS in this demo. Her setup checklist on Home shows what is left, and each step opens its screen.` },
      { id: "invite", title: "One invitation carries role, office and products", persona: () => "melissa", nav: () => ({ to: "/users" }),
        notice: "She adds Noah once: his role, his office and his products (the Lone Wolf apps he gets, here Cloud CMA) travel with the invitation.",
        act: { label: "Add Noah and send the invitation", run: () => as("melissa", () => {
          const r = A.createUser({ firstName: "Noah", lastName: "Walsh", email: NOAH, roleId: "agent", officeIds: ["aus"], sendInvite: true });
          if (r.ok) A.setProduct(r.userId, "cloudcma", true);
        }), done: (d) => Boolean(noahInv(d)) } },
      { id: "claim", title: "Noah sets up his sign-in", persona: () => null, nav: (d) => { const i = noahInv(d); return { to: "/lwa", search: { flow: "invite", i: i?.id ?? "", t: i?.mailToken ?? "" } }; },
        notice: "From the email: one step to create his account, with the details Melissa already entered.",
        act: { label: "Create Noah's account", run: () => { const i = noahInv(getState().data); if (!i) return; A.lwaSignOut(); A.lwaCreateAccount({ email: NOAH, firstName: "Noah", lastName: "Walsh", password: DEMO_PASSWORD, proof: { kind: "mail-token", inviteId: i.id, token: i.mailToken }, inviteId: i.id }); },
          done: (d) => Boolean(noahInv(d)?.acceptedAt) } },
      // Run 9 (C): onboarding starts from the invitation. Only the plan and the start date are new.
      { id: "checklist", title: "Onboarding starts from the invitation", persona: () => "melissa", nav: () => ({ to: "/onboarding" }),
        notice: "Melissa picks Noah from the invitations already sent (Invite agent, From an invitation already sent) and adds only his plan and start date. His name, email and office are not entered again.",
        act: { label: "Start Noah's onboarding from his invitation", run: () => as("melissa", () => { const u = noahUser(getState().data); if (u) A.inviteRecruit({ fromUserId: u.id, plan: "90/10 cap", startDate: getState().data.now.slice(0, 10) }); }),
          done: (d) => d.recruits.some((r) => r.email === NOAH) } },
      { id: "second", title: "The same checklist in a second office", persona: () => "melissa", nav: () => ({ to: "/onboarding/$recruitId", params: { recruitId: SECOND_OFFICE_RECRUIT } }),
        notice: "Elena was invited to the Houston office the day before. Her checklist has the same state items and the same brokerage items as Noah's in Austin; an office can add its own on top." },
      { id: "pipeline", title: "Where the new agent stands", persona: () => "melissa", nav: () => ({ to: "/onboarding" }),
        notice: `Every new agent, in every office, is in one list with what's done and what's waiting. No spreadsheet beside it. ${ladder("days to set up a new agent", "An agent set up from one invitation and one checklist takes no extra back-office hours in any office.")}` },
    ],
  },
  // ---------- Run 9 (C): two short walks, split out of Rules and People. No headline measure. ----------
  {
    id: "deadline", pillar: "Rules", short: true, title: "Files not started in 48 hours", promise: "A late file is flagged to staff and to the agent",
    steps: [
      { id: "flags", title: "Staff see what has no file after 48 hours", persona: () => "melissa", nav: () => ({ to: "/", hash: "start-flags" }),
        notice: "From the listing feed (stand-in data in this prototype; the live feed is Planned): listings on the market and purchases under contract with no file after the brokerage's 48 hours." },
      { id: "startflag", title: "Avery starts the flagged file", persona: () => "agent-3", nav: () => ({ to: "/", hash: "start-flags" }),
        notice: "The agent sees the same flag on Home and starts the file from it, address filled in. Nobody phones to ask where the file is.",
        act: { label: "Start the file", run: () => as("agent-3", () => void A.startFileFromMls("ML8120477")), done: (d) => Boolean(d.mlsListings.find((l) => l.mlsId === "ML8120477")?.txId) } },
    ],
  },
  {
    id: "leaving", pillar: "People", short: true, title: "Notices, and when someone leaves", promise: "A record of who confirmed, and files kept when an agent goes",
    steps: [
      { id: "notice", title: "A policy notice agents must confirm", persona: () => "melissa", nav: () => ({ to: "/notices" }),
        notice: "A change reaches every agent from the brokerage, with a record of who read it.",
        act: { label: "Send the notice", run: () => as("melissa", () => A.sendNotice({ title: NOTICE, body: "Start the file in Broker OS within 48 hours of a listing going on the market or a purchase going under contract.", audience: { officeIds: ["aus"], roles: ["agent"] }, requireAck: true })),
          done: (d) => d.notices.some((n) => n.title === NOTICE) } },
      { id: "ack", title: "Jordan confirms", persona: () => "jordan", nav: () => ({ to: "/notices" }),
        notice: "One click for the agent, and it is on his record.",
        act: { label: "Acknowledge", run: () => { const n = getState().data.notices.find((x) => x.title === NOTICE); if (n) as("jordan", () => A.ackNotice(n.id)); },
          done: (d) => Boolean(d.notices.find((x) => x.title === NOTICE)?.acks["jordan"]) } },
      { id: "readers", title: "Melissa sees who has confirmed", persona: () => "melissa", nav: () => ({ to: "/notices" }),
        notice: "The sender's view lists who has confirmed and who hasn't. Nobody is chased by email to find out." },
      { id: "leave", title: "When an agent leaves", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "agents" } }),
        notice: "Grant is leaving. His working files go to the managing broker; files already in review stay for the broker to settle. The list shows where each file went.",
        act: { label: "Record Grant's departure", run: () => as("melissa", () => { const id = A.startOffboarding({ personId: "agent-15", reason: "Joined another brokerage", lastDay: getState().data.now.slice(0, 10), reassignTo: "melissa" }); if (id) A.runOffboarding(id); }),
          done: (d) => Boolean(d.offboardings.find((o) => o.personId === "agent-15")?.retainedUntil) } },
      { id: "kept", title: "Kept for the retention period", persona: () => "melissa", nav: () => ({ to: "/onboarding", search: { tab: "agents" } }),
        notice: "The brokerage keeps Grant's files for its retention period (five years by default, set in your policies)." },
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
  // Build critic X10 (run 9): a saved step beyond the walk (an older, longer walk in storage) is no step at all.
  const step = w.steps[ws.step - 1];
  if (!step) return null;
  return { walk: w, n: ws.step, step };
}

/** Next: do this step's action if the viewer didn't, then open the next step. Returns false if the action couldn't run. */
export function next(): "next" | "finished" | "stuck" {
  const c = current();
  if (!c) {
    // No walk, or a saved step out of range: the walk ends cleanly and the stale marker goes.
    if (getState().session.walk) update((s) => void delete s.session.walk);
    return "finished";
  }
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

/** For tests: forget the snapshots, as a page reload does, so Back and "put this step back" have to replay from the seed. */
export const forgetSnapshots = () => { snaps = {}; };
/** For tests: the snapshot taken when step n opened, and the walk's seed. */
export const snapshotAt = (n: number) => snaps[n];
export const walkSeed = () => seedSnap;
/** Everyone who can manage settings could also be asked to run a step; used by the precondition test. */
export const canManage = (id: string) => { const p = getState().data.people.find((x) => x.id === id); return Boolean(p && can(p, "settings.manage")); };
export { REFERRAL_DEAL };
