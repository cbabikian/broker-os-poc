import { postingSnapshot } from "./ledger";
import {
  allRules,
  applicableRules,
  canSubmit,
  checklistFor,
  computeRequirements,
  gateBlocks,
  licenseExpired,
  PHASES,
} from "./requirements";
import { getState, update } from "./store";
import { syncLwaSession } from "./actions.lwa";
export * from "./actions.access";
import { aiOn as aiShownFor } from "./aiVisibility";
export * from "./actions.lwa";
export * from "./actions.story";
export * from "./actions.ledger";
import type {
  ClientContext,
  Notice,
  OnbItemState,
  Phase,
  Recruit,
  ReviewRight,
  RuleItem,
  StageId,
  Task,
} from "./types";
import {
  buildOffboardPlan,
  buildSetupPlan,
  canActivate,
  selfCompleting,
  templateById,
  templateFor,
} from "./onboarding";
import type { State } from "./store";
import { brokerOSOn, can, canIn, gatesApply, holdersOf, strictFor, isOwnLive, worksDealAs, type Action } from "./permissions";
import { itemsToCreate, mapRows, parseImport, resolveMapping, type ImportSource } from "./importer";
import { splitForDeal } from "./cap";
import { assignedReviewer, dueRow, pickReviewer, reviewersFor } from "./lab";
import type { AppData, Person, Transaction } from "./types";
import { standingWaiverFor, derivedExemption, dealConditions } from "./requirements";
import type { ConditionKey, ReviewPoint } from "./types";
import {
  extractFor,
  simulateAmendment,
  simulateCdaDraft,
  simulatePhaseAnswers,
  simulatePreReview,
} from "./ai";
import type { AiKind } from "./types";
import type {
  Channel,
  ChecklistItem,
  Contribution,
  DocFile,
  LockedField,
  OnbTemplateItem,
  Promo,
  RejectReason,
} from "./types";

const now = () => getState().data.now;
const actorId = () => getState().session.actorId;
/** Rules live in the domain, not only the UI (critic C6/C15): every guarded write checks can(). */
/** Offboarded people can't act (critic P15). */
const actorOf = (s: State) => s.data.people.find((p) => p.id === s.session.actorId && !p.inactive);
const allowed = (s: State, action: Action, officeId?: string) => {
  const a = actorOf(s);
  return Boolean(a && (officeId ? canIn(a, action, officeId) : can(a, action)));
};
/** Phase 3 critic N3/N7: filed and released files take no further writes. */
const writable = (tx: { filedAt?: string; status: string }) =>
  !tx.filedAt && tx.status !== "released";
/** The deal's own agent, or a TC/broker covering its office (critic N12). */
const worksDeal = (s: State, tx: { agentId: string; officeId: string }) => {
  const a = actorOf(s);
  return Boolean(a && worksDealAs(a, tx));
};
let seq = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

// ---------- session ----------
export const setActor = (id: string) =>
  update((s) => {
    s.session.actorId = id;
    syncLwaSession(s); // phase 5: the signed-in account always matches the persona in view
  });
export const setClient = (c: ClientContext) => update((s) => void (s.session.client = c));
export const setTraceMode = (on: boolean) => update((s) => void (s.session.trace = on));
/** Demo: hide or show every AI surface for this viewer. */
export const setAiHiddenForDemo = (hidden: boolean) => update((s) => void (s.session.aiHidden = hidden));
export const setLicense = (key: "brokerOS" | "aiReview", on: boolean) =>
  update((s) => void (s.data.licenses[key] = on));
export const setSubmitMode = (mode: "block" | "warn") =>
  update((s) => void (s.data.settings.submitMode = mode));
// Re-check N2: the demo switch keeps the payout target in step (Back Office on = payouts recorded there).
export const setBackOffice = (on: boolean) => update((s) => { s.data.settings.backOffice = on; if (s.data.settings.payoutTarget) s.data.settings.payoutTarget = on ? "backoffice" : "quickbooks"; });
export const setReviewTiers = (n: 1 | 2) =>
  update((s) => {
    s.data.settings.reviewTiers = n;
    s.data.transactions.forEach((t) => {
      if (t.lane !== "pending_review") return;
      if (n === 1) delete t.reviewStep;
      else t.reviewStep ??= "preliminary";
    });
  });

// ---------- transaction file ----------
export function uploadDoc(txId: string, ruleId: string | null, title: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || tx.filedAt || tx.status === "released") return;
    const name = `${title
      .replace(/\(.*?\)/g, "")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")}.pdf`;
    // Critic K8 (phase 2) said AI must not run on every upload; 4b reopens that by design (brief E): the
    // pre-review runs as the document lands, under the licence and the "AI on upload" setting, and is metered.
    const extract = extractFor(name, title);
    s.data.documents.push({
      id: uid("doc"),
      txId,
      ruleId,
      name,
      uploadedBy: s.session.actorId,
      uploadedAt: now(),
      pages: 4,
      review: "on_file",
      ...(extract ? { extract } : {}),
    });
    // Re-uploading a denied item closes the correction task (4a C: and records the resolution time).
    s.data.tasks.forEach((t) => {
      if (t.txId === txId && t.ruleId === ruleId && t.source === "review" && !t.done) {
        t.done = true;
        t.resolvedAt = now();
      }
    });
    tx.history.push({ at: now(), by: s.session.actorId, text: `Uploaded ${name}` });
    // Phase 3 (M1): any amendment asks whether the closing date moved, until someone answers.
    const rule = ruleId ? allRules(s.data).find((r) => r.id === ruleId) : undefined;
    const isAmendment = /amend/i.test(title) || /amend/i.test(rule?.docType ?? "");
    if (isAmendment) tx.closingCheck = { docId: s.data.documents.at(-1)!.id, at: now() };
    // 4b (E, F): with the licence on and "AI on upload" set, the document is pre-reviewed as it lands and an
    // amendment is read for the new closing date / price. Both are metered; neither changes a decision.
    const doc = s.data.documents.at(-1)!;
    if (aiOn(s)) {
      // One metered call per document: an amendment is read (date / price), everything else is pre-reviewed.
      if (isAmendment) {
        tx.aiAmendment = simulateAmendment(tx, doc, now());
        meter(s, "amendment", tx.id, doc.id);
      } else {
        doc.aiPre = simulatePreReview(s.data, doc, now());
        meter(s, "prereview", tx.id, doc.id);
      }
    }
  });
}

// ---------- 4b: AI inside the flows (simulated, metered; see domain/ai.ts) ----------
/** The AI runs only for a Broker OS brokerage under the aiReview licence (D6: a separately charged function). */
const aiOn = (s: State) =>
  brokerOSOn(s.data, s.session.client) && aiShownFor(s.data) && (s.data.settings.aiOnUpload ?? true);
const aiLicensed = (s: State) => brokerOSOn(s.data, s.session.client) && aiShownFor(s.data);
/** One metered call. The meter is the product (D6 at risk: reps pitch AI review as included; no metering). */
function meter(s: State, kind: AiKind, txId: string, docId?: string) {
  (s.data.aiCalls ??= []).push({
    id: uid("aic"),
    kind,
    at: now(),
    by: s.session.actorId,
    txId,
    ...(docId ? { docId } : {}),
  });
  // The phase 2 counter is derived from the meter so the two never disagree (critic R9).
  s.data.aiReviewsUsed = s.data.aiCalls.length;
}
export const setAiOnUpload = (on: boolean) => update((s) => void (s.data.settings.aiOnUpload = on));
const personName = (s: State, id: string) => s.data.people.find((p) => p.id === id)?.name ?? id;

/** E · a reviewer asks for the pre-review on a document that landed before the licence / setting was on. */
export function aiPreReviewDoc(docId: string) {
  update((s) => {
    const doc = s.data.documents.find((d) => d.id === docId);
    const tx = s.data.transactions.find((t) => t.id === doc?.txId);
    if (!doc || !tx || doc.aiPre || doc.generated || !aiLicensed(s) || !allowed(s, "doc.review", tx.officeId)) return;
    doc.aiPre = simulatePreReview(s.data, doc, now());
    meter(s, "prereview", tx.id, doc.id);
  });
}

/**
 * E · the reviewer accepts the AI's suggested decision. It goes through decideDoc like any other decision
 * (same permission, same thread, same rejection task), and the thread says it was AI-suggested.
 */
export function acceptAiSuggestion(docId: string): boolean {
  let ok = false;
  update((s) => {
    const doc = s.data.documents.find((d) => d.id === docId);
    if (!doc?.aiPre || doc.aiPre.outcome) return;
    const pre = doc.aiPre;
    const note =
      pre.verdict === "clear" ? undefined : `AI pre-review: ${pre.findings.map((f) => f.detail).join(" ")}`;
    ok = decideDoc(s, doc, pre.verdict === "clear", note, pre.reason);
    if (ok) recordAccepted(s, doc);
  });
  return ok;
}
/** The provenance every accepted suggestion carries, on the one-click path and on the bulk path alike (critic R2). */
function recordAccepted(s: State, doc: DocFile) {
  if (!doc.aiPre) return;
  doc.aiPre.outcome = { by: s.session.actorId, at: now(), how: "accepted" };
  const last = doc.thread?.at(-1);
  if (last) last.text = `${last.text ? last.text + " · " : ""}AI-suggested, accepted by ${personName(s, s.session.actorId)}`;
}
/** E · the reviewer decides by hand instead; recorded so the trace can count overrides. */
export function overrideAiSuggestion(docId: string) {
  update((s) => {
    const doc = s.data.documents.find((d) => d.id === docId);
    const tx = s.data.transactions.find((t) => t.id === doc?.txId);
    if (!doc?.aiPre || doc.aiPre.outcome || !tx || !allowed(s, "doc.review", tx.officeId)) return;
    doc.aiPre.outcome = { by: s.session.actorId, at: now(), how: "overridden" };
  });
}

/**
 * F · confirm or dismiss what the AI read from the amendment. Confirming uses the existing closing-date path
 * (locked file → change request for compliance; otherwise a direct change) and the price path (locked →
 * change request; otherwise a validated direct change). The proposal is marked confirmed only when one of
 * those writes actually happened (critic R1): a broker on a locked file, who decides change requests rather
 * than raising them, gets false back and the proposal stays open. Returns false when nothing changed.
 */
export function decideAiAmendment(txId: string, accept: boolean): boolean {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  const a = actorOf(st);
  const p = tx?.aiAmendment;
  if (!tx || !a || !p || p.state !== "proposed" || !writable(tx) || !worksDeal(st, tx)) return false;
  if (!accept) {
    update((s) => {
      const t = s.data.transactions.find((x) => x.id === txId);
      if (t?.aiAmendment) Object.assign(t.aiAmendment, { state: "dismissed", decidedBy: s.session.actorId });
    });
    return true;
  }
  let changed = false;
  if (p.closingDate && tx.closingCheck) {
    confirmClosingDate(txId, p.closingDate, "Amendment (read by AI, confirmed)");
    const after = getState().data.transactions.find((t) => t.id === txId)!;
    changed =
      !after.closingCheck ||
      after.changeRequests.some((c) => c.field === "closingDate" && c.state === "requested" && c.to === p.closingDate);
  }
  if (p.price !== undefined && p.price !== tx.price) {
    const before = getState().data.transactions.find((t) => t.id === txId)!;
    if (before.locked) {
      requestChange(txId, "price", String(p.price), "Amendment (read by AI, confirmed)");
      const after = getState().data.transactions.find((t) => t.id === txId)!;
      changed =
        changed ||
        after.changeRequests.some((c) => c.field === "price" && c.state === "requested" && c.to === String(p.price));
    } else if (!changeError("price", String(p.price), st.data.now)) {
      update((s) => {
        const t = s.data.transactions.find((x) => x.id === txId)!;
        t.history.push({
          at: now(),
          by: s.session.actorId,
          text: `Price changed ${t.price} → ${p.price} (amendment, read by AI, confirmed)`,
        });
        t.price = p.price!;
      });
      changed = true;
    }
  }
  if (!changed) return false;
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId);
    if (t?.aiAmendment) Object.assign(t.aiAmendment, { state: "confirmed", decidedBy: s.session.actorId });
  });
  return true;
}

/**
 * G · propose phase answers from the documents on the file (metered). Only the deal's agent / TC / broker.
 * Open proposals must be decided before another call is spent (critic R9); decided ones are kept.
 */
