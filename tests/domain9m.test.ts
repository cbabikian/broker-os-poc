/**
 * Run 9 (merge): the one-deal walk's cap-correction step ("capfix"), Back and Reset across it, the figures the later
 * steps quote, the cap ledger's adjustment labels, and the wording aligned to "stand-in data".
 */
import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as A from "../src/domain/actions";
import * as W from "../src/domain/walks";
import { getState, resetDemo, update } from "../src/domain/store";
import { capOffices, capRoster, capStatus, dealLines, dealShareCents, paidBeforeCents } from "../src/domain/cap";
import { reconciliation } from "../src/domain/ai4c";
import { seesPayoutLedger, visibleTransactions } from "../src/domain/permissions";
import { WALK_PAY_A, WALK_PAY_B } from "../src/domain/seed.7";
import { AFFILIATE, CLAIMS, LEAD_MEASURE, LINE, PROTO_LABEL, SIMULATED_STEPS, STATUS, SUBLINE, WHAT, NOT_CHECKED, isSimulated, statusAbove } from "../src/domain/claims";
import { balances, capLineNote, centsText, ledgerDeals, ledgerFor, NOT_BUILT_FEE, overCapText, postingSnapshot, resolveCorrection, splitCents, splitPlanChoices, standing } from "../src/domain/ledger";
import { WALK_LEDGER } from "../src/domain/seed.8";
import { WALK_CAP_FIX } from "../src/domain/seed.9";

const data = () => getState().data;
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const now = () => standing(data(), tx(WALK_LEDGER))!;
const step = (s: string) => W.walkById("ledger")!.steps.find((x) => x.id === s)!;
const adjustments = () => (data().capLedger ?? []).filter((e) => e.kind === "adjustment");
beforeEach(() => { resetDemo(); update((s) => void delete s.session.walk); });

