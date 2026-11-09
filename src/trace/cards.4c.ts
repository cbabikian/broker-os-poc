/**
 * Question cards for Intelligence Lab run `4c` (track v4-ai, scope run on 4b: AI that reads the file), written on
 * 2026-11-09 BEFORE any evidence was opened for citation in this run (build rule 1). Session lab-4c.
 *
 * 4c deepens the four 4b AI flows (E pre-review, F amendment reader, G phase answers, H CDA draft) and adds I:
 * every flow placed where its work happens plus scripted scenarios. Dan rated 4b 2 / 5 ("the AI Review was very
 * basic"; "couldn't figure out how to surface the other AI related features"). The dials are 4b's: freedom balanced,
 * critic standard, evidence standard. Nothing here is a hypothesis feature; each card is a deepening of a 4b card
 * and inherits that card's grounding question.
 *
 * The AI in 4c is a real model run once at build time, frozen into fixtures and replayed; findings carry page,
 * region and quoted text or they are not shown (brief rule 9). The capability check (read before these cards, logged
 * under lab-4c) found form-recognition-service@3c09c9c already emits tiered issues with page, bounding box, title /
 * detail / suggested fix and a cross-document packet check; the fixture shape follows its IssueDto.
 */
import type { CardEntry } from "./cards";
import { SEG } from "./cards";

export interface CardEntry4c extends CardEntry {
  newIn4c: true;
  /** The 4b (or earlier) feature this deepens. */
  deepens: string[];
  /** What 4b built, so the trace can show the delta. */
  was4b: string;
}

