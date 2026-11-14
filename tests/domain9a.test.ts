/**
 * Run 9 (A): split and cap corrections on the simulated ledger, the cap-ledger adjustments they append, knock-on
 * flags on later payouts, nobody approving or correcting their own payout, payout cards that read from the standing
 * entry and foot to the cent, and the guided walk still restoring everything on Back and Reset.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { capStatus, dealLines, dealShareCents, paidBeforeCents, plansIn, postedLine, takeFor } from "../src/domain/cap";
import { cda } from "../src/domain/cda";
import {
  balances, capAdjustmentText, capReplay, CORRECTION_KINDS, differenceText, ledgerFor, needsCorrection, NOT_BUILT_COLLECT, NOT_BUILT_FEE, overCapText, OWN_PAYOUT,
  payoutCard, resolveCorrection, reviewedApproved, splitCents, splitIndex, standing, type CorrectionInput,
} from "../src/domain/ledger";
import { WALK_PAY_A, WALK_PAY_B } from "../src/domain/seed.7";
import { WALK_LEDGER } from "../src/domain/seed.8";
import { WALK_CAP_FIX } from "../src/domain/seed.9";
import { getState, resetDemo, update } from "../src/domain/store";
import * as W from "../src/domain/walks";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const staff = () => W.who(data(), "stage.funding", "sat");
const now = (id = WALK_LEDGER) => standing(data(), tx(id))!;
const fix = (id: string, input: CorrectionInput) => { as(staff()); return A.correctPosting(id, input); };
const COURIER = { kind: "courier" as const, cents: 5000, reason: "Title company deducted a courier fee at closing" };
const WHY = "The plan on the commission sheet was the wrong one";
/** Take one of Farah's closings from her file to an approved payout, the way the walks do. */
function pay(id: string) {
  const d0 = data();
  as("farah"); A.submitForReview(id);
  if (tx(id).reviewStep === "preliminary") { as(W.who(d0, "doc.review", "sat")); A.sendToBroker(id); }
  as(W.who(d0, "review.final", "sat")); A.completeStage(id, "approval");
  as(W.who(d0, "stage.confirmation", "sat")); A.completeStage(id, "confirmation");
  as("farah"); A.requestFunding(id);
  as(staff()); A.postCDA(id);
  expect(tx(id).funding?.posting, id).toBeDefined();
}
/** The invariants every state must hold, for every posted deal. */
function invariants(label: string) {
  for (const t of data().transactions.filter((x) => x.funding?.posting)) {
    const es = ledgerFor(data(), t);
    for (const e of es) expect(balances(e), `${label} ${e.id} balances`).toBe(true);
    expect(es.filter((e) => e.kind !== "reversal" && !e.superseded).length, `${label} one standing entry`).toBe(1);
    const s = standing(data(), t)!;
    expect(s.agentNetCents, `${label} net`).toBeGreaterThanOrEqual(0);
    expect(es.reduce((n, e) => n + e.agentNetCents, 0), `${label} everything posted nets to the standing entry`).toBe(s.agentNetCents);
    // The cap ledger and the books agree: the deal's cap lines sum to the split on its standing entry.
    if (postedLine(data(), t.id)) expect(dealShareCents(data(), t.id), `${label} ${t.id} cap lines = standing split`).toBe(splitCents(s));
  }
}
beforeEach(() => { resetDemo(); update((s) => void delete s.session.walk); });

describe("Seed 15: nothing changes before the walk runs", () => {
  it("version 15, no corrections, the walk's deal is unposted, and the plans offered are the ones agents are on", () => {
    expect(data().version).toBe(15);
    expect(data().ledgerCorrections).toEqual([]);
    expect(tx(WALK_LEDGER).funding).toBeUndefined();
    expect((data().capLedger ?? []).some((e) => e.kind === "adjustment")).toBe(false);
    const names = plansIn(data()).map((p) => p.name);
    expect(names).toEqual([...new Set(data().people.filter((p) => p.role === "agent" && p.plan).map((p) => p.plan!))].sort((a, b) => a.localeCompare(b)));
    expect(plansIn(data()).find((p) => p.name === "90/10 cap")!.cap!.cap).toBe(10000);
    expect(plansIn(data()).find((p) => p.name === "80/20 split")!.cap).toBeUndefined();
    // No flag anywhere while nothing has been corrected.
    for (const t of data().transactions) expect(needsCorrection(data(), t), t.id).toBeNull();
  });
});