export function aiProposeAnswers(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || !aiLicensed(s) || tx.locked || !writable(tx) || !worksDeal(s, tx)) return;
    if (tx.aiAnswers?.some((p) => p.state === "proposed")) return;
    const decided = (tx.aiAnswers ?? []).filter((p) => p.state !== "proposed");
    const fresh = simulatePhaseAnswers(s.data, tx).filter(
      (p) => !decided.some((d) => d.key === p.key && d.docId === p.docId) && Boolean(tx.conditions[p.key]) !== p.value,
    );
    tx.aiAnswers = [...decided, ...fresh];
    meter(s, "phase_answers", tx.id);
  });
}
/** G · the agent confirms (applies through setCondition) or dismisses one proposed answer. */
export function decideAiAnswer(txId: string, key: ConditionKey, accept: boolean) {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  const p = tx?.aiAnswers?.find((x) => x.key === key && x.state === "proposed");
  if (!tx || !p || tx.locked || !writable(tx) || !worksDeal(st, tx)) return;
  if (accept) setCondition(txId, key, p.value);
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId);
    const q = t?.aiAnswers?.find((x) => x.key === key);
    if (!q) return;
    // Only mark confirmed when the answer actually took (setCondition refuses locked / unowned files).
    q.state = accept ? (Boolean(t!.conditions[key]) === p.value ? "confirmed" : "proposed") : "dismissed";
  });
}

/** H · draft the CDA with anomaly flags (metered). Funding staff only; the request must exist. */
export function aiDraftCda(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx?.funding || tx.funding.postedAt || !aiLicensed(s) || !allowed(s, "stage.funding", tx.officeId)) return;
    // Run 9 (build critic X4): the own-payout rule covers the steps in front of the approval too.
    if (tx.agentId === s.session.actorId) return;
    tx.aiCdaDraft = simulateCdaDraft(s.data, tx, now());
    meter(s, "cda_draft", tx.id);
  });
}
/** H · approve the draft (posts through postCDA, so every rule there still applies) or discard it. Funding staff only. */
export function decideAiCda(txId: string, approve: boolean) {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  if (!tx?.aiCdaDraft || tx.aiCdaDraft.state !== "draft" || !allowed(st, "stage.funding", tx.officeId)) return;
  if (approve) {
    // A blocking anomaly must be checked and cleared by hand first (the draft is a suggestion, not an approval).
    if (tx.aiCdaDraft.anomalies.some((a) => a.severity === "block" && !a.cleared)) return;
    postCDA(txId);
    const after = getState().data.transactions.find((t) => t.id === txId);
    if (!after?.funding?.postedAt) return;
  }
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId);
    if (!t?.aiCdaDraft) return;
    Object.assign(t.aiCdaDraft, { state: approve ? "approved" : "discarded", decidedBy: s.session.actorId });
    const cleared = t.aiCdaDraft.anomalies.filter((x) => x.cleared);
    if (approve && cleared.length)
      t.history.push({
        at: now(),
        by: s.session.actorId,
        text: `CDA posted from the AI draft; flags checked and cleared: ${cleared
          .map((x) => `${x.title} (${personName(s, x.cleared!.by)})`)
          .join("; ")}`,
      });
  });
}
/** H · the admin clears a blocking anomaly after checking it. The flag stays on the record with who cleared it (critic R8). */
export function clearAiAnomaly(txId: string, anomalyId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = tx?.aiCdaDraft?.anomalies.find((x) => x.id === anomalyId);
    if (!tx?.aiCdaDraft || !a || a.cleared || tx.aiCdaDraft.state !== "draft" || !allowed(s, "stage.funding", tx.officeId))
      return;
    // Run 9 (build critic X4): the paid agent cannot clear a block on their own payout.
    if (tx.agentId === s.session.actorId) return;
    a.cleared = { by: s.session.actorId, at: now() };
    tx.history.push({ at: now(), by: s.session.actorId, text: `CDA draft: "${a.title}" checked and cleared` });
  });
}

export function requestExemption(txId: string, ruleId: string, reason: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || !writable(tx) || !worksDeal(s, tx) || !reason.trim()) return;
    // Phase 7 (build critic X1): only an item the rule marks exemptible can be requested; anything else goes
    // through the reviewer's waiver (waiveRequirement), which needs review.waive / review.mandatory.
    const rule = allRules(s.data).find((r) => r.id === ruleId);
    if (!rule?.exemptible) return;
    tx.exemptions = tx.exemptions.filter((e) => e.ruleId !== ruleId);
    tx.exemptions.push({ ruleId, state: "requested", reason, requestedBy: s.session.actorId });
    tx.history.push({ at: now(), by: s.session.actorId, text: "Exemption requested" });
  });
}

export function decideExemption(txId: string, ruleId: string, grant: boolean) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const ex = tx?.exemptions.find((e) => e.ruleId === ruleId);
    if (!tx || !ex || !writable(tx) || !allowed(s, "exemption.decide", tx.officeId)) return;
    // Phase 7 (build critic X1): a plain exemption on a non-exemptible item is never granted; waivers keep their path.
    if (!ex.waiver && !allRules(s.data).find((r) => r.id === ruleId)?.exemptible) return;
    // 4a (A): a proposed waiver on a mandatory / non-exemptible item is approved by the mandatory right only.
    if (ex.waiver && !ex.waiver.approvedBy) {
      if (!allowed(s, "review.mandatory", tx.officeId)) return;
      if (grant) ex.waiver.approvedBy = s.session.actorId;
    }
    ex.state = grant ? "granted" : "denied";
    ex.decidedBy = s.session.actorId;
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Exemption ${grant ? "granted" : "denied"}`,
    });
  });
}

/**
 * 4a (A): a reviewer waives a required item outright, with the reason and the approver recorded
 * (Gong call 31; VRS: today the closing coordinator stops closings to push an exemption through).
 * Needs review.waive in the deal's office (per-office grants, feature C). Office-mandatory items can
 * only be waived by someone with review.mandatory for that office.
 */
export function waiveRequirement(txId: string, ruleId: string, reason: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || !writable(tx) || !reason.trim()) return;
    // Critic Q7: only a rule that applies to this deal can be waived on it.
    const rule = applicableRules(tx, s.data).find((r) => r.id === ruleId);
    if (!rule || rule.level !== "required") return;
    if (!allowed(s, "review.waive", tx.officeId)) return;
    // Critic Q6/Q7: an exemptible item is waived outright by the reviewer (they are the approver). A
    // non-exemptible or office-mandatory item needs the mandatory right: a reviewer without it proposes the
    // waiver and the broker approves it (decideExemption records the approver).
    const needsBroker = rule.mandatory || !rule.exemptible;
    const canApprove = !needsBroker || allowed(s, "review.mandatory", tx.officeId);
    tx.exemptions = tx.exemptions.filter((e) => e.ruleId !== ruleId);
    tx.exemptions.push({
      ruleId,
      state: canApprove ? "granted" : "requested",
      reason: reason.trim(),
      requestedBy: a.id,
      ...(canApprove ? { decidedBy: a.id } : {}),
      waiver: { by: a.id, ...(canApprove ? { approvedBy: a.id } : {}), at: now() },
    });
    tx.history.push({
      at: now(),
      by: a.id,
      text: canApprove
        ? `Waived ${rule.title}: ${reason.trim()}`
        : `Proposed waiving ${rule.title} (needs the broker): ${reason.trim()}`,
    });
  });
}

// ---------- 4a (B): checklist / template import ----------
/** Parse and map an export (CSV text). Rules managers only; nothing is applied until applyImport. */
export function startImport(
  fileName: string,
  csv: string,
  officeId: string | "all",
  sourceHint?: ImportSource,
): string | undefined {
  let id: string | undefined;
  update((s) => {
    if (!allowed(s, "rules.manage")) return;
    const { source, rows } = parseImport(csv, sourceHint);
    if (!rows.length) return;
    id = uid("imp");
    (s.data.imports ??= []).push({
      id,
      source,
      fileName,
      officeId,
      by: s.session.actorId,
      at: now(),
      rows,
      mappings: mapRows(rows, s.data),
    });
  });
  return id;
}

/** The admin resolves a needs-review row (kind, phase, level, deal kinds). */
export function resolveImportRow(
  importId: string,
  n: number,
  fix: Parameters<typeof resolveMapping>[1],
) {
  update((s) => {
    const imp = s.data.imports?.find((i) => i.id === importId);
    if (!imp || imp.appliedAt || !allowed(s, "rules.manage")) return;
    imp.mappings = imp.mappings.map((m) => (m.n === n ? resolveMapping(m, fix) : m));
  });
}

/** Drop an unmapped or unwanted row from the import (it never becomes an item). */
export function dismissImportRow(importId: string, n: number) {
  update((s) => {
    const imp = s.data.imports?.find((i) => i.id === importId);
    if (!imp || imp.appliedAt || !allowed(s, "rules.manage")) return;
    imp.mappings = imp.mappings.filter((m) => m.n !== n);
    imp.rows = imp.rows.filter((r) => r.n !== n);
  });
}

/** Create the mapped rows as Summit requirements and steps. Rows that match an existing rule add nothing. */
export function applyImport(importId: string) {
  update((s) => {
    const imp = s.data.imports?.find((i) => i.id === importId);
    if (!imp || imp.appliedAt || !allowed(s, "rules.manage")) return;
    const { rules, steps } = itemsToCreate(imp);
    for (const r of rules) s.data.brokerageRules.push({ ...r, id: uid("br") });
    for (const st of steps) s.data.brokerChecklist.push({ ...st, id: uid("ck") });
    imp.appliedAt = now();
    imp.appliedCount = rules.length + steps.length;
  });
}

export function discardImport(importId: string) {
  update((s) => {
    if (!allowed(s, "rules.manage") || !s.data.imports) return;
    s.data.imports = s.data.imports.filter((i) => i.id !== importId);
  });
}

/** Deal answers. Locked with the file; turning off an answer that carries a training gate is flagged. */
export function setCondition(txId: string, key: string, on: boolean) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || tx.locked || !writable(tx) || !worksDeal(s, tx)) return;
    const cond = tx.conditions as Record<string, boolean>;
    const was = Boolean(cond[key]);
    cond[key] = on;
    if (was === on) return;
    // Critic K2a: answering "No" must not quietly clear a training gate.
    const gateKey =
      key === "manufactured"
        ? "list_manufactured"
        : key === "floodZone"
          ? "flood_disclosure"
          : null;
    const recruit = s.data.recruits.find(
      (r) => r.personId === tx.agentId && r.status !== "withdrawn",
    );
    const gateClosed =
      gateKey &&
      recruit?.items.some((i) => {
        const tpl = templateById(i.templateId);
        return tpl?.gate === gateKey && i.state !== "approved" && i.state !== "waived";
      });
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Answer changed: ${key} → ${on ? "Yes" : "No"}`,
    });
    if (on && tx.answerCheck?.key === key) delete tx.answerCheck;
    if (!on && gateClosed) {
      tx.answerCheck = { key, at: now(), by: s.session.actorId };
      const reviewer = reviewerFor(s, tx.officeId);
      s.data.tasks.push({
        id: uid("task"),
        title: `Check answer change on ${tx.address}`,
        detail: `Changed to "No" while ${recruit?.name ?? "the agent"} has an open training gate for it.`,
        source: "review",
        assigneeId: reviewer,
        fromId: s.session.actorId,
        txId: tx.id,
        due: now(),
        done: false,
        createdAt: now(),
      });
    }
  });
}

/** The compliance reviewer for an office (Houston has its own); the brokerage default otherwise. */
const reviewerFor = (s: State, officeId: string) =>
  (
    s.data.people.find((p) => p.role === "reviewer" && p.officeId === officeId) ??
    s.data.people.find((p) => p.role === "reviewer")
  )?.id ?? "priya";

export function setFundingType(txId: string, f: "table" | "standard") {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (tx && writable(tx) && !tx.locked && worksDeal(s, tx)) tx.fundingType = f;
  });
}

/** Amendment prompt: closing date moved. Turns on the Amendment rule and updates the calendar. */
export function changeClosingDate(txId: string, isoDate: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    // Phase 3 critic fix: after submission the closing date is locked; use a change request.
    if (!tx || tx.locked || !writable(tx) || !worksDeal(s, tx)) return;
    if (changeError("closingDate", isoDate, now())) return;
    const old = tx.closingDate;
    delete tx.closingCheck;
    tx.closingDate = isoDate;
    tx.conditions.closingExtended = true;
    const ev = s.data.events.find((e) => e.txId === txId);
    if (ev) ev.start = isoDate;
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Closing date changed${old ? ` from ${new Date(old).toLocaleDateString()}` : ""} to ${new Date(isoDate).toLocaleDateString()} (amendment)`,
    });
  });
}

export function advancePhase(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || !writable(tx) || !worksDeal(s, tx)) return;
    const i = PHASES.indexOf(tx.phase);
    const next = PHASES[Math.min(i + 1, PHASES.length - 1)] as Phase;
    tx.phase = next;
    if (next === "pre_closing" && tx.lane === "none") tx.lane = "submission_required";
    if (next === "post_closing") tx.status = "closed";
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Moved to ${next.replace("_", "-")}`,
    });
  });
}

export function markFellThrough(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || !writable(tx) || !worksDeal(s, tx)) return;
    tx.status = "fell_through";
    tx.conditions.fellThrough = true;
    tx.lane = "submission_required";
    tx.history.push({ at: now(), by: s.session.actorId, text: "Marked as fell through" });
  });
}

