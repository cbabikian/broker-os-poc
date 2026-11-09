/**
 * 4c: AI that reads the file. Pure readers over the recorded model output (src/fixtures/ai) and the deal record.
 *
 * The model ran once, at build time, over the fictional packages; its output is replayed here. These functions
 * merge that output with what people have done (decisions on the record) and with what the deal would do if a
 * reading were confirmed (consequences, as predictions). Nothing here writes; actions.ts does, and only on a person's
 * click. Money is never computed here: H compares, it does not draft (plan critic P9).
 */
import {
  AI_LABEL,
  PHASE_KEYS,
  packageById,
  quoteVerified,
  runE,
  runF,
  runG,
  runH,
  type RunCheck,
  type RunF,
  type RunFinding,
  type RunTerm,
} from "../fixtures/ai";
import { computeRequirements } from "./requirements";
import { reviewDueDate } from "./lab";
import type {
  AiAnswer4c,
  AiCategory,
  AiDecision,
  AiFact,
  AppData,
  ConditionKey,
  DocFile,
  Person,
  RejectReason,
  Transaction,
} from "./types";

export { AI_LABEL };

export const isAiFile = (tx: Transaction) => Boolean(tx.aiPackageId && packageById(tx.aiPackageId));

/** The DocFile on the deal that shows a fixture document. */
export const docFileFor = (data: AppData, tx: Transaction, pkgDocId: string | undefined) =>
  data.documents.find((d) => d.txId === tx.id && d.pkgDocId === pkgDocId);

/** The 4b rejection vocabulary a finding maps to when a reviewer accepts it as a rejection. */
export function rejectReasonFor(category: AiCategory): RejectReason {
  switch (category) {
    case "missingSignature":
      return "missing_signature";
    case "missingInitials":
    case "unapprovedAlteration":
      return "missing_initials";
    case "wrongOutdatedForm":
      return "wrong_form";
    case "inconsistencyBetweenDocuments":
    case "propertyTransactionDetails":
    case "partyInformation":
      return "wrong_property";
    case "requiredFieldBlank":
    case "checkboxNotMarked":
    case "dateError":
      return "incomplete";
    default:
      return "other";
  }
}

export const TIER_LABEL: Record<number, string> = {
  0: "Regulatory",
  1: "Blocks closing or funding",
  2: "Fix before approval",
  3: "Should fix",
  4: "Cosmetic",
};

// ------------------------------------------------------------------ E · first look

export interface FirstLookItem extends RunFinding {
  decision?: AiDecision;
  /** The deal's own file for the document, when one exists (so a decision can act on it). */
  doc?: DocFile;
  blocks: boolean;
}
export interface FirstLook {
  packageId: string;
  summary: string;
  findings: FirstLookItem[];
  checkedClean: string[];
  blocks: number;
  toCheck: number;
  open: number;
  byLevel: Record<string, FirstLookItem[]>;
}

/** E · the first-look report for a file: findings with page, lines and quote, merged with the reviewer's decisions. */
export function firstLook(data: AppData, tx: Transaction): FirstLook | undefined {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runE(pkgId) : undefined;
  if (!pkgId || !run) return undefined;
  const findings: FirstLookItem[] = run.findings
    // Rule 9: a finding without a verifiable quote is not shown (the freezer enforced this; this is the render-time check).
    .filter((f) => quoteVerified(pkgId, f.region, f.quote))
    .map((f) => {
      const decision = tx.aiDecisions?.[`E:${f.id}`];
      const doc = docFileFor(data, tx, f.documentId);
      return {
        ...f,
        ...(decision ? { decision } : {}),
        ...(doc ? { doc } : {}),
        blocks: f.tier <= 2,
      };
    })
    .sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id));
  const open = findings.filter((f) => !f.decision);
  const byLevel: Record<string, FirstLookItem[]> = {};
  for (const f of findings) (byLevel[f.level] ??= []).push(f);
  return {
    packageId: pkgId,
    summary: run.summary,
    findings,
    checkedClean: run.checkedClean,
    blocks: open.filter((f) => f.blocks).length,
    toCheck: open.filter((f) => !f.blocks).length,
    open: open.length,
    byLevel,
  };
}

// ------------------------------------------------------------------ F · amendment reading

export interface TermItem extends RunTerm {
  decision?: AiDecision;
  /** What confirming would do on this deal (a prediction; nothing happens until confirmed). */
  effect: string;
  /** Whether the POC has a field this term writes to (price, closingDate) or only records the confirmation. */
  writes: boolean;
}
export interface AmendmentReading {
  amendmentDocId: string;
  doc?: DocFile;
  terms: TermItem[];
  unchanged: RunF["unchanged"];
  notFound: string[];
  chain: RunF["chain"];
  execution: Array<RunFinding & { decision?: AiDecision }>;
  /** The model's predictions plus what the deal record itself says would move. */
  downstream: Array<{ effect: string; detail: string; from: "model" | "deal" }>;
  acknowledged?: AiDecision;
  open: number;
  pastFunding: boolean;
}

