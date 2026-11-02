/**
 * Phase 3 demo data, layered on the phase 2 seed. Fictional, deterministic. Each block names the
 * evidence it stands in for (see src/trace/features.ts and the intelligence layer's poc-v3 plan).
 */
import type { AppData, ChecklistItem, DocComment, Post, RejectReason } from "./types";

const DAY = 86_400_000;
const at = (now: string, offset: number, hour = 12) => {
  const d = new Date(new Date(now).getTime() + offset * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString().slice(0, 19);
};

/** Summit's own checklist: things to do, not documents (Melissa WS @24:09–29:17). */
export const BROKER_CHECKLIST: ChecklistItem[] = [
  {
    id: "ck-photos",
    title: "Book listing photos with Summit's photographer",
    phase: "start",
    txType: "sale",
    side: "seller",
    required: true,
  },
  {
    id: "ck-rider",
    title: "Order the Summit sign rider",
    phase: "start",
    txType: "sale",
    side: "seller",
    required: false,
  },
  {
    id: "ck-market3",
    title: "Market the listing in three places (MLS, Summit site, social)",
    phase: "start",
    txType: "sale",
    side: "seller",
    required: true,
  },
  {
    id: "ck-tc24",
    title: "Tell Dana (TC) within 24 h of an executed contract",
    phase: "contract",
    txType: "any",
    side: "any",
    required: true,
  },
  {
    id: "ck-survey",
    title: "Ask the office scheduler to order the survey",
    phase: "contract",
    txType: "sale",
    side: "buyer",
    required: false,
    dueBeforeClosing: 10,
  },
  {
    id: "ck-inspect",
    title: "Book the inspection through the office scheduler",
    phase: "contract",
    txType: "sale",
    side: "buyer",
    required: false,
  },
  {
    id: "ck-walk",
    title: "Confirm the final walkthrough with the buyer",
    phase: "pre_closing",
    txType: "sale",
    side: "buyer",
    required: true,
    dueBeforeClosing: 2,
  },
  {
    id: "ck-gift",
    title: "Send the closing gift order",
    phase: "pre_closing",
    txType: "any",
    side: "any",
    required: false,
    dueBeforeClosing: 3,
  },
  {
    id: "ck-review",
    title: "Ask the client for a review",
    phase: "post_closing",
    txType: "any",
    side: "any",
    required: true,
  },
  {
    id: "ck-coop",
    title: "Report how the other side operated (co-op feedback)",
    phase: "post_closing",
    txType: "sale",
    side: "any",
    required: false,
  },
];

const REASON_TEXT: Record<RejectReason, string> = {
  missing_signature: "Seller signature missing on the last page.",
  missing_initials: "Initials missing at the bottom of page 2.",
  wrong_form: "This is the old revision; use the current TREC form.",
  incomplete: "Blank fields on page 1.",
  wrong_property: "Address doesn't match the file.",
  illegible: "Scan is unreadable; please upload a clear copy.",
  other: "See note.",
};

export function enrichPhase3(d: AppData): AppData {
  const now = d.now;
  d.version = 6;
  d.settings.cdaAgentCopy = "watermarked";
  d.settings.community = false;
  d.brokerChecklist = BROKER_CHECKLIST;

  // ---- Review threads: every past decision gets a thread entry (who, when, why) ----
  for (const doc of d.documents) {
    if (doc.review === "on_file" || !doc.reviewedBy || doc.thread) continue;
    const t: DocComment[] = [];
    if (doc.review === "approved")
      t.push({ id: `${doc.id}-c1`, at: at(now, -2, 10), by: doc.reviewedBy, kind: "approved" });
    else {
      const reason: RejectReason = doc.reviewNote?.toLowerCase().includes("initial")
        ? "missing_initials"
        : doc.reviewNote?.toLowerCase().includes("sign")
          ? "missing_signature"
          : "incomplete";
      t.push({
        id: `${doc.id}-c1`,
        at: at(now, -1, 10),
        by: doc.reviewedBy,
        kind: "rejected",
        reason,
        text: doc.reviewNote ?? REASON_TEXT[reason],
      });
    }
    doc.thread = t;
  }
  // The corrections scenario shows the back-and-forth a second reviewer needs to see.
  const ret = d.transactions.find((t) => t.scenario === "Returned to agent for corrections");
  const retDoc = ret && d.documents.find((x) => x.txId === ret.id && x.review === "denied");
  if (ret && retDoc?.thread) {
    retDoc.thread.push({
      id: `${retDoc.id}-c2`,
      at: at(now, -1, 15),
      by: ret.agentId,
      kind: "comment",
      text: "Sent back to the seller for initials. New copy tomorrow morning.",
    });
    retDoc.thread.push({
      id: `${retDoc.id}-c3`,
      at: at(now, 0, 8),
      by: "tomas",
      kind: "comment",
      text: "Picking this up from Priya. I'll review the new copy as soon as it lands.",
    });
  }

  // ---- Pre-review along the way: fresh uploads on deals that aren't submitted yet ----
  let n = 0;
  for (const tx of d.transactions) {
    if (n >= 9 || tx.lane === "pending_review" || tx.status !== "active" || tx.phase === "start")
      continue;
    const docs = d.documents.filter((x) => x.txId === tx.id && x.review === "on_file");
    for (const doc of docs.slice(0, 2)) {
      doc.uploadedAt = at(now, n % 3 === 0 ? 0 : -1, 8 + (n % 8));
      n++;
    }
  }

  // ---- Amendment uploaded, closing date not confirmed (M1) ----
  const amend = d.transactions.find(
    (t) => !t.scenario && t.lane === "pending_review" && t.type === "sale" && t.closingDate,
  );
  if (amend) {
    const docId = `doc-amend-${amend.id}`;
    d.documents.push({
      id: docId,
      txId: amend.id,
      ruleId: null,
      name: "Amendment_to_Contract.pdf",
      uploadedBy: amend.agentId,
      uploadedAt: at(now, 0, 7),
      pages: 2,
      review: "on_file",
    });
    amend.closingCheck = { docId, at: at(now, 0, 7) };
    amend.fundingType = "table";
    amend.scenario = "Amendment uploaded, closing date not confirmed";
    amend.history.push({
      at: at(now, 0, 7),
      by: amend.agentId,
      text: "Uploaded Amendment_to_Contract.pdf",
    });
  }

  // ---- Dual agency / in-house deal (M8): our listing, our buyer, two files ----
  const listing = d.transactions.find(
    (t) =>
      !t.scenario &&
      t.type === "sale" &&
      t.side === "seller" &&
      t.phase === "pre_closing" &&
      t.officeId === "aus" &&
      t.status === "active",
  );
  const buyer = d.transactions.find(
    (t) =>
      !t.scenario &&
      t.type === "sale" &&
      t.side === "buyer" &&
      t.phase === "pre_closing" &&
      t.officeId === "aus" &&
      t.status === "active" &&
      t.agentId !== listing?.agentId,
  );
  if (listing && buyer) {
    buyer.address = listing.address;
    buyer.city = listing.city;
    buyer.price = listing.price;
    if (listing.closingDate) buyer.closingDate = listing.closingDate;
    listing.scenario = "In-house deal: our listing, our buyer (listing side)";
    buyer.scenario = "In-house deal: our listing, our buyer (buyer side)";
    // Not linked yet: the reviewer links them during review.
  }

  // ---- Broker checklist progress on scenario deals ----
  for (const tx of d.transactions) {
    const done: Record<string, { by: string; at: string }> = {};
    for (const item of BROKER_CHECKLIST) {
      const phases = ["start", "contract", "pre_closing", "post_closing"];
      if (phases.indexOf(item.phase) >= phases.indexOf(tx.phase)) continue;
      if (item.txType !== "any" && item.txType !== tx.type) continue;
      if (item.side !== "any" && item.side !== tx.side) continue;
      done[item.id] = { by: tx.agentId, at: at(now, -12, 11) };
    }
    if (tx.scenario === "Missing required document blocks submission") delete done["ck-tc24"];
    tx.checklist = done;
    if (tx.stages.every((s) => s.done)) tx.filedAt = at(now, -1, 16);
  }

  // ---- Roster: sign-ins, licences, training (M12, M13) ----
  d.people.forEach((p, i) => {
    if (p.role !== "agent") return;
    p.lastLogin = at(now, -[0, 1, 0, 2, 45, 0, 3, 38, 1, 0, 61, 2, 0, 33, 1, 4, 0, 2][i % 18]!, 9);
    if (p.id === "agent-6") p.licenseExpires = at(now, 21);
    else if (p.id === "agent-9") p.licenseExpires = at(now, 64);
    else if (p.id === "agent-12") p.licenseExpires = at(now, -3);
    else p.licenseExpires = at(now, 200 + i * 9);
  });
  const jordan = d.people.find((p) => p.id === "jordan");
  if (jordan) {
    jordan.training = [
      {
        id: "tr-1",
        title: "TREC contract changes (Jan 1)",
        hours: 2,
        completedAt: at(now, -9),
        source: "brokerage event",
        verifiedBy: "priya",
      },
      {
        id: "tr-2",
        title: "Fair housing refresher",
        hours: 3,
        completedAt: at(now, -120),
        source: "vendor",
        verifiedBy: "priya",
      },
    ];
    jordan.hrNotes = [
      {
        id: "hr-1",
        at: at(now, -30),
        by: "melissa",
        text: "Top producer Q3. Interested in mentoring new agents.",
        shared: true,
      },
      {
        id: "hr-2",
        at: at(now, -12),
        by: "melissa",
        text: "Asked about the 90/10 cap plan; revisit at the January review.",
        shared: false,
      },
    ];
  }
  const farah = d.people.find((p) => p.id === "farah");
  if (farah)
    farah.training = [
      {
        id: "tr-f1",
        title: "Summit new-agent orientation",
        hours: 4,
        completedAt: at(now, -9),
        source: "onboarding",
        verifiedBy: "grace",
      },
      {
        id: "tr-f2",
        title: "Manufactured housing listing course",
        hours: 3,
        completedAt: at(now, -8),
        source: "onboarding",
        verifiedBy: "grace",
      },
    ];

  // ---- MLS feed (mock): one listing has had no file for 4 days (M12 listing-issue report) ----
  d.mlsListings = [
    ...d.transactions
      .filter((t) => t.side === "seller" && t.status === "active")
      .slice(0, 6)
      .map((t, i) => ({
        mlsId: `ML${8120400 + i}`,
        address: t.address,
        agentId: t.agentId,
        listedAt: t.listDate,
      })),
    {
      mlsId: "ML8120477",
      address: "418 Bluebonnet Ln",
      agentId: "agent-3",
      listedAt: at(now, -4, 9),
    },
    {
      mlsId: "ML8120481",
      address: "77 Cypress Bend",
      agentId: "agent-8",
      listedAt: at(now, -2, 9),
    },
  ];

  // ---- Community module (D10): structured channels, office-scoped ----
  const posts: Post[] = [
    {
      id: "po-1",
      channel: "haves_wants",
      officeId: "aus",
      by: "agent-4",
      at: at(now, 0, 8),
      text: "Have: two spare lockboxes and a sign post. Free to a good home in Austin Central.",
    },
    {
      id: "po-2",
      channel: "open_houses",
      officeId: "aus",
      by: "jordan",
      at: at(now, -1, 16),
      text: "Open house Sat 1–4 at 2210 Barton Hills Dr. Looking for a co-host.",
    },
    {
      id: "po-3",
      channel: "haves_wants",
      officeId: "hou",
      by: "agent-2",
      at: at(now, -1, 10),
      text: "Want: buyer for a single-story, ADA-friendly home under $400k in Katy.",
    },
    {
      id: "po-4",
      channel: "office_news",
      officeId: "all",
      by: "melissa",
      at: at(now, -2, 9),
      text: "Q3 awards are in. Congratulations to Jordan, Skye and Hannah.",
    },
    {
      id: "po-5",
      channel: "open_houses",
      officeId: "sat",
      by: "farah",
      at: at(now, 0, 9),
      text: "First open house Sunday at 905 Pecan St. Come say hi!",
    },
    {
      id: "po-6",
      channel: "office_news",
      officeId: "aus",
      by: "marcus",
      at: at(now, -3, 9),
      text: "Shred day Saturday: we have booth space for five agents at the fall festival.",
    },
  ];
  d.posts = posts;

  // ---- Applicants answer a short pre-qualification first (M10) ----
  const ap1 = d.applicants.find((a) => a.id === "ap-1");
  if (ap1)
    ap1.prequal = {
      yearsLicensed: 6,
      lastYearDeals: 14,
      coming_from: "Lone Star Realty",
      expects: "80/20, team support",
    };
  const ap2 = d.applicants.find((a) => a.id === "ap-2");
  if (ap2)
    ap2.prequal = {
      yearsLicensed: 0,
      lastYearDeals: 0,
      coming_from: "New licensee",
      expects: "Mentorship, training",
    };

  const off = d.offboardings.find((o) => o.id === "off-1");
  if (off) off.destination = "Lone Star Realty";
  return d;
}
