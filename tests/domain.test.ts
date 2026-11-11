/**
 * Domain tests for the Broker OS POC (critic K16). They exercise the rules in src/domain the way
 * the UI does: set a persona, call an action, read the store. Each test starts from fresh seed data.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { gateBlocks } from "../src/domain/requirements";
import { promosFor } from "../src/domain/queue";
import { getState, resetDemo } from "../src/domain/store";
import { templateFor } from "../src/domain/onboarding";

const data = () => getState().data;
const tx = (id: string) => data().transactions.find((t) => t.id === id)!;
const as = (id: string) => A.setActor(id);

beforeEach(() => {
  resetDemo();
  as("priya");
  A.setClient("brokerage");
});

describe("permissions live in the actions (K3, K4)", () => {
  it("an agent cannot approve documents or decide exemptions", () => {
    as("jordan");
    const doc = data().documents.find((d) => d.txId === "tx-001" && d.review === "on_file")!;
    A.reviewDoc(doc.id, true);
    expect(data().documents.find((d) => d.id === doc.id)!.review).toBe("on_file");
    const ex = tx("tx-003").exemptions[0]!;
    A.decideExemption("tx-003", ex.ruleId, true);
    expect(tx("tx-003").exemptions[0]!.state).toBe("requested");
  });

  it("an office manager cannot act on another office's file", () => {
    as("marcus"); // Austin
    const other = data().transactions.find(
      (t) => t.officeId !== "aus" && t.lane === "approved" && A.nextStage(t.stages) === "filing",
    );
    expect(other).toBeTruthy();
    A.completeStage(other!.id, "filing");
    expect(tx(other!.id).stages.find((s) => s.id === "filing")!.done).toBe(false);
  });

  it("stages go in order and funding only completes through Back Office finalize", () => {
    as("melissa");
    A.completeStage("tx-007", "funding");
    expect(tx("tx-007").stages.find((s) => s.id === "funding")!.done).toBe(false);
    as("marcus");
    A.postCDA("tx-007");
    expect(tx("tx-007").stages.find((s) => s.id === "funding")!.done).toBe(true);
  });
});

describe("two-tier review", () => {
  it("preliminary review can't give final approval; the broker can", () => {
    as("priya");
    A.completeStage("tx-008", "approval");
    expect(tx("tx-008").lane).toBe("pending_review");
    as("melissa");
    A.completeStage("tx-008", "approval");
    expect(tx("tx-008").lane).toBe("approved");
  });
});

describe("change requests (K10)", () => {
  it("rejects bad values and routes by office", () => {
    expect(A.changeError("commissionPct", "-5", data().now)).toBeTruthy();
    expect(A.changeError("price", "350000", data().now)).toBeNull();
    as("jordan");
    const before = tx("tx-001").changeRequests.length;
    A.requestChange("tx-001", "commissionPct", "-5", "test");
    expect(tx("tx-001").changeRequests.length).toBe(before);
  });
});

describe("training gates (C1, K2)", () => {
  it("block Farah's manufactured-home submission and listing until staff verify the course", () => {
    expect(gateBlocks(tx("tx-010"), data()).length).toBeGreaterThan(0);
    const listing = data().transactions.find(
      (t) => t.agentId === "farah" && t.phase === "start" && t.conditions.manufactured,
    )!;
    expect(gateBlocks(listing, data(), "listing").length).toBeGreaterThan(0);
    as("farah");
    A.publishListing(listing.id);
    expect(tx(listing.id).listingPublishedAt).toBeUndefined();
    A.completeOnbItem("r-farah", "sr-mh");
    expect(gateBlocks(listing, data(), "listing").length).toBeGreaterThan(0); // submitted, not verified
    as("grace");
    A.reviewOnbItem("r-farah", "sr-mh", "approved");
    as("farah");
    A.publishListing(listing.id);
    expect(tx(listing.id).listingPublishedAt).toBeTruthy();
  });

  it("flipping a gated answer to No raises a compliance task", () => {
    as("farah");
    const tasks = data().tasks.length;
    A.setCondition("tx-010", "manufactured", false);
    expect(data().tasks.length).toBe(tasks + 1);
  });
});

describe("onboarding", () => {
  it("compliance cannot review tax or pay documents (K4b)", () => {
    as("priya");
    A.reviewOnbItem("r-chloe", "tx-w9", "approved");
    expect(
      data()
        .recruits.find((r) => r.id === "r-chloe")!
        .items.find((i) => i.templateId === "tx-w9")!.state,
    ).toBe("submitted");
    as("grace");
    A.reviewOnbItem("r-chloe", "tx-w9", "approved");
    expect(
      data()
        .recruits.find((r) => r.id === "r-chloe")!
        .items.find((i) => i.templateId === "tx-w9")!.state,
    ).toBe("approved");
  });

  it("setup never marks Build-new steps done and waits for a person on Back Office (C2)", () => {
    as("marcus");
    A.prepareSetup("r-derek");
    A.runSetup("r-derek");
    const steps = data().recruits.find((r) => r.id === "r-derek")!.setup;
    expect(steps.find((s) => s.cls === "build")!.state).toBe("not_built");
    expect(steps.find((s) => s.id === "backoffice")!.state).toBe("manual");
    A.activateRecruit("r-derek");
    expect(data().recruits.find((r) => r.id === "r-derek")!.status).toBe("open");
    A.confirmManualStep("r-derek", "backoffice");
    A.activateRecruit("r-derek");
    const r = data().recruits.find((x) => x.id === "r-derek")!;
    expect(r.status).toBe("active");
    expect(data().people.some((p) => p.id === r.personId)).toBe(true); // K2d
  });

  it("template edits apply to new invitations only; state defaults stay locked (C10)", () => {
    as("melissa");
    const before = templateFor("aus").length;
    A.addTemplateItem({
      title: "Headshot",
      detail: "Upload a headshot",
      kind: "document",
      source: "brokerage",
      required: true,
      waivable: true,
      owner: "recruit",
    });
    expect(templateFor("aus").length).toBe(before + 1);
    A.retireTemplateItem("tx-w9");
    expect(templateFor("aus").some((t) => t.id === "tx-w9")).toBe(true);
    as("marcus");
    A.addTemplateItem({
      title: "Brokerage-wide",
      detail: "x",
      kind: "policy",
      source: "brokerage",
      required: true,
      waivable: false,
      owner: "recruit",
    });
    expect(templateFor("aus").length).toBe(before + 1);
  });
});

describe("offboarding (C7)", () => {
  it("reassigns open deals, waits for manual steps, then deactivates the agent", () => {
    as("marcus"); // Austin; Owen (agent-7) is San Antonio
    A.runOffboarding("off-1");
    expect(data().offboardings[0]!.steps.every((s) => s.state === "pending")).toBe(true);
    as("grace");
    A.runOffboarding("off-1");
    const o = data().offboardings.find((x) => x.id === "off-1")!;
    expect(
      data().transactions.some(
        (t) => t.agentId === "agent-7" && t.status === "active" && A.movableDeal(t.lane),
      ),
    ).toBe(false);
    A.completeOffboarding("off-1");
    expect(data().people.find((p) => p.id === "agent-7")!.inactive).toBeFalsy();
    o.steps
      .filter((s) => s.state === "manual")
      .forEach((s) => A.confirmOffboardStep("off-1", s.id));
    A.completeOffboarding("off-1");
    expect(data().people.find((p) => p.id === "agent-7")!.inactive).toBe(true);
  });
});

describe("Home banner slot", () => {
  it("targets office and role, respects the Lone Wolf opt-out and per-viewer hiding", () => {
    const jordan = data().people.find((p) => p.id === "jordan")!; // Austin agent
    const ids = promosFor(data(), jordan).map((p) => p.id);
    expect(ids).not.toContain("pr-2"); // Houston-only
    expect(ids).toContain("pr-4"); // Lone Wolf, allowed by default
    expect(ids[0]).toBe("pr-3"); // brokerage news first
    as("melissa");
    A.setLonewolfPromos(false);
    expect(promosFor(data(), jordan).map((p) => p.id)).not.toContain("pr-4");
    expect(promosFor(data(), jordan, { "pr-1": data().now }).map((p) => p.id)).not.toContain(
      "pr-1",
    );
  });

  it("office managers can only publish to their own office", () => {
    as("marcus");
    const n = data().promos.length;
    A.createPromo({
      source: "vendor",
      sponsor: "X",
      title: "t",
      body: "b",
      cta: "c",
      audience: { officeIds: "all", roles: ["agent"] },
      start: data().now,
      end: "2027-01-01T00:00:00Z",
    });
    expect(data().promos.length).toBe(n);
    A.createPromo({
      source: "vendor",
      sponsor: "X",
      title: "t",
      body: "b",
      cta: "c",
      audience: { officeIds: ["aus"], roles: ["agent"] },
      start: data().now,
      end: "2027-01-01T00:00:00Z",
    });
    expect(data().promos.length).toBe(n + 1);
  });
});

describe("phase 2 critic regressions (P1-P15)", () => {
  const farahListing = () =>
    data().transactions.find(
      (t) => t.agentId === "farah" && t.phase === "start" && t.conditions.manufactured,
    )!;

  it("P1: the listing gate holds in personal context and when the answer is flipped", () => {
    as("farah");
    A.setClient("personal");
    A.publishListing(farahListing().id);
    expect(tx(farahListing().id).listingPublishedAt).toBeUndefined();
    A.setClient("brokerage");
    const id = farahListing().id;
    A.setCondition(id, "manufactured", false);
    expect(tx(id).answerCheck).toBeTruthy();
    A.publishListing(id);
    expect(tx(id).listingPublishedAt).toBeUndefined();
    as("tomas"); // Houston reviewer can't decide a San Antonio file? reviewers cover all offices
    A.resolveAnswerCheck(id, false);
    expect(tx(id).conditions.manufactured).toBe(true);
    expect(tx(id).answerCheck).toBeUndefined();
  });

  it("P3: only the recruit (or staff with rights) completes items; compliance can't touch tax items", () => {
    as("jordan");
    A.completeOnbItem("r-chloe", "tx-w9");
    A.completeOnbItem("r-ava", "sr-wire");
    const ava = data().recruits.find((r) => r.id === "r-ava")!;
    expect(ava.items.find((i) => i.templateId === "sr-wire")!.state).toBe("not_started");
    as("ava");
    A.completeOnbItem("r-ava", "sr-wire");
    expect(
      data()
        .recruits.find((r) => r.id === "r-ava")!
        .items.find((i) => i.templateId === "sr-wire")!.state,
    ).toBe("approved");
  });

  it("P4/P6: offboarding validates the receiver and leaves submitted deals with the agent", () => {
    as("grace");
    // Phase 7 (VRS p152): the managing broker is now a valid receiver, so "melissa" left this list.
    for (const bad of ["nobody", "jordan", "agent-7"]) {
      expect(
        A.startOffboarding({
          personId: "agent-1",
          reason: "x",
          lastDay: data().now,
          reassignTo: bad,
        }),
      ).toBe("");
    }
    A.runOffboarding("off-1");
    const left = data().transactions.filter(
      (t) => t.agentId === "agent-7" && t.status === "active",
    );
    expect(left.every((t) => !A.movableDeal(t.lane))).toBe(true);
    expect(
      data()
        .offboardings.find((o) => o.id === "off-1")!
        .steps.find((s) => s.id === "seats")!.state,
    ).toBe("manual");
  });

  it("P7: an office manager can't pause a brokerage-wide or other-office campaign", () => {
    as("marcus");
    A.setPromoPaused("pr-1", true);
    A.setPromoPaused("pr-2", true);
    expect(data().promos.find((p) => p.id === "pr-1")!.paused).toBeFalsy();
    expect(data().promos.find((p) => p.id === "pr-2")!.paused).toBeFalsy();
  });

  it("P8: impressions count once per agent per day, never for staff", () => {
    const before = data().promos.find((p) => p.id === "pr-3")!.impressions;
    as("priya");
    A.recordPromoImpression("pr-3");
    as("jordan");
    A.recordPromoImpression("pr-3");
    A.recordPromoImpression("pr-3");
    expect(data().promos.find((p) => p.id === "pr-3")!.impressions).toBe(before + 1);
  });

  it("P9/P15: banners go to active agents only; vendor ads are an opt-in", () => {
    const priya = data().people.find((p) => p.id === "priya")!;
    const ava = data().people.find((p) => p.id === "ava")!;
    expect(promosFor(data(), priya)).toEqual([]);
    expect(promosFor(data(), ava)).toEqual([]);
    as("melissa");
    A.setVendorPromos(false);
    const jordan = data().people.find((p) => p.id === "jordan")!;
    expect(promosFor(data(), jordan).some((p) => p.source === "vendor")).toBe(false);
  });

  it("P14: invalid banners are refused", () => {
    as("melissa");
    const n = data().promos.length;
    A.createPromo({
      source: "vendor",
      title: "t",
      body: "b",
      cta: "c",
      audience: { officeIds: "all", roles: ["agent"] },
      start: data().now,
      end: data().now,
    });
    A.createPromo({
      source: "brokerage",
      title: "t",
      body: "b",
      cta: "c",
      audience: { officeIds: [], roles: ["agent"] },
      start: data().now,
      end: "2027-01-01T00:00:00Z",
    });
    expect(data().promos.length).toBe(n);
  });

  it("template edits leave already-invited recruits unchanged", () => {
    as("melissa");
    const chloe = data().recruits.find((r) => r.id === "r-chloe")!.items.length;
    A.addTemplateItem({
      title: "Headshot",
      detail: "x",
      kind: "document",
      source: "brokerage",
      required: true,
      waivable: true,
      owner: "recruit",
    });
    expect(data().recruits.find((r) => r.id === "r-chloe")!.items.length).toBe(chloe);
  });
});

describe("phase 3: deep review", () => {
  const onFileIn = (pred: (t: ReturnType<typeof tx>) => boolean) =>
    data().documents.find((d) => {
      const t = tx(d.txId);
      return d.review === "on_file" && !d.generated && t && pred(t) && t.agentId !== "priya";
    })!;

  it("a rejection needs a reason and a note, and lands on the thread", () => {
    const doc = onFileIn((t) => t.lane === "pending_review");
    A.reviewDoc(doc.id, false, "Initials missing on page 2");
    expect(data().documents.find((d) => d.id === doc.id)!.review).toBe("on_file");
    A.reviewDoc(doc.id, false, "", "missing_initials");
    expect(data().documents.find((d) => d.id === doc.id)!.review).toBe("on_file");
    A.reviewDoc(doc.id, false, "Initials missing on page 2", "missing_initials");
    const after = data().documents.find((d) => d.id === doc.id)!;
    expect(after.review).toBe("denied");
    expect(after.thread?.at(-1)).toMatchObject({
      kind: "rejected",
      reason: "missing_initials",
      by: "priya",
    });
  });

  it("documents can be pre-reviewed before submission, and are marked so", () => {
    const doc = onFileIn((t) => t.lane !== "pending_review" && t.status === "active");
    A.reviewDoc(doc.id, true);
    expect(
      data()
        .documents.find((d) => d.id === doc.id)!
        .thread?.at(-1)?.pre,
    ).toBe(true);
  });

  it("bulk approve skips the reviewer's own deals and filed files", () => {
    const ok = onFileIn((t) => t.status === "active");
    const filed = data().transactions.find((t) => t.filedAt)!;
    data().documents.push({ ...ok, id: "doc-test-filed", txId: filed.id });
    const n = A.bulkApproveDocs([ok.id, "doc-test-filed"]);
    expect(n).toBe(1);
    expect(data().documents.find((d) => d.id === "doc-test-filed")!.review).toBe("on_file");
  });

  it("the agent can reply on the thread; another agent can't", () => {
    const doc = data().documents.find((d) => d.review === "denied")!;
    const owner = tx(doc.txId).agentId;
    as(owner);
    A.commentOnDoc(doc.id, "New copy tomorrow");
    const other = data().people.find((p) => p.role === "agent" && p.id !== owner && !p.inactive)!;
    as(other.id);
    A.commentOnDoc(doc.id, "Not my deal");
    const texts = (data().documents.find((d) => d.id === doc.id)!.thread ?? []).map((c) => c.text);
    expect(texts).toContain("New copy tomorrow");
    expect(texts).not.toContain("Not my deal");
  });

  it("the seeded scenarios exist: in-house pair and the amendment check", () => {
    const sides = data().transactions.filter((t) => t.scenario?.startsWith("In-house deal"));
    expect(sides.length).toBe(2);
    expect(sides[0]!.address).toBe(sides[1]!.address);
    as("priya");
    A.linkDeals(sides[0]!.id, sides[1]!.id);
    expect(tx(sides[0]!.id).linkedTxId).toBe(sides[1]!.id);
    expect(data().transactions.some((t) => t.closingCheck)).toBe(true);
  });
});

describe("phase 3: amendments, filing, checklist, licences", () => {
  it("an amendment on a locked file asks for a change request, not a direct edit", () => {
    const t = data().transactions.find(
      (x) => x.scenario === "Amendment uploaded, closing date not confirmed",
    )!;
    expect(t.locked && t.closingCheck).toBeTruthy();
    const before = t.closingDate;
    as(t.agentId);
    A.changeClosingDate(t.id, "2026-11-20T10:00:00");
    expect(tx(t.id).closingDate).toBe(before);
    A.confirmClosingDate(t.id, "2020-01-01T10:00:00.000Z");
    expect(tx(t.id).closingCheck).toBeTruthy(); // bad date keeps the question open (N11)
    A.confirmClosingDate(t.id, "2026-11-20T10:00:00.000Z", "Amendment");
    expect(tx(t.id).closingDate).toBe(before);
    expect(tx(t.id).closingCheck).toBeUndefined();
    expect(
      tx(t.id).changeRequests.filter((c) => c.field === "closingDate" && c.state === "requested")
        .length,
    ).toBe(1);
  });

  it("an approved file reviews its post-closing documents and then files (N2)", () => {
    const t = data().transactions.find(
      (x) => x.lane === "approved" && A.nextStage(x.stages) === "filing" && !x.filedAt,
    )!;
    expect(t).toBeTruthy();
    as(t.agentId);
    while (tx(t.id).phase !== "post_closing") A.advancePhase(t.id);
    for (const r of A.approvalBlockers(t.id)) A.uploadDoc(t.id, r.rule.id, r.rule.title);
    as("priya");
    for (const d of data().documents.filter((x) => x.txId === t.id && x.review === "on_file"))
      A.reviewDoc(d.id, true);
    as(t.agentId);
    for (const c of Object.keys({ "ck-review": 1, "ck-coop": 1 }))
      if (!tx(t.id).checklist?.[c]) A.toggleChecklistItem(t.id, c);
    as("melissa");
    A.completeStage(t.id, "filing");
    expect(tx(t.id).filedAt).toBeTruthy();
  });

  it("a filed file refuses every write (N3)", () => {
    const f = data().transactions.find((t) => t.filedAt)!;
    const snap = JSON.stringify(tx(f.id));
    const n = data().documents.length;
    as(f.agentId);
    A.uploadDoc(f.id, null, "Late upload");
    A.requestChange(f.id, "price", "123456", "x");
    A.markFellThrough(f.id);
    A.setFundingType(f.id, "table");
    A.advancePhase(f.id);
    as("melissa");
    expect(data().documents.length).toBe(n);
    expect(JSON.stringify(tx(f.id))).toBe(snap);
  });

  it("required checklist items due now block submission in block mode", async () => {
    const { canSubmit, computeRequirements } = await import("../src/domain/requirements");
    const t = data().transactions.find(
      (x) => x.scenario === "Missing required document blocks submission",
    )!;
    const r = canSubmit(t, computeRequirements(t, data(), true), data(), true);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Checklist tab/);
  });

  it("an expired licence blocks submission and funding until staff record a renewal (N4)", async () => {
    const { licenseExpired } = await import("../src/domain/requirements");
    const agent = data().people.find((p) => p.licenseExpires && p.licenseExpires < data().now)!;
    expect(licenseExpired(data(), agent.id)).toBe(true);
    const t = data().transactions.find((x) => A.nextStage(x.stages) === "funding" && !x.funding)!;
    t.agentId = agent.id;
    as(agent.id);
    A.requestFunding(t.id);
    expect(tx(t.id).funding).toBeUndefined();
    as("melissa");
    A.recordLicenseRenewal(agent.id, "2028-10-28T09:00:00");
    expect(licenseExpired(data(), agent.id)).toBe(false);
  });

  it("HR notes: broker or office manager only", () => {
    as("priya");
    A.addHrNote("jordan", "compliance note", false);
    as("melissa");
    A.addHrNote("jordan", "broker note", false);
    const notes = data()
      .people.find((p) => p.id === "jordan")!
      .hrNotes!.map((n) => n.text);
    expect(notes).toContain("broker note");
    expect(notes).not.toContain("compliance note");
  });

  it("a released deal leaves the pipeline and can't be revived (N7)", async () => {
    const { visibleTransactions } = await import("../src/domain/permissions");
    as("grace");
    const o = data().offboardings[0]!;
    const deal = data().transactions.find(
      (t) => t.agentId === o.personId && t.status === "active" && A.movableDeal(t.lane),
    )!;
    expect(deal).toBeTruthy();
    A.setOffboardPlan(o.id, { txId: deal.id, choice: "release", destination: "Lone Star Realty" });
    A.runOffboarding(o.id);
    expect(tx(deal.id).status).toBe("released");
    expect(data().offboardings[0]!.destination).toBe("Lone Star Realty");
    as("melissa");
    A.advancePhase(deal.id);
    expect(tx(deal.id).status).toBe("released");
    const me = data().people.find((p) => p.id === "melissa")!;
    expect(visibleTransactions(data(), me, "brokerage").some((t) => t.id === deal.id)).toBe(false);
  });

  it("without Back Office, posting funding generates the CDA and contribution letters", () => {
    A.setBackOffice(false);
    const t = data().transactions.find((x) => A.nextStage(x.stages) === "funding" && !x.funding)!;
    as(t.agentId);
    A.requestFunding(t.id, {
      contributions: [{ payee: "Buyer", amount: 500, reason: "Home warranty" }],
    });
    as("melissa");
    A.postCDA(t.id);
    const gen = data()
      .documents.filter((d) => d.txId === t.id && d.generated)
      .map((d) => d.generated);
    expect(gen).toEqual(expect.arrayContaining(["funding_request", "cda", "contribution_letter"]));
  });
});
