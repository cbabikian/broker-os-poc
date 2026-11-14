/**
 * Run 9 (B): the payout request reads from the file; the AI comparisons are the file against the signed document and
 * the split against the agent's plan on record; no decision ids and no unlabelled pricing hints on product screens.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import * as A from "../src/domain/actions";
import { reconciliation, firstLook, aiSummaryFor } from "../src/domain/ai4c";
import { capStatus, splitForDeal } from "../src/domain/cap";
import { NOT_ON_A_REQUEST, requestFigures } from "../src/domain/payoutRequest";
import { getState, resetDemo, update } from "../src/domain/store";
import { RUNS } from "../src/fixtures/ai";
import { SCENARIOS as AI_SCENARIOS } from "../src/features/ai/scenarios";
import { licenseExpired } from "../src/domain/requirements";
import { PRICING_NOT_SET, withPricing } from "../src/lib/pricing";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;

beforeEach(() => {
  resetDemo();
  A.setLicense("aiReview", true);
});

// ---- source scanning helpers (current product only: not the frozen phases, not the trace)
const files: string[] = [];
const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p.replace(/\\/g, "/")); } };
walk("src");
const product = files.filter((f) => !/^src\/(v[123]|routes\/v[123]|trace)\//.test(f) && !f.includes("routeTree.gen") && !f.endsWith(".gen.ts"));
const stripComments = (s: string) => s.replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
/** String literals and JSX text of a source file, comments removed. */
const rendered = (f: string): string[] => {
  const src = stripComments(readFileSync(f, "utf8"));
  const out: string[] = [];
  for (const m of src.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) out.push(m[2]!);
  for (const m of src.matchAll(/>([^<>{}]+)</g)) if (!/[=();]/.test(m[1]!)) out.push(m[1]!);
  return out;
};

describe("1 · the payout request reads from the file", () => {
  const approved = () =>
    data().transactions.find((t) => A.nextStage(t.stages) === "funding" && !t.funding && !t.filedAt && t.status !== "released" && Boolean(data().people.find((p) => p.id === t.agentId)?.plan) && !licenseExpired(data(), t.agentId))!;

  it("shows price, commission and plan as read-only figures, each with its source", () => {
    const t = tx("tx-4c-pkg-h1");
    const figs = requestFigures(data(), t);
    expect(figs.map((f) => f.key)).toEqual(["price", "commission", "plan"]);
    expect(figs.find((f) => f.key === "price")).toMatchObject({ value: "$680,000", source: "from the file" });
    expect(figs.find((f) => f.key === "commission")).toMatchObject({ value: "3%", source: "from the file" });
    expect(figs.find((f) => f.key === "plan")).toMatchObject({ value: data().people.find((p) => p.id === t.agentId)!.plan, source: "from the agent's plan" });
  });

  it("the request component has no editable price, percentage or plan: its only inputs are what the file cannot know", () => {
    const src = stripComments(readFileSync("src/features/funding/FundingRequestButton.tsx", "utf8"));
    expect(src).toContain("requestFigures(data, tx)");
    const labels = [...src.matchAll(/<(?:input|textarea|select)\b[\s\S]*?aria-label="([^"]+)"/g)].map((m) => m[1]);
    expect(labels).toEqual(["Paid to", "Amount", "Reason", "Note for the payout reviewer"]);
    expect((src.match(/<(?:input|textarea|select|Select)\b/g) ?? []).length).toBe(4);
    expect(src).not.toMatch(/aria-label="[^"]*(price|commission|split|plan|percent|%)[^"]*"/i);
    // What it sends is contributions and a note, nothing else.
    expect(src).toMatch(/requestFunding\(tx\.id, \{ contributions: rows, agentNote: note \}\)/);
    for (const k of NOT_ON_A_REQUEST) expect(src).not.toMatch(new RegExp(`\\b${k}\\s*:`));
  });

  it("requestFunding ignores a caller-supplied price, percentage, split or plan that differs from the file", () => {
    const t = approved();
    expect(t).toBeDefined();
    const before = { price: t.price, pct: t.commissionPct, plan: data().people.find((p) => p.id === t.agentId)!.plan };
    as(t.agentId);
    const smuggled = { agentNote: "thanks", price: t.price + 5000, requestedPrice: t.price + 5000, commissionPct: 9, requestedSplit: "95/5", split: "95/5", plan: "100% + fee" };
    A.requestFunding(t.id, smuggled as never);
    const after = tx(t.id);
    expect(after.funding).toBeDefined();
    expect(Object.keys(after.funding!).sort()).toEqual(["agentNote", "by", "recipe", "requestedAt"]);
    expect(after.price).toBe(before.price);
    expect(after.commissionPct).toBe(before.pct);
    expect(data().people.find((p) => p.id === t.agentId)!.plan).toBe(before.plan);
    expect(requestFigures(data(), after).map((f) => f.value)).toEqual([`$${before.price.toLocaleString("en-US")}`, `${before.pct}%`, before.plan]);
  });

  it("no seeded payout request carries a price or a split of its own", () => {
    for (const t of data().transactions.filter((x) => x.funding)) {
      for (const k of ["requestedPrice", "requestedSplit", "requestedClosingDate", "requestedTitleCompany"]) expect(k in t.funding!, `${t.id} ${k}`).toBe(false);
    }
  });
});