export function submitForReview(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a) return;
    if (a.id !== tx.agentId && a.role !== "tc" && a.role !== "broker") return;
    const strict = strictFor(s.data, s.session.client, tx);
    if (!canSubmit(tx, computeRequirements(tx, s.data, strict), s.data, strict).ok) return;
    tx.lane = "pending_review";
    tx.locked = true;
    tx.submittedAt = now();
    if (s.data.settings.reviewTiers === 2) tx.reviewStep = "preliminary";
    tx.history.push({ at: now(), by: s.session.actorId, text: "Submitted for review" });
    // Lab H4 (critic P2 / X7 / X11): under the strict module, standing waivers that apply at submission are
    // snapshotted onto the deal, so a submitted or filed file keeps its exemptions when the waiver is later
    // retired or expires; nothing is derived on a submitted file after this point.
    if (strict) {
      const cond = dealConditions(tx);
      for (const rule of applicableRules(tx, s.data)) {
        if (rule.level !== "required" || tx.exemptions.some((e) => e.ruleId === rule.id)) continue;
        const w = standingWaiverFor(tx, rule, s.data, cond);
        if (w) tx.exemptions.push(derivedExemption(w));
      }
    }
    // Lab H2 (hypothesis): the submission goes to the reviewer with the fewest open files in this office. A
    // resubmission keeps its reviewer while the assignment is still valid (critic X3: the rejection is theirs).
    const kept = assignedReviewer(tx, s.data);
    const reviewer = kept ?? pickReviewer(s.data, tx);
    if (reviewer) {
      tx.reviewerId = reviewer.id;
      if (!kept) tx.history.push({ at: now(), by: s.session.actorId, text: `Assigned to ${reviewer.name} for review (least open files)` });
    } else delete tx.reviewerId;
    // Lab H1: an open nudge to submit is done once the file is in.
    for (const t of s.data.tasks) if (t.nudge && t.txId === tx.id && !t.done) { t.done = true; t.resolvedAt = now(); }
  });
}

// ---------- Lab 4a-exploratory: hypothesis features (never asked for; see src/trace/cards.lab.ts) ----------
/** H1: when an office expects review to be complete. Broker (settings.manage) or that office's manager. */
export function setReviewPoint(officeId: string, point: ReviewPoint) {
  update((s) => {
    const a = actorOf(s);
    if (!a || !(allowed(s, "settings.manage") || (a.role === "office_manager" && a.officeId === officeId))) return;
    (s.data.settings.reviewPoint ??= {})[officeId] = point;
  });
}
/** H1: days before closing by which review must be done (brokerage-wide). */
export const setReviewLeadDays = (days: number) =>
  update((s) => {
    if (allowed(s, "settings.manage") && days >= 0 && days <= 30) s.data.settings.reviewLeadDays = days;
  });

/**
 * H1: nudge the agent whose file is due for review by closing and isn't in. One nudge task per deal, whatever its
 * done state (critic P7); it escalates to the nudging reviewer at the review-due date. Needs review.nudge in the
 * deal's office (critic P5).
 */
export function nudgeAgent(txId: string): boolean {
  let ok = false;
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || !writable(tx) || tx.status !== "active" || !allowed(s, "review.nudge", tx.officeId)) return;
    const row = dueRow(tx, s.data);
    if (row.state !== "unsubmitted" && row.state !== "no_closing_date") return;
    if (s.data.tasks.some((t) => t.nudge && t.txId === tx.id)) return;
    const due = row.due ? `${row.due}T12:00:00.000Z` : addDays(now(), 2);
    s.data.tasks.push({
      id: uid("task"),
      title: `Submit ${tx.address} for review`,
      detail: tx.closingDate
        ? `Closing ${tx.closingDate.slice(0, 10)}; review must be done by ${row.due}.`
        : "No closing date on the file yet: set it so review can be scheduled.",
      source: "review",
      assigneeId: tx.agentId,
      fromId: a.id,
      txId: tx.id,
      due,
      escalateTo: a.id,
      escalateAt: addDays(due, 1),
      done: false,
      createdAt: now(),
      nudge: true,
    });
    tx.history.push({ at: now(), by: a.id, text: "Nudged to submit for review" });
    ok = true;
  });
  return ok;
}

/** H2: who a pending file may be moved to: staff reviewers in the office; the broker only when there are none (X10). */
export function reassignTargets(data: AppData, tx: Transaction): Person[] {
  const all = reviewersFor(data, tx.officeId).filter((p) => p.id !== tx.agentId);
  const staff = all.filter((p) => p.role !== "broker");
  return staff.length ? staff : all;
}

/**
 * H2: move a pending file to another reviewer in the same office. The current assignee may hand off their own
 * file (critic P9); anyone else's needs review.assign in the office (broker, or the office's manager; critic X10).
 */
export function reassignReview(txId: string, personId: string): boolean {
  let ok = false;
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || tx.lane !== "pending_review" || !writable(tx)) return;
    const target = reassignTargets(s.data, tx).find((p) => p.id === personId);
    if (!target) return;
    const current = assignedReviewer(tx, s.data);
    const self = current?.id === a.id;
    if (!self && !allowed(s, "review.assign", tx.officeId)) return;
    tx.reviewerId = target.id;
    tx.history.push({ at: now(), by: a.id, text: `Review reassigned to ${target.name}` });
    ok = true;
  });
  return ok;
}

/**
 * H4: a standing waiver. Only an exemptible item can carry one (critic X6: a non-exemptible item stays per-deal);
 * it needs review.waive, or review.mandatory when the item is office-mandatory; an "all offices" waiver needs the
 * right everywhere (critic P10). Expiry is required.
 */
export function addStandingWaiver(input: { ruleId: string; when: ConditionKey; officeId: string | "all"; reason: string; expiresAt: string }): string | undefined {
  let id: string | undefined;
  update((s) => {
    const a = actorOf(s);
    const rule = allRules(s.data).find((r) => r.id === input.ruleId);
    if (!a || !rule || rule.level !== "required" || !rule.exemptible || !input.reason.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(input.expiresAt)) return;
    if (input.expiresAt < now().slice(0, 10)) return;
    if (rule.officeId && input.officeId !== rule.officeId) return;
    const right: Action = rule.mandatory ? "review.mandatory" : "review.waive";
    const okRight = input.officeId === "all" ? allowed(s, right) : allowed(s, right, input.officeId);
    if (!okRight) return;
    const list = (s.data.settings.standingWaivers ??= []);
    if (list.some((w) => !w.retiredAt && w.ruleId === input.ruleId && w.when === input.when && w.officeId === input.officeId)) return;
    id = uid("sw");
    list.push({ id, ruleId: input.ruleId, when: input.when, officeId: input.officeId, reason: input.reason.trim(), by: a.id, at: now(), expiresAt: input.expiresAt });
  });
  return id;
}
/** H4: retire a standing waiver (same right that could create it). Deals already submitted keep their snapshot. */
export function retireStandingWaiver(id: string) {
  update((s) => {
    const w = s.data.settings.standingWaivers?.find((x) => x.id === id && !x.retiredAt);
    const rule = w && allRules(s.data).find((r) => r.id === w.ruleId);
    if (!w || !rule) return;
    const right: Action = rule.mandatory ? "review.mandatory" : "review.waive";
    if (!(w.officeId === "all" ? allowed(s, right) : allowed(s, right, w.officeId))) return;
    w.retiredAt = now();
  });
}
/**
 * H4 (critic P2 / X9): on one deal, a reviewer with review.mandatory can insist on the item despite the standing
 * waiver, whether it is still derived or already snapshotted on the file. liftStandingOverride undoes it.
 */
export function overrideStandingWaiver(txId: string, ruleId: string, reason: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || !writable(tx) || !reason.trim() || !allowed(s, "review.mandatory", tx.officeId)) return;
    const rule = applicableRules(tx, s.data).find((r) => r.id === ruleId);
    if (!rule) return;
    const snap = tx.exemptions.find((e) => e.ruleId === ruleId && e.standingId && e.state === "granted");
    const w = snap ? (s.data.settings.standingWaivers ?? []).find((x) => x.id === snap.standingId) : standingWaiverFor(tx, rule, s.data);
    if (!w) return;
    tx.exemptions = tx.exemptions.filter((e) => e.ruleId !== ruleId);
    tx.exemptions.push({ ruleId, state: "denied", reason: reason.trim(), requestedBy: a.id, decidedBy: a.id, standingId: w.id });
    tx.history.push({ at: now(), by: a.id, text: `Standing waiver overridden on ${rule.title}: ${reason.trim()}` });
  });
}
export function liftStandingOverride(txId: string, ruleId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    const e = tx?.exemptions.find((x) => x.ruleId === ruleId && x.standingId && x.state === "denied");
    if (!tx || !a || !e || !writable(tx) || !allowed(s, "review.mandatory", tx.officeId)) return;
    tx.exemptions = tx.exemptions.filter((x) => x !== e);
    // A submitted file gets the snapshot back so it doesn't silently lose the record (X7).
    const w = (s.data.settings.standingWaivers ?? []).find((x) => x.id === e.standingId);
    if (w && tx.submittedAt && tx.lane !== "needs_correction") tx.exemptions.push(derivedExemption(w));
    tx.history.push({ at: now(), by: a.id, text: "Standing waiver override lifted" });
  });
}

// ---------- review ----------
/** Can this document be decided now? In review, or pre-review on an unsubmitted active deal. */
function reviewable(tx: { lane: string; status: string; phase: string; filedAt?: string }) {
  return (
    !tx.filedAt &&
    tx.status !== "released" &&
    (tx.lane === "pending_review" ||
      tx.status === "active" ||
      // Critic N2: post-closing documents are reviewed on an approved file before filing.
      (tx.lane === "approved" && tx.phase === "post_closing"))
  );
}

function decideDoc(
  s: State,
  doc: DocFile,
  approve: boolean,
  note?: string,
  reason?: RejectReason,
): boolean {
  const tx = s.data.transactions.find((t) => t.id === doc.txId);
  if (!tx || !allowed(s, "doc.review", tx.officeId) || tx.agentId === s.session.actorId)
    return false;
  // Critic Q14: whoever uploaded a document doesn't approve it (a TC with an approve grant prepares files too).
  if (doc.uploadedBy === s.session.actorId) return false;
  if (doc.review !== "on_file" || !reviewable(tx)) return false;
  // Phase 3 (M4): every rejection carries a reason and a note the next reviewer can read.
  if (!approve && (!reason || !note?.trim())) return false;
  const pre = tx.lane !== "pending_review";
  doc.review = approve ? "approved" : "denied";
  doc.reviewedBy = s.session.actorId;
  if (note) doc.reviewNote = note;
  (doc.thread ??= []).push({
    id: uid("c"),
    at: now(),
    by: s.session.actorId,
    kind: approve ? "approved" : "rejected",
    ...(note ? { text: note } : {}),
    ...(reason && !approve ? { reason } : {}),
    ...(pre ? { pre: true } : {}),
  });
  tx.history.push({
    at: now(),
    by: s.session.actorId,
    text: `${approve ? "Approved" : "Rejected"} ${doc.name}${pre ? " (pre-review)" : ""}`,
  });
  if (!approve) {
    const rule = allRules(s.data).find((r) => r.id === doc.ruleId);
    // 4a (C): every rejection is an owned task with a due date and an escalation path (Dan's pick from brief
    // 4; Pendo: 256 TD offices reject, 98 add notes; Gong call 3: staff who own the paperwork want it).
    const days = s.data.settings.rejectionDueDays ?? 2;
    const due = addDays(now(), days);
    const escalateTo = escalationTarget(s, tx.officeId, tx.agentId);
    s.data.tasks.push({
      id: uid("task"),
      title: `Correct ${rule?.title ?? doc.name}`,
      ...(note ? { detail: note } : {}),
      source: "review",
      assigneeId: tx.agentId,
      fromId: s.session.actorId,
      txId: tx.id,
      ...(doc.ruleId ? { ruleId: doc.ruleId } : {}),
      docId: doc.id,
      due,
      ...(escalateTo ? { escalateTo, escalateAt: addDays(due, 1) } : {}),
      done: false,
      createdAt: now(),
    });
  }
  return true;
}

const addDays = (iso: string, days: number) =>
  new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();

/** 4a (C): who a rejection escalates to: the office's notice-holders (office manager first), never the agent. */
function escalationTarget(s: State, officeId: string, agentId: string): string | undefined {
  // Critic Q17: never the agent and never the reviewer who rejected; the broker is the last resort.
  const holders = holdersOf(s.data.people, "notices", officeId).filter(
    (p) => p.id !== agentId && p.id !== s.session.actorId,
  );
  const om = holders.find((p) => p.role === "office_manager" && p.officeId === officeId);
  const broker = s.data.people.find((p) => p.role === "broker" && !p.inactive);
  return (
    om ??
    holders.find((p) => p.role === "reviewer") ??
    holders.find((p) => p.role === "broker") ??
    broker
  )?.id;
}