const fmtMoney = (n: number) => `$${n.toLocaleString("en-US")}`;
const toIsoDate = (s: string): string | undefined => {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return m[0];
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const n = /([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (n && months.includes(n[1]!.toLowerCase()))
    return `${n[3]}-${String(months.indexOf(n[1]!.toLowerCase()) + 1).padStart(2, "0")}-${n[2]!.padStart(2, "0")}`;
  const u = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (u) return `${u[3]}-${u[1]!.padStart(2, "0")}-${u[2]!.padStart(2, "0")}`;
  return undefined;
};
const toMoney = (s: string): number | undefined => {
  const m = /\$?\s*([\d,]{4,})/.exec(s);
  return m ? Number(m[1]!.replace(/,/g, "")) : undefined;
};
export const termIsoDate = toIsoDate;
export const termMoney = toMoney;

/** F · one amendment, read whole: every changed term with its source, the chain, its own execution, and what moves. */
export function amendmentReading(data: AppData, tx: Transaction, amendmentDocId: string): AmendmentReading | undefined {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runF(pkgId, amendmentDocId) : undefined;
  if (!pkgId || !run) return undefined;
  const pastFunding = Boolean(tx.funding?.postedAt || tx.stages.find((s) => s.id === "funding")?.done);
  const terms: TermItem[] = run.terms
    .filter((t) => quoteVerified(pkgId, t.region, t.quote))
    .map((t) => {
      const decision = tx.aiDecisions?.[`F:${amendmentDocId}:${t.term}`];
      let effect = "Recorded on the file's history when confirmed; no field on the deal holds this term.";
      let writes = false;
      if (t.term === "closingDate") {
        const iso = toIsoDate(t.to);
        writes = true;
        const fromIso = toIsoDate(t.from) ?? tx.closingDate?.slice(0, 10) ?? "—";
        effect =
          iso && fromIso === iso
            ? `The file already holds ${iso}; confirming records the amendment as the source and changes no field.`
            : tx.locked
              ? `Change request to compliance: closing date ${fromIso} → ${iso ?? t.to} (the field is locked after submission).`
              : `Closing date ${fromIso} → ${iso ?? t.to}; the review due date and calendar follow.`;
      } else if (t.term === "price") {
        const n = toMoney(t.to);
        writes = true;
        effect =
          n && n === tx.price
            ? `The file already holds ${fmtMoney(n)}; confirming records the amendment as the source and changes no field.`
            : tx.locked
              ? `Change request to compliance: price ${fmtMoney(tx.price)} → ${n ? fmtMoney(n) : t.to} (locked field).`
              : `Price ${fmtMoney(tx.price)} → ${n ? fmtMoney(n) : t.to}; the funding request and CDA figures follow.`;
      } else if (t.term === "financingType") {
        effect = "Recorded when confirmed; the financing phase answer is re-read as a separate proposal for the agent (it is not changed here).";
      }
      return { ...t, ...(decision ? { decision } : {}), effect, writes };
    });
  const execution = run.execution
    .filter((f) => quoteVerified(pkgId, f.region, f.quote))
    .map((f) => {
      const decision = tx.aiDecisions?.[`E:${f.id}`];
      return { ...f, ...(decision ? { decision } : {}) };
    });
  const downstream: AmendmentReading["downstream"] = run.downstream.map((d) => ({ effect: d.effect, detail: d.detail, from: "model" as const }));
  const closing = terms.find((t) => t.term === "closingDate");
  if (closing) {
    const iso = toIsoDate(closing.to);
    const due = reviewDueDate({ ...tx, ...(iso ? { closingDate: iso } : {}) } as Transaction, data);
    if (due) downstream.push({ effect: "reviewDueDate", detail: `Review would be due ${due} (office review point) once the closing date is confirmed.`, from: "deal" });
    downstream.push({ effect: "notice", detail: "A critical date moved: title / lawyers' offices need a notice after confirmation (not sent automatically).", from: "deal" });
  }
  if (terms.some((t) => t.term === "price") && tx.funding)
    downstream.push({ effect: "cda", detail: `The funding request types ${tx.funding.requestedPrice ? fmtMoney(tx.funding.requestedPrice) : "a price"}; the reconciliation will flag it until the request is corrected.`, from: "deal" });
  if (terms.some((t) => t.term === "financingType"))
    downstream.push({ effect: "checklist", detail: "Financing answer re-read: the financing-conditional checklist items would switch off only after the agent confirms the new answer.", from: "deal" });
  const ack = tx.aiReadings?.[amendmentDocId];
  const doc = docFileFor(data, tx, amendmentDocId);
  return {
    amendmentDocId,
    ...(doc ? { doc } : {}),
    terms,
    unchanged: run.unchanged,
    notFound: run.notFound,
    chain: run.chain.filter((c) => quoteVerified(pkgId, c.region, c.quote)),
    execution,
    downstream,
    ...(ack ? { acknowledged: ack } : {}),
    open: terms.filter((t) => !t.decision).length,
    pastFunding,
  };
}

/** Every amendment on a 4c file, latest first. */
export function amendmentsOf(data: AppData, tx: Transaction): DocFile[] {
  const pkg = packageById(tx.aiPackageId);
  if (!pkg) return [];
  const ids = pkg.deal.amendments ?? [];
  return data.documents.filter((d) => d.txId === tx.id && d.pkgDocId && ids.includes(d.pkgDocId)).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

// ------------------------------------------------------------------ G · phase answers

export interface AnswerItem extends AiAnswer4c {
  label: string;
  /** Checklist rules that would switch on / off if this answer were confirmed (strict Broker OS rules). */
  adds: string[];
  removes: string[];
  /** The current typed answer on the deal, for the agent to compare. */
  current: boolean | undefined;
}

export const PHASE_LABEL: Record<ConditionKey, string> = {
  financed: "Is the buyer financing the purchase?",
  sellerFinanced: "Is the seller financing any part?",
  shortSale: "Is this a short sale?",
  hoa: "Is the property in an owners' association?",
  pre1978: "Was the dwelling built before 1978?",
  floodZone: "Is the property in a flood zone?",
  waterDistrict: "Is it in a water / utility district (MUD)?",
  manufactured: "Is the dwelling a manufactured home?",
  land: "Is this unimproved land?",
  inHouse: "Is the other side also at Summit Realty?",
  coopBroker: "Is another brokerage on the other side?",
  closingExtended: "Has the closing been moved by amendment?",
  fellThrough: "Did the deal fall through?",
};

/** The answers the model proposed for this file (the fixture), before any person decided. */
export function proposedAnswers(tx: Transaction): AiAnswer4c[] {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runG(pkgId) : undefined;
  if (!pkgId || !run) return [];
  return PHASE_KEYS.map((key) => {
    const a = run.answers.find((x) => x.key === key);
    if (!a) return { key, state: "noEvidence" as const, value: null, sources: [], confidence: 0 };
    const sources = a.sources.filter((s) => quoteVerified(pkgId, s, s.quote));
    const state = a.state !== "noEvidence" && !sources.length ? ("noEvidence" as const) : a.state;
    return { key, state, value: state === "noEvidence" ? null : a.value, sources, confidence: a.confidence, ...(a.note ? { note: a.note } : {}) };
  });
}

/** G · the answers on the deal (what a person has decided layered over the model's reading), with consequences. */
export function phaseAnswers(data: AppData, tx: Transaction, strict: boolean): AnswerItem[] {
  const base = tx.aiAnswers4c ?? proposedAnswers(tx);
  const before = new Set(computeRequirements(tx, data, strict).map((r) => r.rule.id));
  return base.map((a) => {
    let adds: string[] = [];
    let removes: string[] = [];
    if (a.state === "proposed" && a.value !== null && Boolean(tx.conditions[a.key]) !== a.value) {
      const after = computeRequirements({ ...tx, conditions: { ...tx.conditions, [a.key]: a.value } }, data, strict);
      const afterIds = new Set(after.map((r) => r.rule.id));
      adds = after.filter((r) => !before.has(r.rule.id)).map((r) => r.rule.title);
      removes = [...before].filter((id) => !afterIds.has(id)).map((id) => computeRequirements(tx, data, strict).find((r) => r.rule.id === id)?.rule.title ?? id);
    }
    return { ...a, label: PHASE_LABEL[a.key], adds, removes, current: tx.conditions[a.key] };
  });
}

/** "To confirm" counts only proposals that differ from what the file says; an agreeing reading needs no action. */
export const answerCounts = (items: AnswerItem[]) => ({
  proposed: items.filter((a) => a.state === "proposed" && a.value !== null && Boolean(a.current) !== a.value).length,
  agrees: items.filter((a) => a.state === "proposed" && a.value !== null && Boolean(a.current) === a.value).length,
  conflicts: items.filter((a) => a.state === "conflict").length,
  noEvidence: items.filter((a) => a.state === "noEvidence").length,
  confirmed: items.filter((a) => a.state === "confirmed").length,
});

// ------------------------------------------------------------------ H · reconciliation

export interface CheckItem extends RunCheck {
  decision?: AiDecision;
  blocks: boolean;
}
export interface Reconciliation {
  checks: CheckItem[];
  agree: CheckItem[];
  disagree: CheckItem[];
  other: CheckItem[];
  notFound: string[];
  openBlocks: number;
}

const FACTS: AiFact[] = ["price", "closingDate", "commissionRate", "split", "referral", "titleCompany", "cap"];

/** H · what the documents say against what the funding request typed, fact by fact. Flags only; no figures drafted. */
export function reconciliation(data: AppData, tx: Transaction): Reconciliation | undefined {
  const pkgId = tx.aiPackageId;
  const run = pkgId ? runH(pkgId) : undefined;
  if (!pkgId || !run) return undefined;
  const checks: CheckItem[] = run.checks
    .filter((c) => quoteVerified(pkgId, c.source, c.source.quote))
    .map((c) => {
      const decision = tx.aiDecisions?.[`H:${c.fact}:${c.source.documentId}:${c.source.lineStart}`];
      return { ...c, ...(decision ? { decision } : {}), blocks: c.severity === "blocks" && !c.agrees };
    })
    .sort((a, b) => Number(a.agrees) - Number(b.agrees) || FACTS.indexOf(a.fact) - FACTS.indexOf(b.fact));
  const known = checks.filter((c) => FACTS.includes(c.fact));
  return {
    checks,
    agree: known.filter((c) => c.agrees),
    disagree: known.filter((c) => !c.agrees),
    other: checks.filter((c) => !FACTS.includes(c.fact)),
    notFound: run.notFound,
    openBlocks: known.filter((c) => c.blocks && !c.decision).length,
  };
}

export const checkKey = (c: RunCheck) => `H:${c.fact}:${c.source.documentId}:${c.source.lineStart}`;

// ------------------------------------------------------------------ I · where the AI shows up

export interface AiSummaryLine {
  txId: string;
  address: string;
  text: string;
  to: string;
  kind: "E" | "F" | "G" | "H";
}

/** What the AI has for this person right now, one line per item, each with the place it applies. */
export function aiSummaryFor(data: AppData, actor: Person, visible: Transaction[], strict: boolean): AiSummaryLine[] {
  const out: AiSummaryLine[] = [];
  const reviewer = actor.role === "reviewer" || actor.role === "broker" || actor.role === "office_manager" || actor.role === "tc";
  for (const tx of visible.filter(isAiFile)) {
    if (reviewer) {
      const fl = firstLook(data, tx);
      if (fl && fl.open && tx.lane === "pending_review")
        out.push({ txId: tx.id, address: tx.address, kind: "E", text: `First look: ${fl.blocks} block review, ${fl.toCheck} to check`, to: `/reviews/${tx.id}` });
    }
    for (const am of amendmentsOf(data, tx)) {
      const r = am.pkgDocId ? amendmentReading(data, tx, am.pkgDocId) : undefined;
      if (r && r.open && (tx.agentId === actor.id || reviewer))
        out.push({
          txId: tx.id,
          address: tx.address,
          kind: "F",
          text: `${am.name.replace(/\.pdf$/, "").replace(/_/g, " ")} read: ${r.terms.length} change${r.terms.length === 1 ? "" : "s"}, ${r.open} to confirm`,
          to: `/transactions/${tx.id}?tab=documents`,
        });
    }
    if ((tx.agentId === actor.id || actor.role === "tc") && !tx.locked) {
      const c = answerCounts(phaseAnswers(data, tx, strict));
      if (c.proposed + c.conflicts)
        out.push({
          txId: tx.id,
          address: tx.address,
          kind: "G",
          text: tx.aiAnswers4c
            ? `${c.proposed} answer${c.proposed === 1 ? "" : "s"} to confirm${c.conflicts ? `, ${c.conflicts} conflict` : ""}`
            : `Documents not read yet: one call would propose ${c.proposed} answer${c.proposed === 1 ? "" : "s"}${c.conflicts ? ` and show ${c.conflicts} conflict` : ""}`,
          to: `/transactions/${tx.id}?tab=details`,
        });
    }
    if (actor.role === "office_manager" || actor.role === "broker") {
      const rc = tx.funding && !tx.funding.postedAt ? reconciliation(data, tx) : undefined;
      if (rc && rc.disagree.length)
        out.push({ txId: tx.id, address: tx.address, kind: "H", text: `Funding: ${rc.disagree.length} fact${rc.disagree.length === 1 ? "" : "s"} disagree with the documents`, to: `/funding#${tx.id}` });
    }
  }
  return out;
}