describe("One-deal walk: the cap correction step", () => {
  it("ten steps, with capfix straight after correct", () => {
    const ids = W.walkById("ledger")!.steps.map((s) => s.id);
    expect(ids).toEqual(["cap", "file", "review", "request", "payout", "entry", "correct", "capfix", "agent", "close"]);
    expect(W.stepIndex("ledger", "capfix")).toBe(W.stepIndex("ledger", "correct") + 1);
    expect(step("capfix").title).toBe("A closing from before Broker OS was missing from her cap");
  });
  it("capfix applies WALK_CAP_FIX through the app's own action, as payout staff: share $600 to $300, net $8,155 to $8,455", () => {
    const n = W.stepIndex("ledger", "capfix");
    W.replayTo("ledger", n);
    expect(getState().session.walk).toEqual({ id: "ledger", step: n });
    const persona = W.current()!.step.persona(data())!;
    expect(persona).toBe(W.who(data(), "stage.funding", "sat"));
    expect(persona).not.toBe("farah");
    expect(splitCents(now())).toBe(60_000);
    expect(now().agentNetCents).toBe(815_500);
    expect(adjustments()).toEqual([]);
    const tasksBefore = data().tasks.length;
    expect(W.next()).toBe("next");
    const corr = data().ledgerCorrections!.at(-1)!;
    expect(corr.kind).toBe("cap");
    expect(corr.by).toBe(persona);
    expect(corr.reason).toBe(WALK_CAP_FIX.reason);
    expect(corr.kind === "cap" && corr.capPaidBeforeCents).toBe(WALK_CAP_FIX.capPaidBeforeCents);
    expect(splitCents(now())).toBe(30_000);
    expect(now().agentNetCents).toBe(845_500);
    // Reversed and replaced, never edited: two more entries, and every entry still balances.
    const es = ledgerFor(data(), tx(WALK_LEDGER));
    expect(es.map((e) => e.kind)).toEqual(["posting", "reversal", "replacement", "reversal", "replacement"]);
    for (const e of es) expect(balances(e), e.kind).toBe(true);
    // The cap ledger gets one matching adjustment, dated to the original approval.
    const adj = adjustments();
    expect(adj.length).toBe(1);
    expect(adj[0]!.correctionId).toBe(corr.id);
    expect(adj[0]!.effectiveAt).toBe(tx(WALK_LEDGER).funding!.posting!.at);
    expect(adj[0]!.brokerageShare).toBe(-300);
    expect(adj[0]!.positionFix).toBe(300);
    // She and her broker are told.
    expect(data().tasks.slice(tasksBefore).map((t) => t.assigneeId).sort()).toEqual(["farah", "melissa"]);
  });
  it("a second Next on capfix does not correct twice (the viewer may have done the step by hand)", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "capfix"));
    A.setActor(W.who(data(), "stage.funding", "sat"));
    expect(A.correctPosting(WALK_LEDGER, WALK_CAP_FIX).ok).toBe(true);
    expect(W.next()).toBe("next");
    expect(data().ledgerCorrections!.map((c) => c.kind)).toEqual(["courier", "cap"]);
    expect(adjustments().length).toBe(1);
  });
  it("after the whole walk: split 30000 cents, net 845500, and the deal's cap-ledger lines sum to the standing split", () => {
    const w = W.walkById("ledger")!;
    W.startWalk("ledger");
    for (let n = 1; n <= w.steps.length; n++) expect(W.next(), `step ${n}`).toBe(n === w.steps.length ? "finished" : "next");
    expect(splitCents(now())).toBe(30_000);
    expect(now().agentNetCents).toBe(845_500);
    expect(dealLines(data(), WALK_LEDGER).length).toBe(2);
    expect(dealLines(data(), WALK_LEDGER).reduce((n, e) => n + Math.round(e.brokerageShare * 100), 0)).toBe(splitCents(now()));
    expect(dealShareCents(data(), WALK_LEDGER)).toBe(30_000);
    // Her year: the $300 not counted plus $300 on this deal is still her $2,500 cap, and nothing is over it.
    const st = capStatus(data(), "farah")!;
    expect(st.paid).toBe(2500); expect(st.over).toBe(0);
    expect(now().vsApprovedCents).toBe(25_000);
    expect(now().netChangeCents).toBe(30_000);
  });
  it("Back across capfix restores the cap ledger, the corrections, the tasks and the file's history", () => {
    const n = W.stepIndex("ledger", "capfix");
    W.replayTo("ledger", n);
    const before = structuredClone({ cap: data().capLedger, corr: data().ledgerCorrections, tasks: data().tasks, history: tx(WALK_LEDGER).history });
    expect(W.next()).toBe("next");
    expect(getState().session.walk).toEqual({ id: "ledger", step: n + 1 });
    expect(data().ledgerCorrections!.length).toBe(2);
    W.back();
    expect(getState().session.walk).toEqual({ id: "ledger", step: n });
    expect(data().capLedger).toEqual(before.cap);
    expect(data().ledgerCorrections).toEqual(before.corr);
    expect(data().tasks).toEqual(before.tasks);
    expect(tx(WALK_LEDGER).history).toEqual(before.history);
    expect(now().agentNetCents).toBe(815_500);
    // Back once more, across the fee correction too.
    W.back();
    expect(data().ledgerCorrections).toEqual([]);
    expect(now().agentNetCents).toBe(820_500);
  });
  it("Back after a reload (no snapshots) rebuilds the same state by replaying from the seed", () => {
    // Critic X9a: the snapshots are really dropped here, so Back has to take its replay branch.
    const n = W.stepIndex("ledger", "agent");
    W.replayTo("ledger", n);
    expect(data().ledgerCorrections!.map((c) => c.kind)).toEqual(["courier", "cap"]);
    expect(W.snapshotAt(n - 1)).toBeDefined();
    W.forgetSnapshots();
    expect(W.snapshotAt(n - 1)).toBeUndefined();
    W.back();
    expect(getState().session.walk).toEqual({ id: "ledger", step: n - 1 });
    expect(data().ledgerCorrections!.map((c) => c.kind)).toEqual(["courier"]);
    expect(adjustments()).toEqual([]);
    expect(now().agentNetCents).toBe(815_500);
    expect(data().tasks.some((t) => /was corrected/.test(t.title))).toBe(false);
    // The replay took fresh snapshots on the way.
    expect(W.snapshotAt(n - 2)).toBeDefined();
    // "Put this step back" replays too when there is no snapshot: an off-script correction is gone.
    A.setActor(W.who(data(), "stage.funding", "sat"));
    expect(A.correctPosting(WALK_LEDGER, { kind: "wire", cents: 2500, reason: "Off-script wire fee" }).ok).toBe(true);
    expect(data().ledgerCorrections!.length).toBe(2);
    W.forgetSnapshots();
    W.restoreStep();
    expect(getState().session.walk).toEqual({ id: "ledger", step: n - 1 });
    expect(data().ledgerCorrections!.map((c) => c.kind)).toEqual(["courier"]);
    expect(now().agentNetCents).toBe(815_500);
  });
  it("Reset from the last step gives the seed back: no corrections, no adjustments, no tasks, the deal unposted", () => {
    resetDemo();
    const seed = structuredClone({ cap: data().capLedger, tasks: data().tasks.length });
    W.replayTo("ledger", W.walkById("ledger")!.steps.length);
    expect(data().ledgerCorrections!.length).toBe(2);
    W.resetWalk();
    expect(getState().session.walk).toEqual({ id: "ledger", step: 1 });
    expect(data().ledgerCorrections).toEqual([]);
    expect(data().capLedger).toEqual(seed.cap);
    expect(data().tasks.length).toBe(seed.tasks);
    expect(tx(WALK_LEDGER).funding).toBeUndefined();
  });
});

