/**
 * Phase 4a domain tests: Part 1 corrections (community broadcast-first) and features A–D.
 * Same style as domain.test.ts: set a persona, call an action, read the store.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { getState, resetDemo } from "../src/domain/store";
import { applicableRules, checklistFor, computeRequirements, switchedOffRules } from "../src/domain/requirements";
import { detectSource, mapRows, parseCsv, parseImport, readinessByOffice } from "../src/domain/importer";
import { medianResolutionHours, rejectionRows } from "../src/domain/queue";
import { capStatus, proratedCap, splitForDeal } from "../src/domain/cap";
import { canIn, holdersOf } from "../src/domain/permissions";
import { IMPORT_SAMPLES } from "../src/domain/importSamples";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);

beforeEach(() => {
  resetDemo();
  as("priya");
  A.setClient("brokerage");
});

describe("4a Part 1: community is broadcast first (D10 re-analysis)", () => {
  it("the module and the feed are off by default; the feed is a second switch", () => {
    expect(data().settings.community).toBe(false);
    expect(data().settings.communityFeed).toBe(false);
  });

  it("with the feed off, agents can't post haves & wants; staff can still post recognition", () => {
    as("melissa");
    A.setCommunity(true);
    as("jordan");
    const before = data().posts.length;
    A.createPost("haves_wants", "aus", "Have: a spare lockbox");
    expect(data().posts.length).toBe(before);
    A.createPost("recognition", "aus", "Nice try"); // agents don't broadcast
    expect(data().posts.length).toBe(before);
    as("marcus"); // office manager, Austin
    A.createPost("recognition", "aus", "Austin closed ten sides this week.");
    expect(data().posts.length).toBe(before + 1);
    expect(data().posts[0]!.channel).toBe("recognition");
  });

  it("with the feed on, agents post to their own office's feed", () => {
    as("melissa");
    A.setCommunity(true);
    A.setCommunityFeed(true);
    as("jordan");
    const before = data().posts.length;
    A.createPost("haves_wants", "aus", "Have: a spare lockbox");
    expect(data().posts.length).toBe(before + 1);
    A.createPost("haves_wants", "all", "Everyone: lockbox");
    expect(data().posts.length).toBe(before + 1);
  });
});

const tx = (id: string) => data().transactions.find((t) => t.id === id)!;

describe("4a A: checklist rules, conditional by deal, with recorded waivers", () => {
  it("a land deal drops the dwelling items and gains the Unimproved Property Contract", () => {
    const land = tx("tx-4a1");
    expect(land.conditions.land).toBe(true);
    const titles = applicableRules(land, data()).map((r) => r.title);
    expect(titles).toContain("Unimproved Property Contract");
    expect(titles).not.toContain("Residential Contract");
    expect(titles.some((t) => t.startsWith("Seller's Disclosure Notice"))).toBe(false);
    expect(switchedOffRules(land, data()).map((o) => o.rule.id)).toContain("tx-048");
    // the same seller rules apply on an ordinary listing
    const plain = data().transactions.find((t) => t.type === "sale" && t.side === "seller" && !t.conditions.land)!;
    expect(applicableRules(plain, data()).map((r) => r.title)).toContain("Residential Contract");
  });

  it("linking two files makes them in-house: the intermediary notice and the Summit step switch on", () => {
    const sides = data().transactions.filter((t) => t.scenario?.startsWith("In-house deal"));
    const listing = sides.find((t) => t.side === "seller")!;
    expect(applicableRules(listing, data()).some((r) => r.id === "tx-m06")).toBe(false);
    as("priya");
    A.linkDeals(sides[0]!.id, sides[1]!.id);
    expect(tx(listing.id).conditions.inHouse).toBe(true);
    expect(applicableRules(tx(listing.id), data()).some((r) => r.id === "tx-m06")).toBe(true);
    expect(checklistFor(tx(listing.id), data()).some((c) => c.item.id === "ck-inhouse")).toBe(true);
    expect(tx(listing.id).exemptions.find((e) => e.ruleId === "tx-048")?.waiver?.by).toBe("priya");
    A.unlinkDeals(listing.id);
    expect(tx(listing.id).conditions.inHouse).toBeUndefined();
    expect(applicableRules(tx(listing.id), data()).some((r) => r.id === "tx-m06")).toBe(false);
  });

  it("office additions apply to that office only and 'optional' never blocks", () => {
    const hou = data().transactions.find((t) => t.officeId === "hou" && t.type === "sale" && t.side === "buyer" && t.phase !== "start")!;
    const aus = data().transactions.find((t) => t.officeId === "aus" && t.type === "sale" && t.side === "buyer")!;
    expect(applicableRules(hou, data()).some((r) => r.id === "br-hou-flood")).toBe(true);
    expect(applicableRules(aus, data()).some((r) => r.id === "br-hou-flood")).toBe(false);
    const fin = data().transactions.find((t) => t.type === "sale" && t.side === "buyer" && t.conditions.financed && t.phase === "pre_closing")!;
    const opt = computeRequirements(fin, data(), true).find((r) => r.rule.id === "tx-m07")!;
    expect(opt.status).toBe("recommended");
    expect(opt.blocking).toBe(false);
  });

  it("a reviewer waives an exemptible required item with a reason and is recorded as the approver", () => {
    const t = data().transactions.find((x) => x.lane === "pending_review" && x.type === "sale" && x.agentId !== "priya" && !x.filedAt)!;
    const rule = applicableRules(t, data()).find((r) => r.level === "required" && r.exemptible)!;
    as("priya");
    A.waiveRequirement(t.id, rule.id, "");
    expect(tx(t.id).exemptions.find((e) => e.ruleId === rule.id)).toBeUndefined();
    A.waiveRequirement(t.id, rule.id, "Provided by the title company");
    const ex = tx(t.id).exemptions.find((e) => e.ruleId === rule.id)!;
    expect(ex.state).toBe("granted");
    expect(ex.waiver).toMatchObject({ by: "priya", approvedBy: "priya" });
    expect(computeRequirements(tx(t.id), data(), true).find((r) => r.rule.id === rule.id)!.status).toBe("exempt");
    // a rule that doesn't apply to this deal can't be waived on it (critic Q7)
    const foreign = applicableRules(t, data()).some((r) => r.id === "tx-004") ? "tx-057" : "tx-004";
    A.waiveRequirement(t.id, foreign, "n/a");
    expect(tx(t.id).exemptions.some((e) => e.ruleId === foreign)).toBe(false);
  });

  it("a non-exemptible item is proposed by the reviewer and approved by the broker (approver recorded)", () => {
    const t = data().transactions.find((x) => x.lane === "pending_review" && x.type === "sale" && x.agentId !== "priya" && !x.filedAt)!;
    const rule = applicableRules(t, data()).find((r) => r.level === "required" && !r.exemptible)!;
    as("priya");
    A.waiveRequirement(t.id, rule.id, "Signed copy held by the other brokerage");
    let ex = tx(t.id).exemptions.find((e) => e.ruleId === rule.id)!;
    expect(ex.state).toBe("requested");
    expect(ex.waiver?.approvedBy).toBeUndefined();
    A.decideExemption(t.id, rule.id, true); // a reviewer can't approve a proposed waiver on a non-exemptible item
    expect(tx(t.id).exemptions.find((e) => e.ruleId === rule.id)!.state).toBe("requested");
    as("melissa");
    A.decideExemption(t.id, rule.id, true);
    ex = tx(t.id).exemptions.find((e) => e.ruleId === rule.id)!;
    expect(ex.state).toBe("granted");
    expect(ex.waiver).toMatchObject({ by: "priya", approvedBy: "melissa" });
  });

  it("agents can't waive, and only the broker waives or removes office-mandatory items", () => {
    const hou = data().transactions.find((t) => t.officeId === "hou" && t.type === "sale" && t.side === "buyer" && t.status === "active" && !t.filedAt)!;
    as(hou.agentId);
    A.waiveRequirement(hou.id, "br-hou-flood", "Not needed");
    expect(tx(hou.id).exemptions.some((e) => e.ruleId === "br-hou-flood")).toBe(false);
    as("priya"); // reviewer: may propose, not approve, on an office-mandatory item
    A.waiveRequirement(hou.id, "br-hou-flood", "Not needed");
    expect(tx(hou.id).exemptions.find((e) => e.ruleId === "br-hou-flood")?.state).toBe("requested");
    A.removeBrokerageRule("br-hou-flood");
    expect(data().brokerageRules.some((r) => r.id === "br-hou-flood")).toBe(true);
    as("melissa");
    A.waiveRequirement(hou.id, "br-hou-flood", "Cash buyer, no lender");
    expect(tx(hou.id).exemptions.find((e) => e.ruleId === "br-hou-flood")?.waiver?.approvedBy).toBe("melissa");
  });

  it("an agent adds their own step on one deal and can remove it; office items stay put", () => {
    const deal = data().transactions.find((t) => t.agentId === "jordan" && t.status === "active" && t.phase === "contract")!;
    as("jordan");
    const before = checklistFor(deal, data()).length;
    A.addAgentChecklistItem(deal.id, "Order the staging furniture", "contract");
    const items = checklistFor(tx(deal.id), data());
    expect(items.length).toBe(before + 1);
    const own = items.find((c) => c.item.title === "Order the staging furniture")!.item;
    expect(own.source).toBe("agent");
    expect(own.txId).toBe(deal.id);
    // not on another deal
    const other = data().transactions.find((t) => t.id !== deal.id && t.type === deal.type)!;
    expect(checklistFor(other, data()).some((c) => c.item.id === own.id)).toBe(false);
    // the agent can't remove an office item, but can remove their own
    A.removeChecklistItem("ck-tc24");
    expect(data().brokerChecklist.some((i) => i.id === "ck-tc24")).toBe(true);
    A.removeChecklistItem(own.id);
    expect(data().brokerChecklist.some((i) => i.id === own.id)).toBe(false);
  });
});

describe("4a B: checklist and template import with a mapping view", () => {
  it("parses CSV with quotes and detects the source from the headers", () => {
    expect(parseCsv('a,"b, c",d\n1,"x ""y""",3')).toEqual([["a", "b, c", "d"], ["1", 'x "y"', "3"]]);
    expect(detectSource(["Checklist Name", "Section", "Item", "Form", "Transaction Type", "Side", "Mandatory"])).toBe("td");
    expect(detectSource(["Checklist", "Stage", "Document", "Library Form", "Required", "Status"])).toBe("zipforms");
    expect(detectSource(["SiteTag", "ProfileName", "Phase", "DocumentTitle", "Requirement", "Exemptible"])).toBe("workspace");
    expect(detectSource(["title", "phase", "level"])).toBe("generic");
  });

  it("maps a TD export: known forms map, tasks become steps, blanks need review, junk is unmapped", () => {
    const { source, rows } = parseImport(IMPORT_SAMPLES.td.csv);
    expect(source).toBe("td");
    const ms = mapRows(rows, data());
    const by = (title: string) => ms[rows.findIndex((r) => r.title === title)]!;
    expect(by("Residential Contract")).toMatchObject({ status: "mapped", kind: "document", matchesRuleId: expect.stringMatching(/^tx-/) });
    expect(by("Summit Wire Fraud Advisory (signed)")).toMatchObject({ status: "mapped", matchesRuleId: "br-001" });
    expect(by("Order the home warranty")).toMatchObject({ status: "mapped", kind: "step", phase: "contract", level: "optional" });
    expect(by("Lockbox serial number on file").status).toBe("needs_review");
    expect(by("Shred paper file after 7 years").status).not.toBe("mapped");
    expect(ms.filter((m) => m.status === "mapped").length).toBeGreaterThanOrEqual(14);
  });

  it("recognises zipForms, Workspace and generic layouts", () => {
    for (const [src, pct] of [["zipforms", 50], ["workspace", 80], ["generic", 70]] as const) {
      const { source, rows } = parseImport(IMPORT_SAMPLES[src].csv);
      expect(source).toBe(src);
      const ms = mapRows(rows, data());
      const score = Math.round(((ms.filter((m) => m.status === "mapped").length + ms.filter((m) => m.status === "needs_review").length / 2) / ms.length) * 100);
      expect(score, src).toBeGreaterThanOrEqual(pct);
    }
    const g = mapRows(parseImport(IMPORT_SAMPLES.generic.csv).rows, data());
    expect(g.at(-1)!.status).toBe("unmapped"); // "Office party RSVP"
  });

  it("the admin resolves a row, applies the import, and the readiness score reflects it; agents can't import", () => {
    as("jordan");
    expect(A.startImport("x.csv", IMPORT_SAMPLES.td.csv, "all")).toBeUndefined();
    as("melissa");
    const id = A.startImport(IMPORT_SAMPLES.td.fileName, IMPORT_SAMPLES.td.csv, "hou")!;
    const imp = () => data().imports!.find((i) => i.id === id)!;
    const pending = imp().mappings.find((m) => m.status === "needs_review")!;
    A.resolveImportRow(id, pending.n, { kind: "document", phase: "start", level: "optional" });
    expect(imp().mappings.find((m) => m.n === pending.n)!.status).toBe("mapped");
    const rulesBefore = data().brokerageRules.length;
    const stepsBefore = data().brokerChecklist.length;
    A.applyImport(id);
    expect(imp().appliedAt).toBeTruthy();
    expect(data().brokerageRules.length + data().brokerChecklist.length - rulesBefore - stepsBefore).toBe(imp().appliedCount);
    // office-scoped: new items carry the office
    const added = data().brokerChecklist.filter((i) => i.officeId === "hou");
    expect(added.length).toBeGreaterThan(0);
    const r = readinessByOffice(data());
    expect(r.find((x) => x.officeId === "hou")!.score).toBeGreaterThan(0);
    expect(r.find((x) => x.officeId === "aus")!.total).toBe(0);
    // applying twice adds nothing
    A.applyImport(id);
    expect(data().brokerChecklist.filter((i) => i.officeId === "hou").length).toBe(added.length);
  });
});

describe("4a C: reviewer roles per office; rejections become owned tasks", () => {
  it("a per-office grant lets a coordinator approve in Austin only, and the broker can revoke it", () => {
    const dana = data().people.find((p) => p.id === "dana")!;
    expect(canIn(dana, "doc.review", "aus")).toBe(true);
    expect(canIn(dana, "doc.review", "hou")).toBe(false);
    const ausDoc = data().documents.find((d) => {
      const t = data().transactions.find((x) => x.id === d.txId);
      return d.review === "on_file" && t?.officeId === "aus" && t.status === "active" && t.agentId !== "dana" && !t.filedAt;
    })!;
    as("dana");
    A.reviewDoc(ausDoc.id, true);
    expect(data().documents.find((d) => d.id === ausDoc.id)!.review).toBe("approved");
    const houDoc = data().documents.find((d) => {
      const t = data().transactions.find((x) => x.id === d.txId);
      return d.review === "on_file" && t?.officeId === "hou" && t.status === "active" && !t.filedAt;
    })!;
    A.reviewDoc(houDoc.id, true);
    expect(data().documents.find((d) => d.id === houDoc.id)!.review).toBe("on_file");
    // only the managing broker grants; grants are visible as holders
    A.grantReviewRights("dana", "hou", ["approve"]);
    expect(canIn(data().people.find((p) => p.id === "dana")!, "doc.review", "hou")).toBe(false);
    as("melissa");
    A.grantReviewRights("dana", "aus", []);
    expect(canIn(data().people.find((p) => p.id === "dana")!, "doc.review", "aus")).toBe(false);
    expect(holdersOf(data().people, "notices", "sat").map((p) => p.id)).toContain("grace");
  });

  it("a rejection creates a task owned by the agent with a due date and an escalation path; re-upload resolves it", () => {
    as("priya");
    const doc = data().documents.find((d) => {
      const t = data().transactions.find((x) => x.id === d.txId);
      return d.review === "on_file" && d.ruleId && t?.lane === "pending_review" && t.officeId === "aus" && t.agentId !== "priya";
    })!;
    const tx0 = data().transactions.find((x) => x.id === doc.txId)!;
    A.reviewDoc(doc.id, false, "Initials missing on page 2", "missing_initials");
    const task = data().tasks.find((t) => t.docId === doc.id)!;
    expect(task.assigneeId).toBe(tx0.agentId);
    expect(task.escalateTo).toBe("marcus");
    expect(new Date(task.due!).getTime() - new Date(task.createdAt).getTime()).toBe(2 * 86_400_000);
    expect(task.escalateAt! > task.due!).toBe(true);
    const row = rejectionRows(data()).find((r) => r.task.id === task.id)!;
    expect(row.state).toBe("open");
    as(tx0.agentId);
    A.uploadDoc(tx0.id, doc.ruleId!, "Corrected copy");
    const done = data().tasks.find((t) => t.id === task.id)!;
    expect(done.done).toBe(true);
    expect(done.resolvedAt).toBeTruthy();
    expect(rejectionRows(data()).find((r) => r.task.id === task.id)!.state).toBe("resolved");
  });

  it("overdue rejections escalate to the office manager once, and the queue reports a median time to resolution", () => {
    const before = data().tasks.filter((t) => t.title.startsWith("Escalated:")).length;
    expect(rejectionRows(data()).some((r) => r.state === "escalated")).toBe(true);
    A.escalateOverdueRejections();
    const esc = data().tasks.filter((t) => t.title.startsWith("Escalated:"));
    expect(esc.length).toBeGreaterThan(before);
    expect(esc.every((t) => t.assigneeId === "marcus")).toBe(true);
    A.escalateOverdueRejections();
    expect(data().tasks.filter((t) => t.title.startsWith("Escalated:")).length).toBe(esc.length);
    const median = medianResolutionHours(rejectionRows(data()));
    expect(median).not.toBeNull();
    expect(median!).toBeGreaterThan(0);
  });
});

describe("4a D: commission cap tracking (optional module, proposed D11)", () => {
  it("is on by default (phase 7, D23 supersedes D11's off) and prorates a join-year cap by the months left", () => {
    expect(data().settings.capTracking).toBe(true);
    const farah = data().people.find((p) => p.id === "farah")!;
    expect(proratedCap(farah.capPlan!, data().now)).toBe(Math.round((10000 * 3) / 12)); // joined Oct 20
    const jordan = capStatus(data(), "jordan")!;
    expect(jordan.cap).toBe(10000);
    expect(jordan.paid).toBe(8650);
    expect(jordan.remaining).toBe(1350);
    expect(jordan.hit).toBe(false);
    const capped = capStatus(data(), "agent-2")!;
    expect(capped.hit).toBe(true);
    expect(capped.currentPct).toBe(0);
    expect(capped.entries.at(-1)!.cutToRemainder).toBe(true);
  });

  it("with the module off, posting a CDA writes no ledger entry", () => {
    as("melissa");
    A.setCapTracking(false); // phase 7: on by default, so the brokerage turns it off first
    as("marcus");
    const before = (data().capLedger ?? []).length;
    A.postCDA("tx-007");
    expect((data().capLedger ?? []).length).toBe(before);
  });

  it("with the module on, the CDA cuts the last split to the remainder and notifies the broker and the agent", () => {
    as("melissa");
    A.setCapTracking(true);
    const t = tx("tx-007"); // Jordan's deal waiting on payout
    expect(t.agentId).toBe("jordan");
    const preview = splitForDeal(data(), t, data().people.find((p) => p.id === "jordan"))!;
    expect(preview.planned).toBeGreaterThan(1350);
    expect(preview.taken).toBe(1350);
    expect(preview.cut).toBe(true);
    expect(preview.hitsCap).toBe(true);
    as("marcus");
    A.postCDA("tx-007");
    const entry = data().capLedger!.filter((e) => e.txId === "tx-007").at(-1)!;
    expect(entry.brokerageShare).toBe(1350);
    expect(entry.cutToRemainder).toBe(true);
    expect(entry.remainingAfter).toBe(0);
    const st = capStatus(data(), "jordan")!;
    expect(st.hit).toBe(true);
    expect(st.currentPct).toBe(0);
    const notices = data().tasks.filter((x) => x.txId === "tx-007" && x.source === "notice");
    expect(notices.map((x) => x.assigneeId).sort()).toEqual(["jordan", "melissa"]);
    expect(tx("tx-007").history.some((h) => h.text.startsWith("Cap: brokerage split cut"))).toBe(true);
  });
});

describe("4a critic fixes (Q1–Q19)", () => {
  it("Q1/Q12: dismissing a row before Apply keeps titles and kinds right; a second import adds no duplicate steps", () => {
    as("melissa");
    const id = A.startImport(IMPORT_SAMPLES.td.fileName, IMPORT_SAMPLES.td.csv, "hou")!;
    const imp = () => data().imports!.find((i) => i.id === id)!;
    const first = imp().mappings[0]!;
    A.dismissImportRow(id, first.n);
    const stepsBefore = data().brokerChecklist.length;
    A.applyImport(id);
    const added = data().brokerChecklist.slice(stepsBefore);
    expect(added.map((i) => i.title)).toContain("Order the home warranty");
    expect(added.map((i) => i.title)).not.toContain("Commission Disbursement Authorization");
    expect(data().brokerageRules.some((r) => r.title === "Shred paper file after 7 years")).toBe(false);
    const id2 = A.startImport(IMPORT_SAMPLES.td.fileName, IMPORT_SAMPLES.td.csv, "hou")!;
    const n = data().brokerChecklist.length;
    A.applyImport(id2);
    expect(data().brokerChecklist.length).toBe(n);
  });

  it("Q2: the 4a seed carries its own data version", () => {
    expect(data().version).toBeGreaterThanOrEqual(7); // 4a set 7; the lab seed (4a-exploratory) bumps it again
  });

  it("Q3: a per-office grant never lights up outside its office, including the paid AI review", () => {
    const dana = () => data().people.find((p) => p.id === "dana")!;
    expect(canIn(dana(), "doc.review", "hou")).toBe(false);
    as("melissa");
    A.setLicense("aiReview", true);
    as("dana");
    const houDoc = data().documents.find((d) => {
      const t = data().transactions.find((x) => x.id === d.txId);
      return d.review === "on_file" && t?.officeId === "hou" && !d.ai;
    })!;
    const used = data().aiReviewsUsed;
    A.aiPreReviewDoc(houDoc.id); // 4b: the metered pre-review replaces runAIReview
    expect(data().aiReviewsUsed).toBe(used);
  });

  it("Q8: ticking a rejection task doesn't resolve it while the document is still denied", () => {
    const task = data().tasks.find((t) => t.source === "review" && t.docId && t.ruleId && !t.done && data().documents.some((d) => d.id === t.docId && d.review === "denied"))!;
    as(task.assigneeId);
    A.toggleTask(task.id);
    expect(data().tasks.find((t) => t.id === task.id)!.done).toBe(false);
  });

  it("Q14: nobody approves a document they uploaded", () => {
    as("dana");
    const t = data().transactions.find((x) => x.officeId === "aus" && x.status === "active" && !x.filedAt && x.lane !== "pending_review" && x.agentId !== "dana")!;
    const rule = applicableRules(t, data()).find((r) => r.level === "required")!;
    A.uploadDoc(t.id, rule.id, rule.title);
    const doc = data().documents.filter((d) => d.txId === t.id && d.ruleId === rule.id).at(-1)!;
    expect(doc.uploadedBy).toBe("dana");
    A.reviewDoc(doc.id, true);
    expect(data().documents.find((d) => d.id === doc.id)!.review).toBe("on_file");
  });

  it("Q16/Q17: the seed has an overdue rejection, and escalation never targets the rejecting reviewer", () => {
    expect(rejectionRows(data()).some((r) => r.state === "overdue")).toBe(true);
    as("priya");
    const doc = data().documents.find((d) => {
      const t = data().transactions.find((x) => x.id === d.txId);
      return d.review === "on_file" && d.ruleId && t?.lane === "pending_review" && t.officeId === "hou" && d.uploadedBy !== "priya";
    })!;
    A.reviewDoc(doc.id, false, "Wrong revision", "wrong_form");
    const task = data().tasks.find((t) => t.docId === doc.id)!;
    expect(task.escalateTo).not.toBe("priya");
    expect(task.escalateTo).toBeTruthy();
  });
});