/**
 * 4a (C): an open rejection task past its escalation time hands the office manager (or notice-holder) a task
 * of their own. Idempotent; the queue calls it when it renders ("time-to-resolution" view).
 */
export function escalateOverdueRejections() {
  // Critic Q19: no store write when nothing is due.
  const t0 = now();
  const due = getState().data.tasks.some(
    (task) =>
      task.source === "review" &&
      !task.done &&
      task.escalateTo &&
      task.escalateAt &&
      !task.escalatedAt &&
      task.escalateAt <= t0,
  );
  if (!due) return;
  update((s) => {
    const t = now();
    for (const task of s.data.tasks) {
      if (
        task.source !== "review" ||
        task.done ||
        !task.escalateTo ||
        !task.escalateAt ||
        task.escalatedAt
      )
        continue;
      if (task.escalateAt > t) continue;
      task.escalatedAt = t;
      const agent = s.data.people.find((p) => p.id === task.assigneeId);
      s.data.tasks.push({
        id: uid("task"),
        title: `Escalated: ${task.title} (${agent?.name ?? "agent"})`,
        detail: `Rejected on ${task.createdAt.slice(0, 10)}, due ${task.due?.slice(0, 10)}, still open.`,
        source: "review",
        assigneeId: task.escalateTo,
        fromId: task.fromId,
        ...(task.txId ? { txId: task.txId } : {}),
        ...(task.ruleId ? { ruleId: task.ruleId } : {}),
        ...(task.docId ? { docId: task.docId } : {}),
        due: t,
        done: false,
        createdAt: t,
      });
    }
  });
}

// ---------- 4a (C): per-office review rights ----------
/** Grant extra review rights to a person in one office (or everywhere). Managing broker only. */
export function grantReviewRights(
  personId: string,
  officeId: string | "all",
  rights: ReviewRight[],
) {
  update((s) => {
    if (!allowed(s, "settings.manage")) return;
    const person = s.data.people.find((p) => p.id === personId && !p.inactive);
    if (!person) return;
    const list = (s.data.settings.reviewRights ??= []).filter(
      (g) => !(g.personId === personId && g.officeId === officeId),
    );
    if (rights.length) list.push({ personId, officeId, rights, by: s.session.actorId, at: now() });
    s.data.settings.reviewRights = list;
  });
}
/** 4a (D): cap tracking module switch (D11 proposed; off by default). Demo panel. */
export const setCapTracking = (on: boolean) =>
  // Phase 7 (plan critic P8): the brokerage's switch, checked here (it is on by default since D23).
  update((s) => void (allowed(s, "settings.manage") && (s.data.settings.capTracking = on)));
export const setRejectionDueDays = (days: number) =>
  update((s) => {
    if (allowed(s, "settings.manage") && days >= 0) s.data.settings.rejectionDueDays = days;
  });

export function reviewDoc(docId: string, approve: boolean, note?: string, reason?: RejectReason) {
  update((s) => {
    const doc = s.data.documents.find((d) => d.id === docId);
    if (doc) decideDoc(s, doc, approve, note, reason);
  });
}

/** Approve several documents at once (Pendo: zipForms bulk approval used by ~2,400 accounts). */
export function bulkApproveDocs(docIds: string[]): number {
  let n = 0;
  update((s) => {
    for (const id of docIds) {
      const doc = s.data.documents.find((d) => d.id === id);
      if (doc && decideDoc(s, doc, true)) {
        n++;
        // 4b (E, critic R2): a bulk approval of an AI-cleared document is an accepted suggestion and says so.
        if (doc.aiPre?.verdict === "clear" && !doc.aiPre.outcome) recordAccepted(s, doc);
      }
    }
  });
  return n;
}

/** Back-and-forth on a document: the agent (or TC) of the deal, or staff who review in that office. */
export function commentOnDoc(docId: string, text: string) {
  update((s) => {
    const doc = s.data.documents.find((d) => d.id === docId);
    const tx = s.data.transactions.find((t) => t.id === doc?.txId);
    const a = actorOf(s);
    if (!doc || !tx || !a || !text.trim() || tx.filedAt) return;
    const party = isOwnLive(a, tx) || (a.role === "tc" && canIn(a, "tx.viewAll", tx.officeId));
    if (!party && !allowed(s, "doc.review", tx.officeId)) return;
    (doc.thread ??= []).push({
      id: uid("c"),
      at: now(),
      by: a.id,
      kind: "comment",
      text: text.trim(),
    });
  });
}

/** Send back to agent: unlock, lane = needs correction. */
export function returnToAgent(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || tx.lane !== "pending_review" || !allowed(s, "doc.review", tx.officeId)) return;
    tx.lane = "needs_correction";
    delete tx.reviewStep;
    tx.locked = false;
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: "Returned to agent for corrections (summary emailed)",
    });
  });
}

const STAGE_ORDER: StageId[] = ["approval", "confirmation", "funding", "filing"];
export function completeStage(txId: string, stage: StageId) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx) return;
    if (!allowed(s, `stage.${stage}`, tx.officeId)) return;
    // Critic K3/K6: stages go in order, and Funding completes only through postCDA().
    if (nextStage(tx.stages) !== stage || stage === "funding") return;
    if (stage === "approval" && (tx.lane !== "pending_review" || approvalBlockers(tx.id).length))
      return;
    if (stage === "approval" && tx.reviewStep === "preliminary") return;
    if (stage === "approval" && tx.reviewStep === "broker" && !allowed(s, "review.final")) return;
    // Phase 3 (M5): file only after post-closing docs are in and approved; then it's locked for good.
    if (stage === "filing" && (tx.phase !== "post_closing" || approvalBlockers(tx.id).length))
      return;
    if (
      stage === "filing" &&
      checklistFor(tx, s.data).some((c) => c.due && c.item.required && !c.done)
    )
      return;
    const st = tx.stages.find((x) => x.id === stage);
    if (!st) return;
    st.done = true;
    st.by = s.session.actorId;
    st.at = now();
    if (stage === "approval") {
      tx.lane = "approved";
      tx.locked = true;
      delete tx.reviewStep;
      s.data.tasks.forEach((t) => {
        if (t.txId === tx.id && t.title.startsWith("Broker approval")) t.done = true;
      });
    }
    if (stage === "filing") {
      tx.filedAt = now();
      tx.locked = true;
    }
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `${stage[0]!.toUpperCase()}${stage.slice(1)} complete${stage === "filing" ? " · file locked" : ""}`,
    });
  });
}
export const nextStage = (stages: { id: StageId; done: boolean }[]) =>
  STAGE_ORDER.find((id) => !stages.find((x) => x.id === id)?.done);

/** Approval only when every applicable item is approved, exempt, or not yet due. */
export function approvalBlockers(txId: string) {
  const s = getState();
  const tx = s.data.transactions.find((t) => t.id === txId);
  if (!tx) return [];
  return computeRequirements(tx, s.data, true).filter(
    (r) =>
      r.rule.level === "required" &&
      ["on_file", "denied", "required_now", "exemption_requested"].includes(r.status),
  );
}

/** Two-tier review: preliminary reviewer passes the file to the broker for final approval. */
export function sendToBroker(txId: string, note?: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || tx.reviewStep !== "preliminary" || !allowed(s, "doc.review", tx.officeId)) return;
    if (approvalBlockers(tx.id).length) return;
    tx.reviewStep = "broker";
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Preliminary review complete. Sent for broker approval${note ? `: ${note}` : ""}`,
    });
    const broker = s.data.people.find((p) => p.role === "broker");
    if (broker)
      s.data.tasks.push({
        id: uid("task"),
        title: `Broker approval: ${tx.address}`,
        detail: "Preliminary review is done. Final approval needed.",
        source: "review",
        assigneeId: broker.id,
        fromId: s.session.actorId,
        txId: tx.id,
        due: now(),
        done: false,
        createdAt: now(),
      });
  });
}

// ---------- locked fields & change requests ----------
export const LOCKED_FIELD_LABEL: Record<LockedField, string> = {
  price: "Sale price",
  closingDate: "Closing date",
  commissionPct: "Commission %",
};

/** Once submitted, price, closing date and commission are locked; the agent asks, compliance decides. */
/** Returns an error message, or null when the value is acceptable. */
export function changeError(field: LockedField, to: string, nowIso: string): string | null {
  if (field === "price") return Number(to) > 0 ? null : "Price must be more than zero.";
  if (field === "commissionPct")
    return Number(to) > 0 && Number(to) <= 10 ? null : "Commission must be between 0 and 10%.";
  return to && new Date(to) >= new Date(new Date(nowIso).toDateString())
    ? null
    : "Closing date can't be in the past.";
}

export function requestChange(txId: string, field: LockedField, to: string, reason: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || !writable(tx) || !reason.trim() || changeError(field, to, now())) return;
    if (a.id !== tx.agentId && a.role !== "tc") return;
    const from =
      field === "price"
        ? String(tx.price)
        : field === "commissionPct"
          ? String(tx.commissionPct)
          : (tx.closingDate ?? "");
    const crId = uid("cr");
    tx.changeRequests.push({
      id: crId,
      field,
      from,
      to,
      reason,
      by: s.session.actorId,
      at: now(),
      state: "requested",
    });
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Requested a change to ${LOCKED_FIELD_LABEL[field].toLowerCase()}`,
    });
    s.data.tasks.push({
      id: uid("task"),
      title: `Change request: ${LOCKED_FIELD_LABEL[field]} on ${tx.address}`,
      detail: reason,
      source: "review",
      assigneeId: reviewerFor(s, tx.officeId),
      fromId: s.session.actorId,
      txId: tx.id,
      ruleId: crId,
      due: now(),
      done: false,
      createdAt: now(),
    });
  });
}

export function decideChange(txId: string, crId: string, approve: boolean) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const cr = tx?.changeRequests.find((c) => c.id === crId);
    if (
      !tx ||
      !cr ||
      cr.state !== "requested" ||
      !writable(tx) ||
      !allowed(s, "change.decide", tx.officeId)
    )
      return;
    cr.state = approve ? "approved" : "denied";
    cr.decidedBy = s.session.actorId;
    if (approve) {
      if (cr.field === "price") tx.price = Number(cr.to);
      else if (cr.field === "commissionPct") tx.commissionPct = Number(cr.to);
      else {
        tx.closingDate = cr.to;
        const ev = s.data.events.find((e) => e.txId === txId);
        if (ev) ev.start = cr.to;
      }
    }
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `${approve ? "Approved" : "Denied"} change to ${LOCKED_FIELD_LABEL[cr.field].toLowerCase()}`,
    });
    s.data.tasks.forEach((t) => {
      if (t.txId === txId && t.ruleId === crId && !t.done) t.done = true;
    });
    // Critic K10: money changes after approval have to reach the CDA.
    if (approve && cr.field !== "closingDate" && tx.lane === "approved") {
      const funded = tx.stages.find((x) => x.id === "funding")?.done;
      tx.history.push({
        at: now(),
        by: s.session.actorId,
        text: funded
          ? "The payout was already finalized: Back Office must unfinalize and reissue the CDA (manual)"
          : "CDA will be recalculated by Back Office before the payout",
      });
    }
  });
}

// ---------- funding ----------
/**
 * Agent or staff request funding; only approved files qualify (Horizon @36:35).
 * Run 9 (B): the request reads the price, the commission and the agent's plan from the file and the agent record
 * (domain/payoutRequest.ts). It takes only what the file cannot know: money given back at closing and a note. Anything
 * else a caller passes (a price, a percentage, a split, a plan) is not read and never lands on the request.
 */
export function requestFunding(
  txId: string,
  opts: { contributions?: Contribution[]; agentNote?: string } = {},
) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || tx.funding || !allowed(s, "funding.request")) return;
    if (a.role === "agent" ? a.id !== tx.agentId : !canIn(a, "funding.request", tx.officeId))
      return;
    if (!tx.stages.find((x) => x.id === "approval")?.done || !writable(tx)) return;
    // Critic N4: an expired licence holds funding as well as submission.
    if (licenseExpired(s.data, tx.agentId)) return;
    tx.funding = {
      requestedAt: now(),
      by: s.session.actorId,
      recipe: tx.fundingType ?? "standard",
      ...(opts.contributions?.length
        ? { contributions: opts.contributions.filter((c) => c.payee.trim() && c.amount > 0) }
        : {}),
      ...(opts.agentNote?.trim() ? { agentNote: opts.agentNote.trim() } : {}),
    };
    // Phase 3 (M2): the request is a document on the file the agent can see; it is not the CDA.
    s.data.documents.push({
      id: uid("doc"),
      txId,
      ruleId: null,
      name: "Payout_Request.pdf",
      uploadedBy: s.session.actorId,
      uploadedAt: now(),
      pages: 1,
      review: "approved",
      generated: "funding_request",
    });
    tx.history.push({ at: now(), by: s.session.actorId, text: "Payout requested" });
  });
}