describe("The coach notes say what the data says", () => {
  it("the fee-correction note no longer says split and cap corrections are not built", () => {
    expect(step("correct").notice).not.toMatch(/not built/i);
    expect(W.WALKS.flatMap((w) => w.steps.map((s) => s.notice)).join(" ")).not.toMatch(/Split and cap corrections are not built/);
  });
  it("every figure the notes quote for the two corrections is the figure on the entry at that step", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "correct"));
    const approved = now().agentNetCents;
    expect(step("correct").notice).toContain(`${centsText(approved)} becomes ${centsText(approved - 5000)}`);
    W.next();
    const afterFee = now();
    W.next();
    const e = now();
    const note = step("capfix").notice;
    expect(note).toContain(`from ${centsText(afterFee.agentNetCents)} to ${centsText(e.agentNetCents)}`);
    expect(note).toContain(`${centsText(e.netChangeCents!)} more from this correction`);
    expect(note).toContain(`${centsText(e.vsApprovedCents!)} more than the payout first approved`);
    expect(note).toContain("took $600 on this deal where $300 was due");
    expect(note).toContain("Collecting from or paying the agent: Not built");
    expect(note).toContain("Stand-in data");
    expect(step("agent").notice).toContain(`Her net is now ${centsText(e.agentNetCents)}`);
    expect(step("agent").notice).toContain(`from ${centsText(splitCents(afterFee))} to ${centsText(splitCents(e))}`);
    expect(step("close").notice).toContain(`her net of ${centsText(e.agentNetCents)}`);
    expect(step("close").notice).toContain(`the brokerage's ${centsText(splitCents(e))}`);
  });
  it("the agent step opens her file's history, and that history carries both corrections with their reasons and her net", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "agent"));
    expect(W.current()!.step.persona(data())).toBe("farah");
    expect(step("agent").nav(data())).toEqual({ to: "/transactions/$txId", params: { txId: WALK_LEDGER }, search: { tab: "history" } });
    const h = tx(WALK_LEDGER).history.map((x) => x.text);
    expect(h.some((t) => /Cap: brokerage split cut/.test(t))).toBe(true);
    const fixes = h.filter((t) => /^Posted payout corrected/.test(t));
    expect(fixes.length).toBe(2);
    expect(fixes[0]).toContain("Title company deducted a courier fee at closing");
    expect(fixes[1]).toContain(WALK_CAP_FIX.reason);
    expect(fixes[1]).toContain("share $600.00 to $300.00");
    expect(fixes[1]).toContain("agent net now $8,455.00");
  });
  it("coach notes say stand-in data, not simulated, and the page's fixed wording is untouched", () => {
    const notes = W.WALKS.flatMap((w) => w.steps.map((s) => `${s.title} ${s.notice}`)).join("\n");
    expect(notes).not.toMatch(/simulated/i);
    expect(W.walkById("ledger")!.steps.find((s) => s.id === "entry")!.notice).toMatch(/Stand-in data: nothing is sent to an accounting system/);
    expect(W.walkById("deadline")!.steps[0]!.notice).toMatch(/stand-in data in this prototype; the live feed is Planned/);
    expect(W.LEAD).toBe("add agents without adding back-office staff (agents per operations staff member)");
  });
});

describe("Claims and status rows after the merge", () => {
  it("the correction claim opens the first correction step, keeps the stand-in flag, and capfix is a declared stand-in step", () => {
    const c = CLAIMS.find((x) => x.id === "pay-correct")!;
    expect(c.step).toEqual({ id: "ledger", step: "correct" });
    expect(c.standIn).toBe(true);
    expect(W.stepIndex("ledger", "capfix")).toBe(W.stepIndex(c.step!.id, c.step!.step) + 1);
    expect(SIMULATED_STEPS).toContain("ledger:capfix");
    expect(isSimulated({ id: "ledger", step: "capfix" })).toBe(true);
    const row = STATUS.find((r) => r.claimId === "pay-correct")!;
    expect(PROTO_LABEL[row.protoKind]).toBe("In this prototype · stand-in data");
  });
  it("six rows were not part of the code read and stay Not checked; the sentence above the table counts from the rows", () => {
    const unchecked = STATUS.filter((r) => r.today === undefined).map((r) => r.claimId);
    expect(unchecked).toEqual(["rules-set", "rules-exempt", "rules-mls", "pay-told", "people-leave", "people-api"]);
    const have = STATUS.filter((r) => typeof r.today === "string").length, fresh = STATUS.filter((r) => r.today === null).length;
    expect(have + fresh + unchecked.length).toBe(STATUS.length);
    expect(statusAbove()).toBe(`For ${have} of these ${STATUS.length} steps a separate Lone Wolf product does all or part of it today. ${fresh} are new. ${unchecked.length} were not checked. None are joined yet. Broker OS is the work of building the new ones and joining all ${STATUS.length}.`);
    const page = readFileSync("src/routes/broker-os.tsx", "utf8");
    expect(page).toContain("NOT_CHECKED");
    expect(NOT_CHECKED).toBe("Not checked");
  });
});