describe("Wrong plan applied: the share is worked out from a plan in the data, never typed", () => {
  beforeEach(() => W.replayTo("ledger", W.stepIndex("ledger", "correct")));
  it("reverses the entry and replaces it with only the split line changed; the agent's plan record is untouched", () => {
    const before = structuredClone(now());
    const capBefore = structuredClone(data().capLedger!);
    const plan = structuredClone(data().people.find((p) => p.id === "farah")!);
    const r = fix(WALK_LEDGER, { kind: "split", plan: "80/20 split", reason: WHY });
    expect(r.ok).toBe(true);
    const [p, rev, n] = ledgerFor(data(), tx(WALK_LEDGER));
    expect([p!.kind, rev!.kind, n!.kind]).toEqual(["posting", "reversal", "replacement"]);
    rev!.lines.forEach((l, i) => expect(l.cents + before.lines[i]!.cents).toBe(0));
    expect(rev!.agentNetCents).toBe(-before.agentNetCents);
    const at = splitIndex(n!.lines);
    expect(n!.lines[at]!.cents).toBe(180_000); // 20% of $9,000
    expect(n!.lines[at]!.changed).toBe(true);
    expect(n!.lines.filter((l) => l.changed).length).toBe(1);
    n!.lines.forEach((l, i) => { if (i !== at) expect({ label: l.label, cents: l.cents, to: l.to }).toEqual(before.lines[i]); });
    expect(n!.agentNetCents).toBe(before.agentNetCents - 120_000);
    expect(n!.netChangeCents).toBe(-120_000); expect(n!.vsApprovedCents).toBe(-120_000);
    expect(data().people.find((x) => x.id === "farah")).toEqual(plan);
    // The cap ledger: nothing edited or removed, one adjustment appended that points at the correction.
    expect(data().capLedger!.slice(0, capBefore.length)).toEqual(capBefore);
    const adj = data().capLedger!.at(-1)!;
    expect(data().capLedger!.length).toBe(capBefore.length + 1);
    expect(adj.kind).toBe("adjustment"); expect(adj.correctionId).toBe(r.ok && r.id); expect(adj.brokerageShare).toBe(1200);
    expect(adj.effectiveAt).toBe(postedLine(data(), WALK_LEDGER)!.at); expect(adj.recordedAt).toBe(data().now); expect(adj.positionFix).toBeUndefined();
    expect(n!.capAdjustment).toEqual(adj);
    invariants("split");
    // The year total may now exceed the cap ($1,900 + $1,800 against $2,500): that excess is reported, not hidden.
    expect(capStatus(data(), "farah")!.over).toBe(1200); expect(capStatus(data(), "farah")!.paid).toBe(2500);
  });
  it("a capped plan is applied against the cap position as of this deal's posting", () => {
    // 80/20 to an $18,000 cap, prorated by Farah's own join month to $4,500: $1,900 was paid before, so the full $1,800 fits.
    expect(fix(WALK_LEDGER, { kind: "split", plan: "80/20 cap", reason: WHY }).ok).toBe(true);
    expect(splitCents(now())).toBe(180_000);
    expect(now().lines[splitIndex(now().lines)]!.label).toMatch(/^Brokerage split \(80\/20 cap; cap module; corrected: wrong plan applied\)$/);
    // Back to her own plan: cut to the $600 that was left, as when it was posted.
    expect(fix(WALK_LEDGER, { kind: "split", plan: "90/10 cap", reason: WHY }).ok).toBe(true);
    expect(splitCents(now())).toBe(60_000);
    invariants("capped plan");
  });
  it("refused: unknown plan, the same share, no reason, below zero, before posting; nothing is written", () => {
    const bad = (i: CorrectionInput, why: RegExp) => { const r = fix(WALK_LEDGER, i); expect(r.ok, JSON.stringify(i)).toBe(false); if (!r.ok) expect(r.error).toMatch(why); };
    bad({ kind: "split", plan: "95/5 special", reason: WHY }, /plans in use/);
    bad({ kind: "split", plan: "90/10 cap", reason: WHY }, /same share/);
    bad({ kind: "split", plan: "80/20 split", reason: "no" }, /Say why/);
    bad({ kind: "nonsense" as never, plan: "80/20 split", reason: WHY } as never, /Pick/);
    expect(resolveCorrection(data(), tx(WALK_PAY_A), { kind: "split", plan: "80/20 split", reason: WHY })).toEqual({ ok: false, error: "This payout hasn't been posted." });
    expect(data().ledgerCorrections).toEqual([]);
    // Bound: the corrected share can't be more than the gross less every other line.
    expect(fix(WALK_LEDGER, { kind: "admin", cents: 800_000, reason: "A large fee, to leave little net" }).ok).toBe(true);
    bad({ kind: "split", plan: "80/20 split", reason: WHY }, /below zero/);
    expect(data().ledgerCorrections!.length).toBe(1);
    invariants("refusals");
  });
});

