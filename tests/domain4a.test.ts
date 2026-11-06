/**
 * Phase 4a domain tests: Part 1 corrections (community broadcast-first) and features A–D.
 * Same style as domain.test.ts: set a persona, call an action, read the store.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { getState, resetDemo } from "../src/domain/store";
import { applicableRules, checklistFor, computeRequirements, switchedOffRules } from "../src/domain/requirements";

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

  it("a reviewer waives a required item with a reason; the waiver records who and when", () => {
    const t = data().transactions.find((x) => x.lane === "pending_review" && x.type === "sale" && x.agentId !== "priya" && !x.filedAt)!;
    const req = computeRequirements(t, data(), true).find((r) => r.status === "required_now" || r.status === "required_later");
    const ruleId = req?.rule.id ?? applicableRules(t, data()).find((r) => r.level === "required")!.id;
    as("priya");
    A.waiveRequirement(t.id, ruleId, "");
    expect(tx(t.id).exemptions.find((e) => e.ruleId === ruleId)).toBeUndefined();
    A.waiveRequirement(t.id, ruleId, "Provided by the title company");
    const ex = tx(t.id).exemptions.find((e) => e.ruleId === ruleId)!;
    expect(ex.state).toBe("granted");
    expect(ex.waiver).toMatchObject({ by: "priya", approvedBy: "priya" });
    expect(computeRequirements(tx(t.id), data(), true).find((r) => r.rule.id === ruleId)!.status).toBe("exempt");
  });

  it("agents can't waive, and only the broker waives or removes office-mandatory items", () => {
    const hou = data().transactions.find((t) => t.officeId === "hou" && t.type === "sale" && t.side === "buyer" && t.status === "active" && !t.filedAt)!;
    as(hou.agentId);
    A.waiveRequirement(hou.id, "br-hou-flood", "Not needed");
    expect(tx(hou.id).exemptions.some((e) => e.ruleId === "br-hou-flood")).toBe(false);
    as("priya"); // reviewer: may waive, but not an office-mandatory item
    A.waiveRequirement(hou.id, "br-hou-flood", "Not needed");
    expect(tx(hou.id).exemptions.some((e) => e.ruleId === "br-hou-flood")).toBe(false);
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