describe("Cap ledger page: adjustment lines are labelled", () => {
  it("an ordinary posted line has no adjustment note; the walk's adjustment has a chip, both dates, the reason and the position fix", () => {
    W.replayTo("ledger", W.walkById("ledger")!.steps.length);
    const [posted, adj] = dealLines(data(), WALK_LEDGER);
    expect(capLineNote(data(), posted!)).toBeNull();
    const note = capLineNote(data(), adj!)!;
    expect(note.chip).toBe("Adjustment");
    expect(note.dates).toBe("effective Oct 28, 2026 · recorded Oct 28, 2026");
    expect(note.share).toBe("brokerage's share -$300.00");
    expect(note.reason).toBe(WALK_CAP_FIX.reason);
    expect(note.positionFix).toBe("Cap paid before this deal corrected by +$300.00");
  });
  it("the effective date is the original approval's even when the correction is recorded later; a split correction has no position fix", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "capfix"));
    update((s) => void (s.data.now = "2026-11-05T15:00:00.000Z"));
    A.setActor(W.who(data(), "stage.funding", "sat"));
    expect(A.correctPosting(WALK_LEDGER, { kind: "split", plan: "80/20 split", reason: "The plan on the commission sheet was the wrong one" }).ok).toBe(true);
    const adj = adjustments().at(-1)!;
    const note = capLineNote(data(), adj)!;
    expect(note.dates).toBe("effective Oct 28, 2026 · recorded Nov 5, 2026");
    expect(note.reason).toBe("The plan on the commission sheet was the wrong one");
    expect(note.positionFix).toBeUndefined();
    // A line whose correction is not in the data still reads as an adjustment, without a reason.
    expect(capLineNote({ ...data(), ledgerCorrections: [] }, adj)).toEqual({ chip: "Adjustment", dates: note.dates, share: note.share });
  });
  it("one plain line when the year stands over the cap, and none when it does not", () => {
    expect(overCapText(0)).toBeNull();
    expect(overCapText(150)).toBe("Taken this year is $150.00 over the cap. A later payout may need a correction.");
    // From the data: a position fix larger than what was left puts Farah's year over her cap.
    W.replayTo("ledger", W.stepIndex("ledger", "capfix"));
    update((s) => void s.data.capLedger!.push({ id: "t-over", kind: "adjustment", agentId: "farah", txId: WALK_LEDGER, at: s.data.now, effectiveAt: s.data.now, recordedAt: s.data.now,
      gross: 0, plannedShare: 0, brokerageShare: 0, positionFix: 150, cutToRemainder: false, remainingAfter: 0, by: "marcus" }));
    const st = capStatus(data(), "farah")!;
    expect(st.over).toBe(150);
    expect(overCapText(st.over)).toContain("$150.00 over the cap");
  });
  it("the page renders the labels from those helpers and stays free of 'Funding' and decision ids on screen", () => {
    const src = readFileSync("src/features/funding/CapLedger.tsx", "utf8");
    expect(src).toMatch(/const adj = capLineNote\(data, e\)/);
    expect(src).toMatch(/<Chip tone="info">\{adj\.chip\}<\/Chip>/);
    expect(src).toMatch(/\{adj\.dates\}/);
    expect(src).toMatch(/adj\.positionFix/);
    expect(src).toMatch(/Reason: \$\{adj\.reason\}/);
    expect(src).toMatch(/overCapText\(status\.over\)/);
    // The block this run added (the over-cap line and the adjustment row), plus everything the helpers can say.
    const block = src.slice(src.indexOf("{overCapText(status.over) && ("), src.indexOf('<span className="w-24 text-muted-foreground">{shortDate(e.at)}'));
    expect(block.length).toBeGreaterThan(500);
    W.replayTo("ledger", W.walkById("ledger")!.steps.length);
    const said = [block, overCapText(150)!, ...adjustments().flatMap((e) => Object.values(capLineNote(data(), e)!))].join("\n");
    expect(said).not.toMatch(/fund(ing|ed)/i);
    expect(said).not.toMatch(/\bD\d{1,2}\b/);
  });
});

