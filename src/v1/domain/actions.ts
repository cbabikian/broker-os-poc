import { allRules, computeRequirements, PHASES } from "./requirements";
import { getState, update } from "./store";
import type { ClientContext, Notice, Phase, RuleItem, StageId, Task } from "./types";

const now = () => getState().data.now;
const actorId = () => getState().session.actorId;
let seq = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

// ---------- session ----------
export const setActor = (id: string) => update((s) => void (s.session.actorId = id));
export const setClient = (c: ClientContext) => update((s) => void (s.session.client = c));
export const setLicense = (key: "brokerOS" | "aiReview", on: boolean) =>
  update((s) => void (s.data.licenses[key] = on));
export const setSubmitMode = (mode: "block" | "warn") =>
  update((s) => void (s.data.settings.submitMode = mode));
export const setBackOffice = (on: boolean) => update((s) => void (s.data.settings.backOffice = on));

// ---------- transaction file ----------
export function uploadDoc(txId: string, ruleId: string | null, title: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const name = `${title
      .replace(/\(.*?\)/g, "")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")}.pdf`;
    const ai = s.data.licenses.aiReview;
    s.data.documents.push({
      id: uid("doc"),
      txId,
      ruleId,
      name,
      uploadedBy: s.session.actorId,
      uploadedAt: now(),
      pages: 4,
      review: "on_file",
      ...(ai
        ? {
            ai: {
              status: "reviewed" as const,
              findings: [
                {
                  id: uid("ai"),
                  page: 2,
                  title: "Missing initials",
                  detail: "Initials are missing at the bottom of page 2.",
                  box: { x: 10, y: 82, w: 38, h: 6 },
                },
              ],
            },
          }
        : {}),
    });
    if (ai) s.data.aiReviewsUsed += 1;
    // Re-uploading a denied item closes the correction task.
    s.data.tasks.forEach((t) => {
      if (t.txId === txId && t.ruleId === ruleId && t.source === "review") t.done = true;
    });
    tx.history.push({ at: now(), by: s.session.actorId, text: `Uploaded ${name}` });
  });
}

export function requestExemption(txId: string, ruleId: string, reason: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx) return;
    tx.exemptions = tx.exemptions.filter((e) => e.ruleId !== ruleId);
    tx.exemptions.push({ ruleId, state: "requested", reason, requestedBy: s.session.actorId });
    tx.history.push({ at: now(), by: s.session.actorId, text: "Exemption requested" });
  });
}

export function decideExemption(txId: string, ruleId: string, grant: boolean) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    const ex = tx?.exemptions.find((e) => e.ruleId === ruleId);
    if (!tx || !ex) return;
    ex.state = grant ? "granted" : "denied";
    ex.decidedBy = s.session.actorId;
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `Exemption ${grant ? "granted" : "denied"}`,
    });
  });
}

export function setCondition(txId: string, key: string, on: boolean) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (tx) (tx.conditions as Record<string, boolean>)[key] = on;
  });
}

export function setFundingType(txId: string, f: "table" | "standard") {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (tx) tx.fundingType = f;
  });
}

/** Amendment prompt: closing date moved. Turns on the Amendment rule and updates the calendar. */
export function changeClosingDate(txId: string, isoDate: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const old = tx.closingDate;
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
    if (!tx) return;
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
    if (!tx) return;
    tx.status = "fell_through";
    tx.conditions.fellThrough = true;
    tx.lane = "submission_required";
    tx.history.push({ at: now(), by: s.session.actorId, text: "Marked as fell through" });
  });
}

export function submitForReview(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx) return;
    tx.lane = "pending_review";
    tx.locked = true;
    tx.submittedAt = now();
    tx.history.push({ at: now(), by: s.session.actorId, text: "Submitted for review" });
  });
}

// ---------- review ----------
export function reviewDoc(docId: string, approve: boolean, note?: string) {
  update((s) => {
    const doc = s.data.documents.find((d) => d.id === docId);
    if (!doc) return;
    doc.review = approve ? "approved" : "denied";
    doc.reviewedBy = s.session.actorId;
    if (note) doc.reviewNote = note;
    const tx = s.data.transactions.find((t) => t.id === doc.txId);
    if (!tx) return;
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `${approve ? "Approved" : "Denied"} ${doc.name}`,
    });
    if (!approve) {
      const rule = allRules(s.data).find((r) => r.id === doc.ruleId);
      s.data.tasks.push({
        id: uid("task"),
        title: `Correct ${rule?.title ?? doc.name}`,
        ...(note ? { detail: note } : {}),
        source: "review",
        assigneeId: tx.agentId,
        fromId: s.session.actorId,
        txId: tx.id,
        ...(doc.ruleId ? { ruleId: doc.ruleId } : {}),
        due: now(),
        done: false,
        createdAt: now(),
      });
    }
  });
}

export function resolveFinding(docId: string, findingId: string, how: "commented" | "ignored") {
  update((s) => {
    const f = s.data.documents
      .find((d) => d.id === docId)
      ?.ai?.findings.find((x) => x.id === findingId);
    if (f) f.resolution = how;
  });
}

export function runAIReview(docId: string) {
  update((s) => {
    const doc = s.data.documents.find((d) => d.id === docId);
    if (!doc || !s.data.licenses.aiReview) return;
    doc.ai = {
      status: "reviewed",
      findings: [
        {
          id: uid("ai"),
          page: 1,
          title: "Blank field",
          detail: "A required field on page 1 is blank.",
          box: { x: 14, y: 40, w: 44, h: 6 },
        },
      ],
    };
    s.data.aiReviewsUsed += 1;
  });
}

/** Send back to agent: unlock, lane = needs correction. */
export function returnToAgent(txId: string) {
  update((s) => {
    const tx = s.data.transactions.find((t) => t.id === txId);
    if (!tx) return;
    tx.lane = "needs_correction";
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
    const st = tx.stages.find((x) => x.id === stage);
    if (!st) return;
    st.done = true;
    st.by = s.session.actorId;
    st.at = now();
    if (stage === "approval") {
      tx.lane = "approved";
      tx.locked = true;
    }
    tx.history.push({
      at: now(),
      by: s.session.actorId,
      text: `${stage[0]!.toUpperCase()}${stage.slice(1)} complete`,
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

// ---------- rules admin ----------
export function addBrokerageRule(rule: Omit<RuleItem, "id" | "source">) {
  update((s) => void s.data.brokerageRules.push({ ...rule, id: uid("br"), source: "brokerage" }));
}
export function removeBrokerageRule(id: string) {
  update((s) => void (s.data.brokerageRules = s.data.brokerageRules.filter((r) => r.id !== id)));
}

// ---------- tasks & notices ----------
export function toggleTask(id: string) {
  update((s) => {
    const t = s.data.tasks.find((x) => x.id === id);
    if (t) t.done = !t.done;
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