describe("Cap position was wrong: the corrected paid-before decides the share", () => {
  it("WALK_CAP_FIX after the walk's fee correction: share $600 to $300, net up $300, the fee correction carries forward", () => {
    // Run 9 (merge): the walk has its own "capfix" step now; stop where it opens, after the fee correction only.
    W.replayTo("ledger", W.stepIndex("ledger", "capfix"));
    expect(data().ledgerCorrections!.map((c) => c.kind)).toEqual(["courier"]);
    expect(WALK_CAP_FIX.capPaidBeforeCents).toBe(paidBeforeCents(data(), WALK_LEDGER)! + 30_000);
    const before = structuredClone(now());
    const capBefore = structuredClone(data().capLedger!);
    const tasksBefore = data().tasks.length;
    expect(splitCents(before)).toBe(60_000);
    const r = fix(WALK_LEDGER, WALK_CAP_FIX);
    expect(r.ok).toBe(true);
    const n = now();
    expect(splitCents(n)).toBe(30_000);
    expect(n.agentNetCents).toBe(before.agentNetCents + 30_000);
    expect(n.lines.some((l) => l.label === "Courier fee deducted at closing" && l.cents === 5000)).toBe(true);
    expect(n.lines.filter((l) => l.changed).map((l) => l.label)).toEqual([n.lines[splitIndex(n.lines)]!.label]);
    // Cap ledger: appended only; the share difference and the position fix are kept apart.
    expect(data().capLedger!.slice(0, capBefore.length)).toEqual(capBefore);
    const adj = data().capLedger!.at(-1)!;
    expect(adj.brokerageShare).toBe(-300); expect(adj.positionFix).toBe(300); expect(adj.correctionId).toBe(r.ok && r.id);
    expect(capAdjustmentText(adj)).toMatch(/^Cap ledger: adjustment of -\$300\.00, effective Oct 28, 2026; cap paid before this deal corrected by \+\$300\.00$/);
    expect(paidBeforeCents(data(), WALK_LEDGER)).toBe(220_000);
    // Remaining recomputes: $1,900 + $300 not counted + $300 on this deal is still her $2,500 cap.
    const st = capStatus(data(), "farah")!;
    expect(st.paid).toBe(2500); expect(st.hit).toBe(true); expect(st.over).toBe(0);
    invariants("cap fix");
    // Money already paid: one amount, on the entry, in the history line and in both notices.
    expect(n.netChangeCents).toBe(30_000); expect(n.vsApprovedCents).toBe(25_000);
    const diff = differenceText(n.vsApprovedCents!, n.netChangeCents!);
    expect(diff).toBe("Difference against the amount already approved: +$250.00 (this correction: +$300.00)");
    const h = tx(WALK_LEDGER).history.at(-1)!.text;
    expect(h).toContain(diff); expect(h).toContain(NOT_BUILT_COLLECT); expect(h).toContain("simulated ledger"); expect(h).toContain("Cap ledger: adjustment of -$300.00");
    const sent = data().tasks.slice(tasksBefore);
    expect(sent.map((t) => t.assigneeId).sort()).toEqual(["farah", "melissa"]);
    for (const t of sent) { expect(t.source).toBe("notice"); expect(t.txId).toBe(WALK_LEDGER); expect(t.detail).toContain(diff); expect(t.detail).toContain(NOT_BUILT_COLLECT); }
  });
  it("refused: fractions, negatives, the same share, a deal with no cap, a plan with no cap (a position above the cap is accepted: critic X1)", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "correct"));
    const bad = (i: CorrectionInput, why: RegExp) => { const r = fix(WALK_LEDGER, i); expect(r.ok, JSON.stringify(i)).toBe(false); if (!r.ok) expect(r.error).toMatch(why); };
    const reason = WALK_CAP_FIX.reason;
    bad({ kind: "cap", capPaidBeforeCents: 2200.5, reason }, /whole cents/);
    bad({ kind: "cap", capPaidBeforeCents: -1, reason }, /whole cents/);
    bad({ kind: "cap", capPaidBeforeCents: 190_000, reason }, /same share/);
    bad({ kind: "cap", capPaidBeforeCents: 220_000, reason: "x" }, /Say why/);
    expect(data().ledgerCorrections).toEqual([]);
    // A fee correction never touches the cap ledger.
    const cap = structuredClone(data().capLedger);
    expect(fix(WALK_LEDGER, COURIER).ok).toBe(true);
    expect(data().capLedger).toEqual(cap);
    // Once a plan with no cap was applied to the deal, there is no cap position to correct.
    expect(fix(WALK_LEDGER, { kind: "split", plan: "70/30 split", reason: WHY }).ok).toBe(true);
    bad({ kind: "cap", capPaidBeforeCents: 220_000, reason }, /no cap/);
    // A payout that was never posted against a cap: the plan's percentage applies, no adjustment, no cap correction.
    update((s) => { const t = s.data.transactions.find((x) => x.id === WALK_LEDGER)!; s.data.capLedger = s.data.capLedger!.filter((e) => e.txId !== t.id); s.data.ledgerCorrections = []; });
    const len = data().capLedger!.length;
    bad({ kind: "cap", capPaidBeforeCents: 220_000, reason }, /wasn't posted against a cap/);
    expect(fix(WALK_LEDGER, { kind: "split", plan: "80/20 cap", reason: WHY }).ok).toBe(true);
    expect(splitCents(now())).toBe(180_000); expect(now().capAdjustment).toBeUndefined(); expect(data().capLedger!.length).toBe(len);
  });
});