describe("Payout page wording and the request's fields", () => {
  it("the target line no longer says figures are typed, and both branches carry the stand-in label", () => {
    const page = readFileSync("src/routes/payouts.tsx", "utf8");
    expect(page).not.toMatch(/Splits typed|typed by the bookkeeper|\(mocked\)|mocked here/);
    expect(page).toContain("QuickBooks target: once approved, the entry below is what would be sent; no connection yet (stand-in data)");
    expect(page).toMatch(/Back Office target: figures stand in for Back Office's calculation; once approved, the entry below is what would be sent; no connection yet \(stand-in data\)/);
  });
  it("FundingRequest no longer declares a price, split, closing date or title company, and nothing in the product reads one", () => {
    const types = readFileSync("src/domain/types.ts", "utf8");
    const decl = types.slice(types.indexOf("export interface FundingRequest"), types.indexOf("postedAt?: string;"));
    expect(decl).not.toMatch(/requested(Price|Split|ClosingDate|TitleCompany)\??:/);
    for (const t of data().transactions.filter((x) => x.funding))
      for (const k of ["requestedPrice", "requestedSplit", "requestedClosingDate", "requestedTitleCompany"]) expect(k in t.funding!, `${t.id} ${k}`).toBe(false);
  });
});

// ---------- Critic fixes (run 9) ----------
const person = (id: string) => data().people.find((p) => p.id === id)!;
const staff = () => W.who(data(), "stage.funding", "sat");
const now0 = (id: string) => standing(data(), tx(id))!;
/** One of Farah's closings from her file to an approved payout, through the app's own actions. */
function pay(id: string) {
  const d0 = data();
  A.setActor("farah"); A.submitForReview(id);
  if (tx(id).reviewStep === "preliminary") { A.setActor(W.who(d0, "doc.review", "sat")); A.sendToBroker(id); }
  A.setActor(W.who(d0, "review.final", "sat")); A.completeStage(id, "approval");
  A.setActor(W.who(d0, "stage.confirmation", "sat")); A.completeStage(id, "confirmation");
  A.setActor("farah"); A.requestFunding(id);
  A.setActor(staff()); A.postCDA(id);
  expect(tx(id).funding?.posting, id).toBeDefined();
}
const post = (id: string) => update((s) => { const t = s.data.transactions.find((x) => x.id === id)!; t.funding ??= { requestedAt: s.data.now, by: t.agentId, recipe: "standard" }; t.funding.posting = postingSnapshot(s.data, t, "marcus", s.data.now); });

describe("X1: a cap position above the cap is the true figure and is accepted", () => {
  it("the form's pre-filled value (what the cap ledger has) is accepted once an earlier correction put the year past the cap", () => {
    pay(WALK_PAY_A); pay(WALK_PAY_B);
    A.setActor(staff());
    expect(A.correctPosting(WALK_PAY_A, { kind: "split", plan: "80/20 cap", reason: "The plan on the commission sheet was the wrong one" }).ok).toBe(true);
    const prefilled = paidBeforeCents(data(), WALK_PAY_B)!;
    expect(prefilled).toBe(280_000);
    expect(prefilled).toBeGreaterThan(capStatus(data(), "farah")!.cap * 100);
    const r = resolveCorrection(data(), tx(WALK_PAY_B), { kind: "cap", capPaidBeforeCents: prefilled, reason: "Her cap was already met" });
    expect(r.ok).toBe(true);
    expect(r.ok && r.cap!.positionFixCents).toBe(0);
    expect(r.ok && r.cap!.shareDiffCents).toBe(-15_000);
    expect(A.correctPosting(WALK_PAY_B, { kind: "cap", capPaidBeforeCents: prefilled, reason: "Her cap was already met" }).ok).toBe(true);
    // Shares taken: $1,900 before, $900, $0. That is $300 over a $2,500 cap, and the page says so.
    expect(capStatus(data(), "farah")!.over).toBe(300);
    expect(overCapText(capStatus(data(), "farah")!.over)).toContain("$300.00 over the cap");
    expect(readFileSync("src/domain/ledger.ts", "utf8")).not.toMatch(/more than the cap for the year/);
  });
});

describe("X2: a plan correction across transaction-fee schedules is refused, both ways", () => {
  const WHY = "The plan on the commission sheet was the wrong one";
  it("from a $150-fee plan to the $395-fee plan: refused, nothing written, and the picker leaves it out with one line", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "correct"));
    A.setActor(staff());
    const before = structuredClone(now());
    expect(A.correctPosting(WALK_LEDGER, { kind: "split", plan: "100% + fee", reason: WHY })).toEqual({ ok: false, error: "Not built: changing to or from a plan with a different transaction fee." });
    expect(now()).toEqual(before);
    expect(data().ledgerCorrections).toEqual([]);
    const c = splitPlanChoices(data(), tx(WALK_LEDGER));
    expect(c.leftOut.map((p) => p.name)).toEqual(["100% + fee"]);
    expect(c.offered.map((p) => p.name)).toEqual(["70/30 split", "80/20 cap", "80/20 split", "90/10 cap"]);
    // A plan with the same fee still goes through, and the fee line on the entry is the one that plan carries.
    expect(A.correctPosting(WALK_LEDGER, { kind: "split", plan: "80/20 split", reason: WHY }).ok).toBe(true);
    expect(now().lines.find((l) => l.label === "Transaction fee")!.cents).toBe(15_000);
    const panel = readFileSync("src/features/funding/LedgerPanel.tsx", "utf8");
    expect(panel).toMatch(/const \{ offered: plans, leftOut \} = splitPlanChoices\(data, tx\)/);
    expect(panel).toMatch(/\$\{NOT_BUILT_FEE\} \(\$\{leftOut\.map/);
    expect(NOT_BUILT_FEE).toBe("Not built: changing to or from a plan with a different transaction fee");
  });
  it("from the $395-fee plan to a $150-fee plan: refused the same way", () => {
    // Farah is put on the 100% plan before her closing is paid, so the posted entry carries the $395 fee.
    update((s) => { const f = s.data.people.find((p) => p.id === "farah")!; f.plan = "100% + fee"; delete f.capPlan; });
    pay(WALK_PAY_A);
    expect(now0(WALK_PAY_A).lines.find((l) => l.label === "Transaction fee")!.cents).toBe(39_500);
    A.setActor(staff());
    for (const plan of ["80/20 split", "70/30 split", "90/10 cap"]) {
      expect(A.correctPosting(WALK_PAY_A, { kind: "split", plan, reason: WHY }), plan).toEqual({ ok: false, error: `${NOT_BUILT_FEE}.` });
    }
    expect(data().ledgerCorrections).toEqual([]);
    const c = splitPlanChoices(data(), tx(WALK_PAY_A));
    expect(c.offered.map((p) => p.name)).toEqual(["100% + fee"]);
    expect(c.leftOut.length).toBeGreaterThan(2);
    // A fee correction is unaffected.
    expect(A.correctPosting(WALK_PAY_A, { kind: "courier", cents: 5000, reason: "Courier fee at closing" }).ok).toBe(true);
  });
});