describe("2 · AI comparisons: the file against the document, the split against the plan on record", () => {
  it("pkg-h1: the stale figure is the file's; labels say File says / Plan on record; only the referral is the request's", () => {
    const rc = reconciliation(data(), tx("tx-4c-pkg-h1"))!;
    const by = (f: string) => rc.checks.find((c) => c.fact === f)!;
    expect(by("price")).toMatchObject({ agrees: false, sideLabel: "File says", requestValue: "$680,000" });
    expect(by("price").documentValue).toMatch(/\$672,500/);
    expect(by("split")).toMatchObject({ agrees: false, sideLabel: "Plan on record", requestValue: "70/30 split" });
    expect(by("titleCompany")).toMatchObject({ agrees: false, sideLabel: "File says" });
    expect(by("referral")).toMatchObject({ agrees: true, sideLabel: "Payout request says" });
    for (const c of rc.checks) if (c.fact !== "referral") expect(c.sideLabel).not.toMatch(/request/i);
  });

  it('nothing in the product or in a recorded AI run says a figure was "typed on the request"', () => {
    const bad: string[] = [];
    for (const f of product) for (const s of rendered(f)) if (/typed on the request|request types|requested price|fundingRequest|requestedPrice/i.test(s) && /\s/.test(s)) bad.push(`${f}: ${s}`);
    for (const r of RUNS) {
      const texts: string[] = [];
      JSON.stringify(r.output, (k, v) => { if (typeof v === "string" && k !== "quote" && /\s/.test(v)) texts.push(v); return v; }); // ids have no spaces
      for (const s of texts.filter((x) => /\s/.test(x))) if (/typed on the request|fundingRequest|requestedPrice|agentPlan|capRemaining|funding request|\bGold\b/i.test(s)) bad.push(`${r.run}: ${s}`);
      // "request" in a run means the payout request, and only about a referral.
      for (const s of texts) if (/\brequest\b/i.test(s) && !/payout request/i.test(s) && !/on request|requested/i.test(s)) bad.push(`${r.run}: ${s}`);
    }
    for (const s of AI_SCENARIOS.flatMap((x) => [x.title, x.expect, ...x.steps])) if (/typed on the request|the request says|on the request vs/i.test(s)) bad.push(`scenario: ${s}`);
    expect(bad).toEqual([]);
  });

  it("the 4b draft flags the file's price against the signed amendment, and a price put on the request is not read", () => {
    const t = data().transactions.find((x) => x.scenario === "Approved, waiting on payout")!;
    as("marcus");
    A.aiDraftCda(t.id);
    const flag = tx(t.id).aiCdaDraft!.anomalies.find((a) => a.kind === "price_mismatch")!;
    expect(flag.title).toBe("The file's price differs from the signed amendment");
    expect(flag.detail).toContain(`The file says $${t.price.toLocaleString("en-US")}`);
    expect(`${flag.title} ${flag.detail}`).not.toMatch(/request/i);
  });
});

