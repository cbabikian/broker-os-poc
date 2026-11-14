/**
 * Run 9 (merge): the one-deal walk's cap-correction step ("capfix"), Back and Reset across it, the figures the later
 * steps quote, the cap ledger's adjustment labels, and the wording aligned to "stand-in data".
 */
import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as A from "../src/domain/actions";
import * as W from "../src/domain/walks";
import { getState, resetDemo, update } from "../src/domain/store";
import { capStatus, dealLines, dealShareCents } from "../src/domain/cap";
import { CLAIMS, PROTO_LABEL, SIMULATED_STEPS, STATUS, NOT_CHECKED, isSimulated, statusAbove } from "../src/domain/claims";
import { balances, capLineNote, centsText, ledgerFor, overCapText, splitCents, standing } from "../src/domain/ledger";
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
    expect(step("capfix").title).toBe("Her cap position was wrong");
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
  it("Back after a reload (no snapshots) rebuilds the same state by replaying", () => {
    const n = W.stepIndex("ledger", "agent");
    W.replayTo("ledger", n);
    const kept = structuredClone(getState());
    // A fresh replay to the step before, then compare with Back from here.
    W.replayTo("ledger", n - 1);
    const expected = structuredClone(data().ledgerCorrections);
    W.replayTo("ledger", n);
    expect(data().ledgerCorrections).toEqual(kept.data.ledgerCorrections);
    W.back();
    expect(data().ledgerCorrections).toEqual(expected);
    expect(adjustments()).toEqual([]);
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
    expect(W.walkById("deadline")!.steps[0]!.notice).toMatch(/stand-in data in this prototype; the live feed is in development/);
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