describe("X3: who sees ledger entries and correction reasons", () => {
  it("an agent-role viewer only where they are the paid agent; staff only with payout approval for that office, or a broker covering it", () => {
    post("tx-007"); // Jordan's Austin closing
    const sees = (id: string, txId: string) => ledgerDeals(data().transactions, person(id)).some((t) => t.id === txId);
    // Mia assists Jordan and can open his file, but his ledger entry and its correction reasons are not hers to see.
    expect(visibleTransactions(data(), person("mia"), "all").some((t) => t.id === "tx-007")).toBe(true);
    expect(ledgerDeals(visibleTransactions(data(), person("mia"), "all"), person("mia"))).toEqual([]);
    expect(sees("mia", "tx-007")).toBe(false);
    expect(sees("jordan", "tx-007")).toBe(true);
    // Staff of the deal's office who approve payouts, and the broker: yes.
    expect(sees("marcus", "tx-007")).toBe(true);
    expect(sees("melissa", "tx-007")).toBe(true);
    // An office manager of another office, a transaction coordinator and compliance reviewers: no.
    expect(sees("grace", "tx-007")).toBe(false);
    expect(sees("dana", "tx-007")).toBe(false);
    expect(sees("priya", "tx-007")).toBe(false);
    expect(sees("tomas", "tx-007")).toBe(false);
  });
  it("the same for a San Antonio deal: a TC of another office and the reviewers see nothing, its own office manager does", () => {
    W.replayTo("ledger", W.walkById("ledger")!.steps.length);
    const sees = (id: string) => ledgerDeals(data().transactions, person(id)).some((t) => t.id === WALK_LEDGER);
    expect(person("dana").role).toBe("tc"); expect(person("dana").officeId).not.toBe(tx(WALK_LEDGER).officeId);
    expect(person("priya").role).toBe("reviewer"); expect(person("tomas").role).toBe("reviewer");
    for (const id of ["dana", "priya", "tomas", "marcus", "mia", "jordan"]) expect(sees(id), id).toBe(false);
    for (const id of ["farah", "grace", "melissa"]) expect(sees(id), id).toBe(true);
    // The rule itself, by office.
    expect(seesPayoutLedger(person("marcus"), "aus")).toBe(true);
    expect(seesPayoutLedger(person("marcus"), "sat")).toBe(false);
    expect(seesPayoutLedger(person("farah"), "sat")).toBe(false); // an agent sees her own through the record, not the office
    expect(readFileSync("src/domain/ledger.ts", "utf8")).not.toMatch(/coversOffice/);
  });
});

describe("X4: the paid agent cannot act on the blocks in front of their own payout", () => {
  const waiting = () => data().transactions.find((t) => t.scenario === "Approved, waiting on payout")!;
  const own = (id: string, who: string) => update((s) => void (s.data.transactions.find((t) => t.id === id)!.agentId = who));
  it("aiDraftCda: refused for the paid agent even with payout rights; allowed for the same person on someone else's payout", () => {
    const t = waiting(); const agent = t.agentId;
    own(t.id, "marcus"); A.setActor("marcus"); A.aiDraftCda(t.id);
    expect(tx(t.id).aiCdaDraft).toBeUndefined();
    own(t.id, agent); A.setActor("marcus"); A.aiDraftCda(t.id);
    expect(tx(t.id).aiCdaDraft).toBeDefined();
  });
  it("clearAiAnomaly: refused for the paid agent; the block stays", () => {
    const t = waiting(); const agent = t.agentId;
    A.setActor("marcus"); A.aiDraftCda(t.id);
    update((s) => { const d = s.data.transactions.find((x) => x.id === t.id)!.aiCdaDraft!; if (!d.anomalies.length) d.anomalies.push({ id: "t-block", severity: "block", title: "Price differs", detail: "For the test" } as never); for (const a of d.anomalies) delete a.cleared; });
    const a = tx(t.id).aiCdaDraft!.anomalies[0]!;
    own(t.id, "marcus"); A.setActor("marcus"); A.clearAiAnomaly(t.id, a.id);
    expect(tx(t.id).aiCdaDraft!.anomalies.find((x) => x.id === a.id)!.cleared).toBeUndefined();
    own(t.id, agent); A.setActor("marcus"); A.clearAiAnomaly(t.id, a.id);
    expect(tx(t.id).aiCdaDraft!.anomalies.find((x) => x.id === a.id)!.cleared).toBeDefined();
  });
  it("decideCheck: refused for the paid agent; nothing is recorded", () => {
    const id = "tx-4c-pkg-h1"; const agent = tx(id).agentId;
    const price = reconciliation(data(), tx(id))!.disagree.find((c) => c.fact === "price")!;
    own(id, "marcus"); A.setActor("marcus");
    A.decideCheck(id, "price", price.source.documentId, price.source.lineStart, "checked", "looked at the amendment");
    expect(tx(id).aiDecisions ?? {}).toEqual({});
    own(id, agent); A.setActor("marcus");
    A.decideCheck(id, "price", price.source.documentId, price.source.lineStart, "checked", "looked at the amendment");
    expect(Object.keys(tx(id).aiDecisions ?? {}).length).toBe(1);
  });
});