describe("Mixed sequences of fee, split and cap corrections, in several orders", () => {
  const OPS: Record<string, CorrectionInput> = {
    fee: COURIER,
    wire: { kind: "wire", cents: 2500, reason: "Wire fee on the settlement statement" },
    back: { kind: "returned", cents: -2500, reason: "Wire fee refunded by title" },
    s80: { kind: "split", plan: "80/20 split", reason: WHY },
    s70: { kind: "split", plan: "70/30 split", reason: WHY },
    s90: { kind: "split", plan: "90/10 cap", reason: WHY },
    s100: { kind: "split", plan: "100% + fee", reason: WHY },
    c22: WALK_CAP_FIX,
    c15: { kind: "cap", capPaidBeforeCents: 150_000, reason: "An earlier closing was counted twice" },
    c25: { kind: "cap", capPaidBeforeCents: 250_000, reason: "She had already met her cap" },
  };
  const ORDERS = [
    ["fee", "s80", "s90", "c22", "wire", "c15", "back"],
    ["c22", "fee", "s70", "c15", "s90", "c25", "wire"],
    ["s100", "c22", "s90", "c22", "fee", "s80", "back", "s90", "c15"],
    ["wire", "back", "c25", "c22", "c15", "s80", "s80", "fee"],
    ["c15", "s90", "c22", "s100", "s90", "fee", "wire", "c25", "s70"],
    ["fee", "fee", "c22", "back", "s70", "s90", "c22", "c15", "c22"],
  ];
  it("every entry balances, net stays at zero or more, cap lines equal the standing split, fee corrections survive", () => {
    let applied = 0, refused = 0;
    for (const order of ORDERS) {
      resetDemo(); update((s) => void delete s.session.walk);
      W.replayTo("ledger", W.stepIndex("ledger", "correct"));
      const original = structuredClone(now());
      const capSeed = structuredClone(data().capLedger!);
      let fees = 0;
      order.forEach((k, i) => {
        const at = `${order.join(",")} #${i} ${k}`;
        const before = structuredClone(now());
        const r = fix(WALK_LEDGER, OPS[k]!);
        const input = OPS[k]!;
        if (!r.ok) { refused++; expect(now(), at).toEqual(before); invariants(at); return; }
        applied++;
        const n = now();
        if (input.kind === "split" || input.kind === "cap") {
          // Only the split line moved; the net moved by exactly that difference.
          expect(n.lines.length, at).toBe(before.lines.length);
          expect(n.agentNetCents - before.agentNetCents, at).toBe(splitCents(before) - splitCents(n));
          expect(splitCents(n), at).not.toBe(splitCents(before));
        } else {
          fees += input.cents;
          expect(splitCents(n), at).toBe(splitCents(before));
        }
        // Earlier fee corrections survive every later correction: the lines after the original ones sum to them.
        expect(n.lines.slice(original.lines.length).reduce((t, l) => t + l.cents, 0), at).toBe(fees);
        expect(n.agentNetCents, at).toBe(original.grossCents - (original.lines.reduce((t, l) => t + l.cents, 0) - splitCents(original)) - fees - splitCents(n));
        // Append-only: what was on the cap ledger is still there, unchanged.
        expect(data().capLedger!.slice(0, capSeed.length), at).toEqual(capSeed);
        for (const e of dealLines(data(), WALK_LEDGER).filter((x) => x.kind === "adjustment")) { expect(e.effectiveAt, at).toBe(postedLine(data(), WALK_LEDGER)!.at); expect(e.correctionId, at).toBeDefined(); }
        invariants(at);
      });
      expect(ledgerFor(data(), tx(WALK_LEDGER)).length).toBe(1 + 2 * data().ledgerCorrections!.length);
    }
    expect(applied).toBeGreaterThan(30); expect(refused).toBeGreaterThan(0);
  });
});