/** Post the CDA to the brokerage's books and complete the Funding stage. */
export function postCDA(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx?.funding || !allowed(s, "stage.funding", tx.officeId)) return;
    // Run 9: nobody approves their own payout, whatever roles they hold (same rule as correctPosting).
    if (tx.agentId === s.session.actorId) return;
    if (licenseExpired(s.data, tx.agentId)) return;
    if (nextStage(tx.stages) !== "funding") return;
    tx.funding.postedTo = s.data.settings.backOffice ? "backoffice" : "quickbooks";
    tx.funding.postedAt = now();
    // 4a (D): with the cap module on, the CDA recalculates the remaining cap and cuts the last split to it;
    // the broker and the agent are told when the cap is hit.
    const agent = s.data.people.find((p) => p.id === tx.agentId);
    const split = splitForDeal(s.data, tx, agent);
    if (split && agent) {
      (s.data.capLedger ??= []).push({
        id: uid("cap"),
        agentId: agent.id,
        txId: tx.id,
        at: now(),
        gross: split.gross,
        plannedShare: split.planned,
        brokerageShare: split.taken,
        cutToRemainder: split.cut,
        remainingAfter: split.remainingAfter,
        by: s.session.actorId,
      });
      tx.history.push({
        at: now(),
        by: s.session.actorId,
        text: split.cut
          ? `Cap: brokerage split cut to the remaining ${Math.round(split.taken)} (plan share ${Math.round(split.planned)})`
          : `Cap: brokerage split ${Math.round(split.taken)}; ${Math.round(split.remainingAfter)} left on the cap`,
      });
      if (split.hitsCap) {
        const broker = s.data.people.find((p) => p.role === "broker" && !p.inactive);
        for (const to of [agent.id, broker?.id].filter((x): x is string => Boolean(x)))
          s.data.tasks.push({
            id: uid("task"),
            title:
              to === agent.id
                ? "You've hit your cap: splits move to your post-cap plan"
                : `${agent.name} hit their cap on ${tx.ref}`,
            detail: `Cap ${agent.capPlan!.label}: reached with this CDA (${tx.address}). Next deals pay at the post-cap share.`,
            source: "notice",
            assigneeId: to,
            fromId: s.session.actorId,
            txId: tx.id,
            due: now(),
            done: false,
            createdAt: now(),
          });
      }
    }
    // Run 8 (plan critic P1): freeze the entry as posted, after the cap entry so the split is the one actually taken.
    tx.funding.posting = postingSnapshot(s.data, tx, s.session.actorId, tx.funding.postedAt);
    // Phase 3 (M2): without Back Office, Broker OS generates the CDA and contribution letters
    // (QuickBooks doesn't make a disbursement). With Back Office, Back Office issues the CDA.
    if (!s.data.settings.backOffice) {
      const gen = (name: string, kind: NonNullable<DocFile["generated"]>, wm = false) =>
        s.data.documents.push({
          id: uid("doc"),
          txId,
          ruleId: null,
          name,
          uploadedBy: s.session.actorId,
          uploadedAt: now(),
          pages: 1,
          review: "approved",
          generated: kind,
          ...(wm ? { agentWatermark: true } : {}),
        });
      gen("CDA_Commission_Disbursement.pdf", "cda", s.data.settings.cdaAgentCopy === "watermarked");
      (tx.funding.contributions ?? []).forEach((c, i) =>
        gen(
          `Contribution_Letter_${i + 1}_${c.payee.replace(/[^A-Za-z0-9]+/g, "_")}.pdf`,
          "contribution_letter",
        ),
      );
    }
    const st = tx.stages.find((x) => x.id === "funding");
    if (st) Object.assign(st, { done: true, by: s.session.actorId, at: now() });
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: s.data.settings.backOffice
        ? "Sent to Back Office to finalize; CDA issued (simulated); payout complete"
        : "CDA and contribution letters generated by Broker OS; journal posted to QuickBooks (simulated); payout complete",
    });
  });
}

// ---------- rules admin ----------
export function addBrokerageRule(
  rule: Omit<RuleItem, "id" | "source"> & { source?: "brokerage" | "office" },
) {
  update((s) => {
    if (!allowed(s, "rules.manage")) return;
    const source = rule.officeId ? "office" : (rule.source ?? "brokerage");
    // 4a (C): office-mandatory needs review.mandatory for that office.
    if (rule.mandatory && !allowed(s, "review.mandatory", rule.officeId ?? actorOf(s)!.officeId))
      return;
    s.data.brokerageRules.push({ ...rule, id: uid("br"), source });
  });
}
export function removeBrokerageRule(id: string) {
  update((s) => {
    const a = actorOf(s);
    const r = s.data.brokerageRules.find((x) => x.id === id);
    if (!a || !r) return;
    const own = r.source === "agent" && r.addedBy === a.id;
    if (!own && !allowed(s, "rules.manage")) return;
    if (r.mandatory && !allowed(s, "review.mandatory", r.officeId ?? a.officeId)) return;
    s.data.brokerageRules = s.data.brokerageRules.filter((x) => x.id !== id);
  });
}

// ---------- tasks & notices ----------
export function toggleTask(id: string) {
  // Lab H1 (critic X4): a nudge to submit is cleared by submitting, not by ticking it.
  const t0 = getState().data.tasks.find((t) => t.id === id);
  if (t0?.nudge && !t0.done) {
    const tx0 = getState().data.transactions.find((t) => t.id === t0.txId);
    if (tx0 && dueRow(tx0, getState().data).state !== "done" && tx0.lane !== "pending_review") return;
  }
  update((s) => {
    const t = s.data.tasks.find((x) => x.id === id);
    if (!t) return;
    // 4a (C, critic Q8): a rejection task is resolved by the corrected document, not by ticking the box.
    if (t.source === "review" && t.docId && !t.done) {
      const latest = s.data.documents
        .filter((d) => d.txId === t.txId && d.ruleId === t.ruleId)
        .at(-1);
      if (!latest || latest.review === "denied") return;
    }
    t.done = !t.done;
    if (t.source === "review") {
      if (t.done) t.resolvedAt = now();
      else delete t.resolvedAt;
    }
  });
}
export function createTask(t: Omit<Task, "id" | "createdAt" | "done" | "fromId">) {
  update(
    (s) =>
      void s.data.tasks.push({
        ...t,
        id: uid("task"),
        createdAt: now(),
        done: false,
        fromId: actorId(),
      }),
  );
}
export function sendNotice(n: Omit<Notice, "id" | "sentAt" | "acks" | "fromId">) {
  // Phase 7 (plan critic P8): sending is checked here, not only by hiding the button.
  if (!allowed(getState(), "notices.send")) return;
  update(
    (s) =>
      void s.data.notices.unshift({
        ...n,
        id: uid("n"),
        sentAt: now(),
        acks: {},
        fromId: s.session.actorId,
      }),
  );
}
export function ackNotice(id: string) {
  update((s) => {
    const n = s.data.notices.find((x) => x.id === id);
    if (n) n.acks[s.session.actorId] = now();
  });
}

// ---------- Broker OS: agent onboarding ----------
const recruitOf = (s: State, id: string) => s.data.recruits.find((r) => r.id === id);
const log = (r: Recruit, by: string, text: string) => r.history.push({ at: now(), by, text });

/**
 * Run 9 (C): people who were invited on the People page (role agent, invitation not revoked) and have no onboarding
 * record yet. Onboarding can start from one of them, so nobody enters the same name, email and office twice.
 */
export function invitedWithoutOnboarding(data: AppData) {
  const lwa = data.lwa;
  if (!lwa) return [];
  return lwa.users.filter(
    (u) =>
      u.roleId === "agent" &&
      u.status !== "deactivated" &&
      Boolean(u.email) &&
      u.officeIds.length > 0 &&
      lwa.invitations.some((i) => i.userId === u.id && !i.revokedAt) &&
      !data.recruits.some((r) => r.email.toLowerCase() === u.email!.toLowerCase()),
  );
}

type RecruitDetails = { name: string; email: string; officeId: string };
/**
 * Start a new agent's onboarding. Either with the details typed here, or (run 9 C) from an invitation already sent
 * on the People page: `fromUserId` takes the name, email and office from that invitation, so they are entered once.
 */
export function inviteRecruit(
  given: (RecruitDetails | { fromUserId: string }) & { plan: string; startDate: string },
): string {
  let from: import("./lwa.types").PlatformUser | undefined;
  let details: RecruitDetails;
  if ("fromUserId" in given) {
    from = invitedWithoutOnboarding(getState().data).find((u) => u.id === given.fromUserId);
    if (!from) return "";
    details = { name: `${from.firstName} ${from.lastName}`, email: from.email!, officeId: from.officeIds[0]! };
  } else details = given;
  const input = { ...details, plan: given.plan, startDate: given.startDate };
  const id = uid("r");
  if (!allowed(getState(), "onboarding.provision", input.officeId)) return "";
  if (getState().data.recruits.some((r) => r.email.toLowerCase() === input.email.toLowerCase()))
    return "";
  update((s) => {
    const office = s.data.offices.find((o) => o.id === input.officeId);
    const setup = buildSetupPlan(office?.name ?? input.officeId, s.data.settings.backOffice);
    // Critic K7: the invitation and the signing packet go out first, at invite time.
    setup
      .filter((x) => x.atInvite)
      .forEach((x) => {
        x.state = "done";
        x.at = now();
      });
    s.data.recruits.unshift({
      id,
      name: input.name,
      email: input.email,
      phone: "—",
      officeId: input.officeId,
      license: "Pending",
      previousBrokerage: "Not provided yet",
      plan: input.plan,
      sponsorId: s.session.actorId,
      invitedAt: now(),
      startDate: input.startDate,
      status: "open",
      items: templateFor(input.officeId).map((tpl) => ({
        templateId: tpl.id,
        state: "not_started",
      })),
      setup,
      history: [
        {
          at: now(),
          by: s.session.actorId,
          text: `Invited to Summit Realty Group (${office?.name ?? ""})`,
        },
        ...(from
          ? [
              {
                at: now(),
                by: s.session.actorId,
                text: "Onboarding started from the invitation already sent: name, email and office were not entered again",
              },
            ]
          : []),
      ],
    });
  });
  return id;
}

/** The new agent completes their part of a requirement (upload, sign, acknowledge, course). */
export function completeOnbItem(recruitId: string, templateId: string) {
  update((s) => {
    const r = recruitOf(s, recruitId);
    const item = r?.items.find((i) => i.templateId === templateId);
    const tpl = templateById(templateId);
    if (!r || !item || !tpl) return;
    // Critic P3: the new agent completes their own items; staff may do it for them (no login yet)
    // only with review rights in that office, and tax/pay items only as a manager.
    const a = actorOf(s);
    if (!a) return;
    const self = a.id === r.personId;
    if (!self && !allowed(s, "onboarding.review", r.officeId)) return;
    if (!self && tpl.sensitive && !allowed(s, "onboarding.sensitive", r.officeId)) return;
    if (tpl.owner === "staff") return;
    const auto = self && selfCompleting(tpl.kind);
    item.state = auto ? "approved" : "submitted";
    item.at = now();
    item.by = s.session.actorId;
    delete item.note;
    if (tpl.kind === "document") item.fileName = `${tpl.title.replace(/[^A-Za-z0-9]+/g, "_")}.pdf`;
    const verb =
      tpl.kind === "policy"
        ? "Acknowledged"
        : tpl.kind === "training"
          ? "Completed"
          : tpl.kind === "signature"
            ? "Signed"
            : "Submitted";
    log(r, s.session.actorId, `${verb}: ${tpl.title}`);
    // Close any correction task for this item, then route new work to the sponsor.
    s.data.tasks.forEach((t) => {
      if (t.recruitId === recruitId && t.ruleId === templateId && !t.done) t.done = true;
    });
    if (!auto)
      s.data.tasks.push({
        id: uid("task"),
        title: `Review ${tpl.title} for ${r.name}`,
        detail: "New agent onboarding",
        source: "onboarding",
        assigneeId: r.sponsorId,
        fromId: s.session.actorId,
        recruitId,
        ruleId: templateId,
        due: now(),
        done: false,
        createdAt: now(),
      });
  });
}