describe("3 · an AI flag that cites a plan or a cap agrees with its deal", () => {
  const PLAN_WORDS = /\b(Gold|Silver|Platinum|Bronze)\b|\d+\/\d+ (split|cap)|100% \+ fee/g;
  it("every recorded flag that names a plan names the plan on that deal's agent record, and none states a cap figure", () => {
    for (const r of RUNS) {
      const t = tx(`tx-4c-${r.package}`);
      const plan = data().people.find((p) => p.id === t.agentId)!.plan!;
      const texts: string[] = [];
      JSON.stringify(r.output, (k, v) => { if (typeof v === "string") texts.push(v); return v; });
      for (const s of texts) {
        for (const m of s.match(PLAN_WORDS) ?? []) expect(plan, `${r.run}: ${s}`).toContain(m.replace(/ plan$/, ""));
        expect(s, r.run).not.toMatch(/remaining cap of|capRemaining|cap of \$?\d/i);
      }
    }
  });

  it("the cap line on every reconciliation is derived from the agent record and the cap module", () => {
    const seen = new Set<boolean>();
    const expectedCuts = [...new Set(data().transactions.filter((x) => x.aiPackageId && x.funding && reconciliation(data(), x)!.checks.some((c) => c.fact === "cap"))
      .map((x) => splitForDeal(data(), { ...x, agentId: "farah" }, data().people.find((p) => p.id === "farah"))!.cut))].sort();
    expect(expectedCuts.length).toBeGreaterThan(0);
    for (const t of data().transactions.filter((x) => x.aiPackageId && x.funding)) {
      const agent = data().people.find((p) => p.id === t.agentId)!;
      const cap = reconciliation(data(), t)!.checks.find((c) => c.fact === "cap");
      if (!cap) continue;
      expect(cap.sideLabel).toBe("Plan on record");
      expect(cap.requestValue, t.id).toContain(agent.plan!);
      // Run 9 (critic X8): the derived sentence names the plan, never a person (the documents may name another agent).
      expect(cap.detail, t.id).toContain(`Plan on record: ${agent.plan}`);
      for (const p of data().people) { expect(cap.detail, `${t.id} ${p.name}`).not.toContain(p.name); expect(cap.requestValue, `${t.id} ${p.name}`).not.toContain(p.name); }
      const st = capStatus(data(), agent.id);
      if (st) expect(cap.requestValue).toContain(`$${st.remaining.toLocaleString("en-US")} left`);
      else { expect(cap.requestValue).toMatch(/no cap on this plan/); expect(cap.agrees, t.id).toBe(true); }
      // Critic X9c: the capped branch runs too. The same deal on an agent with a cap plan: the value is her position,
      // and the line agrees exactly when the cap module would not cut this deal's share.
      const capped = { ...t, agentId: "farah" };
      const farah = data().people.find((p) => p.id === "farah")!;
      const fs = capStatus(data(), "farah")!;
      const line = reconciliation(data(), capped)!.checks.find((c) => c.fact === "cap")!;
      const sp = splitForDeal(data(), capped, farah)!;
      expect(line.requestValue, t.id).toBe(`${farah.plan} · $${fs.remaining.toLocaleString("en-US")} left of a $${fs.cap.toLocaleString("en-US")} cap`);
      expect(line.agrees, t.id).toBe(!sp.cut);
      expect(line.detail, t.id).toMatch(sp.cut ? /would be cut to the remainder/ : /fits within what is left/);
      expect(line.detail, t.id).not.toContain(farah.name);
      seen.add(sp.cut);
    }
    // Both outcomes of the capped branch were exercised, or the seed no longer has a deal for one of them.
    expect([...seen].sort()).toEqual(expectedCuts);
  });
  it("cap tracking off: a capped plan is not said to have no cap (critic X7)", () => {
    const t = { ...tx("tx-4c-pkg-h1"), agentId: "farah" };
    const farah = data().people.find((p) => p.id === "farah")!;
    update((s) => void (s.data.settings.capTracking = false));
    const off = reconciliation(data(), t)!.checks.find((c) => c.fact === "cap")!;
    expect(off.requestValue).toBe(`${farah.plan} · cap tracking is off`);
    expect(off.detail).toContain(`Plan on record: ${farah.plan}. The plan has a cap, but cap tracking is off, so there is no cap position to check this commission against.`);
    expect(off.detail).not.toMatch(/no cap on this plan|It has no cap/);
    expect(off.agrees).toBe(true);
    // An agent whose plan really has no cap still reads that way, module on or off.
    const plain = reconciliation(data(), tx("tx-4c-pkg-h1"))!.checks.find((c) => c.fact === "cap")!;
    expect(plain.requestValue).toMatch(/no cap on this plan/);
    update((s) => void (s.data.settings.capTracking = true));
    expect(reconciliation(data(), tx("tx-4c-pkg-h1"))!.checks.find((c) => c.fact === "cap")!.requestValue).toMatch(/no cap on this plan/);
    expect(reconciliation(data(), t)!.checks.find((c) => c.fact === "cap")!.requestValue).toMatch(/left of a/);
  });

  it("move the deal to an agent on a cap plan and the same recorded flag cites that agent's plan and cap position", () => {
    const farah = data().people.find((p) => p.id === "farah")!;
    expect(farah.capPlan).toBeTruthy();
    const t = { ...tx("tx-4c-pkg-h1"), agentId: "farah" };
    const cap = reconciliation(data(), t)!.checks.find((c) => c.fact === "cap")!;
    const st = capStatus(data(), "farah")!;
    expect(cap.requestValue).toBe(`${farah.plan} · $${st.remaining.toLocaleString("en-US")} left of a $${st.cap.toLocaleString("en-US")} cap`);
    expect(cap.detail).not.toMatch(/Gold|2400/);
  });
});