describe("X5, X6: labels that overclaimed, and the stand-in flag on pain lines", () => {
  const claim = (id: string) => CLAIMS.find((c) => c.id === id)!;
  it("the live feed, the joined file and the affiliate join line are Planned and open no step", () => {
    for (const id of ["rules-mls", "why-one", "aff-join"]) { expect(claim(id).state, id).toBe("planned"); expect(claim(id).step, id).toBeUndefined(); expect(claim(id).standIn, id).toBeUndefined(); }
    expect(claim("aff-join").text).toBe("If you already own Lone Wolf forms and accounting, they join into one file");
    expect(claim("why-one").text).toBe("Joined, the form the agent fills in is the file staff review and the file commission pays from");
    expect(claim("rules-mls").text).toBe("A live listing feed for the deadline");
    expect(PROTO_LABEL[STATUS.find((r) => r.claimId === "rules-mls")!.protoKind]).toBe("Not in this prototype");
    // The deadline itself still shows, on sample listings, with the flag.
    expect(claim("rules-deadline")).toMatchObject({ state: "prototype", step: { id: "deadline", step: "flags" }, standIn: true });
  });
  it("posting says would post; the ledger choice says how QuickBooks works today", () => {
    expect(claim("pay-books")).toMatchObject({ text: "The entry the payout would post to QuickBooks or Lone Wolf Back Office", state: "prototype", standIn: true });
    expect(claim("why-ledger")).toEqual({ id: "why-ledger", section: "why", text: "Your general ledger stays your choice: Lone Wolf Back Office, or QuickBooks through a connector today", state: "today" });
  });
  it("the fixed wording is as it was", () => {
    expect(LINE).toBe("Run the brokerage, not the spreadsheets.");
    expect(SUBLINE).toBe("Agents start the file, staff approve it, and commission pays from it. Entered once, checked before payout, posted to your books.");
    expect(WHAT).toBe("Broker OS joins Lone Wolf's own forms, signing, broker review, commission and trust accounting into one deal file with one sign-in, and posts the result to QuickBooks or Lone Wolf Back Office.");
    expect(LEAD_MEASURE).toBe("Add agents without adding back-office staff");
    expect(AFFILIATE.line).toBe("Your brokerage, your system.");
    expect(CLAIMS.filter((c) => c.section === "affiliate").map((c) => c.text)).toEqual([
      "Your files, rules and agent records export on request and stay with your brokerage if you leave",
      "Works beside the tools your brand supplies, including the reports it asks you for",
      "If you already own Lone Wolf forms and accounting, they join into one file",
      "Policy notices your agents confirm, with a record of who has",
    ]);
    const page = readFileSync("src/routes/broker-os.tsx", "utf8");
    expect(page).toContain('{ id: "rules", section: "rules", name: "Rules", head: "The file is right before it pays" }');
    expect(page).toContain('{ id: "pay", section: "pay", name: "Pay", head: "Entered once, paid from the approved file" }');
    expect(page).toContain('{ id: "people", section: "people", name: "People", head: "One invitation, the same setup in every office" }');
  });
  it("a pain line whose step runs on stand-in data carries the flag and no state; the page renders the flag for it", () => {
    for (const id of ["pain-typed", "pain-chase", "pain-cap"]) { expect(claim(id).standIn, id).toBe(true); expect(claim(id).state, id).toBeUndefined(); expect(isSimulated(claim(id).step), id).toBe(true); }
    for (const id of ["pain-checklist", "pain-onboard", "pain-notices", "pain-logins"]) expect(claim(id).standIn, id).toBeUndefined();
    for (const c of CLAIMS) expect(c.standIn === true, c.id).toBe(isSimulated(c.step));
    const page = readFileSync("src/routes/broker-os.tsx", "utf8");
    expect(page).toMatch(/\{kind === "state" && c\.state && <StatePill state=\{c\.state\} \/>\}\s*\{c\.standIn && <StandIn \/>\}/);
  });
});

describe("X10: a saved walk step beyond the walk's length", () => {
  it("is no step: current() is null, Next ends the walk cleanly, Back and Reset do nothing", () => {
    W.startWalk("deadline");
    update((s) => void (s.session.walk = { id: "deadline", step: 9 }));
    expect(W.current()).toBeNull();
    expect(() => W.back()).not.toThrow();
    expect(() => W.restoreStep()).not.toThrow();
    expect(() => W.resetWalk()).not.toThrow();
    expect(W.next()).toBe("finished");
    expect(getState().session.walk).toBeUndefined();
    update((s) => void (s.session.walk = { id: "ledger", step: 0 }));
    expect(W.current()).toBeNull();
    expect(W.next()).toBe("finished");
    expect(getState().session.walk).toBeUndefined();
  });
});

