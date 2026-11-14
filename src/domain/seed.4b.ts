/**
 * Phase 4b seed additions (fictional Summit Realty data only). Runs after enrichPhase4a.
 *  E  the documents that landed in the last three days carry a simulated AI pre-review, so the New documents
 *     queue opens with AI-cleared paper on top and one or two flagged items; the meter has a month of calls.
 *  F  the "amendment uploaded" deal (phase 3) carries the AI's reading of the amendment, waiting for the agent.
 *  G  the land listing (4a) gets two documents whose extracts disagree with the typed answers (the contract says
 *     cash; financing was never answered), so the reader has something to propose.
 *  H  the waiting-on-payout deal has a signed amendment on file that lowers the price by $2,500; the file was not
 *     updated, so the draft flags the file's price against the document. (Until run 9 the request carried a price of
 *     its own; the payout request now reads the file and carries none.) The admin drafts with one click.
 */
import { extractFor, simulateAmendment, simulatePhaseAnswers, simulatePreReview } from "./ai";
import { allRules } from "./requirements";
import type { AiCall, AppData, DocFile } from "./types";

const at = (now: string, offset: number, hour = 12) => {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() + offset);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

export function enrichPhase4b(d: AppData): AppData {
  const now = d.now;
  // A new data version so browsers that hydrated 4a state fall back to this seed (critic Q2 in 4a).
  d.version = 9; // lab (8) + 4b (8) merged on lab/4c; seed.4c sets 10
  d.settings.aiOnUpload ??= true;
  d.aiCalls ??= [];
  if (d.aiCalls.length) return d;
  // Every seeded document "says" something the reader could find (critic R4): derived from its name.
  for (const doc of d.documents) if (!doc.generated && !doc.extract) {
    const ex = extractFor(doc.name, doc.name.replace(/_/g, " "));
    if (ex) doc.extract = ex;
  }

  // ---- E · pre-review the recent uploads (as if it ran when they landed).
  const cutoff = at(now, -3, 0);
  for (const doc of d.documents) {
    if (doc.generated || doc.review !== "on_file" || doc.uploadedAt < cutoff) continue;
    const tx = d.transactions.find((t) => t.id === doc.txId);
    if (!tx || tx.status !== "active") continue;
    doc.aiPre = simulatePreReview(d, doc, doc.uploadedAt);
    d.aiCalls.push({
      id: `aic-${doc.id}`,
      kind: "prereview",
      at: doc.uploadedAt,
      by: doc.uploadedBy,
      txId: tx.id,
      docId: doc.id,
    });
  }
  // A month of earlier calls so the meter reads like a billing line, not a demo counter.
  const earlier: AiCall[] = Array.from({ length: 37 }, (_, i) => ({
    id: `aic-hist-${i}`,
    kind: i % 9 === 8 ? "amendment" : "prereview",
    at: at(now, -27 + Math.floor(i * 0.7), 9 + (i % 7)),
    by: i % 3 === 0 ? "dana" : "grace",
    txId: d.transactions[i % d.transactions.length]?.id ?? "tx-001",
  }));
  d.aiCalls.unshift(...earlier);
  d.aiReviewsUsed = d.aiCalls.length;

  // ---- F · the amendment the AI read.
  const amend = d.transactions.find(
    (t) => t.scenario === "Amendment uploaded, closing date not confirmed",
  );
  const amendDoc =
    amend?.closingCheck && d.documents.find((x) => x.id === amend.closingCheck!.docId);
  if (amend && amendDoc) {
    amend.aiAmendment = simulateAmendment(amend, amendDoc, amendDoc.uploadedAt);
    d.aiCalls.push({
      id: `aic-${amendDoc.id}-amend`,
      kind: "amendment",
      at: amendDoc.uploadedAt,
      by: amendDoc.uploadedBy,
      txId: amend.id,
      docId: amendDoc.id,
    });
  }

  // ---- H · a signed amendment changed the price and the file was not updated (what the price flag compares).
  const waiting = d.transactions.find((t) => t.scenario === "Approved, waiting on payout");
  if (waiting?.funding && !waiting.aiAmendment) {
    const price = waiting.price - 2500;
    const docId = `doc-4b-${waiting.id}-amend`;
    const uploadedAt = at(now, -2, 15);
    if (!d.documents.some((x) => x.id === docId))
      d.documents.push({ id: docId, txId: waiting.id, ruleId: null, name: "Amendment_1_Sales_Price.pdf", uploadedBy: waiting.agentId, uploadedAt, pages: 1, review: "on_file" });
    waiting.aiAmendment = {
      docId,
      at: uploadedAt,
      price,
      page: 1,
      sourceLine: `"The Sales Price is amended to $${price.toLocaleString("en-US")}."`,
      state: "proposed",
    };
    waiting.history.push({ at: uploadedAt, by: waiting.agentId, text: "Uploaded Amendment_1_Sales_Price.pdf" });
  }

  // ---- G · proposed answers on the land listing (4a).
  const land = d.transactions.find((t) => t.id === "tx-4a1");
  if (land) {
    // The land listing (4a) has no paper yet: two uploads from yesterday give the reader something to read.
    if (!d.documents.some((x) => x.txId === land.id))
      for (const [i, name] of ["Unimproved_Property_Contract.pdf", "MLS_Listing_Sheet.pdf"].entries()) {
        const rule = i === 0 ? allRules(d).find((r) => /unimproved property contract/i.test(r.title)) : undefined;
        const doc = {
          id: `doc-4b-land-${i}`,
          txId: land.id,
          ruleId: rule?.id ?? null,
          name,
          uploadedBy: land.agentId,
          uploadedAt: at(now, -1, 14 + i),
          pages: 3,
          review: "on_file" as const,
        } as DocFile;
        // What the reader will find: the contract says cash, the listing says land (the agent typed neither).
        const extract = extractFor(name, i === 0 ? "Unimproved property contract, cash" : "MLS listing sheet, lots and land");
        if (extract) doc.extract = extract;
        d.documents.push({ ...doc, aiPre: simulatePreReview(d, doc, doc.uploadedAt) });
        d.aiCalls.push({ id: `aic-${doc.id}`, kind: "prereview", at: doc.uploadedAt, by: doc.uploadedBy, txId: land.id, docId: doc.id });
      }
    land.aiAnswers = simulatePhaseAnswers(d, land).filter(
      (p) => Boolean(land.conditions[p.key]) !== p.value,
    );
    if (land.aiAnswers.length)
      d.aiCalls.push({
        id: "aic-tx-4a1-answers",
        kind: "phase_answers",
        at: at(now, -1, 16),
        by: land.agentId,
        txId: land.id,
      });
  }
  d.aiReviewsUsed = d.aiCalls.length;
  return d;
}
