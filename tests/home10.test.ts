/**
 * Home, reorganised, and the polished view (2026-11-16). Layout work, so these check structure in the source and the
 * small pieces of logic: nothing listed twice, the rail order, the polished switch and what it hides.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TEAM_CHIP } from "../src/lib/polish";
import { BANNER_PHOTO } from "../src/features/home/bannerPhotos";
import { buildSeed } from "../src/domain/seed";

const home = readFileSync("src/routes/index.tsx", "utf8");
const rail = readFileSync("src/features/home/HomeRail.tsx", "utf8");

describe("Home layout", () => {
  it("quick links sit above everything else in the rail, then cap, production, coming up, notices, get started", () => {
    expect(home).toMatch(/aspenTop=\{brokerage && strict \? <QuickLinksCard \/> : undefined\}/);
    const order = ["<CapRailCard", "<ProductionRailCard", "<UpcomingCard", "<NoticesRailCard", '<GetStarted place="rail"'].map((x) => home.indexOf(x));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it("one Needs you card replaces attention, next on your deals and the AI summary; the old cards are gone", () => {
    expect(home).toMatch(/function NeedsYou\(\)/);
    for (const gone of ["NextOnYourDeals", "AiHomeSummary", "NoticesModule", "RecoveryNudge", "Needs your attention"]) expect(home, gone).not.toContain(gone);
  });
  it("nothing is listed twice: a deal with a correction or a required document gets no second next-step row, and a notice waiting for acknowledgement is not repeated in the rail", () => {
    expect(home).toMatch(/!listed\.has\(t\.id\)/);
    expect(rail).toMatch(/filter\(\(n\) => !\(n\.requireAck && !n\.acks\[actor\.id\]\)\)/);
  });
  it("the way-back-in prompt is part of Get started, and walk anchors and test ids survive the move", () => {
    expect(rail).toMatch(/data-testid="recovery-nudge"/);
    for (const keep of ['data-walk-anchor="cap"', 'data-walk-anchor="production"', 'data-testid="your-tools"', 'data-testid="my-production"', "data-testid={`setup-${s.kind}`}"]) expect(rail, keep).toContain(keep);
    expect(readFileSync("src/features/story/HomeCards.tsx", "utf8")).toContain('data-walk-anchor="start-flags"');
  });
  it("a day-one brokerage gets its setup at the top of the page, everyone else in the rail", () => {
    expect(rail).toMatch(/if \(\(place === "main"\) !== dayOne\) return null;/);
    expect(home.indexOf('<GetStarted place="main"')).toBeLessThan(home.indexOf("<NeedsYou />"));
  });
});

describe("Banner photographs", () => {
  it("every seeded banner has a photograph, loaded by link, with the drawn image kept underneath as the fallback", () => {
    const promos = buildSeed().promos;
    for (const p of promos) {
      expect(BANNER_PHOTO[p.id], p.id).toMatch(/^https:\/\/images\.pexels\.com\/photos\/\d+\//);
      expect(p.image, p.id).toMatch(/^\/banners\//);
    }
    expect(readFileSync("src/features/home/SponsoredSlot.tsx", "utf8")).toMatch(/\[BANNER_PHOTO\[id\], image\]/);
  });
});

describe("Polished view", () => {
  it("hides the chips that label the prototype for the team, and leaves working labels alone", () => {
    for (const t of ["Hypothesis", "Simulated", "Simulated MLS feed · 48 h rule", "Stand-in data", "On by default", "Not built", "Pricing not set"]) expect(TEAM_CHIP.test(t), t).toBe(true);
    for (const t of ["Required now", "Notice", "Submit", "3 of 4 done", "Acknowledged", "Next: Payouts", "Paid at the table"]) expect(TEAM_CHIP.test(t), t).toBe(false);
  });
  it("is one switch in the Demo panel, kept outside the store so starting a walk does not undo it, with a Prototype mark while it is on", () => {
    expect(readFileSync("src/components/foundation/DemoPanel.tsx", "utf8")).toMatch(/aria-label="Polished view"/);
    expect(readFileSync("src/lib/polish.ts", "utf8")).not.toMatch(/from "@\/domain\/store"/);
    expect(readFileSync("src/components/foundation/TopBar.tsx", "utf8")).toMatch(/data-polished-only data-testid="prototype-mark"/);
    expect(readFileSync("src/styles.css", "utf8")).toMatch(/\[data-polished\] \[data-proto\] \{ display: none !important; \}/);
  });
  it("Broker OS chips, evidence tags and the Prototype nav section go; the Broker OS nav section reads Brokerage", () => {
    expect(readFileSync("src/components/kit/index.tsx", "utf8")).toMatch(/export function BrokerOSTag\(\) \{\n  if \(usePolished\(\)\) return null;/);
    expect(readFileSync("src/trace/TraceUI.tsx", "utf8")).toMatch(/if \(!trace \|\| !f \|\| polished\) return null;/);
    const nav = readFileSync("src/components/foundation/SideNav.tsx", "utf8");
    expect(nav).toMatch(/e\.label === "Prototype"/);
    expect(nav).toMatch(/label: "Brokerage"/);
  });
});

describe("Aspen", () => {
  it("is a launcher in the bottom right corner of every shell page, not a rail widget or a nav item", () => {
    const shell = readFileSync("src/components/foundation/FoundationShell.tsx", "utf8");
    expect(shell).toMatch(/<AspenLauncher raised=\{walking\}/);
    expect(shell).not.toMatch(/aspen === "pill"/);
    const panel = readFileSync("src/components/foundation/AspenPanel.tsx", "utf8");
    expect(panel).toMatch(/data-testid="aspen-launcher"/);
    expect(panel).toMatch(/fixed right-5/);
    expect(panel).toMatch(/data-proto[^>]*>Aspen's answers are not part of this prototype/);
    expect(readFileSync("src/components/foundation/SideNav.tsx", "utf8")).not.toMatch(/label: "Aspen"/);
    expect(rail).not.toMatch(/Ask Aspen|Aspen summaries/);
  });
});