/** Staff review or complete a requirement. */
export function reviewOnbItem(
  recruitId: string,
  templateId: string,
  state: Extract<OnbItemState, "approved" | "needs_correction" | "waived">,
  note?: string,
) {
  update((s) => {
    const r = recruitOf(s, recruitId);
    const item = r?.items.find((i) => i.templateId === templateId);
    const tpl = templateById(templateId);
    if (!r || !item || !tpl) return;
    if (!allowed(s, "onboarding.review", r.officeId)) return;
    if (tpl.sensitive && !allowed(s, "onboarding.sensitive", r.officeId)) return;
    item.state = state;
    item.at = now();
    item.by = s.session.actorId;
    if (note?.trim()) item.note = note.trim();
    else delete item.note;
    const verb =
      state === "approved"
        ? tpl.owner === "staff"
          ? "Verified"
          : "Approved"
        : state === "waived"
          ? "Waived"
          : "Correction requested";
    log(r, s.session.actorId, `${verb}: ${tpl.title}${note?.trim() ? ` (${note.trim()})` : ""}`);
    s.data.tasks.forEach((t) => {
      if (t.recruitId === recruitId && t.ruleId === templateId && !t.done) t.done = true;
    });
    // Critic C8: never drop a correction. No login yet → it goes by email, and the log says so.
    if (state === "needs_correction" && !r.personId)
      log(r, s.session.actorId, `Correction emailed to ${r.email}`);
    if (state === "needs_correction" && r.personId)
      s.data.tasks.push({
        id: uid("task"),
        title: `Fix ${tpl.title}`,
        ...(note?.trim() ? { detail: note.trim() } : {}),
        source: "onboarding",
        assigneeId: r.personId,
        fromId: s.session.actorId,
        recruitId,
        ruleId: templateId,
        due: now(),
        done: false,
        createdAt: now(),
      });
  });
}

/** Aspen proposes the setup plan; nothing runs until a person confirms. */
export function prepareSetup(recruitId: string) {
  update((s) => {
    const r = recruitOf(s, recruitId);
    if (!r || !allowed(s, "onboarding.provision", r.officeId)) return;
    r.setupPreparedAt = now();
    log(
      r,
      "aspen",
      `Aspen prepared the setup plan (${r.setup.filter((x) => x.state === "pending").length} steps)`,
    );
  });
}

export function runSetup(recruitId: string) {
  update((s) => {
    const r = recruitOf(s, recruitId);
    if (!r || !allowed(s, "onboarding.provision", r.officeId)) return;
    r.setup.forEach((step) => {
      if (step.state !== "pending") return;
      step.state =
        step.cls === "unknown" || step.needsPerson
          ? "manual"
          : step.cls === "build"
            ? "not_built"
            : "done";
      step.at = now();
    });
    const manual = r.setup.filter((x) => x.state === "manual").length;
    log(
      r,
      s.session.actorId,
      `Confirmed and ran setup (simulated). ${manual} step${manual === 1 ? "" : "s"} need a person.`,
    );
  });
}

/** Staff confirm they did an Unknown step by hand (critic C2: never auto-mark it). */
export function confirmManualStep(recruitId: string, stepId: string) {
  update((s) => {
    const r = recruitOf(s, recruitId);
    const step = r?.setup.find((x) => x.id === stepId);
    if (!r || !step || step.state !== "manual" || !allowed(s, "onboarding.provision", r.officeId))
      return;
    step.state = "manual_done";
    step.by = s.session.actorId;
    step.at = now();
    log(r, s.session.actorId, `Done by hand: ${step.label}`);
  });
}

// ---------- sign-link applicants ----------
/** Staff accept an applicant from the public sign-link; only then does an invitation go out. */
export function acceptApplicant(applicantId: string, plan: string): string | undefined {
  const ap = getState().data.applicants.find((a) => a.id === applicantId);
  if (!ap || ap.status !== "new" || !allowed(getState(), "onboarding.provision", ap.officeId))
    return undefined;
  const start = new Date(now());
  start.setDate(start.getDate() + 14);
  const id = inviteRecruit({
    name: ap.name,
    email: ap.email,
    officeId: ap.officeId,
    plan,
    startDate: start.toISOString(),
  });
  update((s) => {
    const a = s.data.applicants.find((x) => x.id === applicantId);
    if (a) Object.assign(a, { status: "accepted", recruitId: id });
    const r = recruitOf(s, id);
    if (r) {
      r.history.unshift({
        at: a?.signedAt ?? now(),
        by: id,
        text: `Signed ${a?.form ?? "application"}`,
      });
      const profile = r.items.find((i) => i.templateId === "tx-profile");
      if (profile) Object.assign(profile, { state: "submitted", at: now(), by: id });
      s.data.tasks.push({
        id: uid("task"),
        title: `Review application profile for ${r.name}`,
        detail: "From the website sign-link. Confirm the commission plan before activation.",
        source: "onboarding",
        assigneeId: r.sponsorId,
        fromId: s.session.actorId,
        recruitId: r.id,
        ruleId: "tx-profile",
        due: now(),
        done: false,
        createdAt: now(),
      });
    }
  });
  return id;
}

export function declineApplicant(applicantId: string) {
  update((s) => {
    const a = s.data.applicants.find((x) => x.id === applicantId);
    if (a && allowed(s, "onboarding.provision", a.officeId)) a.status = "declined";
  });
}

export function activateRecruit(recruitId: string) {
  update((s) => {
    const r = recruitOf(s, recruitId);
    if (!r || !allowed(s, "onboarding.activate", r.officeId) || !canActivate(r)) return;
    r.status = "active";
    r.activatedAt = now();
    // Critic K2d: activation creates the agent record so training gates follow the person.
    if (!r.personId) {
      const pid = `p-${r.id}`;
      s.data.people.push({
        id: pid,
        name: r.name,
        initials: r.name
          .split(" ")
          .map((x) => x[0])
          .join("")
          .slice(0, 2),
        role: "agent",
        title: "Agent",
        officeId: r.officeId,
        email: r.email,
        plan: r.plan,
      });
      r.personId = pid;
    }
    const p = s.data.people.find((x) => x.id === r.personId);
    if (p) p.title = "Agent";
    log(r, s.session.actorId, "Activated as an agent");
  });
}

export function withdrawRecruit(recruitId: string, reason: string) {
  update((s) => {
    const r = recruitOf(s, recruitId);
    if (!r || !allowed(s, "onboarding.provision", r.officeId)) return;
    r.status = "withdrawn";
    r.withdrawnReason = reason;
    // Critic C7: withdrawing after setup revokes what setup granted.
    const revoked = r.setup.filter((x) => x.state === "done" || x.state === "manual_done");
    revoked.forEach((x) => {
      x.state = "revoked";
      x.at = now();
    });
    log(
      r,
      s.session.actorId,
      `Withdrawn: ${reason}${revoked.length ? `. Revoked ${revoked.length} setup step(s) (simulated)` : ""}`,
    );
  });
}

/** Compliance confirms or reverses a gated answer change (critic P1). */
export function resolveAnswerCheck(txId: string, accept: boolean) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx?.answerCheck || !allowed(s, "change.decide", tx.officeId)) return;
    const key = tx.answerCheck.key;
    if (!accept) (tx.conditions as Record<string, boolean>)[key] = true;
    delete tx.answerCheck;
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: accept ? `Compliance confirmed: ${key} → No` : `Compliance reversed: ${key} → Yes`,
    });
    s.data.tasks.forEach((t) => {
      if (t.txId === txId && t.title.startsWith("Check answer change")) t.done = true;
    });
  });
}

// ---------- listing (seller side) ----------
/** Publish the listing from Transact. Training gates apply here too (critic K2c). */
export function publishListing(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || tx.side !== "seller" || tx.listingPublishedAt) return;
    if (!isOwnLive(a, tx) && !canIn(a, "tx.viewAll", tx.officeId)) return;
    if (!isOwnLive(a, tx) && a.role === "agent") return;
    if (gatesApply(s.data, tx) && (gateBlocks(tx, s.data, "listing").length || tx.answerCheck))
      return;
    tx.listingPublishedAt = now();
    tx.history.push({ at: now(), by: a.id, text: "Listing published (sent to MLS: simulated)" });
  });
}

// ---------- onboarding template (brokerage edits) ----------
export function addTemplateItem(
  item: Omit<OnbTemplateItem, "id" | "jurisdiction"> & {
    jurisdiction?: OnbTemplateItem["jurisdiction"];
  },
) {
  update((s) => {
    if (!allowed(s, "onboarding.provision", item.officeId)) return;
    // Brokerage-wide items are the broker's call; office managers add items for their office.
    if (item.source === "state" || (!item.officeId && actorOf(s)?.role !== "broker")) return;
    s.data.onbTemplate.custom.push({
      ...item,
      jurisdiction: item.jurisdiction ?? "TX",
      id: uid("tpl"),
    });
  });
}

/** Retire a brokerage or office item. State defaults are locked. Invited recruits keep theirs. */
export function retireTemplateItem(id: string, retire = true) {
  update((s) => {
    const tpl = templateById(id);
    if (!tpl || tpl.source === "state" || !allowed(s, "onboarding.provision", tpl.officeId)) return;
    if (!tpl.officeId && actorOf(s)?.role !== "broker") return;
    const r = s.data.onbTemplate.retired.filter((x) => x !== id);
    s.data.onbTemplate.retired = retire ? [...r, id] : r;
  });
}

// ---------- offboarding ----------
export function startOffboarding(input: {
  personId: string;
  reason: string;
  lastDay: string;
  reassignTo?: string;
}): string {
  const st = getState();
  const p = st.data.people.find((x) => x.id === input.personId);
  if (!p || p.role !== "agent" || p.inactive) return "";
  if (!allowed(st, "offboard", p.officeId)) return "";
  if (st.data.offboardings.some((o) => o.personId === p.id && o.status === "open")) return "";
  if (input.reassignTo && !validReceiver(st, p.id, p.officeId, input.reassignTo)) return "";
  const id = uid("off");
  update((s) => {
    s.data.offboardings.unshift({
      id,
      personId: p.id,
      officeId: p.officeId,
      reason: input.reason,
      lastDay: input.lastDay,
      ...(input.reassignTo ? { reassignTo: input.reassignTo } : {}),
      startedBy: s.session.actorId,
      startedAt: now(),
      status: "open",
      steps: buildOffboardPlan(s.data.settings.backOffice),
      history: [{ at: now(), by: s.session.actorId, text: `Started offboarding: ${input.reason}` }],
    });
  });
  return id;
}

/** The receiving agent: active, same office, not the one leaving, not leaving themselves (P4). */
function validReceiver(s: State, leaving: string, officeId: string, to: string) {
  const r = s.data.people.find((p) => p.id === to);
  // Phase 7 (VRS p152): the managing broker can receive a departing agent's files (they keep them on record).
  return Boolean(
    r &&
    (r.role === "agent" ? r.officeId === officeId : r.role === "broker") &&
    !r.inactive &&
    r.id !== leaving &&
    !s.data.offboardings.some((o) => o.personId === r.id && o.status === "open"),
  );
}

/** Deals still being worked move; deals already submitted stay put until Back Office settles pay. */
export const movableDeal = (lane: string) =>
  lane === "none" || lane === "submission_required" || lane === "needs_correction";