describe("Cross-year: an adjustment recorded later lands in the cap year of the original posting", () => {
  it("recorded in 2027, effective in 2026; the 2027 cap year is untouched", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "correct"));
    const posted = postedLine(data(), WALK_LEDGER)!.at;
    update((s) => void (s.data.now = "2027-02-03T09:00:00"));
    expect(fix(WALK_LEDGER, WALK_CAP_FIX).ok).toBe(true);
    const adj = data().capLedger!.at(-1)!;
    expect(adj.recordedAt).toBe("2027-02-03T09:00:00"); expect(adj.effectiveAt).toBe(posted); expect(posted.slice(0, 4)).toBe("2026");
    expect(capStatus(data(), "farah", posted)!.entries.map((e) => e.id)).toContain(adj.id);
    expect(capStatus(data(), "farah", posted)!.paid).toBe(2500);
    const y27 = capStatus(data(), "farah")!; // now is 2027
    expect(y27.entries).toEqual([]); expect(y27.paid).toBe(0);
    expect(ledgerFor(data(), tx(WALK_LEDGER)).at(-1)!.at).toBe("2027-02-03T09:00:00");
    invariants("cross-year");
  });
});

describe("Knock-on: later payouts are replayed through the cap module and flagged, never corrected for you", () => {
  it("a chain with two later deals: both flagged, each clears only when it is corrected", () => {
    // Farah has $600 left. Larkspur takes it; the next two closings pay at her post-cap share (nothing).
    pay(WALK_LEDGER); pay(WALK_PAY_A); pay(WALK_PAY_B);
    expect([WALK_LEDGER, WALK_PAY_A, WALK_PAY_B].map((id) => splitCents(now(id)))).toEqual([60_000, 0, 0]);
    for (const id of [WALK_LEDGER, WALK_PAY_A, WALK_PAY_B]) expect(needsCorrection(data(), tx(id)), id).toBeNull();
    // Larkspur should have been on a plan that takes no split: $600 comes back onto her cap.
    // Run 9 (critic X2): "100% + fee" carries another transaction fee, so that change is refused (Not built). The
    // scenario needs a plan that takes no split with the standard fee: one is put in the data here.
    expect(fix(WALK_LEDGER, { kind: "split", plan: "100% + fee", reason: WHY })).toEqual({ ok: false, error: `${NOT_BUILT_FEE}.` });
    update((s) => void (s.data.people.find((p) => p.role === "agent" && p.plan === "70/30 split")!.plan = "Flat fee (no split)"));
    expect(fix(WALK_LEDGER, { kind: "split", plan: "Flat fee (no split)", reason: WHY }).ok).toBe(true);
    expect(needsCorrection(data(), tx(WALK_LEDGER))).toBeNull();
    // The chain: the first later deal would take its full $450, which leaves $150 for the second.
    expect(needsCorrection(data(), tx(WALK_PAY_A))!.text).toBe("May need a correction: would now take $450.00, took $0.00");
    expect(needsCorrection(data(), tx(WALK_PAY_B))!.text).toBe("May need a correction: would now take $150.00, took $0.00");
    // Nothing was corrected automatically.
    expect(data().ledgerCorrections!.length).toBe(1);
    expect([WALK_PAY_A, WALK_PAY_B].map((id) => splitCents(now(id)))).toEqual([0, 0]);
    // Correct the first: its flag clears, the second's stays.
    expect(fix(WALK_PAY_A, { kind: "cap", capPaidBeforeCents: paidBeforeCents(data(), WALK_PAY_A)!, reason: "An earlier payout of hers was corrected" }).ok).toBe(true);
    expect(splitCents(now(WALK_PAY_A))).toBe(45_000);
    expect(needsCorrection(data(), tx(WALK_PAY_A))).toBeNull();
    expect(needsCorrection(data(), tx(WALK_PAY_B))!.wouldCents).toBe(15_000);
    expect(paidBeforeCents(data(), WALK_PAY_B)).toBe(235_000);
    expect(fix(WALK_PAY_B, { kind: "cap", capPaidBeforeCents: 235_000, reason: "An earlier payout of hers was corrected" }).ok).toBe(true);
    expect(needsCorrection(data(), tx(WALK_PAY_B))).toBeNull();
    expect(capReplay(data(), "farah", 2026).size).toBe(0);
    const st = capStatus(data(), "farah")!;
    expect(st.paid).toBe(2500); expect(st.over).toBe(0);
    invariants("chain");
  });
  it("the cap bound is the position as of the deal's posting, not the year total; the excess shows up as a flag later", () => {
    pay(WALK_PAY_A); pay(WALK_PAY_B); pay(WALK_LEDGER);
    expect([WALK_PAY_A, WALK_PAY_B, WALK_LEDGER].map((id) => splitCents(now(id)))).toEqual([45_000, 15_000, 0]);
    expect(capStatus(data(), "farah")!.remaining).toBe(0); // the year is at the cap
    // As of the first deal's posting $1,900 was paid, so a plan capped at $4,500 for her year takes its full $900.
    expect(paidBeforeCents(data(), WALK_PAY_A)).toBe(190_000);
    expect(takeFor({ brokeragePct: 20, postCapPct: 0, cap: 4500 }, 4500, 190_000).takenCents).toBe(90_000);
    expect(fix(WALK_PAY_A, { kind: "split", plan: "80/20 cap", reason: WHY }).ok).toBe(true);
    expect(splitCents(now(WALK_PAY_A))).toBe(90_000);
    expect(capStatus(data(), "farah")!.over).toBe(450);
    // On her own plan the cap was already met before the second deal: it took $150 and would now take nothing.
    expect(needsCorrection(data(), tx(WALK_PAY_B))!.text).toBe("May need a correction: would now take $0.00, took $150.00");
    expect(needsCorrection(data(), tx(WALK_LEDGER))).toBeNull();
    expect(paidBeforeCents(data(), WALK_PAY_B)).toBe(280_000);
    // Critic X1: $2,800 is more than her $2,500 cap, and it is the true figure: it is accepted as it is (the form
    // pre-fills it), no position fix is invented, and the year still reads over the cap by what was really taken.
    expect(fix(WALK_PAY_B, { kind: "cap", capPaidBeforeCents: 280_000, reason: "Her cap was already met by the earlier deal" }).ok).toBe(true);
    expect(needsCorrection(data(), tx(WALK_PAY_B))).toBeNull();
    expect(splitCents(now(WALK_PAY_B))).toBe(0);
    const adj = data().capLedger!.at(-1)!;
    expect(adj.brokerageShare).toBe(-150); expect(adj.positionFix).toBeUndefined();
    expect(paidBeforeCents(data(), WALK_PAY_B)).toBe(280_000);
    // $1,900 + $900 on the first deal is $2,800 against a $2,500 cap: still $300 over, and the page says so.
    expect(capStatus(data(), "farah")!.over).toBe(300);
    expect(overCapText(capStatus(data(), "farah")!.over)).toBe("Taken this year is $300.00 over the cap. A later payout may need a correction.");
    // Over stays until the chain is actually corrected: put the first deal back on her own plan and it clears.
    expect(fix(WALK_PAY_A, { kind: "split", plan: "90/10 cap", reason: "It was her own plan after all" }).ok).toBe(true);
    expect(splitCents(now(WALK_PAY_A))).toBe(45_000);
    expect(capStatus(data(), "farah")!.over).toBe(0);
    invariants("as-of bound");
  });
});

