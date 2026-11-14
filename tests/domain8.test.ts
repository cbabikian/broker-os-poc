/**
 * Run 9 (C) changed the walk-order, claims and status-table tests here to the re-cut walks and the closed status
 * vocabulary; the new behaviour is tested in tests/domain9c.test.ts.
 * Run 8 (story v2): the simulated ledger (frozen posting, reverse-and-replace corrections, permissions), the four
 * guided walks (stable step ids, end to end, Back and Reset, walk isolation), the corporate page's claims and status
 * table on both variants, and the wording rules. Plan critic P1-P16.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { AFFILIATE, AUDIENCE, CLAIMS, LINE, STATES, STATUS, statusAbove, SUBLINE, SUBLINE_STATUS, WHAT, type StepRef } from "../src/domain/claims";
import { balances, centsText, correctionProblem, ledgerDeals, ledgerFor, refundable, standing } from "../src/domain/ledger";
import { can, canIn, visibleTransactions } from "../src/domain/permissions";
import { enrichPhase8, WALK_LEDGER } from "../src/domain/seed.8";
import { getState, resetDemo, update } from "../src/domain/store";
import * as W from "../src/domain/walks";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const person = (id: string) => data().people.find((p) => p.id === id)!;
const staff = () => W.who(data(), "stage.funding", "sat");
const COURIER = { kind: "courier" as const, cents: 5000, reason: "Title company deducted a courier fee at closing" };
beforeEach(() => { resetDemo(); update((s) => void delete s.session.walk); });

describe("Ledger posting (simulated): the entry is frozen when the payout is posted (P1)", () => {
  it("posting writes a balanced entry from the figures the page shows, with the cap already applied", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "entry"));
    const p = tx(WALK_LEDGER).funding!.posting!;
    expect(p.grossCents).toBe(900_000); // 3% of $300,000
    const split = p.lines.find((l) => /split/i.test(l.label))!;
    expect(split.cents).toBe(60_000); // the plan would take $900; $600 was left on the cap
    const cap = data().capLedger!.find((e) => e.txId === WALK_LEDGER)!;
    expect(cap.plannedShare).toBe(900); expect(cap.brokerageShare).toBe(600); expect(cap.cutToRemainder).toBe(true); expect(cap.remainingAfter).toBe(0);
    const [e] = ledgerFor(data(), tx(WALK_LEDGER));
    expect(e!.kind).toBe("posting"); expect(balances(e!)).toBe(true);
    expect(e!.agentNetCents).toBe(p.grossCents - p.lines.reduce((t, l) => t + l.cents, 0));
  });
  it("changing the payout target, the plan or the price afterwards leaves the posted entry as it was", () => {
    W.replayTo("ledger", W.stepIndex("ledger", "entry"));
    const before = structuredClone(ledgerFor(data(), tx(WALK_LEDGER)));
    update((s) => { s.data.settings.payoutTarget = s.data.settings.payoutTarget === "quickbooks" ? "backoffice" : "quickbooks"; s.data.settings.backOffice = !s.data.settings.backOffice; });
    update((s) => { s.data.people.find((x) => x.id === "farah")!.plan = "70/30 split"; s.data.transactions.find((t) => t.id === WALK_LEDGER)!.price = 1; });
    expect(ledgerFor(data(), tx(WALK_LEDGER))).toEqual(before);
  });
  it("a deal posted before this run gets a frozen entry from the seed step, and an unposted deal has none", () => {
    const d = structuredClone(data());
    const t = d.transactions.find((x) => x.id === "tx-w7-a")!;
    t.funding = { requestedAt: d.now, by: "farah", recipe: "standard", postedAt: d.now, postedTo: "quickbooks" };
    enrichPhase8(d);
    expect(t.funding.posting?.target).toBe("quickbooks");
    for (const e of ledgerFor(d, t)) expect(balances(e)).toBe(true);
    for (const x of data().transactions.filter((y) => y.funding?.postedAt)) expect(x.funding!.posting, x.id).toBeDefined();
    expect(ledgerFor(data(), tx(WALK_LEDGER))).toEqual([]);
    expect(data().ledgerCorrections).toEqual([]);
  });
});

describe("Correction after posting: reverse and replace, never edit", () => {
  beforeEach(() => W.replayTo("ledger", W.stepIndex("ledger", "correct")));
  it("refused for the agent, for staff of another office, without a reason, for zero, for the wrong sign, below zero, and before posting", () => {
    as("farah"); expect(A.correctPosting(WALK_LEDGER, COURIER).ok).toBe(false);
    // Build critic X8: someone who CAN approve payouts, in another office only.
    const other = data().people.find((p) => !p.inactive && can(p, "stage.funding") && !canIn(p, "stage.funding", "sat"))!;
    expect(other, "a payout approver from another office exists in the seed").toBeDefined();
    as(other.id); expect(A.correctPosting(WALK_LEDGER, COURIER).ok, other.id).toBe(false);
    // Build critic X4: and they don't see this office's entry either; the deal's own agent and its office's staff do.
    expect(ledgerDeals(visibleTransactions(data(), other, "all"), other).some((t) => t.id === WALK_LEDGER), other.id).toBe(false);
    as(staff());
    expect(A.correctPosting(WALK_LEDGER, { ...COURIER, reason: " " }).ok).toBe(false);
    expect(A.correctPosting(WALK_LEDGER, { ...COURIER, cents: 0 }).ok).toBe(false);
    expect(A.correctPosting(WALK_LEDGER, { ...COURIER, cents: 12.5 }).ok).toBe(false);
    expect(A.correctPosting(WALK_LEDGER, { ...COURIER, cents: -5000 }).ok).toBe(false); // a deduction is positive
    expect(A.correctPosting(WALK_LEDGER, { kind: "returned", cents: 5000, reason: "Fee returned by title" }).ok).toBe(false); // a return is negative
    expect(A.correctPosting(WALK_LEDGER, { ...COURIER, cents: 99_999_900 }).ok).toBe(false);
    // Build critic X2: a return is bounded by the fees charged; X11: only the listed deductions.
    expect(A.correctPosting(WALK_LEDGER, { kind: "returned", cents: -99_999_900, reason: "Far more than was charged" }).ok).toBe(false);
    expect(A.correctPosting(WALK_LEDGER, { kind: "returned", cents: -(refundable(standing(data(), tx(WALK_LEDGER))!) + 1), reason: "One cent more than the fees" }).ok).toBe(false);
    expect(A.correctPosting(WALK_LEDGER, { kind: "toString" as never, cents: 5000, reason: "Not a listed deduction" }).ok).toBe(false);
    // Build critic X1: amounts are shown to the cent.
    expect(centsText(1250)).toBe("$12.50"); expect(centsText(-820500)).toBe("-$8,205.00");
    expect(correctionProblem(data(), tx("tx-w7-a"), "courier", 5000, "not posted yet")).toMatch(/hasn't been posted/);
    expect(data().ledgerCorrections).toEqual([]);
  });
  it("one correction: the posting is reversed line for line and a replacement stands, $50 lower for the agent", () => {
    const [orig] = structuredClone(ledgerFor(data(), tx(WALK_LEDGER)));
    const capBefore = structuredClone(data().capLedger);
    as(staff()); expect(A.correctPosting(WALK_LEDGER, COURIER).ok).toBe(true);
    const [p, r, n] = ledgerFor(data(), tx(WALK_LEDGER));
    expect([p!.kind, r!.kind, n!.kind]).toEqual(["posting", "reversal", "replacement"]);
    expect(p!.superseded).toBe(true); expect(n!.superseded).toBe(false);
    expect(r!.grossCents).toBe(-orig!.grossCents); expect(r!.agentNetCents).toBe(-orig!.agentNetCents);
    r!.lines.forEach((l, i) => expect(l.cents + orig!.lines[i]!.cents).toBe(0));
    expect(n!.grossCents).toBe(orig!.grossCents); expect(n!.agentNetCents).toBe(orig!.agentNetCents - 5000);
    for (const e of [p!, r!, n!]) expect(balances(e)).toBe(true);
    expect(standing(data(), tx(WALK_LEDGER))!.id).toBe(n!.id);
    expect(n!.correction!.reason).toBe(COURIER.reason); expect(n!.correction!.by).toBe(staff());
    expect(data().capLedger).toEqual(capBefore); // P6: the cap ledger is untouched
    expect(tx(WALK_LEDGER).history.at(-1)!.text).toMatch(/simulated ledger/);
  });
  it("corrections chain: each reverses the entry that stood, and the final net is the original less the sum", () => {
    const orig = ledgerFor(data(), tx(WALK_LEDGER))[0]!.agentNetCents;
    as(staff());
    A.correctPosting(WALK_LEDGER, COURIER);
    A.correctPosting(WALK_LEDGER, { kind: "wire", cents: 2500, reason: "Wire fee on the settlement statement" });
    A.correctPosting(WALK_LEDGER, { kind: "returned", cents: -5000, reason: "Courier fee refunded by title" });
    const es = ledgerFor(data(), tx(WALK_LEDGER));
    expect(es.map((e) => e.kind)).toEqual(["posting", "reversal", "replacement", "reversal", "replacement", "reversal", "replacement"]);
    expect(es.filter((e) => e.kind !== "reversal" && !e.superseded).length).toBe(1);
    expect(standing(data(), tx(WALK_LEDGER))!.agentNetCents).toBe(orig - 5000 - 2500 + 5000);
    for (const e of es) expect(balances(e)).toBe(true);
    // Everything ever posted, reversals included, nets to the standing entry.
    expect(es.reduce((t, e) => t + e.agentNetCents, 0)).toBe(standing(data(), tx(WALK_LEDGER))!.agentNetCents);
  });
  it("who can see the entries: the agent only their own files, staff what their pipeline shows (P12)", () => {
    const see = (id: string) => ledgerDeals(visibleTransactions(data(), person(id), "all"), person(id)).map((t) => t.id);
    expect(see("farah")).toContain(WALK_LEDGER);
    expect(see("jordan")).not.toContain(WALK_LEDGER);
    expect(see(staff())).toContain(WALK_LEDGER);
  });
});

describe("Guided walks, run 8", () => {
  it("order of the story: one deal, then Rules, Pay, People, then the two short walks (run 9 C); each at most 10 steps with unique step ids; the four main walks end on a measure", () => {
    expect(W.WALKS.map((w) => w.id)).toEqual(["ledger", "rules", "pay", "people", "deadline", "leaving"]);
    expect(W.WALKS.filter((w) => !w.short).map((w) => w.id)).toEqual(["ledger", "rules", "pay", "people"]);
    for (const w of W.WALKS) {
      expect(w.steps.length, w.id).toBeLessThanOrEqual(10);
      expect(new Set(w.steps.map((s) => s.id)).size, w.id).toBe(w.steps.length);
      // Run 9 (C): a short walk carries no headline measure and does not ladder to the lead measure.
      if (w.short) { expect(w.measure, w.id).toBeUndefined(); expect(w.steps.at(-1)!.notice, w.id).not.toMatch(/Target|not measured in a prototype/); continue; }
      expect(w.measure!.length, w.id).toBeGreaterThan(5);
      // Every walk ends on its measure and ladders to the lead measure, marked as a target.
      const last = w.steps.at(-1)!.notice;
      // Run 9 (marketing critic M22): "<mechanism> Target, not measured in a prototype: <measure>."; the lead measure
      // is said once, at the end of the one-deal walk, not at the end of every walk.
      expect(last, w.id).toMatch(/\. Target, not measured in a prototype: [^.]+\./);
      expect(last.includes("agents per operations staff member"), w.id).toBe(w.id === "ledger");
      // And opens on the line.
      expect(w.steps[0]!.notice, w.id).toContain(LINE);
    }
  });
  it("the one-deal walk: cap reached on this deal, entry posted, corrected, and the trail is on the agent's file", () => {
    W.replayTo("ledger", W.WALKS[0]!.steps.length);
    expect(tx(WALK_LEDGER).startedFrom).toMatch(/outside this prototype/);
    const es = ledgerFor(data(), tx(WALK_LEDGER));
    // Run 9 (merge): the walk now makes two corrections (the courier fee, then the cap position), each a reversal and a replacement.
    expect(es.map((e) => e.kind)).toEqual(["posting", "reversal", "replacement", "reversal", "replacement"]);
    expect(data().tasks.some((t) => t.assigneeId === "farah" && t.txId === WALK_LEDGER && /cap/i.test(t.title))).toBe(true);
    expect(tx(WALK_LEDGER).history.some((h) => /Cap: brokerage split cut/.test(h.text))).toBe(true);
    expect(tx(WALK_LEDGER).history.some((h) => /corrected/.test(h.text))).toBe(true);
  });
  it("walks don't spoil each other: any order, back to back, each still completes (P9)", () => {
    const ids = W.WALKS.map((w) => w.id);
    for (const order of [ids, [...ids].reverse(), ["pay", "leaving", "ledger", "deadline", "people", "rules"] as const]) {
      for (const id of order) {
        const w = W.walkById(id)!;
        W.startWalk(id);
        for (let n = 1; n <= w.steps.length; n++) expect(W.next(), `${id} ${n}`).toBe(n === w.steps.length ? "finished" : "next");
      }
    }
  });
  it("Back across the correction step and Reset both clear the correction (P14)", () => {
    const n = W.stepIndex("ledger", "correct");
    W.replayTo("ledger", n); W.next();
    expect(data().ledgerCorrections!.length).toBe(1);
    W.back();
    expect(getState().session.walk).toEqual({ id: "ledger", step: n });
    expect(data().ledgerCorrections).toEqual([]);
    W.next(); W.resetWalk();
    expect(data().ledgerCorrections).toEqual([]);
    expect(tx(WALK_LEDGER).funding).toBeUndefined();
  });
  it("the Pay walk no longer carries the referral story, and says approve where staff approve", () => {
    const pay = W.walkById("pay")!;
    const text = pay.steps.map((s) => `${s.title} ${s.notice} ${s.act?.label ?? ""}`).join(" ");
    expect(text).not.toMatch(/referr/i);
    expect(text).not.toMatch(/\bPost the\b/);
    expect(text).toMatch(/Approve the second payout/);
  });
});

describe("Corporate page v2: every claim and every status row is honest about what it is", () => {
  const exists = (r: StepRef) => W.stepIndex(r.id, r.step) > 0;
  it("each claim is exactly one of: a state from the closed list, a measure, or a pain line; pointers are real steps", () => {
    // Run 9 (C): the run 8 kinds (walk step / In development / available today / target) became one closed vocabulary.
    for (const c of CLAIMS) {
      const kinds = [Boolean(c.state), Boolean(c.measure), c.section === "pain"].filter(Boolean).length;
      expect(kinds, c.id).toBe(1);
      if (c.state) expect(STATES, c.id).toContain(c.state);
      if (c.step) expect(exists(c.step), c.id).toBe(true);
      // "In this prototype" always opens a real step; the other states never carry one.
      if (c.state) expect(Boolean(c.step), c.id).toBe(c.state === "prototype");
      // Run 9 (build critic X6): a pain line whose See it opens a stand-in step carries the flag too (and no state).
      if (c.standIn && c.section !== "pain") expect(c.state, c.id).toBe("prototype");
    }
    for (const p of ["rules", "pay", "people", "pain", "why", "measure", "affiliate"]) expect(CLAIMS.some((c) => c.section === p), p).toBe(true);
    expect(CLAIMS.filter((c) => c.section === "measure")[0]!.text).toContain("agents per operations staff member");
    expect(CLAIMS.filter((c) => c.section === "measure").every((c) => c.measure && !c.state && !c.step)).toBe(true);
  });
  it("steps that say what they show: a claim about posting or correcting is never plain In this prototype, only with stand-in data (P2, P3)", () => {
    for (const c of CLAIMS.filter((x) => x.section !== "pain" && /post|ledger|books|QuickBooks|correct/i.test(x.text))) expect(c.state !== "prototype" || c.standIn === true, c.id).toBe(true);
    // Run 9 (C): the sub-line's caveat says Planned (was "in development") and still says posting sends nothing.
    expect(SUBLINE_STATUS).toContain("Planned");
    expect(SUBLINE_STATUS).toMatch(/none are joined/);
    expect(SUBLINE_STATUS).toMatch(/stand-in data and sends nothing/);
    expect(statusAbove()).toMatch(/None are joined yet/);
    // PM critic B3: the count of new steps is said, and is counted from the table. Run 9 (C): one row per pillar
    // claim plus four chain steps (was 13 hand-written rows).
    expect(STATUS.length).toBe(CLAIMS.filter((c) => ["rules", "pay", "people"].includes(c.section)).length + 4);
    expect(statusAbove()).toContain(`${STATUS.filter((x) => x.today === null).length} are new`);
    expect(statusAbove()).toContain(`For ${STATUS.filter((x) => typeof x.today === "string").length} of these ${STATUS.length} steps`);
    // Build critic X6: the two sentences outside CLAIMS carry a label where they are rendered. Run 9 (C): Planned.
    const page = readFileSync("src/routes/broker-os.tsx", "utf8");
    expect(page).toMatch(/\{WHAT\}<StatePill state="planned" \/>/);
    expect(page).toMatch(/hero\.subline\}\{affiliate && <StatePill state="planned" \/>/);
    // Run 9 (C): the "Joined into one file" column is gone; the sentence above the table carries it.
    expect(page).not.toMatch(/data-col="joined"|Joined into one file/);
    expect(page).toMatch(/data-testid="status-above">\{statusAbove\(\)\}/);
  });
  it("status table: a named product wherever something is available today, a real step wherever the prototype shows it", () => {
    expect(new Set(STATUS.map((r) => r.id)).size).toBe(STATUS.length);
    for (const r of STATUS) {
      if (typeof r.today === "string") expect(r.today.length, r.id).toBeGreaterThan(3);
      if (r.protoKind === "none") expect(r.proto, r.id).toBeUndefined();
      else { expect(r.proto, r.id).toBeDefined(); expect(exists(r.proto!), r.id).toBe(true); }
    }
    // Posting and correcting run on stand-in data here, never plain "In this prototype"; bring-your-own-CRM is not available today (P13).
    expect(STATUS.find((r) => r.claimId === "pay-books")!.protoKind).toBe("standIn");
    expect(STATUS.find((r) => r.claimId === "pay-correct")!.protoKind).toBe("standIn");
    expect(STATUS.find((r) => r.claimId === "people-crm")!.today).toBeNull();
  });
  it("no competitor, customer or franchise brand is named, and the affiliate variant never criticises a brand (P16)", () => {
    const page = readFileSync("src/routes/broker-os.tsx", "utf8");
    const text = [LINE, SUBLINE, SUBLINE_STATUS, WHAT, AUDIENCE, statusAbove(), ...Object.values(AFFILIATE), ...CLAIMS.map((c) => c.text), ...STATUS.flatMap((r) => [r.step, r.today ?? ""]),
      ...W.WALKS.flatMap((w) => [w.title, w.promise, w.measure ?? "", ...w.steps.flatMap((s) => [s.title, s.notice, s.act?.label ?? ""])])].join("\n");
    for (const n of ["SkySlope", "dotloop", "Dotloop", "BoldTrail", "Brokermint", "Paperless", "Lofty", "Rechat", "Docusign", "DocuSign", "Brokerage Engine", "kvCORE",
      "RE/MAX", "REMAX", "Keller", "Coldwell", "Century 21", "Berkshire", "Royal LePage", "eXp", "Compass", "Sotheby", "Weichert", "HomeLife", "Intero",
      "VRS", "Village", "Windermere", "John L. Scott", "Howard Hanna", "Kelli", "Lawler"]) { expect(text, n).not.toContain(n); expect(page, n).not.toContain(n); }
    const aff = [...Object.values(AFFILIATE), ...CLAIMS.filter((c) => c.section === "affiliate").map((c) => c.text)].join(" ");
    for (const w of ["handcuff", "locked in", "lock-in", "forced", "mandate", "stuck with", "escape", "trapped", "franchisor"]) expect(aff.toLowerCase(), w).not.toContain(w);
    // An unknown ?for= falls back to the default page.
    expect(page).toMatch(/s\["for"\] === "affiliate" \? \{ for: "affiliate" \} : \{\}/);
  });
  it("words a managing broker wouldn't use are gone from the walks", () => {
    const text = W.WALKS.flatMap((w) => w.steps.flatMap((s) => [s.title, s.notice])).join(" ");
    for (const w of ["exemptible", "post-cap split", "the gate moves on", "claims his account", "Offboard Grant"]) expect(text).not.toContain(w);
  });
});