describe("4 · no internal decision ids on product screens", () => {
  it("no rendered string in a current product component, route or domain message matches D<number>", () => {
    const bad: string[] = [];
    for (const f of product) for (const s of rendered(f)) if (/\bD\d{1,2}\b/.test(s) && !/^[\w./@-]+$/.test(s)) bad.push(`${f}: ${s}`);
    expect(bad).toEqual([]);
  });
});

describe("5 · pricing hints carry one label", () => {
  const CHARGE = /\bmetered\b|\(\d+ calls?\)|per call|Upgrade \(member benefit\)/i;
  it('"metered" (or any per-call hint) never renders without "Pricing not set"', () => {
    const bad: string[] = [];
    for (const f of product) {
      if (/^src\/(lib\/pricing|components\/PricingNotSet)\./.test(f)) continue;
      const src = stripComments(readFileSync(f, "utf8"));
      const lines = src.split("\n");
      lines.forEach((line, i) => {
        // only text that renders: a string literal or JSX text on this line
        const texts = [...line.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]!).concat(/^\s*[A-Za-z][^=;{}()]*$/.test(line) ? [line] : [], [...line.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]!));
        if (!texts.some((t) => CHARGE.test(t) && /\s/.test(t))) return;
        const near = lines.slice(Math.max(0, i - 2), i + 4).join("\n");
        if (!/PricingNotSet|withPricing\(|PRICING_NOT_SET/.test(near)) bad.push(`${f}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it("the summary lines built in the domain carry the label, and old style hints are gone", () => {
    expect(withPricing("x")).toBe(`x · ${PRICING_NOT_SET}`);
    as("marcus");
    const lines = aiSummaryFor(data(), data().people.find((p) => p.id === "marcus")!, data().transactions, () => true);
    const m = lines.filter((l) => /metered/.test(l.text));
    expect(m.length).toBeGreaterThan(0);
    for (const l of m) expect(l.text).toContain(PRICING_NOT_SET);
    const all = product.flatMap((f) => rendered(f).map((s) => `${f}: ${s}`));
    expect(all.filter((s) => /\(1 call\)|Upgrade \(member benefit\)|billed per call/i.test(s))).toEqual([]);
  });
});

describe("6 · words", () => {
  it("the first look and the payout check still open on the rebuilt packages", () => {
    expect(firstLook(data(), tx("tx-4c-pkg-h1"))!.findings.length).toBeGreaterThan(0);
    expect(reconciliation(data(), tx("tx-4c-pkg-g1"))!.disagree.some((c) => c.fact === "referral")).toBe(true);
  });
});