describe("Nobody approves or corrects their own payout", () => {
  it("approving is refused for the paid agent even with the permission, and goes through for someone else", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "payout"));
    const who = staff();
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_LEDGER)!.agentId = who));
    as(who); A.postCDA(WALK_LEDGER);
    expect(tx(WALK_LEDGER).funding!.posting).toBeUndefined();
    expect(tx(WALK_LEDGER).stages.find((s) => s.id === "funding")!.done).toBe(false);
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_LEDGER)!.agentId = "farah"));
    as(who); A.postCDA(WALK_LEDGER);
    expect(tx(WALK_LEDGER).funding!.posting).toBeDefined();
  });
  it("a correction of any kind is refused for the paid agent, with the reason said", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "correct"));
    const who = staff();
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_LEDGER)!.agentId = who));
    as(who);
    for (const input of [COURIER, { kind: "split" as const, plan: "80/20 split", reason: WHY }, WALK_CAP_FIX]) {
      const r = A.correctPosting(WALK_LEDGER, input);
      expect(r).toEqual({ ok: false, error: `${OWN_PAYOUT}.` });
    }
    expect(OWN_PAYOUT).toBe("You can't approve or correct your own payout");
    expect(data().ledgerCorrections).toEqual([]);
    // The agent herself (no permission either) and staff of another office are still refused.
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_LEDGER)!.agentId = "farah"));
    as("farah"); expect(A.correctPosting(WALK_LEDGER, WALK_CAP_FIX).ok).toBe(false);
    as("marcus"); expect(A.correctPosting(WALK_LEDGER, WALK_CAP_FIX).ok).toBe(false);
    as(who); expect(A.correctPosting(WALK_LEDGER, WALK_CAP_FIX).ok).toBe(true);
  });
});