/** Run the plan: deals move, integrations run (simulated), manual steps wait for a person. */
export function runOffboarding(id: string) {
  update((s) => {
    const o = s.data.offboardings.find((x) => x.id === id);
    if (!o || o.status !== "open" || !allowed(s, "offboard", o.officeId)) return;
    const open = s.data.transactions.filter(
      (t) => t.agentId === o.personId && t.status === "active",
    );
    const moved = open.filter((t) => movableDeal(t.lane));
    const held = open.filter((t) => !movableDeal(t.lane));
    const needsReceiver = moved.some((t) => (o.dealPlan?.[t.id] ?? "reassign") === "reassign");
    if (needsReceiver && (!o.reassignTo || !validReceiver(s, o.personId, o.officeId, o.reassignTo)))
      return;
    // Critic P6: submitted or approved deals keep their agent; the broker decides the split.
    if (held.length && !o.steps.some((x) => x.id === "split"))
      o.steps.splice(1, 0, {
        id: "split",
        label: `Decide commission on ${held.length} deal(s) already in review or approved`,
        system: "Back Office",
        cls: "unknown",
        evidence:
          "Pay follows the agent of record in Back Office; a split or referral is a broker call. Staff settle it there and tick here.",
        state: "pending",
        needsPerson: true,
      });
    // Phase 3 (M11): per-deal choice. Default is reassign to the receiving agent.
    let released = 0;
    moved.forEach((t) => {
      const choice = o.dealPlan?.[t.id] ?? "reassign";
      if (choice === "release") {
        t.status = "released";
        t.releasedTo = o.personId;
        t.lane = "none";
        released++;
        t.history.push({
          at: now(),
          by: s.session.actorId,
          text: "Released to the departing agent; removed from Summit's pipeline",
        });
      } else if (choice === "agent_closes") {
        t.history.push({
          at: now(),
          by: s.session.actorId,
          text: "Departing agent closes this deal with Summit (limited access: not built)",
        });
      } else {
        t.agentId = o.reassignTo!;
        t.history.push({ at: now(), by: s.session.actorId, text: "Reassigned (agent offboarded)" });
      }
    });
    o.steps.forEach((step) => {
      if (step.state !== "pending") return;
      step.state = step.needsPerson
        ? "manual"
        : step.cls === "build" && step.id !== "reassign"
          ? "not_built"
          : "done";
      step.at = now();
    });
    // Phase 7: the brokerage keeps the departed agent's closed files for its retention period (VRS p152: five years).
    const years = s.data.settings.retentionYears ?? 5;
    const closed = s.data.transactions.filter((t) => t.agentId === o.personId && t.status === "closed").length;
    const until = new Date(now());
    until.setUTCFullYear(until.getUTCFullYear() + years);
    o.retainedUntil = until.toISOString();
    o.retainedFiles = closed + (moved.length - released);
    o.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Ran offboarding (simulated). ${moved.length - released} deal(s) kept; ${released} released to the agent; ${held.length} in review or approved left for the broker. Files kept by the brokerage for ${years} years.`,
    });
  });
}

export function confirmOffboardStep(id: string, stepId: string) {
  update((s) => {
    const o = s.data.offboardings.find((x) => x.id === id);
    const step = o?.steps.find((x) => x.id === stepId);
    if (!o || !step || step.state !== "manual" || !allowed(s, "offboard", o.officeId)) return;
    step.state = "manual_done";
    step.by = s.session.actorId;
    step.at = now();
    o.history.push({ at: now(), by: s.session.actorId, text: `Done by hand: ${step.label}` });
  });
}

/** Close it out once every step is settled: login off, record kept for history. */
export function completeOffboarding(id: string) {
  update((s) => {
    const o = s.data.offboardings.find((x) => x.id === id);
    if (!o || o.status !== "open" || !allowed(s, "offboard", o.officeId)) return;
    if (!o.steps.every((x) => ["done", "manual_done", "not_built"].includes(x.state))) return;
    o.status = "done";
    const p = s.data.people.find((x) => x.id === o.personId);
    if (p) Object.assign(p, { inactive: true, title: "Former agent" });
    s.data.recruits.forEach((r) => {
      if (r.personId === o.personId && r.status === "active") r.withdrawnReason = "Departed";
    });
    o.history.push({ at: now(), by: s.session.actorId, text: "Offboarding complete" });
  });
}

// ---------- Home banner slot ----------
export function createPromo(p: Omit<Promo, "id" | "createdBy" | "impressions" | "clicks">) {
  update((s) => {
    const a = actorOf(s);
    if (!a || !allowed(s, "promos.manage") || p.source === "lonewolf") return;
    // Critic P14: validate before publishing.
    if (!p.title.trim() || new Date(p.end) <= new Date(p.start)) return;
    if (p.source === "vendor" && !p.sponsor?.trim()) return;
    if (Array.isArray(p.audience.officeIds) && p.audience.officeIds.length === 0) return;
    if (Array.isArray(p.audience.roles) && p.audience.roles.length === 0) return;
    // Office managers target their own office only.
    if (
      a.role === "office_manager" &&
      (p.audience.officeIds === "all" || p.audience.officeIds.some((o) => o !== a.officeId))
    )
      return;
    s.data.promos.unshift({ ...p, id: uid("pr"), createdBy: a.id, impressions: 0, clicks: 0 });
  });
}
export function setPromoPaused(id: string, paused: boolean) {
  update((s) => {
    const p = s.data.promos.find((x) => x.id === id);
    const a = actorOf(s);
    if (!p || !a || p.source === "lonewolf" || !allowed(s, "promos.manage")) return;
    // Critic P7: office managers only touch campaigns aimed solely at their office.
    if (
      a.role === "office_manager" &&
      (p.audience.officeIds === "all" || p.audience.officeIds.some((o) => o !== a.officeId))
    )
      return;
    p.paused = paused;
  });
}
export const setVendorPromos = (on: boolean) =>
  update((s) => {
    if (allowed(s, "settings.manage")) s.data.settings.vendorPromos = on;
  });
export const setLonewolfPromos = (on: boolean) =>
  update((s) => {
    if (allowed(s, "settings.manage")) s.data.settings.lonewolfPromos = on;
  });
/**
 * One impression per agent per campaign per day (critic P8). Staff views don't count. In
 * production this is counted on the server; here it is the viewer's browser.
 */
export function recordPromoImpression(id: string) {
  update((s) => {
    const p = s.data.promos.find((x) => x.id === id);
    const a = actorOf(s);
    if (!p || !a || a.role !== "agent") return;
    const day = now().slice(0, 10);
    if (s.session.seenPromos?.[id] === day) return;
    s.session.seenPromos = { ...(s.session.seenPromos ?? {}), [id]: day };
    p.impressions += 1;
  });
}
export function clickPromo(id: string) {
  update((s) => {
    const p = s.data.promos.find((x) => x.id === id);
    const a = actorOf(s);
    if (p && a?.role === "agent") p.clicks += 1;
  });
}
export function hidePromo(id: string) {
  update((s) => {
    s.session.hiddenPromos = { ...(s.session.hiddenPromos ?? {}), [id]: now() };
  });
}

// ---------- phase 3 ----------

/** Answer the amendment prompt: closing date unchanged, or moved (direct, or a change request once locked). */
export function confirmClosingDate(txId: string, isoDate: string | null, reason = "Amendment") {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  const a = actorOf(st);
  if (!tx?.closingCheck || !a) return;
  if (a.id !== tx.agentId && a.role !== "tc" && a.role !== "broker") return;
  if (!writable(tx)) return;
  const moved = isoDate && isoDate.slice(0, 10) !== tx.closingDate?.slice(0, 10);
  // Critic N11: a bad date keeps the question open instead of silently clearing it.
  if (moved && changeError("closingDate", isoDate, st.data.now)) return;
  if (moved && tx.locked) {
    if (a.role === "broker") return; // the broker decides change requests; the agent or TC asks
    const open = tx.changeRequests.find(
      (c) => c.field === "closingDate" && c.state === "requested",
    );
    if (open)
      update((s) => {
        const cr = s.data.transactions
          .find((x) => x.id === txId)
          ?.changeRequests.find((c) => c.id === open.id);
        if (cr) Object.assign(cr, { to: isoDate, reason, at: now() });
      });
    else requestChange(txId, "closingDate", isoDate, reason);
  } else if (moved) changeClosingDate(txId, isoDate);
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId);
    if (!t) return;
    delete t.closingCheck;
    if (!moved)
      t.history.push({
        at: now(),
        by: s.session.actorId,
        text: "Confirmed the amendment didn't change the closing date",
      });
  });
}

/** Link the two sides of an in-house deal (M8): each keeps its own funding and CDA; revenue counts once. */
export function linkDeals(aId: string, bId: string) {
  update((s) => {
    const a = s.data.transactions.find((t) => t.id === aId);
    const b = s.data.transactions.find((t) => t.id === bId);
    if (!a || !b || a.id === b.id || a.type !== b.type || a.side === b.side) return;
    if (a.address !== b.address || a.linkedTxId || b.linkedTxId || !writable(a) || !writable(b))
      return;
    if (!allowed(s, "doc.review", a.officeId) || !allowed(s, "doc.review", b.officeId)) return;
    a.linkedTxId = b.id;
    b.linkedTxId = a.id;
    // 4a (A): the link is what makes it an in-house deal; the INHO modifier switches its items on.
    a.conditions.inHouse = true;
    b.conditions.inHouse = true;
    for (const t of [a, b])
      t.history.push({
        at: now(),
        by: s.session.actorId,
        text: `Linked as an in-house deal with ${t === a ? b.ref : a.ref}`,
      });
  });
}

export function unlinkDeals(txId: string) {
  update((s) => {
    const a = s.data.transactions.find((t) => t.id === txId);
    const b = s.data.transactions.find((t) => t.id === a?.linkedTxId);
    if (!a || !allowed(s, "doc.review", a.officeId)) return;
    if (b && !allowed(s, "doc.review", b.officeId)) return;
    if (b) b.history.push({ at: now(), by: s.session.actorId, text: "Unlinked in-house deal" });
    delete a.linkedTxId;
    delete a.conditions.inHouse;
    if (b) {
      delete b.linkedTxId;
      delete b.conditions.inHouse;
    }
    a.history.push({ at: now(), by: s.session.actorId, text: "Unlinked in-house deal" });
  });
}

/** Tick a broker checklist item on a deal (agent, the TC, or staff in the office). */
export function toggleChecklistItem(txId: string, itemId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || !writable(tx)) return;
    const item = checklistFor(tx, s.data).find((c) => c.item.id === itemId);
    if (!item || !item.due) return;
    // Critic N9: once submitted, only post-closing steps change until the file is filed.
    if (tx.locked && item.item.phase !== "post_closing") return;
    if (!isOwnLive(a, tx) && !canIn(a, "tx.viewAll", tx.officeId)) return;
    const c = (tx.checklist ??= {});
    if (c[itemId]) delete c[itemId];
    else c[itemId] = { by: a.id, at: now() };
  });
}

export function addChecklistItem(item: Omit<ChecklistItem, "id">) {
  update((s) => {
    if (!allowed(s, "rules.manage") || !item.title.trim()) return;
    // 4a (C): marking an item mandatory for an office needs review.mandatory there.
    if (item.mandatory && !allowed(s, "review.mandatory", item.officeId ?? actorOf(s)!.officeId))
      return;
    s.data.brokerChecklist.push({ ...item, title: item.title.trim(), id: uid("ck") });
  });
}

/**
 * 4a (A): agents add their own steps to a deal (feedback: "can't add items broker has no slot for").
 * The step lives on that deal only and never touches the office's items.
 */
export function addAgentChecklistItem(txId: string, title: string, phase: Phase) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const a = actorOf(s);
    if (!tx || !a || !writable(tx) || !worksDeal(s, tx) || !title.trim()) return;
    s.data.brokerChecklist.push({
      id: uid("ck"),
      title: title.trim(),
      phase,
      txType: "any",
      side: "any",
      required: false,
      level: "optional",
      source: "agent",
      txId,
      addedBy: a.id,
    });
  });
}

/** Remove a step: rules managers for office/brokerage items (mandatory needs review.mandatory); agents only their own. */
export function removeChecklistItem(id: string) {
  update((s) => {
    const a = actorOf(s);
    const item = s.data.brokerChecklist.find((c) => c.id === id);
    if (!a || !item) return;
    const own = item.source === "agent" && item.addedBy === a.id;
    if (!own) {
      if (!allowed(s, "rules.manage")) return;
      // 4a (A): office-mandatory items can't be removed by anyone without the mandatory right (TD help requests).
      if (item.mandatory && !allowed(s, "review.mandatory", item.officeId ?? a.officeId)) return;
    }
    s.data.brokerChecklist = s.data.brokerChecklist.filter((c) => c.id !== id);
  });
}

export const setCdaAgentCopy = (v: "watermarked" | "full") =>
  update((s) => {
    if (allowed(s, "settings.manage")) s.data.settings.cdaAgentCopy = v;
  });

/** Demo-panel switch, like the other brokerage settings. */
export const setCommunity = (on: boolean) => update((s) => void (s.data.settings.community = on));
/** 4a: the agent feed is a second switch under the module (D10 re-analysis: broadcast first). */
export const setCommunityFeed = (on: boolean) =>
  update((s) => void (s.data.settings.communityFeed = on));

/** Community post (D10): structured channel, scoped to the poster's office or all offices. */
export function createPost(channel: Channel, officeId: string | "all", text: string) {
  update((s) => {
    const a = actorOf(s);
    if (!a || !s.data.settings.community || !text.trim()) return;
    if (!["haves_wants", "open_houses", "office_news", "recognition"].includes(channel)) return;
    // 4a: broadcast channels are staff-posted (same right as notices); feed channels need the feed switch.
    if (["office_news", "recognition"].includes(channel)) {
      if (!canIn(a, "notices.send", officeId === "all" ? a.officeId : officeId)) return;
    } else if (!s.data.settings.communityFeed) return;
    if (officeId === "all" && a.role === "agent") return; // agents post to their office
    if (officeId !== "all" && officeId !== a.officeId && !canIn(a, "tx.viewAll", officeId)) return;
    s.data.posts.unshift({
      id: uid("po"),
      channel,
      officeId,
      by: a.id,
      at: now(),
      text: text.trim(),
    });
  });
}

export function addHrNote(personId: string, text: string, shared: boolean) {
  update((s) => {
    const p = s.data.people.find((x) => x.id === personId);
    if (!p || !text.trim() || !allowed(s, "hr.notes", p.officeId)) return;
    (p.hrNotes ??= []).unshift({
      id: uid("hr"),
      at: now(),
      by: s.session.actorId,
      text: text.trim(),
      shared,
    });
  });
}

export function setOffboardPlan(
  id: string,
  patch: { destination?: string; txId?: string; choice?: "reassign" | "release" | "agent_closes" },
) {
  update((s) => {
    const o = s.data.offboardings.find((x) => x.id === id);
    if (!o || o.status !== "open" || !allowed(s, "offboard", o.officeId)) return;
    if (patch.destination !== undefined) o.destination = patch.destination;
    const deal = s.data.transactions.find((t) => t.id === patch.txId);
    if (patch.txId && patch.choice && deal?.agentId === o.personId && movableDeal(deal.lane))
      (o.dealPlan ??= {})[patch.txId] = patch.choice;
  });
}

/** Staff record a licence renewal (critic N4: the expiry block needs a way out). */
export function recordLicenseRenewal(personId: string, isoDate: string) {
  update((s) => {
    const p = s.data.people.find((x) => x.id === personId);
    if (!p || !allowed(s, "hr.notes", p.officeId) || !(isoDate > s.data.now)) return;
    p.licenseExpires = isoDate;
  });
}

// ---------- 4c: AI that reads the file (recorded model output; see domain/ai4c.ts and the action list in the critic file) ----------
import {
  amendmentReading as _amendmentReading,
  checkKey as _checkKey,
  firstLook as _firstLook,
  proposedAnswers as _proposedAnswers,
  reconciliation as _reconciliation,
  rejectReasonFor as _rejectReasonFor,
  termIsoDate as _termIsoDate,
  termMoney as _termMoney,
} from "./ai4c";
import { FIXTURE_VERSION } from "../fixtures/ai";
import { buildSeed } from "./seed";
import type { AiDecision, AiFact, AiTerm } from "./types";

/**
 * One metered display per (flow, record, fixture version), stored on the record (plan critic P11): the first time a
 * person opens a reading it is a metered call; reloading the page is not. Nothing is metered without the licence.
 */
export function meterAiView(txId: string, key: string, kind: AiKind) {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  const a = actorOf(st);
  // Critic X16: only someone who can see the file meters it (its agent, or anyone with view-all rights in its office).
  if (!tx || !a || !aiLicensed(st) || tx.aiMetered?.[`${key}:${FIXTURE_VERSION}`]) return;
  if (!(isOwnLive(a, tx) || canIn(a, "tx.viewAll", tx.officeId))) return;
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId);
    if (!t || t.aiMetered?.[`${key}:${FIXTURE_VERSION}`]) return;
    (t.aiMetered ??= {})[`${key}:${FIXTURE_VERSION}`] = { at: now(), by: s.session.actorId };
    meter(s, kind, t.id);
  });
}

const decision = (s: State, how: AiDecision["how"], note?: string): AiDecision => ({
  by: s.session.actorId,
  at: now(),
  how,
  ...(note?.trim() ? { note: note.trim() } : {}),
});

/**
 * E · the reviewer decides one first-look finding. "Accepted" means "I agree it needs fixing", and what happens
 * depends on the finding's subject (critic X6): a defect in a document on file rejects that document through
 * decideDoc (same permission, same thread, same correction task, thread marked AI-suggested); an absent document
 * creates a correction task for the agent; a finding about the deal record (typed answers disagree with the
 * documents) creates a task for the agent to re-check the answers, and rejects nothing. `overridden` / `dismissed`
 * only record the reviewer's call. Nothing is approved by the AI. Returns what happened, or null when nothing was recorded.
 */
export function decideFirstLookFinding(
  txId: string,
  findingId: string,
  how: "accepted" | "overridden" | "dismissed",
  note?: string,
): "rejected" | "task" | "recorded" | null {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  if (!tx || !writable(tx) || !allowed(st, "doc.review", tx.officeId)) return null;
  const fl = _firstLook(st.data, tx);
  const f = fl?.findings.find((x) => x.id === findingId);
  if (!f || f.decision) return null;
  let result: "rejected" | "task" | "recorded" | null = "recorded";
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId)!;
    const txt = `AI first look (${f.category}, p.${f.region.page} l.${f.region.lineStart}): ${f.title}. ${f.suggestedFix}${note?.trim() ? ` — ${note.trim()}` : ""}`;
    if (how === "accepted") {
      if (f.subject === "document" && f.doc) {
        const doc = s.data.documents.find((d) => d.id === f.doc!.id)!;
        if (doc.review === "on_file") {
          if (!decideDoc(s, doc, false, txt, _rejectReasonFor(f.category))) {
            result = null;
            return;
          }
          const last = doc.thread?.at(-1);
          if (last) last.text = `${last.text ?? ""} · AI-suggested, accepted by ${personName(s, s.session.actorId)}`;
          result = "rejected";
        }
      } else {
        // Absent document or deal-record finding: the agent gets a task; no document is rejected.
        s.data.tasks.push({
          id: uid("task"),
          title: f.subject === "record" ? `Re-check the typed answers: ${f.title}` : `Missing from the file: ${f.title}`,
          detail: `${txt} (AI-suggested, accepted by ${personName(s, s.session.actorId)})`,
          source: "review",
          assigneeId: t.agentId,
          fromId: s.session.actorId,
          txId: t.id,
          done: false,
          createdAt: now(),
        });
        result = "task";
      }
    }
    (t.aiDecisions ??= {})[`E:${findingId}`] = decision(s, how, note);
    t.history.push({ at: now(), by: s.session.actorId, text: `First look: "${f.title}" ${how}${result === "task" ? " (task for the agent)" : result === "rejected" ? " (document rejected)" : ""}` });
  });
  return result;
}

/** F · the agent (or anyone who works the deal) acknowledges a reading. Records only; changes nothing on the deal. */
export function acknowledgeReading(txId: string, amendmentDocId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || !worksDeal(s, tx) || tx.aiReadings?.[amendmentDocId]) return;
    (tx.aiReadings ??= {})[amendmentDocId] = decision(s, "acknowledged");
  });
}

/**
 * F · confirm one term of a reading. closingDate / price go through the same paths as 4b (closing check, change
 * request on a locked file, validated direct change otherwise) and are marked confirmed only when that write happened
 * (critic R1). Other terms (possession, deadlines, financing type) have no field on the deal: confirming records the
 * term on the file's history and nothing else; the G answers are never changed here (plan critic P10). A file past
 * funding takes no confirmation (reading is read-only there). Returns false when nothing changed.
 */
export function confirmTerm(txId: string, amendmentDocId: string, term: AiTerm): boolean {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  if (!tx || !writable(tx) || !worksDeal(st, tx)) return false;
  const r = _amendmentReading(st.data, tx, amendmentDocId);
  const t = r?.terms.find((x) => x.term === term);
  // Critic X3 / X7: only a term with a field on the deal can be confirmed, and never one a later amendment superseded.
  if (!r || !t || t.decision || r.pastFunding || !t.writes || t.supersededBy) return false;
  const key = `F:${amendmentDocId}:${term}`;
  let changed = false;
  if (term === "closingDate") {
    const iso = _termIsoDate(t.to);
    if (!iso) return false;
    const full = `${iso}T15:00:00.000Z`;
    if (tx.closingCheck) {
      confirmClosingDate(txId, full, "Amendment (read whole by AI, confirmed)");
      const after = getState().data.transactions.find((x) => x.id === txId)!;
      changed = !after.closingCheck || after.changeRequests.some((c) => c.field === "closingDate" && c.state === "requested" && c.to === full);
    } else if (tx.locked) {
      requestChange(txId, "closingDate", full, "Amendment (read whole by AI, confirmed)");
      const after = getState().data.transactions.find((x) => x.id === txId)!;
      changed = after.changeRequests.some((c) => c.field === "closingDate" && c.state === "requested" && c.to === full);
    } else {
      update((s) => {
        const x = s.data.transactions.find((y) => y.id === txId)!;
        x.history.push({ at: now(), by: s.session.actorId, text: `Closing date ${x.closingDate?.slice(0, 10) ?? "—"} → ${iso} (amendment, read by AI, confirmed)` });
        x.closingDate = full;
      });
      changed = true;
    }
  } else if (term === "price") {
    const n = _termMoney(t.to);
    if (!n || n === tx.price) return false;
    if (tx.locked) {
      requestChange(txId, "price", String(n), "Amendment (read whole by AI, confirmed)");
      const after = getState().data.transactions.find((x) => x.id === txId)!;
      changed = after.changeRequests.some((c) => c.field === "price" && c.state === "requested" && c.to === String(n));
    } else if (!changeError("price", String(n), st.data.now)) {
      update((s) => {
        const x = s.data.transactions.find((y) => y.id === txId)!;
        x.history.push({ at: now(), by: s.session.actorId, text: `Price ${x.price} → ${n} (amendment, read by AI, confirmed)` });
        x.price = n;
      });
      changed = true;
    }
  }
  if (!changed) return false;
  update((s) => {
    const x = s.data.transactions.find((y) => y.id === txId)!;
    (x.aiDecisions ??= {})[key] = decision(s, "confirmed");
  });
  return true;
}

/** F · note a term that has no field on the deal (possession, deadlines, financing type…): read and understood, nothing written (critic X3). */
export function noteTerm(txId: string, amendmentDocId: string, term: AiTerm) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || !writable(tx) || !worksDeal(s, tx)) return;
    const key = `F:${amendmentDocId}:${term}`;
    if (tx.aiDecisions?.[key]) return;
    (tx.aiDecisions ??= {})[key] = decision(s, "acknowledged");
  });
}

/** F · dismiss one term (the reading was wrong or not wanted). Records who and when. */
export function dismissTerm(txId: string, amendmentDocId: string, term: AiTerm, note?: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx || !writable(tx) || !worksDeal(s, tx)) return;
    const key = `F:${amendmentDocId}:${term}`;
    if (tx.aiDecisions?.[key]) return;
    (tx.aiDecisions ??= {})[key] = decision(s, "dismissed", note);
  });
}

/**
 * G · read (or re-read) the phase answers from the package. Manual, by the agent / TC / broker on an unlocked file.
 * Confirmed and dismissed answers are kept; open proposals are replaced by the current reading. Metered once per
 * fixture version like every other view.
 */
export function readAnswers4c(txId: string) {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  if (!tx?.aiPackageId || !aiLicensed(st) || tx.locked || !writable(tx) || !worksDeal(st, tx)) return;
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId)!;
    const kept = (t.aiAnswers4c ?? []).filter((a) => a.state === "confirmed" || a.state === "dismissed");
    const fresh = _proposedAnswers(t).filter((a) => !kept.some((k) => k.key === a.key));
    t.aiAnswers4c = [...kept, ...fresh];
  });
  meterAiView(txId, "G", "phase_answers");
}

/** G · confirm (through setCondition, like 4b) or dismiss one answer. A conflict or noEvidence answer can only be dismissed. */
export function decideAnswer4c(txId: string, key: ConditionKey, accept: boolean) {
  const st = getState();
  const tx = st.data.transactions.find((t) => t.id === txId);
  const a = tx?.aiAnswers4c?.find((x) => x.key === key);
  if (!tx || !a || (a.state !== "proposed" && a.state !== "conflict" && a.state !== "noEvidence") || tx.locked || !writable(tx) || !worksDeal(st, tx)) return;
  if (accept && a.state === "proposed" && a.value !== null) setCondition(txId, key, a.value);
  update((s) => {
    const t = s.data.transactions.find((x) => x.id === txId)!;
    const q = t.aiAnswers4c?.find((x) => x.key === key);
    if (!q) return;
    if (accept && q.state === "proposed" && q.value !== null) {
      // Confirmed only when the answer took (setCondition refuses locked / unowned files).
      if (Boolean(t.conditions[key]) === q.value) Object.assign(q, { state: "confirmed", decidedBy: s.session.actorId, decidedAt: now() });
    } else if (!accept) Object.assign(q, { state: "dismissed", decidedBy: s.session.actorId, decidedAt: now() });
  });
}

/** H · the funding admin marks one disagreeing fact as checked (looked at, request to be corrected) or cleared (the request is right). */
export function decideCheck(txId: string, fact: AiFact, sourceDocId: string, lineStart: number, how: "checked" | "cleared", note?: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx?.funding || tx.funding.postedAt || !allowed(s, "stage.funding", tx.officeId)) return;
    // Run 9 (build critic X4): the paid agent cannot check or clear a flag on their own payout.
    if (tx.agentId === s.session.actorId) return;
    const rc = _reconciliation(s.data, tx);
    const c = rc?.checks.find((x) => x.fact === fact && x.source.documentId === sourceDocId && x.source.lineStart === lineStart);
    if (!c || c.decision) return;
    (tx.aiDecisions ??= {})[_checkKey(c)] = decision(s, how, note);
    tx.history.push({ at: now(), by: s.session.actorId, text: `Payout reconciliation: ${c.fact} ${how}${note?.trim() ? ` — ${note.trim()}` : ""}` });
  });
}

/**
 * I · reset one 4c scenario: the deal, its documents and its tasks go back to the seed; nothing else moves
 * (plan critic P15: a named snapshot of the deal subtree, not the global seed). The meter keeps its history.
 */
export function resetScenario(txId: string) {
  update((s) => {
    const fresh = buildSeed();
    const tx = fresh.transactions.find((t) => t.id === txId);
    if (!tx?.aiPackageId) return;
    s.data.transactions = s.data.transactions.map((t) => (t.id === txId ? tx : t));
    s.data.documents = [...s.data.documents.filter((d) => d.txId !== txId), ...fresh.documents.filter((d) => d.txId === txId)];
    s.data.tasks = s.data.tasks.filter((t) => t.txId !== txId);
  });
}