describe("X11: the cap ledger page is scoped to the viewer", () => {
  it("an agent sees only their own cap; staff the agents of offices whose payouts they approve; the broker everyone", () => {
    const everyone = capRoster(data(), "all").map((r) => r.agent.id).sort();
    expect(everyone.length).toBeGreaterThan(3);
    const ids = (viewer: string, office = "all") => capRoster(data(), office, person(viewer)).map((r) => r.agent.id).sort();
    expect(ids("farah")).toEqual(["farah"]);
    expect(ids("jordan")).toEqual(["jordan"]);
    expect(ids("mia")).toEqual([]); // assists Jordan; his cap is not hers to see
    expect(ids("melissa")).toEqual(everyone);
    const inOffice = (o: string) => data().people.filter((p) => p.role === "agent" && !p.inactive && p.capPlan && p.officeId === o).map((p) => p.id).sort();
    expect(ids("grace")).toEqual(inOffice("sat"));
    expect(ids("marcus")).toEqual(inOffice("aus"));
    // Asking for another office by hand gives nothing.
    expect(ids("marcus", "sat")).toEqual([]);
    expect(ids("grace", "aus")).toEqual([]);
    for (const id of ["dana", "priya", "tomas"]) expect(ids(id), id).toEqual([]);
  });
  it("the office picker offers only the offices the viewer covers", () => {
    expect(capOffices(data(), person("marcus")).map((o) => o.id)).toEqual(["aus"]);
    expect(capOffices(data(), person("grace")).map((o) => o.id)).toEqual(["sat"]);
    expect(capOffices(data(), person("melissa")).map((o) => o.id)).toEqual(data().offices.map((o) => o.id));
    expect(capOffices(data(), person("farah"))).toEqual([]);
    const src = readFileSync("src/features/funding/CapLedger.tsx", "utf8");
    expect(src).toMatch(/const offices = capOffices\(data, actor\)/);
    expect(src).toMatch(/capRoster\(data, office, actor\)/);
    expect(src).not.toMatch(/data\.offices\.map\(\(o\) => \(\{ value: o\.id/);
  });
});

describe("Marketing critic: wording of the walks", () => {
  const notes = () => W.WALKS.flatMap((w) => w.steps.map((s) => s.notice));
  it("M3: the cap correction leads with a cause outside Broker OS", () => {
    const n = step("capfix").notice;
    expect(n.startsWith("The cause is outside Broker OS: Farah's cap history from before the brokerage moved to Broker OS was incomplete.")).toBe(true);
    expect(n).toContain("A closing from before she joined Broker OS had not been loaded, and nobody mis-keyed anything in Broker OS.");
    expect(n).toContain("this correction is how the record is put right");
    expect(step("capfix").title).toMatch(/from before Broker OS/);
    expect(WALK_CAP_FIX.reason).toBe("A closing from before she joined Broker OS was not counted toward her cap");
  });
  it("M9: the Rules walk is named for what it shows, and its last note says which returns it removes", () => {
    const w = W.walkById("rules")!;
    expect(w.title).toBe("A land file, approved the first time");
    expect(w.steps.map((s) => s.id)).toEqual(["policies", "start", "land", "property", "exempt", "none", "approved"]);
    const last = w.steps.at(-1)!.notice;
    expect(last).toContain("The file could not be submitted incomplete, so the reviewer had nothing to send back for missing items.");
    expect(last).toContain("That is the share of returns this removes: a wrong or unsigned document would still be sent back.");
    expect(w.steps.find((s) => s.id === "none")!.notice).toMatch(/as it comes due \(AI pre-review is off in this walk\)\.$/);
  });
  it("M14: the notes say Planned, never in development", () => {
    expect(notes().join("\n")).not.toMatch(/in development/i);
    expect(step("entry").notice).toContain("the connection is Planned");
    expect(step("close").notice).toContain("Starting that file from the signed form is Planned");
    expect(W.walkById("deadline")!.steps[0]!.notice).toContain("the live feed is Planned");
  });
  it("M17: the Pay measure reads the same on the claim, the walk and the walk's last note", () => {
    const pay = W.walkById("pay")!;
    expect(pay.measure).toBe("No payout approved with the wrong cap");
    expect(CLAIMS.find((c) => c.id === "m-cap")!.text).toBe(pay.measure);
    expect(pay.steps.at(-1)!.notice).toContain(`Target, not measured in a prototype: ${pay.measure}.`);
    expect(readFileSync("src/routes/broker-os.tsx", "utf8")).toMatch(/Measure: \{walkOf\(p\.id\)\.measure\}\./);
    expect(W.WALKS.flatMap((w) => [w.measure ?? "", ...w.steps.map((s) => s.notice)]).join("\n")).not.toMatch(/payouts approved with the wrong cap|no payout approved/);
  });
  it("M22: each main walk ends '<mechanism> Target, not measured in a prototype: <measure>.' and the lead measure is said once", () => {
    const ends: Record<string, string> = {
      ledger: "Every closing that is not entered again is time the payout and accounting staff get back. Target, not measured in a prototype: times a closing is entered after the agent's file: none.",
      rules: "Every file approved first time is a file staff do not send back and review again. Target, not measured in a prototype: files approved the first time they are submitted.",
      pay: "No wrong caps means no refunds and no cap spreadsheet to keep. Target, not measured in a prototype: No payout approved with the wrong cap.",
      people: "An agent set up from one invitation and one checklist takes no extra back-office hours in any office. Target, not measured in a prototype: days to set up a new agent.",
    };
    for (const w of W.WALKS.filter((x) => !x.short)) {
      const last = w.steps.at(-1)!.notice;
      if (w.id === "ledger") expect(last.endsWith(`${ends[w.id]} Lead measure, also a target: ${W.LEAD}.`), w.id).toBe(true);
      else expect(last.endsWith(ends[w.id]!), w.id).toBe(true);
      expect(last).not.toMatch(/Target for this walk|That is how a brokerage can/);
    }
    expect(notes().join("\n").split("agents per operations staff member").length - 1).toBe(1);
  });
});