describe("Payout card: one set of figures, to the cent, with who reviewed and who approved", () => {
  const parse = (s: string) => Math.round(Number(s.replace(/[$,]/g, "")) * 100);
  it("every seeded deal: lines + net = gross in cents, and what the card prints sums exactly", () => {
    const check = (t: ReturnType<typeof tx>, label: string) => {
      const agent = data().people.find((p) => p.id === t.agentId);
      for (const c of [cda(t, agent, data()), cda(t, agent)]) {
        expect(Number.isInteger(c.grossCents), label).toBe(true);
        for (const l of c.lines) { expect(Number.isInteger(l.cents), `${label} ${l.label}`).toBe(true); expect(l.amount).toBe(l.cents / 100); }
        expect(c.lines.reduce((n, l) => n + l.cents, 0) + c.agentCents, label).toBe(c.grossCents);
        expect(c.agent).toBe(c.agentCents / 100); expect(c.gross).toBe(c.grossCents / 100);
      }
      const card = payoutCard(data(), t);
      expect(card.shown.lines.reduce((n, s) => n + parse(s), 0) + parse(card.shown.net), label).toBe(parse(card.shown.gross));
      expect(parse(card.shown.net), label).toBe(card.netCents);
      for (const s of [card.shown.gross, card.shown.net, ...card.shown.lines]) expect(s, label).toMatch(/^-?\$[\d,]+\.\d\d$/);
    };
    expect(data().transactions.length).toBeGreaterThan(20);
    for (const t of data().transactions) check(t, t.id);
    // Prices and rates that don't divide evenly, on an id that carries the 5% referral line.
    const odd = structuredClone(data().transactions.find((t) => Number(t.id.replace(/\D/g, "").slice(-3)) % 2 === 1 && t.type !== "lease")!);
    for (const [price, pct] of [[333_333, 2.75], [412_999, 2.5], [199_999.99, 3.125], [1, 3], [87_651, 2.9]] as const) check({ ...odd, price, commissionPct: pct }, `${price} at ${pct}%`);
  });
  it("before approval the card is the mocked CDA; after, it is the standing entry, corrections included", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "payout"));
    expect(payoutCard(data(), tx(WALK_LEDGER)).source).toBe("preview");
    expect(reviewedApproved(tx(WALK_LEDGER)).approvedBy).toBeUndefined();
    W.next();
    let card = payoutCard(data(), tx(WALK_LEDGER));
    expect(card.source).toBe("entry"); expect(card.corrected).toBe(false);
    expect(card.netCents).toBe(now().agentNetCents); expect(card.shown.net).toBe("$8,205.00");
    fix(WALK_LEDGER, COURIER); fix(WALK_LEDGER, WALK_CAP_FIX);
    card = payoutCard(data(), tx(WALK_LEDGER));
    expect(card.corrected).toBe(true); expect(card.lines).toEqual(now().lines); expect(card.netCents).toBe(now().agentNetCents);
    expect(card.shown.net).toBe("$8,455.00");
    // The mocked CDA agrees with the cap ledger after the correction too.
    expect(cda(tx(WALK_LEDGER), data().people.find((p) => p.id === "farah"), data()).lines[0]!.cents).toBe(30_000);
  });
  it("reviewed by and approved by come from the stage history; the same person doing both is said", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "entry"));
    const ra = reviewedApproved(tx(WALK_LEDGER));
    expect(ra.reviewedBy).toBe(tx(WALK_LEDGER).stages.find((s) => s.id === "approval")!.by);
    expect(ra.approvedBy).toBe(staff());
    expect(ra.same).toBe(ra.reviewedBy === ra.approvedBy);
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_LEDGER)!.stages.find((x) => x.id === "approval")!.by = staff()));
    expect(reviewedApproved(tx(WALK_LEDGER)).same).toBe(true);
    update((s) => void (s.data.transactions.find((t) => t.id === WALK_LEDGER)!.stages.find((x) => x.id === "approval")!.by = "melissa"));
    expect(reviewedApproved(tx(WALK_LEDGER)).same).toBe(false);
    const page = readFileSync("src/routes/payouts.tsx", "utf8");
    expect(page).toContain("Same person reviewed and approved (your roles allow it)");
    expect(page).toContain("Approval records the payout in the simulated ledger. Releasing payment: Not built.");
    expect(page).toContain("Corrected: see the entries below");
    expect(page).toMatch(/Reviewed by \$\{named\(ra\.reviewedBy\)\}/); expect(page).toMatch(/Approved by \$\{named\(ra\.approvedBy\)\}/);
  });
});