export const CARDS_4C: Record<string, CardEntry4c> = {
  "ai-review-depth": {
    card: {
      userJob:
        "Compliance / conveyance reviewer doing the first look at a contract package: is every page executed, do the documents agree with each other and with the deal, does the file hold what this deal needs",
      product: "Broker OS review, AI pre-review (volume-priced inside Broker OS, D6 revised)",
      segment: SEG,
      decision:
        "Replace 4b's title-derived presence check with a first-look report per file from a real model's reading of the pages: (1) presence, (2) execution of every signature and initial block including initialed strike-outs, (3) consistency of address, parties, price, closing date and deposit across the documents, (4) what this deal requires given its phase answers and standing waivers, (5) date logic worth a look; every finding shows page, region and the text it read, a confidence, and what it compared with; the reviewer accepts, overrides or dismisses each; nothing is approved or rejected by the AI",
      claimType: "workflow",
      wouldChangeMind:
        "Reviewers want only the presence check (the rest is noise), or a content-level review is distrusted even with sources shown, or the Form Recognition service already does this inside Transact so Broker OS should surface its output rather than build a report",
    },
    inspired: ["BC", "GONG", "DAN"],
    claim: { PENDO: "prevalence", BC: "workflow", VRS: "workflow", DAN: "workflow", WSCODE: "capability" },
    newIn4a: false,
    newIn4c: true,
    deepens: ["ai-prereview", "pre-review", "reviewer-roles"],
    was4b:
      "Presence-level findings derived from the document title and seeded fields (domain/ai.ts), no reading; suggested decision per document; AI-cleared first in the queue; metered.",
  },
  "ai-amendment-depth": {
    card: {
      userJob:
        "Agent uploading an amendment, and the admin / controller who must act on every term it changes (price, closing, deadlines, financing, possession, parties) and notify lawyers or title of the critical dates",
      product: "Broker OS transaction (locked critical fields, change requests, review due date, CDA)",
      segment: SEG,
      decision:
        "Read the whole amendment: every changed term from → to with page, region and quote; compare with the deal record and earlier amendments (flag a contradiction in the chain); check the amendment's own execution; list what the change moves downstream (checklist items via phase answers, the review-due date, the CDA, dates needing a notice) before anyone confirms; confirmation stays on the existing change-request path and dashboards update only after it",
      claimType: "workflow",
      wouldChangeMind:
        "Amendments change one or two terms so a full reading adds nothing over 4b's closing date and price, or admins want to retype terms rather than confirm a reading, or the downstream list is wrong often enough to be ignored",
    },
    inspired: ["GONG", "PUC", "MELWS"],
    claim: { FEEDBACK: "prevalence", GONG: "workflow", WSCODE: "capability" },
    newIn4a: false,
    newIn4c: true,
    deepens: ["ai-amendment", "closing-check"],
    was4b: "Proposed the new closing date (and price if changed) from the amendment's seeded extract, with one source line; confirm or dismiss.",
  },
  "ai-phase-depth": {
    card: {
      userJob:
        "Agent answering the deal's phase questions (financing, land, in-house, HOA, ...) that decide which checklist items apply, and the reviewer who needs to know why an item is on the list",
      product: "Broker OS checklists (4a rule modifiers, standing waivers)",
      segment: SEG,
      decision:
        "Answer every phase question from the package with its source (quote, page, confidence) or leave it unanswered; show conflicts between documents instead of resolving them; show the consequence of each answer (rule modifiers, items added or removed, standing waivers that apply); re-propose when a new document changes an answer, keeping the confirmed answer until the agent confirms the new one; an unconfirmed proposal becomes the agent's next action",
      claimType: "workflow",
      wouldChangeMind:
        "Agents already answer correctly and quickly so sourcing adds friction, or brokerages want staff to answer, or conflicts are so rare that showing them is clutter",
    },
    inspired: ["VRS", "GONG", "RULES"],
    claim: { RULES: "prevalence", WSCODE: "capability" },
    newIn4a: false,
    newIn4c: true,
    deepens: ["ai-phase-answers", "checklist-rules", "broker-checklist", "next-action"],
    was4b: "Proposed answers from the seeded document extract labelled 'proposed from <document>'; confirm per question; never defaulted.",
  },
  "ai-cda-depth": {
    card: {
      userJob:
        "Admin / bookkeeper turning a funding request into a CDA who must be able to defend every number on it to the agent, the broker and title",
      product: "Broker OS funding (CDA; cap module optional, proposed D11); money stays Back Office's",
      segment: SEG,
      decision:
        "Draft the CDA from what the documents say (price and closing from the contract and latest confirmed amendment, commission terms from the listing / buyer agreement, referral party and % from a referral agreement, title / escrow from the contract) as well as the funding request; put a source and the arithmetic on every line; reconcile CDA vs contract vs latest amendment vs funding request vs plan and cap, each flag with severity and a suggested fix; explain the cap in words; approval stays admin-only through postCDA",
      claimType: "workflow",
      wouldChangeMind:
        "Admins trust Back Office's figures and don't want a second source of truth on the CDA, or the documents rarely hold the commission terms so the reading is empty, or disputes are about plans not arithmetic",
    },
    inspired: ["GONG", "VRS", "SUPPORT2"],
    claim: { SUPPORT2: "prevalence", WSCODE: "capability" },
    newIn4a: false,
    newIn4c: true,
    deepens: ["ai-cda-draft", "cda-generation", "cap-tracking"],
    was4b: "Drafted from the funding request's typed figures with five anomaly flags; approve through postCDA.",
  },
  "ai-discoverability": {
    card: {
      userJob:
        "Anyone demoing or using Broker OS who needs to find what the AI concluded about a file, an amendment, a question or a CDA without being told where to look",
      product: "Broker OS shell (Home, deal page, review queue, funding), Scenarios",
      segment: SEG,
      decision:
        "Place each AI flow where its job happens (review queue and file; amendment banner on the deal; beside the phase questions and in the next-action card; funding step and Due-by-closing queue), never behind a demo switch; a per-role AI summary on Home that deep-links; the licence-off state still shows the entry point; a Scenarios menu with scripted, resettable demos per flow; measured by a fresh-eyes check (flows found, clicks from Home)",
      claimType: "workflow",
      wouldChangeMind:
        "Users prefer one AI place (a panel or inbox) over AI in each flow, or a Home summary is ignored, or scripted scenarios make the demo look staged",
    },
    inspired: ["DAN"],
    claim: { DAN: "workflow" },
    newIn4a: false,
    newIn4c: true,
    designChoiceExpected: true,
    deepens: ["ai-prereview", "ai-amendment", "ai-phase-answers", "ai-cda-draft"],
    was4b: "F, G and H sat behind a demo switch and the licence with no path to them; Dan could not find them (4b rating, 2026-11-09).",
  },
};

export const FEATURE_IDS_4C = Object.keys(CARDS_4C);