describe("Guided walk: Back and Reset still restore the cap ledger and the corrections", () => {
  it("a split or cap correction made during the walk is gone after Back, and everything after Reset", () => {
    resetDemo();
    const seedCap = structuredClone(data().capLedger);
    const seedTasks = data().tasks.length;
    const last = W.WALKS[0]!.steps.length;
    W.replayTo("ledger", last);
    const atStep = { cap: structuredClone(data().capLedger), corr: structuredClone(data().ledgerCorrections), tasks: data().tasks.length };
    // Run 9 (merge): the walk's own "capfix" step has already made the cap correction; a split correction is added here.
    expect(atStep.corr!.map((c) => c.kind)).toEqual(["courier", "cap"]);
    expect(fix(WALK_LEDGER, WALK_CAP_FIX).ok).toBe(false);
    expect(fix(WALK_LEDGER, { kind: "split", plan: "80/20 split", reason: WHY }).ok).toBe(true);
    expect(data().ledgerCorrections!.length).toBe(3);
    expect(data().capLedger!.filter((e) => e.kind === "adjustment").length).toBe(2);
    W.back();
    expect(getState().session.walk).toEqual({ id: "ledger", step: last - 1 });
    expect(data().ledgerCorrections).toEqual(atStep.corr);
    expect(data().capLedger).toEqual(atStep.cap);
    // Only the walk's own correction notices remain (the agent's and the broker's); the off-script one is gone.
    expect(data().tasks.length).toBe(atStep.tasks);
    expect(data().tasks.filter((t) => /was corrected/.test(t.title)).length).toBe(2);
    // Back across the walk's own correction step, then make a cap correction there and Reset.
    W.replayTo("ledger", W.stepIndex("ledger", "correct"));
    expect(fix(WALK_LEDGER, WALK_CAP_FIX).ok).toBe(true);
    W.back();
    expect(data().ledgerCorrections).toEqual([]);
    expect(data().capLedger!.some((e) => e.kind === "adjustment")).toBe(false);
    W.next(); fix(WALK_LEDGER, WALK_CAP_FIX); W.resetWalk();
    expect(data().ledgerCorrections).toEqual([]);
    expect(data().capLedger).toEqual(seedCap);
    expect(data().tasks.length).toBe(seedTasks);
    expect(tx(WALK_LEDGER).funding).toBeUndefined();
    // And the walk still runs end to end afterwards.
    for (let n = 1; n <= last; n++) expect(W.next(), `step ${n}`).toBe(n === last ? "finished" : "next");
  });
});

describe("Words and honest limits", () => {
  it("the panel keeps Simulated and its limits, drops the sentence that said these corrections were not built", () => {
    const panel = readFileSync("src/features/funding/LedgerPanel.tsx", "utf8");
    expect(panel).toContain('<Chip tone="warn">Simulated</Chip>');
    expect(panel).toMatch(/A second person's approval: <b>Not built<\/b>/);
    expect(panel).toMatch(/Collecting from or paying the agent: <b>Not built<\/b>/);
    expect(panel).not.toMatch(/Split and cap corrections/);
    expect(panel).toContain("Plan on the agent's record unchanged");
    expect(Object.values(CORRECTION_KINDS)).toEqual(["Fee deduction", "Wrong plan applied", "Cap position was wrong"]);
    expect(NOT_BUILT_COLLECT).toBe("Collecting from or paying the agent: Not built");
  });
  it("no 'Funding', customer, competitor or decision id in the screens or in anything a correction writes", () => {
    // Run 9 (merge): the walk makes the cap correction itself ("capfix"); the split correction is added on top.
    W.replayTo("ledger", W.WALKS[0]!.steps.length);
    expect(data().ledgerCorrections!.map((c) => c.kind)).toEqual(["courier", "cap"]);
    fix(WALK_LEDGER, { kind: "split", plan: "80/20 split", reason: WHY });
    const written = [
      ...tx(WALK_LEDGER).history.map((h) => h.text), ...data().tasks.filter((t) => t.txId === WALK_LEDGER).flatMap((t) => [t.title, t.detail ?? ""]),
      ...ledgerFor(data(), tx(WALK_LEDGER)).flatMap((e) => e.lines.map((l) => `${l.label} ${l.to}`)), ...data().capLedger!.map((e) => e.label ?? ""),
      ...Object.values(CORRECTION_KINDS), OWN_PAYOUT, NOT_BUILT_COLLECT,
    ].join("\n");
    // Component and prop names from earlier runs are code, not words on the screen.
    const code = /\b(FundingChip|FundingRequestButton|FundingPage|fundingType|AiCdaDraftPanel)\b|@\/features\/funding\/\w+/g;
    const screens = ["src/features/funding/LedgerPanel.tsx", "src/routes/payouts.tsx"].map((f) => readFileSync(f, "utf8").replace(code, "")).join("\n");
    for (const text of [written, screens]) {
      expect(text).not.toMatch(/Funding/);
      expect(text).not.toMatch(/\bD\d{1,2}\b/);
      for (const n of ["SkySlope", "dotloop", "Dotloop", "BoldTrail", "Brokermint", "Paperless", "Lofty", "Rechat", "Docusign", "DocuSign", "Brokerage Engine", "kvCORE",
        "RE/MAX", "REMAX", "Keller", "Coldwell", "Century 21", "Berkshire", "Royal LePage", "eXp", "Compass", "Sotheby", "Weichert", "HomeLife", "Intero",
        "VRS", "Village", "Windermere", "John L. Scott", "Howard Hanna", "Kelli", "Lawler", "BHHS", "JLA"]) expect(text, n).not.toContain(n);
    }
  });
});
